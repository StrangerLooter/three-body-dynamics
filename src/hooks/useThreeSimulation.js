import { useRef, useEffect } from 'react';
import * as THREE from 'three';
import {
  SOFTENING_SQ,
  integrateStep,
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  computeCOM,
  computePairDistances,
  computeSeparation,
  computeFieldAt,
  computePotentialAt,
  computePotentialAtCoords,
  computeAccelerations,
  computeLagrangePoints,
  advanceSimulationFrame,
  detectPoincareCrossing,
  computeJacobiFromLabState,
  ftleToRGB,
  MAX_WALL_FRAME_DT,
  vLen,
  vDot,
  vScale,
} from '../physics/index.js';
import {
  BODY_COLORS,
  BODY_HEX,
  BODY_NAMES,
  TRAIL_LENGTH,
} from '../constants/bodies.js';
import { CelestialRenderer } from '../visuals/CelestialRenderer.js';
import { SpaceGridRenderer } from '../visuals/SpaceGridRenderer.js';
import { GravitationalFieldRenderer } from '../visuals/GravitationalFieldRenderer.js';
import { QualityManager } from '../visuals/qualityManager.js';
import { audio } from '../services/audioService.js';

function buildDeepSpaceSkybox() {
  const root = new THREE.Group();

  const starSpectra = [
    { count: 2200, radius: 85, size: 0.11, color: 0xffffff, opacity: 0.70 },
    { count: 1800, radius: 70, size: 0.13, color: 0xffffff, opacity: 0.85 },
    { count: 1100, radius: 55, size: 0.16, color: 0xffffff, opacity: 0.95 },
    { count: 600,  radius: 40, size: 0.20, color: 0xffffff, opacity: 1.0 },
  ];

  starSpectra.forEach((s) => {
    const pos = new Float32Array(s.count * 3);
    for (let i = 0; i < s.count; i++) {
      const r = s.radius * (0.35 + 0.65 * Math.random());
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.userData.fullCount = s.count;
    const mat = new THREE.PointsMaterial({
      color: s.color,
      size: s.size,
      transparent: true,
      opacity: s.opacity,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.userData.isStarLayer = true;
    root.add(pts);
  });

  const NEBULA_COUNT = 350;
  const nebPos = new Float32Array(NEBULA_COUNT * 3);
  const nebColors = new Float32Array(NEBULA_COUNT * 3);
  const colorA = new THREE.Color(0xffffff);
  const colorB = new THREE.Color(0xe2e8f0);
  const colorC = new THREE.Color(0xf1f5f9);

  for (let i = 0; i < NEBULA_COUNT; i++) {
    const r = 35 + 30 * Math.random();
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.5) * 1.8;
    nebPos[i * 3] = r * Math.cos(phi) * Math.cos(theta);
    nebPos[i * 3 + 1] = r * Math.sin(phi);
    nebPos[i * 3 + 2] = r * Math.cos(phi) * Math.sin(theta);

    const c = Math.random() < 0.45 ? colorA : Math.random() < 0.8 ? colorB : colorC;
    nebColors[i * 3] = c.r;
    nebColors[i * 3 + 1] = c.g;
    nebColors[i * 3 + 2] = c.b;
  }
  const nebGeo = new THREE.BufferGeometry();
  nebGeo.setAttribute('position', new THREE.BufferAttribute(nebPos, 3));
  nebGeo.setAttribute('color', new THREE.BufferAttribute(nebColors, 3));
  const nebMat = new THREE.PointsMaterial({
    size: 0.9,
    vertexColors: true,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  root.add(new THREE.Points(nebGeo, nebMat));

  return root;
}

export function useThreeSimulation({
  entered,
  simRef,
  sysBRef,
  historyRef,
  camStateRef,
  labelRefs,
  onSelectBody,
  onCamModeChange,
  onTelemetryUpdate,
  onChartTick,
  onWarningAlert,
  onWebglError,
}) {
  const mountRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const celestialRendererRef = useRef(null);

  const bodyMeshesBRef = useRef([]);
  const trailLinesRef = useRef([]);
  const trailBuffersRef = useRef([]);
  const arrowsRef = useRef([]);

  const comMarkerRef = useRef(null);
  const gridRef = useRef(null);
  const spacetimeGridRef = useRef(null);
  const axesHelperRef = useRef(null);
  const lagrangeGroupRef = useRef(null);
  const shockwaveGroupRef = useRef(null);
  const shockwavesRef = useRef([]);
  const explosionsRef = useRef([]);

  const fieldLinesRef = useRef(null);
  const fieldVectorsRef = useRef(null);
  const fieldPotentialRef = useRef(null);
  const fieldParticlesRef = useRef(null);
  const fieldParticleDataRef = useRef([]);

  const lastWarningTimeRef = useRef(0);
  const lastExplosionTimeRef = useRef(0);
  const raycasterRef = useRef(new THREE.Raycaster());
  const dragRef = useRef({ dragging: false, panning: false, lastX: 0, lastY: 0, moved: 0 });
  const clickRef = useRef({ time: 0, index: -1 });

  useEffect(() => {
    if (!entered || !mountRef.current) return;

    const mount = mountRef.current;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x02040a, 0.024);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      50,
      mount.clientWidth / mount.clientHeight,
      0.05,
      250
    );
    cameraRef.current = camera;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch (e) {
      onWebglError?.();
      return;
    }

    const qualityManager = new QualityManager({
      mode: simRef.current?.qualityTier || 'auto',
    });
    const initialQualityCfg = qualityManager.getConfig();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initialQualityCfg.dprCap));
    renderer.setSize(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight));
    renderer.setClearColor(0x02040a, 1);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Crisp Natural Solar & Space Lighting for Real 3D Models
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const sunLight = new THREE.DirectionalLight(0xffffff, 2.2);
    sunLight.position.set(8, 10, 10);
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xddeeff, 0.7);
    fillLight.position.set(-8, -6, -8);
    scene.add(fillLight);

    // Deep Space Cosmic Skybox
    const skyboxRoot = buildDeepSpaceSkybox();
    scene.add(skyboxRoot);

    const applyQualityConfig = (cfg) => {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dprCap));
      skyboxRoot.traverse((obj) => {
        if (obj.userData?.isStarLayer && obj.geometry?.userData?.fullCount) {
          obj.geometry.setDrawRange(0, Math.floor(obj.geometry.userData.fullCount * cfg.starRatio));
        }
      });
      if (spacetimeGridRef.current) {
        spacetimeGridRef.current.setQuality(cfg.spaceGridQuality);
      }
    };
    qualityManager.onTierChange = (_tier, cfg) => applyQualityConfig(cfg);
    applyQualityConfig(initialQualityCfg);

    // Coordinate Grid
    const grid = new THREE.GridHelper(12, 24, 0x1c2b45, 0x101726);
    grid.position.y = -2.2;
    grid.material.transparent = true;
    grid.material.opacity = 0.25;
    scene.add(grid);
    gridRef.current = grid;

    // SpaceGrid Newtonian Potential Relief Surface (triangulated mesh)
    const spaceGridQuality = window.innerWidth < 768 ? 'low' : 'medium';
    const spaceGridRenderer = new SpaceGridRenderer(scene, {
      quality: spaceGridQuality,
      planeMode: simRef.current?.spaceGridPlane || 'orbitalPlane',
    });
    spacetimeGridRef.current = spaceGridRenderer;

    // Axes
    const axes = new THREE.AxesHelper(2.2);
    axes.visible = false;
    scene.add(axes);
    axesHelperRef.current = axes;

    // Lagrange Points (L1 - L5) Group
    const lagrangeGroup = new THREE.Group();
    lagrangeGroup.visible = false;
    const lMarkers = [];
    for (let k = 0; k < 5; k++) {
      const ringGeo = new THREE.RingGeometry(0.04, 0.065, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      lagrangeGroup.add(ring);
      lMarkers.push(ring);
    }
    scene.add(lagrangeGroup);
    lagrangeGroupRef.current = lagrangeGroup;

    // Shockwave & Explosion Group
    const shockwaveGroup = new THREE.Group();
    scene.add(shockwaveGroup);
    shockwaveGroupRef.current = shockwaveGroup;

    // Modular Celestial Renderer
    const sim = simRef.current;
    const celestialRenderer = new CelestialRenderer(scene, sim.radii);
    celestialRendererRef.current = celestialRenderer;

    trailLinesRef.current = [];
    trailBuffersRef.current = [];
    arrowsRef.current = [];

    // Precompute base trail colors once per renderer lifecycle
    const baseTrailColors = BODY_HEX.map((hex) => new THREE.Color(hex));

    for (let i = 0; i < 3; i++) {
      const trailRing = new Float32Array(TRAIL_LENGTH * 3);
      const trailPos = new Float32Array(TRAIL_LENGTH * 3);
      const trailCols = new Float32Array(TRAIL_LENGTH * 3);
      const tgeo = new THREE.BufferGeometry();
      tgeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
      tgeo.setAttribute('color', new THREE.BufferAttribute(trailCols, 3));
      tgeo.setDrawRange(0, 0);

      const tmat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(tgeo, tmat);
      scene.add(line);
      trailLinesRef.current.push(line);
      trailBuffersRef.current.push({
        ring: trailRing,
        ftleRing: new Float32Array(TRAIL_LENGTH * 3),
        pos: trailPos,
        cols: trailCols,
        head: 0,
        count: 0,
        lastRenderedCount: 0,
        dirty: false,
      });

      const arrow = new THREE.ArrowHelper(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 0),
        0.001,
        BODY_COLORS[i],
        0.06,
        0.04
      );
      arrow.visible = false;
      scene.add(arrow);
      arrowsRef.current.push(arrow);
    }

    // Center of Mass Marker
    const comGeo = new THREE.SphereGeometry(0.035, 16, 16);
    const comMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
    });
    const comMesh = new THREE.Mesh(comGeo, comMat);
    scene.add(comMesh);
    comMarkerRef.current = comMesh;

    // Chaos Twin Ghost Meshes
    const bMeshes = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.SphereGeometry((sim.radii[i] || 0.15) * 0.85, 16, 16);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      bMeshes.push(mesh);
    }
    bodyMeshesBRef.current = bMeshes;

    // Modular Gravitational Field Renderer (vectors, RK4 field lines, marching-squares contours, RK4 tracers)
    const fieldRenderer = new GravitationalFieldRenderer(scene);
    fieldLinesRef.current = fieldRenderer;

    sim.initialEnergy = computeEnergy(
      sim.state,
      sim.masses,
      sim.G,
      sim.softeningSq ?? SOFTENING_SQ
    ).total;

    function spawnShockwave(pos, colorHex = 0x6fd3ff) {
      const ringGeo = new THREE.RingGeometry(0.05, 0.08, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.x = Math.PI / 2;
      shockwaveGroup.add(mesh);
      shockwavesRef.current.push({ mesh, scale: 1, opacity: 0.9 });
    }

    // Kinetic Collision Debris Particle Burst Explosion
    function spawnCollisionExplosion(pos, colorHex = 0xff4433) {
      const COUNT = 48;
      const pPositions = new Float32Array(COUNT * 3);
      const velocities = [];

      for (let i = 0; i < COUNT; i++) {
        pPositions[i * 3] = pos[0];
        pPositions[i * 3 + 1] = pos[1];
        pPositions[i * 3 + 2] = pos[2];

        // Random radial explosion velocity
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 0.8 + Math.random() * 2.2;
        velocities.push([
          spd * Math.sin(phi) * Math.cos(theta),
          spd * Math.sin(phi) * Math.sin(theta),
          spd * Math.cos(phi),
        ]);
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.09,
        color: colorHex,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const pMesh = new THREE.Points(pGeo, pMat);
      shockwaveGroup.add(pMesh);
      explosionsRef.current.push({
        mesh: pMesh,
        geo: pGeo,
        mat: pMat,
        velocities,
        age: 0,
        maxAge: 0.85,
      });

      spawnShockwave(pos, 0xff3333);
    }

    function pushTrailSample() {
      const s = simRef.current;
      if (!s.trailsOn) return;
      for (let i = 0; i < 3; i++) {
        const buf = trailBuffersRef.current[i];
        if (!buf) continue;
        const pos = s.state.pos[i];

        // Avoid adding duplicate samples if the body hasn't moved
        if (buf.count > 0) {
          const prevIdx = ((buf.head - 1 + TRAIL_LENGTH) % TRAIL_LENGTH) * 3;
          const dx = pos[0] - buf.ring[prevIdx];
          const dy = pos[1] - buf.ring[prevIdx + 1];
          const dz = pos[2] - buf.ring[prevIdx + 2];
          if (dx * dx + dy * dy + dz * dz < 0.000004) {
            continue;
          }
        }

        const idx = buf.head * 3;
        buf.ring[idx] = pos[0];
        buf.ring[idx + 1] = pos[1];
        buf.ring[idx + 2] = pos[2];
        if (s.ftleTrailsOn && s.chaosOn && sysBRef.current) {
          const pB = sysBRef.current.state.pos[i];
          const sep = Math.hypot(pos[0] - pB[0], pos[1] - pB[1], pos[2] - pB[2]);
          const elapsed = Math.max(1e-3, s.simTime - s.chaosT0);
          const lam = s.chaosInitialSep > 0 && sep > 0 ? Math.log(sep / s.chaosInitialSep) / elapsed : 0;
          const rgb = ftleToRGB(lam);
          buf.ftleRing[idx] = rgb[0];
          buf.ftleRing[idx + 1] = rgb[1];
          buf.ftleRing[idx + 2] = rgb[2];
        }
        buf.head = (buf.head + 1) % TRAIL_LENGTH;
        if (buf.count < TRAIL_LENGTH) buf.count++;
        buf.dirty = true;
      }
    }

    const dom = renderer.domElement;

    function pickBodyAt(clientX, clientY) {
      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycasterRef.current.setFromCamera(ndc, camera);
      const hits = raycasterRef.current.intersectObjects(celestialRenderer.bodyMeshes, true);
      if (hits.length) {
        if (hits[0].object.userData?.bodyIndex !== undefined) {
          return hits[0].object.userData.bodyIndex;
        }
        return celestialRenderer.bodyMeshes.indexOf(hits[0].object);
      }
      return -1;
    }

    const activePointers = new Map();
    let prevPinchDist = 0;
    let prevPinchMidX = 0;
    let prevPinchMidY = 0;

    const getPinchMetrics = () => {
      const pts = Array.from(activePointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.hypot(dx, dy),
        midX: (pts[0].x + pts[1].x) * 0.5,
        midY: (pts[0].y + pts[1].y) * 0.5,
      };
    };

    const onPointerDown = (e) => {
      audio.resume();
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        dom.setPointerCapture?.(e.pointerId);
      } catch (_err) { /* ignore unsupported */ }

      if (activePointers.size === 1) {
        dragRef.current.dragging = true;
        dragRef.current.panning = e.button === 2 || e.shiftKey;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.moved = 0;
      } else if (activePointers.size === 2) {
        const m = getPinchMetrics();
        prevPinchDist = m.dist;
        prevPinchMidX = m.midX;
        prevPinchMidY = m.midY;
        dragRef.current.dragging = true;
        dragRef.current.moved = 999; // Suppress tap selection on multi-touch
      }
    };

    const clearPointer = (e) => {
      activePointers.delete(e.pointerId);
      try {
        if (dom.hasPointerCapture?.(e.pointerId)) dom.releasePointerCapture(e.pointerId);
      } catch (_err) { /* ignore */ }
      if (activePointers.size === 1) {
        const remaining = Array.from(activePointers.values())[0];
        dragRef.current.lastX = remaining.x;
        dragRef.current.lastY = remaining.y;
        dragRef.current.panning = false;
      } else if (activePointers.size === 0) {
        dragRef.current.dragging = false;
        prevPinchDist = 0;
      }
    };

    const onPointerUp = (e) => {
      const wasSingle = activePointers.size === 1;
      const wasDrag = dragRef.current.dragging;
      const moved = dragRef.current.moved;
      const wasPanning = dragRef.current.panning;
      clearPointer(e);

      if (wasSingle && wasDrag && !wasPanning && moved < 6) {
        const idx = pickBodyAt(e.clientX, e.clientY);
        if (idx >= 0) {
          audio.playUiBeep(520, 0.05);
          const now = performance.now();
          const isDbl = now - clickRef.current.time < 400 && clickRef.current.index === idx;
          clickRef.current = { time: now, index: idx };
          simRef.current.selected = idx;
          onSelectBody?.(idx);

          if (isDbl) {
            camStateRef.current.mode = 'body' + idx;
            onCamModeChange?.('body' + idx);
          }
        }
      }
    };

    const onPointerCancel = (e) => {
      clearPointer(e);
    };

    const onPointerMove = (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (!dragRef.current.dragging) return;
      const cs = camStateRef.current;

      // Two-finger pinch-to-zoom + two-finger drag-to-pan
      if (activePointers.size >= 2) {
        const m = getPinchMetrics();
        if (prevPinchDist > 8 && m.dist > 8) {
          const ratio = prevPinchDist / m.dist;
          cs.dist = Math.max(1.2, Math.min(45, cs.dist * ratio));
        }
        const mdx = m.midX - prevPinchMidX;
        const mdy = m.midY - prevPinchMidY;
        const panScale = cs.dist * 0.0016;
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const right = new THREE.Vector3().crossVectors(camDir, camera.up).normalize();
        const up = new THREE.Vector3().crossVectors(right, camDir).normalize();
        cs.target.addScaledVector(right, -mdx * panScale);
        cs.target.addScaledVector(up, mdy * panScale);
        if (cs.mode !== 'free') {
          cs.mode = 'free';
          onCamModeChange?.('free');
        }
        prevPinchDist = m.dist;
        prevPinchMidX = m.midX;
        prevPinchMidY = m.midY;
        return;
      }

      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      dragRef.current.moved += Math.abs(dx) + Math.abs(dy);

      if (dragRef.current.panning) {
        const panScale = cs.dist * 0.0016;
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const right = new THREE.Vector3().crossVectors(camDir, camera.up).normalize();
        const up = new THREE.Vector3().crossVectors(right, camDir).normalize();
        cs.target.addScaledVector(right, -dx * panScale);
        cs.target.addScaledVector(up, dy * panScale);
        if (cs.mode !== 'free') {
          cs.mode = 'free';
          onCamModeChange?.('free');
        }
      } else {
        cs.theta -= dx * 0.006;
        cs.phi -= dy * 0.006;
        cs.phi = Math.max(0.12, Math.min(Math.PI - 0.12, cs.phi));
        if (['top', 'front', 'side', 'auto'].includes(cs.mode)) {
          cs.mode = 'free';
          onCamModeChange?.('free');
        }
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      const cs = camStateRef.current;
      cs.dist *= 1 + e.deltaY * 0.001;
      cs.dist = Math.max(1.2, Math.min(45, cs.dist));
    };

    const onContextMenu = (e) => e.preventDefault();

    const onContextLost = (e) => {
      e.preventDefault();
      if (simRef.current) {
        simRef.current.running = false;
        simRef.current.numericalWarning = 'WEBGL CONTEXT LOST — waiting for GPU recovery.';
      }
    };
    const onContextRestored = () => {
      if (simRef.current && simRef.current.numericalWarning?.includes('WEBGL CONTEXT LOST')) {
        simRef.current.numericalWarning = null;
      }
      applyQualityConfig(qualityManager.getConfig());
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    dom.addEventListener('lostpointercapture', onPointerCancel);
    window.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);
    dom.addEventListener('webglcontextlost', onContextLost, false);
    dom.addEventListener('webglcontextrestored', onContextRestored, false);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityManager.getConfig().dprCap));
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    let raf = 0;
    let lastFrameT = performance.now();
    let uiAccum = 0;
    let frameAccum = 0;
    let frameCount = 0;
    let totalFrames = 0;
    let fps = 60;
    let chartAccum = 0;

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else {
        lastFrameT = performance.now();
        if (!raf) raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    let physicsWorker = null;
    let workerBusy = false;
    let workerEpoch = 0;
    let workerSyncedSimTime = -1;

    const ensureWorker = (s) => {
      if (physicsWorker || typeof Worker === 'undefined') return physicsWorker;
      try {
        physicsWorker = new Worker(new URL('../workers/physicsWorker.js', import.meta.url), { type: 'module' });
        workerEpoch++;
        workerSyncedSimTime = s.simTime;
        physicsWorker.postMessage({
          type: 'init',
          payload: { epoch: workerEpoch, sim: s, sysB: sysBRef.current },
        });
        physicsWorker.onmessage = (ev) => {
          const msg = ev.data || {};
          if (msg.type === 'stepResult' && msg.epoch === workerEpoch) {
            workerBusy = false;
            const cur = simRef.current;
            if (!cur || !cur.workerOn) return;
            cur.state = msg.sim.state;
            cur.simTime = msg.sim.simTime;
            cur.dt = msg.sim.dt;
            cur.simAccum = msg.sim.simAccum;
            cur.numericalWarning = msg.sim.numericalWarning;
            cur.running = msg.sim.running;
            if (msg.sysB && sysBRef.current) {
              sysBRef.current.state = msg.sysB.state;
            }
            workerSyncedSimTime = cur.simTime;
            pushTrailSample();
            if (historyRef.current && Array.isArray(msg.crossings)) {
              for (const hit of msg.crossings) {
                historyRef.current.poincareX.push(hit.x);
                historyRef.current.poincareVx.push(hit.vx);
              }
            }
          }
        };
      } catch (_err) {
        physicsWorker = null;
      }
      return physicsWorker;
    };

    const terminateWorker = () => {
      if (physicsWorker) {
        physicsWorker.terminate();
        physicsWorker = null;
        workerBusy = false;
      }
    };

    const loop = (now) => {
      if (document.hidden) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(loop);
      const rawDeltaMs = now - lastFrameT;
      const frameDt = Math.min(rawDeltaMs / 1000, MAX_WALL_FRAME_DT);
      lastFrameT = now;

      const s = simRef.current;
      if (s.qualityTier && s.qualityTier !== qualityManager.mode) {
        qualityManager.setMode(s.qualityTier);
      }
      qualityManager.recordFrame(rawDeltaMs);
      frameCount++;
      totalFrames++;
      frameAccum += frameDt;
      if (frameAccum >= 0.5) {
        fps = frameCount / frameAccum;
        frameCount = 0;
        frameAccum = 0;
      }

      if (!s.workerOn && physicsWorker) {
        terminateWorker();
      }

      if (s.running) {
        let maxSubstepSpeed = 0;
        let adaptiveFailure = false;

        if (s.workerOn && ensureWorker(s)) {
          if (s.simTime === 0 && workerSyncedSimTime > 0) {
            workerEpoch++;
            workerSyncedSimTime = 0;
            workerBusy = false;
            physicsWorker.postMessage({
              type: 'setState',
              payload: { epoch: workerEpoch, sim: s, sysB: sysBRef.current },
            });
          } else if (!workerBusy) {
            workerBusy = true;
            physicsWorker.postMessage({
              type: 'step',
              payload: {
                epoch: workerEpoch,
                frameDt,
                poincareBodyIndex: s.selected,
                overrides: {
                  running: s.running,
                  speed: s.speed,
                  integrator: s.integrator,
                  adaptiveOn: s.adaptiveOn,
                  adaptiveMethod: s.adaptiveMethod,
                  dtMin: s.dtMin,
                  dtMax: s.dtMax,
                  tolerance: s.tolerance,
                  masses: s.masses,
                  G: s.G,
                },
              },
            });
          }
        } else {
          let prevSubState = s.state;
          const stepRes = advanceSimulationFrame(s, {
            frameDt,
            sysB: sysBRef.current,
            onSubstep: () => {
              pushTrailSample();
              if (historyRef.current && prevSubState) {
                const hit = detectPoincareCrossing(prevSubState, s.state, s.selected, s.dt);
                if (hit) {
                  historyRef.current.poincareX.push(hit.x);
                  historyRef.current.poincareVx.push(hit.vx);
                }
              }
              prevSubState = s.state;
            },
          });
          maxSubstepSpeed = stepRes.maxSubstepSpeed;
          adaptiveFailure = stepRes.adaptiveFailure;
        }

        // Close-Approach Notification & Visual Effect (point-mass pass-through; no physical collision model)
        const distInfo = computePairDistances(s.state);
        const minD = distInfo.min;

        let iA = 0, iB = 1;
        if (distInfo.pairs.d02 === minD) { iA = 0; iB = 2; }
        else if (distInfo.pairs.d12 === minD) { iA = 1; iB = 2; }
        const pA = s.state.pos[iA];
        const pB = s.state.pos[iB];
        const closestMid = [
          (pA[0] + pB[0]) * 0.5,
          (pA[1] + pB[1]) * 0.5,
          (pA[2] + pB[2]) * 0.5,
        ];

        if (minD < 0.20 && now - lastWarningTimeRef.current > 4500) {
          lastWarningTimeRef.current = now;
          let level = 'CAUTION';
          let title = 'CLOSE APPROACH DETECTED';
          let desc = 'Timestep automatically softened near periastron (point-mass pass-through).';

          if (minD < 0.05) {
            level = 'CRITICAL';
            title = 'EXTREME CLOSE APPROACH';
            desc = 'Bodies within d < 0.05 (point-mass gravity; no physical collision/merger modeled).';
            if (now - lastExplosionTimeRef.current > 1500) {
              lastExplosionTimeRef.current = now;
              spawnCollisionExplosion(closestMid, 0xff3838);
            }
          } else if (minD < 0.11) {
            level = 'WARNING';
            title = 'CLOSE APPROACH DETECTED';
            desc = 'Tight periastron passage detected in gravitational well.';
          }

          const labels = s.bodyLabels || BODY_NAMES;
          const pairNames = `${labels[iA]} and ${labels[iB]}`;

          let screenX = 0.5;
          let screenY = 0.5;
          if (cameraRef.current) {
            const midPoint = new THREE.Vector3(closestMid[0], closestMid[1], closestMid[2]);
            midPoint.project(cameraRef.current);
            screenX = Math.max(0.05, Math.min(0.95, midPoint.x * 0.5 + 0.5));
            screenY = Math.max(0.05, Math.min(0.95, -midPoint.y * 0.5 + 0.5));
          }

          audio.playWarningAlarm(level);
          onWarningAlert?.({
            level,
            title,
            bodies: pairNames,
            description: desc,
            screenX,
            screenY,
          });
        }

        if (minD < 0.22 && maxSubstepSpeed > 1.2) {
          audio.triggerGravitationalChirp(maxSubstepSpeed, minD);
          if (Math.random() < 0.35) {
            spawnShockwave(closestMid, BODY_COLORS[iA]);
          }
        }

        if (!adaptiveFailure) {
          if (!Number.isFinite(minD) || s.state.pos.some((p) => p.some((c) => !Number.isFinite(c)))) {
            s.running = false;
            s.numericalWarning = 'NUMERICAL INSTABILITY DETECTED — reduce dt or switch to RK4.';
          } else if (minD < 0.05) {
            s.numericalWarning = 'CLOSE TIDAL ENCOUNTER — timestep softened.';
          } else if (s.stepBudgetWarning) {
            s.numericalWarning = s.stepBudgetWarning;
          } else {
            s.numericalWarning = null;
          }
        }
      }

      // Update Shockwaves Animation
      for (let i = shockwavesRef.current.length - 1; i >= 0; i--) {
        const sw = shockwavesRef.current[i];
        sw.scale += frameDt * 3.5;
        sw.opacity -= frameDt * 1.8;
        sw.mesh.scale.setScalar(sw.scale);
        sw.mesh.material.opacity = Math.max(0, sw.opacity);
        if (sw.opacity <= 0) {
          shockwaveGroup.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          sw.mesh.material.dispose();
          shockwavesRef.current.splice(i, 1);
        }
      }

      // Update Collision Explosions Debris Animation
      for (let i = explosionsRef.current.length - 1; i >= 0; i--) {
        const exp = explosionsRef.current[i];
        exp.age += frameDt;
        const posArr = exp.geo.attributes.position.array;

        for (let k = 0; k < exp.velocities.length; k++) {
          posArr[k * 3] += exp.velocities[k][0] * frameDt;
          posArr[k * 3 + 1] += exp.velocities[k][1] * frameDt;
          posArr[k * 3 + 2] += exp.velocities[k][2] * frameDt;
          // Drag friction
          exp.velocities[k][0] *= 0.96;
          exp.velocities[k][1] *= 0.96;
          exp.velocities[k][2] *= 0.96;
        }
        exp.geo.attributes.position.needsUpdate = true;
        exp.mat.opacity = Math.max(0, 1 - exp.age / exp.maxAge);

        if (exp.age >= exp.maxAge) {
          shockwaveGroup.remove(exp.mesh);
          exp.geo.dispose();
          exp.mat.dispose();
          explosionsRef.current.splice(i, 1);
        }
      }

      // Update Celestial Bodies
      if (celestialRendererRef.current) {
        celestialRendererRef.current.update(
          frameDt,
          s.state,
          s.selected,
          s.showAtmosphere !== false
        );
      }

      // Sync Lagrange Points
      if (s.showLagrange && lagrangeGroupRef.current) {
        lagrangeGroupRef.current.visible = true;
        const lPoints = computeLagrangePoints(s.state.pos, s.masses, s.G);
        lMarkers.forEach((marker, idx) => {
          if (lPoints[idx]) {
            marker.position.set(lPoints[idx].pos[0], lPoints[idx].pos[1], lPoints[idx].pos[2]);
            marker.rotation.z += frameDt * 0.8;
            marker.visible = true;
          } else {
            marker.visible = false;
          }
        });
      } else if (lagrangeGroupRef.current) {
        lagrangeGroupRef.current.visible = false;
      }

      // Sync Chaos Twin Meshes
      if (s.chaosOn && sysBRef.current) {
        const sepNow = computeSeparation(s.state, sysBRef.current.state);
        if (Number.isFinite(sepNow)) s.chaosMaxSep = Math.max(s.chaosMaxSep, sepNow);
        for (let i = 0; i < 3; i++) {
          const p = sysBRef.current.state.pos[i];
          const finite = p.every(Number.isFinite);
          if (bodyMeshesBRef.current[i]) {
            bodyMeshesBRef.current[i].visible = finite;
            if (finite) bodyMeshesBRef.current[i].position.set(p[0], p[1], p[2]);
          }
        }
      } else {
        bodyMeshesBRef.current.forEach((m) => {
          if (m) m.visible = false;
        });
      }

      const com = computeCOM(s.state, s.masses);
      if (comMarkerRef.current) {
        comMarkerRef.current.position.set(com[0], com[1], com[2]);
        comMarkerRef.current.visible = s.showCOM;
      }
      if (gridRef.current) gridRef.current.visible = s.showGrid;
      if (spacetimeGridRef.current) {
        spacetimeGridRef.current.setVisible(s.showSpacetime);
        if (s.showSpacetime) {
          spacetimeGridRef.current.update(frameDt, s);
        }
      }
      if (axesHelperRef.current) axesHelperRef.current.visible = s.showAxes;

      if (s.fieldMode === 'particles') {
        fieldRenderer.update(frameDt, s);
      } else if (s.fieldMode === 'off') {
        fieldRenderer.update(frameDt, s);
      }

      if (s.trailsOn) {
        for (let i = 0; i < 3; i++) {
          const buf = trailBuffersRef.current[i];
          const line = trailLinesRef.current[i];
          if (line && buf && buf.count > 1) {
            line.visible = true;
            const n = Math.min(buf.count, TRAIL_LENGTH);

            if (buf.dirty) {
              if (n < TRAIL_LENGTH) {
                buf.pos.set(buf.ring.subarray(0, n * 3), 0);
              } else {
                // Unwrap circular ring buffer in chronological order once per rendered frame
                const tailLen = (TRAIL_LENGTH - buf.head) * 3;
                buf.pos.set(buf.ring.subarray(buf.head * 3, TRAIL_LENGTH * 3), 0);
                if (buf.head > 0) {
                  buf.pos.set(buf.ring.subarray(0, buf.head * 3), tailLen);
                }
              }
              line.geometry.attributes.position.needsUpdate = true;
              buf.dirty = false;
            }

            // Recompute gradient colors or FTLE colors
            if (s.ftleTrailsOn && s.chaosOn && buf.ftleRing) {
              if (n < TRAIL_LENGTH) {
                buf.cols.set(buf.ftleRing.subarray(0, n * 3), 0);
              } else {
                const tailLen = (TRAIL_LENGTH - buf.head) * 3;
                buf.cols.set(buf.ftleRing.subarray(buf.head * 3, TRAIL_LENGTH * 3), 0);
                if (buf.head > 0) {
                  buf.cols.set(buf.ftleRing.subarray(0, buf.head * 3), tailLen);
                }
              }
              line.geometry.attributes.color.needsUpdate = true;
              line.geometry.setDrawRange(0, n);
              buf.lastRenderedCount = n;
            } else if (n !== buf.lastRenderedCount) {
              const baseColor = baseTrailColors[i];
              for (let k = 0; k < n; k++) {
                const progress = (k + 1) / n;
                const intensity = 0.15 + 0.85 * Math.pow(progress, 1.25);
                const cIdx = k * 3;
                buf.cols[cIdx] = baseColor.r * intensity;
                buf.cols[cIdx + 1] = baseColor.g * intensity;
                buf.cols[cIdx + 2] = baseColor.b * intensity;
              }
              line.geometry.attributes.color.needsUpdate = true;
              line.geometry.setDrawRange(0, n);
              buf.lastRenderedCount = n;
            }
          } else if (line) {
            line.visible = false;
          }
        }
      } else {
        trailLinesRef.current.forEach((l) => {
          if (l) l.visible = false;
        });
      }

      if (s.showVectors) {
        for (let i = 0; i < 3; i++) {
          const arrow = arrowsRef.current[i];
          if (!arrow) continue;
          const p = s.state.pos[i];
          const v = s.state.vel[i];
          const speed = vLen(v);
          arrow.visible = speed > 1e-6;
          if (arrow.visible) {
            arrow.position.set(p[0], p[1], p[2]);
            const dir = new THREE.Vector3(v[0], v[1], v[2]).normalize();
            arrow.setDirection(dir);
            const len = Math.min(1.4, Math.max(0.08, speed * 0.4));
            arrow.setLength(len, len * 0.28, len * 0.16);
          }
        }
      } else {
        arrowsRef.current.forEach((a) => {
          if (a) a.visible = false;
        });
      }

      if (s.showLabels && labelRefs?.current && celestialRendererRef.current) {
        for (let i = 0; i < 3; i++) {
          const el = labelRefs.current[i];
          const group = celestialRendererRef.current.bodyGroups?.[i];
          if (!el || !group) continue;
          const p = group.position.clone();
          p.project(camera);
          const x = (p.x * 0.5 + 0.5) * mount.clientWidth;
          const y = (-p.y * 0.5 + 0.5) * mount.clientHeight;
          const behind = p.z > 1;
          el.style.display = behind ? 'none' : 'block';
          el.style.transform = `translate(${x}px, ${y}px)`;
        }
      } else if (labelRefs?.current) {
        labelRefs.current.forEach((el) => {
          if (el) el.style.display = 'none';
        });
      }

      const cs = camStateRef.current;
      if (['body0', 'body1', 'body2'].includes(cs.mode)) {
        const idx = Number(cs.mode.slice(4));
        const p = s.state.pos[idx];
        cs.desiredTarget.set(p[0], p[1], p[2]);
        cs.target.lerp(cs.desiredTarget, 0.08);
      } else if (cs.mode === 'com') {
        cs.desiredTarget.set(com[0], com[1], com[2]);
        cs.target.lerp(cs.desiredTarget, 0.08);
      } else if (cs.mode === 'top') {
        cs.desiredTarget.set(com[0], com[1], com[2]);
        cs.target.lerp(cs.desiredTarget, 0.08);
        cs.phi += (0.12 - cs.phi) * 0.08;
      } else if (cs.mode === 'front') {
        cs.desiredTarget.set(com[0], com[1], com[2]);
        cs.target.lerp(cs.desiredTarget, 0.08);
        cs.theta += (0 - cs.theta) * 0.08;
        cs.phi += (Math.PI / 2 - cs.phi) * 0.08;
      } else if (cs.mode === 'side') {
        cs.desiredTarget.set(com[0], com[1], com[2]);
        cs.target.lerp(cs.desiredTarget, 0.08);
        cs.theta += (Math.PI / 2 - cs.theta) * 0.08;
        cs.phi += (Math.PI / 2 - cs.phi) * 0.08;
      } else if (cs.mode === 'auto') {
        cs.desiredTarget.set(com[0], com[1], com[2]);
        cs.target.lerp(cs.desiredTarget, 0.05);
        cs.theta += frameDt * 0.18;
      }

      const camX = cs.target.x + cs.dist * Math.sin(cs.phi) * Math.sin(cs.theta);
      const camY = cs.target.y + cs.dist * Math.cos(cs.phi);
      const camZ = cs.target.z + cs.dist * Math.sin(cs.phi) * Math.cos(cs.theta);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(cs.target);

      renderer.render(scene, camera);

      uiAccum += frameDt;
      if (uiAccum > 0.1) {
        uiAccum = 0;
        const softSq = s.softeningSq ?? SOFTENING_SQ;
        const energy = computeEnergy(s.state, s.masses, s.G, softSq);
        const p = computeMomentum(s.state, s.masses);
        const L = computeAngularMomentum(s.state, s.masses);
        const err = s.initialEnergy
          ? Math.abs((energy.total - s.initialEnergy) / s.initialEnergy)
          : 0;
        const selIdx = s.selected;
        const selPos = s.state.pos[selIdx];
        const selVel = s.state.vel[selIdx];
        const nextIdx = (selIdx + 1) % 3;
        const distNext = vLen([
          s.state.pos[nextIdx][0] - selPos[0],
          s.state.pos[nextIdx][1] - selPos[1],
          s.state.pos[nextIdx][2] - selPos[2],
        ]);
        const distInfo = computePairDistances(s.state);

        if (s.fieldMode && s.fieldMode !== 'off' && s.fieldMode !== 'particles') {
          fieldRenderer.update(frameDt, s, { updateStaticGrid: true });
        }

        let chaosSep = 0;
        let chaosLyap = null;
        if (s.chaosOn && sysBRef.current) {
          chaosSep = computeSeparation(s.state, sysBRef.current.state);
          const elapsed = s.simTime - s.chaosT0;
          if (elapsed > 1e-6) {
            if ((s.chaosRenormCount || 0) > 0 && Number.isFinite(s.chaosLogAccum)) {
              chaosLyap = s.chaosLogAccum / elapsed;
            } else if (s.chaosInitialSep > 0 && chaosSep > 0) {
              chaosLyap = Math.log(chaosSep / s.chaosInitialSep) / elapsed;
            }
          }
        }

        if (s.running && historyRef.current) {
          const H = historyRef.current;
          const accel = computeAccelerations(s.state.pos, s.masses, s.G, softSq);
          H.t.push(s.simTime);
          for (let i = 0; i < 3; i++) {
            H[`p${i}x`].push(s.state.pos[i][0]);
            H[`p${i}y`].push(s.state.pos[i][1]);
            H[`p${i}z`].push(s.state.pos[i][2]);
            H[`v${i}x`].push(s.state.vel[i][0]);
            H[`v${i}y`].push(s.state.vel[i][1]);
            H[`v${i}z`].push(s.state.vel[i][2]);
            H[`a${i}x`].push(accel[i][0]);
            H[`a${i}y`].push(accel[i][1]);
            H[`a${i}z`].push(accel[i][2]);
          }
          H.KE.push(energy.KE);
          H.PE.push(energy.PE);
          H.Etot.push(energy.total);
          H.err.push(err);
          H.Px.push(p[0]);
          H.Py.push(p[1]);
          H.Pz.push(p[2]);
          H.Lx.push(L[0]);
          H.Ly.push(L[1]);
          H.Lz.push(L[2]);
          H.momMag.push(vLen(p));
          H.angMag.push(vLen(L));
          H.comx.push(com[0]);
          H.comy.push(com[1]);
          H.comz.push(com[2]);
          H.d01.push(distInfo.pairs.d01);
          H.d02.push(distInfo.pairs.d02);
          H.d12.push(distInfo.pairs.d12);

          H.phase0X.push(s.state.pos[0][0]);
          H.phase0Vx.push(s.state.vel[0][0]);
          H.phase1X.push(s.state.pos[1][0]);
          H.phase1Vx.push(s.state.vel[1][0]);
          H.phase2X.push(s.state.pos[2][0]);
          H.phase2Vx.push(s.state.vel[2][0]);

          if (s.chaosOn && sysBRef.current) {
            H.chaosT.push(s.simTime - s.chaosT0);
            H.sep.push(chaosSep);
          }
          const MAX_HISTORY = 2000;
          const TRIM_BATCH = 200;
          if (H.t.length > MAX_HISTORY + TRIM_BATCH) {
            Object.keys(H).forEach((k) => {
              if (H[k].length > MAX_HISTORY) H[k].splice(0, H[k].length - MAX_HISTORY);
            });
          }
        }

        const jacobi = computeJacobiFromLabState(s.state, s.masses, s.G);

        onTelemetryUpdate?.({
          running: s.running,
          simTime: s.simTime,
          simBacklog: s.simAccum || 0,
          fps: Math.round(fps),
          dt: s.dt,
          energy,
          energyError: err,
          momentumMag: vLen(p),
          angMomentumMag: vLen(L),
          com,
          minDist: distInfo.min,
          maxDist: distInfo.max,
          pairDist: distInfo.pairs,
          warning: s.numericalWarning || null,
          bodyData: { pos: selPos, vel: selVel, speed: vLen(selVel), distNext },
          chaosSep,
          chaosLyap,
          chaosMaxSep: s.chaosMaxSep,
          chaosInitialSep: s.chaosInitialSep,
          jacobi,
          effectiveQuality: qualityManager.activeTier,
        });
      }

      chartAccum += frameDt;
      if (chartAccum > 0.3) {
        chartAccum = 0;
        onChartTick?.();
      }
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      terminateWorker();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      dom.removeEventListener('lostpointercapture', onPointerCancel);
      window.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      celestialRenderer.dispose();
      spaceGridRenderer.dispose();
      fieldRenderer.dispose();

      // Dispose all scene-owned geometries and materials
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose?.());
        }
      });

      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, [entered]);

  return {
    mountRef,
    rendererRef,
    trailBuffersRef,
    trailLinesRef,
  };
}

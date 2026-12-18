import { useRef, useEffect } from 'react';
import * as THREE from 'three';
import {
  SOFTENING_SQ,
  integrateStep,
  stepDoubling,
  computeNextAdaptiveDt,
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
  minPairDistance,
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
    const mat = new THREE.PointsMaterial({
      color: s.color,
      size: s.size,
      transparent: true,
      opacity: s.opacity,
      sizeAttenuation: true,
      depthWrite: false,
    });
    root.add(new THREE.Points(geo, mat));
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

    const dprCap = window.innerWidth < 768 ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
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
    scene.add(buildDeepSpaceSkybox());

    // Coordinate Grid
    const grid = new THREE.GridHelper(12, 24, 0x1c2b45, 0x101726);
    grid.position.y = -2.2;
    grid.material.transparent = true;
    grid.material.opacity = 0.25;
    scene.add(grid);
    gridRef.current = grid;

    // Spacetime Fabric Mesh with Vertex Color Tension Mapping
    const ST_N = 28;
    const ST_EXTENT = 4.4;
    const ST_BASE_Y = -1.9;
    const stPos = new Float32Array(ST_N * ST_N * 3);
    const stColors = new Float32Array(ST_N * ST_N * 3);

    for (let ix = 0; ix < ST_N; ix++) {
      for (let iz = 0; iz < ST_N; iz++) {
        const x = (ix / (ST_N - 1) - 0.5) * 2 * ST_EXTENT;
        const z = (iz / (ST_N - 1) - 0.5) * 2 * ST_EXTENT;
        const idx = (ix * ST_N + iz) * 3;
        stPos[idx] = x;
        stPos[idx + 1] = ST_BASE_Y;
        stPos[idx + 2] = z;
        stColors[idx] = 0.35;
        stColors[idx + 1] = 0.65;
        stColors[idx + 2] = 0.85;
      }
    }
    const stIndices = [];
    for (let ix = 0; ix < ST_N; ix++) {
      for (let iz = 0; iz < ST_N; iz++) {
        const i = ix * ST_N + iz;
        if (ix < ST_N - 1) stIndices.push(i, i + ST_N);
        if (iz < ST_N - 1) stIndices.push(i, i + 1);
      }
    }
    const stGeo = new THREE.BufferGeometry();
    stGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
    stGeo.setAttribute('color', new THREE.BufferAttribute(stColors, 3));
    stGeo.setIndex(stIndices);
    const stMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
    });
    const spacetimeGrid = new THREE.LineSegments(stGeo, stMat);
    spacetimeGrid.visible = false;
    scene.add(spacetimeGrid);
    spacetimeGridRef.current = spacetimeGrid;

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

    // Field Grid Objects (12x12)
    const FIELD_N = 12;
    const FIELD_EXTENT = 3.6;
    const fieldGridPoints = [];
    for (let ix = 0; ix < FIELD_N; ix++) {
      for (let iy = 0; iy < FIELD_N; iy++) {
        const x = (ix / (FIELD_N - 1) - 0.5) * 2 * FIELD_EXTENT;
        const y = (iy / (FIELD_N - 1) - 0.5) * 2 * FIELD_EXTENT;
        fieldGridPoints.push([x, y, 0]);
      }
    }
    const gridCount = fieldGridPoints.length;

    const linesPos = new Float32Array(gridCount * 2 * 3);
    const linesGeo = new THREE.BufferGeometry();
    linesGeo.setAttribute('position', new THREE.BufferAttribute(linesPos, 3));
    const linesMat = new THREE.LineBasicMaterial({
      color: 0x6fd3ff,
      transparent: true,
      opacity: 0.35,
    });
    const fieldLines = new THREE.LineSegments(linesGeo, linesMat);
    fieldLines.visible = false;
    scene.add(fieldLines);
    fieldLinesRef.current = fieldLines;

    const vecPos = new Float32Array(gridCount * 2 * 3);
    const vecGeo = new THREE.BufferGeometry();
    vecGeo.setAttribute('position', new THREE.BufferAttribute(vecPos, 3));
    const vecMat = new THREE.LineBasicMaterial({
      color: 0xb98cff,
      transparent: true,
      opacity: 0.55,
    });
    const fieldVectors = new THREE.LineSegments(vecGeo, vecMat);
    fieldVectors.visible = false;
    scene.add(fieldVectors);
    fieldVectorsRef.current = fieldVectors;

    const potPos = new Float32Array(gridCount * 3);
    const potCol = new Float32Array(gridCount * 3);
    fieldGridPoints.forEach((p, i) => {
      potPos[i * 3] = p[0];
      potPos[i * 3 + 1] = p[1];
      potPos[i * 3 + 2] = p[2];
    });
    const potGeo = new THREE.BufferGeometry();
    potGeo.setAttribute('position', new THREE.BufferAttribute(potPos, 3));
    potGeo.setAttribute('color', new THREE.BufferAttribute(potCol, 3));
    const potMat = new THREE.PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const fieldPotential = new THREE.Points(potGeo, potMat);
    fieldPotential.visible = false;
    scene.add(fieldPotential);
    fieldPotentialRef.current = fieldPotential;

    const PARTICLE_COUNT = 220;
    const partPos = new Float32Array(PARTICLE_COUNT * 3);
    const particleData = [];
    function respawnParticle(i) {
      const x = (Math.random() - 0.5) * 2 * FIELD_EXTENT;
      const y = (Math.random() - 0.5) * 2 * FIELD_EXTENT;
      const z = (Math.random() - 0.5) * 1.4;
      partPos[i * 3] = x;
      partPos[i * 3 + 1] = y;
      partPos[i * 3 + 2] = z;
    }
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      respawnParticle(i);
      particleData.push(0);
    }
    fieldParticleDataRef.current = particleData;
    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
    const partMat = new THREE.PointsMaterial({
      size: 0.05,
      color: 0xffcf7a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const fieldParticles = new THREE.Points(partGeo, partMat);
    fieldParticles.visible = false;
    scene.add(fieldParticles);
    fieldParticlesRef.current = fieldParticles;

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

    const onPointerDown = (e) => {
      audio.resume();
      dragRef.current.dragging = true;
      dragRef.current.panning = e.button === 2 || e.shiftKey;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      dragRef.current.moved = 0;
    };

    const onPointerUp = (e) => {
      const wasDrag = dragRef.current.dragging;
      const moved = dragRef.current.moved;
      const wasPanning = dragRef.current.panning;
      dragRef.current.dragging = false;

      if (wasDrag && !wasPanning && moved < 6) {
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

    const onPointerMove = (e) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      dragRef.current.moved += Math.abs(dx) + Math.abs(dy);
      const cs = camStateRef.current;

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

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    let raf = 0;
    let lastFrameT = performance.now();
    let simAccum = 0;
    let uiAccum = 0;
    let frameAccum = 0;
    let frameCount = 0;
    let totalFrames = 0;
    let fps = 60;
    let chartAccum = 0;

    const onVisibilityChange = () => {
      if (!document.hidden) {
        lastFrameT = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const frameDt = Math.min((now - lastFrameT) / 1000, 0.05);
      lastFrameT = now;
      frameCount++;
      totalFrames++;
      frameAccum += frameDt;
      if (frameAccum >= 0.5) {
        fps = frameCount / frameAccum;
        frameCount = 0;
        frameAccum = 0;
      }

      const s = simRef.current;

      if (s.running) {
        const softSq = s.softeningSq ?? SOFTENING_SQ;
        const maxAccum = Math.max(0.25, s.speed * 0.2);
        simAccum = Math.min(maxAccum, simAccum + frameDt * s.speed);
        let remaining = simAccum;
        let substeps = 0;
        let maxSubstepSpeed = 0;
        let adaptiveFailure = false;

        while (remaining > 1e-12 && substeps < 400) {
          substeps++;

          if (s.adaptiveOn) {
            const hAttempt = Math.min(s.dt, remaining);
            const { result, err } = stepDoubling(s.state, s.masses, s.G, hAttempt, {
              softeningSq: softSq,
              atol: s.tolerance,
              rtol: s.tolerance,
            });
            if (err > 1.0) {
              if (hAttempt > s.dtMin + 1e-12) {
                s.dt = Math.max(s.dtMin, computeNextAdaptiveDt(hAttempt, err, s.dtMin, s.dtMax));
                s.adaptiveRejections = (s.adaptiveRejections || 0) + 1;
                continue;
              } else {
                // Tolerance cannot be satisfied at dtMin: pause rather than silently accepting
                s.running = false;
                s.numericalWarning = 'ADAPTIVE TOLERANCE NOT MET AT DT_MIN — paused.';
                adaptiveFailure = true;
                remaining = 0;
                break;
              }
            }
            s.state = result;
            s.simTime += hAttempt;
            remaining -= hAttempt;
            if (hAttempt >= s.dt - 1e-12 || err < 0.5) {
              s.dt = computeNextAdaptiveDt(hAttempt, err, s.dtMin, s.dtMax);
            }
            if (s.chaosOn && sysBRef.current) {
              sysBRef.current.state = integrateStep(
                sysBRef.current.state,
                s.masses,
                s.G,
                hAttempt,
                'rk4',
                softSq
              );
            }
            pushTrailSample();
          } else {
            const minD = minPairDistance(s.state);
            const closeFactor = minD < 0.08 ? Math.max(0.05, minD / 0.08) : 1;
            const h = Math.min(s.dt * closeFactor, remaining);
            s.state = integrateStep(s.state, s.masses, s.G, h, s.integrator, softSq);
            s.simTime += h;
            remaining -= h;
            if (s.chaosOn && sysBRef.current) {
              sysBRef.current.state = integrateStep(
                sysBRef.current.state,
                s.masses,
                s.G,
                h,
                s.integrator,
                softSq
              );
            }
            pushTrailSample();
          }

          s.state.vel.forEach((v) => {
            const spd = vLen(v);
            if (spd > maxSubstepSpeed) maxSubstepSpeed = spd;
          });
        }

        simAccum = Math.min(maxAccum, Math.max(0, remaining));
        s.stepBudgetWarning =
          substeps >= 400 && remaining > 1e-6
            ? 'STEP BUDGET REACHED — simulation slowed to preserve time accuracy.'
            : null;

        // Close Encounter & Collision Detection with Warning Notifications & Particle Explosions
        const distInfo = computePairDistances(s.state);
        const minD = distInfo.min;

        if (minD < 0.20 && now - lastWarningTimeRef.current > 4500) {
          lastWarningTimeRef.current = now;
          let level = 'CAUTION';
          let title = 'CLOSE ENCOUNTER DETECTED';
          let desc = 'Timestep automatically reduced to maintain stability.';

          if (minD < 0.05) {
            level = 'CRITICAL';
            title = 'POTENTIAL COLLISION IMMINENT!';
            desc = 'High impact velocity predicted between converging bodies.';
            if (now - lastExplosionTimeRef.current > 1500) {
              lastExplosionTimeRef.current = now;
              spawnCollisionExplosion(s.state.pos[0], 0xff3838);
            }
          } else if (minD < 0.11) {
            level = 'WARNING';
            title = 'CLOSE ENCOUNTER DETECTED';
            desc = 'Orbital periastron compression detected in gravitational well.';
          }

          let pairNames = `${BODY_NAMES[0]} and ${BODY_NAMES[1]}`;
          if (distInfo.pairs.d02 === minD) pairNames = `${BODY_NAMES[0]} and ${BODY_NAMES[2]}`;
          if (distInfo.pairs.d12 === minD) pairNames = `${BODY_NAMES[1]} and ${BODY_NAMES[2]}`;

          let iA = 0, iB = 1;
          if (distInfo.pairs.d02 === minD) { iA = 0; iB = 2; }
          else if (distInfo.pairs.d12 === minD) { iA = 1; iB = 2; }

          // Compute screen projection of encounter midpoint for dynamic HUD avoidance
          let screenX = 0.5;
          let screenY = 0.5;
          if (cameraRef.current) {
            const pA = s.state.pos[iA];
            const pB = s.state.pos[iB];
            const midPoint = new THREE.Vector3(
              (pA[0] + pB[0]) * 0.5,
              (pA[1] + pB[1]) * 0.5,
              (pA[2] + pB[2]) * 0.5
            );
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
            spawnShockwave(s.state.pos[0], BODY_COLORS[0]);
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
      if (spacetimeGridRef.current) spacetimeGridRef.current.visible = s.showSpacetime;
      if (axesHelperRef.current) axesHelperRef.current.visible = s.showAxes;

      if (fieldLinesRef.current) fieldLinesRef.current.visible = s.fieldMode === 'lines';
      if (fieldVectorsRef.current) fieldVectorsRef.current.visible = s.fieldMode === 'vectors';
      if (fieldPotentialRef.current) fieldPotentialRef.current.visible = s.fieldMode === 'potential';
      if (fieldParticlesRef.current) fieldParticlesRef.current.visible = s.fieldMode === 'particles';

      if (s.fieldMode === 'particles' && fieldParticlesRef.current) {
        const posAttr = fieldParticlesRef.current.geometry.attributes.position;
        const arr = posAttr.array;
        const pdata = fieldParticleDataRef.current;
        const advectDt = Math.min(frameDt, 0.05) * 2.2;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const px = arr[i * 3];
          const py = arr[i * 3 + 1];
          const pz = arr[i * 3 + 2];
          const fld = computeFieldAt([px, py, pz], s.state.pos, s.masses, s.G);
          const speed2 = vDot(fld, fld);
          const dist2Center = px * px + py * py + pz * pz;
          pdata[i] += frameDt;
          const tooFast = speed2 > 400;
          const tooFar = dist2Center > FIELD_EXTENT * 1.6 * (FIELD_EXTENT * 1.6);
          const expired = pdata[i] > 9;
          if (tooFast || tooFar || expired) {
            respawnParticle(i);
            pdata[i] = 0;
          } else {
            arr[i * 3] += fld[0] * advectDt;
            arr[i * 3 + 1] += fld[1] * advectDt;
            arr[i * 3 + 2] += fld[2] * advectDt;
          }
        }
        posAttr.needsUpdate = true;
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

            // Recompute gradient colors only when sample count changes
            if (n !== buf.lastRenderedCount) {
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

        if (s.showSpacetime && spacetimeGridRef.current && totalFrames % 2 === 0) {
          const posArr = spacetimeGridRef.current.geometry.attributes.position.array;
          const colArr = spacetimeGridRef.current.geometry.attributes.color.array;

          for (let i = 0; i < ST_N * ST_N; i++) {
            const x = posArr[i * 3];
            const z = posArr[i * 3 + 2];
            const u = computePotentialAtCoords(x, ST_BASE_Y, z, s.state.pos, s.masses, s.G);
            const depth = Math.max(-1.8, u * 0.55);
            posArr[i * 3 + 1] = ST_BASE_Y + depth;

            const strain = Math.min(1.0, Math.abs(depth) / 1.5);
            colArr[i * 3] = 0.25 + strain * 0.75;
            colArr[i * 3 + 1] = 0.65 - strain * 0.45;
            colArr[i * 3 + 2] = 0.95 - strain * 0.35;
          }
          spacetimeGridRef.current.geometry.attributes.position.needsUpdate = true;
          spacetimeGridRef.current.geometry.attributes.color.needsUpdate = true;
        }

        if (
          (s.fieldMode === 'lines' && fieldLinesRef.current) ||
          (s.fieldMode === 'vectors' && fieldVectorsRef.current)
        ) {
          const target =
            s.fieldMode === 'lines' ? fieldLinesRef.current : fieldVectorsRef.current;
          const arr = target.geometry.attributes.position.array;
          for (let i = 0; i < gridCount; i++) {
            const gp = fieldGridPoints[i];
            const fld = computeFieldAt(gp, s.state.pos, s.masses, s.G);
            const mag = vLen(fld);
            const len =
              s.fieldMode === 'lines'
                ? 0.22
                : Math.min(0.7, 0.06 + Math.log(1 + mag) * 0.22);
            const dir = mag > 1e-9 ? vScale(fld, len / mag) : [0, 0, 0];
            const base = i * 6;
            arr[base] = gp[0];
            arr[base + 1] = gp[1];
            arr[base + 2] = gp[2];
            arr[base + 3] = gp[0] + dir[0];
            arr[base + 4] = gp[1] + dir[1];
            arr[base + 5] = gp[2] + dir[2];
          }
          target.geometry.attributes.position.needsUpdate = true;
        } else if (s.fieldMode === 'potential' && fieldPotentialRef.current) {
          const pot = fieldGridPoints.map((gp) =>
            computePotentialAt(gp, s.state.pos, s.masses, s.G)
          );
          const uMin = Math.min(...pot);
          const uMax = Math.max(...pot);
          const range = uMax - uMin || 1;
          const colArr = fieldPotentialRef.current.geometry.attributes.color.array;
          for (let i = 0; i < gridCount; i++) {
            const t = (pot[i] - uMin) / range;
            colArr[i * 3] = 0.25 + t * 0.55;
            colArr[i * 3 + 1] = 0.35 + t * 0.55;
            colArr[i * 3 + 2] = 0.55 + (1 - t) * 0.35;
          }
          fieldPotentialRef.current.geometry.attributes.color.needsUpdate = true;
        }

        let chaosSep = 0;
        let chaosLyap = null;
        if (s.chaosOn && sysBRef.current) {
          chaosSep = computeSeparation(s.state, sysBRef.current.state);
          const elapsed = s.simTime - s.chaosT0;
          if (elapsed > 1e-6 && s.chaosInitialSep > 0 && chaosSep > 0) {
            chaosLyap = Math.log(chaosSep / s.chaosInitialSep) / elapsed;
          }
        }

        if (s.running && historyRef.current) {
          const H = historyRef.current;
          const accel = computeAccelerations(s.state.pos, s.masses, s.G);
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

        onTelemetryUpdate?.({
          running: s.running,
          simTime: s.simTime,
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
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
      celestialRenderer.dispose();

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

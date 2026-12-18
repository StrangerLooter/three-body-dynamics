import * as THREE from 'three';
import {
  SOFTENING_SQ,
  DEFAULT_DISPLAY_MAX_DEPTH,
  DEFAULT_PHI_REFERENCE,
  computeSamplingPlaneBasis,
  samplePotentialGrid,
} from '../physics/index.js';

export const SPACEGRID_QUALITY_TIERS = {
  low: 32,
  medium: 64,
  high: 96,
};

export class SpaceGridRenderer {
  constructor(
    scene,
    {
      quality = 'medium',
      extent = 4.6,
      maxDepth = DEFAULT_DISPLAY_MAX_DEPTH,
      phiRef = DEFAULT_PHI_REFERENCE,
      planeMode = 'orbitalPlane',
      offset = -1.6,
      updateHz = 25,
    } = {}
  ) {
    this.scene = scene;
    this.extent = extent;
    this.maxDepth = maxDepth;
    this.phiRef = phiRef;
    this.planeMode = planeMode;
    this.offset = offset;
    this.updateInterval = 1 / updateHz;
    this.accumTime = 0;

    this.quality = SPACEGRID_QUALITY_TIERS[quality] ? quality : 'medium';
    this.gridN = SPACEGRID_QUALITY_TIERS[this.quality];

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.geometry = null;
    this.posArr = null;
    this.colArr = null;
    this.phiArr = null;

    this.surfaceMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });

    this.surfaceMesh = null;
    this.wireMesh = null;
    this.prevBasis = null;
    this.lastStats = { minPhi: 0, maxPhi: 0, saturated: false };
    this.lastSignature = '';

    this._buildGeometry(this.gridN);
  }

  _buildGeometry(gridN) {
    if (this.geometry) {
      this.group.remove(this.surfaceMesh);
      this.group.remove(this.wireMesh);
      this.geometry.dispose();
    }

    this.gridN = gridN;
    const vertCount = gridN * gridN;
    this.posArr = new Float32Array(vertCount * 3);
    this.colArr = new Float32Array(vertCount * 3);
    this.phiArr = new Float32Array(vertCount);

    const triCount = (gridN - 1) * (gridN - 1) * 2;
    const indices = new Uint32Array(triCount * 3);
    let ptr = 0;
    for (let ix = 0; ix < gridN - 1; ix++) {
      for (let iz = 0; iz < gridN - 1; iz++) {
        const a = ix * gridN + iz;
        const b = (ix + 1) * gridN + iz;
        const c = (ix + 1) * gridN + (iz + 1);
        const d = ix * gridN + (iz + 1);
        indices[ptr++] = a;
        indices[ptr++] = b;
        indices[ptr++] = d;
        indices[ptr++] = b;
        indices[ptr++] = c;
        indices[ptr++] = d;
      }
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.posArr, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colArr, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', colAttr);
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    this.geometry = geo;
    this.surfaceMesh = new THREE.Mesh(geo, this.surfaceMat);
    this.wireMesh = new THREE.Mesh(geo, this.wireMat);
    this.group.add(this.surfaceMesh);
    this.group.add(this.wireMesh);
    this.lastSignature = '';
  }

  setQuality(quality) {
    const nextN = SPACEGRID_QUALITY_TIERS[quality];
    if (!nextN || nextN === this.gridN) return;
    this.quality = quality;
    this._buildGeometry(nextN);
  }

  setVisible(visible) {
    const wasVisible = this.group.visible;
    this.group.visible = !!visible;
    if (visible && !wasVisible) {
      this.lastSignature = ''; // Force immediate refresh when shown
    }
  }

  _computeSignature(sim) {
    const p0 = sim.state.pos[0];
    const p1 = sim.state.pos[1];
    const p2 = sim.state.pos[2];
    const m = sim.masses;
    const soft = sim.softeningSq ?? SOFTENING_SQ;
    return `${sim.simTime.toFixed(5)}|${m[0]},${m[1]},${m[2]}|${soft}|${this.planeMode}|${this.gridN}|${p0[0].toFixed(4)},${p1[0].toFixed(4)},${p2[0].toFixed(4)}`;
  }

  update(frameDt, sim) {
    if (!this.group.visible || !sim || !sim.state) return;

    const sig = this._computeSignature(sim);
    if (sig === this.lastSignature) {
      return; // Skip redundant work when paused and unchanged
    }

    this.accumTime += frameDt;
    // Throttle CPU sampling while running, but update immediately when paused/edited/just-shown
    if (sim.running && this.lastSignature !== '' && this.accumTime < this.updateInterval) {
      return;
    }
    this.accumTime = 0;
    this.lastSignature = sig;

    const basis = computeSamplingPlaneBasis(sim.state, sim.masses, {
      mode: this.planeMode,
      prevBasis: this.prevBasis,
      offset: this.offset,
    });
    this.prevBasis = basis;

    const softSq = sim.softeningSq ?? SOFTENING_SQ;
    this.lastStats = samplePotentialGrid({
      positions: sim.state.pos,
      masses: sim.masses,
      G: sim.G,
      softeningSq: softSq,
      basis,
      gridN: this.gridN,
      extent: this.extent,
      maxDepth: this.maxDepth,
      phiRef: this.phiRef,
      outPos: this.posArr,
      outPhi: this.phiArr,
      outCol: this.colArr,
    });

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    if (this.group) {
      this.scene.remove(this.group);
    }
    this.geometry?.dispose();
    this.surfaceMat?.dispose();
    this.wireMat?.dispose();
    this.geometry = null;
    this.surfaceMesh = null;
    this.wireMesh = null;
  }
}

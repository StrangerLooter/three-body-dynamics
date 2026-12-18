import * as THREE from 'three';
import {
  SOFTENING_SQ,
  integrateFieldLines,
  computePotentialContours,
  computeFieldVectorsGrid,
  stepTestParticleRK4,
} from '../physics/index.js';

export class GravitationalFieldRenderer {
  constructor(scene, { extent = 3.6, vectorGridN = 12, particleCount = 160 } = {}) {
    this.scene = scene;
    this.extent = extent;
    this.particleCount = particleCount;
    this.maxLineSegments = 600;
    this.maxContourSegments = 1600;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    // 1. Vector field grid points
    this.gridPoints = [];
    for (let ix = 0; ix < vectorGridN; ix++) {
      for (let iy = 0; iy < vectorGridN; iy++) {
        const x = (ix / (vectorGridN - 1) - 0.5) * 2 * extent;
        const y = (iy / (vectorGridN - 1) - 0.5) * 2 * extent;
        this.gridPoints.push([x, y, 0]);
      }
    }

    // Field vectors
    this.vecArr = new Float32Array(this.gridPoints.length * 6);
    const vecGeo = new THREE.BufferGeometry();
    vecGeo.setAttribute('position', new THREE.BufferAttribute(this.vecArr, 3));
    this.vecMat = new THREE.LineBasicMaterial({ color: 0xb98cff, transparent: true, opacity: 0.55 });
    this.fieldVectors = new THREE.LineSegments(vecGeo, this.vecMat);
    this.fieldVectors.visible = false;
    this.group.add(this.fieldVectors);

    // Integrated field lines
    this.lineArr = new Float32Array(this.maxLineSegments * 6);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(this.lineArr, 3));
    lineGeo.setDrawRange(0, 0);
    this.lineMat = new THREE.LineBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0.42 });
    this.fieldLines = new THREE.LineSegments(lineGeo, this.lineMat);
    this.fieldLines.visible = false;
    this.group.add(this.fieldLines);

    // Marching-squares potential contours
    this.contourArr = new Float32Array(this.maxContourSegments * 6);
    this.contourPhiGrid = new Float32Array(28 * 28);
    const contourGeo = new THREE.BufferGeometry();
    contourGeo.setAttribute('position', new THREE.BufferAttribute(this.contourArr, 3));
    contourGeo.setDrawRange(0, 0);
    this.contourMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 });
    this.fieldContours = new THREE.LineSegments(contourGeo, this.contourMat);
    this.fieldContours.visible = false;
    this.group.add(this.fieldContours);

    // Massless RK4 test particles
    this.partPosArr = new Float32Array(particleCount * 3);
    this.partVel = Array.from({ length: particleCount }, () => [0, 0, 0]);
    this.partAge = new Float32Array(particleCount);
    this._pTmp = [0, 0, 0];
    this._vTmp = [0, 0, 0];
    for (let i = 0; i < particleCount; i++) {
      this._respawnParticle(i);
    }
    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(this.partPosArr, 3));
    this.partMat = new THREE.PointsMaterial({
      size: 0.055,
      color: 0xffcf7a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.fieldParticles = new THREE.Points(partGeo, this.partMat);
    this.fieldParticles.visible = false;
    this.group.add(this.fieldParticles);
  }

  _respawnParticle(i) {
    this.partPosArr[i * 3] = (Math.random() - 0.5) * 2 * this.extent;
    this.partPosArr[i * 3 + 1] = (Math.random() - 0.5) * 2 * this.extent;
    this.partPosArr[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
    this.partVel[i][0] = (Math.random() - 0.5) * 0.25;
    this.partVel[i][1] = (Math.random() - 0.5) * 0.25;
    this.partVel[i][2] = 0;
    this.partAge[i] = 0;
  }

  update(frameDt, sim, { updateStaticGrid = false } = {}) {
    const mode = sim.fieldMode || 'off';
    this.fieldLines.visible = mode === 'lines';
    this.fieldVectors.visible = mode === 'vectors';
    this.fieldContours.visible = mode === 'potential';
    this.fieldParticles.visible = mode === 'particles';

    if (mode === 'off') return;
    const softSq = sim.softeningSq ?? SOFTENING_SQ;

    if (mode === 'particles') {
      const dt = Math.min(frameDt, 0.05) * (sim.running ? sim.speed : 0.25);
      for (let i = 0; i < this.particleCount; i++) {
        this._pTmp[0] = this.partPosArr[i * 3];
        this._pTmp[1] = this.partPosArr[i * 3 + 1];
        this._pTmp[2] = this.partPosArr[i * 3 + 2];
        this._vTmp[0] = this.partVel[i][0];
        this._vTmp[1] = this.partVel[i][1];
        this._vTmp[2] = this.partVel[i][2];

        stepTestParticleRK4(this._pTmp, this._vTmp, sim.state.pos, sim.masses, sim.G, softSq, dt);
        this.partAge[i] += frameDt;

        const r2 = this._pTmp[0] ** 2 + this._pTmp[1] ** 2 + this._pTmp[2] ** 2;
        if (!Number.isFinite(r2) || r2 > (this.extent * 1.6) ** 2 || this.partAge[i] > 10) {
          this._respawnParticle(i);
        } else {
          this.partPosArr[i * 3] = this._pTmp[0];
          this.partPosArr[i * 3 + 1] = this._pTmp[1];
          this.partPosArr[i * 3 + 2] = this._pTmp[2];
          this.partVel[i][0] = this._vTmp[0];
          this.partVel[i][1] = this._vTmp[1];
          this.partVel[i][2] = this._vTmp[2];
        }
      }
      this.fieldParticles.geometry.attributes.position.needsUpdate = true;
      return;
    }

    if (!updateStaticGrid) return;

    if (mode === 'vectors') {
      computeFieldVectorsGrid({
        gridPoints: this.gridPoints,
        positions: sim.state.pos,
        masses: sim.masses,
        G: sim.G,
        softeningSq: softSq,
        outPos: this.vecArr,
      });
      this.fieldVectors.geometry.attributes.position.needsUpdate = true;
    } else if (mode === 'lines') {
      const segs = integrateFieldLines({
        positions: sim.state.pos,
        masses: sim.masses,
        G: sim.G,
        softeningSq: softSq,
        outPos: this.lineArr,
        maxSegments: this.maxLineSegments,
      });
      this.fieldLines.geometry.setDrawRange(0, segs * 2);
      this.fieldLines.geometry.attributes.position.needsUpdate = true;
    } else if (mode === 'potential') {
      const segs = computePotentialContours({
        positions: sim.state.pos,
        masses: sim.masses,
        G: sim.G,
        softeningSq: softSq,
        outPos: this.contourArr,
        maxSegments: this.maxContourSegments,
        phiGrid: this.contourPhiGrid,
      });
      this.fieldContours.geometry.setDrawRange(0, segs * 2);
      this.fieldContours.geometry.attributes.position.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.fieldVectors.geometry.dispose();
    this.vecMat.dispose();
    this.fieldLines.geometry.dispose();
    this.lineMat.dispose();
    this.fieldContours.geometry.dispose();
    this.contourMat.dispose();
    this.fieldParticles.geometry.dispose();
    this.partMat.dispose();
  }
}

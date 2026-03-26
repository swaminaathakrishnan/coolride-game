// road.js — Pseudo-3D road with hot/cool theme switching
//
// Hot route  → dark asphalt grey, white dashed lane dividers
// Cool route → terracotta PCN surface (#8B3A3A), no highway dashes,
//              green kerb lines to suggest a dedicated path

import * as THREE from 'three';

const ROAD_WIDTH  = 14;
const ROAD_DEPTH  = 260;
const LANE_X      = [-4, 0, 4];

// ── Canvas texture factory ────────────────────────────────────────────────────
function makeRoadTexture(c1, c2) {
  const canvas  = document.createElement('canvas');
  canvas.width  = 4;
  canvas.height = 512;
  const ctx     = canvas.getContext('2d');
  const stripeH = 512 / 32;
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(0, i * stripeH, 4, stripeH);
  }
  const tex       = new THREE.CanvasTexture(canvas);
  tex.wrapS       = THREE.RepeatWrapping;
  tex.wrapT       = THREE.RepeatWrapping;
  tex.repeat.set(1, 12);
  return tex;
}

const DASH_LEN     = 2.8;
const DASH_GAP     = 4.2;
const DASH_PERIOD  = DASH_LEN + DASH_GAP;
const DASH_PER_ROW = Math.ceil(ROAD_DEPTH / DASH_PERIOD) + 2;

export class Road {
  constructor(scene) {
    this.scene   = scene;
    this.scrollT = 0;
    this.speed   = 28;

    // Build both textures upfront — swap without re-allocating
    this.hotRoadTex  = makeRoadTexture('#4a4a4a', '#424242');
    this.coolRoadTex = makeRoadTexture('#8B3A3A', '#7A3030');
    this.roadTex     = this.hotRoadTex;           // active scroll target

    this._buildRoad();
    this._buildShoulders();
    this._buildLaneMarkers();
    this._buildKerb();
    this._buildGroundPlane();
  }

  _buildRoad() {
    // Store material so setTheme() can swap the map
    this.roadMat  = new THREE.MeshBasicMaterial({ map: this.roadTex });
    this.roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_DEPTH, 1, 1),
      this.roadMat
    );
    this.roadMesh.rotation.x = -Math.PI / 2;
    this.roadMesh.position.set(0, 0, -ROAD_DEPTH / 2 + 10);
    this.scene.add(this.roadMesh);
  }

  _buildShoulders() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x6b7c3b });
    [-1, 1].forEach(side => {
      const geo = new THREE.PlaneGeometry(10, ROAD_DEPTH);
      const m   = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(side * (ROAD_WIDTH / 2 + 5), -0.01, -ROAD_DEPTH / 2 + 10);
      this.scene.add(m);
    });
  }

  _buildKerb() {
    // Store refs so setTheme() can recolour them
    this.kerbMeshes = [];
    [-ROAD_WIDTH / 2, ROAD_WIDTH / 2].forEach(x => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const m   = new THREE.Mesh(new THREE.PlaneGeometry(0.18, ROAD_DEPTH), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.005, -ROAD_DEPTH / 2 + 10);
      this.scene.add(m);
      this.kerbMeshes.push(m);
    });
  }

  _buildGroundPlane() {
    const geo = new THREE.PlaneGeometry(800, 800);
    const mat = new THREE.MeshBasicMaterial({ color: 0x4e6b2c });
    const m   = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, -0.05, -100);
    this.scene.add(m);
  }

  _buildLaneMarkers() {
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const dashGeo = new THREE.PlaneGeometry(0.14, DASH_LEN);
    this.dashes   = [];

    [-2, 2].forEach(x => {
      for (let i = 0; i < DASH_PER_ROW; i++) {
        const mesh = new THREE.Mesh(dashGeo, dashMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(x, 0.01, 10 - i * DASH_PERIOD);
        this.scene.add(mesh);
        this.dashes.push({ mesh });
      }
    });
  }

  // ── Theme switch ─────────────────────────────────────────────────────────────
  setTheme(theme) {
    const isCool = theme === 'cool';

    // Swap road surface texture
    this.roadTex        = isCool ? this.coolRoadTex : this.hotRoadTex;
    this.roadMat.map    = this.roadTex;
    this.roadMat.needsUpdate = true;

    // Lane dashes: hide on PCN path (no highway markings)
    this.dashes.forEach(d => { d.mesh.visible = !isCool; });

    // Kerb lines: white on hot, green on cool
    this.kerbMeshes.forEach(m => {
      m.material.color.setHex(isCool ? 0x00C853 : 0xffffff);
    });
  }

  // ── Per-frame update ──────────────────────────────────────────────────────────
  update(dt) {
    const delta    = this.speed * dt;
    this.scrollT  += delta;

    // Scroll the active texture's V offset
    this.roadTex.offset.y -= delta / (ROAD_DEPTH / 12);

    // Recycle dashes (only run when visible, but safe to run always)
    this.dashes.forEach(d => {
      d.mesh.position.z += delta;
      if (d.mesh.position.z > 12) {
        d.mesh.position.z -= DASH_PERIOD * DASH_PER_ROW;
      }
    });
  }

  static get LANE_X() { return LANE_X; }
}

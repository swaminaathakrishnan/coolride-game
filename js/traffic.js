// traffic.js — Thermal equity visuals
//
// Hot route: AC cars scroll past in adjacent lanes.
//   Each car carries blue-tinted windows (visual cue: climate-controlled).
//   When a car draws level with the player a "❄️ 28°C inside" HTML badge
//   flashes for 1.5 s to contrast with the cyclist's WBGT reading.
//
// Cool route: no cars. Rare fellow cyclist / jogger in adjacent lane
//   (community feel; absence of traffic IS the message).
//
// Movement model:
//   Objects spawn at z = SPAWN_Z (far ahead), move in +Z at road speed
//   (same mechanism as environment.js) so they scroll alongside the player.
//   Cars are given an extra +18 u/s kick so they gradually overtake and
//   pass the camera, looking like faster traffic.

import * as THREE from 'three';

const ROAD_SPEED = 28;
const PLAYER_Z   = 5.5;   // world-z of the player mesh
const SPAWN_Z    = -160;
const CULL_Z     =  20;   // objects removed after they pass camera

// ── Car factory ───────────────────────────────────────────────────────────────
function makeCar() {
  const g = new THREE.Group();

  // Body shell
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x546E7A });
  const body    = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 3.8), bodyMat);
  body.position.y = 0.70;
  g.add(body);

  // Cabin
  const cabinMat = new THREE.MeshBasicMaterial({ color: 0x455A64 });
  const cabin    = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.58, 2.1), cabinMat);
  cabin.position.set(0, 1.29, -0.15);
  g.add(cabin);

  // Blue-tinted windows — key visual: "❄️ AC inside"
  const winMat = new THREE.MeshBasicMaterial({
    color: 0x80D8FF, transparent: true, opacity: 0.75
  });
  // Windscreen (rear-facing, toward camera)
  const rear = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.48, 0.06), winMat);
  rear.position.set(0, 1.29, 0.93);     // back of cabin
  g.add(rear);
  // Front windscreen (into scene)
  const front = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.48, 0.06), winMat);
  front.position.set(0, 1.29, -1.19);
  g.add(front);
  // Side windows
  [-0.79, 0.79].forEach(x => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 1.6), winMat);
    sw.position.set(x, 1.29, -0.15);
    g.add(sw);
  });

  return g;
}

// ── Fellow cyclist factory ────────────────────────────────────────────────────
function makeFellowCyclist() {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x43A047 }); // green jersey
  const skinMat = new THREE.MeshBasicMaterial({ color: 0xE0AC69 });
  const rimMat  = new THREE.MeshBasicMaterial({ color: 0x333333 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.48, 0.18), bodyMat);
  body.position.y = 0.85;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), skinMat);
  head.position.y = 1.24;
  g.add(head);

  // Simple bike wheels (facing camera = TorusGeometry in XY plane)
  const wgeo = new THREE.TorusGeometry(0.24, 0.045, 5, 10);
  [-0.28, 0.28].forEach(z => {
    const w = new THREE.Mesh(wgeo, rimMat);
    w.position.set(0, 0.24, z);
    g.add(w);
  });

  return g;
}

// ── HTML flash badge ──────────────────────────────────────────────────────────
function flashCarBadge() {
  // Avoid stacking duplicates
  if (document.getElementById('car-temp-flash')) return;

  const el = document.createElement('div');
  el.id    = 'car-temp-flash';
  el.style.cssText = `
    position: fixed;
    bottom: 36%; left: 50%; transform: translateX(-50%);
    background: rgba(0, 120, 220, 0.88);
    color: #fff; font-size: 0.95rem; font-weight: 700;
    padding: 5px 18px; border-radius: 20px;
    box-shadow: 0 2px 12px rgba(0,80,200,0.5);
    pointer-events: none; z-index: 80;
    animation: carFlashIn 0.25s ease-out;
  `;
  el.textContent = '❄️  28°C inside';
  document.body.appendChild(el);

  setTimeout(() => { el.parentNode?.removeChild(el); }, 1600);
}

// Inject the keyframe once
if (!document.getElementById('car-flash-style')) {
  const s = document.createElement('style');
  s.id    = 'car-flash-style';
  s.textContent = `
    @keyframes carFlashIn {
      from { opacity:0; transform:translateX(-50%) translateY(6px); }
      to   { opacity:1; transform:translateX(-50%) translateY(0); }
    }
  `;
  document.head.appendChild(s);
}

// ── Traffic class ─────────────────────────────────────────────────────────────
export class Traffic {
  constructor(scene) {
    this.scene      = scene;
    this.vehicles   = [];
    this.spawnTimer = 0;
    this.theme      = 'hot';
  }

  setTheme(theme) {
    this.theme = theme;
    this.vehicles.forEach(v => this._dispose(v));
    this.vehicles   = [];
    this.spawnTimer = 0;
  }

  _dispose(v) {
    v.mesh.traverse(obj => {
      if (!obj.isMesh) return;
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => m.dispose());
    });
    this.scene.remove(v.mesh);
  }

  _pickAdjacentLane(avoidLaneIdx) {
    // Pick one of the two non-player lanes (player starts in lane 1, but use both sides)
    const options = [-4, 4];  // outer lane X positions
    return options[Math.floor(Math.random() * options.length)];
  }

  // ── HOT ROUTE = AC CARS (both outer lanes, dense + fast)
  // ── COOL ROUTE = rare fellow cyclists only (no cars)
  _spawnCar(laneX) {
    const mesh = makeCar();
    mesh.position.set(laneX, 0, SPAWN_Z);
    this.scene.add(mesh);
    this.vehicles.push({
      mesh, z: SPAWN_Z, type: 'car', laneX,
      speed: ROAD_SPEED + 28,   // overtakes the player visibly
      hasFlashed: false,
    });
  }

  _spawn() {
    if (this.theme === 'hot') {
      // Always fill BOTH outer lanes so traffic feels oppressive
      this._spawnCar(-4);
      this._spawnCar(4);
      // 40% chance of an extra staggered car mid-lane for extra density
      if (Math.random() < 0.40) {
        const extra = Math.random() < 0.5 ? -4 : 4;
        const mesh  = makeCar();
        mesh.position.set(extra, 0, SPAWN_Z - 30);  // stagger slightly behind
        this.scene.add(mesh);
        this.vehicles.push({
          mesh, z: SPAWN_Z - 30, type: 'car', laneX: extra,
          speed: ROAD_SPEED + 28,
          hasFlashed: false,
        });
      }
    } else {
      // COOL ROUTE: rare fellow cyclists, no cars at all
      if (Math.random() > 0.25) return;
      const laneX = Math.random() > 0.5 ? -3.5 : 3.5;
      const mesh  = makeFellowCyclist();
      mesh.position.set(laneX, 0, SPAWN_Z);
      this.scene.add(mesh);
      this.vehicles.push({
        mesh, z: SPAWN_Z, type: 'cyclist', laneX,
        speed: ROAD_SPEED - 4,
        hasFlashed: false,
      });
    }
  }

  update(dt) {
    // Hot: 1.2 s between waves → dense, oppressive car traffic
    // Cool: 10 s between cyclist spawns → sparse, peaceful
    this.spawnTimer += dt;
    const interval = this.theme === 'hot' ? 1.2 : 10.0;
    if (this.spawnTimer >= interval) {
      this.spawnTimer = 0;
      this._spawn();
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v  = this.vehicles[i];
      v.z     += v.speed * dt;
      v.mesh.position.z = v.z;

      // Flash badge when car draws level with the player
      if (v.type === 'car' && !v.hasFlashed && v.z >= PLAYER_Z - 1.5 && v.z <= PLAYER_Z + 1.5) {
        v.hasFlashed = true;
        flashCarBadge();
      }

      // Cull once past camera
      if (v.z > CULL_Z) {
        this._dispose(v);
        this.vehicles.splice(i, 1);
      }
    }
  }
}

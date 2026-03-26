// collectibles.js — Shade tokens (cool route) + Heat Zones (hot route)
//
// Shade token rule: collected only if |playerX − laneX| ≤ X_THRESHOLD when
//   the token's Z reaches the player.  Misses are silent — no feedback.
//
// Heat zone rule: if the player is in the same lane (same threshold) when
//   the patch reaches player Z, onHit(5) fires and the screen flashes red.
//   Misses are also silent.

import * as THREE from 'three';
import { Road }   from './road.js';

const LANE_X      = Road.LANE_X;   // [−4, 0, 4]
const SPAWN_Z     = -160;
const CULL_Z      =  20;
const PLAYER_Z    = 5.5;
const ROAD_SPEED  = 28;

const X_THRESHOLD = 1.0;
const Z_THRESHOLD = 1.5;

// ── Shade token geometry ────────────────────────────────────────────────────
function makeShadeToken() {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      new THREE.TorusGeometry(0.30, 0.06, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0x00E5FF })
    ),
    new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xB3F0FF })
    )
  );
  g.position.y = 1.0;
  return g;
}

// ── Heat zone geometry ──────────────────────────────────────────────────────
function makeHeatZone() {
  const mat  = new THREE.MeshBasicMaterial({
    color: 0xFF2200, transparent: true, opacity: 0.45, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.0), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.mat = mat;   // stored for shimmer animation
  return g;
}

// ── Red flash overlay ───────────────────────────────────────────────────────
if (!document.getElementById('heat-hit-style')) {
  const s = document.createElement('style');
  s.id = 'heat-hit-style';
  s.textContent = `
    @keyframes heatFlashOut {
      from { opacity:1; }
      to   { opacity:0; }
    }
  `;
  document.head.appendChild(s);
}

function flashHeatHit() {
  if (document.getElementById('heat-hit-flash')) return;
  const el = document.createElement('div');
  el.id = 'heat-hit-flash';
  el.style.cssText = `
    position:fixed; inset:0;
    background:rgba(210,0,0,0.40);
    pointer-events:none; z-index:85;
    animation: heatFlashOut 0.45s ease-out forwards;
  `;
  document.body.appendChild(el);
  setTimeout(() => el.parentNode?.removeChild(el), 500);
}

function showHeatPenaltyText() {
  const el = document.createElement('div');
  el.className = 'heat-penalty-text';
  el.textContent = '-5% Heat Penalty';
  document.body.appendChild(el);
  setTimeout(() => el.parentNode?.removeChild(el), 1100);
}

// ── Collectibles class ──────────────────────────────────────────────────────
export class Collectibles {
  constructor(scene) {
    this.scene = scene;

    // Shade tokens (cool route)
    this._items       = [];
    this._tokenTimer  = 0;
    this._tokenActive = false;
    this.onCollect    = null;   // callback(energyBoost)

    // Heat zones (hot route)
    this._heatItems   = [];
    this._heatTimer   = 0;
    this._heatActive  = false;
    this.onHit        = null;   // callback(energyDamage)
  }

  // ── Public API ────────────────────────────────────────────────────────────

  setActive(val) {
    this._tokenActive = val;
    if (!val) this._clearList(this._items);
  }

  setHeatActive(val) {
    this._heatActive = val;
    if (!val) this._clearList(this._heatItems);
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  _clearList(list) {
    list.forEach(item => { this._dispose(item.mesh); this.scene.remove(item.mesh); });
    list.length = 0;
  }

  _dispose(mesh) {
    mesh.traverse(obj => {
      if (!obj.isMesh) return;
      obj.geometry.dispose();
      (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => m.dispose());
    });
  }

  _spawnToken() {
    const laneX = LANE_X[Math.floor(Math.random() * LANE_X.length)];
    const mesh  = makeShadeToken();
    mesh.position.set(laneX, 0, SPAWN_Z);
    this.scene.add(mesh);
    this._items.push({ mesh, laneX, triggered: false });
  }

  _spawnHeatZone() {
    const laneX = LANE_X[Math.floor(Math.random() * LANE_X.length)];
    const mesh  = makeHeatZone();
    mesh.position.set(laneX, 0, SPAWN_Z);
    this.scene.add(mesh);
    this._heatItems.push({ mesh, laneX, triggered: false });
  }

  // ── Per-frame update ──────────────────────────────────────────────────────
  update(dt, playerX) {
    // ── Shade tokens (cool route) ──
    if (this._tokenActive) {
      this._tokenTimer += dt;
      if (this._tokenTimer >= 2.67) {   // ~50% faster than original 4 s
        this._tokenTimer = 0;
        this._spawnToken();
      }

      for (let i = this._items.length - 1; i >= 0; i--) {
        const item = this._items[i];
        item.mesh.position.z += ROAD_SPEED * dt;
        item.mesh.rotation.y += dt * 2.2;

        const z = item.mesh.position.z;

        if (!item.triggered && z >= PLAYER_Z - Z_THRESHOLD && z <= PLAYER_Z + Z_THRESHOLD) {
          item.triggered = true;
          if (Math.abs(playerX - item.laneX) <= X_THRESHOLD) {
            if (this.onCollect) this.onCollect(8);
            this._dispose(item.mesh);
            this.scene.remove(item.mesh);
            this._items.splice(i, 1);
            continue;
          }
        }

        if (z > CULL_Z) {
          this._dispose(item.mesh);
          this.scene.remove(item.mesh);
          this._items.splice(i, 1);
        }
      }
    }

    // ── Heat zones (hot route) ──
    if (this._heatActive) {
      this._heatTimer += dt;
      if (this._heatTimer >= 2.5) {   // dense enough to force frequent dodging
        this._heatTimer = 0;
        this._spawnHeatZone();
      }

      const t = performance.now() * 0.006;

      for (let i = this._heatItems.length - 1; i >= 0; i--) {
        const item = this._heatItems[i];
        item.mesh.position.z += ROAD_SPEED * dt;

        // Shimmer: pulse opacity between 0.30 and 0.60
        item.mesh.userData.mat.opacity = 0.30 + Math.abs(Math.sin(t + i)) * 0.30;

        const z = item.mesh.position.z;

        if (!item.triggered && z >= PLAYER_Z - Z_THRESHOLD && z <= PLAYER_Z + Z_THRESHOLD) {
          item.triggered = true;
          if (Math.abs(playerX - item.laneX) <= X_THRESHOLD) {
            if (this.onHit) this.onHit(5);
            flashHeatHit();
            showHeatPenaltyText();
            this._dispose(item.mesh);
            this.scene.remove(item.mesh);
            this._heatItems.splice(i, 1);
            continue;
          }
        }

        if (z > CULL_Z) {
          this._dispose(item.mesh);
          this.scene.remove(item.mesh);
          this._heatItems.splice(i, 1);
        }
      }
    }
  }
}

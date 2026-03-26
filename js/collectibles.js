// collectibles.js — Shade tokens that scroll toward the player.
//
// Collection rule: a token is only picked up if the player's currentX is
// within X_THRESHOLD units of the token's lane X WHEN the token's Z depth
// reaches the player (PLAYER_Z ± Z_THRESHOLD).  If the player is in the
// wrong lane the token silently scrolls past and is culled — no energy
// boost, no UI feedback.

import * as THREE from 'three';
import { Road }   from './road.js';

const LANE_X      = Road.LANE_X;   // [−4, 0, 4]
const SPAWN_Z     = -160;
const CULL_Z      =  20;
const PLAYER_Z    = 5.5;
const ROAD_SPEED  = 28;

const X_THRESHOLD = 1.0;   // max lateral offset (world-units) for collection
const Z_THRESHOLD = 1.5;   // z half-window around PLAYER_Z for detection

// ── Token geometry ─────────────────────────────────────────────────────────
function makeShadeToken() {
  const g = new THREE.Group();

  // Outer torus ring — cyan to read as "cool / shade"
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.30, 0.06, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0x00E5FF })
  );

  // Inner glow sphere
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xB3F0FF })
  );

  g.add(ring, sphere);
  g.position.y = 1.0;  // float at ~chest height above road
  return g;
}

// ── Collectibles class ─────────────────────────────────────────────────────
export class Collectibles {
  constructor(scene) {
    this.scene      = scene;
    this.items      = [];
    this.spawnTimer = 0;
    this.active     = false;

    // Set by main.js: called with energy boost amount when a token is collected.
    this.onCollect  = null;
  }

  // Enable or disable the system.  Disabling clears all live tokens.
  setActive(val) {
    this.active = val;
    if (!val) this._clearAll();
  }

  _clearAll() {
    this.items.forEach(item => {
      this._dispose(item.mesh);
      this.scene.remove(item.mesh);
    });
    this.items      = [];
    this.spawnTimer = 0;
  }

  _dispose(mesh) {
    mesh.traverse(obj => {
      if (!obj.isMesh) return;
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => m.dispose());
    });
  }

  _spawn() {
    const laneX = LANE_X[Math.floor(Math.random() * LANE_X.length)];
    const mesh  = makeShadeToken();
    mesh.position.set(laneX, 0, SPAWN_Z);
    this.scene.add(mesh);
    this.items.push({ mesh, laneX, triggered: false });
  }

  // Called every frame during active ride phases.
  // playerX — player.currentX (the smoothly interpolated X position)
  update(dt, playerX) {
    if (!this.active) return;

    // Spawn a token every ~4 s
    this.spawnTimer += dt;
    if (this.spawnTimer >= 4.0) {
      this.spawnTimer = 0;
      this._spawn();
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.mesh.position.z += ROAD_SPEED * dt;

      // Spin for visibility
      item.mesh.rotation.y += dt * 2.2;

      const z = item.mesh.position.z;

      // ── Collision window ──────────────────────────────────────────────
      if (!item.triggered && z >= PLAYER_Z - Z_THRESHOLD && z <= PLAYER_Z + Z_THRESHOLD) {
        item.triggered = true;   // only evaluate once per token

        const dx = Math.abs(playerX - item.laneX);
        if (dx <= X_THRESHOLD) {
          // Player is lane-aligned — collect
          if (this.onCollect) this.onCollect(8);
          this._dispose(item.mesh);
          this.scene.remove(item.mesh);
          this.items.splice(i, 1);
          continue;
        }
        // Player missed — fall through; token scrolls past and is culled below
      }

      // ── Cull once off-screen ──────────────────────────────────────────
      if (z > CULL_Z) {
        this._dispose(item.mesh);
        this.scene.remove(item.mesh);
        this.items.splice(i, 1);
      }
    }
  }
}

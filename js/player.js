// player.js — Cyclist model, lane system, smooth lateral movement
//
// ORIENTATION FIX: camera is at z=10, looking toward −Z.
// "Back of cyclist" (toward camera) = +Z.  "Front" (into scene) = −Z.
// All z-constants below are signed accordingly.

import * as THREE from 'three';
import { Road }   from './road.js';

const LANE_X               = Road.LANE_X;   // [−4, 0, 4]
const LANE_SPEED           = 8;             // world-units / sec for lateral lerp
const LANE_SWITCH_COOLDOWN = 0.18;

// ── Bike geometry (local space) ───────────────────────────────────────────────
// +Z = toward camera  /  −Z = forward (into scene)

const BK_Z  =  0.38;   // back  wheel (rear of bike, toward camera)
const FR_Z  = -0.40;   // front wheel (into scene)
const WHL_Y =  0.28;   // wheel center y — tyre radius 0.28 → bottom touches y=0
const BB_Z  = -0.03;   // bottom bracket  (between wheels, slightly forward)
const BB_Y  =  WHL_Y;
const ST_Z  =  0.17;   // seat tube z    (above rear wheel, toward camera)
const ST_Y  =  0.85;   // seat-top height
const HT_Z  = -0.36;   // head tube z    (above front wheel, into scene)
const HT_Y  =  0.84;   // head-tube top height

// ── Tube helper ───────────────────────────────────────────────────────────────
// Creates a thin box-tube from (y1,z1) to (y2,z2) in the local YZ plane.
function tube(y1, z1, y2, z2, thickness, mat) {
  const dy  = y2 - y1, dz = z2 - z1;
  const len = Math.sqrt(dy * dy + dz * dz);
  const m   = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, len), mat);
  m.position.set(0, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
  m.rotation.x = -Math.atan2(dy, dz);  // align long axis along (dz, dy)
  return m;
}

// ── Cyclist geometry ──────────────────────────────────────────────────────────
function buildCyclist() {
  const group    = new THREE.Group();
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x1A1A2E });

  // ── Wheels ────────────────────────────────────────────────────────────────
  const tyreGeo = new THREE.TorusGeometry(WHL_Y,        0.028, 6, 14);
  const rimGeo  = new THREE.TorusGeometry(WHL_Y * 0.5,  0.013, 6, 10);
  const tyreMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const rimMat  = new THREE.MeshBasicMaterial({ color: 0x888888 });

  function makeWheel(zOff) {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(tyreGeo, tyreMat));
    w.add(new THREE.Mesh(rimGeo,  rimMat));
    w.position.set(0, WHL_Y, zOff);
    // TorusGeometry lies in XY plane → ring faces camera (+Z direction). ✓
    // Slight static Y-rotation so we always see a slim profile rather than
    // the full head-on disc, which reads as artificially 'fat' when the
    // player is in the centre lane and the camera is directly behind.
    w.rotation.y = 0.15;
    return w;
  }

  const backWheel  = makeWheel(BK_Z);
  const frontWheel = makeWheel(FR_Z);
  group.add(backWheel, frontWheel);
  group.userData.wheels = [backWheel, frontWheel];

  // ── Frame tubes ────────────────────────────────────────────────────────────
  // Chain stay: rear axle → bottom bracket
  group.add(tube(BB_Y, BK_Z,  BB_Y, BB_Z,  0.050, frameMat));
  // Seat tube: bottom bracket → seat top (slight rear tilt)
  group.add(tube(BB_Y, BB_Z,  ST_Y, ST_Z,  0.055, frameMat));
  // Top tube: seat top → head tube (nearly horizontal)
  group.add(tube(ST_Y, ST_Z,  HT_Y, HT_Z,  0.048, frameMat));
  // Down tube: bottom bracket → head tube (steep diagonal)
  group.add(tube(BB_Y, BB_Z,  HT_Y, HT_Z,  0.048, frameMat));
  // Seat stay: seat top → rear axle (rear brace)
  group.add(tube(ST_Y, ST_Z, WHL_Y, BK_Z,  0.035, frameMat));

  // ── Handlebar + stem ──────────────────────────────────────────────────────
  const handleMat = new THREE.MeshBasicMaterial({ color: 0x2A2A2A });

  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.04), handleMat);
  stem.position.set(0, HT_Y + 0.04, HT_Z - 0.03);
  group.add(stem);

  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.055), handleMat);
  handlebar.position.set(0, HT_Y + 0.10, HT_Z - 0.05);
  group.add(handlebar);

  // ── Rider ──────────────────────────────────────────────────────────────────
  const bodyMat   = new THREE.MeshBasicMaterial({ color: 0x1565C0 });
  const skinMat   = new THREE.MeshBasicMaterial({ color: 0xE0AC69 });
  const helmetMat = new THREE.MeshBasicMaterial({ color: 0xFF6F00 });
  const legMat    = new THREE.MeshBasicMaterial({ color: 0x263238 });

  // Torso — upright delivery-worker posture (less aggressive racing tuck)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.50, 0.20), bodyMat);
  body.position.set(0, ST_Y + 0.24, ST_Z);
  body.rotation.x = -0.10;   // slight forward lean, mostly upright
  group.userData.body = body;  // stored for sway animation
  group.add(body);

  // Arms — reach forward toward handlebar; rotation reduced to match upright torso
  const armGeo = new THREE.BoxGeometry(0.09, 0.30, 0.09);
  [-0.14, 0.14].forEach(dx => {
    const arm = new THREE.Mesh(armGeo, skinMat);
    arm.position.set(dx, ST_Y + 0.16, ST_Z - 0.22);
    arm.rotation.x = -0.65;   // less aggressive forward reach to match upright posture
    group.add(arm);
  });

  // Head — above handlebar region
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), skinMat);
  head.position.set(0, HT_Y + 0.30, HT_Z + 0.08);
  group.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.20, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
    helmetMat
  );
  helmet.position.copy(head.position);
  group.add(helmet);

  // Legs — pedal above bottom bracket
  const legGeo = new THREE.BoxGeometry(0.10, 0.36, 0.09);
  const legL   = new THREE.Mesh(legGeo, legMat);
  const legR   = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.09, BB_Y + 0.22, BB_Z + 0.04);
  legR.position.set( 0.09, BB_Y + 0.22, BB_Z + 0.04);
  group.add(legL, legR);
  group.userData.legL          = legL;
  group.userData.legR          = legR;
  group.userData.pedalOriginY  = BB_Y + 0.22;
  group.userData.pedalOriginZ  = BB_Z + 0.04;

  return group;
}

// ── Player class ──────────────────────────────────────────────────────────────
export class Player {
  constructor(scene) {
    this.scene    = scene;
    this.laneIdx  = 1;
    this.targetX  = LANE_X[1];
    this.currentX = LANE_X[1];
    this.cooldown = 0;
    this.pedalT   = 0;

    this.mesh = buildCyclist();
    this.mesh.position.set(this.currentX, 0, 5.5);
    scene.add(this.mesh);
  }

  moveLeft() {
    if (this.cooldown > 0 || this.laneIdx <= 0) return false;
    this.laneIdx--;
    this.targetX  = LANE_X[this.laneIdx];
    this.cooldown = LANE_SWITCH_COOLDOWN;
    return true;
  }

  moveRight() {
    if (this.cooldown > 0 || this.laneIdx >= LANE_X.length - 1) return false;
    this.laneIdx++;
    this.targetX  = LANE_X[this.laneIdx];
    this.cooldown = LANE_SWITCH_COOLDOWN;
    return true;
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;

    // Smooth lateral lerp
    this.currentX        += (this.targetX - this.currentX) * Math.min(1, LANE_SPEED * dt);
    this.mesh.position.x  = this.currentX;

    // Lane-change tilt on the whole group
    const tiltTarget      = (this.targetX - this.currentX) * 0.10;
    this.mesh.rotation.z += (tiltTarget - this.mesh.rotation.z) * 0.15;

    // Pedal animation
    this.pedalT += dt * 3.5;
    const { legL, legR, pedalOriginY: oy, pedalOriginZ: oz, body } = this.mesh.userData;

    legL.position.y = oy + Math.sin(this.pedalT)           * 0.13;
    legL.position.z = oz + Math.cos(this.pedalT)           * 0.11;
    legR.position.y = oy + Math.sin(this.pedalT + Math.PI) * 0.13;
    legR.position.z = oz + Math.cos(this.pedalT + Math.PI) * 0.11;

    // Upper-body sway synced with pedal phase (subtle L/R rock)
    if (body) body.rotation.z = Math.sin(this.pedalT) * 0.04;

    // Wheel spin
    this.mesh.userData.wheels.forEach(w => { w.rotation.z -= dt * 8; });
  }

  get lane() { return this.laneIdx; }
}

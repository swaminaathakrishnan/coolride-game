// main.js — Full state machine: TITLE → SELECT → RIDE_HOT → EXHAUSTION →
//           TRANSITION → RIDE_COOL → RESULTS (→ SELECT or TITLE)

import { Renderer }     from './renderer.js';
import { Road }         from './road.js';
import { Player }       from './player.js';
import { Environment }  from './environment.js';
import { HUD }          from './hud.js';
import { Input }        from './input.js';
import { ROUTES }       from './data/routes.js';
import { Screens }      from './screens.js';
import { Traffic }      from './traffic.js';
import { Collectibles } from './collectibles.js';

// ── State enum ────────────────────────────────────────────────────────────────
const STATE = {
  TITLE:      'title',
  SELECT:     'select',
  RIDE_HOT:   'ride_hot',
  EXHAUSTION:  'exhaustion',
  TRANSITION: 'transition',
  RIDE_COOL:  'ride_cool',
  RESULTS:    'results',
};

// ── Energy drain model ────────────────────────────────────────────────────────
function wbgtBaseDrain(wbgt) {
  if (wbgt < 28) return 0.30;
  if (wbgt < 30) return 0.80;
  if (wbgt < 32) return 1.80;
  return 3.00;
}

// Amplifiers exaggerate the real ~0.3–0.4 °C WBGT delta so the contrast is
// visceral in 30–55 seconds. Real values shown accurately on results screen.
function segmentDrainRate(seg, phaseKey) {
  const base = wbgtBaseDrain(seg.wbgt);
  const amp  = phaseKey === 'standard' ? 2.5 : 1.2;
  let   mod  = 1.0;
  if (phaseKey === 'cool') {
    if (seg.shade > 0.30) mod *= 0.50;
    if (seg.water)         mod *= 0.75;
    if (seg.pcn)           mod *= 0.85;
  }
  return base * amp * mod;
}

// ── Module globals ────────────────────────────────────────────────────────────
let renderer, road, player, environment, hud, screens, traffic, collectibles;

let state          = STATE.TITLE;
let energy         = 100;
let elapsed        = 0;
let activePhaseKey = 'standard';
let activePhase    = null;
let currentSegIdx  = -1;
let currentSeg     = null;

// Player selection (set when SELECT completes)
let selection = {
  routeKey:     'cbd',
  personaIdx:   0,
  vehicleIdx:   0,
  personaLabel: '🏍️ Delivery Worker',
  vehicleLabel: 'Bicycle',
};

// End-of-phase energy snapshots for results screen
let hotEnergyFinal  = 100;
let coolEnergyFinal = 100;

let lastTime   = null;
let paused     = false;

let fpsFrames  = 0;
let fpsElapsed = 0;
const fpsDisplay   = document.getElementById('fps-counter');
const pauseOverlay = document.getElementById('pause-overlay');

// Lane-change edge detection
let prevLeft = false, prevRight = false;

// ── Helpers ───────────────────────────────────────────────────────────────────
function setPaused(val) {
  paused = val;
  pauseOverlay.classList.toggle('hidden', !paused);
  if (!paused) lastTime = null;
}

function resolveSegIdx(elapsedSec, phase) {
  const n = phase.segments.length;
  return Math.floor(Math.min(elapsedSec / phase.gameTime, 0.9999) * n);
}

function applySky(phaseKey, energyPct) {
  if (phaseKey === 'standard') {
    const h = 1 - energyPct / 100;
    renderer.scene.background.setRGB(1, (179 - h * 80) / 255, (71 - h * 60) / 255);
  } else {
    renderer.scene.background.setHex(0x87CEEB);
  }
  renderer.scene.fog.color.copy(renderer.scene.background);
}

// ── Phase transitions ─────────────────────────────────────────────────────────
function startHotRoute() {
  activePhaseKey = 'standard';
  activePhase    = ROUTES[selection.routeKey].standard;
  state          = STATE.RIDE_HOT;
  energy         = 100;
  elapsed        = 0;
  currentSegIdx  = -1;
  currentSeg     = null;
  lastTime       = null;
  paused         = false;
  pauseOverlay.classList.add('hidden');

  road.setTheme('hot');
  environment.setTheme('hot');
  traffic.setTheme('hot');
  collectibles.setActive(false);
  collectibles.setHeatActive(true);
  collectibles.onHit = dmg => { energy = Math.max(0, energy - dmg); };
  renderer.showSkyline(selection.routeKey === 'cbd');
  hud.show();
  hud.setRouteLabel('hot', ROUTES[selection.routeKey].name);
  hud.setEnergy(100);
  hud.setProgress(0);
  hud.setWBGT(activePhase.segments[0].wbgt);
  applySky('standard', 100);
}

function startCoolRoute() {
  activePhaseKey = 'cool';
  activePhase    = ROUTES[selection.routeKey].cool;
  state          = STATE.RIDE_COOL;
  energy         = 100;
  elapsed        = 0;
  currentSegIdx  = -1;
  currentSeg     = null;
  lastTime       = null;

  road.setTheme('cool');
  environment.setTheme('cool');
  traffic.setTheme('cool');
  collectibles.setHeatActive(false);
  collectibles.setActive(true);
  collectibles.onCollect = boost => { energy = Math.min(100, energy + boost); };
  renderer.showSkyline(selection.routeKey === 'cbd');
  hud.show();
  hud.setRouteLabel('cool', ROUTES[selection.routeKey].name);
  hud.setEnergy(100);
  hud.setProgress(0);
  hud.setWBGT(activePhase.segments[0].wbgt);
  applySky('cool', 100);
}

// ── Exhaustion overlay ────────────────────────────────────────────────────────
function enterExhaustion() {
  state          = STATE.EXHAUSTION;
  hotEnergyFinal = 0;

  if (!document.getElementById('exhaustion-style')) {
    const s = document.createElement('style');
    s.id = 'exhaustion-style';
    s.textContent = `
      @keyframes ex-pulse {
        from { background: rgba(180,0,0,0.65); }
        to   { background: rgba(220,20,20,0.82); }
      }
      #exhaustion-overlay { animation: ex-pulse 0.75s ease-in-out infinite alternate; }
    `;
    document.head.appendChild(s);
  }

  const div = document.createElement('div');
  div.id = 'exhaustion-overlay';
  div.style.cssText = `
    position:fixed; inset:0;
    background:rgba(180,0,0,0.65);
    display:flex; flex-direction:column;
    align-items:center; justify-content:center;
    color:#fff; font-size:1.75rem; font-weight:700;
    text-align:center; text-shadow:0 2px 10px rgba(0,0,0,0.85);
    z-index:90; pointer-events:none;
  `;
  div.innerHTML = `
    ⚠️&nbsp;Heat Exhaustion
    <span style="font-size:1rem;font-weight:400;opacity:0.92;margin-top:14px;display:block;line-height:1.5">
      This is what happens without thermal-aware routing.
    </span>
    <span style="font-size:0.8rem;font-weight:300;opacity:0.70;margin-top:8px;display:block">
      Switching to the CoolRide route&nbsp;…
    </span>
  `;
  document.body.appendChild(div);

  setTimeout(() => {
    document.body.removeChild(div);
    // Brief transition screen before cool route
    hud.hide();
    const route = ROUTES[selection.routeKey];
    state = STATE.TRANSITION;
    screens.showTransition({
      energy:      0,
      avgWBGT:     route.standard.avgWBGT,
      ambientTemp: route.standard.ambientTemp,
    });
  }, 3000);
}

// ── INIT ──────────────────────────────────────────────────────────────────────
function init() {
  const canvas = document.getElementById('game-canvas');

  renderer     = new Renderer(canvas);
  road         = new Road(renderer.scene);
  player       = new Player(renderer.scene);
  environment  = new Environment(renderer.scene);
  traffic      = new Traffic(renderer.scene);
  collectibles = new Collectibles(renderer.scene);
  hud          = new HUD();
  screens      = new Screens();

  // Wire screen callbacks
  screens.onSelectDone = sel => {
    selection = sel;
    state     = STATE.RIDE_HOT;
    hud.show();
    startHotRoute();
  };

  screens.onTransitionDone = () => {
    startCoolRoute();
  };

  screens.onResultsRestart = () => {
    state = STATE.SELECT;
    hud.hide();
    screens.showSelect();
  };

  screens.onResultsTitle = () => {
    state = STATE.TITLE;
    hud.hide();
    screens.showTitle();
  };

  // Controls hint (visible during rides)
  const hint = document.createElement('div');
  hint.id = 'controls-hint';
  hint.textContent = '← → / A D  change lanes   |   ESC / Space  pause';
  document.body.appendChild(hint);

  // Start on title screen
  screens.showTitle();
  requestAnimationFrame(loop);
}

// ── GAME LOOP ─────────────────────────────────────────────────────────────────
function loop(timestamp) {
  requestAnimationFrame(loop);

  // Pause only during active riding; Space must not interfere with screen navigation
  const isRiding = state === STATE.RIDE_HOT || state === STATE.RIDE_COOL;
  if (isRiding) {
    if (Input.justPressed('Escape') || Input.justPressed('Space') || Input.justPressed('KeyP')) {
      setPaused(!paused);
    }
  }
  Input.tick();

  if (paused) {
    renderer.render();
    return;
  }

  if (lastTime === null) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  fpsFrames++;
  fpsElapsed += dt;
  if (fpsElapsed >= 0.5) {
    fpsDisplay.textContent = `${Math.round(fpsFrames / fpsElapsed)} fps`;
    fpsFrames = 0; fpsElapsed = 0;
  }

  // Game logic only runs during the two ride states
  if (isRiding && state !== STATE.EXHAUSTION) update(dt);

  renderer.render();
}

// ── UPDATE ────────────────────────────────────────────────────────────────────
function update(dt) {
  // Lane changes
  const leftNow  = !!Input.left;
  const rightNow = !!Input.right;
  if (leftNow  && !prevLeft)  player.moveLeft();
  if (rightNow && !prevRight) player.moveRight();
  prevLeft  = leftNow;
  prevRight = rightNow;

  road.update(dt);
  player.update(dt);
  environment.update(dt);
  traffic.update(dt);
  collectibles.update(dt, player.currentX);
  renderer.updateBob(elapsed);

  // Segment tracking — equal-time slicing
  elapsed += dt;
  const newIdx = resolveSegIdx(elapsed, activePhase);
  if (newIdx !== currentSegIdx) {
    currentSegIdx = newIdx;
    currentSeg    = activePhase.segments[currentSegIdx];
    hud.setWBGT(currentSeg.wbgt);
    environment.setSegmentData(currentSeg);
  }

  if (currentSeg) {
    energy = Math.max(0, energy - segmentDrainRate(currentSeg, activePhaseKey) * dt);
  }

  hud.setEnergy(energy);
  hud.setProgress(elapsed / activePhase.gameTime);
  applySky(activePhaseKey, energy);

  // ── End conditions ──
  if (state === STATE.RIDE_HOT) {
    if (energy <= 0) {
      enterExhaustion();
    } else if (elapsed >= activePhase.gameTime) {
      hotEnergyFinal = energy;
      hud.hide();
      state = STATE.TRANSITION;
      screens.showTransition({
        energy:      hotEnergyFinal,
        avgWBGT:     ROUTES[selection.routeKey].standard.avgWBGT,
        ambientTemp: ROUTES[selection.routeKey].standard.ambientTemp,
      });
    }

  } else if (state === STATE.RIDE_COOL) {
    if (elapsed >= activePhase.gameTime) {
      coolEnergyFinal = energy;
      hud.hide();
      state = STATE.RESULTS;
      screens.showResults(
        { energy: hotEnergyFinal  },
        { energy: coolEnergyFinal },
        selection
      );
    }
  }
}

init();

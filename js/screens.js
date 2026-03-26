// screens.js — Title, Select, Transition, Results screens
// Each screen registers/removes its own keydown handler so no input bleeds
// between states. All data binding is explicit — no innerHTML with live data.

import { ROUTES } from './data/routes.js';

// ── Static data ──────────────────────────────────────────────────────────────
const PERSONAS = [
  { emoji: '🏍️', label: 'Delivery Worker',    desc: '6+ hours in the heat. Every break costs income.' },
  { emoji: '👷', label: 'Migrant Worker',      desc: 'Commuting to worksites via active mobility.' },
  { emoji: '🎓', label: 'Student Commuter',    desc: 'Cycling to school in peak heat hours.' },
  { emoji: '👴', label: 'Elderly Resident',    desc: 'Navigating to medical appointments.' },
  { emoji: '🚴', label: 'Recreational Cyclist',desc: 'Weekend rides, route choice freedom.' },
  { emoji: '🏙️', label: 'Urban Planner',      desc: 'See what your residents experience.' },
];

const VEHICLES = [
  { emoji: '🚲', label: 'Bicycle' },
  { emoji: '🛴', label: 'E-Scooter' },
  { emoji: '📦', label: 'Delivery Bike' },
];

const ROUTE_KEYS  = ['changi', 'cbd', 'punggol'];
const DIFF_STARS  = { easy: '⭐ Easy', moderate: '⭐⭐ Moderate', hard: '⭐⭐⭐ Hard' };
const DELTA_MSG   = {
  changi:  '−1.67°C cooler ambient. Worth the extra 9 minutes.',
  cbd:     '−0.37°C cooler ambient. Worth the extra 11 minutes.',
  punggol: '−2.13°C cooler ambient. Worth the extra time.',
};

const $ = id => document.getElementById(id);

// ── Screens class ─────────────────────────────────────────────────────────────
export class Screens {
  constructor() {
    // Callbacks set by main.js
    this.onSelectDone     = null;  // ({ routeKey, personaIdx, vehicleIdx, personaLabel, vehicleLabel })
    this.onTransitionDone = null;  // ()
    this.onResultsRestart = null;  // () — go back to SELECT
    this.onResultsTitle   = null;  // () — go back to TITLE

    this._keyFn           = null;  // currently active keydown handler
    this._autoTimer       = null;  // transition auto-advance interval

    // Selection cursor state
    this._step            = 0;     // 0=persona 1=vehicle 2=route
    this._sel             = { personaIdx: 0, vehicleIdx: 0, routeIdx: 0 };

    // Warm up the title temp animation
    this._titleTempDir    = 1;
    this._titleTemp       = 35.0;
    this._titleTempTimer  = null;
  }

  // ── Low-level helpers ───────────────────────────────────────────────────────
  _hideAll() {
    ['title', 'select', 'transition', 'results'].forEach(id =>
      $(`screen-${id}`).classList.add('hidden')
    );
    this._removeKey();
    if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = null; }
    if (this._titleTempTimer) { clearInterval(this._titleTempTimer); this._titleTempTimer = null; }
  }

  _setKey(fn) {
    this._removeKey();
    this._keyFn = fn;
    window.addEventListener('keydown', this._keyFn);
  }

  _removeKey() {
    if (this._keyFn) { window.removeEventListener('keydown', this._keyFn); this._keyFn = null; }
  }

  // ── TITLE ───────────────────────────────────────────────────────────────────
  showTitle() {
    this._hideAll();
    $('screen-title').classList.remove('hidden');

    // Gently animate the temperature badge ±0.3 °C
    this._titleTempTimer = setInterval(() => {
      this._titleTemp += this._titleTempDir * 0.1;
      if (this._titleTemp >= 35.4) this._titleTempDir = -1;
      if (this._titleTemp <= 34.6) this._titleTempDir =  1;
      const el = $('title-temp-val');
      if (el) el.textContent = this._titleTemp.toFixed(1);
    }, 200);

    this._setKey(e => {
      if (e.code === 'Enter' || e.code === 'Space') this.showSelect();
    });
  }

  // ── SELECT (3 steps) ────────────────────────────────────────────────────────
  showSelect() {
    this._hideAll();
    this._step = 0;
    this._sel  = { personaIdx: 0, vehicleIdx: 0, routeIdx: 0 };
    $('screen-select').classList.remove('hidden');
    this._renderStep();
    this._setKey(e => this._onSelectKey(e));
  }

  _renderStep() {
    const s = this._step;
    const stepNames = ['persona', 'vehicle', 'route'];

    // Step title
    const titles = ['Choose Your Rider', 'Choose Your Vehicle', 'Choose Your Route'];
    $('select-step-title').textContent = `Step ${s + 1} of 3: ${titles[s]}`;

    // Breadcrumb highlights
    ['crumb-0', 'crumb-1', 'crumb-2'].forEach((id, i) => {
      const el = $(id);
      el.classList.remove('active', 'done');
      if (i === s)   el.classList.add('active');
      if (i < s)     el.classList.add('done');
    });

    // Show/hide step panels
    stepNames.forEach((name, i) => {
      $(`step-${name}`).classList.toggle('hidden', i !== s);
    });

    // Render cards for active step
    if (s === 0) this._renderCards('persona-grid', PERSONAS, this._sel.personaIdx,
      p => `<div class="card-emoji">${p.emoji}</div>
            <div class="card-label">${p.label}</div>
            <div class="card-desc">${p.desc}</div>`);

    if (s === 1) this._renderCards('vehicle-grid', VEHICLES, this._sel.vehicleIdx,
      v => `<div class="card-emoji">${v.emoji}</div>
            <div class="card-label">${v.label}</div>`);

    if (s === 2) {
      const items = ROUTE_KEYS.map(key => ({
        emoji: key === 'changi' ? '🌅' : key === 'cbd' ? '🏙️' : '💧',
        label: ROUTES[key].name,
        desc:  ROUTES[key].subtitle,
        diff:  DIFF_STARS[ROUTES[key].difficulty] || '',
      }));
      this._renderCards('route-grid', items, this._sel.routeIdx,
        r => `<div class="card-emoji">${r.emoji}</div>
              <div class="card-label">${r.label}</div>
              <div class="card-desc">${r.desc}</div>
              <div class="card-diff">${r.diff}</div>`);
    }
  }

  _renderCards(gridId, items, selectedIdx, tplFn) {
    const grid = $(gridId);
    grid.innerHTML = '';
    items.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'select-card' + (i === selectedIdx ? ' selected' : '');
      card.innerHTML = tplFn(item);
      grid.appendChild(card);
    });
  }

  _onSelectKey(e) {
    const maxes  = [PERSONAS.length - 1, VEHICLES.length - 1, ROUTE_KEYS.length - 1];
    const keys   = ['personaIdx', 'vehicleIdx', 'routeIdx'];
    const s      = this._step;
    const selKey = keys[s];

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this._sel[selKey] = Math.max(0, this._sel[selKey] - 1);
      this._renderStep();
      e.preventDefault();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this._sel[selKey] = Math.min(maxes[s], this._sel[selKey] + 1);
      this._renderStep();
      e.preventDefault();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (s < 2) {
        this._step++;
        this._renderStep();
      } else {
        this._hideAll();
        this.onSelectDone?.({
          routeKey:     ROUTE_KEYS[this._sel.routeIdx],
          personaIdx:   this._sel.personaIdx,
          vehicleIdx:   this._sel.vehicleIdx,
          personaLabel: `${PERSONAS[this._sel.personaIdx].emoji} ${PERSONAS[this._sel.personaIdx].label}`,
          vehicleLabel: VEHICLES[this._sel.vehicleIdx].label,
        });
      }
    } else if (e.code === 'Escape' && s > 0) {
      this._step--;
      this._renderStep();
      e.preventDefault();
    }
  }

  // ── TRANSITION ──────────────────────────────────────────────────────────────
  // hotStats: { energy, avgWBGT, ambientTemp }
  showTransition(hotStats) {
    this._hideAll();
    $('screen-transition').classList.remove('hidden');

    // Fill stats
    $('trans-energy').textContent = `${Math.round(hotStats.energy)}%`;
    $('trans-wbgt').textContent   = `${hotStats.avgWBGT.toFixed(2)}°C`;
    $('trans-temp').textContent   = `${hotStats.ambientTemp.toFixed(1)}°C`;

    // Countdown 20 → 0 with auto-advance. ENTER skips immediately.
    let remaining = 20;
    $('trans-countdown').textContent = remaining;

    this._autoTimer = setInterval(() => {
      remaining--;
      const el = $('trans-countdown');
      if (el) el.textContent = remaining;
      if (remaining <= 0) this._doTransition();
    }, 1000);

    this._setKey(e => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this._doTransition();
      }
    });
  }

  _doTransition() {
    this._hideAll();
    this.onTransitionDone?.();
  }

  // ── RESULTS ─────────────────────────────────────────────────────────────────
  // hotStats:  { energy }
  // coolStats: { energy }
  // selection: { routeKey, personaLabel }
  showResults(hotStats, coolStats, selection) {
    this._hideAll();
    $('screen-results').classList.remove('hidden');

    const route = ROUTES[selection.routeKey];

    $('results-persona').textContent = `As a ${selection.personaLabel}`;

    // Hot column — mix of route data + live player result
    $('res-hot-time').textContent    = route.standard.realTime;
    $('res-hot-temp').textContent    = `${route.standard.ambientTemp.toFixed(1)}°C`;
    $('res-hot-wbgt').textContent    = `${route.standard.avgWBGT.toFixed(2)}°C`;
    $('res-hot-energy').textContent  = `${Math.round(hotStats.energy)}%`;
    $('res-hot-comfort').textContent = _stars(route.standard.comfortScore);

    // Cool column
    $('res-cool-time').textContent   = route.cool.realTime;
    $('res-cool-temp').textContent   = `${route.cool.ambientTemp.toFixed(1)}°C`;
    $('res-cool-wbgt').textContent   = `${route.cool.avgWBGT.toFixed(2)}°C`;
    $('res-cool-energy').textContent = `${Math.round(coolStats.energy)}%`;
    $('res-cool-comfort').textContent = _stars(route.cool.comfortScore);

    // Delta message
    $('results-delta').textContent = DELTA_MSG[selection.routeKey] ?? '';

    this._setKey(e => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this._hideAll();
        this.onResultsRestart?.();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this._hideAll();
        this.onResultsTitle?.();
      }
    });
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────
function _stars(n) {
  return '★'.repeat(Math.max(0, Math.min(5, n))) +
         '☆'.repeat(Math.max(0, 5 - Math.min(5, n)));
}

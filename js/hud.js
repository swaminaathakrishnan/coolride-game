// hud.js — Energy bar, WBGT display, progress bar, comfort emoji

const $ = id => document.getElementById(id);

export class HUD {
  constructor() {
    this.energy   = 100;    // 0–100 %
    this.maxEnergy = 100;
    this.progress = 0;      // 0–1
    this.wbgt     = 28.3;
    this._visible = false;
  }

  show() {
    $('hud').classList.remove('hidden');
    this._visible = true;
  }

  hide() {
    $('hud').classList.add('hidden');
    this._visible = false;
  }

  // routeName: e.g. 'CBD' or 'Changi' — shown as prefix in the banner
  setRouteLabel(type, routeName = '') {
    const el     = $('route-label');
    const prefix = routeName ? `${routeName.toUpperCase()}: ` : '';
    if (type === 'cool') {
      el.textContent = `🟢 ${prefix}COOLRIDE ROUTE`;
      el.className   = 'route-cool';
      $('progress-bar').style.background = '#00E676';
    } else {
      el.textContent = `🔴 ${prefix}STANDARD ROUTE`;
      el.className   = 'route-hot';
      $('progress-bar').style.background = '#FF1744';
    }
  }

  setEnergy(pct) {
    this.energy = Math.max(0, Math.min(100, pct));
    const bar = $('energy-bar');
    bar.style.width = `${this.energy}%`;
    $('energy-pct').textContent = `${Math.round(this.energy)}%`;

    bar.classList.remove('warn', 'crit');
    if (this.energy < 30) bar.classList.add('crit');
    else if (this.energy < 60) bar.classList.add('warn');

    // Comfort emoji
    let emoji = '😊';
    if (this.energy < 25) emoji = '🥵';
    else if (this.energy < 50) emoji = '😰';
    else if (this.energy < 75) emoji = '😐';
    $('comfort-emoji').textContent = emoji;
  }

  setWBGT(val) {
    this.wbgt = val;
    $('wbgt-val').textContent = `${val.toFixed(1)}°C`;
  }

  setProgress(t) {
    this.progress = Math.max(0, Math.min(1, t));
    $('progress-bar').style.width = `${this.progress * 100}%`;
  }
}

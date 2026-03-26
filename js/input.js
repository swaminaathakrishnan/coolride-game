// input.js — Keyboard state tracker (keyboard-first, Phase 1)

const keys = {};

window.addEventListener('keydown', e => { keys[e.code] = true; });
window.addEventListener('keyup',   e => { keys[e.code] = false; });

export const Input = {
  isDown(code) { return !!keys[code]; },

  // Convenience aliases
  get left()  { return keys['ArrowLeft']  || keys['KeyA']; },
  get right() { return keys['ArrowRight'] || keys['KeyD']; },
  get up()    { return keys['ArrowUp']    || keys['KeyW']; },
  get down()  { return keys['ArrowDown']  || keys['KeyS']; },
  get enter() { return keys['Enter'] || keys['Space']; },

  // Edge-detection helper (call once per frame)
  _prev: {},
  justPressed(code) {
    const now = !!keys[code];
    const prev = !!this._prev[code];
    this._prev[code] = now;
    return now && !prev;
  },
  tick() {
    // Copy current state to prev at end of frame
    Object.assign(this._prev, keys);
  }
};

// renderer.js — Three.js scene, camera, renderer setup

import * as THREE from 'three';

// ── CBD skyline texture (generated once, reused) ───────────────────────────
// Draws a procedural building silhouette on a 1024×256 canvas.
// Buildings are dark, semi-lit windows are added for urban depth.
// Alpha channel is transparent above the skyline so the sky shows through.
let _skylineTexture = null;

function buildSkylineTexture() {
  if (_skylineTexture) return _skylineTexture;

  const W = 1024, H = 256;
  const cvs = document.createElement('canvas');
  cvs.width = W; cvs.height = H;
  const ctx = cvs.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Building silhouette colour — near-black navy matching the CBD night palette
  const BLDG_COLOR   = '#111827';
  const WINDOW_COLOR = 'rgba(255,220,120,0.55)';  // warm amber lit windows

  // Deterministic-ish building layout: vary seed by walking across the canvas
  const rng = (() => { let s = 42; return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; }; })();

  let x = 0;
  while (x < W) {
    const bw = Math.floor(18 + rng() * 52);   // building width 18–70 px
    const bh = Math.floor(70 + rng() * 180);  // building height 70–250 px
    const bx = x + 1;

    // Building body
    ctx.fillStyle = BLDG_COLOR;
    ctx.fillRect(bx, H - bh, bw - 2, bh);

    // Window grid (skip very narrow buildings)
    if (bw >= 24) {
      const cols     = Math.max(1, Math.floor((bw - 8) / 12));
      const rows     = Math.max(1, Math.floor((bh - 12) / 16));
      const cellW    = (bw - 8) / cols;
      const cellH    = (bh - 12) / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rng() > 0.45) continue;   // ~55% of windows are lit
          const wx = bx + 4 + c * cellW + 1;
          const wy = H - bh + 6 + r * cellH + 1;
          ctx.fillStyle = WINDOW_COLOR;
          ctx.fillRect(wx, wy, cellW - 3, cellH - 3);
        }
      }
    }

    x += bw + rng() * 6;   // small gap between buildings
  }

  _skylineTexture = new THREE.CanvasTexture(cvs);
  return _skylineTexture;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xFFB347); // warm sky (hot route default)

    // Fog to fade road into distance — enhances vanishing-point illusion
    this.scene.fog = new THREE.Fog(0xFFB347, 60, 220);

    // Camera — Road-Rash perspective.
    const w = window.innerWidth, h = window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(70, w / h, 0.1, 500);
    this.camera.position.set(0, 2.2, 10);
    this.camera.lookAt(0, 0.5, -200);

    // WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'default'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(w, h);

    // CBD skyline mesh (created lazily)
    this._skylineMesh = null;

    // Resize handler
    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setSkyColor(hex, fogHex) {
    this.scene.background.setHex(hex);
    this.scene.fog.color.setHex(fogHex ?? hex);
  }

  // Show or hide the CBD skyline silhouette.
  // Called by main.js at each route start: showSkyline(routeKey === 'cbd')
  showSkyline(visible) {
    if (visible) {
      if (!this._skylineMesh) {
        this._skylineMesh = this._buildSkylineMesh();
        this.scene.add(this._skylineMesh);
      }
      this._skylineMesh.visible = true;
    } else {
      if (this._skylineMesh) this._skylineMesh.visible = false;
    }
  }

  // Build a wide flat plane at the far fog boundary, textured with the
  // procedural skyline.  Positioned so buildings sit just above the road
  // horizon — purely additive visual, zero gameplay cost.
  _buildSkylineMesh() {
    const tex  = buildSkylineTexture();
    const mat  = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, alphaTest: 0.05, depthWrite: false,
    });
    // Width 380 fills the view at z=-180; height 22 covers buildings up to ~20 u tall.
    const geo  = new THREE.PlaneGeometry(380, 22);
    const mesh = new THREE.Mesh(geo, mat);
    // Place at the fog edge; raise centre so bottom edge sits at y≈0 (road horizon)
    mesh.position.set(0, 11, -180);
    return mesh;
  }

  // Called every frame during rides with the phase-elapsed time.
  updateBob(elapsed) {
    this.camera.position.y = 2.2 + Math.sin(elapsed * 7) * 0.025;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

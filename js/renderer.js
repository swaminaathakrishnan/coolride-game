// renderer.js — Three.js scene, camera, renderer setup

import * as THREE from 'three';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xFFB347); // warm sky (hot route default)

    // Fog to fade road into distance — enhances vanishing-point illusion
    this.scene.fog = new THREE.Fog(0xFFB347, 60, 220);

    // Camera — Road-Rash perspective.
    // Vertical FOV=70 → half-vFOV=35°.  Camera at y=2.2, lookAt y=0.5 → ~0.46° down tilt.
    // Cyclist wheels (y=0, z=5.5): 27.6° below camera axis → 77% toward bottom edge → fully visible.
    // Cyclist helmet (y≈1.6, z=5.5): 7.6° below axis → comfortable lower-center position.
    const w = window.innerWidth, h = window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(70, w / h, 0.1, 500);
    this.camera.position.set(0, 2.2, 10);
    this.camera.lookAt(0, 0.5, -200);

    // WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,   // keep it fast on integrated graphics
      powerPreference: 'default'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(w, h);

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

  // Called every frame during rides with the phase-elapsed time.
  // Applies a gentle sine-wave bob to camera.y to simulate road vibration.
  // Frequency (3.5 × 2 = 7 rad/s) matches player.js pedal rate × 2 pedal strokes/rev.
  updateBob(elapsed) {
    this.camera.position.y = 2.2 + Math.sin(elapsed * 7) * 0.025;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

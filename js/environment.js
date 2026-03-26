// environment.js — Roadside objects that scroll past the cyclist

import * as THREE from 'three';

// ── GPU resource cleanup ──
// Must traverse the full group hierarchy: scene.remove() only detaches the
// node; without dispose() the geometry VBOs and material shader programs
// stay on the GPU and cause the observed frame-rate creep.
function disposeGroup(group) {
  group.traverse(obj => {
    if (!obj.isMesh) return;
    obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach(m => m.dispose());
  });
}

const SPAWN_Z  = -180;  // z position where objects are spawned (far away)
const CULL_Z   =  18;   // z position where objects are removed (behind camera)
const ROAD_EDGE = 7;    // x where road shoulder starts

// ── Object factories ──

function makeTree(height = 3.5, trunkH = 1.2, color = 0x228B22) {
  const g = new THREE.Group();

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.18, trunkH, 5),
    new THREE.MeshBasicMaterial({ color: 0x6B4226 })
  );
  trunk.position.y = trunkH / 2;
  g.add(trunk);

  // Canopy — stacked cones for a tropical-tree silhouette
  const canopyMat = new THREE.MeshBasicMaterial({ color });
  [[0.9, 1.4, trunkH + 0.0],
   [0.7, 1.1, trunkH + 0.9],
   [0.45, 0.9, trunkH + 1.7]].forEach(([rBot, h, y]) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(rBot, h, 6),
      canopyMat
    );
    cone.position.y = y + h / 2;
    g.add(cone);
  });

  return g;
}

function makeBuilding(w = 2.5, h = 5, d = 2, color = 0xB0BEC5) {
  const g   = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.y = h / 2;
  g.add(mesh);

  // Dark window rows
  const winMat = new THREE.MeshBasicMaterial({ color: 0x37474F });
  const winGeo = new THREE.BoxGeometry(w + 0.02, 0.3, 0.05);
  for (let i = 1; i < 4; i++) {
    const win = new THREE.Mesh(winGeo, winMat);
    win.position.set(0, (h / 4) * i, d / 2 + 0.01);
    g.add(win);
  }
  return g;
}

function makeConcreteBarrier() {
  const g   = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x9E9E9E });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), mat);
  mesh.position.y = 0.45;
  g.add(mesh);
  return g;
}

function makeWaterStrip(length = 30) {
  const g   = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x4FC3F7 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4, length), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  g.add(mesh);
  return g;
}

// ── Object spec tables per environment theme ──

const HOT_OBJECTS = [
  { fn: () => makeTree(3, 1, 0x8D9E60),  freq: 0.10, sides: 'both',  offX: 0.2, scatter: 0.4 },
  { fn: makeBuilding,                     freq: 0.60, sides: 'both',  offX: 0.5, scatter: 0.8 },
  { fn: makeConcreteBarrier,              freq: 0.30, sides: 'both',  offX: 0.3, scatter: 0.5 },
];

const COOL_OBJECTS = [
  { fn: () => makeTree(4.5, 1.4, 0x2E7D32), freq: 0.35, sides: 'both',  offX: 1.2, scatter: 1.5 },
  { fn: () => makeTree(3.8, 1.1, 0x388E3C), freq: 0.20, sides: 'both',  offX: 2.5, scatter: 2 },
  { fn: () => makeWaterStrip(25),            freq: 0.08, sides: 'right', offX: 3.5, scatter: 0 },
];

export class Environment {
  constructor(scene) {
    this.scene       = scene;
    this.objects     = [];
    this.theme       = 'hot';
    this.spawnTimer  = 0;
    this.speed       = 28;   // must match Road.speed
    this._currentSeg = null; // set by main.js on each segment change
  }

  // Called by main.js whenever the segment index advances.
  // Stores the segment reference; _buildSpawnSpecs() reads it at next spawn tick.
  setSegmentData(seg) {
    this._currentSeg = seg;
  }

  setTheme(theme) {
    this.theme = theme;
    this.objects.forEach(o => {
      disposeGroup(o.mesh);
      this.scene.remove(o.mesh);
    });
    this.objects = [];
    this.spawnTimer = 0;
  }

  // Build a spawn-spec array driven entirely by live segment data.
  // Falls back to static HOT/COOL tables when no segment is loaded yet.
  _buildSpawnSpecs() {
    const seg = this._currentSeg;
    if (!seg) return this.theme === 'cool' ? COOL_OBJECTS : HOT_OBJECTS;

    const specs   = [];
    const envType = seg.env || '';

    // ── Env-type classification (regex on the segment's env string) ──
    const isCanyon      = /skyscraper|glass_corridor|concrete_plaza|junction/.test(envType);
    const isUrbanHot    = /suburban_road|industrial|highway|residential|hdb_road|exposed|open_road/.test(envType);
    const isConvergence = envType === 'convergence_road';

    if (isCanyon) {
      // CBD urban heat canyon: tall varied buildings wall-to-wall, no trees.
      // offX=0.3 places buildings right at the road shoulder (x=±7.3) so they
      // remain inside the view frustum as they approach — fixing the "disappear" bug.
      specs.push({
        fn: () => {
          const h = 7 + Math.random() * 9;
          const w = 3 + Math.random() * 2;
          return makeBuilding(w, h, 2.5, Math.random() > 0.5 ? 0xB0BEC5 : 0x90A4AE);
        },
        freq: 0.90, sides: 'both', offX: 0.3, scatter: 0.5,
      });
      specs.push({ fn: makeConcreteBarrier, freq: 0.50, sides: 'both', offX: 0.3, scatter: 0.5 });

    } else if (isUrbanHot || isConvergence) {
      // Suburban / mixed urban hot: lower buildings at road shoulder, barriers, sparse trees.
      specs.push({ fn: makeBuilding, freq: 0.60, sides: 'both', offX: 0.5, scatter: 0.8 });
      specs.push({ fn: makeConcreteBarrier, freq: 0.38, sides: 'both', offX: 0.3, scatter: 0.5 });
      specs.push({
        fn: () => makeTree(2.5 + Math.random(), 0.9, 0x8D9E60),
        freq: 0.08, sides: 'both', offX: 1.5, scatter: 1.5,
      });

    } else {
      // Park / cool / waterway environments: trees dominate, density from segment data.
      const treeColorMap  = { canopy: 0x2E7D32, dense: 0x388E3C, medium: 0x43A047, sparse: 0x558B2F, none: 0x5A8C40 };
      const treeHeightMap = { canopy: 5.5,      dense: 4.5,      medium: 3.5,      sparse: 2.5,      none: 2.0 };
      const treeFreqMap   = { canopy: 0.55,     dense: 0.45,     medium: 0.30,     sparse: 0.12,     none: 0.04 };

      const tc     = seg.trees || 'medium';
      const color  = treeColorMap[tc]  ?? 0x43A047;
      const height = treeHeightMap[tc] ?? 3.5;
      const freq   = treeFreqMap[tc]   ?? 0.25;

      // Primary tree row close to the road edge
      specs.push({
        fn: () => makeTree(height, 1.3, color),
        freq, sides: 'both', offX: 1.2, scatter: 1.5,
      });

      // Secondary row of slightly smaller trees further out for depth (dense+ only)
      if (freq >= 0.30) {
        specs.push({
          fn: () => makeTree(height - 1.2, 1.0, color),
          freq: freq * 0.45, sides: 'both', offX: 3.2, scatter: 2.0,
        });
      }
    }

    // ── Water strip — driven directly by segment.water flag ──
    if (seg.water) {
      specs.push({
        fn: () => makeWaterStrip(25),
        freq: 0.20, sides: 'right', offX: 3.8, scatter: 0,
      });
    }

    return specs;
  }

  _spawnObject() {
    const specs = this._buildSpawnSpecs();

    specs.forEach(spec => {
      if (Math.random() > spec.freq) return;

      const xSides = spec.sides === 'both'
        ? [-(ROAD_EDGE + spec.offX), ROAD_EDGE + spec.offX]
        : spec.sides === 'right'
          ? [ROAD_EDGE + spec.offX]
          : [-(ROAD_EDGE + spec.offX)];

      xSides.forEach(baseX => {
        const mesh     = spec.fn();
        const scatterX = (Math.random() - 0.5) * spec.scatter * 2;
        mesh.position.set(baseX + scatterX, 0, SPAWN_Z);
        this.scene.add(mesh);
        this.objects.push({ mesh });
      });
    });
  }

  update(dt) {
    this.spawnTimer += dt;
    if (this.spawnTimer > 0.9) {
      this.spawnTimer = 0;
      this._spawnObject();
    }

    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];
      o.mesh.position.z += this.speed * dt;
      if (o.mesh.position.z > CULL_Z) {
        disposeGroup(o.mesh);
        this.scene.remove(o.mesh);
        this.objects.splice(i, 1);
      }
    }
  }
}

// routes.js — Exact field measurements from CoolRide WBGT sensor data.
// DO NOT modify WBGT/temp values — these are real measurements.
// gameTime and amplification are game-design levers only.

export const ROUTES = {
  changi: {
    name: "Changi",
    subtitle: "Suburban Corridor",
    difficulty: "moderate",
    standard: {
      realTime: "61 min",
      gameTime: 35,       // seconds of gameplay
      ambientTemp: 32.87, // field avg
      avgWBGT: 26.43,     // field avg
      comfortScore: 2,
      segments: [
        { wbgt: 27.5, temp: 34.4, shade: 0.05, water: false, pcn: false, env: "suburban_road",  trees: "none"   },
        { wbgt: 27.0, temp: 33.5, shade: 0.10, water: false, pcn: false, env: "industrial",     trees: "sparse" },
        { wbgt: 26.2, temp: 32.6, shade: 0.10, water: false, pcn: false, env: "highway",        trees: "sparse" },
        { wbgt: 25.9, temp: 32.1, shade: 0.15, water: false, pcn: false, env: "suburban_road",  trees: "sparse" },
        { wbgt: 25.6, temp: 31.6, shade: 0.20, water: false, pcn: false, env: "residential",    trees: "sparse" },
      ],
    },
    cool: {
      realTime: "70 min",
      gameTime: 50,
      ambientTemp: 31.20,
      avgWBGT: 26.07,
      comfortScore: 5,
      segments: [
        { wbgt: 27.7, temp: 32.6, shade: 0.40, water: false, pcn: false, env: "suburban_park",   trees: "medium" },
        { wbgt: 26.5, temp: 31.8, shade: 0.60, water: true,  pcn: true,  env: "coastal_path",    trees: "dense"  },
        { wbgt: 25.6, temp: 31.1, shade: 0.70, water: true,  pcn: true,  env: "beach_park",      trees: "canopy" },
        { wbgt: 25.2, temp: 30.5, shade: 0.80, water: true,  pcn: true,  env: "park_connector",  trees: "canopy" },
        { wbgt: 24.9, temp: 29.9, shade: 0.85, water: true,  pcn: true,  env: "simei_pcn",       trees: "canopy" },
      ],
    },
  },

  cbd: {
    name: "CBD",
    subtitle: "Urban Heat Canyon",
    difficulty: "hard",
    standard: {
      realTime: "51 min",
      gameTime: 30,
      ambientTemp: 33.17,
      avgWBGT: 28.30,
      comfortScore: 2,
      segments: [
        { wbgt: 28.5, temp: 32.9, shade: 0.00, water: false, pcn: false, env: "skyscraper_canyon", trees: "none" },
        { wbgt: 28.2, temp: 32.9, shade: 0.00, water: false, pcn: false, env: "glass_corridor",    trees: "none" },
        { wbgt: 27.9, temp: 32.9, shade: 0.05, water: false, pcn: false, env: "concrete_plaza",    trees: "none" },
        { wbgt: 28.5, temp: 33.7, shade: 0.00, water: false, pcn: false, env: "road_junction",     trees: "none" },
      ],
    },
    cool: {
      realTime: "62 min",
      gameTime: 50,
      ambientTemp: 32.80,
      avgWBGT: 27.87,
      comfortScore: 4,
      segments: [
        { wbgt: 27.8, temp: 32.6, shade: 0.40, water: true,  pcn: false, env: "marina_waterfront", trees: "medium" },
        { wbgt: 27.4, temp: 32.2, shade: 0.50, water: true,  pcn: true,  env: "gardens_path",      trees: "dense"  },
        { wbgt: 27.1, temp: 31.8, shade: 0.60, water: true,  pcn: true,  env: "tree_boulevard",    trees: "canopy" },
        { wbgt: 27.5, temp: 32.4, shade: 0.50, water: true,  pcn: false, env: "park_waterfront",   trees: "medium" },
        // WP3 convergence — both routes share physical location; higher reading expected
        { wbgt: 28.7, temp: 34.0, shade: 0.10, water: false, pcn: false, env: "convergence_road",  trees: "sparse" },
      ],
    },
  },

  punggol: {
    name: "Punggol",
    subtitle: "Waterway District",
    difficulty: "easy",
    standard: {
      // ESTIMATED — no field sensor data for this phase (tester unavailable)
      realTime: "~35 min (est.)",
      gameTime: 30,
      ambientTemp: 32.5,  // NEA baseline for exposed suburban road
      avgWBGT: 28.5,
      comfortScore: 2,
      estimated: true,
      segments: [
        { wbgt: 28.8, temp: 33.0, shade: 0.05, water: false, pcn: false, env: "hdb_road",      trees: "sparse" },
        { wbgt: 28.5, temp: 32.5, shade: 0.10, water: false, pcn: false, env: "exposed_road",  trees: "none"   },
        { wbgt: 28.3, temp: 32.3, shade: 0.10, water: false, pcn: false, env: "suburban_road", trees: "sparse" },
        { wbgt: 28.7, temp: 32.8, shade: 0.00, water: false, pcn: false, env: "open_road",     trees: "none"   },
      ],
    },
    cool: {
      realTime: "42 min",
      gameTime: 45,
      ambientTemp: 30.37,
      avgWBGT: 26.77,
      comfortScore: 5,
      segments: [
        { wbgt: 26.5, temp: 29.7, shade: 0.60, water: true, pcn: true, env: "waterway_park",   trees: "medium" },
        { wbgt: 26.8, temp: 30.3, shade: 0.65, water: true, pcn: true, env: "canal_path",      trees: "dense"  },
        { wbgt: 27.2, temp: 30.9, shade: 0.50, water: true, pcn: true, env: "hdb_greenway",    trees: "medium" },
        { wbgt: 26.6, temp: 30.5, shade: 0.70, water: true, pcn: true, env: "waterway_bridge", trees: "canopy" },
      ],
    },
  },
};

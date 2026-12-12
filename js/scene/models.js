// ---------------------------------------------------------------------------
// js/scene/models.js — building models.
//
// Each building is assembled from a small kit of reusable parts (walls,
// roller doors, dock doors, canopies, roof units...), like an Unreal modular
// kit. Local axes: +X = east, +Z = south, origin = footprint centre at ground.
//
// If a building's catalogue entry has `model: 'assets/models/x.glb'` (exported
// from Unreal), that GLB is loaded and auto-fitted to the footprint instead.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { tex, textTexture, labelScale } from './textures.js';

// ---- material library (shared, cached) ------------------------------------
const mats = new Map();
export function mat(key, make) {
  if (!mats.has(key)) mats.set(key, make());
  return mats.get(key);
}
const std = (key, opts) => mat(key, () => new THREE.MeshStandardMaterial(opts));

const M = {
  cladding: (color = '#dfe3e6') => std(`clad${color}`, { color, map: tex.cladding([10, 1]), roughness: 0.55, metalness: 0.35 }),
  roof: () => std('roof', { color: '#c9ced3', map: tex.roof([6, 6]), roughness: 0.8, metalness: 0.3 }),
  accent: (color) => std(`acc${color}`, { color, roughness: 0.5, metalness: 0.2 }),
  dark: () => std('dark', { color: '#2b3036', roughness: 0.7, metalness: 0.4 }),
  steel: () => std('steel', { color: '#8d959d', roughness: 0.4, metalness: 0.8 }),
  door: () => std('door', { color: '#c4c9ce', map: tex.rollerDoor(), roughness: 0.6, metalness: 0.5 }),
  glass: () => std('glass', { color: '#5f87a6', roughness: 0.1, metalness: 0.6, emissive: '#0d1c28' }),
  concrete: () => std('concrete', { color: '#b9b9b2', map: tex.concrete(), roughness: 0.9 }),
  white: () => std('white', { color: '#eef0f2', roughness: 0.6 }),
  hazard: () => std('hazard', { map: tex.hazard([2, 1]), roughness: 0.7 }),
  yellow: () => std('yellow', { color: '#f2c230', roughness: 0.6 }),
  rubber: () => std('rubber', { color: '#1d1f22', roughness: 0.9 }),
  windowsStrip: () => std('strip', { map: tex.stripWindows([7, 1]), roughness: 0.25, metalness: 0.5 }),
  curtain: () => std('curtain', { map: tex.windows([3, 3]), roughness: 0.25, metalness: 0.4 }),
};

// ---- kit pieces ------------------------------------------------------------
function box(parent, w, h, d, material, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m); return m;
}
function cyl(parent, r, h, material, x, y, z, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
function plane(parent, w, d, material, y = 0.05) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  parent.add(m); return m;
}
/** Sign board with text, facing +Z by default. */
function sign(parent, text, color, x, y, z, height = 1.6, rotY = 0) {
  const { texture, aspect } = textTexture(text, { bg: '#1c232b', fg: '#ffffff', accent: color, px: 64 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect, height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5 }));
  m.position.set(x, y, z); m.rotation.y = rotY; parent.add(m); return m;
}
/** Roller door on a wall; `axis` 'x' = door in a wall facing ±X, 'z' = facing ±Z. */
function rollerDoor(parent, axis, sideSign, wallPos, along, w, h) {
  const g = new THREE.Group();
  box(g, w, h, 0.3, M.door(), 0, h / 2, 0);
  box(g, 0.5, h + 0.5, 0.5, M.hazard(), -w / 2 - 0.25, (h + 0.5) / 2, 0.1);
  box(g, 0.5, h + 0.5, 0.5, M.hazard(), w / 2 + 0.25, (h + 0.5) / 2, 0.1);
  box(g, w + 1, 0.5, 0.6, M.dark(), 0, h + 0.25, 0.1);
  if (axis === 'z') { g.position.set(along, 0, wallPos + sideSign * 0.2); if (sideSign < 0) g.rotation.y = Math.PI; }
  else { g.position.set(wallPos + sideSign * 0.2, 0, along); g.rotation.y = sideSign * Math.PI / 2; }
  parent.add(g); return g;
}
function hvac(parent, x, y, z) {
  box(parent, 2.4, 1.2, 1.6, M.steel(), x, y + 0.6, z);
  cyl(parent, 0.5, 0.2, M.dark(), x, y + 1.3, z, 12);
}
function walls(parent, w, h, d, color, accent) {
  const clad = M.cladding(color).clone();           // per-size UV repeat
  clad.map = tex.cladding([Math.max(1, w / 6), 1]);
  box(parent, w, h, d, clad, 0, h / 2, 0);
  box(parent, w + 0.3, 1.1, d + 0.3, M.accent(accent), 0, h - 0.55, 0);   // coloured fascia
  box(parent, w + 0.3, 0.6, d + 0.3, M.concrete(), 0, 0.3, 0);              // plinth
}

// ---- trucks & cars (also used by campus.js) --------------------------------
export function makeTruck(color = '#d9603b') {
  const g = new THREE.Group();
  box(g, 2.5, 3.1, 2.4, M.accent(color), 0, 2.0, -7.6);                     // cab
  box(g, 2.2, 1.0, 0.1, M.glass(), 0, 2.6, -8.82, { cast: false });           // windscreen
  box(g, 2.6, 3.9, 13.4, M.white(), 0, 2.75, 0.4);                           // trailer
  box(g, 2.62, 0.4, 13.42, M.accent(color), 0, 1.0, 0.4);                    // stripe
  for (const z of [-7.4, -4.6, 4.2, 5.6]) for (const x of [-1.15, 1.15]) {
    const wh = cyl(g, 0.5, 0.4, M.rubber(), x, 0.5, z, 10); wh.rotation.z = Math.PI / 2;
  }
  return g;
}

// ---- building builders -----------------------------------------------------
const builders = {
  production(def) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 10;
    walls(g, W, H, D, '#dfe3e6', def.color);
    for (const s of [-1, 1]) box(g, W - 4, 1.6, 0.2, M.windowsStrip(), 0, 6.2, s * (D / 2 + 0.06), { cast: false });
    // Sawtooth roof (north-light glazing) — 5 teeth along X
    const teeth = 5, tw = W / teeth, th = 3.6;
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(tw, 0), new THREE.Vector2(tw, th)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false });
    geo.translate(0, 0, -D / 2);
    for (let i = 0; i < teeth; i++) {
      const m = new THREE.Mesh(geo, M.roof()); m.position.set(-W / 2 + i * tw, H, 0);
      m.castShadow = m.receiveShadow = true; g.add(m);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.4, th - 0.4), M.glass());
      gl.position.set(-W / 2 + (i + 1) * tw + 0.05, H + th / 2, 0); gl.rotation.y = Math.PI / 2; g.add(gl);
    }
    rollerDoor(g, 'x', -1, -W / 2, 0, 8, 6);   // material IN (west)
    rollerDoor(g, 'x', 1, W / 2, 0, 8, 6);     // goods OUT (east)
    // Staff entrance (south) with canopy
    box(g, 3, 2.8, 0.2, M.glass(), 0, 1.4, D / 2 + 0.15, { cast: false });
    box(g, 7, 0.35, 2.6, M.dark(), 0, 3.4, D / 2 + 1.3);
    // Chimney stack with red/white bands
    for (let i = 0; i < 4; i++) cyl(g, 1.1, 6, i % 2 ? M.accent('#c8372d') : M.white(), W / 2 - 6, 3 + i * 6, -D / 2 + 6);
    for (const x of [-18, -6, 6, 18]) hvac(g, x, H + 0.1, D / 2 - 4);
    sign(g, 'PRODUCTION', def.color, 0, 8.4, D / 2 + 0.25, 1.6);
    return g;
  },

  warehouse(def, label, mainDoorSide) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 9;
    walls(g, W, H, D, '#e4e6e8', def.color);
    // Low-pitch gable roof spanning the depth
    const shape = new THREE.Shape([new THREE.Vector2(-D / 2 - 0.4, 0), new THREE.Vector2(D / 2 + 0.4, 0), new THREE.Vector2(0, 2.4)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: W + 0.6, bevelEnabled: false });
    geo.rotateY(Math.PI / 2); geo.translate(-(W + 0.6) / 2, H, 0);
    const roof = new THREE.Mesh(geo, M.roof()); roof.castShadow = roof.receiveShadow = true; g.add(roof);
    // Truck docks on the south (+Z) wall
    const n = 4, step = W / n;
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + step * (i + 0.5);
      box(g, 3.2, 3.4, 0.25, M.door(), x, 2.9, D / 2 + 0.1);
      box(g, 3.6, 1.2, 1.6, M.concrete(), x, 0.6, D / 2 + 0.8);          // dock leveller
      for (const s of [-1, 1]) box(g, 0.35, 0.6, 0.35, M.rubber(), x + s * 1.5, 1.5, D / 2 + 0.3);
    }
    box(g, W - 1, 0.3, 2.2, M.dark(), 0, 5.2, D / 2 + 1.1);              // dock canopy
    // Feed/intake door facing production
    rollerDoor(g, 'x', mainDoorSide, mainDoorSide * W / 2, 0, 6, 5);
    sign(g, label, def.color, 0, 7.2, D / 2 + 0.25, 1.4);
    for (const x of [-10, 10]) hvac(g, x, H + 0.8, -4);
    return g;
  },

  loadingYard(def) {
    const g = new THREE.Group(), W = def.w, D = def.d;
    plane(g, W, D, std('yardMat', { map: tex.yard([1, 1]), roughness: 0.9 }), 0.08);
    // Hazard-striped kerb on the edges
    for (const s of [-1, 1]) {
      box(g, W, 0.25, 0.5, M.hazard(), 0, 0.12, s * (D / 2 - 0.25), { cast: false });
      box(g, 0.5, 0.25, D, M.hazard(), s * (W / 2 - 0.25), 0.12, 0, { cast: false });
    }
    const t1 = makeTruck('#d9603b'); t1.position.set(-8, 0, -1); g.add(t1);
    const t2 = makeTruck('#4f8fd9'); t2.position.set(3, 0, 1); g.add(t2);
    for (const [x, z] of [[-W / 2 + 1, -D / 2 + 1], [W / 2 - 1, -D / 2 + 1], [-W / 2 + 1, D / 2 - 1], [W / 2 - 1, D / 2 - 1]]) {
      cyl(g, 0.25, 1.2, M.yellow(), x, 0.6, z, 10);
    }
    // Floodlight mast
    cyl(g, 0.18, 10, M.steel(), W / 2 - 2, 5, -D / 2 + 2, 8);
    box(g, 1.6, 0.5, 0.6, M.dark(), W / 2 - 2, 10, -D / 2 + 2);
    return g;
  },

  maintenance(def) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 7;
    walls(g, W, H, D, '#d3d6d9', def.color);
    const roof = box(g, W + 0.8, 0.5, D + 0.8, M.roof(), 0, H + 0.6, 0);
    roof.rotation.x = 0.05;
    rollerDoor(g, 'z', 1, D / 2, -4, 6, 5);
    box(g, 1.1, 2.2, 0.2, M.dark(), 5, 1.1, D / 2 + 0.12);                  // personnel door
    // Compressed-gas tanks
    for (const x of [-W / 2 + 2, -W / 2 + 4.6]) cyl(g, 1, 4, M.white(), x, 2, -D / 2 + 2.2);
    for (const x of [-4, 4]) hvac(g, x, H + 0.85, -3);
    sign(g, 'MAINTENANCE', def.color, 3, 5.6, D / 2 + 0.25, 1.1);
    return g;
  },

  admin(def) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 12;
    box(g, W - 0.4, H, D - 0.4, M.white(), 0, H / 2, 0);
    const front = M.curtain().clone(); front.map = tex.windows([W / 8, 3]);
    const side = M.curtain().clone(); side.map = tex.windows([D / 8, 3]);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, H - 0.8), front);
      f.position.set(0, H / 2, s * (D / 2 - 0.15)); if (s < 0) f.rotation.y = Math.PI; g.add(f);
      const sd = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.6, H - 0.8), side);
      sd.position.set(s * (W / 2 - 0.15), H / 2, 0); sd.rotation.y = s * Math.PI / 2; g.add(sd);
    }
    for (const y of [0.2, 4, 8, H]) box(g, W, 0.4, D, M.white(), 0, y, 0);  // floor slabs
    box(g, W, 1, 0.3, M.accent(def.color), 0, H + 0.5, D / 2 - 0.15);       // parapet
    // Entrance canopy (south) on two columns
    box(g, 9, 0.4, 4, M.dark(), 0, 4.2, D / 2 + 2);
    for (const x of [-4, 4]) cyl(g, 0.2, 4, M.steel(), x, 2, D / 2 + 3.6, 8);
    box(g, 4, 3, 0.2, M.glass(), 0, 1.5, D / 2 + 0.1, { cast: false });
    for (const x of [-7, 0, 7]) hvac(g, x, H + 0.2, -2);
    sign(g, 'ADMINISTRATION', def.color, 0, H + 1.9, D / 2 - 0.1, 1.4);
    return g;
  },

  parking(def) {
    const g = new THREE.Group(), W = def.w, D = def.d;
    plane(g, W, D, std(`park${W}`, { map: tex.parking([W / 25, 2]), roughness: 0.9 }), 0.08);
    // Cars as two instanced meshes (body + cabin): 2 draw calls for all cars.
    const bays = [], tile = D / 2;
    for (let t = 0; t < 2; t++) for (const f of [0.21, 0.79]) {
      for (let x = 1.25; x < W - 1; x += 2.5) bays.push([x - W / 2, -D / 2 + t * tile + f * tile]);
    }
    let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const used = bays.filter(() => r() < 0.6);
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.8, 4.3), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.6 }), used.length);
    const cab = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), M.glass(), used.length);
    const palette = ['#e5e7ea', '#1e2226', '#8b939b', '#a83232', '#2f5d8c', '#e5e7ea', '#40464d'];
    const o = new THREE.Object3D(), col = new THREE.Color();
    used.forEach(([x, z], i) => {
      o.position.set(x, 0.65, z); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
      o.position.set(x, 1.3, z + 0.2); o.updateMatrix(); cab.setMatrixAt(i, o.matrix);
      body.setColorAt(i, col.set(palette[Math.floor(r() * palette.length)]));
    });
    body.castShadow = cab.castShadow = true;
    g.add(body, cab);
    for (const x of [-W / 2 + 0.5, W / 2 - 0.5]) {
      cyl(g, 0.12, 7, M.steel(), x, 3.5, 0, 8);
      box(g, 1.4, 0.2, 0.5, M.dark(), x + (x < 0 ? 0.6 : -0.6), 7, 0);
    }
    return g;
  },
};

/** Procedural model for a catalogue entry. */
export function buildProcedural(def) {
  switch (def.id) {
    case 'production': return builders.production(def);
    case 'rawWarehouse': return builders.warehouse(def, 'RAW MATERIALS', 1);
    case 'finishedWarehouse': return builders.warehouse(def, 'FINISHED GOODS', -1);
    case 'loadingYard': return builders.loadingYard(def);
    case 'maintenance': return builders.maintenance(def);
    case 'admin': return builders.admin(def);
    case 'parking': return builders.parking(def);
    default: { const g = new THREE.Group(); walls(g, def.w, def.height, def.d, '#ddd', def.color); return g; }
  }
}

// ---- GLB loading (Unreal export) with procedural fallback ------------------
const loader = new GLTFLoader();
const glbCache = new Map();

/** Load a model for `def`. Resolves to a THREE.Group sized to the footprint. */
export async function loadBuildingModel(def) {
  if (!def.model) return buildProcedural(def);
  try {
    if (!glbCache.has(def.model)) glbCache.set(def.model, loader.loadAsync(def.model));
    const gltf = await glbCache.get(def.model);
    const src = gltf.scene.clone(true);
    const bb = new THREE.Box3().setFromObject(src), size = bb.getSize(new THREE.Vector3());
    const rx = size.x / def.w, rz = size.z / def.d;
    if (rx > 0.85 && rx < 1.35 && rz > 0.85 && rz < 1.35) {
      // Already authored at real scale with the pivot at the footprint centre
      // (our kit exports and Unreal re-exports): keep it, just sit it on the ground.
      src.position.y = -bb.min.y;
    } else {
      // Foreign model: scale uniformly so it fits the w × d footprint, centred.
      src.scale.setScalar(Math.min(def.w / (size.x || 1), def.d / (size.z || 1)));
      const bb2 = new THREE.Box3().setFromObject(src), c = bb2.getCenter(new THREE.Vector3());
      src.position.set(-c.x, -bb2.min.y, -c.z);
    }
    src.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const g = new THREE.Group(); g.add(src); return g;
  } catch (err) {
    console.warn(`GLB "${def.model}" could not be loaded, using procedural model.`, err);
    return buildProcedural(def);
  }
}

/** Floating name label (sprite) above a building. */
export function makeLabel(text, color, y) {
  const { texture, aspect } = textTexture(text, { accent: color, px: 48 });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, sizeAttenuation: false }));
  const h = 0.025 * labelScale(); sp.scale.set(h * aspect, h, 1); sp.position.y = y; sp.renderOrder = 10;
  return sp;
}

/** Footprint outline + tinted pad used for selection/validity feedback. */
export function makeFootprint(w, d) {
  const g = new THREE.Group();
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(w + 3, d + 3),   // 1.5 m halo visible around the walls
    new THREE.MeshBasicMaterial({ color: '#3fb27f', transparent: true, opacity: 0.45, depthWrite: false }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.15; fill.renderOrder = 2;
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]]
    .map(([x, z]) => new THREE.Vector3(x, 0.2, z));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: '#3fb27f' }));
  g.add(fill, line);
  g.userData = { fill, line };
  return g;
}

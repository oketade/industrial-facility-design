// ---------------------------------------------------------------------------
// js/scene/models.js — building, vehicle and people models.
//
// Each building is assembled from a kit of reusable parts (clad walls, roller
// doors, dock doors with shelters, canopies, roof units...), like an Unreal
// modular kit, and finished with photo-scanned PBR materials (CC0, Poly Haven).
// Every model stays inside its footprint (w × d) so scoring is unchanged.
// Static parts are then merged per material ("baked") so a whole building
// costs only a handful of draw calls on a phone.
//
// Local axes: +X = east, +Z = south, origin = footprint centre at ground.
// If a catalogue entry has `model: 'assets/models/x.glb'` (exported from
// Unreal), that GLB is loaded and auto-fitted to the footprint instead.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, photo, textTexture, labelScale } from './textures.js';
import { addTicker, pathFollower } from './life.js';

// ---- material library (shared, cached) ------------------------------------
const mats = new Map();
export function mat(key, make) {
  if (!mats.has(key)) mats.set(key, make());
  return mats.get(key);
}
const std = (key, opts) => mat(key, () => new THREE.MeshStandardMaterial(opts));
const q = v => Math.round(v * 100) / 100;        // keep cache keys short
const N = (name, rx, ry) => photo(name, [q(rx), q(ry)], { linear: true });

export const M = {
  // Corrugated steel cladding: ribs every ~0.2 m, 6 m per texture tile.
  cladding: (color = '#dfe3e6', rx = 1, ry = 1) => std(`clad${color}|${q(rx)}|${q(ry)}`, {
    color, map: photo('cladding', [q(rx), q(ry)]), normalMap: N('cladding_n', rx, ry),
    roughness: 0.45, metalness: 0.5 }),
  roof: (rx = 1, ry = 1, color = '#d3d8dc') => std(`roof${color}|${q(rx)}|${q(ry)}`, {
    color, map: photo('roof', [q(rx), q(ry)]), normalMap: N('roof_n', rx, ry),
    roughness: 0.5, metalness: 0.6 }),
  concrete: (rx = 1, ry = 1, color = '#ffffff') => std(`conc${color}|${q(rx)}|${q(ry)}`, {
    color, map: photo('concrete', [q(rx), q(ry)]), normalMap: N('concrete_n', rx, ry), roughness: 0.92 }),
  facade: (rx = 1, ry = 1) => std(`fac${q(rx)}|${q(ry)}`, { map: photo('facade', [q(rx), q(ry)]), roughness: 0.8 }),
  accent: color => std(`acc${color}`, { color, roughness: 0.45, metalness: 0.25 }),
  paint: color => std(`paint${color}`, { color, roughness: 0.35, metalness: 0.3 }),
  dark: () => std('dark', { color: '#2b3036', roughness: 0.6, metalness: 0.5 }),
  steel: () => std('steel', { color: '#9aa2aa', roughness: 0.35, metalness: 0.85 }),
  galv: () => std('galv', { color: '#b8bfc5', roughness: 0.45, metalness: 0.9 }),
  door: () => std('door', { color: '#c4c9ce', map: tex.rollerDoor(), roughness: 0.5, metalness: 0.6 }),
  glass: () => std('glass', { color: '#3e5367', roughness: 0.08, metalness: 0.85 }),
  roofGlass: () => std('roofGlass', { color: '#4a5c6b', roughness: 0.3, metalness: 0.5, envMapIntensity: 0.6 }),
  skylight: () => std('skylight', { color: '#c9d3d8', roughness: 0.35, metalness: 0.15 }),
  glazing: (rx, ry) => std(`glz${q(rx)}|${q(ry)}`, { map: tex.glazing([q(rx), q(ry)]), roughness: 0.1, metalness: 0.65 }),
  strip: rx => std(`strip${q(rx)}`, { map: tex.stripWindows([q(rx), 1]), roughness: 0.12, metalness: 0.65 }),
  white: () => std('white', { color: '#eef0f2', roughness: 0.55 }),
  hazard: (rx = 1) => std(`haz${rx}`, { map: tex.hazard([rx, 1]), roughness: 0.6 }),
  yellow: () => std('yellow', { color: '#f2b705', roughness: 0.45, metalness: 0.2 }),
  rubber: () => std('rubber', { color: '#1b1d20', roughness: 0.92 }),
  light: () => std('lamp', { color: '#ffffff', emissive: '#fff4d6', emissiveIntensity: 0.9 }),
  tail: () => std('tail', { color: '#b3261e', emissive: '#5a0d0a', roughness: 0.4 }),
  hedge: () => std('hedge', { color: '#3f6b2e', roughness: 1 }),
  skin: () => std('skin', { color: '#c99a7a', roughness: 0.8 }),
};

// ---- kit pieces ------------------------------------------------------------
function box(parent, w, h, d, material, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m); return m;
}
function cyl(parent, r, h, material, x, y, z, seg = 16, r2 = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, seg), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
function plane(parent, w, d, material, y = 0.05) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  parent.add(m); return m;
}
/** Vertical plane on a wall face. face: 'S' (+Z), 'N' (-Z), 'E' (+X), 'W' (-X). */
function facePlane(parent, face, w, h, material, along, y, wallW, wallD, out = 0.04, cast = false) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  const ry = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[face];
  m.rotation.y = ry;
  if (face === 'S') m.position.set(along, y, wallD / 2 + out);
  if (face === 'N') m.position.set(-along, y, -wallD / 2 - out);
  if (face === 'E') m.position.set(wallW / 2 + out, y, -along);
  if (face === 'W') m.position.set(-wallW / 2 - out, y, along);
  m.castShadow = cast; m.receiveShadow = true;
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
function rollerDoor(parent, axis, sideSign, wallPos, along, w, h, { canopy = true } = {}) {
  const g = new THREE.Group();
  box(g, w, h, 0.3, M.door(), 0, h / 2, 0);
  box(g, 0.45, h + 0.5, 0.5, M.hazard(), -w / 2 - 0.22, (h + 0.5) / 2, 0.1);
  box(g, 0.45, h + 0.5, 0.5, M.hazard(), w / 2 + 0.22, (h + 0.5) / 2, 0.1);
  box(g, w + 1, 0.6, 0.7, M.dark(), 0, h + 0.3, 0.15);                 // roll box
  if (canopy) {
    box(g, w + 3, 0.25, 3, M.dark(), 0, h + 1.2, 1.5);
    for (const s of [-1, 1]) { const t = box(g, 0.12, 0.12, 3.4, M.steel(), s * (w / 2 + 1.2), h + 2.1, 1.6); t.rotation.x = 0.5; }
  }
  box(g, 0.5, 0.25, 0.25, M.light(), 0, h + 1.0, 0.4, { cast: false });  // door light
  if (axis === 'z') { g.position.set(along, 0, wallPos + sideSign * 0.2); if (sideSign < 0) g.rotation.y = Math.PI; }
  else { g.position.set(wallPos + sideSign * 0.2, 0, along); g.rotation.y = sideSign * Math.PI / 2; }
  parent.add(g); return g;
}
function hvac(parent, x, y, z, rotY = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY;
  box(g, 3.2, 1.4, 2.0, M.galv(), 0, 0.7, 0);
  for (const dx of [-0.75, 0.75]) { cyl(g, 0.62, 0.12, M.dark(), dx, 1.45, 0, 14); cyl(g, 0.12, 0.2, M.steel(), dx, 1.5, 0, 8); }
  parent.add(g);
}
function downpipes(parent, W, D, H, every = 14) {
  for (const s of [-1, 1]) {
    const n = Math.max(2, Math.round(W / every));
    for (let i = 0; i <= n; i++) cyl(parent, 0.11, H, M.dark(), -W / 2 + 0.6 + (W - 1.2) * i / n, H / 2, s * (D / 2 + 0.2), 6);
  }
}
/**
 * Clad building shell: four textured wall panels (correct rib scale on every
 * face), concrete plinth, coloured fascia, dark corner trims and a roof cap.
 */
function shell(parent, W, D, H, { color = '#dfe3e6', accent = '#888', cap = true, fascia = 0.7, z0 = 0 } = {}) {
  const g = new THREE.Group(); g.position.z = z0; parent.add(g);
  const TILE = 6;
  for (const face of ['S', 'N', 'E', 'W']) {
    const len = face === 'S' || face === 'N' ? W : D;
    facePlane(g, face, len, H, M.cladding(color, len / TILE, H / TILE), 0, H / 2, W, D, 0, true);
  }
  if (cap) { const c = plane(g, W, D, M.roof(W / 8, D / 8, '#9ea5ab'), H); c.castShadow = false; }
  box(g, W + 0.3, 0.8, D + 0.3, M.concrete(W / 10, 0.2), 0, 0.4, 0);                         // plinth
  if (fascia) box(g, W + 0.3, fascia, D + 0.3, M.accent(accent), 0, H - fascia / 2, 0);     // brand band
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.4, H, 0.4, M.dark(), sx * W / 2, H / 2, sz * D / 2);
  return g;
}
/** Truck dock: door, black dock shelter, leveller, bumpers, guide light. */
function dock(parent, x, zFace) {
  box(parent, 3.0, 3.2, 0.2, M.door(), x, 2.4, zFace + 0.1);
  box(parent, 3.8, 0.5, 0.9, M.rubber(), x, 4.25, zFace + 0.45);                 // shelter top
  for (const s of [-1, 1]) box(parent, 0.45, 3.4, 0.9, M.rubber(), x + s * 1.68, 2.55, zFace + 0.45);
  box(parent, 3.4, 1.15, 1.8, M.concrete(0.4, 0.2), x, 0.58, zFace + 0.9);       // leveller
  for (const s of [-1, 1]) box(parent, 0.35, 0.55, 0.3, M.rubber(), x + s * 1.3, 1.0, zFace + 1.85);
  box(parent, 0.18, 0.4, 0.12, M.tail(), x + 1.9, 2.2, zFace + 0.12, { cast: false });
}

// ---- merge static parts per material (few draw calls) ----------------------
/** Merge all static meshes under `root` by material. Meshes under a node with userData.keep stay live. */
export function bake(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map(), victims = [];
  const kept = o => { for (let p = o; p && p !== root; p = p.parent) if (p.userData.keep) return true; return false; };
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || kept(o) || Array.isArray(o.material)) return;
    let g = o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    buckets.get(key).geos.push(g);
    victims.push(o);
  });
  for (const v of victims) { v.parent.remove(v); v.geometry.dispose(); }
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach(g => g.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.material);
    m.castShadow = b.cast; m.receiveShadow = b.receive;
    root.add(m);
  }
  // Remove empty groups left behind
  const empties = [];
  root.traverse(o => { if (o !== root && o.isGroup && !o.children.length) empties.push(o); });
  empties.forEach(e => e.parent?.remove(e));
  return root;
}

// ---- vehicles & people (also used by campus.js) -----------------------------
function profileMesh(parent, pts, width, material, { bevel = 0 } = {}) {
  // pts in (z, y); extruded across X and centred.
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  geo.rotateY(-Math.PI / 2);                 // shape x → world z, extrusion → -x
  geo.translate(width / 2 - bevel, 0, 0);
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
}
function wheel(parent, r, w, x, y, z) {
  const t = cyl(parent, r, w, M.rubber(), x, y, z, 14); t.rotation.z = Math.PI / 2;
  const h = cyl(parent, r * 0.55, w + 0.04, M.galv(), x, y, z, 10); h.rotation.z = Math.PI / 2;
}

/** Articulated lorry, ~16.5 m long, front towards -Z. */
export function makeTruck(color = '#d9603b', { trailer = '#f2f3f4', bakeIt = true } = {}) {
  const g = new THREE.Group();
  box(g, 1.1, 0.35, 15.6, M.dark(), 0, 0.95, -0.2);                                   // chassis
  // Cab (side profile, slightly raked windscreen)
  profileMesh(g, [[-9.05, 1.05], [-9.05, 2.55], [-8.85, 3.45], [-8.45, 3.8], [-6.3, 3.8], [-6.3, 1.05]], 2.5, M.paint(color), { bevel: 0.06 });
  box(g, 2.3, 0.35, 2.0, M.paint(color), 0, 3.95, -7.3);                              // roof spoiler
  const ws = box(g, 2.25, 0.95, 0.06, M.glass(), 0, 3.0, -9.0, { cast: false }); ws.rotation.x = 0.22;
  for (const s of [-1, 1]) box(g, 0.05, 0.85, 1.1, M.glass(), s * 1.26, 2.95, -8.1, { cast: false });  // side windows
  box(g, 1.8, 0.8, 0.08, M.dark(), 0, 1.85, -9.08);                                   // grille
  box(g, 2.5, 0.35, 0.3, M.dark(), 0, 1.15, -9.1);                                    // bumper
  for (const s of [-1, 1]) {
    box(g, 0.4, 0.22, 0.06, M.light(), s * 0.95, 1.5, -9.11, { cast: false });         // headlights
    box(g, 0.08, 0.45, 0.25, M.dark(), s * 1.45, 3.0, -8.75);                          // mirrors
    const ft = cyl(g, 0.32, 1.3, M.galv(), s * 0.95, 1.05, -5.5, 10); ft.rotation.x = Math.PI / 2;  // fuel tanks
  }
  // Trailer: ribbed box van with a coloured stripe
  box(g, 2.55, 3.0, 13.4, M.cladding(trailer, 13.4 / 2.5, 1), 0, 2.75, 0.6);
  box(g, 2.5, 0.1, 13.3, M.white(), 0, 4.27, 0.6);
  for (const s of [-1, 1]) box(g, 0.03, 0.55, 13.2, M.paint(color), s * 1.29, 1.65, 0.6, { cast: false });
  box(g, 2.5, 3.0, 0.08, M.galv(), 0, 2.75, 7.32);                                     // rear doors
  for (const s of [-1, 1]) box(g, 0.3, 0.15, 0.06, M.tail(), s * 1.0, 1.35, 7.37, { cast: false });
  for (const s of [-1, 1]) box(g, 0.12, 1.0, 0.12, M.dark(), s * 0.9, 0.7, -3.6);      // landing legs
  // Wheels
  for (const z of [-7.6, -4.9]) for (const s of [-1, 1]) wheel(g, 0.52, 0.4, s * 1.05, 0.52, z);
  for (const z of [4.3, 5.6, 6.9]) for (const s of [-1, 1]) wheel(g, 0.52, 0.4, s * 1.05, 0.52, z);
  return bakeIt ? bake(g) : g;
}

let carGeo = null;
/** Shared car geometries (body incl. roof, glass, tyres): used by makeCar and instanced parking. */
export function carGeometries() {
  if (carGeo) return carGeo;
  const tmp = new THREE.Group();
  const body = profileMesh(tmp, [[-2.2, 0.32], [-2.2, 0.72], [-1.85, 0.9], [-0.95, 0.98], [1.75, 1.0], [2.15, 0.92], [2.2, 0.74], [2.2, 0.32]], 1.78, M.white(), { bevel: 0.05 });
  const cabin = profileMesh(tmp, [[-0.95, 0.95], [-0.35, 1.38], [0.95, 1.4], [1.62, 0.97]], 1.58, M.glass());
  const roof = box(tmp, 1.5, 0.07, 1.25, M.white(), 0, 1.41, 0.3);
  const tyres = [];
  for (const z of [-1.35, 1.35]) for (const s of [-1, 1]) { const t = cyl(tmp, 0.33, 0.24, M.rubber(), s * 0.8, 0.33, z, 12); t.rotation.z = Math.PI / 2; tyres.push(t); }
  const merge = list => {
    const gs = list.map(m => { m.updateMatrixWorld(true); let g = m.geometry.clone().applyMatrix4(m.matrixWorld); if (g.index) g = g.toNonIndexed(); g.clearGroups(); return g; });
    return mergeGeometries(gs, false);
  };
  carGeo = { body: merge([body, roof]), glass: merge([cabin]), tyres: merge(tyres) };
  return carGeo;
}
/** Car, ~4.4 m, front towards -Z. */
export function makeCar(color = '#2f5d8c') {
  const g = new THREE.Group(), geo = carGeometries();
  for (const [gg, m] of [[geo.body, M.paint(color)], [geo.glass, M.glass()], [geo.tyres, M.rubber()]]) {
    const mesh = new THREE.Mesh(gg, m); mesh.castShadow = true; g.add(mesh);
  }
  return g;
}

/** Counterbalance forklift with liftable forks (userData.forks). Front towards -Z. */
export function makeForklift() {
  const g = new THREE.Group();
  box(g, 1.15, 0.9, 1.9, M.yellow(), 0, 0.75, 0.1);
  box(g, 1.2, 0.95, 0.55, M.dark(), 0, 0.85, 1.05);                    // counterweight
  for (const [x, z] of [[-0.5, -0.65], [0.5, -0.65], [-0.5, 0.85], [0.5, 0.85]]) box(g, 0.07, 1.25, 0.07, M.dark(), x, 1.85, z);
  box(g, 1.15, 0.06, 1.65, M.dark(), 0, 2.5, 0.1);                     // overhead guard
  box(g, 0.45, 0.5, 0.45, M.rubber(), 0, 1.4, 0.3);                    // seat
  for (const s of [-1, 1]) box(g, 0.1, 2.4, 0.12, M.dark(), s * 0.42, 1.4, -0.95);   // mast
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.75], [0.55, 0.75]]) {
    const w = cyl(g, 0.3, 0.25, M.rubber(), x, 0.3, z, 10); w.rotation.z = Math.PI / 2;
  }
  const forks = new THREE.Group(); forks.userData.keep = true; forks.position.set(0, 0.15, -1.05);
  box(forks, 1.0, 0.6, 0.08, M.dark(), 0, 0.3, 0);
  for (const s of [-1, 1]) box(forks, 0.12, 0.06, 1.1, M.steel(), s * 0.3, 0.03, -0.55);
  const pallet = new THREE.Group(); pallet.position.set(0, 0.09, -0.6); forks.add(pallet);
  box(pallet, 1.0, 0.14, 1.2, std('pallet', { color: '#a7845a', roughness: 0.9 }), 0, 0.07, 0);
  box(pallet, 0.95, 0.9, 1.1, std('cartons', { color: '#b8946a', roughness: 0.85 }), 0, 0.6, 0);
  g.add(forks);
  g.userData.forks = forks; g.userData.load = pallet;
  bake(g);
  return g;
}

/** Person (~1.75 m) in hi-vis; userData.legs swing while walking. */
export function makePerson(vest = '#f5a524') {
  const g = new THREE.Group();
  const legs = new THREE.Group(); legs.userData.keep = true; g.add(legs);
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * 0.11, 0.85, 0); box(l, 0.15, 0.85, 0.18, M.dark(), 0, -0.42, 0); legs.add(l); }
  box(g, 0.44, 0.62, 0.26, M.paint(vest), 0, 1.18, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M.skin()); head.position.y = 1.62; g.add(head);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.paint('#ffffff')); hat.position.y = 1.66; g.add(hat);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.legs = legs.children;
  return g;
}

/** Rising, fading smoke plume made of soft sprites. */
function smoke(parent, x, y, z, { count = 14, rise = 2.2, spread = 5, size = 4 } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.userData.keep = true; parent.add(g);
  const puffs = [];
  for (let i = 0; i < count; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.puff(), color: '#e9ecef', transparent: true, depthWrite: false, opacity: 0 }));
    sp.userData.age = i / count; g.add(sp); puffs.push(sp);
  }
  const life = 9;
  addTicker(g, dt => {
    for (const p of puffs) {
      p.userData.age = (p.userData.age + dt / life) % 1;
      const a = p.userData.age;
      p.position.set(a * spread * 1.6 + Math.sin(a * 9 + p.id) * 0.4, a * rise * life, a * spread * 0.6);
      const s = size * (0.5 + a * 2.2); p.scale.set(s, s, 1);
      p.material.opacity = Math.min(1, a * 6) * (1 - a) * 0.55;
    }
  });
  return g;
}

// ---- building builders -----------------------------------------------------
const builders = {
  production(def) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 11;
    shell(g, W, D, H, { color: '#d9dde1', accent: def.color, cap: false });
    // Glazing bands on every side
    for (const face of ['S', 'N']) facePlane(g, face, W - 6, 1.8, M.strip((W - 6) / 4), 0, 6.6, W, D, 0.06);
    for (const face of ['E', 'W']) for (const a of [-11, 11]) facePlane(g, face, 12, 1.8, M.strip(3), a, 6.6, W, D, 0.06);
    // Sawtooth roof (north-light glazing): 5 teeth along X, photo roof sheets
    const teeth = 5, tw = W / teeth, th = 3.8;
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(tw, 0), new THREE.Vector2(tw, th)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false });
    geo.translate(0, 0, -D / 2);
    for (let i = 0; i < teeth; i++) {
      const m = new THREE.Mesh(geo, M.roof(1 / 6, 1 / 6)); m.position.set(-W / 2 + i * tw, H, 0);
      m.castShadow = m.receiveShadow = true; g.add(m);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.6, th - 0.5), M.roofGlass());
      gl.position.set(-W / 2 + (i + 1) * tw + 0.06, H + th / 2, 0); gl.rotation.y = Math.PI / 2; g.add(gl);
      for (const z of [-D / 4, D / 4]) cyl(g, 0.45, 1.2, M.galv(), -W / 2 + i * tw + tw * 0.62, H + th * 0.62 + 0.5, z, 10);  // roof extract fans
    }
    plane(g, W, D, M.roof(W / 8, D / 8, '#9ea5ab'), H + 0.02);
    rollerDoor(g, 'x', -1, -W / 2, 0, 8, 6);   // material IN (west)
    rollerDoor(g, 'x', 1, W / 2, 0, 8, 6);     // goods OUT (east)
    // Staff entrance (south): glazed door + canopy
    box(g, 4, 2.9, 0.15, M.glass(), 0, 1.45, D / 2 + 0.08, { cast: false });
    box(g, 8, 0.3, 3, M.dark(), 0, 3.5, D / 2 + 1.5);
    // Process pipes along the north wall
    for (const [y, r] of [[8.4, 0.35], [7.6, 0.25]]) { const p = cyl(g, r, W - 4, M.galv(), 0, y, -D / 2 - 0.55, 10); p.rotation.z = Math.PI / 2; }
    for (const x of [-20, 0, 20]) box(g, 0.2, 1.4, 0.7, M.dark(), x, 7.9, -D / 2 - 0.3);
    // Chimney stack: galvanised with red/white bands, ladder cage and platform
    const cx = W / 2 - 6, cz = -D / 2 + 6;
    cyl(g, 1.25, 22, M.galv(), cx, 11, cz, 18, 1.45);
    for (let i = 0; i < 4; i++) cyl(g, 1.28, 1.5, i % 2 ? M.paint('#c8372d') : M.white(), cx, 23 + i * 1.5, cz, 18);
    cyl(g, 1.9, 0.25, M.dark(), cx, 18, cz, 18);
    box(g, 0.5, 14, 0.12, M.steel(), cx + 1.45, 11 + 7, cz);
    smoke(g, cx, 29.2, cz);
    downpipes(g, W, D, H);
    sign(g, 'PRODUCTION', def.color, 10, 9.4, D / 2 + 0.06, 1.5);
    return g;
  },

  warehouse(def, label, mainDoorSide) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 9.5;
    shell(g, W, D, H, { color: '#c6ccd2', accent: def.color, cap: false, fascia: 0.6 });
    // Low-pitch gable roof spanning the depth, with skylight strips
    const rise = 2.4, half = D / 2 + 0.4;
    const shape = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: W + 0.6, bevelEnabled: false });
    geo.rotateY(Math.PI / 2); geo.translate(-(W + 0.6) / 2, H, 0);
    const roof = new THREE.Mesh(geo, M.roof(1 / 6, 1 / 6)); roof.castShadow = roof.receiveShadow = true; g.add(roof);
    const slope = Math.atan2(rise, half);
    for (const s of [-1, 1]) for (const x of [-13, -4.5, 4.5, 13]) {
      const sk = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5), M.skylight());
      const z = s * half * 0.5;
      sk.position.set(x, H + rise * (1 - Math.abs(z) / half) + 0.06, z);
      sk.rotation.set(s > 0 ? -Math.PI / 2 + slope : -Math.PI / 2 - slope, 0, 0, 'YXZ');
      g.add(sk);
    }
    // Truck docks on the south (+Z) wall
    const n = 4, step = W / n;
    for (let i = 0; i < n; i++) dock(g, -W / 2 + step * (i + 0.5), D / 2);
    box(g, W - 1, 0.3, 2.6, M.dark(), 0, 5.4, D / 2 + 1.3);              // dock canopy
    // Feed/intake door facing production
    rollerDoor(g, 'x', mainDoorSide, mainDoorSide * W / 2, 0, 6, 5);
    // Personnel door + small office windows on the north side
    facePlane(g, 'N', 14, 1.4, M.strip(3.5), -6, 3.2, W, D, 0.06);
    downpipes(g, W, D, H, 13);
    sign(g, label, def.color, 0, 7.6, D / 2 + 0.06, 1.3);
    return g;
  },

  loadingYard(def) {
    const g = new THREE.Group(), W = def.w, D = def.d;
    plane(g, W, D, M.concrete(W / 10, D / 10, '#e9e6df'), 0.08);
    const lines = plane(g, W, D, std('yardLines', { map: tex.yardLines([1, 1]), transparent: true, roughness: 0.8, depthWrite: false }), 0.1);
    lines.renderOrder = 1;
    // Hazard-striped kerbs
    for (const s of [-1, 1]) {
      box(g, W, 0.25, 0.5, M.hazard(8), 0, 0.12, s * (D / 2 - 0.25), { cast: false });
      box(g, 0.5, 0.25, D, M.hazard(6), s * (W / 2 - 0.25), 0.12, 0, { cast: false });
    }
    const t1 = makeTruck('#d9603b'); t1.position.set(-8, 0, -1.5); g.add(t1);
    const t2 = makeTruck('#2f6db5', { trailer: '#e8edf2' }); t2.position.set(1, 0, 0.5); g.add(t2);
    for (const [x, z] of [[-W / 2 + 1, -D / 2 + 1], [W / 2 - 1, -D / 2 + 1], [-W / 2 + 1, D / 2 - 1], [W / 2 - 1, D / 2 - 1]]) {
      cyl(g, 0.22, 1.2, M.yellow(), x, 0.6, z, 10);
    }
    // Pallet stacks
    const palletM = std('pallet', { color: '#a7845a', roughness: 0.9 }), cartonM = std('cartons', { color: '#b8946a', roughness: 0.85 });
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      const x = W / 2 - 3 - k * 1.5, z = -D / 2 + 3 + i * 1.6;
      box(g, 1.2, 0.15, 1.0, palletM, x, 0.2, z); box(g, 1.1, 1.0 + (i % 2) * 0.5, 0.95, cartonM, x, 0.8 + (i % 2) * 0.25, z);
    }
    // Floodlight mast
    cyl(g, 0.18, 12, M.steel(), W / 2 - 2, 6, -D / 2 + 2, 8);
    for (const dx of [-0.6, 0.6]) box(g, 0.9, 0.5, 0.5, M.light(), W / 2 - 2 + dx, 12, -D / 2 + 2);
    // Forklift shuttling pallets between the stacks and the trucks
    const fl = makeForklift(); fl.userData.keep = true; g.add(fl);
    const path = pathFollower([[W / 2 - 6, -D / 2 + 4], [W / 2 - 6, D / 2 - 5], [6, D / 2 - 5], [6, -D / 2 + 4]]);
    let d = 0;
    addTicker(fl, dt => {
      d += dt * 3.2;
      const p = path.at(d); fl.position.set(p.x, 0, p.z); fl.rotation.y = p.heading + Math.PI;
      fl.userData.forks.position.y = 0.15 + (Math.sin(d * 0.35) > 0.6 ? 0.6 : 0);
    });
    return g;
  },

  maintenance(def) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 7, BD = D - 5;   // 5 m service yard on the north side
    shell(g, W, BD, H, { color: '#cfd4d9', accent: def.color, z0: 2.5, cap: false, fascia: 0.6 });
    const roof = box(g, W + 0.8, 0.35, BD + 0.8, M.roof(W / 8, BD / 8), 0, H + 0.6, 2.5); roof.rotation.x = 0.06;
    rollerDoor(g, 'z', 1, D / 2, -4, 6, 5);
    box(g, 1.1, 2.2, 0.12, M.dark(), 5, 1.1, D / 2 + 0.08);                       // personnel door
    facePlane(g, 'S', 7, 1.2, M.strip(2), 8.5, 3.6, W, D, 0.06);
    // Service yard: gas cylinder cage, skip, spares
    plane(g, W, 5, M.concrete(2.5, 0.5), 0.07).position.z = -D / 2 + 2.5;
    for (const x of [-W / 2 + 1.6, -W / 2 + 3, -W / 2 + 4.4]) cyl(g, 0.45, 3.2, M.paint('#3f6db3'), x, 1.6, -D / 2 + 1.6, 12);
    box(g, 5, 0.1, 2.4, M.steel(), -W / 2 + 3, 3.4, -D / 2 + 1.6);
    const skip = profileMesh(g, [[-2.2, 0.2], [2.2, 0.2], [2.9, 1.8], [-2.9, 1.8]], 2.0, M.paint('#d98a1f'));
    skip.rotation.y = Math.PI / 2; skip.position.set(4, 0, -D / 2 + 2.5);
    for (const x of [-4, 4]) hvac(g, x, H + 0.85, 3);
    sign(g, 'MAINTENANCE', def.color, 3.5, 5.8, D / 2 + 0.06, 1.05);
    return g;
  },

  admin(def) {
    const g = new THREE.Group(), W = def.w, D = def.d, H = 12.4, floors = 3, fh = 4;
    // Curtain-wall glazing on the long sides, precast concrete panels on the ends
    for (const face of ['S', 'N']) facePlane(g, face, W - 0.6, H - 0.6, M.glazing((W - 0.6) / 6.4, floors), 0, H / 2, W - 0.6, D - 0.6, 0, true);
    for (const face of ['E', 'W']) facePlane(g, face, D - 0.6, H, M.facade((D - 0.6) / 7, H / 7), 0, H / 2, W - 0.6, D - 0.6, 0, true);
    for (let i = 0; i <= floors; i++) box(g, W + 0.2, i === floors ? 1.1 : 0.45, D + 0.2, M.concrete(W / 10, 0.1, '#f1f1ee'), 0, i * fh + (i === floors ? 0.55 : 0.2), 0);
    for (const x of [-W / 2 + 0.2, W / 2 - 0.2]) for (const z of [-D / 2 + 0.2, D / 2 - 0.2]) box(g, 0.5, H, 0.5, M.concrete(0.1, 1, '#f1f1ee'), x, H / 2, z);
    const top = 12 + 1.1;                                                              // top of the roof slab
    plane(g, W - 0.6, D - 0.6, M.roof(W / 8, D / 8, '#6f777e'), top + 0.02);
    box(g, W + 0.26, 0.45, 0.12, M.accent(def.color), 0, top - 0.3, D / 2 + 0.12, { cast: false });   // fascia accent
    // Rooftop plant enclosure
    box(g, 9, 2.2, 5, M.cladding('#b9c0c6', 1.5, 0.4), -3, top + 1.1, -1.5);
    for (const x of [5, 8.5]) hvac(g, x, top, -2);
    // Entrance: canopy on two columns, glass doors, flags, hedges
    box(g, 9, 0.4, 4, M.dark(), 0, 4.4, D / 2 + 2);
    for (const x of [-4, 4]) cyl(g, 0.18, 4.2, M.steel(), x, 2.1, D / 2 + 3.6, 8);
    box(g, 4, 3, 0.12, M.glass(), 0, 1.5, D / 2 + 0.05, { cast: false });
    for (const x of [-8.5, -6.5, 6.5, 8.5]) box(g, 1.6, 0.9, 1.0, M.hedge(), x, 0.45, D / 2 + 1.2);
    const flagCols = ['#e8a23a', '#3fb27f', '#4f8fd9'];
    flagCols.forEach((c, i) => {
      const x = -W / 2 + 1 + i * 1.6;
      cyl(g, 0.06, 9, M.galv(), x, 4.5, D / 2 + 3.8, 6);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0, 6, 1), new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.7 }));
      f.position.set(x + 0.82, 8.4, D / 2 + 3.8); f.userData.keep = true; f.castShadow = true; g.add(f);
      const base = f.geometry.attributes.position.array.slice();
      addTicker(f, (dt, t) => {
        const p = f.geometry.attributes.position;
        for (let k = 0; k < p.count; k++) { const x0 = base[k * 3] + 0.8; p.array[k * 3 + 2] = Math.sin(t * 4 + x0 * 3 + i) * 0.12 * x0; }
        p.needsUpdate = true;
      });
    });
    box(g, 11.5, 1.7, 0.2, M.dark(), 0, top + 1.0, D / 2 - 0.6);
    sign(g, 'ADMINISTRATION', def.color, 0, top + 1.0, D / 2 - 0.48, 1.3);
    return g;
  },

  parking(def) {
    const g = new THREE.Group(), W = def.w, D = def.d;
    plane(g, W, D, std(`parkAsphalt${W}`, { map: photo('asphalt', [q(W / 12), q(D / 12)]), normalMap: N('asphalt_n', W / 12, D / 12), roughness: 0.9 }), 0.08);
    const lines = plane(g, W, D, std(`park${W}`, { map: tex.bayLines([W / 25, 2]), transparent: true, depthWrite: false, roughness: 0.8 }), 0.1);
    lines.renderOrder = 1;
    // Cars: 3 instanced meshes (body, glass, tyres) for all of them
    const bays = [], tile = D / 2;
    for (let t = 0; t < 2; t++) for (const f of [0.21, 0.79]) {
      for (let x = 1.25; x < W - 1; x += 2.5) bays.push([x - W / 2, -D / 2 + t * tile + f * tile, f < 0.5 ? 0 : Math.PI]);
    }
    let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const used = bays.filter(() => r() < 0.62);
    const geo = carGeometries();
    const body = new THREE.InstancedMesh(geo.body, new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.6 }), used.length);
    const glass = new THREE.InstancedMesh(geo.glass, M.glass(), used.length);
    const tyres = new THREE.InstancedMesh(geo.tyres, M.rubber(), used.length);
    const palette = ['#e5e7ea', '#1e2226', '#8b939b', '#a83232', '#2f5d8c', '#f2f2f2', '#40464d', '#5a6b4a'];
    const o = new THREE.Object3D(), col = new THREE.Color();
    used.forEach(([x, z, rot], i) => {
      o.position.set(x, 0.08, z); o.rotation.y = rot; o.updateMatrix();
      body.setMatrixAt(i, o.matrix); glass.setMatrixAt(i, o.matrix); tyres.setMatrixAt(i, o.matrix);
      body.setColorAt(i, col.set(palette[Math.floor(r() * palette.length)]));
    });
    body.castShadow = glass.castShadow = true;
    g.add(body, glass, tyres);
    for (const x of [-W / 2 + 0.5, W / 2 - 0.5]) {
      cyl(g, 0.12, 7, M.steel(), x, 3.5, 0, 8);
      box(g, 1.4, 0.2, 0.5, M.dark(), x + (x < 0 ? 0.6 : -0.6), 7, 0);
    }
    return g;
  },
};

/** Procedural model for a catalogue entry (static parts merged for speed). */
export function buildProcedural(def) {
  let g;
  switch (def.id) {
    case 'production': g = builders.production(def); break;
    case 'rawWarehouse': g = builders.warehouse(def, 'RAW MATERIALS', 1); break;
    case 'finishedWarehouse': g = builders.warehouse(def, 'FINISHED GOODS', -1); break;
    case 'loadingYard': g = builders.loadingYard(def); break;
    case 'maintenance': g = builders.maintenance(def); break;
    case 'admin': g = builders.admin(def); break;
    case 'parking': g = builders.parking(def); break;
    default: g = new THREE.Group(); shell(g, def.w, def.d, def.height, { accent: def.color });
  }
  return bake(g);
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

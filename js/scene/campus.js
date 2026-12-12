// ---------------------------------------------------------------------------
// js/scene/campus.js — the fixed environment ("the level").
// Terrain, public roads, internal roads, gates, fence, restricted zones,
// trees and neighbouring sites. Heavy repeated props use InstancedMesh so the
// whole environment costs only a few dozen draw calls on a phone.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SITE } from '../data/site.js';
import { tex, photo, antiTile, textTexture, labelScale } from './textures.js';
import { mat, M, makeTruck, makeCar, makePerson } from './models.js';
import { toWorld } from './world.js';
import { addTicker, pathFollower } from './life.js';

const W = SITE.width, H = SITE.height;
const std = (key, o) => mat(key, () => new THREE.MeshStandardMaterial(o));

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Flat rectangle on the ground, given in site coordinates. */
function groundRect(parent, x0, y0, x1, y1, material, y = 0.03) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), material);
  m.rotation.x = -Math.PI / 2;
  const c = toWorld((x0 + x1) / 2, (y0 + y1) / 2); m.position.set(c.x, y, c.z);
  m.receiveShadow = true; parent.add(m); return m;
}
function boxAt(parent, w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  const c = toWorld(x, z); m.position.set(c.x, y, c.z);
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function label(text, color, x, y, height, hm = 4) {
  const h = 0.0062 * hm * labelScale();
  const { texture, aspect } = textTexture(text, { accent: color, px: 48 });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, sizeAttenuation: false }));
  sp.scale.set(h * aspect, h, 1); const c = toWorld(x, y); sp.position.set(c.x, height, c.z); sp.renderOrder = 9;
  return sp;
}

export function buildCampus(world) {
  const root = new THREE.Group(); root.name = 'campus';
  const labels = new THREE.Group(); labels.name = 'labels';
  const quality = world.quality;

  // ---- terrain: photo-scanned grass, tiling broken up by multi-scale blending ----
  const grassMat = (key, rep, color) => mat(key, () => antiTile(new THREE.MeshStandardMaterial({
    color, map: photo('grass', rep), normalMap: photo('grass_n', rep, { linear: true }), roughness: 1 })));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), grassMat('grass', [160, 160], '#dfe6d2'));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);
  groundRect(root, 0, 0, W, H, grassMat('plot', [24, 16], '#f3f8e6'), 0.02);

  // ---- 5 m planning grid (toggle) ----
  const gridPts = [];
  for (let x = 0; x <= W; x += SITE.grid) gridPts.push(toWorld(x, 0), toWorld(x, H));
  for (let y = 0; y <= H; y += SITE.grid) gridPts.push(toWorld(0, y), toWorld(W, y));
  gridPts.forEach(p => (p.y = 0.12));
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gridPts),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false }));
  grid.name = 'grid'; root.add(grid);
  // 25 m major lines
  const majorPts = [];
  for (let x = 0; x <= W; x += 40) majorPts.push(toWorld(x, 0), toWorld(x, H));
  for (let y = 0; y <= H; y += 40) majorPts.push(toWorld(0, y), toWorld(W, y));
  majorPts.forEach(p => (p.y = 0.13));
  grid.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(majorPts),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false })));

  // ---- roads (public + internal): photo asphalt, white edge lines, kerbs ----
  const asphalt = (w, h) => std(`asph${Math.round(w)}x${Math.round(h)}`, {
    map: photo('asphalt', [Math.max(1, Math.round(w / 10)), Math.max(1, Math.round(h / 10))]),
    normalMap: photo('asphalt_n', [Math.max(1, Math.round(w / 10)), Math.max(1, Math.round(h / 10))], { linear: true }), roughness: 0.9 });
  const publicRoads = [
    [-700, 166, 900, 178],   // public road south
    [246, -700, 258, 900],   // public road east
    [115, 160, 125, 166],    // main gate driveway
    [240, 60, 246, 68],      // truck gate driveway
  ];
  for (const r of publicRoads) groundRect(root, ...r, asphalt(r[2] - r[0], r[3] - r[1]), 0.04);
  for (const r of SITE.roads) groundRect(root, r.x0, r.y0, r.x1, r.y1, asphalt(r.x1 - r.x0, r.y1 - r.y0), 0.05);
  const edge = std('edgeLine', { color: '#ecebe4', roughness: 0.7 });
  for (const [x0, x1] of [[-700, 115], [125, 246], [258, 900]]) for (const y of [166.6, 177.4]) groundRect(root, x0, y - 0.12, x1, y + 0.12, edge, 0.075);
  for (const [y0, y1] of [[-700, 60], [68, 166], [178, 900]]) for (const x of [246.6, 257.4]) groundRect(root, x - 0.12, y0, x + 0.12, y1, edge, 0.075);
  groundRect(root, 14, 60.45, 115, 60.7, edge, 0.085); groundRect(root, 125, 60.45, 240, 60.7, edge, 0.085);
  groundRect(root, 14, 67.3, 115, 67.55, edge, 0.085); groundRect(root, 125, 67.3, 240, 67.55, edge, 0.085);
  groundRect(root, 115.45, 68, 115.7, 160, edge, 0.085); groundRect(root, 124.3, 68, 124.55, 160, edge, 0.085);
  const kerb = std('kerb', { map: photo('concrete', [40, 1]), color: '#d9d9d4', roughness: 0.9 });
  for (const [x0, x1] of [[-700, 115], [125, 246]]) boxAt(root, x1 - x0, 0.18, 0.4, kerb, (x0 + x1) / 2, 0.09, 165.8);
  for (const [y0, y1] of [[-700, 60], [68, 166]]) { const k = boxAt(root, y1 - y0, 0.18, 0.4, kerb, 245.8, 0.09, (y0 + y1) / 2); k.rotation.y = Math.PI / 2; }
  // Centre-line dashes (instanced)
  const dashes = [];
  for (let x = -600; x < 900; x += 8) dashes.push([x, 172, 0]);
  for (let y = -600; y < 900; y += 8) if (y < 166 || y > 178) dashes.push([252, y, 1]);
  for (let x = 18; x < 240; x += 8) if (x < 112 || x > 128) dashes.push([x, 64, 0]);
  for (let y = 72; y < 160; y += 8) dashes.push([120, y, 1]);
  const dashMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.5, 0.3), std('paint', { color: '#f1efe6', roughness: 0.8 }), dashes.length);
  const o = new THREE.Object3D();
  dashes.forEach(([x, y, vert], i) => {
    const c = toWorld(x, y); o.position.set(c.x, 0.08, c.z);
    o.rotation.set(-Math.PI / 2, 0, vert ? Math.PI / 2 : 0); o.updateMatrix(); dashMesh.setMatrixAt(i, o.matrix);
  });
  root.add(dashMesh);
  // Zebra crossing at the main gate (pedestrian route)
  for (let i = 0; i < 6; i++) groundRect(root, 115.5 + i * 1.6, 150, 116.3 + i * 1.6, 154, std('paint', {}), 0.09);
  // Footpath from main gate along the spine road (pedestrian route)
  groundRect(root, 126, 70, 128.5, 160, std('path', { color: '#c9b99a', roughness: 1 }), 0.045);

  // ---- boundary fence (instanced posts + rails), gaps at gates ----
  const fenceSegs = [
    [[0, 0], [W, 0]], [[0, 0], [0, H]], [[0, H], [112, H]], [[128, H], [W, H]],
    [[W, 0], [W, 58]], [[W, 70], [W, H]],
  ];
  buildFence(root, fenceSegs, 2.4, '#5d6670');

  // ---- gates ----
  const gate = (x, y, rotY, text) => {
    const g = new THREE.Group(), c = toWorld(x, y); g.position.set(c.x, 0, c.z); g.rotation.y = rotY;
    const house = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), std('white', { color: '#eef0f2', roughness: 0.6 }));
    house.position.set(-11, 1.5, -4); house.castShadow = true; g.add(house);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5, 0.4, 5), std('dark', { color: '#2b3036' })); roof.position.set(-11, 3.2, -4); g.add(roof);
    const win = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 0.1), std('glass', { color: '#5f87a6' })); win.position.set(-11, 1.8, -1.95); g.add(win);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 0.25), std('hazardArm', { map: tex.hazard([6, 1]) }));
    arm.position.set(-4.5, 1.1, 0); g.add(arm);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.6), std('yellow', { color: '#f2c230' })); post.position.set(-9.2, 0.6, 0); g.add(post);
    const { texture, aspect } = textTexture(text, { bg: '#1c232b', accent: '#f5a524', px: 64 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * aspect, 2.2), new THREE.MeshStandardMaterial({ map: texture }));
    s.position.set(-11 - 2.2 * aspect / 2 - 3, 3.2, 1); g.add(s);
    for (const x2 of [-11 - 2.2 * aspect - 3 + 0.3, -14 + 0.3]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 0.2), std('steel', { color: '#8d959d' })); p.position.set(x2, 1.05, 1); g.add(p);
    }
    root.add(g);
  };
  gate(127, 162, 0, 'MAIN ENTRANCE');
  gate(242, 71, Math.PI / 2, 'TRUCK GATE');
  // Weighbridge on the logistics road
  groundRect(root, 222, 61, 236, 67, std('steelPlate', { color: '#7b838b', metalness: 0.7, roughness: 0.4 }), 0.07);
  // Waiting trucks on the public road (life & scale)
  for (const [x, y, r] of [[252, 20, 0], [252, -10, 0]]) {
    const t = makeTruck('#d9603b'); const c = toWorld(x, y); t.position.set(c.x - 2.5, 0, c.z); t.rotation.y = r; root.add(t);
  }

  // ---- restricted zones ----
  const zoneGroup = new THREE.Group(); zoneGroup.name = 'zones'; root.add(zoneGroup);
  for (const z of SITE.restricted) {
    const hatchColor = z.kind === 'pipeline' ? '#f2c230' : '#e5484d';
    const hm = new THREE.MeshBasicMaterial({ map: tex.hatch(hatchColor), transparent: true, opacity: 0.55, depthWrite: false });
    hm.map = hm.map.clone(); hm.map.needsUpdate = true; hm.map.repeat.set((z.x1 - z.x0) / 6, (z.y1 - z.y0) / 6);
    if (z.kind === 'electrical') buildSubstation(root, z);
    if (z.kind === 'wetland') buildWetland(root, z, quality);
    if (z.kind === 'pipeline') buildPipeline(root, z);
    const overlay = groundRect(zoneGroup, z.x0, z.y0, z.x1, z.y1, hm, 0.11); overlay.renderOrder = 1;
    const pts = [[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1], [z.x0, z.y0]].map(([x, y]) => { const v = toWorld(x, y); v.y = 0.25; return v; });
    zoneGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: hatchColor })));
    labels.add(label(`⚠ ${z.name}`, hatchColor, (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, 14, 4.2));
  }
  labels.add(label('Main entrance', '#f5a524', 120, 168, 10, 4));
  labels.add(label('Truck gate', '#f5a524', 250, 64, 10, 4));
  labels.add(label('Logistics road (fire access)', '#9aa3ad', 60, 64, 6, 3.4));
  labels.add(label('Spine road (fire access)', '#9aa3ad', 120, 110, 6, 3.4));
  root.add(labels);

  // ---- trees: boundary green belt + surrounding countryside ----
  const r = rng(99), trees = [];
  const inRoad = (x, y) => (y > 160 && y < 184 && x > -700) || (x > 240 && x < 264);
  for (let x = -8; x <= W + 8; x += 7) { trees.push([x, -8 - r() * 4]); if (x < 105 || x > 135) trees.push([x, H + 3 + r() * 2]); }
  for (let y = -8; y <= H + 8; y += 7) trees.push([-8 - r() * 4, y]);
  for (let i = 0; i < 900 * quality.trees; i++) {
    const x = -450 + r() * 1100, y = -400 + r() * 900;
    const nearSite = x > -40 && x < W + 30 && y > -40 && y < H + 30;
    const inNeighbour = (x > -150 && x < -60 && y > 10 && y < 140) || (x > 40 && x < 190 && y > -150 && y < -70);
    if (!nearSite && !inRoad(x, y) && !inNeighbour && r() < 0.55 + 0.4 * Math.sin(x * 0.01) * Math.cos(y * 0.013)) trees.push([x, y]);
  }
  buildTrees(root, trees, r);

  // ---- neighbouring sites (context: this is an industrial park) ----
  const nCols = ['#b9c2ca', '#c9b9a3', '#9fb0bd', '#c4c8cc'];
  [[-110, 40, 60, 40, 11], [-100, 110, 40, 30, 8], [80, -110, 80, 45, 13], [160, -105, 40, 30, 9]].forEach(([x, y, w, d, h], i) => {
    boxAt(root, w, h, d, M.cladding(nCols[i], w / 6, h / 6), x, h / 2, y);
    boxAt(root, w + 0.5, 0.6, d + 0.5, M.roof(w / 8, d / 8, '#8d959c'), x, h + 0.3, y);
    groundRect(root, x - w / 2 - 10, y - d / 2 - 10, x + w / 2 + 10, y + d / 2 + 10, std(`nyard${i}`, { map: photo('concrete', [Math.round((w + 20) / 10), Math.round((d + 20) / 10)]), color: '#b4b4ae', roughness: 1 }), 0.015);
  });
  // Farmland strips to the south (same photo grass, tinted per crop)
  const fieldCols = ['#e8d68a', '#c8e0a0', '#f0d9a0', '#d2e6a0'];
  for (let i = 0; i < 8; i++) groundRect(root, -300 + i * 70, 200, -235 + i * 70, 420, grassMat(`field${i % 4}`, [7, 22], fieldCols[i % 4]), 0.01);

  // ---- street lamps on the road edges (inside the road strips, so never in a plot) ----
  const lamps = [];
  for (let x = 24; x < 236; x += 26) if (Math.abs(x - 120) > 8) lamps.push([x, 60.3, Math.PI / 2]);
  for (let y = 80; y < 158; y += 24) lamps.push([115.3, y, 0]);
  buildLamps(root, lamps);

  // ---- life: traffic on the public roads, a truck using the truck gate, people walking ----
  const traffic = new THREE.Group(); traffic.name = 'traffic'; root.add(traffic);
  const lane = (pts, speed, objs) => {
    const path = pathFollower(pts.map(([x, y]) => { const c = toWorld(x, y); return [c.x, c.z]; }), { loop: false });
    objs.forEach((o, i) => {
      traffic.add(o);
      let d = (i / objs.length) * path.length + i * 13;
      const place = () => { const p = path.at(d % path.length); o.position.set(p.x, 0, p.z); o.rotation.y = p.heading + Math.PI; };
      place();
      addTicker(o, dt => { d += dt * speed; place(); });
    });
  };
  const carCols = ['#e5e7ea', '#1e2226', '#8b939b', '#a83232', '#2f5d8c', '#40464d', '#f2f2f2'];
  const vehicles = n => Array.from({ length: n }, (_, i) => (i % 3 === 1 ? makeTruck(['#d9603b', '#2f6db5', '#3d8b5a'][i % 3]) : makeCar(carCols[i % carCols.length])));
  const few = quality.low ? 0.5 : 1;
  lane([[-450, 169.2], [700, 169.2]].reverse(), 13, vehicles(Math.round(6 * few)));     // westbound
  lane([[-450, 174.8], [700, 174.8]], 12, vehicles(Math.round(6 * few)));               // eastbound
  lane([[249.2, -350], [249.2, 600]], 12, vehicles(Math.round(4 * few)));               // southbound
  lane([[254.8, 600], [254.8, -350]], 13, vehicles(Math.round(4 * few)));               // northbound
  // Delivery truck: in through the truck gate, along the logistics road, turn, back out.
  const gateTruck = makeTruck('#e8a23a');
  const gatePath = pathFollower([[249.2, -350], [249.2, 59], [243, 62], [40, 62], [26, 64], [40, 66], [243, 66], [254.8, 70], [254.8, -350], [249.2, -350]]
    .map(([x, y]) => { const c = toWorld(x, y); return [c.x, c.z]; }));
  let gd = 300; traffic.add(gateTruck);
  addTicker(gateTruck, dt => {
    gd += dt * 9;
    const p = gatePath.at(gd), ahead = gatePath.at(gd + 6);
    gateTruck.position.set(p.x, 0, p.z);
    gateTruck.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z) + Math.PI;
  });
  // Staff walking the footpath between the main gate and the spine road
  const vests = ['#f5a524', '#d6f23a', '#f5a524', '#ff7a2e', '#d6f23a'];
  vests.slice(0, quality.low ? 3 : 5).forEach((v, i) => {
    const p = makePerson(v); traffic.add(p);
    const xs = i % 2 ? 126.7 : 127.8;
    const path = pathFollower([[xs, 72], [xs, 160]].map(([x, y]) => { const c = toWorld(x, y); return [c.x, c.z]; }), { loop: false });
    let d = i * 23, dir = i % 2 ? 1 : -1;
    addTicker(p, (dt, t) => {
      d += dt * 1.35 * dir;
      if (d > path.length) { d = path.length; dir = -1; } else if (d < 0) { d = 0; dir = 1; }
      const q = path.at(d); p.position.set(q.x, 0, q.z); p.rotation.y = dir > 0 ? Math.PI : 0;
      p.userData.legs.forEach((l, k) => { l.rotation.x = Math.sin(t * 7 + i + k * Math.PI) * 0.45; });
    });
  });

  world.scene.add(root);
  return {
    root, grid, labels, zones: zoneGroup, traffic,
    setGrid(v) { grid.visible = v; world.requestRender(); },
    setLabels(v) { labels.visible = v; world.requestRender(); },
    /** Hide internal traffic on roads that a building is blocking. */
    setBlockedRoads(ids = []) {
      const blocked = ids.includes('cross');
      if (gateTruck.visible === blocked) { gateTruck.visible = !blocked; world.requestRender(); }
    },
  };
}

function buildLamps(parent, spots) {
  const steel = M.galv(), head = M.light();
  const tmp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 8, 8), steel); pole.position.y = 4;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.8), steel); arm.position.set(0, 7.9, 0.85);
  const lum = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.8), head); lum.position.set(0, 7.85, 1.6);
  tmp.add(pole, arm, lum); tmp.updateMatrixWorld(true);
  const geo = list => mergeGeometries(list.map(m => { let g = m.geometry.clone().applyMatrix4(m.matrixWorld); if (g.index) g = g.toNonIndexed(); return g; }), false);
  const poles = new THREE.InstancedMesh(geo([pole, arm]), steel, spots.length);
  const heads = new THREE.InstancedMesh(geo([lum]), head, spots.length);
  const o = new THREE.Object3D();
  spots.forEach(([x, y, rot], i) => {
    const c = toWorld(x, y); o.position.set(c.x, 0, c.z); o.rotation.y = rot === 0 ? Math.PI / 2 : 0; o.updateMatrix();
    poles.setMatrixAt(i, o.matrix); heads.setMatrixAt(i, o.matrix);
  });
  poles.castShadow = true;
  parent.add(poles, heads);
}

// ---- builders --------------------------------------------------------------

function buildFence(parent, segs, height, color, spacing = 3) {
  const posts = [];
  const railMat = std(`rail${color}`, { color, metalness: 0.6, roughness: 0.4 });
  const mesh = new THREE.MeshBasicMaterial({ color: '#7b858f', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  for (const [[x0, y0], [x1, y1]] of segs) {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) posts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);
    const a = toWorld(x0, y0), b = toWorld(x1, y1), mid = a.clone().add(b).multiplyScalar(0.5);
    const ang = Math.atan2(b.x - a.x, b.z - a.z);
    for (const hh of [height - 0.1, 0.3]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), railMat);
      rail.position.set(mid.x, hh, mid.z); rail.rotation.y = ang; parent.add(rail);
    }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(len, height - 0.3), mesh);
    net.position.set(mid.x, height / 2 + 0.1, mid.z); net.rotation.y = ang + Math.PI / 2; parent.add(net);
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, height, 0.12), railMat, posts.length);
  const o = new THREE.Object3D();
  posts.forEach(([x, y], i) => { const c = toWorld(x, y); o.position.set(c.x, height / 2, c.z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = true; parent.add(im);
}

/** Lumpy, organic crown: a few blobs, smooth-shaded, displaced by a fixed noise. */
function crownGeometry() {
  const parts = [[0, 0, 0, 2.6], [1.3, -0.4, 0.6, 1.8], [-1.1, -0.2, -0.8, 1.9], [0.1, 1.0, 0.2, 1.8]];
  let g = mergeGeometries(parts.map(([x, y, z, rad]) => {
    const s = new THREE.IcosahedronGeometry(rad, 1); s.translate(x, y, z); s.deleteAttribute('uv'); return s;
  }), false);
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.14 * Math.sin(x * 2.1 + y * 1.3) * Math.cos(z * 1.9 - y * 0.7) + 0.06 * Math.sin(x * 5.3 + z * 4.1);
    p.setXYZ(i, x * k, y * k * 0.9, z * k);
  }
  g.computeVertexNormals();
  return g;
}
function coniferGeometry() {
  const tiers = [[0, 2.6, 4.2], [2.4, 2.0, 3.6], [4.4, 1.4, 3.0]].map(([y, r, h]) => { const c = new THREE.ConeGeometry(r, h, 9); c.translate(0, y + h / 2, 0); return c; });
  return mergeGeometries(tiers, false);
}
function buildTrees(parent, pts, r) {
  const decid = [], conif = [];
  for (const p of pts) (r() < 0.28 ? conif : decid).push(p);
  const trunkM = std('trunk', { color: '#5a4632', roughness: 1 });
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 3.4, 6), trunkM, pts.length);
  const crown = new THREE.InstancedMesh(crownGeometry(), std('leafSoft', { color: '#ffffff', roughness: 1, envMapIntensity: 0.45 }), decid.length);
  const cone = new THREE.InstancedMesh(coniferGeometry(), std('needles', { color: '#ffffff', roughness: 1, envMapIntensity: 0.45 }), conif.length);
  const o = new THREE.Object3D(), col = new THREE.Color();
  let ti = 0;
  decid.forEach(([x, y], i) => {
    const s = 0.7 + r() * 0.65, c = toWorld(x, y);
    o.position.set(c.x, 1.7 * s, c.z); o.rotation.set(0, r() * 6, 0); o.scale.setScalar(s); o.updateMatrix(); trunk.setMatrixAt(ti++, o.matrix);
    o.position.set(c.x, 5.2 * s, c.z); o.scale.set(s, s * (0.9 + r() * 0.35), s); o.updateMatrix(); crown.setMatrixAt(i, o.matrix);
    crown.setColorAt(i, col.setHSL(0.25 + r() * 0.06, 0.5 + r() * 0.15, 0.1 + r() * 0.06));
  });
  conif.forEach(([x, y], i) => {
    const s = 0.8 + r() * 0.6, c = toWorld(x, y);
    o.position.set(c.x, 1.0 * s, c.z); o.rotation.set(0, r() * 6, 0); o.scale.set(s * 0.5, s * 0.6, s * 0.5); o.updateMatrix(); trunk.setMatrixAt(ti++, o.matrix);
    o.position.set(c.x, 0.6 * s, c.z); o.scale.set(s, s * (1 + r() * 0.3), s); o.updateMatrix(); cone.setMatrixAt(i, o.matrix);
    cone.setColorAt(i, col.setHSL(0.34 + r() * 0.04, 0.4 + r() * 0.1, 0.07 + r() * 0.04));
  });
  trunk.castShadow = crown.castShadow = cone.castShadow = true;
  crown.receiveShadow = cone.receiveShadow = true;
  parent.add(trunk, crown, cone);
}

function buildSubstation(parent, z) {
  groundRect(parent, z.x0, z.y0, z.x1, z.y1, std('gravel', { map: photo('gravel', [Math.round((z.x1 - z.x0) / 4), Math.round((z.y1 - z.y0) / 4)]), roughness: 1 }), 0.04);
  buildFence(parent, [[[z.x0 + 2, z.y0 + 2], [z.x1 - 2, z.y0 + 2]], [[z.x0 + 2, z.y1 - 2], [z.x1 - 2, z.y1 - 2]],
    [[z.x0 + 2, z.y0 + 2], [z.x0 + 2, z.y1 - 2]], [[z.x1 - 2, z.y0 + 2], [z.x1 - 2, z.y1 - 2]]], 2.6, '#8d959d', 2.5);
  const tf = std('transformer', { color: '#6f7a6a', roughness: 0.6, metalness: 0.4 });
  const steel = std('steel', { color: '#8d959d', roughness: 0.4, metalness: 0.8 });
  for (const [i, x] of [[0, z.x0 + 12], [1, z.x0 + 22], [2, z.x0 + 32]]) {
    boxAt(parent, 5, 4, 4, tf, x, 2, z.y1 - 11);
    for (let k = -2; k <= 2; k++) boxAt(parent, 0.2, 3, 5.2, tf, x + k * 0.9, 1.8, z.y1 - 11);
    for (const dx of [-1.2, 0, 1.2]) { const ins = boxAt(parent, 0.35, 2.2, 0.35, std('ins', { color: '#a35a3a' }), x + dx, 5.1, z.y1 - 11); }
    void i;
  }
  // Busbar gantry
  for (const x of [z.x0 + 8, z.x1 - 8]) for (const y of [z.y0 + 8, z.y0 + 16]) boxAt(parent, 0.5, 11, 0.5, steel, x, 5.5, y);
  for (const y of [z.y0 + 8, z.y0 + 16]) boxAt(parent, z.x1 - z.x0 - 15, 0.5, 0.5, steel, (z.x0 + z.x1) / 2, 11, y);
  // Transmission pylon outside the site + lines into the substation
  const py = toWorld(z.x1 + 40, z.y0 - 40);
  const pylon = new THREE.Group(); pylon.position.copy(py);
  const legGeo = new THREE.CylinderGeometry(0.2, 0.35, 32, 4);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const l = new THREE.Mesh(legGeo, steel); l.position.set(dx * 0.6, 16, dz * 0.6); l.rotation.set(dz * -0.03, 0, dx * 0.03); l.castShadow = true; pylon.add(l); }
  for (const h of [22, 28]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(14, 0.4, 0.4), steel); arm.position.y = h; pylon.add(arm); }
  parent.add(pylon);
  const lineMat = new THREE.LineBasicMaterial({ color: '#2b3036' });
  const end = toWorld((z.x0 + z.x1) / 2, z.y0 + 8);
  for (const dx of [-6, 6]) {
    const a = new THREE.Vector3(py.x + dx, 28, py.z), b = new THREE.Vector3(end.x + dx, 11, end.z);
    const pts = []; for (let t = 0; t <= 1; t += 0.1) { const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 3; pts.push(p); }
    parent.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  }
}

function buildWetland(parent, z, quality) {
  // Irregular pond shape inside the zone
  const c = toWorld((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2), rx = (z.x1 - z.x0) / 2 - 4, ry = (z.y1 - z.y0) / 2 - 4;
  const shape = new THREE.Shape();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2, k = 0.82 + 0.15 * Math.sin(a * 3) + 0.06 * Math.cos(a * 5);
    const p = [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
    i ? shape.lineTo(...p) : shape.moveTo(...p);
  }
  groundRect(parent, z.x0, z.y0, z.x1, z.y1, std('marsh', { color: '#55703d', roughness: 1 }), 0.035);
  const water = new THREE.Mesh(new THREE.ShapeGeometry(shape), std('water', { map: tex.water([0.08, 0.08]), roughness: 0.04, metalness: 0.55, color: '#86aebb' }));
  water.rotation.x = -Math.PI / 2; water.position.set(c.x, 0.06, c.z); water.receiveShadow = true; parent.add(water);
  // Reeds around the edge
  const r = rng(5), n = Math.round(260 * quality.trees);
  const reeds = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 1.6, 4), std('reed', { color: '#7d8a3c', roughness: 1 }), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, k = 0.85 + r() * 0.3;
    o.position.set(c.x + Math.cos(a) * rx * k, 0.8, c.z + Math.sin(a) * ry * k);
    o.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); o.scale.setScalar(0.7 + r() * 0.8); o.updateMatrix(); reeds.setMatrixAt(i, o.matrix);
  }
  parent.add(reeds);
}

function buildPipeline(parent, z) {
  groundRect(parent, z.x0, z.y0, z.x1, z.y1, std('easement', { color: '#a59b74', roughness: 1 }), 0.04);
  const post = std('marker', { color: '#f2c230', roughness: 0.6 }), cap = std('markerCap', { color: '#e5484d' });
  for (let y = z.y0 + 6; y < z.y1; y += 14) {
    boxAt(parent, 0.3, 1.4, 0.3, post, (z.x0 + z.x1) / 2, 0.7, y);
    boxAt(parent, 0.4, 0.3, 0.4, cap, (z.x0 + z.x1) / 2, 1.55, y);
  }
}

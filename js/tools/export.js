// ---------------------------------------------------------------------------
// js/tools/export.js — exports the procedural kit to GLB for Unreal/Blender.
// * Each building → its own GLB (origin = footprint centre, base at y = 0).
// * The fixed site environment → environment.glb (origin = site centre).
// Instanced meshes (trees, cars, fence posts) are expanded and merged, because
// Unreal's glTF importer does not read EXT_mesh_gpu_instancing.
// Labels, grid lines and overlays are skipped.
// window.__exportAll() returns { filename: base64 } (used by automation).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS } from '../data/buildings.js';
import { buildProcedural } from '../scene/models.js';
import { createWorld } from '../scene/world.js';
import { buildCampus } from '../scene/campus.js';

const FILES = {
  production: 'production', rawWarehouse: 'raw_warehouse', finishedWarehouse: 'finished_warehouse',
  loadingYard: 'loading_yard', maintenance: 'maintenance', admin: 'admin', parking: 'parking',
};

/**
 * Flatten an object tree into ONE mesh with one material slot per material.
 * Unreal then imports each GLB as exactly one Static Mesh asset whose pivot is
 * the glTF origin (footprint centre for buildings, site centre for the
 * environment). Instanced meshes are expanded and merged too.
 */
function exportable(src, name) {
  src.updateMatrixWorld(true);
  const groups = new Map();                       // material uuid → { mat, geos[] }
  const add = (geo, mat) => {
    if (!groups.has(mat.uuid)) groups.set(mat.uuid, { mat, geos: [] });
    groups.get(mat.uuid).geos.push(clean(geo));
  };
  const skip = o => { for (let p = o; p; p = p.parent) if (['labels', 'grid', 'zones'].includes(p.name)) return true; return false; };
  src.traverse(o => {
    if (skip(o) || o.isSprite || o.isLine || o.isLineSegments) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    if (o.isInstancedMesh) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); add(o.geometry.clone().applyMatrix4(m).applyMatrix4(o.matrixWorld), o.material); }
    } else if (o.isMesh) add(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material);
  });
  const mats = [], parts = [];
  for (const { mat, geos } of groups.values()) {
    const m = mergeGeometries(geos, false); if (!m) continue;
    const exportMat = mat.clone(); exportMat.name = mat.name || `${name}_mat${mats.length}`;
    exportMat.transparent = false; exportMat.depthWrite = true;   // Unreal: opaque materials
    mats.push(exportMat); parts.push(m);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts, true), mats);
  mesh.name = name;
  return mesh;
}
function clean(g) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
}
/** Small marker boxes at known positions: Unreal measures them to learn the axis mapping. */
function calibration(x, z) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#ff00ff' }));
  m.position.set(x, 0.5, z); g.add(m);
  return exportable(g, `calib_${x ? 'x' : 'z'}`);
}

const exporter = new GLTFExporter();
const toGLB = obj => exporter.parseAsync(obj, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

// A world is needed for the environment builder (lights/renderer are not exported).
const world = createWorld(document.getElementById('view'), { panelOffset: false });
const campus = buildCampus(world);
world.views.overview();

const jobs = [
  ...BUILDINGS.map(b => ({ name: `${FILES[b.id]}.glb`, make: () => exportable(buildProcedural(b), FILES[b.id]) })),
  { name: 'environment.glb', make: () => exportable(campus.root, 'environment') },
  { name: 'calib_x.glb', make: () => calibration(10, 0) },
  { name: 'calib_z.glb', make: () => calibration(0, 10) },
];

async function exportAll() {
  const out = {};
  for (const j of jobs) out[j.name] = b64(await toGLB(j.make()));
  return out;
}
window.__exportAll = exportAll;

function download(name, buf) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const list = document.getElementById('list');
list.innerHTML = jobs.map((j, i) => `<li><span>${j.name}</span><button class="btn small" data-i="${i}">Download</button></li>`).join('');
list.addEventListener('click', async e => {
  const b = e.target.closest('[data-i]'); if (!b) return;
  const j = jobs[b.dataset.i]; download(j.name, await toGLB(j.make()));
});
document.getElementById('all').onclick = async () => { for (const j of jobs) download(j.name, await toGLB(j.make())); };

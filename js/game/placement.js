// ---------------------------------------------------------------------------
// js/game/placement.js — selecting, placing, dragging and rotating buildings.
//
// Desktop: drag a card from the panel onto the map, or click a card then click
//          the map. Drag placed buildings to move them. R = rotate, Del = remove.
// Touch:   tap a card, then tap the map. Drag a building with one finger.
//          One finger on empty ground orbits, two fingers pan/zoom.
// Everything snaps to the 5 m grid and is clamped inside the site boundary.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { SITE } from '../data/site.js';
import { BUILDINGS, BUILDING_BY_ID } from '../data/buildings.js';
import { footprintSize, doorPoint, rectCentre, buildingRect } from './geometry.js';
import { loadBuildingModel, makeLabel, makeFootprint } from '../scene/models.js';
import { toWorld, toSite } from '../scene/world.js';

const ROT_Y = rot => (-rot * Math.PI) / 180;   // site rotation (clockwise) → three.js Y rotation

/** Snap a building centre so its corner sits on the grid and it stays inside the site. */
export function snapPosition(def, x, y, rot) {
  const { w, d } = footprintSize(def, rot), g = SITE.grid;
  let x0 = Math.round((x - w / 2) / g) * g, y0 = Math.round((y - d / 2) / g) * g;
  x0 = Math.max(0, Math.min(SITE.width - w, x0));
  y0 = Math.max(0, Math.min(SITE.height - d, y0));
  return { x: x0 + w / 2, y: y0 + d / 2, rot };
}

export function createPlacement(world, container, { onChange = () => {}, onSelect = () => {}, onMode = () => {}, readOnly: readOnlyAtStart = false } = {}) {
  let readOnly = readOnlyAtStart;       // switchable: a team's design becomes view-only after it is submitted
  const { scene, camera, controls, renderer } = world;
  const root = new THREE.Group(); root.name = 'buildings'; scene.add(root);
  const routes = new THREE.Group(); routes.name = 'routes'; routes.visible = false; scene.add(routes);

  const layout = {};                   // id → { x, y, rot }
  const objs = {};                     // id → { group, footprint, label }
  let issues = {};
  let selected = null;
  let placing = null;                  // { id, fromCard }
  let drag = null;                     // { id, offset:{x,y}, pointerId }
  let down = null;                     // for click-to-deselect
  let labelsVisible = true;

  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();

  function pointerSite(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(groundPlane, hit) ? toSite(hit) : null;
  }
  function overCanvas(e) {
    const r = renderer.domElement.getBoundingClientRect();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom &&
      (el === renderer.domElement || el === container);
  }
  function pickBuilding(e) {
    pointerSite(e);    // sets raycaster
    const placed = Object.keys(layout).map(id => objs[id]?.group).filter(Boolean);
    const hits = raycaster.intersectObjects(placed, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.buildingId) o = o.parent;
      if (o && !(o.isSprite)) return o.userData.buildingId;
    }
    return null;
  }

  // ---- object management ----
  async function ensureObject(id) {
    if (objs[id]) return objs[id];
    const def = BUILDING_BY_ID[id];
    const group = new THREE.Group(); group.userData.buildingId = id; group.visible = false;
    objs[id] = { group, footprint: null, label: null, model: null };
    root.add(group);
    const model = await loadBuildingModel(def);
    group.add(model);
    const fp = makeFootprint(def.w, def.d); fp.visible = false; group.add(fp);
    const label = makeLabel(def.short, def.color, Math.max(def.height, 4) + 9); label.visible = labelsVisible; group.add(label);
    Object.assign(objs[id], { footprint: fp, label, model });
    if (layout[id]) applyTransform(id, false);
    world.requestRender();
    return objs[id];
  }

  function applyTransform(id, animateDrop) {
    const o = objs[id], p = layout[id] || (placing?.id === id ? placing.preview : null);
    if (!o || !p) return;
    const c = toWorld(p.x, p.y);
    o.group.position.set(c.x, 0, c.z);
    o.group.rotation.y = ROT_Y(p.rot);
    o.group.visible = true;
    if (animateDrop && o.model) {
      let t = 0; o.model.position.y = 10;
      world.anims.add(dt => { t = Math.min(1, t + dt / 0.35); o.model.position.y = 10 * (1 - t) * (1 - t); return t < 1; });
    }
    refreshFootprint(id);
    world.requestRender();
  }

  function refreshFootprint(id) {
    const o = objs[id]; if (!o?.footprint) return;
    const bad = (issues[id] || []).length > 0;
    const isSel = selected === id || placing?.id === id;
    o.footprint.visible = bad || isSel;
    const color = bad ? '#e5484d' : '#3fb27f';
    o.footprint.userData.fill.material.color.set(color);
    o.footprint.userData.fill.material.opacity = bad ? 0.6 : 0.4;
    o.footprint.userData.line.material.color.set(isSel && !bad ? '#f5a524' : color);
  }
  const refreshAll = () => { for (const id of Object.keys(objs)) refreshFootprint(id); world.requestRender(); };

  function commit(id, pos, { drop = false, silent = false } = {}) {
    const def = BUILDING_BY_ID[id];
    const p = snapPosition(def, pos.x, pos.y, pos.rot ?? layout[id]?.rot ?? 0);
    const prev = layout[id];
    if (prev && prev.x === p.x && prev.y === p.y && prev.rot === p.rot) return false;
    layout[id] = p;
    applyTransform(id, drop);
    updateRoutes();
    if (!silent) onChange(getLayout());
    return true;
  }

  // ---- selection / modes ----
  function select(id) {
    selected = id;
    refreshAll();
    onSelect(id);
  }
  async function startPlacing(id, { fromCard = false } = {}) {
    if (readOnly) return;
    cancelPlacing();
    if (layout[id]) { select(id); return; }   // already placed → just select it
    placing = { id, fromCard, preview: null };
    select(null);
    await ensureObject(id);
    onMode('placing', id);
  }
  function cancelPlacing() {
    if (!placing) return;
    const id = placing.id;
    placing = null;
    if (!layout[id] && objs[id]) objs[id].group.visible = false;
    refreshAll();
    onMode('idle', null);
  }
  function previewAt(e) {
    const s = pointerSite(e); if (!s || !placing) return;
    const def = BUILDING_BY_ID[placing.id];
    placing.preview = snapPosition(def, s.x, s.y, placing.preview?.rot ?? 0);
    applyTransform(placing.id, false);
  }

  // ---- pointer events (capture phase on container: runs before OrbitControls) ----
  function onPointerDown(e) {
    if (readOnly || e.button > 0) return;
    if (!e.isPrimary) {                       // second finger → give camera control back
      if (drag) endDrag();
      return;
    }
    const s = pointerSite(e);
    if (placing && s) {
      const id = placing.id, rot = placing.preview?.rot ?? 0;
      placing = null;
      commit(id, { x: s.x, y: s.y, rot }, { drop: true });
      onMode('idle', null);
      select(id);
      beginDrag(id, s, e);
      return;
    }
    const id = pickBuilding(e);
    if (id && s) { select(id); beginDrag(id, s, e); return; }
    down = { x: e.clientX, y: e.clientY };
  }
  function beginDrag(id, s, e) {
    drag = { id, offset: { x: layout[id].x - s.x, y: layout[id].y - s.y }, pointerId: e.pointerId, moved: false };
    controls.enabled = false;
    container.style.cursor = 'grabbing';
    try { container.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }
  function endDrag() {
    if (!drag) return;
    try { container.releasePointerCapture(drag.pointerId); } catch { /* ignore */ }
    drag = null; controls.enabled = true; container.style.cursor = '';
  }
  function onPointerMove(e) {
    if (drag && e.pointerId === drag.pointerId) {
      const s = pointerSite(e); if (!s) return;
      if (commit(drag.id, { x: s.x + drag.offset.x, y: s.y + drag.offset.y, rot: layout[drag.id].rot })) drag.moved = true;
      return;
    }
    if (placing && e.pointerType === 'mouse') {
      if (overCanvas(e)) previewAt(e);
      else if (objs[placing.id] && !layout[placing.id]) { objs[placing.id].group.visible = false; world.requestRender(); }
      return;
    }
    if (e.pointerType === 'mouse' && !readOnly && overCanvas(e) && e.buttons === 0) {
      container.style.cursor = pickBuilding(e) ? 'grab' : '';
    }
  }
  function onPointerUp(e) {
    if (drag && e.pointerId === drag.pointerId) { endDrag(); return; }
    if (placing?.fromCard) {                       // drag-and-drop from the panel
      if (overCanvas(e)) {
        const s = pointerSite(e), id = placing.id, rot = placing.preview?.rot ?? 0;
        if (s) { placing = null; commit(id, { x: s.x, y: s.y, rot }, { drop: true }); onMode('idle', null); select(id); }
      } else placing.fromCard = false;             // released over the panel → wait for a click on the map
      return;
    }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && selected) select(null);
    down = null;
  }
  function onKey(e) {
    if (readOnly || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'Escape') { cancelPlacing(); select(null); }
    if ((e.key === 'r' || e.key === 'R') && (selected || placing)) { e.preventDefault(); rotate(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); remove(selected); }
  }

  container.addEventListener('pointerdown', onPointerDown, { capture: true });
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKey);

  // ---- actions ----
  function rotate(id = selected) {
    if (readOnly) return;
    if (placing && !id) {
      const def = BUILDING_BY_ID[placing.id], p = placing.preview || { x: SITE.width / 2, y: SITE.height / 2, rot: 0 };
      placing.preview = snapPosition(def, p.x, p.y, (p.rot + 90) % 360);
      applyTransform(placing.id, false); return;
    }
    if (!id || !layout[id]) return;
    const p = layout[id];
    commit(id, { x: p.x, y: p.y, rot: (p.rot + 90) % 360 });
  }
  function remove(id = selected) {
    if (readOnly || !id || !layout[id]) return;
    delete layout[id];
    if (objs[id]) objs[id].group.visible = false;
    if (selected === id) select(null);
    updateRoutes();
    onChange(getLayout());
    world.requestRender();
  }
  function reset({ force = false } = {}) {
    if (readOnly && !force) return;
    cancelPlacing();
    for (const id of Object.keys(layout)) { delete layout[id]; if (objs[id]) objs[id].group.visible = false; }
    select(null); updateRoutes(); onChange(getLayout()); world.requestRender();
  }
  async function setLayout(newLayout, { silent = false } = {}) {
    for (const id of Object.keys(layout)) { delete layout[id]; if (objs[id]) objs[id].group.visible = false; }
    for (const [id, p] of Object.entries(newLayout || {})) {
      if (!BUILDING_BY_ID[id] || typeof p?.x !== 'number') continue;
      layout[id] = snapPosition(BUILDING_BY_ID[id], p.x, p.y, [0, 90, 180, 270].includes(p.rot) ? p.rot : 0);
    }
    await Promise.all(Object.keys(layout).map(id => ensureObject(id).then(() => applyTransform(id, false))));
    updateRoutes();
    if (!silent) onChange(getLayout());
  }
  function getLayout() { return structuredClone(layout); }
  function setIssues(next) { issues = next || {}; refreshAll(); }
  function setLabels(v) { labelsVisible = v; for (const o of Object.values(objs)) if (o.label) o.label.visible = v; world.requestRender(); }
  function setRoutes(v) { routes.visible = v; updateRoutes(); world.requestRender(); }
  function focusSelected() {
    const p = selected && layout[selected]; if (p) world.flyTo(p.x, p.y, 110);
  }

  // ---- route overlay: material flow, truck route, pedestrian route ----
  function updateRoutes() {
    if (!routes.visible) return;
    while (routes.children.length) { const c = routes.children.pop(); c.geometry?.dispose(); }
    const L = layout, D = BUILDING_BY_ID, door = (id, n) => doorPoint(D[id], L[id], n);
    if (L.rawWarehouse && L.production) ribbon([door('rawWarehouse', 'feed'), door('production', 'in')], '#4f8fd9', 1.6);
    if (L.production && L.finishedWarehouse) ribbon([door('production', 'out'), door('finishedWarehouse', 'intake')], '#3fb27f', 1.6);
    if (L.loadingYard) {
      const yc = rectCentre(buildingRect(D.loadingYard, L.loadingYard));
      ribbon([SITE.truckGate, yc], '#f5a524', 2.2);
      for (const wh of ['rawWarehouse', 'finishedWarehouse']) if (L[wh]) ribbon([yc, door(wh, 'dock')], '#f5a524', 1.0);
    }
    const ped = [];
    if (L.parking) ped.push(rectCentre(buildingRect(D.parking, L.parking)));
    if (L.admin) ped.push(door('admin', 'entrance'));
    if (L.production) ped.push(door('production', 'staff'));
    if (ped.length > 1) ribbon(ped, '#9b8cf0', 1.2);
    world.requestRender();
  }
  function ribbon(points, color, width) {
    const matl = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false });
    for (let i = 0; i < points.length - 1; i++) {
      const a = toWorld(points[i].x, points[i].y), b = toWorld(points[i + 1].x, points[i + 1].y);
      const len = a.distanceTo(b); if (len < 0.5) continue;
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(width, len), matl);
      seg.rotation.x = -Math.PI / 2; seg.rotation.z = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI;
      seg.position.set((a.x + b.x) / 2, 0.6, (a.z + b.z) / 2); seg.renderOrder = 20; routes.add(seg);
      const head = new THREE.Mesh(new THREE.CircleGeometry(width * 1.8, 3), matl);
      head.rotation.x = -Math.PI / 2; head.rotation.z = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2 + Math.PI;
      head.position.set(b.x, 0.62, b.z); head.renderOrder = 20; routes.add(head);
    }
  }

  // Pre-build every model in the background so the first tap feels instant.
  const ready = Promise.all(BUILDINGS.map(b => ensureObject(b.id)));

  return {
    ready, startPlacing, cancelPlacing, select, rotate, remove, reset, setLayout, getLayout,
    setIssues, setLabels, setRoutes, focusSelected,
    setReadOnly(v) { readOnly = Boolean(v); if (readOnly) { cancelPlacing(); if (drag) endDrag(); select(null); container.style.cursor = ''; } },
    get readOnly() { return readOnly; },
    get selected() { return selected; }, get placing() { return placing?.id || null; },
    dispose() {
      container.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKey);
    },
  };
}

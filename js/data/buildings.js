// ---------------------------------------------------------------------------
// js/data/buildings.js — the building catalogue (data-driven, like Unreal
// Data Assets). Footprint w × d is in metres at rotation 0 (w along x, d along y).
// Doors are local offsets from the building centre at rotation 0; they rotate
// with the building, so orientation matters for scoring.
// `model` is an optional GLB exported from Unreal (null = use the procedural
// kit model in js/scene/models.js). GLBs are auto-fitted to the footprint.
// ---------------------------------------------------------------------------

export const BUILDINGS = [
  {
    id: 'production', name: 'Production hall', short: 'Production',
    w: 60, d: 40, color: '#e8a23a', height: 14,
    desc: 'Core manufacturing. Receives raw materials on its west side, ships finished goods from its east side.',
    doors: { in: { x: -30, y: 0 }, out: { x: 30, y: 0 }, staff: { x: 0, y: 20 } },
    model: null, // e.g. 'assets/models/production.glb' once exported from Unreal
  },
  {
    id: 'rawWarehouse', name: 'Raw-material warehouse', short: 'Raw materials',
    w: 40, d: 30, color: '#4f8fd9', height: 11,
    desc: 'Stores incoming materials. Feed door (east) supplies production; truck dock (south) receives deliveries.',
    doors: { feed: { x: 20, y: 0 }, dock: { x: 0, y: 15 } },
    model: null, // e.g. 'assets/models/raw_warehouse.glb' once exported from Unreal
  },
  {
    id: 'finishedWarehouse', name: 'Finished-goods warehouse', short: 'Finished goods',
    w: 40, d: 30, color: '#3fb27f', height: 11,
    desc: 'Stores products ready to ship. Intake door (west) receives from production; truck dock (south) ships out.',
    doors: { intake: { x: -20, y: 0 }, dock: { x: 0, y: 15 } },
    model: null, // e.g. 'assets/models/finished_warehouse.glb' once exported from Unreal
  },
  {
    id: 'loadingYard', name: 'Loading / unloading yard', short: 'Loading yard',
    w: 30, d: 25, color: '#9aa3ad', height: 0.3,
    desc: 'Truck manoeuvring and docking area. Must touch a road and sit between both warehouses.',
    doors: { centre: { x: 0, y: 0 } },
    model: null, // e.g. 'assets/models/loading_yard.glb' once exported from Unreal
  },
  {
    id: 'maintenance', name: 'Maintenance workshop', short: 'Maintenance',
    w: 25, d: 20, color: '#d9603b', height: 8,
    desc: 'Repairs production equipment. Close to production, away from offices.',
    doors: { door: { x: 0, y: 10 } },
    model: null, // e.g. 'assets/models/maintenance.glb' once exported from Unreal
  },
  {
    id: 'admin', name: 'Administration building', short: 'Admin',
    w: 25, d: 15, color: '#8f7ae0', height: 12,
    desc: 'Offices and reception. Visitors arrive here from the main entrance (door on the south side).',
    doors: { entrance: { x: 0, y: 7.5 } },
    model: null, // e.g. 'assets/models/admin.glb' once exported from Unreal
  },
  {
    id: 'parking', name: 'Staff & visitor parking', short: 'Parking',
    w: 35, d: 25, color: '#6b7480', height: 0.3,
    desc: 'Cars only. Near the main entrance and administration, separate from truck traffic.',
    doors: { centre: { x: 0, y: 0 } },
    model: null, // e.g. 'assets/models/parking.glb' once exported from Unreal
  },
];

export const BUILDING_BY_ID = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));

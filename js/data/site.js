// ---------------------------------------------------------------------------
// js/data/site.js — the fixed "level": land, roads, gates and restricted zones.
// All units are metres. 2D site coordinates: x = west→east (0..W),
// y = north→south (0..H). The 3D scene maps (x, y) → (x - W/2, 0, y - H/2).
// This file plays the role of an Unreal level layout / DataTable.
// ---------------------------------------------------------------------------

export const SITE = {
  width: 240,
  height: 160,
  grid: 5,

  // Gates are points on the boundary (used for distance scoring).
  mainGate:  { x: 120, y: 160, label: 'Main entrance (staff & visitors)' },
  truckGate: { x: 240, y: 64,  label: 'Truck gate (heavy goods vehicles)' },

  // Internal roads double as the emergency / fire-access network.
  // Any building covering a road blocks emergency access.
  roads: [
    { id: 'spine', name: 'Main spine road', x0: 115, y0: 60, x1: 125, y1: 160 },
    { id: 'cross', name: 'Logistics road',  x0: 14,  y0: 60, x1: 240, y1: 68 },
  ],

  // Restricted zones — building inside one = penalty.
  restricted: [
    { id: 'substation', name: 'High-voltage substation', kind: 'electrical',
      x0: 196, y0: 0, x1: 240, y1: 36,
      why: 'Live 110 kV equipment. Keep buildings out and maintain a buffer.' },
    { id: 'wetland', name: 'Protected wetland / flood zone', kind: 'wetland',
      x0: 0, y0: 112, x1: 48, y1: 160,
      why: 'Floods in spring and is environmentally protected.' },
    { id: 'pipeline', name: 'Gas pipeline easement', kind: 'pipeline',
      x0: 160, y0: 68, x1: 168, y1: 160,
      why: 'Underground gas main. Nothing may be built on top of it.' },
  ],
};

// Points of interest for the Stage 1 site tour (2D coords + camera distance).
export const TOUR = [
  { id: 'overview',  title: 'The site',      x: 120, y: 80,  dist: 260,
    text: 'A 240 m × 160 m plot (3.8 ha). Grid squares are 5 m. Everything you place snaps to this grid.' },
  { id: 'main',      title: 'Main entrance', x: 120, y: 155, dist: 90,
    text: 'Staff and visitors arrive here. Administration and parking should be easy to reach from this gate.' },
  { id: 'truck',     title: 'Truck gate',    x: 232, y: 64,  dist: 90,
    text: 'Heavy goods vehicles enter from the east along the logistics road. Keep truck routes short and away from pedestrians.' },
  { id: 'roads',     title: 'Fire-access roads', x: 120, y: 64, dist: 150,
    text: 'The spine and logistics roads are the emergency access network. Never build on them.' },
  { id: 'substation',title: 'Substation',    x: 218, y: 18,  dist: 90,
    text: 'Restricted: high-voltage equipment. Keep a safety buffer.' },
  { id: 'wetland',   title: 'Wetland',       x: 24,  y: 136, dist: 90,
    text: 'Restricted: protected flood zone. Building here is not allowed.' },
  { id: 'pipeline',  title: 'Pipeline easement', x: 164, y: 114, dist: 110,
    text: 'Restricted: an underground gas main crosses the south-east of the site.' },
];

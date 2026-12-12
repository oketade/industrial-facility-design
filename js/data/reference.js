// ---------------------------------------------------------------------------
// js/data/reference.js — an expert reference layout (95.6/100, the best found by
// simulated annealing; scripts/optimise.js reaches ≈ 86–88). 100 is not reachable:
// a loading yard next to both warehouse docks is ~100 m from the truck gate. Shown by the presenter after the challenge to discuss
// trade-offs. Also used by tests/scoring.test.js.
// ---------------------------------------------------------------------------
export const REFERENCE_LAYOUT = {
  production: { x: 100, y: 30, rot: 270 },
  rawWarehouse: { x: 90, y: 90, rot: 270 },
  finishedWarehouse: { x: 140, y: 15, rot: 0 },
  loadingYard: { x: 132.5, y: 45, rot: 270 },
  maintenance: { x: 67.5, y: 20, rot: 180 },
  admin: { x: 107.5, y: 132.5, rot: 90 },
  parking: { x: 87.5, y: 127.5, rot: 270 },
};

const sharp = require('sharp'); const fs = require('fs');
const OUT = process.argv[2];
const W = 1600, H = 880;
const C = { bg:'#15181D', box:'#1F242C', text:'#FFFFFF', muted:'#AEB6C0', green:'#3FB27F', amber:'#F5A524', grey:'#7A838E', blue:'#4F8FD9' };
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">
<defs>${['green','amber','grey','blue'].map(k=>`<marker id="ar-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C[k]}"/></marker>`).join('')}</defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/>`;
const cols = [
  { x: 30,   w: 350, title: 'AUTHORING · 3D CONTENT' },
  { x: 425,  w: 350, title: 'UNREAL ENGINE 5 · OFFLINE' },
  { x: 820,  w: 370, title: 'BROWSER · THREE.JS APP' },
  { x: 1235, w: 335, title: 'CLOUD SERVICES' },
];
for (const c of cols) {
  s += `<rect x="${c.x-12}" y="22" width="${c.w+24}" height="${H-130}" rx="18" fill="#1A1E24" stroke="#2A3039"/>`;
  s += `<text x="${c.x}" y="58" font-size="17" font-weight="700" fill="${C.amber}" letter-spacing="1">${esc(c.title)}</text>`;
}
const box = (col, y, h, title, lines, status) => {
  const c = cols[col], st = { ok: C.green, wip: C.amber, fut: C.grey }[status];
  const dash = status === 'ok' ? '' : ' stroke-dasharray="10 7"';
  s += `<rect x="${c.x}" y="${y}" width="${c.w}" height="${h}" rx="12" fill="${C.box}" stroke="${st}" stroke-width="3"${dash}/>`;
  s += `<circle cx="${c.x+22}" cy="${y+30}" r="7" fill="${st}"/>`;
  s += `<text x="${c.x+40}" y="${y+38}" font-size="23" font-weight="700" fill="${C.text}">${esc(title)}</text>`;
  lines.forEach((l, i) => s += `<text x="${c.x+22}" y="${y+70+i*26}" font-size="19.5" fill="#C3CAD3">${esc(l)}</text>`);
  return { x: c.x, y, w: c.w, h, cx: c.x + c.w/2, cy: y + h/2, r: c.x + c.w, b: y + h };
};
const arrow = (x1,y1,x2,y2,color='green',dashed=false,label='',lx,ly) => {
  s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C[color]}" stroke-width="3"${dashed?' stroke-dasharray="9 7"':''} marker-end="url(#ar-${color})"/>`;
  if (label) s += `<text x="${lx ?? (x1+x2)/2}" y="${ly ?? (y1+y2)/2 - 8}" font-size="16" fill="${C.muted}" text-anchor="middle">${esc(label)}</text>`;
};
const bh = 150, y0 = 85, gap = 28;
const Y = i => y0 + i*(bh+gap);
const a1 = box(0, Y(0), bh, 'Modular building kit', ['models.js · campus.js', 'walls, doors, roofs, docks', 'written as reusable code'], 'ok');
const a2 = box(0, Y(1), bh, 'GLB exporter', ['tools/export-glb.html', 'Three.js GLTFExporter', 'one mesh per building'], 'ok');
const a3 = box(0, Y(2), bh, '10 GLB asset files', ['unreal/glb/*.glb', 'glTF 2.0 binary, metres, Y-up', '7 buildings + site + 2 markers'], 'ok');
const b0 = box(1, Y(0), bh, 'Full digital twin (future)', ['World Partition · Data Layers', 'Level Instances · HLOD', 'live sensor and ERP data'], 'fut');
const b1 = box(1, Y(1), bh, 'render_shots.py', ['2560×1440 cinematic renders', 'glTF export back to the web', '(Unreal not installed yet)'], 'wip');
const b2 = box(1, Y(2), bh, 'build_campus.py', ['imports the GLBs, places them', 'from layout JSON, adds sky,', 'sun, fog and cameras'], 'wip');
const c1 = box(2, Y(0), bh, 'Three.js scene', ['world.js · renders the same kit', 'live: lights, fog, shadows,', 'on-demand rendering'], 'ok');
const c2 = box(2, Y(1), bh, 'Placement & interaction', ['placement.js · drag, rotate 90°,', 'snap to 5 m grid, red/green', 'rule highlights'], 'ok');
const c3 = box(2, Y(2), bh, 'Scoring engine', ['scoring.js · pure JavaScript', '5 criteria + penalties = 100', '14 automated tests pass'], 'ok');
const c4 = box(2, Y(3), bh, 'Data layer', ['api.js · Supabase client', 'sessions, submissions, timer', 'offline fallback: localStorage'], 'ok');
const d1 = box(3, Y(0), bh, 'GitHub Pages', ['static hosting for HTML,', 'CSS and JavaScript', 'files ready · deploy pending'], 'wip');
const d2 = box(3, Y(1), bh, 'Phones + projector', ['QR code join (no install)', 'presenter console, timer,', 'leaderboard, medal ceremony'], 'ok');
const d3 = box(3, Y(3), bh, 'Supabase', ['Postgres: sessions, submissions', 'Row Level Security policies', 'Realtime push to leaderboard'], 'ok');
arrow(a1.cx, a1.b, a2.cx, a2.y - 4); arrow(a2.cx, a2.b, a3.cx, a3.y - 4);
arrow(a3.r, a3.cy, b2.x - 4, b2.cy, 'amber', true);
arrow(b2.cx, b2.y, b1.cx, b1.b + 4, 'amber', true);
arrow(b1.cx, b1.y, b0.cx, b0.b + 4, 'grey', true);
arrow(b1.r, b1.y + 40, c1.x - 4, c1.b - 30, 'amber', true);
arrow(c1.cx, c1.b, c2.cx, c2.y - 4); arrow(c2.cx, c2.b, c3.cx, c3.y - 4); arrow(c3.cx, c3.b, c4.cx, c4.y - 4);
arrow(d1.x - 4, d1.cy, c1.r + 4, c1.cy, 'amber', true);
arrow(d1.cx, d1.b, d2.cx, d2.y - 4, 'amber', true);
arrow(c4.r + 4, c4.cy - 25, d3.x - 4, d3.cy - 25, 'green');
arrow(d3.x - 4, d3.cy + 25, c4.r + 4, c4.cy + 25, 'green');
// legend
const ly = H - 62;
const leg = [['ok','Implemented and tested'],['wip','Written or prepared, not yet run or verified'],['fut','Future full Unreal implementation']];
let lx = 40;
for (const [k, t] of leg) {
  const col = { ok: C.green, wip: C.amber, fut: C.grey }[k];
  s += `<rect x="${lx}" y="${ly-20}" width="46" height="26" rx="6" fill="${C.box}" stroke="${col}" stroke-width="3"${k==='ok'?'':' stroke-dasharray="8 5"'}/>`;
  s += `<text x="${lx+60}" y="${ly}" font-size="20" fill="${C.text}">${esc(t)}</text>`;
  lx += 60 + t.length * 10.5 + 60;
}
s += `</svg>`;
fs.writeFileSync(OUT + '.svg', s);
sharp(Buffer.from(s), { density: 144 }).png().toFile(OUT + '.png').then(i => console.log(i));

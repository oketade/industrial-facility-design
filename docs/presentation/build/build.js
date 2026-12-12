// Builds docs/presentation/Peter_Industrial_Digital_Twins_Practical_Implementation.pptx
const pptxgen = require('pptxgenjs');
const sharp = require('sharp');
const React = require('react');
const RDS = require('react-dom/server');
const fa = require('react-icons/fa');
const path = require('path');
const { applyTheme } = require('C:/Users/oketa/.claude/skills/synced/b48d4dad-1858-4319-8ba9-10dc0f2aa1c8_ab9d1206-a229-403b-8b88-35bc2823b054/pptx/scripts/apply_theme.js');

const ROOT = 'C:/Users/oketa/Industrial_facility design';
const SHOT = n => path.join(ROOT, 'docs/screenshots/presentation', n);
const OUT = path.join(ROOT, 'docs/presentation/Peter_Industrial_Digital_Twins_Practical_Implementation.pptx');

const HEX = { bg: '15181D', surface: '1F242C', line: '2F3640', white: 'FFFFFF', muted: 'AEB6C0', orange: 'F5A524', blue: '4F8FD9', green: '3FB27F', grey: '7A838E', red: 'D9603B', purple: '8F7AE0' };
const THEME = {
  name: 'Industrial Dark', headFontFace: 'Arial', bodyFontFace: 'Calibri',
  colors: { dk1: HEX.bg, lt1: HEX.white, dk2: HEX.surface, lt2: HEX.muted, accent1: HEX.orange, accent2: HEX.blue, accent3: HEX.green, accent4: HEX.grey, accent5: HEX.red, accent6: HEX.purple, hlink: HEX.orange, folHlink: HEX.muted },
};

async function icon(Comp, color = '#FFFFFF', size = 256) {
  const svg = RDS.renderToStaticMarkup(React.createElement(Comp, { color, size }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return 'image/png;base64,' + buf.toString('base64');
}
async function fadePng() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="16"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#${HEX.bg}" stop-opacity="1"/><stop offset="1" stop-color="#${HEX.bg}" stop-opacity="0"/></linearGradient></defs><rect width="800" height="16" fill="url(#g)"/></svg>`;
  return 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5
  pres.title = 'Industrial Digital Twins and Practical Implementation';
  pres.author = 'Peter Adedayo Oketade';
  pres.subject = 'World Building with Unreal Engine – Part 3';
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;
  // C.text1 = bg (dk1), C.text2 = surface (dk2), C.background1 = white, C.background2 = muted
  const BG = C.text1, SURF = C.text2, WHITE = C.background1, MUTED = C.background2;
  const ORANGE = C.accent1, BLUE = C.accent2, GREEN = C.accent3, GREY = C.accent4;

  // ---------- layouts ----------
  pres.defineSlideMaster({
    title: 'Title', background: { color: HEX.bg },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 1.3, w: 5.3, h: 1.6, fontFace: 'Arial', fontSize: 36, bold: true, color: WHITE, valign: 'top', align: 'left', margin: 0 }, text: '' } },
    ],
  });
  pres.defineSlideMaster({
    title: 'Content', background: { color: HEX.bg },
    margin: [0.5, 0.6, 0.6, 0.6],
    slideNumber: { x: 12.15, y: 7.0, w: 0.6, h: 0.3, fontFace: 'Calibri', fontSize: 11, color: HEX.muted, align: 'right' },
    objects: [
      { text: { text: 'Section 3 of 3  ·  Peter Adedayo Oketade', options: { x: 0.6, y: 7.0, w: 6, h: 0.3, fontFace: 'Calibri', fontSize: 11, color: MUTED, margin: 0 } } },
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 0.62, w: 12.15, h: 0.7, fontFace: 'Arial', fontSize: 32, bold: true, color: WHITE, valign: 'top', align: 'left', margin: 0 }, text: '' } },
    ],
  });

  const ic = {};
  for (const [k, comp, col] of [
    ['cubes', fa.FaCubes], ['ruler', fa.FaRulerCombined], ['map', fa.FaMapMarkedAlt], ['db', fa.FaDatabase], ['clone', fa.FaClone], ['perf', fa.FaTachometerAlt],
    ['qr', fa.FaQrcode], ['users', fa.FaUsers], ['compass', fa.FaCompass], ['move', fa.FaArrowsAlt], ['send', fa.FaPaperPlane],
    ['route', fa.FaRoute], ['shield', fa.FaShieldAlt], ['industry', fa.FaIndustry], ['vr', fa.FaVrCardboard], ['diagram', fa.FaProjectDiagram], ['grid', fa.FaThLarge],
  ]) ic[k] = await icon(comp, '#15181D');
  const fade = await fadePng();

  const kicker = (s, t) => s.addText(t, { x: 0.6, y: 0.3, w: 12, h: 0.3, fontFace: 'Calibri', fontSize: 13, bold: true, color: ORANGE, charSpacing: 2, margin: 0, isTextBox: true, objectName: 'Kicker' });
  const frame = (s, img, x, y, w, h, name, sizing) => {
    s.addShape(pres.shapes.RECTANGLE, { x: x - 0.03, y: y - 0.03, w: w + 0.06, h: h + 0.06, fill: { color: SURF }, line: { color: HEX.line, width: 1 }, objectName: name + ' frame' });
    s.addImage({ path: SHOT(img), x, y, w, h, sizing: sizing ? { type: 'cover', w, h } : undefined, altText: name, objectName: name });
  };
  const cite = (s, t, y = 6.62) => s.addText(t, { x: 0.6, y, w: 12.15, h: 0.28, fontFace: 'Calibri', fontSize: 10, color: MUTED, italic: true, margin: 0, isTextBox: true, objectName: 'Source' });
  const iconDot = (s, img, x, y, d, fill, name) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: 'none' }, objectName: name + ' circle' });
    const p = d * 0.25; s.addImage({ data: img, x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, objectName: name + ' icon' });
  };
  const numDot = (s, n, x, y, d, fill, name) => s.addText(String(n), { shape: pres.shapes.OVAL, x, y, w: d, h: d, fill: { color: fill }, line: { type: 'none' }, fontFace: 'Arial', fontSize: 15, bold: true, color: BG, align: 'center', valign: 'middle', margin: 0, objectName: name });
  const card = (s, x, y, w, h, name, border = HEX.line, dash) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: SURF }, line: { color: border, width: 1.25, dashType: dash }, objectName: name });

  // ================= Slide 1 — World Building in Industrial Digital Twins =================
  pres.addSection({ title: 'Introduction' });
  let s = pres.addSlide({ masterName: 'Title', sectionTitle: 'Introduction' });
  s.addImage({ path: SHOT('02-campus-overview-clean.png'), x: 5.9, y: 0, w: 7.433, h: 7.5, sizing: { type: 'cover', w: 7.433, h: 7.5 }, altText: 'The industrial campus rendered in the browser app', objectName: 'Hero campus' });
  s.addImage({ data: fade, x: 5.88, y: 0, w: 1.6, h: 7.5, objectName: 'Hero fade' });
  s.addText('WORLD BUILDING WITH UNREAL ENGINE  ·  PART 3', { x: 0.6, y: 0.85, w: 5.6, h: 0.35, fontFace: 'Calibri', fontSize: 13, bold: true, color: ORANGE, charSpacing: 1, margin: 0, isTextBox: true, objectName: 'Kicker' });
  s.addText('World Building in Industrial Digital Twins', { placeholder: 'title' });
  const intro = [
    ['industry', 'A factory site is a 3D world', 'Halls, warehouses, roads, gates and hazard zones at real scale'],
    ['diagram', 'A digital twin adds purpose', 'The 3D world is used to plan, test and decide before building [2]'],
    ['vr', 'Today: you plan one yourself', 'An interactive industrial campus, live on your phones'],
  ];
  intro.forEach(([k, h, d], i) => {
    const y = 3.2 + i * 0.95;
    iconDot(s, ic[k], 0.6, y + 0.05, 0.55, ORANGE, h);
    s.addText([{ text: h, options: { bold: true, color: WHITE, fontSize: 16, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 1.35, y, w: 4.45, h: 0.8, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Intro ' + (i + 1) });
  });
  s.addText('Section 3 of 3  ·  Peter Adedayo Oketade', { x: 0.6, y: 6.55, w: 5, h: 0.35, fontFace: 'Calibri', fontSize: 14, color: MUTED, margin: 0, isTextBox: true, objectName: 'Presenter' });
  s.addNotes(`Thank you, Cristian and Nicolae. You've seen how a world is built and how big worlds are managed. I'll keep the theory short, because my part is mainly a live demo.

Here's the one idea that connects us. A factory site is a 3D world too. It has production halls, warehouses, roads, gates and hazard zones, all at real scale. That's exactly what Cristian described for world building.

A digital twin adds a purpose to that world. You don't just look at it; you use it to plan, test and make decisions before anything gets built. Epic presents Unreal Engine for exactly this kind of industrial use.

So instead of more slides about digital twins, you're going to plan an industrial campus yourselves. What you see on the right is a screenshot of my actual application running in a normal browser, not a stock picture. In a few minutes you'll have it on your phones.`);

  // ================= Slide 2 — Our Industrial Environment =================
  pres.addSection({ title: 'Environment' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Environment' });
  kicker(s, '3.1  ·  THE SITE');
  s.addText('Our industrial environment', { placeholder: 'title' });
  frame(s, '03-campus-full-site.png', 0.6, 1.5, 7.4, 4.16, 'Campus with all seven facilities placed');
  const why = [['Distance is cost', 'every metre of material handling adds time'], ['Trucks ≠ people', 'heavy traffic must not cross walkways'], ['Safety first', 'fire roads stay clear, hazards get buffers']];
  why.forEach(([h, t], i) => {
    const x = 0.6 + i * 2.52;
    card(s, x, 5.85, 2.36, 0.95, 'Why card ' + (i + 1));
    s.addText([{ text: h, options: { bold: true, color: ORANGE, breakLine: true } }, { text: t, options: { color: WHITE } }], { x: x + 0.15, y: 5.9, w: 2.1, h: 0.85, fontFace: 'Calibri', fontSize: 13, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Why text ' + (i + 1) });
  });
  s.addText('7 facilities to place', { x: 8.4, y: 1.45, w: 4.35, h: 0.4, fontFace: 'Arial', fontSize: 17, bold: true, color: WHITE, margin: 0, isTextBox: true, objectName: 'Facilities heading' });
  const fac = [['Production hall', '60 × 40 m', 'E8A23A'], ['Raw-material warehouse', '40 × 30 m', '4F8FD9'], ['Finished-goods warehouse', '40 × 30 m', '3FB27F'], ['Loading / unloading yard', '30 × 25 m', '9AA3AD'], ['Maintenance workshop', '25 × 20 m', 'D9603B'], ['Administration building', '25 × 15 m', '8F7AE0'], ['Staff & visitor parking', '35 × 25 m', '6B7480']];
  fac.forEach(([n, d, col], i) => {
    const y = 1.98 + i * 0.4;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.4, y: y + 0.07, w: 0.22, h: 0.22, rectRadius: 0.04, fill: { color: col }, line: { type: 'none' }, objectName: 'Swatch ' + n });
    s.addText(n, { x: 8.75, y, w: 2.85, h: 0.36, fontFace: 'Calibri', fontSize: 14, color: WHITE, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Facility ' + n });
    s.addText(d, { x: 11.55, y, w: 1.2, h: 0.36, fontFace: 'Calibri', fontSize: 14, color: MUTED, align: 'right', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Size ' + n });
  });
  s.addText('Fixed site rules', { x: 8.4, y: 4.9, w: 4.35, h: 0.4, fontFace: 'Arial', fontSize: 17, bold: true, color: WHITE, margin: 0, isTextBox: true, objectName: 'Rules heading' });
  s.addText([
    { text: '2 gates: main entrance and truck gate', options: { bullet: { indent: 16 }, breakLine: true } },
    { text: '2 internal roads that double as fire access', options: { bullet: { indent: 16 }, breakLine: true } },
    { text: '3 restricted zones: substation, wetland, gas pipeline', options: { bullet: { indent: 16 } } },
  ], { x: 8.4, y: 5.35, w: 4.35, h: 1.4, fontFace: 'Calibri', fontSize: 14, color: WHITE, paraSpaceAfter: 6, margin: 0, valign: 'top', isTextBox: true, objectName: 'Rules list' });
  s.addNotes(`This is the actual site from the application. It's a 240 by 160 metre plot, about 3.8 hectares, and every grid square is 5 metres.

There are seven facilities. The production hall is the heart of it. Raw materials come in from the raw-material warehouse, and finished products go out to the finished-goods warehouse. Trucks load and unload in the yard. Then there's a maintenance workshop, the administration building for offices and visitors, and staff and visitor parking.

Some things are fixed, as they would be on real land. There's a main entrance for people and a separate truck gate. The two internal roads are also the fire-access network, so nothing can be built on them. And there are three restricted zones: a high-voltage substation, a protected wetland, and an underground gas pipeline.

Why does the layout matter so much in a real plant? Distance is cost: every metre a forklift drives, every day, adds up. Trucks and pedestrians shouldn't cross, because that's where accidents happen. And fire access and hazard buffers aren't optional.

So the layout is the design problem, and that's what you'll solve.`);

  // ================= Slide 3 — How the Environment Is Built =================
  pres.addSection({ title: 'How it is built' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'How it is built' });
  kicker(s, '3.2  ·  HOW IT IS BUILT');
  s.addText('How the environment is built', { placeholder: 'title' });
  s.addImage({ path: path.join(ROOT, 'docs/presentation/architecture-diagram.png'), x: 0.6, y: 1.45, w: 8.55, h: 4.7, altText: 'Architecture diagram: modular kit, GLB export, Unreal scripts, Three.js browser app, Supabase and GitHub Pages, with the status of each part', objectName: 'Architecture diagram' });
  const built = [
    ['cubes', GREEN, 'Modular 3D assets', 'Seven buildings from one kit: walls, roller and dock doors, roofs'],
    ['map', GREEN, 'Spatial planning as data', '1 unit = 1 m, 5 m grid; site and buildings defined in data files'],
    ['clone', ORANGE, 'Unreal Engine workflow', '10 GLB files exported; Python import and render scripts written, not yet run'],
    ['vr', GREEN, 'Three.js in the browser', 'Renders the same kit live on any phone, with nothing to install'],
  ];
  built.forEach(([k, col, h, d], i) => {
    const y = 1.45 + i * 1.18;
    iconDot(s, ic[k], 9.45, y + 0.05, 0.5, col, h);
    s.addText([{ text: h, options: { bold: true, color: WHITE, fontSize: 15, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 10.1, y, w: 2.65, h: 1.08, fontFace: 'Calibri', valign: 'top', margin: 0, isTextBox: true, objectName: 'Built ' + (i + 1) });
  });
  s.addText('The browser runs Three.js, not Unreal. Unreal is the authoring and visualisation side; that step has not been run yet.', { x: 0.6, y: 6.25, w: 12.15, h: 0.35, fontFace: 'Calibri', fontSize: 14, bold: true, color: ORANGE, margin: 0, isTextBox: true, objectName: 'Honesty note' });
  cite(s, 'Sources: Khronos glTF [5]; three.js manual [4]; Importing glTF into Unreal [7]; Unreal Python scripting [8]', 6.66);
  s.addNotes(`Briefly, how it's built. The colours on the diagram tell you what's real: green is implemented and tested, amber is written but not yet run, grey is future.

First, modular assets. Every building is put together from one small kit of parts: wall panels, roller doors, dock doors and roofs. That's the modular-kit idea from Part 1. Seven buildings, one kit.

Second, spatial planning. Everything is at real scale, one unit is one metre, and it snaps to a 5-metre grid. The site and the buildings are defined as data, like Data Assets in Unreal, so the world and the rules read from the same tables.

Third, the Unreal workflow. I exported the kit as ten GLB files, which is the glTF standard often called the JPEG of 3D. I also wrote Python scripts that import them into Unreal, place them from the layout data and render images. To be clear: Unreal Engine isn't installed on my machine yet, so those scripts haven't been run. That's why they're amber, and why there are no Unreal screenshots today.

Fourth, what you'll actually use is a browser app built with Three.js. It renders the same kit live on any phone without installing anything. A full Unreal project wouldn't run on thirty phones in a browser.

The scores go to a Supabase database, and the site will be hosted on GitHub Pages.`);

  // ================= Slide 4 — Practical Demonstration =================
  pres.addSection({ title: 'Demo' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Demo' });
  kicker(s, '3.3  ·  LIVE DEMO');
  s.addText('Practical demonstration', { placeholder: 'title' });
  frame(s, '10-phone-join-screen-live.png', 0.6, 1.45, 2.43, 5.26, 'Phone join screen on the live site');
  frame(s, '06-stage2-design-rule-feedback.png', 3.3, 1.45, 6.35, 3.57, 'Design stage: maintenance workshop placed on the fire road shows a warning');
  card(s, 3.3, 5.22, 6.35, 1.49, 'Scenario card');
  s.addText('"Your company has acquired land to construct a new industrial campus. You are responsible for designing the layout. Your task is to position the facilities to achieve efficient production flow, logistics, safety and accessibility while making the best use of the available land."', { x: 3.5, y: 5.3, w: 5.95, h: 1.33, fontFace: 'Calibri', fontSize: 14, italic: true, color: WHITE, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Scenario quote' });
  const steps = [
    ['qr', 'Scan the QR code', 'Opens in the phone browser: nothing to install'],
    ['users', 'Solo or team', 'Nickname or team name; the presenter sets what is allowed'],
    ['compass', 'Explore the site', 'Guided tour of gates, roads and restricted zones'],
    ['move', 'Place and rotate', '7 buildings, 90° turns, 5 m grid; red means a rule is broken'],
    ['send', 'Submit the design', 'The layout and score go to the shared leaderboard'],
  ];
  steps.forEach(([k, h, d], i) => {
    const y = 1.45 + i * 1.07;
    iconDot(s, ic[k], 9.95, y + 0.05, 0.5, ORANGE, h);
    s.addText([{ text: `${i + 1}. ${h}`, options: { bold: true, color: WHITE, fontSize: 15, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 10.6, y, w: 2.15, h: 0.98, fontFace: 'Calibri', valign: 'top', margin: 0, isTextBox: true, objectName: 'Step ' + (i + 1) });
  });
  s.addNotes(`Now the main part: the demo. I'll switch to the presenter console and put the QR code on the projector.

Here's the scenario, as on the slide: your company has bought land for a new industrial campus, and you're responsible for the layout. Aim for good production flow, logistics, safety and accessibility, and use the land well.

Step one: scan the QR code. It opens in your phone browser, with nothing to install. The left screenshot is the real join screen from the live site.

Step two: enter a nickname, or a team name if this round allows teams. I choose that in the console.

Step three: a short site tour shows you the gates, the fire roads and the restricted zones.

Step four is the actual design. Drag the seven buildings onto the site, rotate them in 90-degree steps, and they snap to the 5-metre grid. The big screenshot shows what happens if you break a rule. I put the maintenance workshop on the spine road, it turns red, and the app tells you it's blocking the fire-access road. Rotation matters too, because doors turn with the building, which changes the material flow.

Step five: once all seven are placed, press Submit. Your layout and score go to the shared leaderboard.

We'll do a short practice round first, with the live score visible, so everyone learns the controls. Then the real challenge with a timer and the score hidden. Okay, scan now.`);

  // ================= Slide 5 — Scoring and Leaderboard =================
  pres.addSection({ title: 'Scoring' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Scoring' });
  kicker(s, '3.4  ·  AUTOMATIC EVALUATION');
  s.addText('Scoring and leaderboard', { placeholder: 'title' });
  const hdr = t => ({ text: t, options: { bold: true, color: ORANGE, fill: { color: SURF } } });
  const rows = [
    [hdr('Criterion'), hdr('Pts'), hdr('What earns the points')],
    ['Production flow', '25', 'Raw → production → finished door to door ≤ 40 m; no backtracking'],
    ['Logistics', '25', 'Yard close to both warehouse docks and the truck gate; trucks avoid people'],
    ['Safety', '20', 'Industry ≥ 25 m from offices/parking; 15 m zone buffer; 6 m fire access'],
    ['Space utilisation', '15', 'Compact layout (≥ 45 % of used land); free 40 × 30 m expansion plot'],
    ['Accessibility', '15', 'Admin and parking near the main gate; maintenance next to production'],
    [{ text: 'Penalties', options: { bold: true, color: 'F87171' } }, { text: '', options: {} }, { text: 'Restricted zone −10 · fire road blocked −15 · yard away from road −5 · overlap −10', options: { color: WHITE } }],
  ];
  s.addTable(rows, { x: 0.6, y: 1.45, w: 6.3, colW: [1.55, 0.5, 4.25], fontFace: 'Calibri', fontSize: 12, color: WHITE, fill: { color: BG }, border: { type: 'solid', pt: 0.75, color: HEX.line }, valign: 'middle', margin: [0.05, 0.08, 0.05, 0.08], rowH: [0.36, 0.56, 0.56, 0.56, 0.56, 0.56, 0.56], objectName: 'Scoring table' });
  card(s, 0.6, 5.5, 6.3, 1.15, 'Example card');
  s.addText([{ text: '88.4', options: { bold: true, color: GREEN, fontSize: 30 } }, { text: '  →  ', options: { color: MUTED, fontSize: 22 } }, { text: '67.1', options: { bold: true, color: 'F87171', fontSize: 30 } }], { x: 0.75, y: 5.58, w: 2.6, h: 1.0, fontFace: 'Arial', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Example stats' });
  s.addText('Moving only the maintenance workshop onto a fire road costs 21.3 points, computed by the real engine.', { x: 3.4, y: 5.58, w: 3.35, h: 1.0, fontFace: 'Calibri', fontSize: 13, color: WHITE, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Example text' });
  frame(s, '12b-presenter-console-cropped.png', 7.2, 1.45, 5.55, 3.53, 'Presenter console with session controls, QR code and leaderboard');
  const con = [['Practice or Challenge', 'live score vs hidden score'], ['Timer', 'opens and closes submissions'], ['Reveal', 'ranking and medal ceremony']];
  con.forEach(([h, d], i) => {
    const x = 7.2 + i * 1.9;
    card(s, x, 5.2, 1.75, 1.45, 'Console card ' + (i + 1));
    s.addText([{ text: h, options: { bold: true, color: ORANGE, fontSize: 14, breakLine: true } }, { text: d, options: { color: WHITE, fontSize: 12 } }], { x: x + 0.12, y: 5.28, w: 1.53, h: 1.3, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Console text ' + (i + 1) });
  });
  cite(s, 'Scoring rules from js/game/scoring.js (14 automated tests pass). Shared leaderboard: Supabase Postgres, Row Level Security and Realtime [6]. Console screenshot from offline demo mode with demo entries.', 6.72);
  s.addNotes(`How is a layout judged? Automatically, from the building positions. Nobody marks it by hand.

There are five criteria worth 100 points. Production flow, 25: material should travel a short, straight route from the raw-material warehouse through production to finished goods. Logistics, 25: the loading yard should be close to both warehouse docks and the truck gate, and the truck route shouldn't cross the people areas. Safety, 20: keep heavy industry at least 25 metres from offices and parking, keep away from the restricted zones, and leave fire-engine access around every building. Space, 15: a compact layout, plus a free plot next to production for future expansion. Accessibility, 15: offices and parking near the main gate, and maintenance next to production.

Then there are penalties: building in a restricted zone, blocking a fire road, a yard with no road access, or overlapping buildings.

Points scale with distance, so every metre counts. One example, calculated with the real engine: the reference layout scores 88.4. Move only the maintenance workshop onto the fire road and it drops to 67.1. That one mistake costs 21 points.

On the right is my presenter console. I create a practice session, where you see your score live, or a challenge session, where the score is hidden and you only get guidance. The timer opens submissions and closes them automatically at zero. Every result arrives on the leaderboard in real time through Supabase, and at the end we reveal the winners with a medal ceremony.`);

  // ================= Slide 6 — Industrial Applications and Conclusion =================
  pres.addSection({ title: 'Conclusion' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Conclusion' });
  kicker(s, '3.5  ·  RELEVANCE AND LIMITS');
  s.addText('Industrial applications and conclusion', { placeholder: 'title' });
  s.addText('Where this approach is useful', { x: 0.6, y: 1.45, w: 5.9, h: 0.38, fontFace: 'Arial', fontSize: 16, bold: true, color: WHITE, margin: 0, isTextBox: true, objectName: 'Apps heading' });
  const apps = [
    ['grid', 'Layout planning before construction', 'Compare options cheaply, before anything is built'],
    ['shield', 'Safety and logistics review', 'Spot truck–pedestrian conflicts and blocked fire access early'],
    ['users', 'Communicating with stakeholders', 'Everyone sees the same 3D site on any device'],
    ['diagram', 'Step towards a digital twin', 'Next: Unreal visuals, live sensor and production data'],
  ];
  apps.forEach(([k, h, d], i) => {
    const y = 1.95 + i * 0.82;
    iconDot(s, ic[k], 0.6, y + 0.05, 0.5, BLUE, h);
    s.addText([{ text: h, options: { bold: true, color: WHITE, fontSize: 15, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 1.25, y, w: 5.25, h: 0.72, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'App ' + (i + 1) });
  });
  s.addText('World building is the structured design of a space so that it works, whether it is a game level or a factory.', { x: 0.6, y: 5.35, w: 5.9, h: 0.8, fontFace: 'Calibri', fontSize: 15, italic: true, bold: true, color: ORANGE, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Key message' });
  const status = [
    [HEX.green, undefined, 'Working and tested', 'Browser campus, scoring engine, live leaderboard, presenter console'],
    [HEX.orange, 'dash', 'Written, not yet run', 'Unreal import and render scripts (Unreal not installed); GitHub Pages deploy'],
  ];
  let sy = 1.45;
  status.forEach(([col, dash, h, t]) => {
    card(s, 6.85, sy, 5.9, 0.9, 'Status ' + h, col, dash);
    s.addText([{ text: h, options: { bold: true, color: col, fontSize: 14, breakLine: true } }, { text: t, options: { color: WHITE, fontSize: 13 } }], { x: 7.05, y: sy + 0.06, w: 5.55, h: 0.78, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Status text ' + h });
    sy += 1.05;
  });
  card(s, 6.85, 3.6, 5.9, 2.1, 'Limitations card', HEX.grey, 'dash');
  s.addText([
    { text: 'Limitations of the prototype', options: { bold: true, color: WHITE, fontSize: 14, breakLine: true } },
    { text: 'Simplified teaching rules, not engineering standards', options: { bullet: { indent: 16 }, breakLine: true } },
    { text: '2D footprints only: no terrain, heights or building interiors', options: { bullet: { indent: 16 }, breakLine: true } },
    { text: 'No live plant data, so it is a planning model, not yet a true twin', options: { bullet: { indent: 16 }, breakLine: true } },
    { text: 'Unreal pipeline untested; World Partition, Data Layers and HLOD not used', options: { bullet: { indent: 16 } } },
  ], { x: 7.05, y: 3.7, w: 5.55, h: 1.9, fontFace: 'Calibri', fontSize: 13, color: MUTED, valign: 'top', paraSpaceAfter: 4, margin: 0, isTextBox: true, objectName: 'Limitations list' });
  s.addText('References: [1] Epic Games, World Building Guide · [2] Epic Games, Digital Twins · [3] Epic Games, World Partition · [4] three.js manual · [5] Khronos, glTF · [6] Supabase Docs · [7] Epic Games, Importing glTF · [8] Epic Games, Python scripting. Full URLs in the speaker notes.', { x: 0.6, y: 6.3, w: 12.15, h: 0.5, fontFace: 'Calibri', fontSize: 10, color: MUTED, margin: 0, isTextBox: true, objectName: 'References' });
  s.addNotes(`To finish: why does this matter beyond a classroom game?

The same approach is useful in real industrial planning. You can compare layout options cheaply before anything is built. You can spot problems like trucks crossing walkways or a blocked fire road early, on screen, instead of on site. Everyone involved sees the same 3D site on any device. And it's a step towards a real digital twin: the next steps would be high-quality Unreal visuals and connecting live sensor and production data.

I also want to be honest about what this is. The browser app, the scoring, the live leaderboard and the console all work and are tested. The Unreal import and render scripts are written but haven't been run, because Unreal Engine isn't installed yet. The GitHub Pages deployment is the last step.

And there are limits. The scoring rules are simplified teaching rules, not engineering standards. It only looks at 2D footprints, not terrain, heights or interiors. Without live data, it's a planning model rather than a true twin. And the large-world tools from Nicolae's part, World Partition, Data Layers and HLOD, aren't needed at this size, so they aren't used.

The one sentence to remember: world building is the structured design of a space so that it works, whether it's a game level or a factory.

Thank you. Now let's see the winners.

References:
[1] Epic Games, Unreal Engine World Building Guide: https://dev.epicgames.com/community/learning/knowledge-base/r6wl/unreal-engine-world-building-guide
[2] Epic Games, Digital Twins: https://www.unrealengine.com/digital-twins
[3] Epic Games, World Partition in Unreal Engine: https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine
[4] three.js manual: https://threejs.org/manual/
[5] Khronos Group, glTF: https://www.khronos.org/gltf/
[6] Supabase Docs: https://supabase.com/docs
[7] Epic Games, Importing glTF Files Into Unreal Engine: https://dev.epicgames.com/documentation/en-us/unreal-engine/importing-gltf-files-into-unreal-engine
[8] Epic Games, Scripting the Unreal Editor Using Python: https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python`);

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('written', OUT);
})().catch(e => { console.error(e); process.exit(1); });

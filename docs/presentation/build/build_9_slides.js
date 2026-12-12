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
const OUT = path.join(ROOT, 'docs/presentation/Peter_Industrial_Digital_Twins_Practical_Implementation_9_slides.pptx');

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
      { placeholder: { options: { name: 'title', type: 'title', x: 0.6, y: 2.05, w: 5.3, h: 2.25, fontFace: 'Arial', fontSize: 38, bold: true, color: WHITE, valign: 'top', align: 'left', margin: 0 }, text: '' } },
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

  // ================= Slide 1 — Title =================
  pres.addSection({ title: 'Introduction' });
  let s = pres.addSlide({ masterName: 'Title', sectionTitle: 'Introduction' });
  s.addImage({ path: SHOT('02-campus-overview-clean.png'), x: 5.9, y: 0, w: 7.433, h: 7.5, sizing: { type: 'cover', w: 7.433, h: 7.5 }, altText: 'The industrial campus rendered in the browser app', objectName: 'Hero campus' });
  s.addImage({ data: fade, x: 5.88, y: 0, w: 1.6, h: 7.5, objectName: 'Hero fade' });
  s.addText('WORLD BUILDING WITH UNREAL ENGINE  ·  PART 3', { x: 0.6, y: 1.45, w: 5.6, h: 0.35, fontFace: 'Calibri', fontSize: 13, bold: true, color: ORANGE, charSpacing: 1, margin: 0, isTextBox: true, objectName: 'Kicker' });
  s.addText('Industrial Digital Twins and Practical Implementation', { placeholder: 'title' });
  s.addText('From world-building concepts to a playable 3D industrial campus', { x: 0.6, y: 4.35, w: 5.0, h: 0.75, fontFace: 'Calibri', fontSize: 18, color: MUTED, margin: 0, isTextBox: true, objectName: 'Subtitle' });
  const chips = [['240 × 160 m site', 1.75], ['7 facilities', 1.25], ['100-point live scoring', 2.05]];
  let cx = 0.6;
  for (const [t, w] of chips) { s.addText(t, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.12, x: cx, y: 5.3, w, h: 0.42, fill: { color: SURF }, line: { color: HEX.line, width: 1 }, fontFace: 'Calibri', fontSize: 13, color: WHITE, align: 'center', valign: 'middle', margin: 0, objectName: 'Chip ' + t }); cx += w + 0.15; }
  s.addText('Section 3 of 3  ·  Peter Adedayo Oketade', { x: 0.6, y: 6.55, w: 5, h: 0.35, fontFace: 'Calibri', fontSize: 14, color: MUTED, margin: 0, isTextBox: true, objectName: 'Presenter' });
  s.addNotes(`Thank you, Cristian and Nicolae. You've now heard the fundamentals of world building and the advanced techniques for large worlds: World Partition, Level Instances, Data Layers, HLOD and performance.

My part is the practical side. What does all of that look like when the world isn't a game level but an industrial site?

An industrial campus is a 3D space like any other level. It has production halls, warehouses, a maintenance workshop, offices, roads, gates and restricted areas. When you build that space accurately and make it measurable, you're moving towards what industry calls a digital twin: a 3D model of a real place that you can use to plan and make decisions.

What you see on the right is not a stock picture. It's a screenshot of the application I built, running in a normal web browser. In a few minutes you'll all be using it on your phones.

Quick structure: first the environment, then how it connects to the concepts from Parts 1 and 2, then the technical pipeline, and then the challenge itself, with scoring, the leaderboard and what you should learn from it.`);

  // ================= Slide 2 — Designing the environment =================
  pres.addSection({ title: 'The environment' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'The environment' });
  kicker(s, '3.1  ·  THE INDUSTRIAL ENVIRONMENT');
  s.addText('Designing the industrial environment', { placeholder: 'title' });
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

Participants place seven facilities. The production hall is the heart of it. Raw materials come from the raw-material warehouse on one side, and finished goods go to the finished-goods warehouse on the other. Trucks use the loading and unloading yard. Then there's a maintenance workshop, an administration building for offices and visitors, and staff and visitor parking.

Some things are fixed, the way they would be on real land. There's a main entrance for people and a separate truck gate. The two internal roads also serve as the fire-access network, so you can't build on them. And there are three restricted zones: a high-voltage substation, a protected wetland that floods, and an underground gas pipeline.

Why does spatial organisation matter so much in industry? Three reasons, at the bottom of the slide. Distance is cost: every metre a forklift or truck travels, every day, adds up. Trucks and pedestrians should never cross, because that's how accidents happen. And safety rules like fire access and hazard buffers aren't optional.

So the layout is the design problem. That's exactly what world building is about: organising a space so it works.`);

  // ================= Slide 3 — Applying world-building concepts =================
  pres.addSection({ title: 'Concepts' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Concepts' });
  kicker(s, '3.2  ·  FROM PARTS 1 AND 2 TO PRACTICE');
  s.addText('Applying world-building concepts', { placeholder: 'title' });
  s.addShape(pres.shapes.OVAL, { x: 0.6, y: 1.55, w: 0.16, h: 0.16, fill: { color: GREEN }, line: { type: 'none' }, objectName: 'Demonstrated dot' });
  s.addText('Demonstrated in this project', { x: 0.85, y: 1.45, w: 6, h: 0.36, fontFace: 'Arial', fontSize: 16, bold: true, color: WHITE, margin: 0, isTextBox: true, objectName: 'Demonstrated heading' });
  const concepts = [
    ['cubes', 'Modular 3D building assets', 'Seven buildings from one kit: wall panels, roller and dock doors, canopies, roofs'],
    ['ruler', 'Real-world scale and geometry', '1 unit = 1 m · 240 × 160 m site · real footprints · 5 m snap grid'],
    ['map', 'Spatial planning and layout', 'Zones, roads, gates and restricted areas that the world itself enforces'],
    ['db', 'Environment organisation as data', 'site.js and buildings.js play the role of Unreal Data Assets and DataTables'],
    ['clone', 'Reusable components', 'Instanced trees, cars, fences and road markings · one shared material library'],
    ['perf', 'Performance considerations', 'Instancing, rendering only when something changes, phone budgets for resolution and shadows'],
  ];
  concepts.forEach(([k, h, d], i) => {
    const y = 1.98 + i * 0.75;
    iconDot(s, ic[k], 0.6, y + 0.04, 0.52, GREEN, h);
    s.addText([{ text: h, options: { bold: true, color: WHITE, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 1.3, y, w: 6.05, h: 0.68, fontFace: 'Calibri', fontSize: 15, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Concept ' + h });
  });
  frame(s, '04-campus-closeup-modular-kit.png', 7.75, 1.55, 5.0, 2.81, 'Close-up of the modular building kit');
  card(s, 7.75, 4.55, 5.0, 1.95, 'Future card', HEX.grey, 'dash');
  s.addText([
    { text: 'Future: a full Unreal digital twin (not built here)', options: { bold: true, color: WHITE, breakLine: true } },
    { text: 'World Partition: stream a whole industrial park', options: { bullet: { indent: 16 }, color: MUTED, breakLine: true } },
    { text: 'Data Layers: existing vs planned site phases', options: { bullet: { indent: 16 }, color: MUTED, breakLine: true } },
    { text: 'Level Instances: repeated production cells', options: { bullet: { indent: 16 }, color: MUTED, breakLine: true } },
    { text: 'HLOD: neighbouring sites as cheap distant proxies', options: { bullet: { indent: 16 }, color: MUTED } },
  ], { x: 7.95, y: 4.65, w: 4.65, h: 1.78, fontFace: 'Calibri', fontSize: 14, valign: 'top', paraSpaceAfter: 3, margin: 0, isTextBox: true, objectName: 'Future list' });
  cite(s, 'Sources: Epic Games World Building Guide [1]; World Partition [3]; Level Instancing [7]; Data Layers [8]; HLOD [9]');
  s.addNotes(`Here's how the project connects to what Cristian and Nicolae showed you.

On the left are the things the project actually demonstrates. First, modular assets: every building is assembled from the same small kit of pieces, so seven buildings come from one kit. That's how big Unreal worlds stay consistent. Second, real scale: one unit is one metre, and every footprint is a realistic size, which Cristian stressed in Part 1. Third, spatial planning: the roads, gates and restricted zones aren't decoration. The world checks them. Fourth, the environment is organised as data, so the site and the buildings are defined in tables, like Data Assets in Unreal. Fifth, reusable components: trees, cars and fences are instanced, so hundreds of copies cost very little. And sixth, performance: the scene only re-renders when something changes, and phones get a lower resolution and shadow budget.

On the right, I want to be honest about the limits. This campus is small enough to fit in one level, so I didn't need World Partition, Data Layers, Level Instances or HLOD, and they are not implemented here. But in a full digital twin of a whole industrial park, they'd be exactly the right tools. World Partition would stream the park. Data Layers could switch between the existing site and planned extensions. Level Instances would let you repeat production cells. And HLOD would show the neighbouring sites as cheap proxies.`);

  // ================= Slide 4 — Architecture =================
  pres.addSection({ title: 'Architecture' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Architecture' });
  kicker(s, '3.3  ·  HOW IT IS BUILT');
  s.addText('Technical architecture and 3D asset pipeline', { placeholder: 'title' });
  s.addImage({ path: path.join(ROOT, 'docs/presentation/architecture-diagram.png'), x: 0.6, y: 1.42, w: 9.75, h: 5.36, altText: 'Architecture diagram: modular kit, GLB export, Unreal scripts, Three.js browser app, Supabase and GitHub Pages, with the status of each part', objectName: 'Architecture diagram' });
  const why4 = [
    ['Why glTF / GLB?', 'Royalty-free Khronos standard for delivering 3D assets, "the JPEG of 3D" [5]'],
    ['Why not Unreal in the browser?', 'A packaged Unreal project is far too heavy for 30 phones. Three.js renders the same kit with WebGL [4]'],
    ['Units differ', 'glTF uses metres with Y up [12]; Unreal uses centimetres with Z up, so the import script measures the axes [10][11]'],
  ];
  why4.forEach(([h, t], i) => {
    const y = 1.45 + i * 1.75;
    card(s, 10.55, y, 2.2, 1.6, 'Why4 card ' + (i + 1));
    s.addText([{ text: h, options: { bold: true, color: ORANGE, fontSize: 14, breakLine: true } }, { text: t, options: { color: WHITE, fontSize: 12 } }], { x: 10.66, y: y + 0.08, w: 2.0, h: 1.45, fontFace: 'Calibri', valign: 'top', paraSpaceBefore: 2, margin: 0, isTextBox: true, objectName: 'Why4 text ' + (i + 1) });
  });
  cite(s, 'Sources: three.js manual [4]; Khronos glTF [5]; Supabase docs [6]; glTF import [10]; Unreal Python [11]; glTF 2.0 spec [12]; GitHub Pages [15]', 6.72);
  s.addNotes(`This is the real architecture, and the colours matter.

Green means implemented and tested. Amber means the code or files exist but haven't been run or verified yet. Grey means future work.

Start on the left. The buildings are a modular kit written in code. I built a small export tool that converts that kit into glTF binary files, GLB. There are ten of them in the project: seven buildings, the site environment and two calibration markers. glTF is the Khronos standard for delivering 3D assets, often called the JPEG of 3D.

The second column is the Unreal side. I wrote two Python scripts. One imports the GLBs, places them from the same layout data the web app uses, and adds sky, sun and fog. The other renders screenshots and can export glTF back to the web. But I'll be clear: Unreal Engine isn't installed on my machine yet, so these scripts haven't been run. That's why they're amber, and why there are no Unreal screenshots in this presentation.

The third column is what you'll actually use. It's a browser app built with Three.js that renders the same kit live. On top of that sit the placement logic, the scoring engine and a data layer.

On the right, Supabase is the shared database and leaderboard. It's configured and live. GitHub Pages will host the static files. The files are ready, and the deployment is the last step.

So the complete Unreal project does not run in the browser. Unreal is the authoring and visualisation side; the browser is the delivery side.`);

  // ================= Slide 5 — The challenge =================
  pres.addSection({ title: 'Challenge' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Challenge' });
  kicker(s, '3.4  ·  LIVE DEMO');
  s.addText('Interactive Industrial Facility Design Challenge', { placeholder: 'title' });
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
  s.addNotes(`Now the part you'll take part in.

The scenario is the one on the slide: your company has bought land for a new industrial campus, and you're responsible for the layout. You need good production flow, logistics, safety and accessibility, and you need to use the land well.

How it works: you scan the QR code, which opens the app in your phone browser, with nothing to install. You can play solo or as a team; I choose in the console which one is allowed for each round. The left screenshot is the real join screen from the live site.

Stage one is a short guided tour of the site: where the gates are, which roads are fire access, and where the restricted zones are.

Then you design. You drag the seven buildings onto the site, rotate them in 90-degree steps, and they snap to the 5-metre grid. The big screenshot shows what happens when you break a rule. Here I put the maintenance workshop on the spine road, so it turns red and says it's blocking the fire-access road. The world gives you feedback straight away, like a well-designed game level.

When all seven are placed, you submit. Your layout and score are saved to the shared leaderboard.

Rotation matters, by the way. The doors rotate with the building, so which way the production hall faces changes the material flow distance.`);

  // ================= Slide 6 — Scoring =================
  pres.addSection({ title: 'Scoring' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Scoring' });
  kicker(s, '3.5  ·  AUTOMATIC EVALUATION');
  s.addText('Automatic evaluation and scoring', { placeholder: 'title' });
  const hdr = t => ({ text: t, options: { bold: true, color: ORANGE, fill: { color: SURF } } });
  const rows = [
    [hdr('Criterion'), hdr('Pts'), hdr('How it is measured (from scoring.js)')],
    ['Production flow', '25', 'Door-to-door raw → production → finished ≤ 40 m (20) · straight-through, no backtracking (5)'],
    ['Logistics efficiency', '25', 'Yard ↔ each warehouse dock ≤ 20 m (8 + 8) · truck gate → yard ≤ 40 m (6) · truck route avoids people areas (3)'],
    ['Safety', '20', 'Industrial ↔ office/parking ≥ 25 m (8) · buffer to restricted zones ≥ 15 m (6) · 6 m fire-access strip (6)'],
    ['Space utilisation', '15', 'Footprint ÷ used land ≥ 45 % (10) · free 40 × 30 m expansion plot next to production (5)'],
    ['Accessibility', '15', 'Gate → admin ≤ 40 m (4) · gate → parking ≤ 40 m (2) · parking ↔ admin ≤ 10 m (5) · maintenance ↔ production ≤ 10 m (4)'],
    [{ text: 'Total', options: { bold: true, color: ORANGE } }, { text: '100', options: { bold: true, color: ORANGE } }, { text: 'Clamped to 0–100 after penalties', options: { color: MUTED } }],
    [{ text: 'Penalties', options: { bold: true, color: 'F87171' } }, { text: '', options: {} }, { text: 'Restricted zone −10 each · building on a fire road −15 · yard > 5 m from a road −5 · overlap −10 each', options: { color: WHITE } }],
  ];
  s.addTable(rows, { x: 0.6, y: 1.45, w: 7.7, colW: [1.75, 0.55, 5.4], fontFace: 'Calibri', fontSize: 12, color: WHITE, fill: { color: BG }, border: { type: 'solid', pt: 0.75, color: HEX.line }, valign: 'middle', margin: [0.05, 0.08, 0.05, 0.08], rowH: [0.38, 0.6, 0.6, 0.6, 0.6, 0.6, 0.4, 0.6], objectName: 'Scoring table' });
  s.addText('Between the "good" and "bad" thresholds, points scale linearly, so every metre counts.', { x: 0.6, y: 6.15, w: 7.7, h: 0.35, fontFace: 'Calibri', fontSize: 14, color: MUTED, margin: 0, isTextBox: true, objectName: 'Linear note' });
  card(s, 8.6, 1.45, 4.15, 5.05, 'Example card');
  s.addText('One building in the wrong place', { x: 8.8, y: 1.55, w: 3.8, h: 0.4, fontFace: 'Arial', fontSize: 15, bold: true, color: WHITE, margin: 0, isTextBox: true, objectName: 'Example heading' });
  s.addText([{ text: '88.4', options: { fontSize: 40, bold: true, color: GREEN, breakLine: true } }, { text: 'reference layout', options: { fontSize: 12, color: MUTED } }], { x: 8.8, y: 2.05, w: 1.75, h: 1.05, fontFace: 'Arial', align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Stat before' });
  s.addText('→', { x: 10.55, y: 2.15, w: 0.45, h: 0.6, fontFace: 'Arial', fontSize: 28, color: MUTED, align: 'center', margin: 0, isTextBox: true, objectName: 'Stat arrow' });
  s.addText([{ text: '67.1', options: { fontSize: 40, bold: true, color: 'F87171', breakLine: true } }, { text: 'on the fire road', options: { fontSize: 12, color: MUTED } }], { x: 10.95, y: 2.05, w: 1.7, h: 1.05, fontFace: 'Arial', align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Stat after' });
  const deltas = [['−15', 'Penalty: emergency access blocked'], ['−4.0', 'Safety: workshop only 15 m from admin (≥ 25 m)'], ['−2.0', 'Accessibility: workshop 44 m from production (≤ 10 m)'], ['−0.3', 'Space: compactness drops to 44 %']];
  deltas.forEach(([v, t], i) => {
    const y = 3.35 + i * 0.68;
    s.addText(v, { x: 8.8, y, w: 0.75, h: 0.55, fontFace: 'Arial', fontSize: 16, bold: true, color: 'F87171', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Delta value ' + (i + 1) });
    s.addText(t, { x: 9.6, y, w: 3.0, h: 0.55, fontFace: 'Calibri', fontSize: 13, color: WHITE, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Delta text ' + (i + 1) });
  });
  s.addText('Computed by the real engine: −21.3 points in total', { x: 8.8, y: 6.08, w: 3.8, h: 0.32, fontFace: 'Calibri', fontSize: 12, italic: true, color: MUTED, margin: 0, isTextBox: true, objectName: 'Example note' });
  s.addNotes(`How does the app judge a layout? Entirely automatically, from the building positions. No human marking.

There are five criteria, 100 points in total. Production flow, 25 points: the door-to-door distance from the raw-material warehouse into production and out to finished goods should be under 40 metres, and the material shouldn't double back. Logistics, 25: the loading yard should be close to both warehouse truck docks and to the truck gate, and the truck route shouldn't cross the parking, the offices or the footpath. Safety, 20: keep heavy industry at least 25 metres from people areas, keep a 15-metre buffer from the restricted zones, and give every roofed building a 6-metre clear strip for fire engines. Space utilisation, 15: a compact layout plus a free 40 by 30 metre plot next to production for future expansion. Accessibility, 15: offices and parking near the main gate, parking close to the offices, and maintenance close to production.

Then the penalties. Building in a restricted zone costs 10. Blocking a fire road costs 15. A loading yard that doesn't touch a road costs 5. Overlapping buildings cost 10 per pair.

Points scale linearly between a good and a bad threshold, so every metre counts.

The example on the right was calculated with the real scoring engine. The reference layout scores 88.4. If I move only the maintenance workshop onto the spine road, it drops to 67.1. That's 15 for blocking emergency access, 4 for safety because it's now too close to the offices, 2 for accessibility because it's far from production, and a little for compactness. One wrong building costs over 21 points.

The scoring is deterministic, and it has 14 automated tests that all pass.`);

  // ================= Slide 7 — Console =================
  pres.addSection({ title: 'Presenter console' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Presenter console' });
  kicker(s, '3.6  ·  RUNNING THE SESSION');
  s.addText('Live leaderboard and presenter console', { placeholder: 'title' });
  frame(s, '12b-presenter-console-cropped.png', 0.6, 1.45, 6.6, 4.2, 'Presenter console with session controls, QR code and leaderboard');
  const cons = [
    ['Create a session', 'Practice (live score) or Challenge (score hidden)'],
    ['Generate the QR code', 'Full-screen presenter view for the projector'],
    ['Open and close submissions', 'By hand, or with a countdown that closes itself'],
    ['View submitted layouts', 'Any entry opens in 3D with its routes'],
    ['Compare results', 'Five criteria side by side, penalties, ✓ re-check'],
    ['Display the winners', 'Medal ceremony on the projector, results on phones'],
  ];
  cons.forEach(([h, d], i) => {
    const y = 1.45 + i * 0.7;
    numDot(s, i + 1, 7.55, y + 0.08, 0.42, ORANGE, 'Console step ' + (i + 1));
    s.addText([{ text: h, options: { bold: true, color: WHITE, fontSize: 15, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 8.15, y, w: 4.6, h: 0.64, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Console text ' + (i + 1) });
  });
  card(s, 0.6, 5.85, 12.15, 0.8, 'Supabase card', HEX.green);
  iconDot(s, ic.db, 0.78, 5.99, 0.52, GREEN, 'Supabase');
  s.addText([
    { text: 'Supabase (configured and live): ', options: { bold: true, color: WHITE } },
    { text: 'Postgres tables for sessions and submissions · Row Level Security lets anyone add a result only while a session is open and the timer has not run out; only the signed-in presenter can change or delete · Realtime pushes new results to every leaderboard', options: { color: MUTED } },
  ], { x: 1.45, y: 5.9, w: 11.2, h: 0.7, fontFace: 'Calibri', fontSize: 13, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Supabase text' });
  cite(s, 'Sources: Supabase docs [6]; Row Level Security [13]; Realtime [14]. Screenshot taken in offline demo mode with demo entries, the same interface the live mode uses.', 6.72);
  s.addNotes(`This is my side of the activity: the presenter console.

First, I create a session. A practice session shows your score live while you design, so you can learn what earns points. A challenge session hides the score, so nobody can just copy the leader. You only get a guide with tips and warnings.

The console generates the QR code. The presenter screen puts it full-size on the projector, next to the leaderboard.

I can open and close submissions by hand, or start a countdown timer. When it hits zero, submissions close automatically, and the database itself refuses late entries.

Every submission can be opened in 3D with its routes drawn on the map, so we can look at why a layout scored well. The table compares all five criteria and the penalties. The tick means the console recalculated the score from the stored layout and it matches.

And at the end, the reveal: a medal ceremony on the projector, and every phone shows its own result.

The backend is Supabase. It's a Postgres database with Row Level Security policies, so anyone can add a result, but only while a session is open. Only I, signed in as presenter, can change or delete anything. Realtime pushes new results to every screen as soon as they're submitted.

One note on this screenshot: I took it in the app's offline demo mode with a few demo entries, so I wouldn't put test data into the live database. It's the same interface you'll see live.`);

  // ================= Slide 8 — Outcomes =================
  pres.addSection({ title: 'Outcomes' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Outcomes' });
  kicker(s, '3.7  ·  WHAT YOU TAKE AWAY');
  s.addText('Practical demonstration and learning outcomes', { placeholder: 'title' });
  frame(s, '14-layout-viewer-routes.png', 0.6, 1.45, 6.0, 3.375, 'Winning layout opened in the 3D viewer with routes');
  frame(s, '17-ceremony-gold.png', 0.6, 5.05, 2.9, 1.63, 'Medal ceremony: first place');
  frame(s, '18-ceremony-podium.png', 3.7, 5.05, 2.9, 1.63, 'Medal ceremony: podium');
  const outs = [
    ['grid', 'Spatial planning', 'Placing under real constraints and trade-offs'],
    ['industry', 'Facility organisation', 'What belongs together, and what must stay apart'],
    ['route', 'Production and logistics flow', 'Material, trucks and people seen as routes'],
    ['shield', 'Safety', 'Buffers, fire access and restricted zones'],
    ['vr', 'Interactive 3D environments', 'A world that reacts to every move'],
    ['diagram', 'World building for digital twins', 'A 3D space that measures itself and supports decisions'],
  ];
  outs.forEach(([k, h, d], i) => {
    const y = 1.42 + i * 0.63;
    iconDot(s, ic[k], 7.0, y + 0.06, 0.48, BLUE, h);
    s.addText([{ text: h, options: { bold: true, color: WHITE, fontSize: 15, breakLine: true } }, { text: d, options: { color: MUTED, fontSize: 13 } }], { x: 7.65, y, w: 5.1, h: 0.62, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Outcome ' + h });
  });
  const run = [['Practice', 'live score'], ['Challenge', 'timer, score hidden'], ['Reveal', 'medal ceremony'], ['Debrief', 'compare layouts']];
  run.forEach(([h, d], i) => {
    const x = 7.0 + i * 1.45;
    s.addText([{ text: h, options: { bold: true, color: BG, fontSize: 14, breakLine: true } }, { text: d, options: { color: BG, fontSize: 11 } }], { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.08, x, y: 5.75, w: 1.32, h: 0.85, fill: { color: i === 2 ? HEX.orange : HEX.muted }, line: { type: 'none' }, fontFace: 'Calibri', align: 'center', valign: 'middle', margin: 0.03, objectName: 'Run ' + h });
  });
  s.addText('Run of the activity', { x: 7.0, y: 5.38, w: 5.75, h: 0.3, fontFace: 'Calibri', fontSize: 12, bold: true, color: ORANGE, charSpacing: 1, margin: 0, isTextBox: true, objectName: 'Run label' });
  s.addNotes(`So what should you take away from this, besides a medal?

Spatial planning: you place things under real constraints, and you'll quickly find you can't maximise everything at once. A very compact campus fights against safety distances, for example.

Facility organisation: what belongs next to what. Maintenance next to production. Offices and parking near the gate. Heavy industry away from people.

Flow: you start to see the material route, the truck route and the walking route as lines on the map. Turn on Routes in the app and you'll see them exactly like in this screenshot.

Safety: buffers, fire access and restricted zones are part of the design, not an afterthought.

Interactive 3D: the world reacts to every move. That's the same idea as gameplay logic in an Unreal level.

And the big one: this is what world building means for digital twins. You're not just making a place look right. You're making a 3D space that measures itself and helps people decide.

Here's how we'll run it. A short practice round with the live score, so everyone learns the controls. Then the real challenge with a timer and the score hidden. Then the reveal with the medal ceremony. And finally a debrief, where we open the winning layout in 3D and talk about why it won.`);

  // ================= Slide 9 — Conclusion & references =================
  pres.addSection({ title: 'Conclusion' });
  s = pres.addSlide({ masterName: 'Content', sectionTitle: 'Conclusion' });
  kicker(s, '3.8  ·  SUMMARY');
  s.addText('Conclusion and references', { placeholder: 'title' });
  const status = [
    [HEX.green, undefined, 'Completed and tested', 'Browser campus in Three.js · rule-based scoring (14 tests) · Supabase sessions, timer and leaderboard · presenter console and ceremony · 10 GLB assets exported'],
    [HEX.orange, 'dash', 'Written, not yet run', 'Unreal build and render scripts (Unreal Engine not installed yet) · GitHub Pages deployment'],
    [HEX.grey, 'dash', 'Future work', 'A full Unreal digital twin with World Partition, Data Layers, Level Instances, HLOD and live plant data'],
  ];
  const sh = [1.55, 1.05, 1.05];
  let sy = 1.45;
  status.forEach(([col, dash, h, t], i) => {
    card(s, 0.6, sy, 5.2, sh[i], 'Status ' + h, col, dash);
    s.addText([{ text: h, options: { bold: true, color: col, fontSize: 15, breakLine: true } }, { text: t, options: { color: WHITE, fontSize: 13 } }], { x: 0.8, y: sy + 0.08, w: 4.85, h: sh[i] - 0.16, fontFace: 'Calibri', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Status text ' + h });
    sy += sh[i] + 0.2;
  });
  s.addText('World building is the structured design of a space so that it works, whether it is a game level or a factory.', { x: 0.6, y: 5.55, w: 5.2, h: 0.9, fontFace: 'Calibri', fontSize: 15, italic: true, bold: true, color: ORANGE, valign: 'middle', margin: 0, isTextBox: true, objectName: 'Key message' });
  const refs = [
    'Epic Games. Unreal Engine World Building Guide. dev.epicgames.com/community/learning/knowledge-base/r6wl/unreal-engine-world-building-guide',
    'Epic Games. Digital Twins. www.unrealengine.com/digital-twins',
    'Epic Games. World Partition in Unreal Engine. dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine',
    'three.js. three.js manual. threejs.org/manual/',
    'Khronos Group. glTF: Runtime 3D Asset Delivery. www.khronos.org/gltf/',
    'Supabase. Supabase Docs. supabase.com/docs',
    'Epic Games. Level Instancing in Unreal Engine. dev.epicgames.com/documentation/en-us/unreal-engine/level-instancing-in-unreal-engine',
    'Epic Games. World Partition: Data Layers. dev.epicgames.com/documentation/unreal-engine/world-partition-data-layers-in-unreal-engine',
    'Epic Games. Hierarchical Level of Detail. dev.epicgames.com/documentation/en-us/unreal-engine/hierarchical-level-of-detail-in-unreal-engine',
    'Epic Games. Importing glTF Files Into Unreal Engine. dev.epicgames.com/documentation/en-us/unreal-engine/importing-gltf-files-into-unreal-engine',
    'Epic Games. Scripting the Unreal Editor Using Python. dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python',
    'Khronos Group. glTF 2.0 Specification. registry.khronos.org/glTF/specs/2.0/glTF-2.0.html',
    'Supabase. Row Level Security. supabase.com/docs/guides/database/postgres/row-level-security',
    'Supabase. Realtime. supabase.com/docs/guides/realtime',
    'GitHub. GitHub Pages documentation. docs.github.com/en/pages',
  ];
  s.addText('References', { x: 6.15, y: 1.4, w: 6.6, h: 0.35, fontFace: 'Arial', fontSize: 15, bold: true, color: WHITE, margin: 0, isTextBox: true, objectName: 'References heading' });
  s.addText(refs.map((r, i) => {
    const [who, ...rest] = r.split('. ');
    const url = rest.pop(); const title = rest.join('. ');
    return { text: `[${i + 1}] ${who}. ${title}. https://${url}`, options: { breakLine: i < refs.length - 1, hyperlink: { url: 'https://' + url } } };
  }), { x: 6.15, y: 1.8, w: 6.6, h: 4.95, fontFace: 'Calibri', fontSize: 10, color: MUTED, valign: 'top', paraSpaceAfter: 3, margin: 0, isTextBox: true, objectName: 'References list' });
  s.addNotes(`To wrap up.

What's complete and tested: the 3D industrial campus in the browser, the scoring engine with its 14 automated tests, the Supabase backend with sessions, timer and live leaderboard, the presenter console with the ceremony, and the exported GLB assets.

What's written but not yet run: the Unreal Engine build and render scripts, because Unreal isn't installed on my machine yet, and the GitHub Pages deployment.

And the future: a full Unreal digital twin of an industrial park, using exactly the tools Nicolae presented, World Partition, Data Layers, Level Instances and HLOD, ideally connected to live plant data.

The message of our whole presentation, in one sentence: world building is the structured design of a space so that it works, whether that's a game level or a factory.

All the sources are listed on the right, mostly official documentation from Epic Games, Khronos, three.js, Supabase and GitHub.

Thank you. Now get your phones out and scan the QR code. Let's see who designs the best campus.`);

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('written', OUT);
})().catch(e => { console.error(e); process.exit(1); });

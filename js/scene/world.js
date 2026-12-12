// ---------------------------------------------------------------------------
// js/scene/world.js — renderer, camera, controls, lighting and render loop.
// Renders on demand (only when something changes) to save phone batteries.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SITE } from '../data/site.js';

export const toWorld = (x, y) => new THREE.Vector3(x - SITE.width / 2, 0, y - SITE.height / 2);
export const toSite = v => ({ x: v.x + SITE.width / 2, y: v.z + SITE.height / 2 });

export function detectQuality() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  const low = coarse || small || (navigator.hardwareConcurrency || 8) <= 4;
  return {
    low,
    pixelRatio: Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2),
    shadowSize: low ? 1024 : 2048,
    antialias: !low || (window.devicePixelRatio || 1) < 2,
    trees: low ? 0.55 : 1,
  };
}

export function createWorld(container, { panelOffset = true } = {}) {
  const quality = detectQuality();
  const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const skyTop = new THREE.Color('#7fa7cf'), horizon = new THREE.Color('#d9e3ea');
  scene.background = makeSkyTexture(skyTop, horizon);
  scene.fog = new THREE.Fog(horizon, 380, 900);

  const camera = new THREE.PerspectiveCamera(45, 1, 1, 2000);
  camera.position.set(-40, 190, 230);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.46;   // never go below the ground
  controls.minDistance = 30;
  controls.maxDistance = 520;
  controls.screenSpacePanning = false;       // pan along the ground
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  // Lighting: sky/ground fill + low sun for long, readable shadows.
  scene.add(new THREE.HemisphereLight('#dfefff', '#5b6b45', 1.1));
  const sun = new THREE.DirectionalLight('#fff3dd', 2.4);
  sun.position.set(-160, 220, 120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -170; sc.right = 170; sc.top = 130; sc.bottom = -130; sc.near = 50; sc.far = 600;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.4;
  scene.add(sun);

  // ---- render on demand ----
  let dirty = true, running = true;
  const anims = new Set();        // per-frame callbacks returning true while active
  const requestRender = () => { dirty = true; };
  controls.addEventListener('change', requestRender);

  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestRender();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  const clock = new THREE.Clock();
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    for (const a of anims) { if (!a(dt)) anims.delete(a); dirty = true; }
    if (controls.update()) dirty = true;
    if (dirty) { renderer.render(scene, camera); dirty = false; }
  }
  loop();

  /** Animate the camera to look at a site point from a given distance. */
  function flyTo(x, y, dist = 160, { polar = 0.9, azimuth = null, duration = 1.1 } = {}) {
    const target = toWorld(x, y);
    const fromPos = camera.position.clone(), fromTgt = controls.target.clone();
    const az = azimuth ?? Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    const toPos = new THREE.Vector3(
      target.x + dist * Math.sin(polar) * Math.sin(az),
      dist * Math.cos(polar),
      target.z + dist * Math.sin(polar) * Math.cos(az));
    let t = 0;
    anims.add(dt => {
      t = Math.min(1, t + dt / duration);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(fromPos, toPos, e);
      controls.target.lerpVectors(fromTgt, target, e);
      return t < 1;
    });
  }

  // On wide screens the side panel covers ~360 px on the left: aim a little west
  // so the site appears centred in the visible area. On phones the bottom sheet
  // covers the lower part: aim a little south.
  const offset = () => {
    if (!panelOffset) return { x: 0, y: 0 };
    const wide = container.clientWidth > 760;
    return wide ? { x: -30 * (1100 / Math.max(container.clientWidth, 900)), y: 0 } : { x: 0, y: 34 };
  };
  const views = {
    overview: () => { const o = offset(); flyTo(SITE.width / 2 + o.x, SITE.height / 2 + 10 + o.y, container.clientWidth > 760 ? 300 : 470, { polar: 0.85, azimuth: -0.18 }); },
    top: () => { const o = offset(); flyTo(SITE.width / 2 + o.x, SITE.height / 2 + o.y, container.clientWidth > 760 ? 270 : 520, { polar: 0.001, azimuth: 0 }); },
  };

  return {
    THREE, scene, camera, renderer, controls, sun, quality,
    requestRender, flyTo, views, anims,
    dispose() { running = false; ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}

function makeSkyTexture(top, horizon) {
  const c = document.createElement('canvas'); c.width = 2; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, `#${top.getHexString()}`); grd.addColorStop(0.75, `#${horizon.getHexString()}`); grd.addColorStop(1, `#${horizon.getHexString()}`);
  g.fillStyle = grd; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------------------
// js/scene/world.js — renderer, camera, controls, lighting and render loop.
// Lighting is image-based: a real photographed sky (CC0 HDRI, Poly Haven)
// lights and reflects in every material, plus a sun lined up with the sun in
// that photo. Laptops also get ambient occlusion (soft contact shadows).
// Renders on demand when nothing moves; while traffic/smoke animate it runs
// continuously (30 fps cap on phones to save battery).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { SITE } from '../data/site.js';
import { TEX_BASE, configurePhotos } from './textures.js';
import { life, tickLife } from './life.js';

export const toWorld = (x, y) => new THREE.Vector3(x - SITE.width / 2, 0, y - SITE.height / 2);
export const toSite = v => ({ x: v.x + SITE.width / 2, y: v.z + SITE.height / 2 });

export function detectQuality() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  // ?quality=low|high in the URL overrides the automatic choice (testing, slow laptops).
  const forced = new URLSearchParams(location.search).get('quality');
  const low = forced === 'low' || forced === 'high' ? forced === 'low' : coarse || small || (navigator.hardwareConcurrency || 8) <= 4;
  return {
    low,
    pixelRatio: Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2),
    shadowSize: low ? 1024 : 2048,
    antialias: !low || (window.devicePixelRatio || 1) < 2,
    trees: low ? 0.55 : 1,
    ao: !low,
    fpsCap: low ? 30 : 0,
  };
}

export function createWorld(container, { panelOffset = true } = {}) {
  const quality = detectQuality();
  const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  let dirty = true, running = true;
  const requestRender = () => { dirty = true; };
  configurePhotos({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), onLoad: requestRender });

  const scene = new THREE.Scene();
  const skyTop = new THREE.Color('#5d8fd0'), horizon = new THREE.Color('#c9d7e6');
  scene.background = makeSkyTexture(skyTop, horizon);        // until the photo sky arrives
  scene.fog = new THREE.Fog(horizon, 420, 1000);

  // Photographed sky: background (JPEG) + lighting/reflections (HDR → PMREM).
  new THREE.TextureLoader().load(`${TEX_BASE}sky.jpg`, t => {
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t; requestRender();
  });
  new RGBELoader().load(`${TEX_BASE}sky_1k.hdr`, hdr => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose(); pmrem.dispose();
    hemi.intensity = 0.35;                                     // the sky now does the fill light
    requestRender();
  }, undefined, err => console.warn('Sky HDR not loaded; using simple lighting', err));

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

  // Lighting: sky fill + a warm sun lined up with the sun in the sky photo.
  const hemi = new THREE.HemisphereLight('#dfefff', '#5b6b45', 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
  sun.position.set(167, 225, 106);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -180; sc.right = 180; sc.top = 150; sc.bottom = -150; sc.near = 50; sc.far = 700;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35;
  scene.add(sun);

  // ---- optional post-processing: ambient occlusion on capable devices ----
  let composer = null;
  if (quality.ao) setupAO().catch(err => console.warn('Ambient occlusion disabled', err));
  async function setupAO() {
    const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/GTAOPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
    const c = new EffectComposer(renderer);
    c.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, 2, 2);
    ao.updateGtaoMaterial({ radius: 6, distanceExponent: 1.6, thickness: 4, scale: 1.2, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    ao.blendIntensity = 0.85;
    // Smoke, labels and see-through overlays must not occlude: hide them while
    // the AO pass draws its depth/normal buffers (visibility is restored after).
    const baseOverride = ao.overrideVisibility.bind(ao);
    ao.overrideVisibility = () => {
      baseOverride();
      scene.traverse(o => { if (o.isSprite || (o.material && o.material.transparent && o.material.depthWrite === false)) o.visible = false; });
    };
    c.addPass(ao);
    c.addPass(new OutputPass());
    composer = c; resize();
  }

  // ---- render loop ----
  const anims = new Set();        // per-frame callbacks returning true while active
  controls.addEventListener('change', requestRender);

  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestRender();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  const clock = new THREE.Clock();
  let sinceFrame = 0;
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    sinceFrame += dt;
    if (quality.fpsCap && sinceFrame < 1 / quality.fpsCap - 0.002 && !dirty) return;
    const step = Math.min(sinceFrame, 0.05); sinceFrame = 0;
    for (const a of anims) { if (!a(step)) anims.delete(a); dirty = true; }
    if (tickLife(step)) dirty = true;
    if (controls.update()) dirty = true;
    if (dirty) { composer ? composer.render() : renderer.render(scene, camera); dirty = false; }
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

  // On wide screens the panels on both sides cover the same width, so the site
  // stays centred. On phones the bottom sheet covers the lower part: aim a
  // little south.
  const offset = () => {
    if (!panelOffset) return { x: 0, y: 0 };
    const wide = container.clientWidth > 760;
    return wide ? { x: 0, y: 0 } : { x: 0, y: 34 };
  };
  // Narrow 3D areas (between the two side panels on a small laptop) need the camera further back.
  const fit = base => {
    if (container.clientWidth <= 760 && innerWidth <= 760) return base.phone;
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    return base.wide * Math.min(1.5, Math.max(1, 1.45 / aspect));
  };
  const views = {
    overview: () => { const o = offset(); flyTo(SITE.width / 2 + o.x, SITE.height / 2 + 10 + o.y, fit({ wide: 300, phone: 470 }), { polar: 0.85, azimuth: -0.18 }); },
    top: () => { const o = offset(); flyTo(SITE.width / 2 + o.x, SITE.height / 2 + o.y, fit({ wide: 270, phone: 520 }), { polar: 0.001, azimuth: 0 }); },
  };

  return {
    THREE, scene, camera, renderer, controls, sun, quality,
    requestRender, flyTo, views, anims,
    setLife(v) { life.enabled = v; requestRender(); },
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

import { createWorld } from "https://mindblown.ai/lib/mbphysics-1/physics.mjs";
import { createCharacter, createFollowCamera } from "https://mindblown.ai/lib/mbcharacter-8/character.mjs";
import { createControls, cameraRelative } from "https://mindblown.ai/lib/mbcontrols-1/controls.mjs";
import { createAudio } from "https://mindblown.ai/lib/mbaudio-1/audio.mjs";

const THREE = window.THREE;
const mb = window.mindblown;
const TAU = Math.PI * 2;
const $ = (sel) => document.querySelector(sel);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

/* ------------------------------------------------------------------ */
/* seeded randomness                                                    */
/* ------------------------------------------------------------------ */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* small canvas textures                                                */
/* ------------------------------------------------------------------ */
function canvasTex(size, draw, { repeat = false } = {}) {
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const g = c.getContext("2d");
  draw(g, size);
  const t = new THREE.Texture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  return t;
}

function glowTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  return canvasTex(256, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.28, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

function mistTexture() {
  return canvasTex(128, (g, s) => {
    const r = s / 2;
    for (let i = 0; i < 7; i++) {
      const x = r + (Math.random() - 0.5) * s * 0.22;
      const y = r + (Math.random() - 0.5) * s * 0.2;
      const rr = s * (0.13 + Math.random() * 0.12);
      const grad = g.createRadialGradient(x, y, 0, x, y, rr);
      grad.addColorStop(0, "rgba(255,255,255,0.5)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    }
  });
}

function fallTexture() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "rgba(255,255,255,0.18)");
  grad.addColorStop(0.12, "rgba(255,255,255,0.8)");
  grad.addColorStop(0.75, "rgba(255,255,255,0.62)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 64;
    const w = 0.7 + Math.random() * 2.2;
    const y = Math.random() * 90;
    const h = 60 + Math.random() * 150;
    g.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.3})`;
    g.fillRect(x, y, w, h);
  }
  const t = new THREE.Texture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ */
/* tuned values                                                         */
/* ------------------------------------------------------------------ */
const DEFAULTS = {
  run_speed: 9.4, walk_speed: 5.8, jump: 10.6,
  camera_distance: 6.2, camera_lift: 2.0,
  sky_deepening: 1, storm_growth: 1, sound_level: 0.8,
};
let tune = { ...DEFAULTS };

async function loadTune() {
  try {
    if (mb?.tune) {
      const values = await mb.tune();
      return { ...DEFAULTS, ...values };
    }
    const r = await fetch("tune.json");
    const file = await r.json();
    const values = Object.fromEntries(Object.entries(file).map(([k, e]) => [k, e.value]));
    return { ...DEFAULTS, ...values };
  } catch { return { ...DEFAULTS }; }
}

/* ------------------------------------------------------------------ */
/* DOM                                                                  */
/* ------------------------------------------------------------------ */
const app = $("#app");
const loadingEl = $("#loading");
const loadMsg = $("#loadMsg");
const loadFill = $("#loadFill");
const titleEl = $("#titleScreen");
const beginBtn = $("#beginBtn");
const pauseEl = $("#pauseScreen");
const endEl = $("#endScreen");
const hudEl = $("#hud");
const pauseBtn = $("#pauseBtn");
const soundBtn = $("#soundBtn");
const tutorialCard = $("#tutorialCard");
const tutText = $("#tutText");
const tutIcon = $("#tutIcon");
const toastEl = $("#toast");
const isleHud = $("#isleHud");
const isleCount = $("#isleCount");
const isleFill = $("#isleFill");
const isTouch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;

function setLoad(p, msg) {
  loadFill.style.width = `${Math.round(p * 100)}%`;
  if (msg) loadMsg.textContent = msg;
}

/* flash for a fall */
const flash = document.createElement("div");
flash.style.cssText = "position:fixed;inset:0;background:#eaf8ff;opacity:0;pointer-events:none;z-index:60;transition:opacity .18s ease";
document.body.appendChild(flash);

/* ------------------------------------------------------------------ */
/* renderer, camera, scene                                              */
/* ------------------------------------------------------------------ */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1500);
camera.position.set(0.9, 2.75, -16.4);

const horizon = new THREE.Color(0xa9def6);
scene.fog = new THREE.FogExp2(horizon.clone(), 0.0024);
renderer.setClearColor(horizon, 1);

/* detect software rasterisers and ease off shadow size there */
let software = false;
try {
  const gl = renderer.getContext();
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "";
  software = /swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(String(name));
} catch { /* nothing */ }

/* environment for the character's materials */
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.05).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();
}

/* ------------------------------------------------------------------ */
/* lights                                                               */
/* ------------------------------------------------------------------ */
const hemi = new THREE.HemisphereLight(0xdff4ff, 0xbdd8e6, 0.72);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff0cb, 2.15);
sun.castShadow = true;
sun.shadow.mapSize.set(software ? 1024 : 2048, software ? 1024 : 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 130;
sun.shadow.camera.left = -24;
sun.shadow.camera.right = 24;
sun.shadow.camera.top = 24;
sun.shadow.camera.bottom = -24;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 2;
scene.add(sun);
scene.add(sun.target);

const fill = new THREE.DirectionalLight(0x9ec8ff, 0.34);
fill.position.set(30, 22, -26);
scene.add(fill);

const SUN_DIR = new THREE.Vector3(-0.62, 0.46, 0.64).normalize();

/* ------------------------------------------------------------------ */
/* sky and sun                                                          */
/* ------------------------------------------------------------------ */
const skyUniforms = {
  topColor: { value: new THREE.Color(0x2f8ad8) },
  horizonColor: { value: new THREE.Color(0xa9def6) },
  stormColor: { value: new THREE.Color(0x16324f) },
  sunDir: { value: SUN_DIR.clone() },
  sunColor: { value: new THREE.Color(0xfff2c9) },
  stormMix: { value: 0.0 },
  deepMix: { value: 0.0 },
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    uniform vec3 stormColor;
    uniform vec3 sunDir;
    uniform vec3 sunColor;
    uniform float stormMix;
    uniform float deepMix;
    varying vec3 vDir;
    void main() {
      vec3 dir = normalize(vDir);
      float h = clamp(dir.y, -0.12, 1.0);
      vec3 top = mix(topColor, vec3(0.18, 0.43, 0.82), deepMix);
      vec3 col = mix(horizonColor, top, smoothstep(-0.02, 0.38, h));
      col = mix(col, stormColor, smoothstep(0.24, 0.98, h) * stormMix);
      float d = max(dot(dir, normalize(sunDir)), 0.0);
      col += sunColor * (pow(d, 260.0) * 1.05 + pow(d, 18.0) * 0.09);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 20), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -10;
scene.add(sky);

const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture("rgba(255,244,208,0.95)", "rgba(255,232,170,0)"),
  color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
}));
sunHalo.scale.set(240, 240, 1);
sunHalo.renderOrder = -8;
scene.add(sunHalo);
const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture("rgba(255,255,246,1)", "rgba(255,245,205,0)"),
  color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
}));
sunCore.scale.set(76, 76, 1);
sunCore.renderOrder = -7;
scene.add(sunCore);

/* ------------------------------------------------------------------ */
/* geometry helpers                                                     */
/* ------------------------------------------------------------------ */
const geoData = { pos: [], col: [] };
const fallData = { pos: [], uv: [] };
const tmpColor = new THREE.Color();

function colorRGB(hex) { return new THREE.Color(hex); }
function pushTri(d, ax, ay, az, bx, by, bz, cx, cy, cz, color) {
  d.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  if (d.col) for (let i = 0; i < 3; i++) d.col.push(color.r, color.g, color.b);
}
function pushTriC(d, ax, ay, az, bx, by, bz, cx, cy, cz, ca, cb, cc) {
  d.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  if (d.col) d.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
}
function pushQuad(d, a, b, c, e, color) {
  pushTri(d, ...a, ...b, ...c, color);
  pushTri(d, ...a, ...c, ...e, color);
}
function finishGeometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(d.pos, 3));
  if (d.col && d.col.length) g.setAttribute("color", new THREE.Float32BufferAttribute(d.col, 3));
  if (d.uv && d.uv.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2));
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------------ */
/* the floating isles                                                   */
/* ------------------------------------------------------------------ */
/* course runs along +Z. tutorial isle first, then seven run isles. */
const ISLES = [
  { x: 0, z: 0, r: 17, y: 0, seed: 11, tutorial: true },
  { x: 0, z: 35, r: 14.2, y: -0.35, seed: 21 },
  { x: 1.4, z: 67, r: 15.0, y: 0.25, seed: 32 },
  { x: -1.0, z: 100, r: 13.6, y: -0.15, seed: 43 },
  { x: 1.8, z: 134, r: 16.0, y: 0.65, seed: 54 },
  { x: -1.4, z: 169, r: 14.2, y: 0.35, seed: 65 },
  { x: 1.0, z: 205, r: 16.2, y: 1.0, seed: 76 },
  { x: 0, z: 243, r: 18.0, y: 1.35, seed: 87, final: true },
];

const treeSpots = [];   // for colliders
const rockSpots = [];
const mistSpawns = [];
const canopyInst = [];
const trunkInst = [];
const rockInst = [];
const tuftInst = [];
const flowerInst = [];
const pebbleInst = [];
const fallAngles = [];

function edgeRadius(isle, a) {
  return isle.r * (1 + 0.045 * Math.sin(3 * a + isle.seed) + 0.022 * Math.sin(7 * a + isle.seed * 1.7));
}
/* every gap between two isles is the same short jump: GAP metres from rim to rim along the route */
const GAP = 2.2;
for (let i = 1; i < ISLES.length; i++) {
  const a = ISLES[i - 1], b = ISLES[i];
  b.z = a.z + edgeRadius(a, Math.PI / 2) + GAP + edgeRadius(b, -Math.PI / 2);
}

for (const isle of ISLES) {
  const rand = rng(isle.seed * 7919);
  const seg = 56;
  const topY = isle.y;
  const rim = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU;
    const rr = edgeRadius(isle, a);
    rim.push([isle.x + Math.cos(a) * rr, topY, isle.z + Math.sin(a) * rr]);
  }
  isle.rim = rim;

  /* top */
  const grass = colorRGB(0x4a9f55);
  const grassRim = colorRGB(0x2f7a4f);
  for (let i = 0; i < seg; i++) {
    const a = rim[i], b = rim[(i + 1) % seg];
    pushTriC(geoData, isle.x, topY, isle.z, a[0], a[1], a[2], b[0], b[1], b[2], grass, grassRim, grassRim);
  }

  /* rounded grassy rim, then rock shoulder */
  const lipGrass = colorRGB(0x4aa85c);
  const lipRock = colorRGB(0x6f472c);
  for (let i = 0; i < seg; i++) {
    const a = rim[i], b = rim[(i + 1) % seg];
    const a2 = [isle.x + (a[0] - isle.x) * 0.998, topY - 0.55, isle.z + (a[2] - isle.z) * 0.998];
    const b2 = [isle.x + (b[0] - isle.x) * 0.998, topY - 0.55, isle.z + (b[2] - isle.z) * 0.998];
    pushQuad(geoData, a, b, b2, a2, lipGrass);
    const a3 = [isle.x + (a[0] - isle.x) * 0.955, topY - 1.55, isle.z + (a[2] - isle.z) * 0.955];
    const b3 = [isle.x + (b[0] - isle.x) * 0.955, topY - 1.55, isle.z + (b[2] - isle.z) * 0.955];
    pushQuad(geoData, a2, b2, b3, a3, lipRock);
  }

  /* rock underside */
  const layers = [
    { d: 1.55, f: 0.95 }, { d: 3.2, f: 0.86 }, { d: 6.4, f: 0.65 },
    { d: 10.5, f: 0.42 }, { d: 15.5, f: 0.22 }, { d: 21.0, f: 0.07 },
  ];
  const rockCols = [0x7a4a2f, 0x714229, 0x673b25, 0x5d3522, 0x53301f, 0x492a1b].map(colorRGB);
  let prevRing = rim.map((p) => [isle.x + (p[0] - isle.x) * 0.955, topY - 1.55, isle.z + (p[2] - isle.z) * 0.955]);
  layers.forEach((layer, li) => {
    const ring = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      const wob = 1 + 0.09 * Math.sin(i * 2.7 + isle.seed + li * 1.9);
      const rr = edgeRadius(isle, a) * layer.f * wob;
      ring.push([isle.x + Math.cos(a) * rr, topY - layer.d, isle.z + Math.sin(a) * rr]);
    }
    for (let i = 0; i < seg; i++) {
      const a = prevRing[i], b = prevRing[(i + 1) % seg];
      const c = ring[(i + 1) % seg], d = ring[i];
      const col = rockCols[li].clone().offsetHSL(0, 0, (i % 2 ? 0.015 : -0.012));
      pushQuad(geoData, a, b, c, d, col);
    }
    prevRing = ring;
  });
  const tip = [isle.x + 1.2, topY - 27, isle.z - 1.5];
  const tipCol = colorRGB(0x4e3022);
  for (let i = 0; i < seg; i++) {
    const a = prevRing[i], b = prevRing[(i + 1) % seg];
    pushTri(geoData, a[0], a[1], a[2], b[0], b[1], b[2], tip[0], tip[1], tip[2], tipCol);
  }

  /* grass tufts, flowers, pebbles */
  for (let i = 0; i < 26; i++) {
    const a = rand() * TAU, rr = isle.r * Math.sqrt(rand()) * 0.9;
    const x = isle.x + Math.cos(a) * rr, z = isle.z + Math.sin(a) * rr;
    if (Math.abs(x - isle.x) < 2.6) continue;
    tuftInst.push({ pos: [x, topY, z], s: 0.55 + rand() * 0.8, rot: rand() * TAU });
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * TAU, rr = isle.r * Math.sqrt(rand()) * 0.85;
    const x = isle.x + Math.cos(a) * rr, z = isle.z + Math.sin(a) * rr;
    if (Math.abs(x - isle.x) < 2.7) continue;
    flowerInst.push({ pos: [x, topY + 0.18, z], s: 0.13 + rand() * 0.08, rot: rand() * TAU, warm: rand() < 0.55 });
  }
  for (let i = 0; i < 7; i++) {
    const a = rand() * TAU, rr = isle.r * (0.55 + rand() * 0.35);
    const x = isle.x + Math.cos(a) * rr, z = isle.z + Math.sin(a) * rr;
    if (Math.abs(x - isle.x) < 3.2) continue;
    const sc = 0.18 + rand() * 0.35;
    pebbleInst.push({ pos: [x, topY + sc * 0.3, z], scale: [sc, sc * 0.7, sc * 0.9], rot: rand() * TAU });
  }

  /* dirt path along the route */
  const pathCol = colorRGB(0xb8905b);
  const pathColDark = colorRGB(0xb8905b);
  const half = isle.tutorial ? 1.95 : 1.7;
  const startZ = isle.z - isle.r * 0.86, endZ = isle.z + isle.r * 0.86;
  const steps = 22;
  for (let i = 0; i < steps; i++) {
    const z0 = lerp(startZ, endZ, i / steps), z1 = lerp(startZ, endZ, (i + 1) / steps);
    const wob0 = Math.sin(z0 * 0.31 + isle.seed) * 0.38;
    const wob1 = Math.sin(z1 * 0.31 + isle.seed) * 0.38;
    pushQuad(geoData,
      [isle.x + wob0 - half, topY + 0.025, z0], [isle.x + wob0 + half, topY + 0.024, z0],
      [isle.x + wob1 + half, topY + 0.024, z1], [isle.x + wob1 - half, topY + 0.025, z1],
      i % 2 ? pathCol : pathColDark);
  }

  /* trees and bushes on the sides, away from the run line */
  const treeCount = isle.tutorial ? 7 : 6 + Math.floor(rand() * 3);
  const spots = [];
  /* two framing trees either side of the route, then random ones */
  spots.push([isle.x - (12.4 + rand() * 2.0), isle.z + isle.r * (0.25 + rand() * 0.22)]);
  spots.push([isle.x + (12.6 + rand() * 2.0), isle.z + isle.r * (0.3 + rand() * 0.22)]);
  if (isle.tutorial) {
    spots.push([isle.x - (8.2 + rand() * 1.4), isle.z - isle.r * 0.3]);
    spots.push([isle.x + (8.4 + rand() * 1.4), isle.z - isle.r * 0.26]);
  }
  for (let t = 0; t < treeCount; t++) {
    let x, z;
    if (t < spots.length) { x = spots[t][0]; z = spots[t][1]; }
    else {
      let tries = 0;
      do {
        const side = rand() < 0.5 ? 1 : -1;
        const a = side > 0 ? 0.55 + rand() * 2.0 : 3.73 + rand() * 2.0;
        const rr = isle.r * (0.4 + rand() * 0.36);
        x = isle.x + Math.cos(a) * rr; z = isle.z + Math.sin(a) * rr;
      } while (Math.abs(x - isle.x) < 6.3 && ++tries < 12);
      if (Math.abs(x - isle.x) < 6.3) continue;
    }
    const trunkH = 3.2 + rand() * 1.4;
    const trunkR = 0.28 + rand() * 0.14;
    const crownR = 2.2 + rand() * 1.1;
    const shade = 0.72 + rand() * 0.28;
    const col = new THREE.Color(0x3f9a52).lerp(new THREE.Color(0x6cc96a), shade);
    const deep = new THREE.Color(0x2f7a4f).lerp(new THREE.Color(0x4fae5c), 0.45 + rand() * 0.3);
    trunkInst.push({ pos: [x, topY + trunkH / 2, z], scale: [trunkR, trunkH, trunkR], rot: rand() * TAU });
    canopyInst.push({ pos: [x, topY + trunkH + crownR * 0.28, z], scale: [crownR * 1.2, crownR * 0.6, crownR * 1.05], rot: rand() * TAU, col });
    for (let k = 0; k < 6; k++) {
      const ang = rand() * TAU, off = crownR * (0.6 + rand() * 0.25);
      canopyInst.push({
        pos: [x + Math.cos(ang) * off, topY + trunkH + crownR * (0.12 + rand() * 0.2), z + Math.sin(ang) * off],
        scale: [crownR * (0.55 + rand() * 0.3), crownR * (0.42 + rand() * 0.22), crownR * (0.55 + rand() * 0.3)],
        rot: rand() * TAU, col: (k % 2 ? deep : col).clone().offsetHSL(0, 0, (rand() - 0.5) * 0.06),
      });
    }
    treeSpots.push({ x, z, y: topY, r: trunkR * 1.15, h: trunkH + crownR });
    /* small bushes near the rim */
    if (rand() < 0.7) {
      const ba = rand() * TAU, br = isle.r * (0.7 + rand() * 0.2);
      const bx = isle.x + Math.cos(ba) * br, bz = isle.z + Math.sin(ba) * br;
      if (Math.abs(bx - isle.x) > 5) {
        canopyInst.push({ pos: [bx, topY + 0.7, bz], scale: [1.6 + rand(), 1.1 + rand() * 0.6, 1.5 + rand()], rot: rand() * TAU, col: deep.clone().offsetHSL(0, 0, 0.02) });
      }
    }
  }

  /* boulders */
  const rockCount = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < rockCount; i++) {
    const side = rand() < 0.5 ? 1 : -1;
    const a = side > 0 ? 0.15 + rand() * 2.9 : 3.3 + rand() * 2.9;
    const rr = isle.r * (0.55 + rand() * 0.28);
    const x = isle.x + Math.cos(a) * rr, z = isle.z + Math.sin(a) * rr;
    if (Math.abs(x - isle.x) < 9) continue;
    const s = 0.65 + rand() * 1.0;
    rockInst.push({ pos: [x, topY + s * 0.42, z], scale: [s, s * 0.8, s * 0.9], rot: rand() * TAU });
    rockSpots.push({ x, z, y: topY, r: s * 0.95, h: s });
  }

  /* waterfalls, one or two, off the sides */
  const fallCount = isle.tutorial ? 1 : (rand() < 0.55 ? 1 : 2);
  for (let i = 0; i < fallCount; i++) {
    const a = (i === 0 ? 1.15 + rand() * 1.2 : 3.95 + rand() * 1.2);
    const rr = edgeRadius(isle, a);
    const w = 3.2 + rand() * 2.8;
    const h = 13 + rand() * 12;
    const dir = [Math.cos(a), 0, Math.sin(a)];
    const tan = [-Math.sin(a), 0, Math.cos(a)];
    const top = [isle.x + dir[0] * (rr + 0.15), topY - 0.15, isle.z + dir[2] * (rr + 0.15)];
    const drift = [dir[0] * 2.4, -h, dir[2] * 2.4];
    const p0 = [top[0] + tan[0] * w / 2, top[1], top[2] + tan[2] * w / 2];
    const p1 = [top[0] - tan[0] * w / 2, top[1], top[2] - tan[2] * w / 2];
    const p2 = [top[0] + drift[0] - tan[0] * w * 0.66, top[1] + drift[1], top[2] + drift[2] - tan[2] * w * 0.66];
    const p3 = [top[0] + drift[0] + tan[0] * w * 0.66, top[1] + drift[1], top[2] + drift[2] + tan[2] * w * 0.66];
    const v = h / 3.2;
    fallData.pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    fallData.uv.push(0, 0, 1, 0, 1, v, 0, 0, 1, v, 0, v);
    mistSpawns.push([top[0] + drift[0], top[1] + drift[1] - 1.5, top[2] + drift[2]]);
    fallAngles.push({ a, isle });
  }
}

const worldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
const grassMesh = new THREE.Mesh(finishGeometry(geoData), worldMat);
grassMesh.receiveShadow = true;
grassMesh.castShadow = false;
scene.add(grassMesh);

const fallTex = fallTexture();
const fallDataGeo = finishGeometry(fallData);
const fallMat = new THREE.MeshBasicMaterial({
  map: fallTex, color: 0xffffff, transparent: true, opacity: 0.9,
  side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
});
const fallsMesh = new THREE.Mesh(fallDataGeo, fallMat);
fallsMesh.renderOrder = 2;
scene.add(fallsMesh);

/* instanced trees, boulders */
const canopyGeo = new THREE.IcosahedronGeometry(1, 2);
const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
const canopy = new THREE.InstancedMesh(canopyGeo, canopyMat, canopyInst.length);
canopy.castShadow = true;
canopy.receiveShadow = false;
canopy.instanceMatrix.setUsage(THREE.StaticDrawUsage);
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  canopyInst.forEach((it, i) => {
    p.set(...it.pos); s.set(...it.scale); q.setFromAxisAngle(up, it.rot || 0);
    m.compose(p, q, s); canopy.setMatrixAt(i, m);
    canopy.setColorAt(i, it.col || new THREE.Color(0x4fa85c));
  });
  canopy.instanceMatrix.needsUpdate = true;
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
}
scene.add(canopy);

const trunkGeo = new THREE.CylinderGeometry(0.72, 1, 1, 8, 1, false);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5539, roughness: 1, metalness: 0 });
const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkInst.length);
trunks.castShadow = true;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  trunkInst.forEach((it, i) => {
    p.set(...it.pos); s.set(...it.scale); q.setFromAxisAngle(up, it.rot || 0);
    m.compose(p, q, s); trunks.setMatrixAt(i, m);
  });
  trunks.instanceMatrix.needsUpdate = true;
}
scene.add(trunks);

const boulderGeo = new THREE.IcosahedronGeometry(1, 1);
const boulderMat = new THREE.MeshStandardMaterial({ color: 0x9a8a78, roughness: 1, metalness: 0, flatShading: true });
const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, Math.max(1, rockInst.length));
boulders.castShadow = true;
boulders.receiveShadow = true;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  rockInst.forEach((it, i) => {
    p.set(...it.pos); s.set(...it.scale); q.setFromAxisAngle(up, it.rot || 0);
    m.compose(p, q, s); boulders.setMatrixAt(i, m);
  });
  boulders.count = rockInst.length;
  boulders.instanceMatrix.needsUpdate = true;
}
scene.add(boulders);

const tuftGeo = new THREE.SphereGeometry(0.5, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const tuftMat = new THREE.MeshStandardMaterial({ color: 0x3f9450, roughness: 1, metalness: 0 });
const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, Math.max(1, tuftInst.length));
tufts.castShadow = false;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  tuftInst.forEach((it, i) => {
    p.set(it.pos[0], it.pos[1] - 0.02, it.pos[2]); sc.set(it.s * 1.3, it.s * 0.55, it.s * 1.1);
    q.setFromAxisAngle(up, it.rot); m.compose(p, q, sc); tufts.setMatrixAt(i, m);
  });
  tufts.count = tuftInst.length;
  tufts.instanceMatrix.needsUpdate = true;
}
scene.add(tufts);

const flowerGeo = new THREE.IcosahedronGeometry(1, 0);
const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, emissive: 0xfff4d0, emissiveIntensity: 0.35 });
const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.max(1, flowerInst.length));
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  flowerInst.forEach((it, i) => {
    p.set(...it.pos); sc.setScalar(it.s); q.setFromAxisAngle(up, it.rot);
    m.compose(p, q, sc); flowers.setMatrixAt(i, m);
    flowers.setColorAt(i, it.warm ? new THREE.Color(0xffe28a) : new THREE.Color(0xffffff));
  });
  flowers.count = flowerInst.length;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
}
scene.add(flowers);

const pebbleGeo = new THREE.IcosahedronGeometry(1, 0);
const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x9a8f80, roughness: 1, metalness: 0, flatShading: true });
const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, Math.max(1, pebbleInst.length));
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  pebbleInst.forEach((it, i) => {
    p.set(...it.pos); sc.set(...it.scale); q.setFromAxisAngle(up, it.rot);
    m.compose(p, q, sc); pebbles.setMatrixAt(i, m);
  });
  pebbles.count = pebbleInst.length;
  pebbles.instanceMatrix.needsUpdate = true;
}
scene.add(pebbles);

/* mist at the foot of the falls */
const mistTex = mistTexture();
const mistPositions = [];
for (const m of mistSpawns) {
  for (let i = 0; i < 7; i++) {
    mistPositions.push(m[0] + (Math.random() - 0.5) * 8, m[1] + Math.random() * 5, m[2] + (Math.random() - 0.5) * 8);
  }
}
const mistBase = new Float32Array(mistPositions);
const mistPhase = [];
for (let i = 0; i < mistPositions.length / 3; i++) mistPhase.push(Math.random() * TAU);
const mistGeo = new THREE.BufferGeometry();
mistGeo.setAttribute("position", new THREE.Float32BufferAttribute(mistPositions, 3));
const mistMat = new THREE.PointsMaterial({
  map: mistTex, color: 0xffffff, size: 9, sizeAttenuation: true,
  transparent: true, opacity: 0.55, depthWrite: false, fog: true, toneMapped: false,
});
const mist = new THREE.Points(mistGeo, mistMat);
scene.add(mist);

/* ------------------------------------------------------------------ */
/* clouds                                                               */
/* ------------------------------------------------------------------ */
const cloudInst = [];
function cloudCluster(cx, cy, cz, size, count, palette, spread = 1.6) {
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * TAU, phi = Math.acos(2 * Math.random() - 1);
    const rr = Math.cbrt(Math.random());
    const ox = Math.sin(phi) * Math.cos(theta) * size * spread * rr;
    const oy = Math.cos(phi) * size * 0.55 * rr;
    const oz = Math.sin(phi) * Math.sin(theta) * size * spread * rr;
    const s = size * (0.45 + Math.random() * 0.55);
    cloudInst.push({
      pos: [cx + ox, cy + oy, cz + oz],
      scale: [s * 1.15, s * 0.85, s * 1.15],
      col: palette[Math.floor(Math.random() * palette.length)].clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.025),
      speed: 0, base: [cx + ox, cy + oy, cz + oz],
    });
  }
}
const whitePalette = [new THREE.Color(0xffffff), new THREE.Color(0xf2fbff), new THREE.Color(0xe6f6ff), new THREE.Color(0xfdfdff)];

/* cloud sea below the isles */
for (let i = 0; i < 26; i++) {
  const a = Math.random() * TAU, d = 20 + Math.random() * 300;
  cloudCluster(Math.cos(a) * d, -26 - Math.random() * 26, 40 + Math.sin(a) * d, 12 + Math.random() * 16, 5, whitePalette, 1.8);
}
/* cumulus towers around and ahead */
for (let i = 0; i < 12; i++) {
  const a = Math.random() * TAU, d = 220 + Math.random() * 270;
  const h = 0 + Math.random() * 150;
  cloudCluster(Math.cos(a) * d, h, 70 + Math.sin(a) * d, 8 + Math.random() * 11, 6, whitePalette, 1.55);
}
/* a few near wisps */
for (let i = 0; i < 8; i++) {
  const a = Math.random() * TAU, d = 45 + Math.random() * 90;
  cloudCluster(Math.cos(a) * d, -12 + Math.random() * 22, 40 + Math.sin(a) * d, 5 + Math.random() * 7, 3, whitePalette, 1.4);
}

const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.16 });
const cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudInst.length);
cloudMesh.frustumCulled = false;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  cloudInst.forEach((it, i) => {
    p.set(...it.pos); s.set(...it.scale); q.identity();
    m.compose(p, q, s); cloudMesh.setMatrixAt(i, m);
    cloudMesh.setColorAt(i, it.col);
  });
  cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cloudMesh.instanceMatrix.needsUpdate = true;
  if (cloudMesh.instanceColor) cloudMesh.instanceColor.needsUpdate = true;
}
scene.add(cloudMesh);
const cloudDummy = new THREE.Object3D();

/* ------------------------------------------------------------------ */
/* the storm                                                            */
/* ------------------------------------------------------------------ */
const storm = new THREE.Group();
storm.visible = true;
scene.add(storm);

const stormPuffs = [];
const stormPalette = [new THREE.Color(0x16324f), new THREE.Color(0x1b3d5c), new THREE.Color(0x122b44), new THREE.Color(0x22486a)];
{
  const rand = rng(9911);
  for (let i = 0; i < 30; i++) {
    const a = rand() * TAU;
    const ring = 0.45 + rand() * 0.55;
    const x = Math.cos(a) * 34 * ring;
    const y = 8 + Math.sin(rand() * Math.PI) * 16 + (rand() - 0.2) * 8;
    const z = Math.sin(a) * 14 * ring + 2;
    const s = 7 + rand() * 12;
    stormPuffs.push({ x, y, z, sx: s * 1.15, sy: s * 0.9, sz: s * 1.15, col: stormPalette[Math.floor(rand() * stormPalette.length)] });
  }
  /* brow ridges over the eyes, and the jaw */
  for (const sx of [-1, 1]) {
    stormPuffs.push({ x: sx * 8, y: 17.5, z: -8, sx: 13, sy: 3.6, sz: 5, col: stormPalette[2], tilt: sx * 0.18 });
    stormPuffs.push({ x: sx * 25, y: -2, z: -4, sx: 13, sy: 7, sz: 9, col: stormPalette[1] });
  }
}
const stormPuffMesh = new THREE.InstancedMesh(cloudGeo, new THREE.MeshStandardMaterial({
  color: 0xffffff, roughness: 1, metalness: 0, emissive: 0x0b1c2c, emissiveIntensity: 0.35, fog: false,
}), stormPuffs.length);
stormPuffMesh.frustumCulled = false;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
  stormPuffs.forEach((it, i) => {
    p.set(it.x, it.y, it.z); s.set(it.sx, it.sy, it.sz); q.setFromAxisAngle(zAxis, it.tilt || 0);
    m.compose(p, q, s); stormPuffMesh.setMatrixAt(i, m);
    stormPuffMesh.setColorAt(i, it.col);
  });
  if (stormPuffMesh.instanceColor) stormPuffMesh.instanceColor.needsUpdate = true;
}
storm.add(stormPuffMesh);

function almondShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w, 0);
  s.quadraticCurveTo(-w * 0.5, h, 0, h * 0.35);
  s.quadraticCurveTo(w * 0.5, h, w, 0);
  s.quadraticCurveTo(w * 0.5, -h * 0.9, 0, -h * 0.35);
  s.quadraticCurveTo(-w * 0.5, -h * 0.9, -w, 0);
  return s;
}

const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffa24a, toneMapped: false, side: THREE.DoubleSide, fog: false });
const eyeCoreMat = new THREE.MeshBasicMaterial({ color: 0xff7a2f, toneMapped: false, side: THREE.DoubleSide, fog: false });
const eyeBackMat = new THREE.MeshBasicMaterial({ color: 0x0a1725, toneMapped: false, side: THREE.DoubleSide, fog: false });
const eyeGlowTex = glowTexture("rgba(255,140,55,0.9)", "rgba(255,100,20,0)");

const eyes = new THREE.Group();
eyes.position.set(0, 11.5, -25.0);
eyes.rotation.y = Math.PI;
for (const side of [-1, 1]) {
  const back = new THREE.Mesh(new THREE.ShapeGeometry(almondShape(4.6, 2.3)), eyeBackMat);
  back.position.set(side * 8.2, 0, 0.2);
  back.rotation.z = side * 0.22;
  eyes.add(back);
  const eye = new THREE.Mesh(new THREE.ShapeGeometry(almondShape(4.1, 1.9)), eyeCoreMat);
  eye.position.set(side * 8.2, 0, 0.35);
  eye.rotation.z = side * 0.22;
  eyes.add(eye);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: eyeGlowTex, color: 0xffffff, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, fog: false, opacity: 0.75,
  }));
  glow.position.set(side * 8.2, 0, -1.2);
  glow.scale.set(25, 14, 1);
  eyes.add(glow);
}
storm.add(eyes);

/* jagged grin */
function grinShape(w, topY, lowY) {
  const s = new THREE.Shape();
  s.moveTo(-w, topY);
  s.quadraticCurveTo(0, topY - 3.4, w, topY);
  s.lineTo(w, lowY + 0.8);
  const teeth = 9;
  for (let i = 1; i <= teeth; i++) {
    const t = i / teeth;
    const x = w - 2 * w * t;
    const y = lowY + (i % 2 === 0 ? 1.5 : 0.2) + Math.sin(t * Math.PI) * -1.0;
    s.lineTo(x, y);
  }
  s.lineTo(-w, lowY + 0.8);
  s.closePath();
  return s;
}
const mouthBack = new THREE.Mesh(new THREE.ShapeGeometry(grinShape(13.4, 1.4, -6.4)), eyeBackMat);
mouthBack.position.set(0, 2.0, -24.7);
mouthBack.rotation.y = Math.PI;
mouthBack.scale.set(1.04, 1.08, 1);
storm.add(mouthBack);

const mouth = new THREE.Mesh(new THREE.ShapeGeometry(grinShape(13.2, 1.0, -6.0)), eyeMat);
mouth.position.set(0, 2.0, -25.0);
mouth.rotation.y = Math.PI;
storm.add(mouth);

const mouthGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: eyeGlowTex, color: 0xffffff, transparent: true, depthWrite: false,
  blending: THREE.AdditiveBlending, toneMapped: false, fog: false, opacity: 0.6,
}));
mouthGlow.position.set(0, 2.2, -23.6);
mouthGlow.scale.set(46, 24, 1);
storm.add(mouthGlow);

const lightning = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture("rgba(230,246,255,0.95)", "rgba(170,220,255,0)"),
  color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  toneMapped: false, fog: false, opacity: 0,
}));
lightning.position.set(4, 27, -20);
lightning.scale.set(120, 120, 1);
storm.add(lightning);

/* ------------------------------------------------------------------ */
/* rings and the crest beacon                                           */
/* ------------------------------------------------------------------ */
const ringTex = glowTexture("rgba(255,244,200,0.9)", "rgba(255,206,110,0)");
function makeRing(pos, radius, big = false) {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, big ? 0.26 : 0.17, 10, 64),
    new THREE.MeshStandardMaterial({
      color: 0xfff3c8, emissive: 0xffc65e, emissiveIntensity: 0.75,
      roughness: 0.35, metalness: 0.25, toneMapped: false,
    }),
  );
  g.add(torus);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: ringTex, color: 0xffffff, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.9,
  }));
  glow.scale.set(radius * (big ? 2.4 : 1.9), radius * (big ? 2.4 : 1.9), 1);
  g.add(glow);
  g.position.set(...pos);
  scene.add(g);
  return { group: g, torus, glow, radius, pos: new THREE.Vector3(...pos) };
}
const tutorialRing = makeRing([0, ISLES[0].y + 1.9, 9.5], 1.5);
const crestRing = makeRing([ISLES[7].x, ISLES[7].y + 2.6, ISLES[7].z + 6.5], 2.6, true);


/* ------------------------------------------------------------------ */
/* landing spray                                                        */
/* ------------------------------------------------------------------ */
const SPRAY_N = 64;
const sprayPos = new Float32Array(SPRAY_N * 3);
const sprayVel = new Float32Array(SPRAY_N * 3);
const sprayLife = new Float32Array(SPRAY_N);
let sprayIdx = 0;
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute("position", new THREE.BufferAttribute(sprayPos, 3));
const sprayMat = new THREE.PointsMaterial({
  map: glowTexture("rgba(255,255,255,0.95)", "rgba(255,255,255,0)"),
  color: 0xffffff, size: 0.62, sizeAttenuation: true, transparent: true,
  opacity: 0.9, depthWrite: false, toneMapped: false, fog: true,
});
const spray = new THREE.Points(sprayGeo, sprayMat);
spray.frustumCulled = false;
scene.add(spray);
for (let i = 0; i < SPRAY_N; i++) { sprayPos[i * 3 + 1] = -999; sprayLife[i] = 0; }
function burst(x, y, z, n = 14) {
  for (let i = 0; i < n; i++) {
    const k = sprayIdx++ % SPRAY_N;
    const a = Math.random() * TAU, sp = 1.2 + Math.random() * 3.2;
    sprayPos[k * 3] = x + (Math.random() - 0.5) * 0.5;
    sprayPos[k * 3 + 1] = y + 0.12;
    sprayPos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
    sprayVel[k * 3] = Math.cos(a) * sp;
    sprayVel[k * 3 + 1] = 1.6 + Math.random() * 2.4;
    sprayVel[k * 3 + 2] = Math.sin(a) * sp;
    sprayLife[k] = 0.5 + Math.random() * 0.25;
  }
}
function updateSpray(dt) {
  for (let i = 0; i < SPRAY_N; i++) {
    if (sprayLife[i] <= 0) continue;
    sprayLife[i] -= dt;
    sprayVel[i * 3 + 1] -= 14 * dt;
    sprayPos[i * 3] += sprayVel[i * 3] * dt;
    sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
    sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
    if (sprayLife[i] <= 0) sprayPos[i * 3 + 1] = -999;
  }
  sprayGeo.attributes.position.needsUpdate = true;
}

/* ------------------------------------------------------------------ */
/* physics, character, controls                                         */
/* ------------------------------------------------------------------ */
let physics, hero, view, controls, figure, mixer, runAction, walkAction, modelRoot;
let crestGlow = 0;

async function setupPhysics() {
  physics = await createWorld({ gravity: [0, -20, 0] });
  window.__physics = physics;

  /* one collider per isle top: the same wavy outline the player sees */
  for (const isle of ISLES) {
    const verts = [], idx = [];
    verts.push(isle.x, isle.y, isle.z);
    for (const p of isle.rim) verts.push(p[0], p[1], p[2]);
    for (let i = 0; i < isle.rim.length; i++) {
      idx.push(0, i + 1, ((i + 1) % isle.rim.length) + 1);
    }
    physics.add({
      type: "fixed",
      colliders: [{ shape: "trimesh", vertices: new Float32Array(verts), indices: new Uint32Array(idx) }],
    });
  }
  /* trunks, boulders */
  for (const t of treeSpots) {
    physics.add({
      type: "fixed", position: [t.x, t.y + 4, t.z],
      colliders: [{ shape: "cylinder", halfHeight: 4, radius: Math.max(0.4, t.r) }],
    });
  }
  for (const r of rockSpots) {
    physics.add({
      type: "fixed", position: [r.x, r.y + r.h * 0.4, r.z],
      colliders: [{ shape: "cylinder", halfHeight: Math.max(0.4, r.h * 0.4), radius: r.r }],
    });
  }

  hero = createCharacter(physics, {
    position: [0, ISLES[0].y + 0.05, -8],
    walk: tune.walk_speed, run: tune.run_speed, jump: tune.jump,
    gravity: -20, radius: 0.32, height: 1.75, step: 0.4, slope: 55,
  });
  view = createFollowCamera(physics, camera, {
    exclude: hero.body,
    distance: tune.camera_distance, lift: tune.camera_lift,
    pitch: 0.22, closeDistance: 1.3, lag: 0.12, lagMost: 0.9,
    settle: 0.5, returnAfter: 1.8,
  });
  view.yaw = Math.PI;
}

async function loadModel() {
  const loader = new THREE.GLTFLoader();
  const gltf = await new Promise((res, rej) => {
    loader.load("assets/oliver.glb", res, (e) => {
      if (e && e.total) setLoad(0.35 + (e.loaded / e.total) * 0.55, "Bringing Oliver to the isle");
    }, rej);
  });
  modelRoot = gltf.scene;
  modelRoot.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m) { m.envMapIntensity = 0.5; }
    }
  });
  const box = new THREE.Box3().setFromObject(modelRoot);
  modelRoot.position.y -= box.min.y;
  modelRoot.position.x -= (box.min.x + box.max.x) * 0.5;
  figure = new THREE.Group();
  figure.add(modelRoot);
  scene.add(figure);
  mixer = new THREE.AnimationMixer(modelRoot);
  const clips = gltf.animations || [];
  const running = THREE.AnimationClip.findByName(clips, "Running") || clips[0];
  const walking = THREE.AnimationClip.findByName(clips, "Walking") || clips[1] || clips[0];
  runAction = mixer.clipAction(running);
  walkAction = mixer.clipAction(walking);
  runAction.play();
  walkAction.play();
  runAction.setEffectiveWeight(0);
  walkAction.setEffectiveWeight(1);
}

/* ------------------------------------------------------------------ */
/* audio                                                                */
/* ------------------------------------------------------------------ */
let audio = null;
let soundOn = true;
let bedWind = null, bedBirds = null;

function setupAudio() {
  audio = createAudio({
    kit: "https://mindblown.ai/lib/sfx-kit-2/kit.json",
    sounds: {
      step: (e) => `kit:step_grass`,
      jump: "kit:jump",
      land: "kit:land_soft",
      ring: "kit:success_chime",
      fall: "kit:dash",
      thunder: "kit:thunder_clap",
      isle: "kit:checkpoint",
      finish: "kit:quest_complete",
      click: "kit:ui_click",
      crash: "kit:soft_thud",
    },
    volume: tune.sound_level,
  });
  try {
    const on = mb?.sound ? !!mb.sound.on : true;
    soundOn = on;
    audio.setVolume(on ? tune.sound_level : 0);
    if (mb?.sound?.onchange) mb.sound.onchange((v) => {
      soundOn = !!v;
      audio.setVolume(soundOn ? tune.sound_level : 0);
      drawSound();
    });
  } catch { /* no switch */ }
  drawSound();
}

function startBeds() {
  if (!audio) return;
  audio.wake();
  if (!bedWind) {
    bedWind = audio.bed("kit:wind", { gain: 0.64 });
    bedBirds = audio.bed("kit:forest_birds", { gain: 0.16 });
  }
}

function drawSound() {
  soundBtn.classList.toggle("muted", !soundOn);
  soundBtn.setAttribute("aria-label", soundOn ? "Mute sound" : "Turn sound on");
}

function toggleSound() {
  startBeds();
  if (mb?.sound) {
    const next = !mb.sound.on;
    mb.sound.set(next);
    soundOn = next;
    audio?.setVolume(next ? tune.sound_level : 0);
  } else {
    soundOn = !soundOn;
    if (audio) audio.setMuted(!soundOn);
  }
  drawSound();
}

/* ------------------------------------------------------------------ */
/* game state                                                           */
/* ------------------------------------------------------------------ */
let phase = "loading";
let paused = false;
let elapsed = 0;
let currentIsle = 0;
let reachedIsle = 0;
let checkpoint = [0, ISLES[0].y + 0.06, -8];
let beat = 0;
let movedSinceStart = 0;
let jumpedOnce = false;
let stormMix = 0;
let stormScaleTarget = 1.2;
let stormScale = 1.2;
let blend = 1;
let endShown = false;
let landWasGrounded = true;
let stepAccum = 0;
let stepSide = 0;
let checkpointTimer = 0;
let titleCamTime = 0;
let stormTimer = 8;
let lightningTimer = 3;
let tSound = 0;
let lastFrame = performance.now();
let runSeconds = 0;
let bestTime = null;
let runActive = false;
let sprintToggle = false;
let jumpBuffer = 0;
let wasGroundedForJump = true;

const camFrom = new THREE.Vector3();
const camFromQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const fwd = new THREE.Vector3();
const rightV = new THREE.Vector3();

const TOUCH_TEXTS = {
  move: "Push the thumbstick to run. Tap the runner button to sprint.",
  jump: "Tap Jump to leap across.",
  ring: "Run through the golden ring.",
};
const KEY_TEXTS = {
  move: "Run with W A S D or the arrow keys. Hold Shift or press the runner button to sprint.",
  jump: "Press Space to jump.",
  ring: "Run through the golden ring.",
};
const BEAT_ICONS = {
  move: '<svg viewBox="0 0 24 24"><circle cx="14.5" cy="4.6" r="2"/><path d="M13.7 8.2l-2.1 5.1 3.1 2.6.8 4.1M11.6 13.3l-3.8 2.6-2.5-.2M15.6 9.2l3.4 2.1 1 3.3"/></svg>',
  jump: '<svg viewBox="0 0 24 24"><path d="M12 20V7"/><path d="M7.6 11.2L12 6.8l4.4 4.4"/><path d="M5.5 20h13"/></svg>',
  ring: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6.4"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2"/></svg>',
};

const PAD_TEXTS = {
  move: "Run with the left stick. Hold RB or R1 to sprint.",
  jump: "Press A or Cross to jump.",
  ring: "Run through the golden ring.",
};
function setBeat(index) {
  beat = index;
  if (index > 2) { tutorialCard.hidden = true; return; }
  const key = index === 0 ? "move" : index === 1 ? "jump" : "ring";
  tutText.textContent = padUsed ? PAD_TEXTS[key] : isTouch ? TOUCH_TEXTS[key] : KEY_TEXTS[key];
  tutIcon.innerHTML = BEAT_ICONS[key];
  tutorialCard.hidden = false;
  tutorialCard.style.animation = "none";
  void tutorialCard.offsetWidth;
  tutorialCard.style.animation = "";
}

function toast(text, ms = 2600) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  toastEl.style.animation = "none";
  void toastEl.offsetWidth;
  toastEl.style.animation = "";
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => { toastEl.hidden = true; }, ms);
}

function updateHud() {
  isleCount.textContent = `${Math.min(reachedIsle + 1, ISLES.length)} / ${ISLES.length}`;
  isleFill.style.width = `${Math.min(1, (reachedIsle + 1) / ISLES.length) * 100}%`;
}

/* ------------------------------------------------------------------ */
/* start, pause, end                                                    */
/* ------------------------------------------------------------------ */
function begin() {
  if (phase !== "title") return;
  phase = "tutorial";
  controls.resume();
  document.body.classList.add("playing");
  hudEl.hidden = false;
  titleEl.classList.add("gone");
  setTimeout(() => { titleEl.hidden = true; }, 650);
  tutorialRing.group.visible = true;
  setBeat(0);
  camFrom.copy(camera.position);
  camFromQ.copy(camera.quaternion);
  blend = 0;
  runSeconds = 0;
  movedSinceStart = 0;
  jumpedOnce = false;
  audio?.hear("click", { gain: 0.8 });
  startBeds();
  mb?.run?.start?.();
  runActive = true;
  mb?.event?.("run_started");
}

function openPause() {
  if (paused || (phase !== "tutorial" && phase !== "run")) return;
  paused = true;
  controls.pause();
  document.body.classList.remove("playing");
  pauseEl.hidden = false;
  mb?.run?.pause?.();
  audio?.hear("click", { gain: 0.7 });
}

function closePause() {
  if (!paused) return;
  paused = false;
  controls.resume();
  document.body.classList.add("playing");
  pauseEl.hidden = true;
  mb?.run?.resume?.();
  audio?.hear("click", { gain: 0.7 });
}

function restart() {
  if (runActive) {
    mb?.run?.end?.({ seconds: Math.round(elapsed * 10) / 10, restarted: true });
    runActive = false;
  }
  pauseEl.hidden = true;
  endEl.hidden = true;
  paused = false;
  phase = "tutorial";
  document.body.classList.add("playing");
  hudEl.hidden = false;
  blend = 1;
  elapsed = 0; runSeconds = 0; reachedIsle = 0; currentIsle = 0;
  sprintToggle = false; jumpBuffer = 0;
  checkpoint = [0, ISLES[0].y + 0.06, -8];
  movedSinceStart = 0; jumpedOnce = false; endShown = false;
  stormMix = 0; stormScale = 1.2;
  hero.teleport(checkpoint);
  view.yaw = Math.PI;
  figure.rotation.y = 0;
  controls.resume();
  hudEl.hidden = false;
  tutorialRing.group.visible = true;
  updateHud();
  setBeat(0);
  mb?.run?.start?.();
  runActive = true;
}

function finish() {
  if (endShown) return;
  endShown = true;
  phase = "ended";
  controls.pause();
  document.body.classList.remove("playing");
  runActive = false;
  runSeconds = elapsed;
  const total = Math.max(1, Math.round(elapsed));
  $("#endTime").textContent = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  $("#endIsles").textContent = String(ISLES.length);
  endEl.hidden = false;
  hudEl.hidden = true;
  audio?.hear("finish", { gain: 0.9 });
  audio?.hear("thunder", { gain: 0.45 });
  mb?.run?.end?.({ seconds: Math.round(elapsed * 10) / 10, isles: ISLES.length });
  mb?.event?.("run_finished", { isles: ISLES.length, seconds: Math.round(elapsed) });
  if (mb?.leaderboard) {
    mb.leaderboard.submit("crest_time", Math.round(elapsed * 10) / 10, { lower: true, label: "Best run time" })
      .then(() => mb.leaderboard.mine("crest_time"))
      .then((row) => {
        if (!row) return;
        bestTime = row.value;
        const el = $("#bestLine");
        el.textContent = `Your best run: ${Math.floor(row.value / 60)}:${String(Math.round(row.value) % 60).padStart(2, "0")}`;
        el.hidden = false;
      })
      .catch(() => {});
  }
}

function backToTitle() {
  phase = "title";
  endEl.hidden = true;
  hudEl.hidden = true;
  tutorialCard.hidden = true;
  controls.pause();
  titleEl.hidden = false;
  titleEl.classList.remove("gone");
  document.body.classList.remove("playing");
  hero.teleport([0, ISLES[0].y + 0.06, -8]);
  view.yaw = Math.PI;
  stormMix = 0.1;
  stormScale = 1.2;
}

/* ------------------------------------------------------------------ */
/* the frame                                                            */
/* ------------------------------------------------------------------ */
const tmpM = new THREE.Matrix4();
const tmpQ2 = new THREE.Quaternion();
const tmpP2 = new THREE.Vector3();
const tmpS2 = new THREE.Vector3();

function updateCharacter(dt, s) {
  const st = hero.state();
  figure.position.set(st.position[0], st.position[1] + 0.01, st.position[2]);
  figure.rotation.y = st.yaw;

  const speed = Math.hypot(st.velocity[0], st.velocity[2]);
  let runW = clamp((speed - 3.2) / 5.0, 0, 1);
  runW = smooth(runW);
  runAction.setEffectiveWeight(runW);
  walkAction.setEffectiveWeight(1 - runW);
  walkAction.timeScale = clamp(speed / 3.6, 0.28, 1.5);
  runAction.timeScale = clamp(speed / 6.0, 0.55, 1.5);

  if (st.grounded) {
    stepAccum += Math.hypot(st.velocity[0], st.velocity[2]) * dt;
    const stride = speed > 6 ? 2.5 : 1.6;
    if (stepAccum > stride) {
      stepAccum = 0;
      if (audio && speed > 0.6) {
        stepSide = 1 - stepSide;
        audio.hear("step", { gain: 0.42 + Math.min(1, speed / 10) * 0.2, pitch: 1 });
      }
    }
  } else {
    stepAccum = 0;
  }
}

function updateStorm(dt, progress) {
  const camDir = camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 0.001) fwd.set(0, 0, 1);
  fwd.normalize();
  rightV.setFromMatrixColumn(camera.matrixWorld, 0);
  rightV.y = 0;
  rightV.normalize();

  const targetScale = phase === "title" ? 1.45 : 1.15 + progress * 1.05 * tune.storm_growth;
  stormScale = lerp(stormScale, targetScale, 1 - Math.exp(-dt * 1.4));
  const dist = phase === "title" ? 320 : lerp(330, 185, progress);
  const side = phase === "title" ? (camera.aspect < 1 ? 55 : 175) : lerp(120, 70, progress) * (camera.aspect < 1 ? 0.55 : 1);
  const height = phase === "title" ? 96 : lerp(70, 24, progress);

  storm.position.copy(camera.position)
    .addScaledVector(fwd, dist)
    .addScaledVector(rightV, side);
  storm.position.y = camera.position.y + height + stormScale * 10;
  storm.scale.setScalar(stormScale);
  const faceYaw = Math.atan2(camera.position.x - storm.position.x, camera.position.z - storm.position.z);
  storm.rotation.y = faceYaw + Math.PI;

  storm.visible = phase !== "tutorial" && phase !== "loading";
  const targetMix = phase === "title" ? 0.12 : 0.12 + progress * 0.6 * tune.sky_deepening;
  stormMix = lerp(stormMix, targetMix, 1 - Math.exp(-dt * 0.8));
  skyUniforms.stormMix.value = stormMix;

  /* lightning flashes in the deep run */
  lightningTimer -= dt;
  if (lightningTimer <= 0) {
    lightningTimer = 5.5 + Math.random() * 6;
    if (progress > 0.35 && phase === "run") {
      lightning.material.opacity = 0.85;
      setTimeout(() => { if (lightning) lightning.material.opacity = 0; }, 130);
      if (audio) audio.hear("thunder", { gain: 0.28, spatial: false });
    }
  }
}

function updateSky(dt, progress) {
  const deepen = phase === "title" ? 0 : progress * tune.sky_deepening;
  skyUniforms.deepMix.value = lerp(skyUniforms.deepMix.value, deepen, 1 - Math.exp(-dt * 0.9));
  sky.position.copy(camera.position);
  sunHalo.position.copy(camera.position).addScaledVector(SUN_DIR, 620);
  sunCore.position.copy(camera.position).addScaledVector(SUN_DIR, 618);
  const horizonCol = horizon.clone().lerp(new THREE.Color(0x8fc4e8), deepen * 0.5);
  scene.fog.color.copy(horizonCol);
  renderer.setClearColor(horizonCol, 1);
}

function updateClouds(dt, t) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const drift = t * 1.4;
  cloudInst.forEach((it, i) => {
    let x = it.base[0] + drift * 0.5;
    const span = 640;
    x = ((x + span) % (span * 2)) - span;
    p.set(x, it.base[1] + Math.sin(t * 0.08 + i * 0.7) * 0.8, it.base[2]);
    s.set(...it.scale);
    m.compose(p, q, s);
    cloudMesh.setMatrixAt(i, m);
  });
  cloudMesh.instanceMatrix.needsUpdate = true;

  fallTex.offset.y -= dt * 0.16;
  fallTex.offset.x += dt * 0.006;

  const mp = mistGeo.attributes.position.array;
  for (let i = 0, k = 0; i < mp.length; i += 3, k++) {
    mp[i] = mistBase[i] + Math.sin(t * 0.22 + mistPhase[k]) * 0.9;
    mp[i + 1] = mistBase[i + 1] + ((t * 0.5 + mistPhase[k] * 2) % 4.5);
    mp[i + 2] = mistBase[i + 2] + Math.cos(t * 0.19 + mistPhase[k]) * 0.9;
  }
  mistGeo.attributes.position.needsUpdate = true;
}

function onIsleAt(x, z) {
  for (let i = ISLES.length - 1; i >= 0; i--) {
    const isle = ISLES[i];
    const dx = x - isle.x, dz = z - isle.z;
    if (Math.hypot(dx, dz) < isle.r * 0.94) return i;
  }
  return -1;
}

function checkProgress(dt) {
  const st = hero.state();
  if (!st.grounded) return;
  const idx = onIsleAt(st.position[0], st.position[2]);
  if (idx < 0) return;
  currentIsle = idx;
  if (idx > reachedIsle) {
    reachedIsle = idx;
    updateHud();
    if (idx > 0) {
      audio?.hear("isle", { gain: 0.5 });
      if (idx === ISLES.length - 1) toast("The crest is ahead.", 2400);
      else toast(`Isle ${idx + 1} of ${ISLES.length}`, 1700);
    }
  }
  checkpointTimer -= dt;
  if (checkpointTimer <= 0) {
    checkpointTimer = 0.4;
    const isle = ISLES[idx];
    const d = Math.hypot(st.position[0] - isle.x, st.position[2] - isle.z);
    if (d < isle.r * 0.78) checkpoint = [st.position[0], st.position[1] + 0.05, st.position[2]];
  }
}

function respawn() {
  flash.style.opacity = "0.85";
  audio?.hear("fall", { gain: 0.45 });
  setTimeout(() => { flash.style.opacity = "0"; }, 180);
  hero.teleport(checkpoint);
  view.yaw = hero.state().yaw + Math.PI;
}

/* ------------------------------------------------------------------ */
/* Xbox and PlayStation controllers (the standard gamepad layout)       */
/* left stick runs, right stick looks, A / Cross jumps,                 */
/* RB / R1, X / Square or a left-stick click sprints, Menu / Options pauses */
/* ------------------------------------------------------------------ */
const padPrev = {};
const PAD_DEAD = 0.18;
let padUsed = false;
function deadzone(v) { return Math.abs(v) < PAD_DEAD ? 0 : (v - Math.sign(v) * PAD_DEAD) / (1 - PAD_DEAD); }
function readPad(dt) {
  const out = { move: { x: 0, y: 0 }, look: { dx: 0, dy: 0 }, jump: false, run: false, start: false, confirm: false, active: false };
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const b = (i) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
    const was = padPrev[pad.index] || {};
    const now = {};
    for (let i = 0; i < pad.buttons.length; i++) now[i] = b(i);
    const edge = (i) => now[i] && !was[i];
    let mx = deadzone(pad.axes[0] || 0), my = -deadzone(pad.axes[1] || 0);
    /* the d-pad runs too */
    if (now[14]) mx -= 1; if (now[15]) mx += 1; if (now[12]) my += 1; if (now[13]) my -= 1;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (len > 0.01) { out.move = { x: mx, y: my }; out.active = true; }
    const lx = deadzone(pad.axes[2] || 0), ly = deadzone(pad.axes[3] || 0);
    if (lx || ly) { out.look = { dx: lx * 520 * dt, dy: ly * 360 * dt }; out.active = true; }
    if (edge(0)) { out.jump = true; out.confirm = true; out.active = true; }
    if (now[5] || now[2] || now[10] || now[7]) { out.run = true; out.active = true; }
    if (edge(9)) { out.start = true; out.active = true; }
    padPrev[pad.index] = now;
  }
  if (out.active) padUsed = true;
  return out;
}

function frame(now) {
  const raw = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(raw, 0.08);
  const t = now / 1000;
  const pad = readPad(dt);
  if (pad.active) startBeds();
  if (phase === "title" && (pad.confirm || pad.start)) begin();
  else if (phase === "ended" && (pad.confirm || pad.start)) restart();
  else if (pad.start && (phase === "tutorial" || phase === "run")) { if (paused) closePause(); else openPause(); }

  if (phase === "title" || phase === "loading") {
    titleCamTime += dt;
    if (phase === "title") {
      const drift = Math.sin(titleCamTime * 0.14) * 0.8;
      const ov = window.__titleCam;
      if (ov) {
        camera.position.set(ov.pos[0], ov.pos[1], ov.pos[2]);
        camera.lookAt(ov.look[0], ov.look[1], ov.look[2]);
      } else {
        camera.position.set(0.8 + drift, 3.4 + Math.sin(titleCamTime * 0.21) * 0.06, -15.5 + Math.cos(titleCamTime * 0.1) * 0.25);
        camera.lookAt(0.2 + drift * 0.5, 2.6, 34);
      }
    }
    if (hero) {
      const sp = hero.state().position;
      sun.position.set(sp[0] - 28, sp[1] + 46, sp[2] + 26);
      sun.target.position.set(sp[0], sp[1], sp[2]);
    }
    if (physics) physics.update(raw);
    if (mixer) mixer.update(dt);
    if (figure && hero) {
      const st = hero.state();
      figure.position.set(st.position[0], st.position[1], st.position[2]);
      figure.rotation.y = st.yaw;
      walkAction?.setEffectiveWeight(1);
      runAction?.setEffectiveWeight(0);
    }
    updateStorm(dt, 0);
    updateSky(dt, 0);
    updateClouds(dt, t);
    sprayGeo.attributes.position.needsUpdate = true;
    updateSpray(dt);
    renderer.render(scene, camera);
    return;
  }

  if (paused) {
    renderer.render(scene, camera);
    return;
  }

  const s = controls.read();
  if (pad.move.x || pad.move.y) s.move = pad.move;
  if (pad.look.dx || pad.look.dy) s.camera = { dx: (s.camera?.dx || 0) + pad.look.dx, dy: (s.camera?.dy || 0) + pad.look.dy };
  if (pad.jump) s.jump = true;
  if (pad.run) s.run = true;

  if (phase === "tutorial" || phase === "run") {
    elapsed += dt;
    const yaw = view.moveYaw(s.move);
    const move = cameraRelative(s.move, yaw);
    /* a press just before landing still jumps: it is kept for a short moment */
    if (s.jump) jumpBuffer = 0.16;
    const sprinting = s.run || sprintToggle;
    hero.input({ move, run: sprinting, jump: jumpBuffer > 0 });
    jumpBuffer = Math.max(0, jumpBuffer - dt);
    drawSprint(sprinting);

    physics.update(raw);

    const st = hero.state();
    if (wasGroundedForJump && !st.grounded && st.actualVelocity[1] > 2) {
      jumpBuffer = 0;
      audio?.hear("jump", { gain: 0.5 });
      jumpedOnce = true;
      if (beat <= 1) setBeat(2);
    }
    wasGroundedForJump = st.grounded;
    const horiz = Math.hypot(st.velocity[0], st.velocity[2]);
    if (beat === 0 && horiz > 1.0) {
      movedSinceStart += horiz * dt;
      if (movedSinceStart > 5) setBeat(jumpedOnce ? 2 : 1);
    }

    /* landing */
    if (st.grounded && !landWasGrounded) {
      burst(st.position[0], st.position[1], st.position[2]);
      audio?.hear("land", { gain: clamp(Math.abs(st.velocity[1]) / 10, 0.2, 0.6) });
    }
    landWasGrounded = st.grounded;

    /* fell off */
    if (st.position[1] < -26) respawn();

    /* tutorial ring */
    if (phase === "tutorial") {
      const d = Math.hypot(st.position[0] - tutorialRing.pos.x, st.position[2] - tutorialRing.pos.z);
      if (d < 3.0) {
        phase = "run";
        tutorialCard.hidden = true;
        tutorialRing.group.visible = false;
        isleHud.hidden = false;
        updateHud();
        audio?.hear("ring", { gain: 0.8 });
        toast("The floating isles. The storm has noticed.", 3000);
        stormScale = 0.55;
        mb?.event?.("tutorial_done");
      }
    }

    if (phase === "run") {
      isleHud.hidden = false;
      checkProgress(dt);
      const progress = clamp(reachedIsle / (ISLES.length - 1), 0, 1);
      const cd = Math.hypot(st.position[0] - crestRing.pos.x, st.position[2] - crestRing.pos.z);
      if (cd < 4.2 && st.grounded && !endShown) finish();
    }

    updateCharacter(dt, s);

    /* follow camera */
    view.distance = tune.camera_distance;
    view.lift = tune.camera_lift;
    view.update(dt, st.position, s.camera, st.yaw);
    if (blend < 1) {
      blend = Math.min(1, blend + dt / 1.2);
      const e = smooth(blend);
      tmpV.copy(camera.position);
      tmpQ.copy(camera.quaternion);
      camera.position.lerpVectors(camFrom, tmpV, e);
      camera.quaternion.slerpQuaternions(camFromQ, tmpQ, e);
    }
    /* sprint FOV and landing dip */
    const speedNow = Math.hypot(st.velocity[0], st.velocity[2]);
    const fovTarget = 55 + clamp(speedNow / tune.run_speed, 0, 1) * 5;
    camera.fov = lerp(camera.fov, fovTarget, 1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
    camera.position.y += clamp(st.velocity[1], -6, 0) * 0.012;

    const progress = clamp(reachedIsle / (ISLES.length - 1), 0, 1);
    updateStorm(dt, progress);
    updateSky(dt, progress);
    updateClouds(dt, t);
    updateSpray(dt);

    /* rings */
    crestGlow += dt;
    tutorialRing.torus.rotation.z += dt * 0.5;
    tutorialRing.glow.material.opacity = 0.38 + Math.sin(crestGlow * 2.2) * 0.09;
    crestRing.torus.rotation.z += dt * 0.34;
    crestRing.glow.material.opacity = 0.7 + Math.sin(crestGlow * 1.8) * 0.2;

    /* keep the shadow tight around Oliver */
    const sp = st.position;
    sun.position.set(sp[0] - 28, sp[1] + 46, sp[2] + 26);
    sun.target.position.set(sp[0], sp[1], sp[2]);

    /* audio listener */
    if (audio) audio.listen([st.position[0], st.position[1] + 1.5, st.position[2]], st.yaw);

    /* the storm breathes */
    morphFace(t);
  }

  renderer.render(scene, camera);
}

function morphFace(t) {
  const pulse = 1 + Math.sin(t * 1.7) * 0.035 + Math.sin(t * 0.53) * 0.02;
  eyes.scale.setScalar(pulse);
  mouth.scale.set(pulse, 1 + Math.sin(t * 1.2) * 0.03, 1);
}

/* ------------------------------------------------------------------ */
/* touch the controls to wake sound                                     */
/* ------------------------------------------------------------------ */
window.addEventListener("pointerdown", () => { if (phase !== "loading") startBeds(); }, { passive: true });
window.addEventListener("keydown", () => { if (phase !== "loading") startBeds(); }, { passive: true });

/* UI wiring */
beginBtn.addEventListener("click", begin);
pauseBtn.addEventListener("click", openPause);
$("#resumeBtn").addEventListener("click", closePause);
$("#restartBtn").addEventListener("click", restart);
$("#againBtn").addEventListener("click", restart);
soundBtn.addEventListener("click", toggleSound);
const sprintBtn = $("#sprintBtn");
function drawSprint(on) {
  sprintBtn.classList.toggle("on", !!on);
  sprintBtn.setAttribute("aria-pressed", sprintToggle ? "true" : "false");
}
sprintBtn.addEventListener("click", () => {
  sprintToggle = !sprintToggle;
  drawSprint(sprintToggle);
  audio?.hear("click", { gain: 0.6 });
});
/* an on-screen button never keeps the focus, so Space always jumps */
for (const b of document.querySelectorAll("button")) {
  b.addEventListener("mousedown", (e) => e.preventDefault());
  b.addEventListener("click", () => b.blur());
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape") {
    if (paused) closePause();
    else if (phase === "tutorial" || phase === "run") openPause();
  }
  if ((e.code === "Space" || e.code === "Enter") && phase === "title") {
    e.preventDefault();
    begin();
  }
  if (e.code === "Space" && phase === "ended") {
    e.preventDefault();
    restart();
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ------------------------------------------------------------------ */
/* boot                                                                 */
/* ------------------------------------------------------------------ */
async function boot() {
  try {
    setLoad(0.05, "Gathering the clouds");
    tune = await loadTune();
    setLoad(0.14, "Building the floating isles");
    await new Promise((r) => setTimeout(r, 30));
    await setupPhysics();
    setLoad(0.32, "Bringing Oliver to the isle");
    controls = createControls({
      container: renderer.domElement,
      /* a touch-only screen sprints with the runner disc in the corner, not a second Run button */
      actions: { camera: true, jump: true, run: matchMedia("(any-pointer: fine)").matches ? "hold" : undefined },
      theme: {
        color: "rgba(255,255,255,0.95)",
        accent: "rgba(22,50,79,0.22)",
        font: "700 13px 'Figtree', sans-serif",
      },
    });
    controls.pause();
    await loadModel();
    setLoad(0.95, "Lighting the sun");
    setupAudio();
    updateHud();
    isleHud.hidden = true;

    /* place the figure for the title */
    const st = hero.state();
    figure.position.set(st.position[0], st.position[1], st.position[2]);
    figure.rotation.y = st.yaw;

    /* warm the shaders so the first title frame is clean */
    try { renderer.compile(scene, camera); } catch { /* older build */ }
    setLoad(1, "Ready");
    await new Promise((r) => setTimeout(r, 220));
    loadingEl.hidden = true;
    titleEl.hidden = false;
    phase = "title";
    tutorialRing.group.visible = false;
    setBeat(0);
    tutorialCard.hidden = true;
    titleCamTime = 0;
    lastFrame = performance.now();
    mb?.measure?.([
      { name: "run_finished", kind: "step", label: "Reached the crest" },
      { name: "run_seconds", kind: "value", label: "Run time" },
    ]);
    window.__game = {
      hero, physics, isles: ISLES, view, figure, modelRoot, get phase() { return phase; },
      get endpoint() { return crestRing.pos; },
      get tutorialRing() { return tutorialRing.pos; },
      trees: treeSpots, rocks: rockSpots,
      finish, respawn,
    };
    renderer.setAnimationLoop(frame);
  } catch (error) {
    console.error(error);
    loadMsg.textContent = "The clouds would not gather. Reload the page to try again.";
    loadFill.style.width = "100%";
    loadFill.style.background = "#ff7a2f";
    window.__error = String(error && error.stack || error);
  }
}

boot();

window.addEventListener("gamepadconnected", () => {
  padUsed = true;
  toast("Controller ready: left stick runs, A or Cross jumps.", 2600);
  if (phase === "tutorial" && beat <= 2) setBeat(beat);
});

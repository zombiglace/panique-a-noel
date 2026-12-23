/* =============================================================================
 *  PANIQUE À NOËL 3D — renderer.js (v3)
 *  - TP caméra corrigé (plus d'escape, plus de clamp, head bob doux)
 *  - Budget 200 € + attribution consciente du prix
 *  - Prix +40 % à 90s restantes (enjeux)
 *  - Graphismes artisanaux (bois, crasse, formes variées, encombrement)
 * ============================================================================= */
import * as THREE from "./node_modules/three/build/three.module.js";

/* ---------- 0. ERREURS ---------- */
function showErrorOverlay(title, err) {
  const existing = document.getElementById("errOverlay");
  if (existing) existing.remove();
  const div = document.createElement("div");
  div.id = "errOverlay";
  div.style.cssText =
    "position:fixed;inset:0;z-index:99999;background:rgba(40,0,0,0.94);" +
    "color:#ff9a9a;padding:40px;font-family:Consolas,monospace;" +
    "font-size:13px;overflow:auto;white-space:pre-wrap;cursor:pointer;";
  div.textContent =
    "❌ " +
    title +
    "\n\n" +
    ((err && (err.stack || err.message)) || String(err)) +
    "\n\n(cliquez pour fermer)";
  div.onclick = () => div.remove();
  document.body.appendChild(div);
  console.error("[PN3D]", title, err);
}
window.addEventListener("error", (e) =>
  console.error("[GLOBAL ERROR]", e.error || e.message),
);
window.addEventListener("unhandledrejection", (e) =>
  console.error("[UNHANDLED REJECTION]", e.reason),
);

/* ---------- 1. CONFIG ---------- */
const CFG = {
  store: { halfW: 21, halfD: 19, height: 6.5 },
  player: { eye: 1.7, radius: 0.42, speed: 4.3, sprint: 6.8 },
  game: {
    duration: 180,
    budget: 200,
    budgetCap: 170,
    reach: 3.4,
    comboWindow: 15,
    generousRadius: 0.6,
    priceIncreaseAt: 90,
    priceMultiplier: 1.4,
  },
};

const AISLES = [
  { name: "Jouets", x: -14, color: 0xff6b6b },
  { name: "High-Tech", x: -6, color: 0x4dabf7 },
  { name: "Vêtements", x: 6, color: 0xf783ac },
  { name: "Livres", x: 14, color: 0xb197fc },
];

const WISHLIST = [
  { id: 0, label: "Un objet connecté pour Papa", aisle: 1, icon: "🔌" },
  { id: 1, label: "Un jeu de société pour les enfants", aisle: 0, icon: "🎲" },
  { id: 2, label: "Un pull bien chaud pour Maman", aisle: 2, icon: "🧶" },
  { id: 3, label: "Un roman captivant pour Mamie", aisle: 3, icon: "📚" },
  { id: 4, label: "Une déco lumineuse pour le sapin", aisle: 0, icon: "✨" },
];

const CANDIDATES = [
  { wish: 0, name: "Montre connectée", price: 45 },
  { wish: 0, name: "Enceinte Bluetooth", price: 30 },
  { wish: 0, name: "Casque audio", price: 62 },
  { wish: 1, name: "Jeu de société", price: 22 },
  { wish: 1, name: "Puzzle 1000 pièces", price: 12 },
  { wish: 1, name: "Peluche renne", price: 16 },
  { wish: 2, name: "Pull en laine", price: 34 },
  { wish: 2, name: "Écharpe douce", price: 18 },
  { wish: 2, name: "Manteau d'hiver", price: 70 },
  { wish: 3, name: "Roman policier", price: 14 },
  { wish: 3, name: "Beau livre illustré", price: 28 },
  { wish: 4, name: "Guirlande lumineuse", price: 10 },
  { wish: 4, name: "Étoile dorée", price: 8 },
  { wish: 4, name: "Boules de Noël", price: 6 },
];

/* ---------- 2. UTILS ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* ---------- 3. AUDIO ---------- */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.musicTimer = null;
    this.noiseBuffer = null;
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error("Web Audio API indisponible");
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
    const len = Math.floor(this.ctx.sampleRate * 0.4);
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  resume() {
    if (this.ctx && this.ctx.state === "suspended")
      return this.ctx.resume().catch(() => {});
  }
  footstep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = rand(0.85, 1.15);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = rand(180, 320);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.14);
  }
  pickup() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      const g = this.ctx.createGain();
      const st = t + i * 0.055;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.22, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.22);
      o.connect(g).connect(this.master);
      o.start(st);
      o.stop(st + 0.26);
    });
  }
  comboChime(level) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 523.25 * Math.pow(1.12, Math.min(level, 8));
    const notes = [base, base * 1.25, base * 1.5, base * 2];
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = this.ctx.createGain();
      const st = t + i * 0.04;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.18, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.18);
      o.connect(g).connect(this.master);
      o.start(st);
      o.stop(st + 0.22);
    });
  }
  error() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }
  beep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [0, 0.12].forEach((offset, i) => {
      const o = this.ctx.createOscillator();
      o.type = "square";
      o.frequency.value = i === 0 ? 1568 : 2093;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + offset);
      g.gain.linearRampToValueAtTime(0.2, t + offset + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.1);
      o.connect(g).connect(this.master);
      o.start(t + offset);
      o.stop(t + offset + 0.13);
    });
  }
  timeWarning() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(440, t + 0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }
  priceAlert() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [440, 330, 440, 330].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      const g = this.ctx.createGain();
      const st = t + i * 0.14;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.16, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.16);
      o.connect(g).connect(this.master);
      o.start(st);
      o.stop(st + 0.2);
    });
  }
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const STEP = 0.32;
    const MELODY = [
      659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0, 659.25, 783.99,
      523.25, 587.33, 659.25, 0, 0, 0, 698.46, 698.46, 698.46, 698.46, 698.46,
      659.25, 659.25, 659.25, 659.25, 587.33, 587.33, 659.25, 587.33, 0, 783.99,
      0,
    ];
    const BASS = [130.81, 130.81, 146.83, 130.81];
    let index = 0;
    let nextTime = this.ctx.currentTime + 0.25;
    const schedule = () => {
      while (nextTime < this.ctx.currentTime + 0.8) {
        const f = MELODY[index % MELODY.length];
        if (f > 0) {
          const o = this.ctx.createOscillator();
          o.type = "triangle";
          o.frequency.value = f;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, nextTime);
          g.gain.linearRampToValueAtTime(0.55, nextTime + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, nextTime + STEP * 1.1);
          o.connect(g).connect(this.musicGain);
          o.start(nextTime);
          o.stop(nextTime + STEP * 1.2);
        }
        if (index % 4 === 0) {
          const bf = BASS[(index / 4) % BASS.length];
          const bo = this.ctx.createOscillator();
          bo.type = "sine";
          bo.frequency.value = bf;
          const bg = this.ctx.createGain();
          bg.gain.setValueAtTime(0.0001, nextTime);
          bg.gain.linearRampToValueAtTime(0.5, nextTime + 0.02);
          bg.gain.exponentialRampToValueAtTime(0.0001, nextTime + STEP * 3.5);
          bo.connect(bg).connect(this.musicGain);
          bo.start(nextTime);
          bo.stop(nextTime + STEP * 3.8);
        }
        nextTime += STEP;
        index++;
      }
    };
    this.musicTimer = setInterval(schedule, 180);
    schedule();
  }
  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

const audio = new AudioEngine();

/* ---------- 4. SCÈNE ---------- */
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0d16);
scene.fog = new THREE.Fog(0x0a0d16, 34, 78);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.05,
  220,
);
camera.rotation.order = "YXZ";
camera.position.set(0, CFG.player.eye, 16.5);

const world = new THREE.Group();
scene.add(world);

const interactables = [];
const blockers = [];
const staticColliders = [];
const npcColliders = [];
const allGifts = [];
const specialGifts = [];
const npcs = [];
const flickerLights = [];

let yaw = 0;
let pitch = 0;

/* ---------- 5. TEXTURES PROCÉDURALES ---------- */
function makeFloorTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S * 2;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#c9c0ae";
  ctx.fillRect(0, 0, S * 2, S * 2);
  ctx.fillStyle = "#b3a891";
  ctx.fillRect(0, 0, S, S);
  ctx.fillRect(S, S, S, S);
  ctx.strokeStyle = "rgba(90, 80, 65, 0.7)";
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, S, S);
  ctx.strokeRect(S, 0, S, S);
  ctx.strokeRect(0, S, S, S);
  ctx.strokeRect(S, S, S, S);
  // Mouchetures
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(${rand(60, 120)},${rand(50, 100)},${rand(40, 80)},${Math.random() * 0.2})`;
    ctx.fillRect(
      Math.random() * S * 2,
      Math.random() * S * 2,
      rand(2, 12),
      rand(2, 12),
    );
  }
  // Taches / salissures
  for (let i = 0; i < 15; i++) {
    const gx = Math.random() * S * 2,
      gy = Math.random() * S * 2;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, rand(15, 40));
    grad.addColorStop(0, `rgba(70, 60, 45, ${rand(0.1, 0.3)})`);
    grad.addColorStop(1, "rgba(70, 60, 45, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 40, gy - 40, 80, 80);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function makeWoodTexture(baseColor = "#4a3b2f") {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    const shade = rand(-40, 40);
    ctx.strokeStyle = `rgba(${clamp(75 + shade, 30, 130)}, ${clamp(58 + shade, 20, 100)}, ${clamp(45 + shade, 15, 80)}, ${rand(0.3, 0.7)})`;
    ctx.lineWidth = rand(0.5, 2);
    ctx.beginPath();
    ctx.moveTo(0, Math.random() * S);
    ctx.bezierCurveTo(
      S * 0.33,
      Math.random() * S,
      S * 0.66,
      Math.random() * S,
      S,
      Math.random() * S,
    );
    ctx.stroke();
  }
  // Nœuds
  for (let i = 0; i < 3; i++) {
    const nx = Math.random() * S,
      ny = Math.random() * S;
    const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, rand(5, 12));
    grad.addColorStop(0, "rgba(40, 28, 18, 0.8)");
    grad.addColorStop(1, "rgba(40, 28, 18, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(nx - 12, ny - 12, 24, 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWallTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#2e3548";
  ctx.fillRect(0, 0, S, S);
  // Crasse variée
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(${rand(20, 45)},${rand(25, 50)},${rand(35, 65)},${Math.random() * 0.25})`;
    ctx.fillRect(
      Math.random() * S,
      Math.random() * S,
      rand(5, 30),
      rand(5, 30),
    );
  }
  // Fissures
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = "rgba(12, 15, 25, 0.7)";
    ctx.lineWidth = rand(0.5, 1.5);
    ctx.beginPath();
    let x = Math.random() * S,
      y = Math.random() * S;
    ctx.moveTo(x, y);
    for (let j = 0; j < 12; j++) {
      x += rand(-15, 15);
      y += rand(2, 18);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(text, bg, fg, w = 512, h = 128) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // Bord irrégulier (effet fait main)
  ctx.strokeStyle = fg;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(rand(3, 8), rand(3, 8));
  ctx.lineTo(w - rand(3, 8), rand(3, 8));
  ctx.lineTo(w - rand(3, 8), h - rand(3, 8));
  ctx.lineTo(rand(3, 8), h - rand(3, 8));
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = 'bold 60px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 3);
  // Quelques rayures
  ctx.strokeStyle = `rgba(0,0,0,0.15)`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(rand(0, w), rand(0, h));
    ctx.lineTo(rand(0, w), rand(0, h));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ---------- 6. MATÉRIAUX ---------- */
const MATS = {
  wall: new THREE.MeshStandardMaterial({
    map: makeWallTexture(),
    roughness: 0.95,
  }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0x151a28, roughness: 1.0 }),
  shelfBack: new THREE.MeshStandardMaterial({
    map: makeWoodTexture("#2a2118"),
    roughness: 0.98,
  }),
  shelfBody: new THREE.MeshStandardMaterial({
    map: makeWoodTexture("#3f3226"),
    roughness: 0.92,
  }),
  shelfBoard: new THREE.MeshStandardMaterial({
    map: makeWoodTexture("#5a4634"),
    roughness: 0.88,
  }),
  counter: new THREE.MeshStandardMaterial({ color: 0x2e4a7d, roughness: 0.7 }),
  counterTop: new THREE.MeshStandardMaterial({
    color: 0xc9cdd6,
    roughness: 0.4,
    metalness: 0.4,
  }),
  screen: new THREE.MeshStandardMaterial({
    color: 0x0d1119,
    emissive: 0x2b6cff,
    emissiveIntensity: 1.1,
  }),
  gold: new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0xffcc00,
    emissiveIntensity: 2.4,
  }),
  trunk: new THREE.MeshStandardMaterial({
    map: makeWoodTexture("#4a2f19"),
    roughness: 0.95,
  }),
  pine: new THREE.MeshStandardMaterial({
    color: 0x1a5c32,
    roughness: 0.9,
    flatShading: true,
  }),
};

const GIFT_PALETTE = [
  0xc0392b, 0xd94f4f, 0xe74c3c, 0xa93226, 0xb03a2e, 0x2980b9, 0x4f8ad9,
  0x3498db, 0x1f618d, 0x21618c, 0x27ae60, 0x4fd98a, 0x2ecc71, 0x1e8449,
  0xf1c40f, 0xf39c12, 0xd9c14f, 0xe67e22, 0xd68910, 0x9b59b6, 0xa64fd9,
  0x8e44ad, 0x6c3483, 0x1abc9c, 0x4fd9d0, 0x16a085, 0xecf0f1, 0xf0f0f0,
  0xbdc3c7, 0x8a8f9e, 0xe91e63, 0xd94f9c, 0xc2185b,
];

const GIFT_SHAPES = [
  "box",
  "box",
  "box",
  "box",
  "cylinder",
  "cylinder",
  "book",
  "book",
  "sphere",
];

/* ---------- 7. MONDE ---------- */
const SHELF = {
  depth: 1.8,
  height: 2.4,
  unitLen: 6.4,
  boardT: 0.08,
  levels: [0.5, 1.2, 1.9],
  giftLevels: [0.5, 1.2],
  rowZ: [-9.4, -3.0, 3.4],
  rowOffset: 2.0,
};

function buildFloor() {
  const geo = new THREE.PlaneGeometry(CFG.store.halfW * 2, CFG.store.halfD * 2);
  const mat = new THREE.MeshStandardMaterial({
    map: makeFloorTexture(),
    roughness: 0.86,
    metalness: 0.02,
  });
  const floor = new THREE.Mesh(geo, mat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);
}

function buildCeiling() {
  const geo = new THREE.PlaneGeometry(CFG.store.halfW * 2, CFG.store.halfD * 2);
  const ceil = new THREE.Mesh(geo, MATS.ceiling);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = CFG.store.height;
  world.add(ceil);
}

function buildWalls() {
  const { halfW, halfD, height } = CFG.store;
  const t = 0.5;
  [
    { w: halfW * 2, d: t, x: 0, z: -halfD },
    { w: halfW * 2, d: t, x: 0, z: halfD },
    { w: t, d: halfD * 2, x: -halfW, z: 0 },
    { w: t, d: halfD * 2, x: halfW, z: 0 },
  ].forEach((s) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, height, s.d),
      MATS.wall,
    );
    m.position.set(s.x, height / 2, s.z);
    m.receiveShadow = true;
    world.add(m);
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x1f2435,
    roughness: 0.9,
  });
  const pl1 = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2, 0.35, 0.12),
    plinthMat,
  );
  pl1.position.set(0, 0.175, -halfD + 0.3);
  world.add(pl1);
  const pl2 = pl1.clone();
  pl2.position.z = halfD - 0.3;
  world.add(pl2);
}

function buildLights() {
  scene.add(new THREE.HemisphereLight(0xffe9c4, 0x2a2f45, 1.1));
  scene.add(new THREE.AmbientLight(0xffffff, 0.28));

  const dir = new THREE.DirectionalLight(0xfff2d5, 1.4);
  dir.position.set(14, 26, 12);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  dir.shadow.camera.left = -26;
  dir.shadow.camera.right = 26;
  dir.shadow.camera.top = 26;
  dir.shadow.camera.bottom = -26;
  dir.shadow.camera.near = 1;
  dir.shadow.camera.far = 70;
  dir.shadow.bias = -0.0008;
  scene.add(dir);

  [
    [-14, 5.2, -6],
    [14, 5.2, -6],
    [-14, 5.2, 4],
    [14, 5.2, 4],
    [0, 5.2, 13],
    [0, 5.2, -13],
  ].forEach(([x, y, z]) => {
    const baseI = rand(70, 110);
    const pl = new THREE.PointLight(0xffd9a0, baseI, 30, 2);
    pl.position.set(x, y, z);
    pl.userData.baseIntensity = baseI;
    pl.userData.flickerPhase = rand(0, Math.PI * 2);
    pl.userData.flickerSpeed = rand(0.7, 1.6);
    scene.add(pl);
    flickerLights.push(pl);

    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.5, 0.28, 12),
      new THREE.MeshStandardMaterial({
        color: 0x2a2f40,
        emissive: 0xffd9a0,
        emissiveIntensity: 0.55,
        roughness: 0.5,
      }),
    );
    shade.position.set(x, y + 0.25, z);
    world.add(shade);
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6),
      new THREE.MeshStandardMaterial({ color: 0x151922 }),
    );
    rod.position.set(x, y + 0.9, z);
    world.add(rod);
  });
}

function buildTree() {
  const g = new THREE.Group();
  g.position.set(0, 0, -2);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.45, 1.4, 10),
    MATS.trunk,
  );
  trunk.position.y = 0.7;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // 6 étages au lieu de 3 → plus organique
  const layers = [
    { r: 2.75, h: 1.5, y: 1.5 },
    { r: 2.35, h: 1.4, y: 2.4 },
    { r: 1.95, h: 1.3, y: 3.3 },
    { r: 1.55, h: 1.25, y: 4.2 },
    { r: 1.15, h: 1.15, y: 5.0 },
    { r: 0.75, h: 1.05, y: 5.8 },
  ];
  layers.forEach((l) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(l.r, l.h, 12),
      MATS.pine,
    );
    cone.position.y = l.y;
    cone.rotation.y = rand(0, Math.PI * 2);
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  });

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), MATS.gold);
  star.position.y = 6.55;
  star.rotation.y = Math.PI / 4;
  g.add(star);

  // Boules plus variées et plus nombreuses
  const ornColors = [
    0xff4d4d, 0xffd93d, 0x4dabf7, 0xff8fab, 0x9dff8a, 0xffffff, 0xff9a3c,
    0xe07bff,
  ];
  const ornGeoBig = new THREE.SphereGeometry(0.13, 8, 6);
  const ornGeoSmall = new THREE.SphereGeometry(0.085, 8, 6);
  layers.forEach((l) => {
    for (let i = 0; i < 14; i++) {
      const t = Math.random();
      const yLocal = l.y - l.h / 2 + t * l.h;
      const radiusAt = l.r * (1 - t) * 1.02;
      const ang = Math.random() * Math.PI * 2;
      const col = pick(ornColors);
      const orn = new THREE.Mesh(
        Math.random() > 0.5 ? ornGeoBig : ornGeoSmall,
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: rand(0.7, 1.1),
          roughness: 0.25,
          metalness: 0.6,
        }),
      );
      orn.position.set(
        Math.cos(ang) * radiusAt,
        yLocal,
        Math.sin(ang) * radiusAt,
      );
      g.add(orn);
    }
  });

  const glow = new THREE.PointLight(0xffd070, 55, 18, 2);
  glow.position.set(0, 3.4, 0);
  g.add(glow);

  world.add(g);
  staticColliders.push(
    new THREE.Box3(
      new THREE.Vector3(-2.6, 0, -4.6),
      new THREE.Vector3(2.6, 2.4, 0.6),
    ),
  );
}

/* --- FABRIQUE DE CADEAUX VARIÉS --- */
function makeGiftGroup(size, color, variant, isSpecial) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: isSpecial ? 0.35 : rand(0.6, 0.85),
    metalness: isSpecial ? 0.4 : rand(0.02, 0.12),
    emissive: isSpecial ? 0xffcc44 : 0x000000,
    emissiveIntensity: isSpecial ? 0.3 : 0,
  });

  let box;
  let height;

  if (variant === "cylinder") {
    height = size * rand(1.1, 1.6);
    box = new THREE.Mesh(
      new THREE.CylinderGeometry(size * 0.42, size * 0.42, height, 10),
      mat,
    );
  } else if (variant === "book") {
    height = size * 1.3;
    box = new THREE.Mesh(
      new THREE.BoxGeometry(size * 0.72, height, size * 1.15),
      mat,
    );
  } else if (variant === "sphere") {
    height = size * 0.85;
    box = new THREE.Mesh(new THREE.SphereGeometry(size * 0.45, 10, 7), mat);
  } else {
    height = size * rand(0.75, 1.05);
    box = new THREE.Mesh(new THREE.BoxGeometry(size, height, size), mat);
  }

  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  group.userData = {
    name: "Article divers",
    price: 0,
    basePrice: 0,
    wish: -1,
    aisle: -1,
    taken: false,
    isGift: true,
    isSpecial: !!isSpecial,
    box,
    baseEmissive: isSpecial ? 0.3 : 0,
    height,
  };
  return group;
}

function addRibbonAndBow(group) {
  const ud = group.userData;
  const box = ud.box;
  const h = ud.height;
  const w =
    box.geometry.parameters.width || box.geometry.parameters.radiusTop * 2;
  const d = box.geometry.parameters.depth || w;

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    roughness: 0.4,
    metalness: 0.75,
    emissive: 0xffcc44,
    emissiveIntensity: 0.4,
  });

  const ribbonX = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.02, 0.035, 0.12),
    ribbonMat,
  );
  ribbonX.position.y = h / 2 + 0.02;
  group.add(ribbonX);
  const ribbonZ = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.035, d * 1.02),
    ribbonMat,
  );
  ribbonZ.position.y = h / 2 + 0.02;
  group.add(ribbonZ);

  const bowMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    roughness: 0.35,
    metalness: 0.8,
    emissive: 0xffcc44,
    emissiveIntensity: 0.6,
  });
  const bowL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bowMat);
  bowL.position.set(-0.08, h / 2 + 0.12, 0);
  bowL.scale.set(1, 0.75, 0.6);
  group.add(bowL);
  const bowR = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bowMat);
  bowR.position.set(0.08, h / 2 + 0.12, 0);
  bowR.scale.set(1, 0.75, 0.6);
  group.add(bowR);
}

function createShelfUnit(cx, cz, faceDir, aisleIndex) {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  const D = SHELF.depth,
    H = SHELF.height,
    L = SHELF.unitLen;

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, H, L),
    MATS.shelfBack,
  );
  back.position.set(-faceDir * (D / 2 - 0.04), H / 2, 0);
  back.castShadow = true;
  back.receiveShadow = true;
  group.add(back);
  blockers.push(back);

  [-1, 1].forEach((s) => {
    const side = new THREE.Mesh(
      new THREE.BoxGeometry(D, H, 0.08),
      MATS.shelfBody,
    );
    side.position.set(0, H / 2, s * (L / 2 - 0.04));
    side.castShadow = true;
    side.receiveShadow = true;
    group.add(side);
  });

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(D, 0.14, L),
    MATS.shelfBody,
  );
  base.position.y = 0.07;
  base.receiveShadow = true;
  group.add(base);

  SHELF.levels.forEach((y) => {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(D - 0.1, SHELF.boardT, L),
      MATS.shelfBoard,
    );
    board.position.y = y;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
  });

  staticColliders.push(
    new THREE.Box3(
      new THREE.Vector3(cx - D / 2, 0, cz - L / 2),
      new THREE.Vector3(cx + D / 2, H, cz + L / 2),
    ),
  );

  // Cadeaux variés
  SHELF.giftLevels.forEach((levelY) => {
    const boardTop = levelY + SHELF.boardT / 2;
    [-1.6, -0.55, 0.55, 1.6].forEach((zOff) => {
      // 4 emplacements par étagère au lieu de 2 → plus fourni
      const size = rand(0.36, 0.6);
      const color = pick(GIFT_PALETTE);
      const variant = pick(GIFT_SHAPES);
      const gift = makeGiftGroup(size, color, variant, false);
      const gx = cx + faceDir * rand(-0.05, 0.35);
      const gy = boardTop + gift.userData.height / 2;
      const gz = cz + zOff + rand(-0.15, 0.15);
      gift.position.set(gx, gy, gz);
      gift.rotation.y = rand(-0.5, 0.5);
      gift.userData.aisle = aisleIndex;

      world.add(gift);
      allGifts.push(gift);
    });
  });

  // Encombrement décoratif sur le dessus (sans collision)
  const topY = SHELF.height + 0.03;
  for (let i = 0; i < 3; i++) {
    const s = rand(0.15, 0.28);
    const item = new THREE.Mesh(
      new THREE.BoxGeometry(s, s * rand(0.5, 1.2), s),
      new THREE.MeshStandardMaterial({
        color: pick(GIFT_PALETTE),
        roughness: 0.85,
      }),
    );
    item.position.set(rand(-0.5, 0.5), topY + s * 0.3, rand(-2.4, 2.4));
    item.rotation.y = rand(0, Math.PI);
    item.castShadow = true;
    group.add(item);
  }

  world.add(group);
}

function buildShelves() {
  AISLES.forEach((aisle, ai) => {
    const rows = [aisle.x - SHELF.rowOffset, aisle.x + SHELF.rowOffset];
    rows.forEach((rx) => {
      const faceDir = rx < aisle.x ? 1 : -1;
      SHELF.rowZ.forEach((rz) => createShelfUnit(rx, rz, faceDir, ai));
    });
  });

  const fillMat = new THREE.MeshStandardMaterial({
    map: makeWoodTexture("#2a2118"),
    roughness: 0.98,
  });
  [
    { x: -10, w: 2.2 },
    { x: 10, w: 2.2 },
  ].forEach((f) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(f.w, SHELF.height, 19.2),
      fillMat,
    );
    box.position.set(f.x, SHELF.height / 2, -3);
    box.castShadow = true;
    box.receiveShadow = true;
    world.add(box);
    staticColliders.push(
      new THREE.Box3(
        new THREE.Vector3(f.x - f.w / 2, 0, -12.6),
        new THREE.Vector3(f.x + f.w / 2, SHELF.height, 6.6),
      ),
    );
  });
}

/* --- Attribution consciente du prix --- */
function assignSpecialGifts() {
  const byWish = [[], [], [], [], []];
  CANDIDATES.forEach((c) => byWish[c.wish].push(c));
  byWish.forEach((arr) => arr.sort((a, b) => a.price - b.price));

  // 1er tirage aléatoire
  const picked = byWish.map((arr) => pick(arr));
  let total = picked.reduce((s, p) => s + p.price, 0);

  // Si trop cher, remplacer les plus chers par les moins chers
  let safety = 0;
  while (total > CFG.game.budgetCap && safety < 20) {
    safety++;
    let bestIdx = -1,
      bestSaving = 0;
    for (let w = 0; w < 5; w++) {
      const cur = picked[w];
      const cheapest = byWish[w][0];
      if (cheapest.price < cur.price) {
        const saving = cur.price - cheapest.price;
        if (saving > bestSaving) {
          bestSaving = saving;
          bestIdx = w;
        }
      }
    }
    if (bestIdx === -1) break;
    picked[bestIdx] = byWish[bestIdx][0];
    total = picked.reduce((s, p) => s + p.price, 0);
  }

  console.log(
    `[ASSIGN] Total des 5 cadeaux = ${total} € (budget ${CFG.game.budget} €, cap ${CFG.game.budgetCap} €)`,
  );

  // Assigner chaque "rôle" à un cadeau physique (toujours variant='box' pour les spéciaux)
  const used = new Set();
  for (let w = 0; w < 5; w++) {
    const cand = picked[w];
    const aisleIdx = WISHLIST[w].aisle;
    const pool = allGifts.filter(
      (g) =>
        g.userData.aisle === aisleIdx && !used.has(g) && g.userData.wish === -1,
    );
    if (pool.length === 0) continue;

    const chosen = pick(pool);
    used.add(chosen);
    const ud = chosen.userData;
    ud.name = cand.name;
    ud.price = cand.price;
    ud.basePrice = cand.price;
    ud.wish = w;
    ud.isSpecial = true;

    // Améliorer matériau
    ud.box.material = ud.box.material.clone();
    ud.box.material.emissive = new THREE.Color(0xffcc44);
    ud.box.material.emissiveIntensity = 0.35;
    ud.box.material.roughness = 0.35;
    ud.box.material.metalness = 0.4;
    ud.baseEmissive = 0.35;

    addRibbonAndBow(chosen);
    specialGifts.push(chosen);
    interactables.push(chosen);
  }
}

function buildSimplePerson(coatColor, skinColor, santaHat, heightScale = 1) {
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({
    color: coatColor,
    roughness: 0.92,
  });
  const skin = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.88,
  });
  const red = new THREE.MeshStandardMaterial({
    color: 0xd62828,
    roughness: 0.8,
  });
  const white = new THREE.MeshStandardMaterial({
    color: 0xf0f0f0,
    roughness: 0.95,
  });

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.34 * heightScale,
      0.42 * heightScale,
      1.05 * heightScale,
      10,
    ),
    coat,
  );
  body.position.y = 0.55 * heightScale;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), skin);
  head.position.y = 1.32 * heightScale;
  head.castShadow = true;
  g.add(head);

  if (santaHat) {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.07, 10),
      white,
    );
    brim.position.y = 1.5 * heightScale;
    g.add(brim);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 10), red);
    hat.position.y = 1.74 * heightScale;
    hat.castShadow = true;
    g.add(hat);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), white);
    pom.position.y = 1.97 * heightScale;
    g.add(pom);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 10, 8),
      new THREE.MeshStandardMaterial({
        color: pick([0x2b1d12, 0x6b3a1a, 0xa8a8a8, 0x1a1a1a, 0xd4a574]),
        roughness: 0.95,
      }),
    );
    hair.position.y = 1.4 * heightScale;
    hair.scale.y = 0.7;
    g.add(hair);
  }
  return g;
}

function buildCheckout() {
  [-8, 0, 8].forEach((x) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.05, 1.2),
      MATS.counter,
    );
    base.position.y = 0.525;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.12, 1.4),
      MATS.counterTop,
    );
    top.position.y = 1.11;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.38, 0.07),
      MATS.screen,
    );
    screen.position.set(1.0, 1.48, -0.32);
    screen.rotation.x = -0.35;
    g.add(screen);
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.05, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x1b1f2a, roughness: 0.95 }),
    );
    belt.position.set(-0.7, 1.2, 0);
    g.add(belt);
    const cashier = buildSimplePerson(
      0x2e4a7d,
      0xf2c9a0,
      false,
      rand(0.95, 1.05),
    );
    cashier.position.set(0, 0, 1.15);
    cashier.rotation.y = Math.PI;
    g.add(cashier);
    g.position.set(x, 0, 13);
    world.add(g);

    staticColliders.push(
      new THREE.Box3(
        new THREE.Vector3(x - 1.7, 0, 12.3),
        new THREE.Vector3(x + 1.7, 1.25, 13.7),
      ),
    );

    base.userData = { isCheckout: true, taken: false };
    interactables.push(base);
  });

  const signTex = makeSignTexture("CAISSES", "#0f2b1c", "#7dffa8", 512, 128);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.05),
    new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }),
  );
  sign.position.set(0, 4.6, 12.2);
  sign.rotation.z = rand(-0.02, 0.02);
  world.add(sign);
}

function buildAisleSigns() {
  AISLES.forEach((a) => {
    const hex = "#" + a.color.toString(16).padStart(6, "0");
    const tex = makeSignTexture(a.name.toUpperCase(), "#101728", hex, 512, 128);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.05),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
    );
    sign.position.set(a.x, 4.0, 7.3);
    sign.rotation.z = rand(-0.03, 0.03); // légèrement de travers
    world.add(sign);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x1a1f2e }),
    );
    pole.position.set(a.x, 5.1, 7.3);
    world.add(pole);
  });
}

function buildDecorations() {
  const colors = [0xff4d4d, 0x4dabf7, 0xffd93d, 0x7dffa8, 0xff8fab];
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    const z = -CFG.store.halfD + 1 + t * (CFG.store.halfD * 2 - 2);
    [-1, 1].forEach((side) => {
      const x = side * (CFG.store.halfW - 1.2);
      const y = 3.6 + Math.sin(t * Math.PI * 8) * 0.25;
      const col = colors[i % colors.length];
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 6, 5),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.6,
        }),
      );
      bulb.position.set(x, y, z);
      world.add(bulb);
    });
  }

  // Affiches (légèrement de travers)
  const posters = [
    {
      x: -20.2,
      z: -4,
      rotY: Math.PI / 2,
      bg: "#7a1f2b",
      fg: "#ffd6d6",
      txt: "NOËL",
    },
    {
      x: 20.2,
      z: 2,
      rotY: -Math.PI / 2,
      bg: "#1f3a7a",
      fg: "#cfe0ff",
      txt: "-30%",
    },
    {
      x: -20.2,
      z: 6,
      rotY: Math.PI / 2,
      bg: "#1f5c3a",
      fg: "#c9ffd8",
      txt: "CADEAUX",
    },
    {
      x: 20.2,
      z: -6,
      rotY: -Math.PI / 2,
      bg: "#5c3a1f",
      fg: "#ffe6c9",
      txt: "JOUETS",
    },
  ];
  posters.forEach((p) => {
    const tex = makeSignTexture(p.txt, p.bg, p.fg, 384, 384);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    m.position.set(p.x, 2.6, p.z);
    m.rotation.y = p.rotY;
    m.rotation.z = rand(-0.04, 0.04);
    world.add(m);
  });

  // Caisses en carton près des murs (décor, colliders)
  const boxColors = [0x8b6f47, 0xa08258, 0x6f5539, 0x9a7a54];
  const clutterPositions = [
    [-19.5, -12],
    [-19.3, -10.5],
    [-19.6, -9],
    [19.4, 8],
    [19.5, 9.3],
    [-19.5, 12],
    [19.3, 12.5],
  ];
  clutterPositions.forEach(([x, z]) => {
    const w = rand(0.5, 0.9);
    const h = rand(0.4, 0.8);
    const d = rand(0.5, 0.9);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: pick(boxColors),
        roughness: 0.95,
      }),
    );
    box.position.set(x, h / 2, z);
    box.rotation.y = rand(0, Math.PI * 2);
    box.castShadow = true;
    box.receiveShadow = true;
    world.add(box);
    staticColliders.push(
      new THREE.Box3(
        new THREE.Vector3(x - w / 2, 0, z - d / 2),
        new THREE.Vector3(x + w / 2, h, z + d / 2),
      ),
    );
  });
}

/* ---------- 8. PNJ avec collision joueur ---------- */
class NPCEntity {
  constructor(corridorX, zStart) {
    this.corridorX = corridorX;
    this.startZ = zStart;
    this.pos = new THREE.Vector3(corridorX + rand(-0.45, 0.45), 0, zStart);
    this.target = null;
    this.speed = rand(0.9, 1.7);
    this.wait = rand(0, 2.5);
    this.phase = rand(0, 10);
    this.collider = new THREE.Box3();
    this.heightScale = rand(0.88, 1.12);

    const coatColors = [
      0x2b3a55, 0x552b3a, 0x3a552b, 0x554a2b, 0x2b5550, 0x6b3f5e, 0x2b3d6b,
      0x5a3a5a,
    ];
    const skinColors = [0xf2c9a0, 0xe0ac7e, 0xc68863, 0x8d5524, 0xd4a574];

    this.mesh = buildSimplePerson(
      pick(coatColors),
      pick(skinColors),
      Math.random() < 0.7,
      this.heightScale,
    );
    this.mesh.position.copy(this.pos);
    scene.add(this.mesh);

    this.waypoints = [];
    for (let z = -11; z <= 5.6; z += 2.66) {
      this.waypoints.push(new THREE.Vector3(corridorX + rand(-0.5, 0.5), 0, z));
    }
    this.updateCollider();
  }

  updateCollider() {
    this.collider.min.set(this.pos.x - 0.42, 0.05, this.pos.z - 0.42);
    this.collider.max.set(
      this.pos.x + 0.42,
      1.85 * this.heightScale,
      this.pos.z + 0.42,
    );
  }

  reset() {
    this.pos.set(this.corridorX + rand(-0.45, 0.45), 0, this.startZ);
    this.target = null;
    this.wait = rand(0, 2.5);
    this.mesh.position.copy(this.pos);
    this.updateCollider();
  }

  canWalkTo(x, z) {
    const r = 0.38;
    const testBox = new THREE.Box3(
      new THREE.Vector3(x - r, 0.05, z - r),
      new THREE.Vector3(x + r, 1.85, z + r),
    );
    for (let i = 0; i < staticColliders.length; i++) {
      if (testBox.intersectsBox(staticColliders[i])) return false;
    }
    for (let i = 0; i < npcColliders.length; i++) {
      if (npcColliders[i] === this.collider) continue;
      if (testBox.intersectsBox(npcColliders[i])) return false;
    }
    // ✅ Empêche les PNJ de traverser le joueur
    const px = camera.position.x,
      pz = camera.position.z;
    if (Math.abs(x - px) < 0.85 && Math.abs(z - pz) < 0.85) return false;
    return true;
  }

  update(dt, elapsed) {
    if (this.wait > 0) {
      this.wait -= dt;
      this.mesh.position.y = Math.sin(elapsed * 1.6 + this.phase) * 0.012;
      this.updateCollider();
      return;
    }
    if (!this.target) {
      const far = this.waypoints.filter((w) => w.distanceTo(this.pos) > 2.0);
      this.target = far.length ? pick(far) : pick(this.waypoints);
    }
    const dir = new THREE.Vector3().subVectors(this.target, this.pos);
    dir.y = 0;
    const dist = dir.length();
    if (dist < 0.35) {
      this.pos.copy(this.target);
      this.target = null;
      this.wait = rand(0.6, 3.0);
      return;
    }
    const step = Math.min(dist, this.speed * dt);
    dir.normalize();
    const nx = this.pos.x + dir.x * step;
    const nz = this.pos.z + dir.z * step;

    if (this.canWalkTo(nx, nz)) {
      this.pos.x = nx;
      this.pos.z = nz;
    } else {
      this.target = null;
      this.wait = 0.4;
    }

    this.mesh.position.set(
      this.pos.x,
      Math.abs(Math.sin(elapsed * 6 + this.phase)) * 0.035,
      this.pos.z,
    );
    this.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    this.updateCollider();
  }
}

function buildNPCs() {
  [-14, -6, 6, 14].forEach((cx) => {
    [-10, -4, 0, 4].forEach((z) => {
      const npc = new NPCEntity(cx, z);
      npcs.push(npc);
      npcColliders.push(npc.collider);
    });
  });
}

/* ---------- 9. ASSEMBLAGE ---------- */
function buildWorld() {
  console.log("[WORLD] Construction...");
  buildFloor();
  buildCeiling();
  buildWalls();
  buildLights();
  buildTree();
  buildShelves();
  buildCheckout();
  buildAisleSigns();
  buildDecorations();
  buildNPCs();
  assignSpecialGifts();
  scene.updateMatrixWorld(true);
  console.log(
    `[WORLD] ✅ ${allGifts.length} cadeaux (${specialGifts.length} spéciaux), ${npcs.length} PNJ`,
  );
}

/* ---------- 10. ÉTAT ---------- */
const state = {
  mode: "menu",
  locked: false,
  timeLeft: CFG.game.duration,
  total: 0,
  found: [false, false, false, false, false],
  takenInfo: [null, null, null, null, null],
  lastTaken: null,
  elapsed: 0,
  combo: 0,
  lastPickup: null,
  comboBonus: 0,
  priceIncreased: false,
};

/* ---------- 11. CONTRÔLES ---------- */
const keys = Object.create(null);
const playerBox = new THREE.Box3();
let stepAccum = 0;
let bobPhase = 0;
let bobAmp = 0;

document.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "KeyE" && state.mode === "playing") interact();
  if (e.code === "KeyR" && state.mode === "playing") dropLast();
  if (e.code === "F3") {
    e.preventDefault();
    const dbg = document.getElementById("debug");
    if (dbg)
      dbg.style.display = dbg.style.display === "none" ? "block" : "none";
  }
});
document.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

function requestLock() {
  if (document.pointerLockElement) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === "function")
      p.catch((err) => console.warn("[LOCK]", err));
  } catch (err) {
    console.warn("[LOCK]", err);
  }
}

document.addEventListener("pointerlockchange", () => {
  state.locked = !!document.pointerLockElement;
  const hint = document.getElementById("pauseHint");
  if (state.mode === "playing") {
    if (state.locked) hint.classList.add("hidden");
    else {
      hint.classList.remove("hidden");
      hint.textContent = "Cliquez sur le magasin pour capturer la souris";
    }
  }
});
document.addEventListener("pointerlockerror", (e) => {
  console.warn("[LOCK] Erreur:", e);
  const hint = document.getElementById("pauseHint");
  if (state.mode === "playing") {
    hint.classList.remove("hidden");
    hint.textContent = "Impossible de capturer la souris — cliquez à nouveau";
  }
});
document.addEventListener("mousemove", (e) => {
  if (!state.locked) return;
  const sens = 0.0022;
  yaw -= e.movementX * sens;
  pitch -= e.movementY * sens;
  pitch = clamp(pitch, -Math.PI / 2 + 0.06, Math.PI / 2 - 0.06);
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
});
document.addEventListener("mousedown", (e) => {
  if (state.mode !== "playing") return;
  if (!state.locked) {
    requestLock();
    return;
  }
  if (e.button === 0) interact();
});
canvas.addEventListener("click", () => {
  if (state.mode === "playing" && !state.locked) requestLock();
});

function collidesAt(x, z) {
  const r = CFG.player.radius;
  playerBox.min.set(x - r, 0.05, z - r);
  playerBox.max.set(x + r, 1.75, z + r);
  for (let i = 0; i < staticColliders.length; i++) {
    if (playerBox.intersectsBox(staticColliders[i])) return true;
  }
  for (let i = 0; i < npcColliders.length; i++) {
    if (playerBox.intersectsBox(npcColliders[i])) return true;
  }
  return false;
}

/* ✅ CORRECTIF TP : pas d'escape, pas de clamp, head bob doux */
function updatePlayer(dt) {
  let fwd = 0,
    str = 0;
  if (keys["KeyW"] || keys["ArrowUp"]) fwd += 1;
  if (keys["KeyS"] || keys["ArrowDown"]) fwd -= 1;
  if (keys["KeyD"] || keys["ArrowRight"]) str += 1;
  if (keys["KeyA"] || keys["ArrowLeft"]) str -= 1;

  const len = Math.hypot(fwd, str);
  if (len > 0) {
    fwd /= len;
    str /= len;
  }

  const sprinting = (keys["ShiftLeft"] || keys["ShiftRight"]) && len > 0;
  const speed = sprinting ? CFG.player.sprint : CFG.player.speed;

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const dx = (-sinY * fwd + cosY * str) * speed * dt;
  const dz = (-cosY * fwd - sinY * str) * speed * dt;

  const p = camera.position;

  // Déplacement axe-par-axe SANS escape ni clamp
  if (dx !== 0) {
    const nx = p.x + dx;
    if (!collidesAt(nx, p.z)) p.x = nx;
  }
  if (dz !== 0) {
    const nz = p.z + dz;
    if (!collidesAt(p.x, nz)) p.z = nz;
  }

  // Head bob doux (2.2 Hz marche, 3 Hz sprint, 2.5 cm d'amplitude)
  const actualMove = Math.hypot(dx, dz);
  if (actualMove > 0.0005) {
    bobAmp = Math.min(1, bobAmp + dt * 3);
    stepAccum += actualMove;
    if (stepAccum > (sprinting ? 1.05 : 0.78)) {
      stepAccum = 0;
      audio.footstep();
    }
  } else {
    bobAmp = Math.max(0, bobAmp - dt * 3);
  }
  const freq = sprinting ? 3.0 : 2.2;
  bobPhase += dt * freq * Math.PI * 2 * (actualMove > 0.0005 ? 1 : 0);
  const bobY = Math.sin(bobPhase) * 0.025 * bobAmp;
  p.y = CFG.player.eye + bobY;

  // FOV kick au sprint
  const targetFov = sprinting ? 78 : 72;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();
  }
}

/* ---------- 12. INTERACTION ---------- */
const raycaster = new THREE.Raycaster();
const CENTER = new THREE.Vector2(0, 0);
let currentTarget = null;

function findRoot(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData && (cur.userData.isGift || cur.userData.isCheckout))
      return cur;
    cur = cur.parent;
  }
  return null;
}

function updateTarget() {
  raycaster.setFromCamera(CENTER, camera);
  raycaster.far = CFG.game.reach;

  const hits = raycaster.intersectObjects(interactables, true);
  let obj = null,
    objDist = Infinity;
  for (const h of hits) {
    const root = findRoot(h.object);
    if (!root || root.userData.taken) continue;
    obj = root;
    objDist = h.distance;
    break;
  }

  if (obj) {
    const bHits = raycaster.intersectObjects(blockers, false);
    if (bHits.length && bHits[0].distance < objDist) {
      obj = null;
      objDist = Infinity;
    }
  }

  // Hitbox généreuse
  if (!obj) {
    for (const g of specialGifts) {
      if (g.userData.taken) continue;
      const d = raycaster.ray.distanceToPoint(g.position);
      if (d < CFG.game.generousRadius) {
        const pDist = g.position.distanceTo(camera.position);
        if (pDist < CFG.game.reach) {
          const dir = new THREE.Vector3()
            .subVectors(g.position, camera.position)
            .normalize();
          const testRay = new THREE.Raycaster(camera.position, dir);
          testRay.far = pDist - 0.15;
          const bHits = testRay.intersectObjects(blockers, false);
          if (!bHits.length) {
            obj = g;
            objDist = pDist;
            break;
          }
        }
      }
    }
  }

  currentTarget = obj;

  const promptEl = document.getElementById("prompt");
  if (!obj) {
    promptEl.classList.add("hidden");
    return;
  }

  const ud = obj.userData;
  if (ud.isCheckout) {
    promptEl.innerHTML = `<kbd>E</kbd> Passer en caisse`;
  } else if (ud.wish >= 0) {
    if (state.found[ud.wish]) {
      promptEl.innerHTML = `<b>${ud.name}</b> — <span style="color:#888">Déjà pris</span>`;
    } else {
      const increased = state.priceIncreased
        ? ' <span style="color:#ff5d5d">⬆</span>'
        : "";
      promptEl.innerHTML =
        `<b>${ud.name}</b> — ${ud.price} €${increased} ` +
        `<span class="wish-tag">${WISHLIST[ud.wish].icon} sur la liste</span><br>` +
        `<kbd>E</kbd> Prendre`;
    }
  } else {
    promptEl.innerHTML = `<b>${ud.name}</b><br><kbd>E</kbd> <span style="color:#888">Pas sur la liste</span>`;
  }
  promptEl.classList.remove("hidden");
}

function interact() {
  if (!currentTarget) return;
  const ud = currentTarget.userData;

  if (ud.isCheckout) {
    doCheckout();
    return;
  }
  if (ud.taken) return;
  if (ud.wish < 0) {
    toast("Cet article n'est pas sur la liste de Noël.");
    audio.error();
    return;
  }
  if (state.found[ud.wish]) {
    toast("Vous avez déjà trouvé ce cadeau pour cette personne.");
    audio.error();
    return;
  }
  if (state.total + ud.price > CFG.game.budget) {
    const rest = CFG.game.budget - state.total;
    toast(`Trop cher ! Il ne vous reste que ${rest} €.`);
    audio.error();
    return;
  }

  state.found[ud.wish] = true;
  state.total += ud.price;
  state.takenInfo[ud.wish] = { name: ud.name, price: ud.price };
  state.lastTaken = { mesh: currentTarget, ud };

  const now = state.elapsed;
  if (
    state.lastPickup !== null &&
    now - state.lastPickup < CFG.game.comboWindow
  ) {
    state.combo++;
    if (state.combo > 1) {
      audio.comboChime(state.combo);
      toast(`🔥 COMBO ×${state.combo} !`);
      updateComboHUD();
    }
  } else {
    state.combo = 1;
    updateComboHUD();
  }
  state.lastPickup = now;
  state.comboBonus += (state.combo - 1) * 50;

  ud.taken = true;
  currentTarget.visible = false;
  currentTarget = null;

  audio.pickup();
  toast(`✔ ${ud.name} ajouté au panier (${ud.price} €)`);
  updateHUD();
}

function dropLast() {
  if (!state.lastTaken) {
    toast("Vous n'avez rien à reposer.");
    return;
  }
  const { mesh, ud } = state.lastTaken;
  ud.taken = false;
  mesh.visible = true;
  state.found[ud.wish] = false;
  state.takenInfo[ud.wish] = null;
  state.total -= ud.price;
  state.lastTaken = null;
  state.combo = 0;
  updateComboHUD();
  audio.error();
  toast(`↩ ${ud.name} reposé sur l'étagère.`);
  updateHUD();
}

function doCheckout() {
  const missing = state.found.filter((f) => !f).length;
  if (missing > 0) {
    toast(`Il vous manque encore ${missing} cadeau${missing > 1 ? "x" : ""} !`);
    audio.error();
    return;
  }
  audio.beep();
  endGame(true);
}

/* ---------- 13. HUD ---------- */
function buildWishlistDOM() {
  const ul = document.getElementById("wishItems");
  ul.innerHTML = "";
  WISHLIST.forEach((w, i) => {
    const li = document.createElement("li");
    li.id = `wish-${i}`;
    li.innerHTML =
      `<span class="wicon">${w.icon}</span>` +
      `<span class="wlabel">${w.label}</span>` +
      `<span class="waile">${AISLES[w.aisle].name}</span>`;
    ul.appendChild(li);
  });
}

function updateHUD() {
  const timerEl = document.getElementById("timer");
  timerEl.textContent = fmtTime(state.timeLeft);
  timerEl.classList.toggle(
    "warning",
    state.timeLeft <= 30 && state.timeLeft > 0,
  );

  document.getElementById("budget").textContent =
    `${state.total} € / ${CFG.game.budget} €`;
  const fill = document.getElementById("budgetFill");
  const pct = clamp((state.total / CFG.game.budget) * 100, 0, 100);
  fill.style.width = pct + "%";
  fill.style.background = pct > 80 ? "#ff5d5d" : "#4ade80";
  document.getElementById("found").textContent =
    `${state.found.filter(Boolean).length} / 5`;

  WISHLIST.forEach((w, i) => {
    const li = document.getElementById(`wish-${i}`);
    if (!li) return;
    li.classList.toggle("done", state.found[i]);
    const old = li.querySelector(".wprice");
    if (old) old.remove();
    if (state.found[i] && state.takenInfo[i]) {
      const sp = document.createElement("span");
      sp.className = "wprice";
      sp.textContent = `${state.takenInfo[i].price} €`;
      li.appendChild(sp);
    }
  });
}

function updateComboHUD() {
  const el = document.getElementById("combo");
  const mult = el.querySelector(".combo-mult");
  if (state.combo > 1) {
    mult.textContent = `×${state.combo}`;
    el.classList.add("show");
  } else {
    el.classList.remove("show");
  }
}

let toastTimer = null;
function toast(msg, ms = 2400) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.classList.add("hidden"), 320);
  }, ms);
}

/* ---------- 14. BOUCLE ---------- */
let lastFrame = performance.now();
let pulseTime = 0;
let debugAccum = 0;
let debugEl = null;
let warnedAt30 = false;

function pulseSpecials(dt) {
  pulseTime += dt;
  const base = 0.22 + Math.sin(pulseTime * 3.2) * 0.18;
  for (const g of specialGifts) {
    if (g.userData.taken) continue;
    const d = g.position.distanceTo(camera.position);
    const proximityBoost = clamp(1 - d / 8, 0, 1) * 0.6;
    if (g.userData.box) {
      g.userData.box.material.emissiveIntensity = base + proximityBoost;
    }
  }
}

function triggerPriceIncrease() {
  for (const g of specialGifts) {
    if (!g.userData.taken) {
      g.userData.price = Math.ceil(
        g.userData.basePrice * CFG.game.priceMultiplier,
      );
    }
  }
  audio.priceAlert();
  toast(
    `⚠️ Les prix ont AUGMENTÉ de ${Math.round((CFG.game.priceMultiplier - 1) * 100)} % !`,
  );
  updateHUD();
}

function updateTimer(dt) {
  state.timeLeft -= dt;

  if (!warnedAt30 && state.timeLeft <= 30 && state.timeLeft > 29.5) {
    warnedAt30 = true;
    audio.timeWarning();
    toast("⏰ Plus que 30 secondes !");
  }

  if (!state.priceIncreased && state.timeLeft <= CFG.game.priceIncreaseAt) {
    state.priceIncreased = true;
    triggerPriceIncrease();
  }

  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    updateHUD();
    endGame(false);
    return;
  }
  const timerEl = document.getElementById("timer");
  timerEl.textContent = fmtTime(state.timeLeft);
  timerEl.classList.toggle("warning", state.timeLeft <= 30);

  const hud = document.getElementById("hud");
  hud.classList.toggle("urgent", state.timeLeft <= 30);
}

function updateNPCs(dt) {
  for (const npc of npcs) npc.update(dt, state.elapsed);
}

function updateComboTimeout() {
  if (
    state.combo > 1 &&
    state.lastPickup !== null &&
    state.elapsed - state.lastPickup > CFG.game.comboWindow
  ) {
    state.combo = 0;
    updateComboHUD();
  }
}

function updateFlickerLights() {
  for (const light of flickerLights) {
    const u = light.userData;
    light.intensity =
      u.baseIntensity *
      (0.9 + Math.sin(state.elapsed * u.flickerSpeed + u.flickerPhase) * 0.1);
  }
}

function updateDebugOverlay(dt) {
  debugAccum += dt;
  if (debugAccum < 0.15) return;
  debugAccum = 0;
  if (!debugEl) {
    debugEl = document.createElement("div");
    debugEl.id = "debug";
    debugEl.style.cssText =
      "position:fixed;bottom:8px;right:8px;background:rgba(0,0,0,0.78);" +
      "color:#0f0;padding:6px 10px;font:11px Consolas,monospace;" +
      "border-radius:6px;z-index:100;pointer-events:none;white-space:pre;line-height:1.4;";
    document.body.appendChild(debugEl);
  }
  const p = camera.position;
  const target = currentTarget
    ? currentTarget.userData.name ||
      (currentTarget.userData.isCheckout ? "CAISSE" : "?")
    : "—";
  debugEl.textContent =
    `mode=${state.mode}  locked=${state.locked}\n` +
    `t=${state.timeLeft.toFixed(1)}s  found=${state.found.filter(Boolean).length}/5  total=${state.total}€  combo=×${state.combo}\n` +
    `pos=(${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)})  fov=${camera.fov.toFixed(0)}  pricesUp=${state.priceIncreased}\n` +
    `target="${target}"`;
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;

  if (state.mode === "playing") {
    state.elapsed += dt;
    updatePlayer(dt);
    updateNPCs(dt);
    updateTarget();
    updateComboTimeout();
    if (state.mode === "playing") updateTimer(dt);
    pulseSpecials(dt);
    updateFlickerLights();
    updateDebugOverlay(dt);
    if (state.mode !== "playing") {
      renderer.render(scene, camera);
      return;
    }
  }

  renderer.render(scene, camera);
}

/* ---------- 15. FIN ---------- */
function endGame(win) {
  if (state.mode === "over") return;
  state.mode = "over";
  audio.stopMusic();
  if (document.pointerLockElement) document.exitPointerLock();

  document.getElementById("hud").classList.add("hidden");
  document.getElementById("prompt").classList.add("hidden");
  const dbg = document.getElementById("debug");
  if (dbg) dbg.style.display = "none";

  const screen = document.getElementById("endScreen");
  const title = document.getElementById("endTitle");
  const text = document.getElementById("endText");
  const scoreEl = document.getElementById("endScore");
  screen.classList.remove("hidden");

  const foundCount = state.found.filter(Boolean).length;

  if (win) {
    title.textContent = "🎁 Mission accomplie !";
    title.className = "win";
    text.textContent =
      `Vous avez trouvé les 5 cadeaux et réglé vos achats avec ` +
      `${fmtTime(state.timeLeft)} d'avance. Joyeux Noël !`;
    const rest = CFG.game.budget - state.total;
    const baseScore = 500;
    const timeBonus = Math.round(state.timeLeft * 5);
    const budgetBonus = Math.max(0, rest) * 5;
    const comboBonus = Math.round(state.comboBonus);
    const totalScore = baseScore + comboBonus + timeBonus + budgetBonus;
    scoreEl.innerHTML =
      `<div class="score-row"><span>Panier</span><span>${state.total} €</span></div>` +
      `<div class="score-row"><span>Budget restant</span><span>${rest} €</span></div>` +
      `<div class="score-row"><span>Bonus temps</span><span>+${timeBonus}</span></div>` +
      `<div class="score-row"><span>Bonus combo</span><span>+${comboBonus}</span></div>` +
      `<div class="score-row total"><span>Score total</span><span>${totalScore} pts</span></div>`;
  } else {
    title.textContent = "🔒 Le magasin est fermé…";
    title.className = "lose";
    text.textContent = `Temps écoulé ! Vous n'avez trouvé que ${foundCount} cadeau${foundCount > 1 ? "x" : ""} sur 5.`;
    const baseScore = foundCount * 100;
    const comboBonus = Math.round(state.comboBonus);
    scoreEl.innerHTML =
      `<div class="score-row"><span>Cadeaux trouvés</span><span>${foundCount} / 5</span></div>` +
      `<div class="score-row"><span>Dépensé</span><span>${state.total} €</span></div>` +
      `<div class="score-row"><span>Bonus combo</span><span>+${comboBonus}</span></div>` +
      `<div class="score-row total"><span>Score</span><span>${baseScore + comboBonus} pts</span></div>`;
  }
}

/* ---------- 16. RESET / START ---------- */
function resetGame() {
  state.mode = "playing";
  state.locked = false;
  state.timeLeft = CFG.game.duration;
  state.total = 0;
  state.found = [false, false, false, false, false];
  state.takenInfo = [null, null, null, null, null];
  state.lastTaken = null;
  state.elapsed = 0;
  state.combo = 0;
  state.lastPickup = null;
  state.comboBonus = 0;
  state.priceIncreased = false;
  pulseTime = 0;
  stepAccum = 0;
  bobPhase = 0;
  bobAmp = 0;
  warnedAt30 = false;

  yaw = 0;
  pitch = 0;
  camera.rotation.set(0, 0, 0);
  camera.fov = 72;
  camera.position.set(0, CFG.player.eye, 16.5);
  camera.updateProjectionMatrix();

  for (const g of allGifts) {
    g.visible = true;
    g.userData.taken = false;
  }
  // Restaure les prix de base des cadeaux spéciaux
  for (const g of specialGifts) {
    g.userData.price = g.userData.basePrice;
  }
  for (const n of npcs) n.reset();

  updateHUD();
  updateComboHUD();
  document.getElementById("prompt").classList.add("hidden");
  document.getElementById("toast").classList.add("hidden");
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("hud").classList.remove("urgent");
  document.getElementById("endScreen").classList.add("hidden");
  document.getElementById("startScreen").classList.add("hidden");

  const hint = document.getElementById("pauseHint");
  hint.classList.remove("hidden");
  hint.textContent = "Cliquez sur le magasin pour capturer la souris";
}

function startGame() {
  console.log("[START] Clic");
  try {
    audio.init();
    audio.resume();
  } catch (err) {
    console.warn("[AUDIO]", err);
  }
  try {
    resetGame();
  } catch (err) {
    showErrorOverlay("Erreur démarrage", err);
    return;
  }
  try {
    requestLock();
  } catch (err) {
    console.warn("[LOCK]", err);
  }
  try {
    audio.startMusic();
  } catch (err) {
    console.warn("[MUSIC]", err);
  }
}

/* ---------- 17. INIT ---------- */
function init() {
  console.log("[INIT] Démarrage...");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");
  startBtn && startBtn.addEventListener("click", startGame);
  restartBtn && restartBtn.addEventListener("click", startGame);
  try {
    buildWorld();
    buildWishlistDOM();
    updateHUD();
    console.log("[INIT] ✅ Prêt");
  } catch (err) {
    showErrorOverlay("Erreur construction monde", err);
    return;
  }
  animate();
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

try {
  init();
} catch (err) {
  showErrorOverlay("Erreur fatale", err);
}

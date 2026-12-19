import * as THREE from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

const W = 720, H = 1280;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 400);
let scene, current, DUR = 2;

// ------------------------------------------------------------ helpers
const lerp = (a, b, p) => a + (b - a) * p;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = p => { p = clamp(p); return p * p * (3 - 2 * p); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const matCache = {};
function mat(c, opts = {}) {
  const key = (c && c.isColor ? c.getHexString() : c) + JSON.stringify(opts);
  if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0, ...opts });
  return matCache[key];
}
function box(w, h, d, c, r = 0.06, opts) {
  const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, c instanceof THREE.Material ? c : mat(c, opts));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function put(parent, obj, x, y, z, ry = 0) { obj.position.set(x, y, z); obj.rotation.y = ry; parent.add(obj); return obj; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function plane(w, h, tex, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, transparent: !!opts.transparent, roughness: 0.9, emissive: opts.emissive ? 0xffffff : 0x000000, emissiveMap: opts.emissive ? tex : null, emissiveIntensity: opts.emissive || 0 }));
  m.receiveShadow = !opts.emissive;
  return m;
}
function gradTex(stops) {
  return canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, c]) => gr.addColorStop(p, c));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
function textTex(text, opts = {}) {
  const w = opts.w || 1024, h = opts.h || 256;
  return canvasTex(w, h, (g) => {
    g.fillStyle = opts.bg || '#fff'; g.fillRect(0, 0, w, h);
    g.fillStyle = opts.fg || '#333';
    g.font = `${opts.weight || 'bold'} ${opts.size || 120}px ${opts.font || 'Poppins, sans-serif'}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    (Array.isArray(text) ? text : [text]).forEach((t, i, a) => g.fillText(t, w / 2, h / 2 + (i - (a.length - 1) / 2) * (opts.size || 120) * 1.15));
  });
}
function clockTex(hh, mm) {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#333'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = '#f8f6ef'; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 6;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88); g.lineTo(128 + Math.sin(a) * 102, 128 - Math.cos(a) * 102); g.stroke(); }
    const am = mm / 60 * Math.PI * 2, ah = ((hh % 12) + mm / 60) / 12 * Math.PI * 2;
    g.lineCap = 'round';
    g.lineWidth = 12; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(ah) * 55, 128 - Math.cos(ah) * 55); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(am) * 85, 128 - Math.cos(am) * 85); g.stroke();
    g.fillStyle = '#c33'; g.beginPath(); g.arc(128, 128, 9, 0, 7); g.fill();
  });
}
function clock(hh, mm, r = 0.9) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ map: clockTex(hh, mm), roughness: 0.6 }));
  return m;
}

// ------------------------------------------------------------ faces
const faceCache = {};
function faceTex(kind) {
  if (faceCache[kind]) return faceCache[kind];
  const t = canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.strokeStyle = '#111'; g.fillStyle = '#111'; g.lineCap = 'round'; g.lineJoin = 'round';
    const eye = (x, y) => { g.beginPath(); g.ellipse(x, y, 13, 22, 0, 0, Math.PI * 2); g.fill(); };
    const arcEye = (x, y, up = true) => { g.lineWidth = 11; g.beginPath(); up ? g.arc(x, y + 10, 18, Math.PI * 1.15, Math.PI * 1.85) : g.arc(x, y - 6, 18, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); };
    if (kind === 'smile') { eye(92, 105); eye(164, 105); g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 52, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); }
    if (kind === 'soft') { eye(92, 108); eye(164, 108); g.lineWidth = 9; g.beginPath(); g.arc(128, 140, 34, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); g.fillStyle = 'rgba(255,120,120,.35)'; g.beginPath(); g.ellipse(70, 160, 18, 11, 0, 0, 7); g.ellipse(186, 160, 18, 11, 0, 0, 7); g.fill(); }
    if (kind === 'laugh') {
      arcEye(90, 100); arcEye(166, 100);
      g.beginPath(); g.moveTo(80, 140); g.quadraticCurveTo(128, 140, 176, 140); g.quadraticCurveTo(170, 215, 128, 215); g.quadraticCurveTo(86, 215, 80, 140); g.closePath(); g.fill();
      g.fillStyle = '#e8414f'; g.beginPath(); g.ellipse(128, 195, 30, 16, 0, 0, 7); g.fill();
    }
    if (kind === 'sad' || kind === 'cry') {
      g.lineWidth = 9; g.beginPath(); g.moveTo(68, 86); g.lineTo(108, 70); g.moveTo(188, 86); g.lineTo(148, 70); g.stroke();
      eye(92, 112); eye(164, 112);
      g.lineWidth = 9; g.beginPath(); g.arc(128, 205, 34, 1.25 * Math.PI, 1.75 * Math.PI); g.stroke();
      if (kind === 'cry') { g.fillStyle = '#5ab0ff'; g.beginPath(); g.ellipse(166, 150, 9, 15, 0, 0, 7); g.fill(); }
    }
    if (kind === 'angry') {
      g.lineWidth = 11; g.beginPath(); g.moveTo(66, 74); g.lineTo(110, 92); g.moveTo(190, 74); g.lineTo(146, 92); g.stroke();
      eye(92, 114); eye(164, 114);
      g.lineWidth = 10; g.beginPath(); g.arc(128, 200, 30, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke();
    }
    if (kind === 'sleep') {
      g.lineWidth = 9; g.beginPath(); g.arc(92, 100, 18, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); g.beginPath(); g.arc(164, 100, 18, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.beginPath(); g.ellipse(128, 165, 10, 13, 0, 0, 7); g.fill();
    }
    if (kind === 'neutral') { eye(92, 105); eye(164, 105); g.lineWidth = 9; g.beginPath(); g.moveTo(104, 168); g.lineTo(152, 168); g.stroke(); }
    if (kind === 'surprised') { g.lineWidth = 8; g.beginPath(); g.moveTo(70, 66); g.lineTo(108, 60); g.moveTo(186, 66); g.lineTo(148, 60); g.stroke(); eye(92, 108); eye(164, 108); g.beginPath(); g.ellipse(128, 180, 16, 22, 0, 0, 7); g.fill(); }
    if (kind === 'sing') { g.lineWidth = 9; g.beginPath(); g.arc(92, 100, 18, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); g.beginPath(); g.arc(164, 100, 18, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); g.beginPath(); g.ellipse(128, 172, 20, 24, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,120,120,.35)'; g.beginPath(); g.ellipse(70, 150, 18, 11, 0, 0, 7); g.ellipse(186, 150, 18, 11, 0, 0, 7); g.fill(); }
    if (kind === 'talk') { eye(92, 105); eye(164, 105); g.beginPath(); g.ellipse(128, 168, 22, 16, 0, 0, 7); g.fill(); }
    if (kind === 'talksad') { g.lineWidth = 9; g.beginPath(); g.moveTo(68, 86); g.lineTo(108, 70); g.moveTo(188, 86); g.lineTo(148, 70); g.stroke(); eye(92, 112); eye(164, 112); g.beginPath(); g.ellipse(128, 180, 18, 13, 0, 0, 7); g.fill(); }
    if (kind === 'happycry') { arcEye(90, 104); arcEye(166, 104); g.lineWidth = 10; g.beginPath(); g.arc(128, 140, 40, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); g.fillStyle = '#5ab0ff'; g.beginPath(); g.ellipse(70, 140, 9, 15, 0, 0, 7); g.ellipse(186, 140, 9, 15, 0, 0, 7); g.fill(); }
  });
  faceCache[kind] = t; return t;
}

// ------------------------------------------------------------ avatar
function avatar(o) {
  const g = new THREE.Group();
  const skin = o.skin || 0xd8a47a;
  const mk = (w, h, d, c, r = 0.07) => box(w, h, d, c, r);
  const legs = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.5, 2, 0);
    const l = mk(0.98, 2, 1, o.pants); l.position.y = -1; p.add(l);
    const sh = mk(1.0, 0.35, 1.04, o.shoes || 0x2a2a2e); sh.position.y = -1.83; p.add(sh);
    g.add(p); legs.push(p);
  }
  const torso = mk(2, 2, 1, o.shirt); torso.position.y = 3; g.add(torso);
  if (o.hoodie) {
    const pocket = mk(1.2, 0.5, 0.06, new THREE.Color(o.shirt).multiplyScalar(0.85)); pocket.position.set(0, 2.45, 0.52); g.add(pocket);
    for (const s of [-1, 1]) { const st = mk(0.08, 0.7, 0.06, 0xeeeeee, 0.03); st.position.set(s * 0.25, 3.55, 0.53); g.add(st); }
    const hood = mk(1.7, 0.45, 0.9, new THREE.Color(o.shirt).multiplyScalar(0.9)); hood.position.set(0, 4.05, -0.2); g.add(hood);
  }
  if (o.straps) { for (const s of [-1, 1]) { const st = mk(0.22, 1.9, 0.06, 0x222228, 0.03); st.position.set(s * 0.62, 3.05, 0.52); g.add(st); } }
  if (o.dress) { const sk = mk(2.3, 1.0, 1.3, o.shirt); sk.position.y = 1.7; g.add(sk); }
  const arms = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 1.5, 3.95, 0);
    if (o.short) {
      const up = mk(1.0, 0.8, 1.0, o.shirt); up.position.y = -0.4; p.add(up);
      const lo = mk(0.96, 1.25, 0.96, skin); lo.position.y = -1.37; p.add(lo);
    } else {
      const a = mk(1.0, 1.7, 1.0, o.shirt); a.position.y = -0.85; p.add(a);
      const hnd = mk(0.96, 0.35, 0.96, skin); hnd.position.y = -1.8; p.add(hnd);
    }
    g.add(p); arms.push(p);
  }
  const head = new THREE.Group(); head.position.y = 4.7; g.add(head);
  const hm = mk(1.3, 1.25, 1.25, skin, 0.32); head.add(hm);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ map: faceTex(o.face || 'smile'), transparent: true, roughness: 0.9, depthWrite: false }));
  face.position.z = 0.632; head.add(face);
  const hc = o.hairColor || 0x3a2618;
  if (o.hair === 'short' || o.hair === 'long' || o.hair === 'bun' || o.hair === 'pigtails') {
    const top = mk(1.4, 0.42, 1.36, hc, 0.15); top.position.set(0, 0.5, -0.02); head.add(top);
    const back = mk(1.4, 0.9, 0.3, hc, 0.12); back.position.set(0, 0.15, -0.55); head.add(back);
    const fr = mk(1.36, 0.18, 0.1, hc, 0.05); fr.position.set(0.1, 0.36, 0.63); fr.rotation.z = -0.08; head.add(fr);
  }
  if (o.hair === 'long') { const l = mk(1.5, 2.1, 0.35, hc, 0.15); l.position.set(0, -0.55, -0.55); head.add(l); for (const s of [-1, 1]) { const sd = mk(0.22, 1.4, 1.0, hc, 0.1); sd.position.set(s * 0.72, -0.2, -0.1); head.add(sd); } }
  if (o.hair === 'bun') { const b = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), mat(hc)); b.position.set(0, 0.8, -0.2); b.castShadow = true; head.add(b); }
  if (o.hair === 'pigtails') { for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), mat(hc)); b.position.set(s * 0.85, 0.15, -0.2); b.castShadow = true; head.add(b); const bw = mk(0.12, 0.3, 0.3, 0xff77b5, 0.04); bw.position.set(s * 0.68, 0.3, -0.15); head.add(bw); } }
  if (o.beanie) {
    const b = mk(1.42, 0.62, 1.4, o.beanie, 0.25); b.position.set(0, 0.55, -0.01); head.add(b);
    const fold = mk(1.46, 0.24, 1.44, new THREE.Color(o.beanie).multiplyScalar(0.8), 0.1); fold.position.set(0, 0.28, 0); head.add(fold);
  }
  if (o.glasses) {
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (c) => { c.strokeStyle = '#222'; c.lineWidth = 8; c.strokeRect(58, 84, 60, 44); c.strokeRect(138, 84, 60, 44); c.beginPath(); c.moveTo(118, 100); c.lineTo(138, 100); c.stroke(); }), transparent: true, depthWrite: false }));
    gl.position.z = 0.64; head.add(gl);
  }
  if (o.cap) { const c = mk(1.48, 0.42, 1.44, o.cap, 0.12); c.position.set(0, 0.62, -0.02); head.add(c); const br = mk(1.4, 0.12, 0.6, o.cap, 0.05); br.position.set(0, 0.45, 0.85); head.add(br); }
  if (o.vest) { const v = mk(2.12, 2.0, 1.12, 0xff7a1a, 0.08); v.position.y = 3.0; g.add(v); for (const yy of [2.5, 3.2]) { const st = mk(2.16, 0.18, 1.16, 0xe8f0a0, 0.02); st.position.y = yy; g.add(st); } }
  if (o.coat) { const c = mk(2.15, 3.1, 1.12, o.coat, 0.08); c.position.y = 2.5; g.add(c); const fr = mk(0.5, 1.2, 0.1, o.shirt, 0.02); fr.position.set(0, 3.45, 0.58); g.add(fr); for (const a of arms) { const sl = mk(1.06, 1.75, 1.06, o.coat, 0.08); sl.position.y = -0.85; a.add(sl); } }
  if (o.sunflower) { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const p = mk(0.55, 0.32, 0.12, 0xffcf2a, 0.06); p.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, -0.25); p.rotation.z = a; head.add(p); } }
  g.userData = { legs, arms, head, face, o };
  return g;
}
function setFace(a, kind) { a.userData.face.material.map = faceTex(kind); a.userData.face.material.needsUpdate = true; }
function pose(a, p = {}) {
  const { legs, arms, head } = a.userData;
  const ph = p.walk;
  const amp = p.amp ?? 0.6;
  const s = ph !== undefined ? Math.sin(ph) : 0;
  legs[0].rotation.set(s * amp, 0, 0); legs[1].rotation.set(-s * amp, 0, 0);
  arms[0].rotation.set(-s * amp, 0, 0); arms[1].rotation.set(s * amp, 0, 0);
  if (p.sit) { legs[0].rotation.x = legs[1].rotation.x = -Math.PI / 2; }
  const armPose = (arm, mode, side, t) => {
    if (!mode) return;
    if (mode === 'up') { arm.rotation.set(0, 0, side * (2.6 + Math.sin((t || 0) * 10) * 0.25)); }
    if (mode === 'point') { arm.rotation.set(-Math.PI / 2 - 0.2, 0, side * 0.1); }
    if (mode === 'forward') { arm.rotation.set(-Math.PI / 2 + 0.25, 0, -side * 0.15); }
    if (mode === 'hold') { arm.rotation.set(-1.0, 0, -side * 0.35); }
    if (mode === 'hug') { arm.rotation.set(-1.25, 0, -side * 0.6); }
    if (mode === 'pour') { arm.rotation.set(-0.95, 0, side * 0.75); }
  };
  armPose(arms[0], p.armL, -1, p.t); armPose(arms[1], p.armR, 1, p.t);
  head.rotation.set(p.headX || 0, p.headY || 0, p.headZ || 0);
}

// characters
const HERO = { shirt: 0x5a6274, pants: 0x2c3346, skin: 0xc68e62, beanie: 0x1f2f5c, hoodie: true, straps: true, face: 'sad' };
const SIS = { shirt: 0xff8fc0, pants: 0xffd1e6, skin: 0xc68e62, hair: 'pigtails', hairColor: 0x2b1a10, short: true, face: 'laugh', dress: true };
const MOM = { shirt: 0xa8d0ea, pants: 0xa8d0ea, skin: 0xc68e62, hair: 'long', hairColor: 0x2b1a10, face: 'soft' };
const TEACHER = { shirt: 0x8e5a86, pants: 0x3c3c48, skin: 0xf0cfae, hair: 'bun', hairColor: 0x9b9ba0, glasses: true, face: 'angry' };
const KIDS = [
  { shirt: 0xe04848, pants: 0x2d3f7a, skin: 0xf2c9a0, hair: 'short', hairColor: 0xc8913c, short: true, face: 'laugh' },
  { shirt: 0x3fae5a, pants: 0x333340, skin: 0x8a5a3c, hair: 'short', hairColor: 0x1a120c, short: true, face: 'laugh' },
  { shirt: 0xf2c234, pants: 0x3a5aa0, skin: 0xf7dcc0, hair: 'long', hairColor: 0x7a4420, short: true, face: 'laugh' },
  { shirt: 0x4fa3e0, pants: 0x222228, skin: 0xb8835a, hair: 'short', hairColor: 0x221610, short: true, face: 'laugh' },
  { shirt: 0xee8a3a, pants: 0x4a3a30, skin: 0xeec49c, hair: 'long', hairColor: 0x3a2214, short: true, face: 'laugh' },
  { shirt: 0x9a6ad6, pants: 0x30304a, skin: 0xd9a77e, hair: 'short', hairColor: 0x2a1a10, short: true, face: 'laugh' },
];

// ------------------------------------------------------------ environment pieces
function newScene(bg, fog) {
  scene = new THREE.Scene();
  scene.background = bg;
  if (fog) scene.fog = new THREE.Fog(fog[0], fog[1], fog[2]);
}
function outdoorLights(sun = 0xfff1dc, sunI = 2.6, sky = 0xbfd8ff, ground = 0x6c8a5a, hemiI = 1.1, dir = V(30, 45, 20)) {
  scene.add(new THREE.HemisphereLight(sky, ground, hemiI));
  const d = new THREE.DirectionalLight(sun, sunI);
  d.position.copy(dir); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048);
  const c = d.shadow.camera; c.left = -40; c.right = 40; c.top = 40; c.bottom = -40; c.near = 1; c.far = 150;
  d.shadow.bias = -0.0006; d.shadow.normalBias = 0.02;
  scene.add(d); scene.add(d.target);
  return d;
}
function indoorLights(warm = 0xfff0dd, i = 1.6, hemi = 0.9, dir = V(-12, 20, 14)) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, hemi));
  const d = new THREE.DirectionalLight(warm, i);
  d.position.copy(dir); d.castShadow = true; d.shadow.mapSize.set(2048, 2048);
  const c = d.shadow.camera; c.left = -25; c.right = 25; c.top = 25; c.bottom = -25; c.far = 100;
  d.shadow.bias = -0.0006; d.shadow.normalBias = 0.02;
  scene.add(d);
  return d;
}
function ground(c = 0x6fae4f, size = 400) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat(c));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m); return m;
}
function road(z = 0, len = 400, along = 'x') {
  const g = new THREE.Group();
  const r = box(along === 'x' ? len : 12, 0.1, along === 'x' ? 12 : len, 0x4a4a50, 0); r.position.y = 0.05; g.add(r);
  for (let i = -len / 2; i < len / 2; i += 8) {
    const d = box(along === 'x' ? 3.5 : 0.35, 0.12, along === 'x' ? 0.35 : 3.5, 0xf0d24a, 0);
    d.position.set(along === 'x' ? i : 0, 0.06, along === 'x' ? 0 : i); g.add(d);
  }
  for (const s of [-1, 1]) {
    const sw = box(along === 'x' ? len : 5, 0.4, along === 'x' ? 5 : len, 0xbdbdb8, 0);
    sw.position.set(along === 'x' ? 0 : s * 8.5, 0.2, along === 'x' ? s * 8.5 : 0); g.add(sw);
  }
  if (along === 'x') g.position.z = z; else g.position.x = z;
  scene.add(g); return g;
}
function house(x, z, w, d, h, wall, roof, ry = 0, night = false) {
  const g = new THREE.Group();
  const b = box(w, h, d, wall, 0.05); b.position.y = h / 2; g.add(b);
  const rw = Math.hypot(w / 2 + 0.8, h * 0.45) + 0.2;
  for (const s of [-1, 1]) {
    const r = box(rw, 0.5, d + 1.2, roof, 0.08);
    r.position.set(s * w / 4, h + h * 0.22, 0); r.rotation.z = -s * Math.atan2(h * 0.45, w / 2 + 0.8); g.add(r);
  }
  const gable = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V(-w / 2, h, d / 2 + 0.01), V(w / 2, h, d / 2 + 0.01), V(0, h + h * 0.42, d / 2 + 0.01)]), mat(wall, { side: THREE.DoubleSide }));
  gable.geometry.computeVertexNormals(); g.add(gable);
  const door = box(w * 0.18, h * 0.5, 0.2, new THREE.Color(wall).multiplyScalar(0.5), 0.03); door.position.set(0, h * 0.25, d / 2); g.add(door);
  const winMat = night ? new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffd27a, emissiveIntensity: 1.4 }) : mat(0xa8d4f0, { roughness: 0.2 });
  for (const s of [-1, 1]) {
    const wd = box(w * 0.2, h * 0.25, 0.2, winMat, 0.02); wd.position.set(s * w * 0.3, h * 0.6, d / 2); g.add(wd);
    const fr = box(w * 0.24, h * 0.29, 0.12, 0xffffff, 0.02); fr.position.set(s * w * 0.3, h * 0.6, d / 2 - 0.03); g.add(fr);
  }
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const t = box(0.9 * s, 4 * s, 0.9 * s, 0x7a5232, 0.1); t.position.y = 2 * s; g.add(t);
  const c1 = box(4.5 * s, 3.2 * s, 4.5 * s, 0x4f9a46, 0.5 * s); c1.position.y = 5 * s; g.add(c1);
  const c2 = box(3.2 * s, 2.2 * s, 3.2 * s, 0x5bab50, 0.5 * s); c2.position.y = 7.2 * s; g.add(c2);
  g.position.set(x, 0, z); scene.add(g); return g;
}
function fenceRow(x0, x1, z, c = 0x8a6a4a, h = 3) {
  for (let x = x0; x < x1; x += 1.3) { const p = box(1.1, h, 0.3, c, 0.05); p.position.set(x, h / 2, z); scene.add(p); }
  const r = box(x1 - x0, 0.3, 0.2, c, 0); r.position.set((x0 + x1) / 2, h * 0.7, z + 0.2); scene.add(r);
}
function neighborhood(night = false, zFront = -16, zBack = 16, span = 140) {
  const walls = [0xe8dcc4, 0xc9d9ea, 0xefcfc0, 0xd3e4c8, 0xf0e2a8, 0xd8c8e0];
  const roofs = [0x8a3a30, 0x3e4a70, 0x5a3c28, 0x3c6a48, 0x555560];
  let i = 0;
  for (let x = -span / 2; x < span / 2; x += 16) {
    house(x, zFront, 11, 9, 7 + (i % 3), walls[i % walls.length], roofs[i % roofs.length], 0, night);
    tree(x + 8, zFront + 3, 0.8);
    if (zBack !== null) house(x + 6, zBack, 11, 9, 7 + ((i + 1) % 3), walls[(i + 2) % walls.length], roofs[(i + 1) % roofs.length], Math.PI, night);
    i++;
  }
}
function room(w, d, h, wall, floor, opts = {}) {
  const g = new THREE.Group();
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), opts.floorMat || mat(floor)); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; g.add(f);
  const back = box(w, h, 0.4, wall, 0); back.castShadow = false; back.position.set(0, h / 2, -d / 2); g.add(back);
  for (const s of [-1, 1]) { const sw = box(0.4, h, d, wall, 0); sw.castShadow = false; sw.position.set(s * w / 2, h / 2, 0); g.add(sw); }
  if (opts.front !== false) {
    if (opts.door !== undefined) {
      const dx = opts.door, dw = 5, dh = 9;
      const lw = dx - dw / 2 + w / 2, rw = w / 2 - (dx + dw / 2);
      const l = box(lw, h, 0.4, wall, 0); l.castShadow = false; l.position.set(-w / 2 + lw / 2, h / 2, d / 2); g.add(l);
      const r = box(rw, h, 0.4, wall, 0); r.castShadow = false; r.position.set(w / 2 - rw / 2, h / 2, d / 2); g.add(r);
      const top = box(dw, h - dh, 0.4, wall, 0); top.castShadow = false; top.position.set(dx, dh + (h - dh) / 2, d / 2); g.add(top);
      const fr = box(dw + 0.6, 0.4, 0.6, 0xffffff, 0.05); fr.position.set(dx, dh, d / 2); g.add(fr);
    } else { const fw = box(w, h, 0.4, wall, 0); fw.castShadow = false; fw.position.set(0, h / 2, d / 2); g.add(fw); }
  }
  const ceil = box(w, 0.4, d, 0xf4f2ee, 0, { emissive: 0xd8d4cc, emissiveIntensity: 0.55 }); ceil.position.set(0, h, 0); ceil.castShadow = false; g.add(ceil);
  const trim = box(w, 0.5, 0.5, new THREE.Color(wall).multiplyScalar(0.7), 0); trim.position.set(0, 0.25, -d / 2 + 0.3); g.add(trim);
  scene.add(g); return g;
}
function checkerTex(c1, c2, n = 16) {
  const t = canvasTex(512, 512, (g, w, h) => { const s = w / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? c1 : c2; g.fillRect(i * s, j * s, s, s); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(n / 8, n / 8); return t;
}
function plankTex(c1, c2) {
  const t = canvasTex(512, 512, (g, w, h) => { for (let j = 0; j < 16; j++) { g.fillStyle = j % 2 ? c1 : c2; g.fillRect(0, j * 32, w, 32); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, j * 32, w, 2); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
}
function windowOnWall(x, y, z, w, h, skyStops, ry = 0, light = 1.2) {
  const g = new THREE.Group();
  const fr = box(w + 0.5, h + 0.5, 0.3, 0xffffff, 0.04); g.add(fr);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: gradTex(skyStops) }));
  glass.position.z = 0.16; g.add(glass);
  const bar = box(0.15, h, 0.1, 0xffffff, 0); bar.position.z = 0.2; g.add(bar);
  const bar2 = box(w, 0.15, 0.1, 0xffffff, 0); bar2.position.z = 0.2; g.add(bar2);
  g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); return g;
}
function desk(x, z, ry = 0) {
  const g = new THREE.Group();
  const top = box(3.4, 0.25, 2.2, 0xcf9e62, 0.05); top.position.y = 3.0; g.add(top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(0.2, 3, 0.2, 0x55555c, 0.03); l.position.set(sx * 1.5, 1.5, sz * 0.9); g.add(l); }
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
function chair(x, z, ry = 0, c = 0x3a6ab0) {
  const g = new THREE.Group();
  const s = box(2.1, 0.25, 2, c, 0.05); s.position.y = 1.9; g.add(s);
  const b = box(2.1, 2.2, 0.25, c, 0.05); b.position.set(0, 3.0, -0.9); g.add(b);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(0.18, 1.9, 0.18, 0x55555c, 0.03); l.position.set(sx * 0.9, 0.95, sz * 0.85); g.add(l); }
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
function seat(av, x, z, ry = 0) { // avatar sitting on chair at x,z facing +z rotated
  av.position.set(x, 0, z); av.rotation.y = ry;
  pose(av, { sit: true });
  av.position.y = -0.05; // hips at 2 ~ chair seat 2.0
  // shift avatar forward so thighs lie on seat
  av.translateZ(0.2);
  scene.add(av); return av;
}
function bed(x, z, ry = 0, sheet = 0x5a72c0, frameC = 0x7a5232) {
  const g = new THREE.Group();
  const fr = box(5, 1.6, 9.5, frameC, 0.08); fr.position.y = 0.8; g.add(fr);
  const head = box(5, 4, 0.5, frameC, 0.08); head.position.set(0, 2, -4.75); g.add(head);
  const mt = box(4.7, 0.7, 9.2, 0xf0f0f4, 0.2); mt.position.y = 1.95; g.add(mt);
  const pil = box(3.2, 0.7, 1.6, 0xffffff, 0.3); pil.position.set(0, 2.6, -3.6); g.add(pil);
  const sh = box(4.9, 0.5, 6.0, sheet, 0.2); sh.position.set(0, 2.45, 1.4); g.add(sh);
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}

// textures loaded up front
const loader = new THREE.TextureLoader();
let drawingTex;
const ready = new Promise((res) => {
  drawingTex = loader.load('./drawing.png', () => res());
  drawingTex.colorSpace = THREE.SRGBColorSpace;
});

// ------------------------------------------------------------ camera animation
function camMove(t, from, to, lookFrom, lookTo, e = true) {
  const p = e ? ease(t / DUR) : clamp(t / DUR);
  camera.position.lerpVectors(from, to, p);
  const l = new THREE.Vector3().lerpVectors(lookFrom, lookTo || lookFrom, p);
  camera.lookAt(l);
}
const DAY_SKY = () => gradTex([[0, '#7fb4ec'], [0.55, '#c6dcf2'], [1, '#f2d9c0']]);
const MORNING_SKY = () => gradTex([[0, '#8ab2e6'], [0.5, '#e8c9c0'], [1, '#ffcf9a']]);
const DUSK_SKY = () => gradTex([[0, '#2b3566'], [0.5, '#8c6a9a'], [1, '#f2a46e']]);

// ------------------------------------------------------------ scenes
function schoolBuilding(x, z, sign = 'TOWN HIGH SCHOOL', wall = 0xb85a44, w = 40, h = 14, hh = 8, mm = 0) {
  const g = new THREE.Group();
  const b = box(w, h, 14, wall, 0.1); b.position.y = h / 2; g.add(b);
  const cap = box(w + 1, 1, 15, 0x6a6a74, 0.1); cap.position.y = h + 0.5; g.add(cap);
  const tower = box(10, 8, 10, wall, 0.1); tower.position.set(0, h + 4, 0); g.add(tower);
  const troof = box(11, 1, 11, 0x6a6a74, 0.1); troof.position.set(0, h + 8.5, 0); g.add(troof);
  const ck = clock(hh, mm, 2.8); ck.position.set(0, h + 4, 5.06); g.add(ck);
  const s = plane(18, 2.6, textTex(sign, { bg: '#f6f0dc', fg: '#9a3a2a', size: 150, h: 220, w: 1500 })); s.position.set(0, h - 2.5, 7.06); g.add(s);
  const door = box(7, 7, 0.5, 0x4a3022, 0.05); door.position.set(0, 3.5, 7); g.add(door);
  const dl = box(0.2, 7, 0.6, 0x2a1a12, 0); dl.position.set(0, 3.5, 7.05); g.add(dl);
  for (const sx of [-15, -8, 8, 15]) for (const y of [4.5, 9.5]) {
    const wd = box(3.6, 3, 0.4, 0xa8d4f0, 0.04, { roughness: 0.2 }); wd.position.set(sx, y, 7); g.add(wd);
    const fr = box(4.1, 3.5, 0.3, 0xf6f6f6, 0.04); fr.position.set(sx, y, 6.95); g.add(fr);
  }
  g.position.set(x, 0, z); scene.add(g); return g;
}

const S = {};

S.school = () => {
  newScene(DAY_SKY(), [0xdfe8f0, 60, 160]);
  outdoorLights(0xfff1dc, 2.6, 0xbfd8ff, 0x6c8a5a, 1.1, V(-30, 45, 30));
  ground();
  schoolBuilding(0, -20);
  const path = box(9, 0.12, 40, 0xc4c2bc, 0); path.position.set(0, 0.06, 0); scene.add(path);
  for (const x of [-26, 26, -38, 38]) tree(x, -6, 1.1);
  road(24);
  const kids = [];
  const starts = [[-14, 14, 0.0], [12, 16, 0.3], [-6, 22, 0.6], [6, 20, 0.15], [-2, 26, 0.9], [16, 8, 0.5]];
  starts.forEach(([x, z, d], i) => { const a = avatar(KIDS[i]); a.userData.start = V(x, 0, z); a.userData.delay = d; scene.add(a); kids.push(a); });
  return (t) => {
    kids.forEach((a, i) => {
      const p = clamp((t - a.userData.delay) / 2.6);
      const s = a.userData.start, e = V(lerp(-2, 2, i / 5), 0, -12.5);
      a.position.lerpVectors(s, e, p);
      a.lookAt(e.x, 0, e.z); a.visible = p < 0.999;
      pose(a, { walk: t * 11 + i, amp: 0.8 });
    });
    camMove(t, V(5, 6, 46), V(3, 7.5, 38), V(0, 7, -10), V(0, 8, -14));
  };
};

S.hall = () => {
  newScene(new THREE.Color(0x222222));
  indoorLights(0xfff6e8, 1.4, 1.0, V(10, 20, 20));
  room(26, 60, 13, 0xe6e0cc, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#cfcac0', '#b2ad a2'.replace(' ', ''), 30), roughness: 0.4 }) });
  for (const s of [-1, 1]) for (let z = -28; z < 28; z += 2.2) {
    const l = box(0.9, 8, 2.1, 0x3d6fc2, 0.05); l.position.set(s * 12.5, 4, z); scene.add(l);
    const v = box(0.1, 0.3, 1.2, 0x2c5296, 0); v.position.set(s * 12.0, 7, z); scene.add(v);
  }
  const ck = clock(8, 23, 1.8); ck.position.set(0, 10, -29.7); scene.add(ck);
  const pt = new THREE.PointLight(0xffffff, 60, 40); pt.position.set(0, 12, 0); scene.add(pt);
  const hero = avatar(HERO); scene.add(hero);
  return (t) => {
    hero.position.set(0, 0, lerp(-22, -6, t / DUR)); hero.rotation.y = 0;
    pose(hero, { walk: t * 5, amp: 0.35, headX: 0.15 });
    camMove(t, V(1.5, 3.4, 6), V(1.0, 3.6, 4), V(0, 5, -20), V(0, 5, -14));
  };
};

function classroomSet(boardText = true, night = false, clk = [8, 25]) {
  newScene(new THREE.Color(0x222222));
  if (night) { scene.add(new THREE.HemisphereLight(0x5060a0, 0x202030, 0.5)); }
  else indoorLights(0xfff0dd, 1.6, 1.0, V(-14, 22, 10));
  room(40, 40, 16, 0xeadcb8, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#b0794a', '#a06c40'), roughness: 0.7 }) });
  const board = plane(20, 7, canvasTex(1600, 560, (g, w, h) => {
    g.fillStyle = '#6a4a2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f5a3c'; g.fillRect(20, 20, w - 40, h - 40);
    g.fillStyle = '#eceadf'; g.font = '64px "Comic Relief", "Comic Sans MS", sans-serif';
    const B = { true: ['Tardies this week:', 'Jayden  ||||', 'Everyone else   0'], tardy: ['Tardies this week:', 'Jayden  ||||', 'Everyone else   0'],
      zero: ['Tardies this week:', '0'], quote: ['Some people are late', "because they're carrying more."], ontime: ['Tardies this week:', 'Jayden:  ON TIME'], career: ['CAREER DAY', 'What do you want to be?'] }[boardText] || [];
    B.forEach((ln, i) => g.fillText(ln, 80, 140 + i * 110));
  }));
  board.position.set(0, 9, -19.75); scene.add(board);
  const ck = clock(clk[0], clk[1], 1.5); ck.position.set(14, 12.5, -19.75); scene.add(ck);
  const sky = night ? [[0, '#141a3a'], [1, '#2a3060']] : [[0, '#9cc6f0'], [1, '#e8f2fa']];
  windowOnWall(-19.75, 9, -4, 8, 6, sky, Math.PI / 2);
  windowOnWall(-19.75, 9, 8, 8, 6, sky, Math.PI / 2);
  const kids = [];
  const spots = [[-7, 0], [0, 0], [7, 0], [-7, 9], [0, 9], [7, 9]];
  spots.forEach(([x, z], i) => {
    desk(x, z - 2.2);
    chair(x, z + 0.6, Math.PI);
    let a;
    if (i === 5) a = avatar(HERO); else a = avatar(KIDS[i]);
    seat(a, x, z + 0.4, Math.PI);
    a.rotation.y = Math.PI; // face the board (-z)
    kids.push(a);
  });
  return kids;
}

S.teacher = () => {
  const kids = classroomSet();
  const tch = avatar(TEACHER); tch.position.set(4, 0, -13); tch.rotation.y = 0.3; scene.add(tch);
  return (t) => {
    pose(tch, { armR: 'point', t, headX: Math.sin(t * 8) * 0.05 });
    camMove(t, V(1.8, 5.6, -5.0), V(2.6, 5.5, -6.8), V(4, 4.6, -13), V(4, 4.7, -13));
  };
};

S.laugh = () => {
  const kids = classroomSet();
  // turn kids to face back of room toward hero (they look back/laugh) -> face camera
  return (t) => {
    kids.forEach((a, i) => { if (i < 5) { a.userData.head.rotation.z = Math.sin(t * 14 + i) * 0.08; a.userData.head.position.y = 4.7 + Math.abs(Math.sin(t * 14 + i)) * 0.12; } });
    camMove(t, V(-7, 11, -16), V(7, 11, -16), V(-3, 3.5, 6), V(3, 3.5, 6));
  };
};

S.lazy = () => {
  const kids = classroomSet();
  const hero = kids[5];
  setFace(hero, 'sad');
  return (t) => {
    hero.userData.head.rotation.x = 0.18;
    camMove(t, V(7.6, 6.4, 2.6), V(7.4, 6.1, 4.0), V(7, 4.6, 9.4), V(7, 4.7, 9.4));
  };
};

function bedroomSet(night) {
  newScene(new THREE.Color(0x000000));
  if (night) {
    scene.add(new THREE.HemisphereLight(0x6a7ac0, 0x2a2a3a, 1.1));
    const m = new THREE.DirectionalLight(0x9ab0ff, 0.8); m.position.set(8, 14, 10); m.castShadow = true; m.shadow.mapSize.set(1024, 1024); scene.add(m);
  } else indoorLights(0xfff2e0, 1.3, 0.8, V(12, 18, 12));
  room(30, 30, 14, night ? 0x3c4a7a : 0xbfc8d6, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#8a6444', '#7c5a3c'), roughness: 0.8 }) });
  windowOnWall(6, 8, -14.75, 7, 6, night ? [[0, '#1a2050'], [0.7, '#6a4a7a'], [1, '#e89a70']] : [[0, '#a8c4e0'], [1, '#e0e6ec']]);
  const b = bed(-5, -9.5, 0, night ? 0x4a5ea8 : 0xc6a8c8);
  const ns = box(3.5, 3.2, 3.2, 0x8a6040, 0.08); ns.position.set(-0.4, 1.6, -12.6); scene.add(ns);
  return { b, ns };
}

S.dark = () => {
  bedroomSet(true);
  return (t) => camMove(t, V(4, 7, 8), V(3, 7, 5), V(-3, 3, -10), V(-4, 3, -10));
};

S.alarm = () => {
  bedroomSet(true);
  const hero = avatar({ ...HERO, face: 'sleep' }); hero.rotation.x = -Math.PI / 2; hero.position.set(-5, 2.8, -7.8);
  scene.add(hero);
  // cover body with blanket again (thick)
  const bl = box(4.9, 1.4, 5.0, 0x4a5ea8, 0.3); bl.position.set(-5, 3.0, -9.6); scene.add(bl);
  const ac = box(1.8, 1.2, 1.0, 0x222226, 0.15); ac.position.set(-0.4, 3.8, -12.2); scene.add(ac);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), new THREE.MeshBasicMaterial({ map: textTex('6:00', { bg: '#120808', fg: '#ff3b3b', size: 170, w: 512, h: 256 }) }));
  scr.position.set(-0.4, 3.8, -11.69); scene.add(scr);
  const glow = new THREE.PointLight(0xff3030, 6, 8); glow.position.set(-0.4, 4, -11); scene.add(glow);
  return (t) => {
    const on = Math.floor(t * 3 + 0.5) % 2 === 0 || t < 0.6; scr.visible = on; glow.intensity = on ? 8 : 0;
    camMove(t, V(3.5, 6.2, -3.5), V(3.0, 6.4, -2.0), V(-1.0, 3.6, -11.5), V(-2.5, 3.4, -10.5));
  };
};

S.kitchen = () => {
  newScene(new THREE.Color(0x000000));
  indoorLights(0xffd9a8, 1.8, 0.9, V(-16, 16, 6));
  room(34, 30, 14, 0xf4e4c0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ddd0', '#c9bfae', 24), roughness: 0.5 }) });
  windowOnWall(-8, 8, -14.75, 8, 5, [[0, '#f6b07a'], [0.6, '#ffd8a0'], [1, '#fff0c8']]);
  const ck = clock(6, 45, 1.2); ck.position.set(2, 11, -14.75); scene.add(ck);
  const fridge = box(5, 11, 4, 0xe9eef2, 0.2); fridge.position.set(12, 5.5, -12); scene.add(fridge);
  const counter = box(9, 3.4, 4.5, 0xa66e44, 0.05); counter.position.set(3.5, 1.7, -2); scene.add(counter);
  const ctop = box(9.4, 0.35, 4.9, 0x7a7a84, 0.05); ctop.position.set(3.5, 3.55, -2); scene.add(ctop);
  const table = box(5, 0.3, 4.0, 0xd2a066, 0.05); table.position.set(-4.5, 3.0, -4); scene.add(table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(0.3, 3, 0.3, 0x9a7044, 0.03); l.position.set(-4.5 + sx * 2.1, 1.5, -4 + sz * 1.6); scene.add(l); }
  chair(-4.5, -6.6, 0, 0xff8fc0);
  const sis = avatar(SIS); sis.scale.setScalar(0.72); sis.position.set(-4.5, 2.5 - 2 * 0.72, -6.4); scene.add(sis);
  const bowl1 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xffffff)); bowl1.position.set(-4.5, 3.15 + 0.56, -4.6); bowl1.scale.setScalar(0.7);  scene.add(bowl1);
  const hero = avatar({ ...HERO, face: 'neutral' }); hero.position.set(1.8, 0, -4.9); scene.add(hero);
  const bowl2 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xffffff));  scene.add(bowl2);
  const cbox = box(1.6, 2.4, 0.7, 0xf0a030, 0.05);
  const lbl = plane(1.4, 1.0, textTex("O's", { bg: '#f6d860', fg: '#a3401a', size: 160, w: 512, h: 360 })); lbl.position.z = 0.36; cbox.add(lbl);
  scene.add(cbox);
  const bits = [];
  for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.05, 6, 10), mat(0xf2c04a)); scene.add(b); bits.push(b); }
  return (t) => {
    pose(hero, { armR: 'pour', headX: 0.3, headY: 0.5 });
    pose(sis, { sit: true, armR: 'up', t });
    sis.userData.head.rotation.z = Math.sin(t * 9) * 0.1;
    const tip = V(4.2, 5.6, -3.2);
    cbox.position.copy(tip); cbox.rotation.set(0, 0, 2.1);
    bowl2.position.set(tip.x + 0.4, 3.72 + 0.8, tip.z + 0.1);
    bits.forEach((b, i) => { const ft = ((t * 1.6 + i / 10) % 1); b.position.set(tip.x + 0.5 + Math.sin(i * 7) * 0.15, lerp(tip.y - 0.9, 4.3, ft), tip.z + 0.1 + Math.cos(i * 3) * 0.15); });
    camMove(t, V(0, 6.4, 12), V(0.6, 6.2, 10), V(0.2, 4.6, -4), V(0.8, 4.6, -4));
  };
};

function streetSet(night = false, sky = MORNING_SKY) {
  newScene(sky(), [night ? 0x3a3a60 : 0xf4d8c0, 50, 150]);
  if (night) outdoorLights(0xffb08a, 1.4, 0x7a6aa0, 0x3a3a4a, 0.8, V(-40, 20, -30));
  else outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(-40, 35, 25));
  ground(0x6aa64c);
  road(0);
  neighborhood(night, -20, 20, 260);
}

S.walk1 = () => {
  streetSet();
  const hero = avatar({ ...HERO, face: 'neutral' }); scene.add(hero);
  const sis = avatar(SIS); sis.scale.setScalar(0.72); scene.add(sis);
  const pack = box(1.1, 1.4, 0.6, 0xff77b5, 0.2); scene.add(pack);
  return (t) => {
    const x = t * 5;
    hero.position.set(x + 1.6, 0.4, 8.5); hero.rotation.y = Math.PI / 2;
    sis.position.set(x + 1.6, 0.4, 5.9); sis.rotation.y = Math.PI / 2;
    pose(hero, { walk: t * 7, amp: 0.5, armR: 'hold' });
    pose(sis, { walk: t * 9, amp: 0.6, armL: 'hold' });
    pack.position.set(x + 1.6, 2.4, 10.3);
    camMove(t, V(x + 14, 4.5, 2.0), V(x + 13, 4.8, 1.5), V(x + 1, 3.6, 7.4), V(x + 1.5, 3.6, 7.4), false);
  };
};
S.walk2 = () => {
  streetSet();
  const hero = avatar({ ...HERO, face: 'neutral' }); scene.add(hero);
  const sis = avatar(SIS); sis.scale.setScalar(0.72); scene.add(sis);
  return (t) => {
    const x = 20 + t * 5;
    hero.position.set(x, 0.4, 8.5); hero.rotation.y = Math.PI / 2;
    sis.position.set(x, 0.4, 6.5); sis.rotation.y = Math.PI / 2;
    pose(hero, { walk: t * 7, amp: 0.5, armR: 'hold' });
    pose(sis, { walk: t * 9, amp: 0.6, armL: 'hold' });
    camMove(t, V(x - 2, 4.5, -6), V(x - 1, 4.2, -6), V(x, 3, 8), V(x, 3, 8), false);
  };
};

S.gate = () => {
  newScene(MORNING_SKY(), [0xf4d8c0, 50, 150]);
  outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(30, 35, -25));
  ground(0x6aa64c);
  schoolBuilding(0, -26, 'SUNNY ELEMENTARY', 0xf0c860, 34, 10);
  fenceRow(-40, -4, -6, 0x5a5a66, 3.2); fenceRow(4, 40, -6, 0x5a5a66, 3.2);
  road(14);
  for (let i = 0; i < 8; i++) house(-60 + i * 16, 30, 11, 9, 7 + (i % 3), [0xe8dcc4, 0xc9d9ea, 0xefcfc0, 0xd3e4c8][i % 4], [0x8a3a30, 0x3e4a70, 0x5a3c28][i % 3], Math.PI);
  const hero = avatar({ ...HERO, face: 'soft' }); hero.position.set(2.2, 0, -3); scene.add(hero);
  const sis = avatar(SIS); sis.scale.setScalar(0.72); scene.add(sis);
  return (t) => {
    const p = clamp((t - 0.2) / (DUR - 0.2));
    sis.position.set(lerp(0, -1.0, p), 0, lerp(-4, -9.5, p)); sis.rotation.y = Math.PI;
    pose(sis, { walk: t * 9, amp: 0.6, armR: 'up', t });
    sis.userData.head.rotation.y = 0;
    hero.rotation.y = Math.PI; pose(hero, { armR: 'up', t: t * 0.5 });
    camMove(t, V(-4, 5.4, -17.5), V(-3.5, 5.1, -16.5), V(0.5, 3.6, -4), V(0.3, 3.6, -5));
  };
};

S.run = () => {
  streetSet();
  const hero = avatar({ ...HERO, face: 'sad' }); scene.add(hero);
  return (t) => {
    const x = 60 - t * 13;
    hero.position.set(x, 0.4, 9); hero.rotation.y = -Math.PI / 2;
    pose(hero, { walk: t * 16, amp: 1.0, headX: 0.1 });
    camMove(t, V(x - 9, 3.2, 14), V(x - 8, 3.0, 13), V(x, 3.4, 9), V(x, 3.4, 9), false);
  };
};

S.momroom = () => {
  bedroomSet(false);
  const fr = box(1.6, 2.0, 0.25, 0xc49a5a, 0.05); fr.position.set(-0.4, 4.3, -12.9); fr.rotation.x = -0.15; scene.add(fr);
  const pic = plane(1.3, 1.65, canvasTex(260, 330, (g, w, h) => {
    g.fillStyle = '#cfe6f5'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#a8d0ea'; g.fillRect(70, 210, 120, 120);
    g.fillStyle = '#2b1a10'; g.fillRect(70, 90, 120, 150);
    g.fillStyle = '#c68e62'; g.fillRect(80, 100, 100, 100);
    g.fillStyle = '#2b1a10'; g.fillRect(75, 88, 110, 26);
    g.fillStyle = '#111'; g.fillRect(105, 135, 10, 18); g.fillRect(145, 135, 10, 18);
    g.strokeStyle = '#111'; g.lineWidth = 5; g.beginPath(); g.arc(130, 160, 20, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  }));
  pic.position.set(-0.4, 4.3, -12.76); pic.rotation.x = -0.15; scene.add(pic);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.9, 20), mat(0xffffff)); mug.position.set(0.6, 3.65, -12.0); mug.castShadow = true; scene.add(mug);
  return (t) => camMove(t, V(4, 6.5, 2), V(2, 5.5, -3), V(-3, 3, -12), V(-1, 4, -12.5));
};

function hospitalSet() {
  newScene(new THREE.Color(0));
  indoorLights(0xf4f8ff, 1.5, 1.0, V(-14, 18, 10));
  room(30, 30, 14, 0xbfe0da, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ecea', '#d4dcda', 24), roughness: 0.35 }) });
  windowOnWall(-6, 8.5, -14.75, 8, 6, [[0, '#9ab8e0'], [1, '#f2d0b0']]);
  bed(-3, -8, 0, 0x9cc6e6, 0xb0b6c0);
  const mom = avatar(MOM); mom.rotation.x = -Math.PI / 2 + 0.55; mom.position.set(-3, 2.6, -4.6); scene.add(mom);
  const prop = box(3.4, 1.0, 2.6, 0xffffff, 0.4); prop.position.set(-3, 3.6, -9.6); prop.rotation.x = 0.9; scene.add(prop);
  const blanket = box(4.9, 1.4, 6.2, 0x9cc6e6, 0.3); blanket.position.set(-3, 3.0, -6.6); scene.add(blanket);
  const pole = box(0.18, 10, 0.18, 0xb0b0b8, 0.02); pole.position.set(3, 5, -12); scene.add(pole);
  const bag = box(1.0, 1.4, 0.4, 0xdff0fa, 0.2, { transparent: true, opacity: 0.85 }); bag.position.set(3, 9.2, -12); scene.add(bag);
  const mon = box(3.4, 2.4, 0.6, 0x2a2e34, 0.08); mon.position.set(5.5, 7.5, -14.2); scene.add(mon);
  const mtex = canvasTex(512, 320, () => {});
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.0), new THREE.MeshBasicMaterial({ map: mtex })); screen.position.set(5.5, 7.5, -13.88); scene.add(screen);
  const fl = new THREE.Group();
  [[0xff7aa8, 0], [0xffd24a, 1], [0xff9a5a, 2]].forEach(([c, i]) => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), mat(c)); f.position.set(-0.4 + i * 0.4, 5.2 + (i % 2) * 0.3, 0); fl.add(f); });
  const vase = box(0.8, 1.2, 0.8, 0x9ad0e8, 0.15); vase.position.set(0, 4.2, 0); fl.add(vase);
  const tbl = box(3, 0.3, 2.4, 0xd8d8de, 0.05); tbl.position.set(0, 3.5, 0); fl.add(tbl);
  const tl = box(0.25, 3.5, 0.25, 0xa0a0a8, 0.02); tl.position.set(0, 1.75, 0); fl.add(tl);
  fl.position.set(-10, 0, -11); scene.add(fl);
  const drawMon = (t) => {
    const g = mtex.image.getContext('2d'); g.fillStyle = '#061810'; g.fillRect(0, 0, 512, 320);
    g.strokeStyle = '#4dff88'; g.lineWidth = 6; g.beginPath();
    for (let x = 0; x <= 512; x += 4) { const u = (x / 512 + t * 0.7) % 1; let v = 0; if (u > 0.45 && u < 0.48) v = -90; else if (u > 0.48 && u < 0.51) v = 60; g.lineTo(x, 160 + v); }
    g.stroke(); g.fillStyle = '#4dff88'; g.font = 'bold 48px sans-serif'; g.fillText('72', 420, 60); mtex.needsUpdate = true;
  };
  return { mom, drawMon };
}

S.hospital = () => {
  const { mom, drawMon } = hospitalSet();
  return (t) => { drawMon(t); camMove(t, V(10, 9, 10), V(8, 8, 6), V(-3, 3.5, -9), V(-3, 3.5, -10)); };
};

S.bedside = () => {
  const { mom, drawMon } = hospitalSet();
  chair(4, -6, -Math.PI / 2 - 0.3, 0x7a8aa8);
  const hero = avatar({ ...HERO, face: 'soft' }); seat(hero, 4, -6, -Math.PI / 2 - 0.3);
  return (t) => {
    drawMon(t);
    pose(hero, { sit: true, armL: 'hold', armR: 'hold', headY: 0.1 });
    mom.userData.head.rotation.y = 0.3;
    camMove(t, V(8.5, 6.5, 2.5), V(7.5, 6.2, 0.8), V(0.5, 4.2, -8), V(0.5, 4.2, -8));
  };
};

S.worry = () => {
  const { mom, drawMon } = hospitalSet();
  chair(4, -6, -Math.PI / 2 - 0.3, 0x7a8aa8);
  const hero = avatar({ ...HERO, face: 'sad' }); seat(hero, 4, -6, -Math.PI / 2 - 0.3);
  return (t) => {
    drawMon(t);
    pose(hero, { sit: true, headX: 0.12 });
    const hp = new THREE.Vector3(); hero.userData.head.getWorldPosition(hp);
    const dir = new THREE.Vector3(Math.sin(-Math.PI / 2 - 0.3), 0, Math.cos(-Math.PI / 2 - 0.3));
    const from = hp.clone().add(dir.clone().multiplyScalar(4.8)).add(V(0, 2.6, 1.2));
    const to = hp.clone().add(dir.clone().multiplyScalar(4.0)).add(V(0, 2.0, 1.0));
    camMove(t, from, to, hp, hp);
  };
};

S.excuse = () => {
  const kids = classroomSet();
  const hero = kids[5];
  const tch = avatar(TEACHER); tch.position.set(6.2, 0, 4.0); tch.rotation.y = 0; scene.add(tch);
  const slip = plane(1.4, 0.9, textTex('DETENTION', { bg: '#ffb5c6', fg: '#a02848', size: 120, w: 800, h: 500 }));
  scene.add(slip);
  return (t) => {
    pose(tch, { armR: 'forward', headX: 0.35 });
    scene.updateMatrixWorld(); const hp = new THREE.Vector3(); tch.userData.arms[1].localToWorld(hp.set(0, -1.9, 0)); slip.position.copy(hp); slip.position.y += 0.05; slip.rotation.set(-Math.PI / 2 + 0.3, 0, 0);
    camMove(t, V(12.5, 7.2, 16), V(11.5, 6.8, 14.5), V(5.8, 4.8, 5), V(5.8, 4.8, 5));
  };
};

S.noma = () => {
  const kids = classroomSet();
  const hero = kids[5]; setFace(hero, 'sad');
  return (t) => {
    hero.userData.head.rotation.x = -0.05;
    camMove(t, V(7.2, 5.9, 4.4), V(7.1, 5.8, 5.2), V(7, 4.9, 9.4), V(7, 4.9, 9.4));
  };
};

S.backpack = () => {
  newScene(new THREE.Color(0x1a1a1e));
  indoorLights(0xfff0dd, 1.6, 0.9, V(-6, 20, 8));
  const deskTop = box(20, 1, 14, 0xcf9e62, 0.1); deskTop.position.y = -0.5; scene.add(deskTop);
  const bp = new THREE.Group();
  const body = box(6, 2.2, 7.5, 0x30364a, 0.6); body.position.y = 1.1; bp.add(body);
  const inside = box(5.0, 0.3, 6.5, 0x15171f, 0.1); inside.position.y = 2.15; bp.add(inside);
  const flap = box(6, 0.4, 3.5, 0x2a3042, 0.3); flap.position.set(0, 2.4, -4.6); flap.rotation.x = -0.5; bp.add(flap);
  const zip = box(6.1, 0.2, 0.3, 0xb0b0b8, 0.05); zip.position.set(0, 2.25, 3.3); bp.add(zip);
  scene.add(bp);
  const paper = plane(3.2, 3.6, drawingTex); paper.rotation.x = -Math.PI / 2; scene.add(paper);
  const book = box(4, 0.5, 5.2, 0x3a7ac0, 0.08); book.position.set(-0.4, 2.4, 0.4); book.rotation.y = 0.2; scene.add(book);
  return (t) => {
    const p = ease((t - 0.4) / (DUR - 0.4));
    paper.position.set(0.5, lerp(2.5, 3.4, p), lerp(0.5, 3.0, p)); paper.rotation.set(-Math.PI / 2 + p * 0.4, 0, -0.15 + p * 0.1);
    camMove(t, V(0, 14, 9), V(0, 11, 7), V(0, 1.5, 0.5), V(0.3, 2.5, 2));
  };
};

S.drawing = () => {
  newScene(new THREE.Color(0x15151a));
  indoorLights(0xfff0dd, 1.6, 1.0, V(-4, 10, 10));
  const paper = plane(8.8, 10, drawingTex); paper.position.set(0, 0, 0); paper.castShadow = true; scene.add(paper);
  const deskTop = box(30, 1, 20, 0xb88a56, 0.1); deskTop.position.set(0, -6, -2); deskTop.rotation.x = 0; scene.add(deskTop);
  return (t) => {
    paper.rotation.set(-0.1, Math.sin(t) * 0.04, 0.03);
    camMove(t, V(0, 0, 15), V(0, -0.3, 11.5), V(0, 0, 0), V(0, -0.2, 0));
  };
};

S.finale = () => {
  streetSet(true, DUSK_SKY);
  const hero = avatar({ ...HERO, face: 'sad' }); scene.add(hero);
  const lamp = (x, z) => { const p = box(0.4, 10, 0.4, 0x333338, 0.05); p.position.set(x, 5, z); scene.add(p); const h = box(1.4, 0.5, 1.4, 0xfff2c0, 0.1, { emissive: 0xffe0a0, emissiveIntensity: 2 }); h.position.set(x, 10, z); scene.add(h); const l = new THREE.PointLight(0xffd8a0, 40, 18); l.position.set(x, 9.5, z); scene.add(l); };
  for (let x = -40; x <= 40; x += 16) lamp(x, 12.5);
  return (t) => {
    const x = -t * 2.2;
    hero.position.set(x, 0.4, 9); hero.rotation.y = Math.PI;
    hero.rotation.y = -Math.PI / 2 - 0.0;
    pose(hero, { walk: t * 5, amp: 0.35, headX: 0.15 });
    camMove(t, V(5, 3.2, -1), V(3, 8.5, -7), V(x, 4, 9), V(x - 1, 5, 9), true);
  };
};


S.pfp = () => {
  streetSet(true, DUSK_SKY);
  const lampAt = (x, z) => { const l = new THREE.PointLight(0xffd8a0, 40, 18); l.position.set(x, 9.5, z); scene.add(l); };
  lampAt(-6, 12.5);
  const fill = new THREE.DirectionalLight(0xfff0e6, 1.3); fill.position.set(6, 8, -4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x9ab0ff, 1.2); rim.position.set(-6, 8, 20); scene.add(rim);
  const hero = avatar({ ...HERO, face: 'cry' }); hero.position.set(0, 0.4, 9); hero.rotation.y = Math.PI + 0.35; scene.add(hero);
  return (t) => {
    pose(hero, { headX: 0.08, headY: 0.05 });
    camera.position.set(-0.9, 5.5, 3.6); camera.lookAt(-0.25, 4.65, 9);
  };
};


function hospitalBldg(x, z, ry) {
  const g = new THREE.Group();
  const b = box(26, 16, 14, 0xf0f2f4, 0.1); b.position.y = 8; g.add(b);
  const wing = box(12, 10, 12, 0xe4e8ec, 0.1); wing.position.set(-17, 5, 1); g.add(wing);
  const cap = box(27, 0.8, 15, 0x9aa4ae, 0.1); cap.position.y = 16.4; g.add(cap);
  for (const y of [4, 8, 12]) for (let wx = -10; wx <= 10; wx += 4) {
    const w = box(2.6, 2.2, 0.3, 0x9ccbea, 0.04, { roughness: 0.2 }); w.position.set(wx, y + 0.5, 7.05); g.add(w);
  }
  const s = plane(14, 2.2, textTex('TOWN HOSPITAL', { bg: '#ffffff', fg: '#d22d3a', size: 150, w: 1500, h: 240 })); s.position.set(0, 14.6, 7.08); g.add(s);
  const c1 = box(6, 0.5, 2, 0xe03040, 0.1); c1.position.set(4, 17.1, 0); g.add(c1);
  const c2 = box(2, 0.5, 6, 0xe03040, 0.1); c2.position.set(4, 17.1, 0); g.add(c2);
  const pad = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), mat(0x8a929a)); pad.rotation.x = -Math.PI / 2; pad.position.set(4, 16.85, 0); g.add(pad);
  const canopy = box(8, 0.5, 4, 0xd22d3a, 0.1); canopy.position.set(0, 4.5, 9); g.add(canopy);
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
S.town = () => {
  newScene(gradTex([[0, '#6f8fd0'], [0.5, '#e9b8a0'], [1, '#ffd29a']]), [0xf2c8a8, 140, 320]);
  outdoorLights(0xffd8a8, 2.8, 0xcadcf0, 0x6c8a5a, 1.0, V(-60, 40, 30));
  ground(0x68a84a, 600);
  road(0, 400, 'x'); road(0, 400, 'z');
  schoolBuilding(-28, -19, 'TOWN HIGH SCHOOL', 0xb85a44, 36, 13);
  schoolBuilding(30, -19, 'SUNNY ELEMENTARY', 0xf0c860, 28, 9);
  hospitalBldg(36, 26, 0);
  const walls = [0xe8dcc4, 0xc9d9ea, 0xefcfc0, 0xd3e4c8, 0xf0e2a8, 0xd8c8e0];
  const roofs = [0x8a3a30, 0x3e4a70, 0x5a3c28, 0x3c6a48, 0x555560];
  let i = 0;
  for (let x = -62; x <= -12; x += 15) { house(x, 19, 10, 9, 7 + (i % 3), walls[i % 6], roofs[i % 5], Math.PI); i++; }
  for (let z = 34; z <= 80; z += 15) { house(-14, z, 10, 9, 7 + (i % 3), walls[i % 6], roofs[i % 5], Math.PI / 2); house(14, z + 6, 10, 9, 7 + (i % 3), walls[(i + 3) % 6], roofs[(i + 2) % 5], -Math.PI / 2); i++; }
  for (let z = -40; z >= -90; z -= 15) { house(-14, z, 10, 9, 7 + (i % 3), walls[i % 6], roofs[i % 5], Math.PI / 2); house(14, z, 10, 9, 7 + (i % 3), walls[(i + 3) % 6], roofs[(i + 2) % 5], -Math.PI / 2); i++; }
  for (let x = 60; x <= 110; x += 15) { house(x, 19, 10, 9, 7 + (i % 3), walls[i % 6], roofs[i % 5], Math.PI); house(x, -19, 10, 9, 7 + (i % 3), walls[(i + 2) % 6], roofs[(i + 1) % 5], 0); i++; }
  for (let x = -70; x >= -110; x -= 15) { house(x, -19, 10, 9, 7, walls[i % 6], roofs[i % 5], 0); i++; }
  const rnd = (n) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
  for (let k = 0; k < 70; k++) {
    const x = (rnd(k) - 0.5) * 220, z = (rnd(k + 100) - 0.5) * 220;
    if (Math.abs(x) < 16 || Math.abs(z) < 14) continue;
    if (x > 10 && x < 56 && z > 8 && z < 40) continue;
    if (Math.abs(z + 19) < 12 && Math.abs(x) < 50) continue;
    if (Math.abs(x) < 22 && (z > 26 || z < -32)) continue;
    tree(x, z, 0.7 + rnd(k + 7) * 0.5);
  }
  // bench + Mr. Ruiz, Jayden + Lily on Maple Street
  const bench = box(4, 0.4, 1.4, 0x8a5a34, 0.1); bench.position.set(9, 2.3, 10.2); scene.add(bench);
  const ruiz = avatar({ shirt: 0x7a5236, pants: 0x4a4a52, skin: 0xb98a62, hair: 'short', hairColor: 0xd0d0d0, face: 'smile' });
  seat(ruiz, 9, 10.3, Math.PI); ruiz.position.y = 0.4; scene.add(ruiz);
  const hero = avatar({ ...HERO, face: 'neutral' }); hero.position.set(-4, 0.4, 8.5); hero.rotation.y = Math.PI / 2; scene.add(hero);
  const sis = avatar(SIS); sis.scale.setScalar(0.72); sis.position.set(-4, 0.4, 6.4); sis.rotation.y = Math.PI / 2; scene.add(sis);
  pose(hero, { walk: 0.8, amp: 0.4, armR: 'hold' }); pose(sis, { walk: 1.6, amp: 0.5, armL: 'hold' });
  return (t) => {
    camera.fov = 70; camera.updateProjectionMatrix();
    camera.position.set(62, 92, 92); camera.lookAt(2, 0, 4);
  };
};

// ================= extra helpers =================
const ADULTS = {
  ruiz: { shirt: 0x7a5236, pants: 0x4a4a52, skin: 0xb98a62, hair: 'short', hairColor: 0xd8d8d8, cap: 0x5a4a3a, face: 'neutral' },
  ruizVest: { shirt: 0x7a5236, pants: 0x4a4a52, skin: 0xb98a62, hair: 'short', hairColor: 0xd8d8d8, cap: 0x5a4a3a, face: 'smile', vest: true },
  doctor: { shirt: 0x6aa0c8, pants: 0x3a5a7a, skin: 0x8a5a3c, hair: 'short', hairColor: 0x1a120c, coat: 0xf6f6f6, glasses: true, face: 'smile' },
  nurse: { shirt: 0x4ab0a8, pants: 0x4ab0a8, skin: 0xf0c8a0, hair: 'bun', hairColor: 0x6a3a20, short: true, face: 'neutral' },
  dad: { shirt: 0x6a7078, pants: 0x4a4e56, skin: 0x8a5a3c, hair: 'short', hairColor: 0x1a120c, face: 'soft' },
  momCoat: { shirt: 0xc85a5a, pants: 0x3a3a48, skin: 0xc68e62, hair: 'long', hairColor: 0x2b1a10, face: 'smile' },
  parents: [
    { shirt: 0x3a6ab0, pants: 0x333340, skin: 0xf0c8a0, hair: 'short', hairColor: 0x6a4a2a },
    { shirt: 0xb04a6a, pants: 0x2a2a38, skin: 0x8a5a3c, hair: 'long', hairColor: 0x1a120c },
    { shirt: 0x4a9a6a, pants: 0x3a3a3a, skin: 0xd9a77e, hair: 'short', hairColor: 0x2a1a10 },
    { shirt: 0xd8a040, pants: 0x30304a, skin: 0xf7dcc0, hair: 'long', hairColor: 0xb88a4a },
    { shirt: 0x7a5ab0, pants: 0x444450, skin: 0xb8835a, hair: 'bun', hairColor: 0x221610 },
    { shirt: 0xe07a4a, pants: 0x2d3f7a, skin: 0xc68e62, hair: 'short', hairColor: 0x3a2618 },
  ],
};
const MARCUS = { ...KIDS[1], face: 'laugh' };
const LILYF = { ...SIS, sunflower: true, shirt: 0x5aa84a, pants: 0x5aa84a };

function talk(av, t, base = 'smile', open = 'talk') { setFace(av, Math.floor(t * 8) % 2 ? open : base); }
function faceCam(t, av, o = {}) {
  scene.updateMatrixWorld();
  const hp = av.userData.head.getWorldPosition(V(0, 0, 0));
  const yaw = av.rotation.y + (o.yaw || 0);
  const dir = V(Math.sin(yaw), 0, Math.cos(yaw));
  const p = ease(t / DUR);
  const d = lerp(o.d0 ?? 5, o.d1 ?? 4, p);
  camera.position.copy(hp).addScaledVector(dir, d).add(V(o.side ? o.side * Math.cos(yaw) : 0, o.up ?? 0.3, o.side ? -o.side * Math.sin(yaw) : 0));
  camera.lookAt(hp.x, hp.y + (o.look ?? 0), hp.z);
}
function attach(av, arm, obj, y = -2.1) { obj.position.y = y; av.userData.arms[arm].add(obj); return obj; }
function phone() { const p = box(0.7, 1.2, 0.15, 0x111116, 0.06); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.0), new THREE.MeshBasicMaterial({ color: 0x9ad0ff })); s.position.z = 0.08; p.add(s); p.rotation.x = Math.PI / 2; return p; }
function car(x, z, ry, c) {
  const g = new THREE.Group();
  const b = box(4.6, 1.5, 2.3, c, 0.3); b.position.y = 1.2; g.add(b);
  const cab = box(2.6, 1.2, 2.1, 0xbfd8ea, 0.25, { roughness: 0.2 }); cab.position.set(-0.3, 2.4, 0); g.add(cab);
  const roof = box(2.4, 0.2, 2.15, c, 0.08); roof.position.set(-0.3, 3.0, 0); g.add(roof);
  for (const sx of [-1.5, 1.5]) for (const sz of [-1.15, 1.15]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 16), mat(0x1a1a1e)); w.rotation.x = Math.PI / 2; w.position.set(sx, 0.55, sz); g.add(w); }
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
function bubbleTex(text) {
  return canvasTex(768, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.strokeStyle = '#333'; g.lineWidth = 8;
    g.beginPath(); g.roundRect(10, 10, w - 20, h - 70, 40); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(w / 2 - 30, h - 62); g.lineTo(w / 2, h - 10); g.lineTo(w / 2 + 30, h - 62); g.fill();
    g.fillStyle = '#222'; g.font = 'bold 64px Poppins, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, (h - 60) / 2 + 6);
  });
}
function bubbleOver(av, text, scale = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6 * scale, 1.2 * scale), new THREE.MeshBasicMaterial({ map: bubbleTex(text), transparent: true, depthTest: false }));
  m.renderOrder = 10; m.position.y = 6.6; av.add(m); return m;
}
function lookCam(t, a, b, la, lb, e = true) { camMove(t, V(...a), V(...b), V(...la), V(...(lb || la)), e); }
function bench(x, z, ry = 0) {
  const g = new THREE.Group();
  const s = box(4.4, 0.35, 1.5, 0x8a5a34, 0.08); s.position.y = 2.0; g.add(s);
  const b = box(4.4, 1.6, 0.3, 0x8a5a34, 0.08); b.position.set(0, 3.1, -0.75); g.add(b);
  for (const sx of [-1.8, 1.8]) { const l = box(0.3, 2, 1.4, 0x2a2a2e, 0.05); l.position.set(sx, 1.0, 0); g.add(l); }
  g.position.set(x, 0.4, z); g.rotation.y = ry; scene.add(g); return g;
}
function rain(n = 1400, cx = 0, cz = 0) {
  const geo = new THREE.BoxGeometry(0.04, 0.9, 0.04);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xbfd0e6, transparent: true, opacity: 0.55 }), n);
  const seeds = []; for (let i = 0; i < n; i++) seeds.push([Math.random() * 50 - 25, Math.random() * 20, Math.random() * 40 - 20]);
  scene.add(m);
  const d = new THREE.Object3D();
  return (t) => { seeds.forEach(([x, y, z], i) => { d.position.set(cx + x, ((y - t * 24) % 20 + 20) % 20, cz + z); d.rotation.z = 0.12; d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; };
}
function adultsWalk(list, t, z, speed, dirSign, xs) {
  list.forEach((a, i) => { a.position.set(xs[i] + dirSign * t * speed, 0.4, z + (i % 2) * 1.2); a.rotation.y = dirSign > 0 ? Math.PI / 2 : -Math.PI / 2; pose(a, { walk: t * 7 + i, amp: 0.5 }); });
}

// ================= auditorium =================
function audSet(o = {}) {
  newScene(new THREE.Color(0x0a0a0e));
  scene.add(new THREE.HemisphereLight(0xd8c8e0, 0x6a4a50, o.bright ? 1.6 : 1.0));
  const stageLight = new THREE.SpotLight(0xfff2d0, o.spot ?? 0, 60, 0.35, 0.5, 1.2); stageLight.position.set(0, 20, 6); stageLight.target.position.set(0, 3, -16); stageLight.castShadow = true; stageLight.shadow.mapSize.set(1024, 1024); scene.add(stageLight); scene.add(stageLight.target);
  const fill = new THREE.DirectionalLight(0xffe0c0, o.bright ? 1.6 : 0.9); fill.position.set(4, 18, 20); scene.add(fill); const fill2 = new THREE.DirectionalLight(0xffe8d0, o.bright ? 1.0 : 0.6); fill2.position.set(-4, 14, -30); scene.add(fill2);
  room(46, 56, 20, 0x4a2430, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#6a4a34', '#5e422e'), roughness: 0.8 }), door: 0 });
  const stage = box(34, 3, 14, 0x7a5232, 0.05); stage.position.set(0, 1.5, -21); scene.add(stage);
  const back = box(34, 16, 0.5, 0x1a1014, 0); back.position.set(0, 10, -27.6); scene.add(back);
  for (const sx of [-1, 1]) { const c = box(7, 17, 1.2, 0xa8202c, 0.3); c.position.set(sx * 14.5, 8.5, -14.6); scene.add(c); for (let k = 0; k < 5; k++) { const f = box(0.5, 17, 1.4, 0x8a1822, 0.2); f.position.set(sx * 14.5 - 3 + k * 1.5, 8.5, -14.6); scene.add(f); } }
  const val = box(34, 3, 1.4, 0x8a1822, 0.2); val.position.set(0, 17.5, -14.6); scene.add(val);
  // backdrop: sun
  const sun = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ color: 0xffd040 })); sun.position.set(6, 11, -27.3); scene.add(sun);
  const hills = box(34, 4, 0.4, 0x4a8a40, 0.3); hills.position.set(0, 5, -27.2); scene.add(hills);
  // seats + parents
  const parents = []; const seats = [];
  let k = 0;
  for (let r = 0; r < 5; r++) for (let x = -15; x <= 15; x += 3.4) {
    if (Math.abs(x) < 2) continue;
    const z = -6 + r * 5;
    chair(x, z, Math.PI, 0x8a2a34);
    seats.push([x, z]);
    const empty = (r === 0 && Math.abs(x - 5.4) < 0.1);
    if (empty) { const sg = plane(1.8, 1.0, textTex(['SAVED FOR', "LILY'S MOM"], { bg: '#ffffff', fg: '#c03050', size: 90, w: 600, h: 330, font: '"Comic Relief", sans-serif' })); sg.position.set(x, 3.3, z + 0.62); sg.rotation.y = Math.PI; scene.add(sg); continue; }
    if ((k++ % 5) === 3 || r > 3) continue;
    const a = avatar({ ...ADULTS.parents[k % 6], face: 'smile' }); seat(a, x, z, Math.PI); parents.push(a);
  }
  const kids = [];
  const lily = avatar(LILYF); lily.scale.setScalar(0.72); lily.position.set(0, 3, -18); scene.add(lily);
  [[-6, { ...KIDS[0], shirt: 0x6a4a2a, pants: 0x6a4a2a }], [6, { ...KIDS[2], shirt: 0xf0f0f6, pants: 0xf0f0f6 }], [-11, { ...KIDS[3], shirt: 0x4a9ae0, pants: 0x4a9ae0 }]].forEach(([x, o]) => { const a = avatar({ ...o, face: 'smile' }); a.scale.setScalar(0.72); a.position.set(x, 3, -19); scene.add(a); kids.push(a); });
  return { parents, lily, kids, stageLight };
}
S.aud_crowd = () => { const s = audSet({ bright: true }); s.parents.forEach((p, i) => { if (i % 2) attach(p, 1, phone(), -2.0); }); return (t) => { s.parents.forEach((p, i) => pose(p, { sit: true, armR: i % 2 ? 'forward' : (i % 3 ? null : 'up'), t: t + i })); lookCam(t, [0, 9, -13], [0, 10, -11], [0, 3, 12], [0, 3, 14]); }; };
S.aud_curtain = () => { const s = audSet({}); setFace(s.lily, 'sad'); s.lily.position.set(-9.6, 3, -16.0); s.lily.rotation.y = 0.5; return (t) => faceCam(t, s.lily, { d0: 3.2, d1: 2.6, yaw: 0.2, up: 0.2 }); };
S.aud_backstage = () => { const s = audSet({}); setFace(s.lily, 'neutral'); s.lily.position.set(-9.6, 3, -17.5); s.lily.rotation.y = 0.4; const k = s.kids[0]; k.position.set(-7.3, 3, -17.2); k.rotation.y = -0.2; return (t) => { pose(k, { armR: 'up', t }); talk(k, t, 'laugh', 'laugh'); lookCam(t, [-7.5, 6.5, -10.5], [-7.8, 6.3, -11.5], [-8.4, 5.2, -17.4]); }; };
S.aud_crowd2 = () => { const s = audSet({ bright: true }); return (t) => { s.parents.forEach((p, i) => { pose(p, { sit: true, headY: Math.sin(t * 2 + i) * 0.4 }); }); lookCam(t, [-14, 7, -9], [10, 7, -9], [-6, 3.5, 4], [6, 3.5, 4]); }; };
S.aud_seat = () => { const s = audSet({ bright: true }); return (t) => lookCam(t, [5.4, 5.2, -11], [5.4, 4.8, -9.6], [5.4, 3.0, -5.4], [5.4, 3.0, -5.4]); };
S.aud_lights = () => { const s = audSet({ spot: 0 }); setFace(s.lily, 'neutral'); return (t) => { s.stageLight.intensity = t > 0.5 ? 260 : 0; lookCam(t, [0, 6, 6], [0, 6, 2], [0, 5, -18], [0, 5, -18]); }; };
S.aud_freeze = () => { const s = audSet({ spot: 260 }); setFace(s.lily, 'sad'); return (t) => { s.lily.userData.head.rotation.x = 0.05 + t * 0.05; faceCam(t, s.lily, { d0: 3.8, d1: 2.6, up: 0.15 }); }; };
S.aud_giggle = () => { const s = audSet({ spot: 260 }); s.kids.forEach((k) => setFace(k, 'laugh')); setFace(s.lily, 'sad'); return (t) => { s.kids.forEach((k, i) => { k.userData.head.position.y = 4.7 + Math.abs(Math.sin(t * 12 + i)) * 0.15; }); lookCam(t, [-8, 6, -8], [-6, 6, -9], [-5, 4.5, -19]); }; };
S.aud_doors = () => { const s = audSet({}); const dl = new THREE.PointLight(0xfff2d0, 0, 30); dl.position.set(0, 5, 26); scene.add(dl); const slit = box(0.3, 9, 0.2, 0xffffff, 0, { emissive: 0xffffff, emissiveIntensity: 3 }); slit.position.set(0, 4.5, 28.2); scene.add(slit); return (t) => { const p = clamp((t - DUR * 0.6) / (DUR * 0.4)); slit.scale.x = 1 + p * 15; dl.intensity = p * 120; lookCam(t, [0, 6, -8], [0, 6, 0], [0, 4.5, 28]); }; };
S.aud_burst = () => { const s = audSet({}); const dl = new THREE.PointLight(0xfff2d0, 150, 40); dl.position.set(0, 6, 30); scene.add(dl); const out = box(5, 9, 0.2, 0xffffff, 0, { emissive: 0xffffff, emissiveIntensity: 2.5 }); out.position.set(0, 4.5, 30); scene.add(out); const j = avatar({ ...HERO, face: 'surprised' }); scene.add(j); attach(j, 1, phone(), -2.0); return (t) => { j.position.set(0, 0, lerp(29, 22, clamp(t / 1.2))); j.rotation.y = Math.PI; pose(j, { walk: t * 12, amp: t < 1.2 ? 0.9 : 0, armR: 'forward' }); lookCam(t, [2, 5, 10], [1.5, 5, 13], [0, 4, 24]); }; };
function audBack() { const s = audSet({ spot: 260 }); const j = avatar({ ...HERO, face: 'smile' }); j.position.set(1, 0, 22); j.rotation.y = Math.PI; scene.add(j); attach(j, 1, phone(), -2.0); return { ...s, j }; }
S.aud_mouth = () => { const s = audBack(); return (t) => { pose(s.j, { armR: 'forward' }); talk(s.j, t, 'smile', 'talk'); faceCam(t, s.j, { d0: 4, d1: 3.2, up: 0.4 }); }; };
S.aud_line = () => { const s = audSet({ spot: 260 }); setFace(s.lily, 'laugh'); return (t) => { pose(s.lily, { armL: 'up', armR: 'up', t }); faceCam(t, s.lily, { d0: 4.5, d1: 3.2, up: 0.3 }); }; };
S.aud_clap = () => { const s = audSet({ bright: true, spot: 200 }); s.parents.forEach((p) => setFace(p, 'laugh')); return (t) => { s.parents.forEach((p, i) => { const c = Math.sin(t * 18 + i) > 0; pose(p, { sit: true, armL: c ? 'hug' : 'forward', armR: c ? 'hug' : 'forward' }); }); lookCam(t, [0, 9, -12], [0, 8, -10], [0, 3, 10]); }; };
S.aud_jclap = () => { const s = audBack(); setFace(s.j, 'laugh'); return (t) => { const c = Math.sin(t * 18) > 0; pose(s.j, { armL: c ? 'hug' : 'forward', armR: c ? 'hug' : 'forward' }); faceCam(t, s.j, { d0: 5, d1: 4.2, up: 0.6 }); }; };

// ================= kitchen practice =================
function kitSet() {
  newScene(new THREE.Color(0));
  indoorLights(0xffd9a8, 1.6, 0.9, V(-16, 16, 6));
  room(34, 30, 14, 0xf4e4c0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ddd0', '#c9bfae', 24), roughness: 0.5 }) });
  windowOnWall(-8, 8, -14.75, 8, 5, [[0, '#2a3060'], [1, '#e8a070']]);
  const fridge = box(5, 11, 4, 0xe9eef2, 0.2); fridge.position.set(12, 5.5, -12); scene.add(fridge);
  const table = box(7, 0.3, 4.5, 0xd2a066, 0.05); table.position.set(4, 3.0, -4); scene.add(table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(0.3, 3, 0.3, 0x9a7044, 0.03); l.position.set(4 + sx * 3, 1.5, -4 + sz * 1.8); scene.add(l); }
  chair(-3, -6, 0, 0xff8fc0);
  const lily = avatar(LILYF); lily.scale.setScalar(0.72); lily.position.set(-3, 2.05, -6); scene.add(lily);
  chair(4, -7.2, 0, 0x3a6ab0);
  const j = avatar({ ...HERO, face: 'laugh' }); seat(j, 4, -7.4, 0); j.position.y = -0.05;
  const spoon = box(0.15, 1.4, 0.15, 0xcccccc, 0.05); attach(j, 1, spoon, -2.3);
  return { lily, j };
}
S.kit_practice = () => { const s = kitSet(); return (t) => { pose(s.lily, { armL: 'up', armR: 'up', t }); talk(s.lily, t, 'laugh', 'talk'); lookCam(t, [-1, 6, 10], [-1.5, 6, 7], [-2.5, 4.5, -6]); }; };
S.kit_clap = () => { const s = kitSet(); return (t) => { const c = Math.sin(t * 16) > 0; pose(s.j, { sit: true, armL: c ? 'hug' : 'forward', armR: c ? 'hug' : 'forward' }); pose(s.lily, { armR: 'up', t }); faceCam(t, s.j, { d0: 6, d1: 5, up: 0.8, yaw: -0.3 }); }; };

// ================= hospital room variants =================
function hospRoom(o = {}) {
  newScene(new THREE.Color(0));
  indoorLights(o.night ? 0x9ab0ff : 0xf4f8ff, o.night ? 0.6 : 1.5, o.night ? 0.5 : 1.0, V(-14, 18, 10));
  room(30, 30, 14, 0xbfe0da, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ecea', '#d4dcda', 24), roughness: 0.35 }), door: 9 });
  windowOnWall(-6, 8.5, -14.75, 8, 6, o.night ? [[0, '#101830'], [1, '#2a3060']] : [[0, '#9ab8e0'], [1, '#f2d0b0']]);
  bed(-3, -8, 0, 0x9cc6e6, 0xb0b6c0);
  const mom = avatar({ ...MOM, face: o.momFace || 'soft' }); mom.rotation.x = -Math.PI / 2 + 0.55; mom.position.set(-3, 2.6, -4.6); scene.add(mom);
  const prop = box(3.4, 1.0, 2.6, 0xffffff, 0.4); prop.position.set(-3, 3.6, -9.6); prop.rotation.x = 0.9; scene.add(prop);
  const blanket = box(4.9, 1.4, 6.2, 0x9cc6e6, 0.3); blanket.position.set(-3, 3.0, -6.6); scene.add(blanket);
  const pole = box(0.18, 10, 0.18, 0xb0b0b8, 0.02); pole.position.set(3, 5, -12); scene.add(pole);
  const mon = box(3.4, 2.4, 0.6, 0x2a2e34, 0.08); mon.position.set(5.5, 7.5, -14.2); scene.add(mon);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.0), new THREE.MeshBasicMaterial({ color: 0x0a2a18 })); scr.position.set(5.5, 7.5, -13.88); scene.add(scr);
  const tray = box(3.2, 0.25, 2, 0xd8d8de, 0.05); tray.position.set(1.0, 4.6, -6.5); scene.add(tray);
  const tl = box(0.25, 4.6, 0.25, 0xa0a0a8, 0.02); tl.position.set(2.2, 2.3, -6.5); scene.add(tl);
  if (o.night) { const l = new THREE.PointLight(0xffe0b0, 30, 14); l.position.set(-1, 7, -6); scene.add(l); }
  return { mom };
}
function momHeadCam(t, mom, o = {}) { scene.updateMatrixWorld(); const hp = mom.userData.head.getWorldPosition(V(0, 0, 0)); const p = ease(t / DUR); camera.position.set(hp.x + (o.x ?? 1.2), hp.y + lerp(o.y0 ?? 1.6, o.y1 ?? 1.3, p), hp.z + lerp(o.d0 ?? 4.4, o.d1 ?? 3.4, p)); camera.lookAt(hp.x, hp.y - 0.1, hp.z); }
S.hosp_phone = () => { const s = hospRoom({ momFace: 'happycry' }); const j = avatar({ ...HERO, face: 'smile' }); j.position.set(1.8, 0, -7.4); j.rotation.y = -Math.PI / 2; scene.add(j); const p = attach(j, 0, phone(), -2.0); p.rotation.set(0, 0, 0); const l = avatar({ ...LILYF, face: 'laugh' }); l.scale.setScalar(0.72); l.position.set(2.0, 0, -3.6); l.rotation.y = -Math.PI / 2 - 0.4; scene.add(l); return (t) => { pose(j, { armL: 'forward' }); lookCam(t, [9, 8, 7], [8, 7.5, 4.5], [-1, 4.5, -7]); }; };
S.hosp_momwatch = () => { const s = hospRoom({ momFace: 'happycry' }); const ph = phone(); ph.rotation.set(0, Math.PI / 2, 0); ph.position.set(-1.2, 5.2, -8.2); scene.add(ph); const glow = new THREE.PointLight(0x9ad0ff, 6, 5); glow.position.set(-1.5, 5.4, -8.2); scene.add(glow); return (t) => momHeadCam(t, s.mom); };
S.hosp_momsay = () => { const s = hospRoom({ momFace: 'soft' }); return (t) => { talk(s.mom, t, 'soft', 'talk'); momHeadCam(t, s.mom, { d0: 3.8, d1: 3.0, x: 0.6 }); }; };
S.hc_read = () => { const s = hospRoom({ momFace: 'sleep', night: false }); chair(2.6, -7, -Math.PI / 2, 0x7a8aa8); const j = avatar({ ...HERO, face: 'talk' }); seat(j, 2.6, -7, -Math.PI / 2); const paper = plane(1.4, 1.8, textTex(['Spelling', 'sun  hero', 'brother'], { bg: '#fdfcf4', fg: '#3a5ac0', size: 60, w: 400, h: 520, font: '"Comic Relief", sans-serif' })); attach(j, 0, paper, -2.0); paper.rotation.set(-Math.PI / 2, 0, 0); return (t) => { pose(j, { sit: true, armL: 'hold', armR: 'hold', headX: 0.2 }); talk(j, t, 'soft', 'talk'); lookCam(t, [7, 8, 6], [6.5, 7.5, 4], [0, 4, -7]); }; };
S.hc_door = () => { const s = hospRoom({ momFace: 'sleep' }); chair(2.6, -7, -Math.PI / 2, 0x7a8aa8); const j = avatar({ ...HERO, face: 'soft' }); seat(j, 2.6, -7, -Math.PI / 2); return (t) => { pose(j, { sit: true, armL: 'hold', armR: 'hold', headX: 0.2 }); lookCam(t, [9, 6.5, 19], [9, 6.5, 16.5], [0, 4.5, -7]); }; };
S.hw_window = () => { const s = hospRoom({}); s.mom.visible = false; const m = avatar({ ...MOM, face: 'sad' }); m.position.set(-6, 0, -12.2); m.rotation.y = Math.PI; scene.add(m); return (t) => { pose(m, { headX: 0.25 }); lookCam(t, [-1, 7, 1], [-2, 6.8, -2], [-6, 5, -13]); }; };
function momWin(face) { const s = hospRoom({}); s.mom.visible = false; const m = avatar({ ...MOM, face }); m.position.set(-6, 0, -12.0); m.rotation.y = 0.6; scene.add(m); const wl = new THREE.PointLight(0xffe8d0, 25, 10); wl.position.set(-6, 8, -14); scene.add(wl); return m; }
S.hw_face = () => { const m = momWin('soft'); return (t) => faceCam(t, m, { d0: 4.4, d1: 3.4, up: 0.3 }); };
S.hw_face2 = () => { const m = momWin('happycry'); return (t) => faceCam(t, m, { d0: 3.2, d1: 2.8, up: 0.2 }); };
S.hw_harlow = () => { const s = hospRoom({ momFace: 'soft' }); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(3.4, 0, -4.2); h.rotation.y = -Math.PI / 2 - 0.5; scene.add(h); const bag = box(1.2, 1.4, 0.8, 0xc8a070, 0.1); bag.position.set(1.0, 5.4, -6.5); scene.add(bag); const note = plane(1.2, 0.8, textTex("He's doing great.", { bg: '#fff6c0', fg: '#333', size: 70, w: 700, h: 400, font: '"Comic Relief", sans-serif' })); note.position.set(1.0, 4.75, -6.0); note.rotation.x = -Math.PI / 2; scene.add(note); return (t) => { pose(h, { armR: 'forward' }); lookCam(t, [8, 9, 5], [7, 8.5, 3], [0, 4.6, -6]); }; };
S.hw_doctor = () => { const s = hospRoom({ momFace: 'surprised' }); const d = avatar(ADULTS.doctor); scene.add(d); const clip = box(1.0, 1.4, 0.1, 0x8a6a4a, 0.03); attach(d, 0, clip, -2.0); return (t) => { d.position.set(9, 0, lerp(18, 13, clamp(t / DUR))); d.rotation.y = Math.PI; pose(d, { walk: t * 6, amp: 0.4, armL: 'hold' }); scene.updateMatrixWorld(); const hp = s.mom.userData.head.getWorldPosition(V(0, 0, 0)); camera.position.set(hp.x - 1.2, hp.y + 1.5, hp.z - 1.5); camera.lookAt(9, 5, 14); }; };
S.dr_talk = () => { const s = hospRoom({ momFace: 'surprised' }); const d = avatar(ADULTS.doctor); d.position.set(3, 0, -4.5); d.rotation.y = -Math.PI / 2 - 0.4; scene.add(d); const clip = box(1.0, 1.4, 0.1, 0x8a6a4a, 0.03); attach(d, 0, clip, -2.0); return (t) => { pose(d, { armL: 'hold' }); talk(d, t, 'smile', 'talk'); faceCam(t, d, { d0: 6, d1: 5, up: 0.5, yaw: 0.5 }); }; };
S.dr_cry = () => { const s = hospRoom({ momFace: 'happycry' }); return (t) => { pose(s.mom, { armL: 'pour', armR: 'pour' }); s.mom.userData.arms[0].rotation.set(-2.3, 0, 0.35); s.mom.userData.arms[1].rotation.set(-2.3, 0, -0.35); momHeadCam(t, s.mom, { d0: 5, d1: 3.8 }); }; };

// ================= bus =================
function busSet() {
  newScene(new THREE.Color(0x05060c));
  scene.add(new THREE.HemisphereLight(0xffe0b0, 0x2a2a30, 0.9));
  const top = new THREE.PointLight(0xffe2b0, 40, 20); top.position.set(0, 8, 0); scene.add(top);
  const shell = box(12, 9, 40, 0x6a6a72, 0, { side: THREE.BackSide }); shell.position.y = 4.5; shell.castShadow = false; scene.add(shell);
  const floor = box(12, 0.2, 40, 0x3a3a40, 0); floor.position.y = 0.1; scene.add(floor);
  const winTex = canvasTex(512, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1030'); gr.addColorStop(1, '#2a2050'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,210,140,.9)'; g.beginPath(); g.arc(30 + i * 57, 70 + (i % 3) * 12, 5, 0, 7); g.fill(); } });
  winTex.wrapS = THREE.RepeatWrapping;
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(36, 3.5), new THREE.MeshBasicMaterial({ map: winTex })); w.position.set(sx * 5.9, 6, 0); w.rotation.y = -sx * Math.PI / 2; scene.add(w); }
  for (let z = -16; z <= 16; z += 4) for (const sx of [-1, 1]) { const st = box(4.2, 0.8, 2.4, 0x3a5aa0, 0.2); st.position.set(sx * 3.3, 1.6, z); scene.add(st); const bk = box(4.2, 2.8, 0.5, 0x3a5aa0, 0.2); bk.position.set(sx * 3.3, 3.2, z - 1.2); scene.add(bk); }
  const j = avatar({ ...HERO, face: 'soft' }); seat(j, -2.0, 0.2, 0); j.position.y = 0.05;
  const l = avatar({ ...LILYF, face: 'sleep' }); l.scale.setScalar(0.72); l.position.set(-4.4, 0.6, 0.1); scene.add(l);
  return { j, l, winTex };
}
S.bus_wide = () => { const s = busSet(); return (t) => { s.winTex.offset.x = t * 0.15; pose(s.j, { sit: true, headZ: 0.12, headX: 0.15 }); pose(s.l, { sit: true, headZ: -0.35 }); lookCam(t, [1.5, 6, 9], [1.0, 5.8, 7.5], [-3.2, 4.3, 0]); }; };
S.bus_close = () => { const s = busSet(); return (t) => { s.winTex.offset.x = t * 0.15; pose(s.j, { sit: true, headZ: 0.12, headX: 0.15 }); pose(s.l, { sit: true, headZ: -0.35 }); lookCam(t, [-1.5, 5.2, 5.5], [-2.0, 5.0, 4.6], [-3.4, 4.4, 0]); }; };

// ================= classroom variants =================
function cls(board = 'tardy', o = {}) {
  const kids = classroomSet(board, o.night, o.clock || [8, 25]);
  return { kids, hero: kids[5], marcus: kids[1] };
}
S.cls_dance = () => { const c = cls(); c.marcus.position.set(2.6, 0, 0.4); c.marcus.rotation.y = 0; pose(c.marcus, {}); c.kids.forEach((k, i) => { if (i !== 1 && i !== 5) setFace(k, 'laugh'); }); return (t) => { pose(c.marcus, { armL: Math.sin(t * 8) > 0 ? 'up' : null, armR: Math.sin(t * 8) < 0 ? 'up' : null, t, headZ: Math.sin(t * 8) * 0.2 }); c.marcus.position.y = Math.abs(Math.sin(t * 8)) * 0.4; lookCam(t, [2, 8, 18], [2, 7.5, 15], [2, 4, 0]); }; };
S.cls_marcus = () => { const c = cls(); setFace(c.marcus, 'neutral'); return (t) => { if (t > DUR * 0.4) setFace(c.marcus, 'sad'); faceCam(t, c.marcus, { d0: 4.5, d1: 3.6, up: 0.6 }); }; };
S.cls_said = () => { const c = cls(); bubbleOver(c.marcus, "lol bro can't wake up", 1.5); return (t) => lookCam(t, [-2, 8.5, -8], [-1, 8.2, -7], [1, 6, 2]); };
S.cls_laugh = () => { const c = cls(); c.kids.forEach((k, i) => { if (i !== 5) setFace(k, 'laugh'); }); return (t) => { c.kids.forEach((k, i) => { if (i < 5) k.userData.head.position.y = 4.7 + Math.abs(Math.sin(t * 14 + i)) * 0.12; }); lookCam(t, [-7, 11, -16], [7, 11, -16], [-3, 3.5, 6], [3, 3.5, 6]); }; };
S.cls_late = () => { const c = cls(); c.hero.visible = false; const j = avatar({ ...HERO, face: 'sad' }); scene.add(j); const b = c.kids[3]; setFace(b, 'laugh'); bubbleOver(b, 'Late again, lol!', 1.4); return (t) => { j.position.set(3.5, 0, lerp(18, 13, clamp(t / DUR))); j.rotation.y = Math.PI; pose(j, { walk: t * 6, amp: 0.4 }); pose(b, { sit: true, armR: 'point' }); lookCam(t, [-3, 8.5, -9], [-2.5, 8.5, -8], [-1.5, 5, 9]); }; };
S.cls_stand = () => { const c = cls(); c.marcus.position.set(1.8, 0, 0.6); pose(c.marcus, {}); setFace(c.marcus, 'angry'); return (t) => { talk(c.marcus, t, 'angry', 'talksad'); faceCam(t, c.marcus, { d0: 6.5, d1: 5, up: -0.6, look: -0.3 }); }; };
S.cls_quiet = () => { const c = cls(); c.kids.forEach((k) => setFace(k, 'neutral')); c.marcus.position.set(1.8, 0, 0.6); pose(c.marcus, {}); setFace(c.marcus, 'neutral'); c.hero.visible = false; const j = avatar({ ...HERO, face: 'surprised' }); j.position.set(3.5, 0, 13); j.rotation.y = Math.PI + 0.4; scene.add(j); return (t) => lookCam(t, [-12, 9, -14], [-11, 8.6, -12], [0, 4, 6]); };

// ================= marcus home =================
function mhSet() {
  newScene(new THREE.Color(0));
  scene.add(new THREE.HemisphereLight(0x8a9ac0, 0x2a2a38, 1.3));
  const lamp = new THREE.PointLight(0xffc890, 60, 22); lamp.position.set(-6, 9, -4); scene.add(lamp);
  room(30, 28, 13, 0x5a6a7a, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#5a4434', '#4e3a2c'), roughness: 0.8 }) });
  const door = box(4.5, 9, 0.3, 0x6a4a34, 0.05); door.position.set(-9, 4.5, -13.6); scene.add(door);
  for (const sx of [-1, 1]) { const bt = box(1.0, 1.0, 1.8, 0x3a2a1e, 0.2); bt.position.set(-6.6 + sx * 0.7, 0.5, -11.8); scene.add(bt); }
  const fridge = box(5, 11, 4, 0xe9eef2, 0.2); fridge.position.set(9, 5.5, -11.8); scene.add(fridge);
  const note = plane(2.4, 2.0, canvasTex(480, 400, (g, w, h) => { g.fillStyle = '#fff6b0'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a5a'; g.font = '48px "Comic Relief", sans-serif'; ['Working a double', 'again. Love you.', '- Dad'].forEach((l, i) => g.fillText(l, 30, 100 + i * 90)); }));
  note.position.set(8.2, 7.6, -9.78); note.rotation.z = 0.04; scene.add(note);
  const table = box(6, 0.3, 4, 0x8a6444, 0.05); table.position.set(-3, 3.0, -2); scene.add(table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(0.3, 3, 0.3, 0x5a4430, 0.03); l.position.set(-3 + sx * 2.6, 1.5, -2 + sz * 1.6); scene.add(l); }
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 1.0, 20), mat(0xf6f6f6)); cup.position.set(-3, 3.65, -1.0); scene.add(cup);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.47, 0.35, 20), mat(0xe03a30)); band.position.set(-3, 3.75, -1.0); scene.add(band);
  const tv = box(6, 3.6, 0.4, 0x111114, 0.08); tv.position.set(-3, 6, 13.4); scene.add(tv);
  const tvl = new THREE.PointLight(0x6aa0ff, 20, 18); tvl.position.set(-3, 6, 11); scene.add(tvl);
  chair(-3, -4.2, 0, 0x4a4a52);
  const m = avatar({ ...MARCUS, face: 'neutral' }); return { m, tvl };
}
S.mh_door = () => { const s = mhSet(); s.m.position.set(-9, 0, -11); s.m.rotation.y = 0; scene.add(s.m); return (t) => { s.m.position.z = lerp(-12, -9, t / DUR); pose(s.m, { walk: t * 6, amp: 0.4 }); lookCam(t, [-4, 3, -2], [-4.5, 3.2, -3], [-7.5, 2, -11.5]); }; };
S.mh_fridge = () => { const s = mhSet(); s.m.position.set(6.2, 0, -5.5); s.m.rotation.y = Math.PI - 0.3; scene.add(s.m); return (t) => lookCam(t, [5.4, 7.2, -4], [6.2, 7.5, -6.2], [8.2, 7.4, -9.8]); };
S.mh_noodles = () => { const s = mhSet(); seat(s.m, -3, -4.4, 0); return (t) => { s.tvl.intensity = 18 + Math.sin(t * 9) * 6; pose(s.m, { sit: true, armR: 'hold' }); lookCam(t, [2, 7, 9], [1, 6.6, 7], [-3, 4, -3]); }; };
S.mh_close = () => { const s = mhSet(); setFace(s.m, 'sad'); seat(s.m, -3, -4.4, 0); return (t) => { s.tvl.intensity = 18 + Math.sin(t * 9) * 6; pose(s.m, { sit: true }); faceCam(t, s.m, { d0: 4, d1: 3.2, up: 0.3 }); }; };

// ================= hospital hallway =================
function hhSet(o = {}) {
  newScene(new THREE.Color(0));
  indoorLights(0xf0f6ff, o.night ? 0.9 : 1.2, o.night ? 1.2 : 1.1, V(6, 20, 10)); const ff = new THREE.DirectionalLight(0xffffff, 0.8); ff.position.set(2, 8, 30); scene.add(ff);
  room(16, 80, 12, 0xd6e6e2, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e8eeec', '#d0d8d6', 60), roughness: 0.3 }), front: false });
  for (let z = -36; z <= 36; z += 6) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.rotation.x = Math.PI / 2; l.position.set(0, 11.7, z); scene.add(l); }
  const doors = [];
  for (let z = -32; z <= 32; z += 12) for (const sx of [-1, 1]) {
    const d = box(0.3, 8, 4.4, 0x8ab0c8, 0.05); d.position.set(sx * 7.75, 4, z); scene.add(d);
    const num = 200 + (z + 32) / 12 * 2 + (sx > 0 ? 1 : 0);
    const n = plane(1.4, 0.7, textTex(String(sx < 0 && z === 4 ? 214 : num), { bg: '#2a3a48', fg: '#fff', size: 150, w: 400, h: 200 })); n.position.set(sx * 7.55, 9, z); n.rotation.y = -sx * Math.PI / 2; scene.add(n);
    doors.push([sx, z]);
  }
  for (let z = -30; z <= 30; z += 12) { const st = box(0.6, 0.1, 30, 0xb0c4c0, 0); }
  return {};
}
function jaySleeping() { chair(-6.2, 2.6, Math.PI / 2, 0x7a8aa8); const j = avatar({ ...HERO, face: 'sleep' }); seat(j, -6.2, 2.6, Math.PI / 2); pose(j, { sit: true, armL: 'hold', armR: 'hold', headX: 0.35, headZ: 0.15 }); const d = plane(1.5, 1.7, drawingTex); d.position.set(-4.6, 3.5, 2.6); d.rotation.set(0, Math.PI / 2, 0); d.rotateX(-0.9); scene.add(d); return j; }
function mop(av) { const g = new THREE.Group(); const st = box(0.15, 6, 0.15, 0x8a6a4a, 0.03); st.position.y = 0; g.add(st); const hd = box(1.4, 0.3, 0.6, 0xd8d0b0, 0.1); hd.position.y = -3; g.add(hd); attach(av, 1, g, -1.8); return g; }
S.hh_dad = () => { hhSet({ night: true }); const d = avatar(ADULTS.dad); d.position.set(2, 0, -6); d.rotation.y = 0.3; scene.add(d); mop(d); const m = avatar({ ...MARCUS, face: 'smile' }); scene.add(m); const bag = box(1.0, 1.2, 0.6, 0xa87a4a, 0.1); attach(m, 0, bag, -2.3); return (t) => { m.position.set(-1.5, 0, lerp(14, 4, t / DUR)); m.rotation.y = Math.PI; pose(m, { walk: t * 7, amp: 0.5 }); pose(d, { armL: 'up', armR: 'forward', t }); lookCam(t, [1, 6, 22], [0.5, 6, 18], [0, 4, -2]); }; };
S.hh_see = () => { hhSet({ night: true }); jaySleeping(); const m = avatar({ ...MARCUS, face: 'neutral' }); m.position.set(-1, 0, 20); m.rotation.y = Math.PI; scene.add(m); return (t) => lookCam(t, [1.5, 6.2, 27], [0.8, 5.8, 25], [-4, 3.5, 2]); };
S.hh_jayden = () => { hhSet({ night: true }); const j = jaySleeping(); return (t) => lookCam(t, [-1.5, 6, 6.5], [-2.4, 5.6, 5.2], [-6, 4.2, 2.6]); };
S.hh_drawing = () => { hhSet({ night: true }); jaySleeping(); return (t) => lookCam(t, [-3.6, 6.6, 3.2], [-3.8, 5.6, 2.9], [-4.0, 3.2, 2.6]); };
function marcusHall(face) { hhSet({ night: true }); jaySleeping(); const m = avatar({ ...MARCUS, face }); m.position.set(-0.5, 0, 8); m.rotation.y = Math.PI - 0.4; scene.add(m); return m; }
S.hh_mface = () => { const m = marcusHall('surprised'); return (t) => faceCam(t, m, { d0: 4.2, d1: 3.4, up: 0.3 }); };
S.hh_mface2 = () => { const m = marcusHall('sad'); return (t) => faceCam(t, m, { d0: 3.2, d1: 2.8, up: 0.2, yaw: 0.3 }); };
S.hh_dadtalk = () => { const m = marcusHall('sad'); const d = avatar(ADULTS.dad); d.position.set(1.4, 0, 9.2); d.rotation.y = Math.PI + 0.3; scene.add(d); return (t) => { pose(d, { armL: 'forward' }); d.userData.arms[0].rotation.set(-1.1, 0, -0.9); talk(d, t, 'soft', 'talk'); lookCam(t, [2.5, 6.5, 2.2], [2.0, 6.2, 3.2], [0.5, 4.8, 8.5]); }; };

// ================= cafeteria =================
function cafSet() {
  newScene(new THREE.Color(0));
  indoorLights(0xfff2e0, 1.5, 1.0, V(-10, 20, 12));
  room(40, 40, 15, 0xe6d8b8, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#d8d0c0', '#c0b8a8', 30), roughness: 0.4 }) });
  for (const tz of [-8, 4]) { const tb = box(22, 0.3, 4, 0xd8dce0, 0.05); tb.position.set(0, 3.0, tz); scene.add(tb); for (const sz of [-1, 1]) { const b = box(22, 0.3, 1.4, 0x5a8ac0, 0.05); b.position.set(0, 1.9, tz + sz * 3); scene.add(b); } for (const sx of [-10, 10]) { const l = box(0.3, 3, 0.3, 0x777, 0.02); l.position.set(sx, 1.5, tz); scene.add(l); } }
  const others = []; [[-8, KIDS[0]], [-4, KIDS[2]], [7, KIDS[4]]].forEach(([x, o]) => { const a = avatar({ ...o, face: 'smile' }); seat(a, x, -11.1, 0); others.push(a); });
  const j = avatar({ ...HERO, face: 'sad' }); seat(j, 2, 0.8, 0);
  const tray = box(2.4, 0.15, 1.6, 0x4a7ab0, 0.03); tray.position.set(2, 3.25, 3.0); scene.add(tray);
  return { j };
}
S.caf_sit = () => { const s = cafSet(); const m = avatar({ ...MARCUS, face: 'soft' }); scene.add(m); return (t) => { const p = clamp(t / (DUR * 0.6)); if (p < 1) { m.position.set(lerp(9, 5.4, p), 0, 0.6); m.rotation.y = -Math.PI / 2; pose(m, { walk: t * 7, amp: 0.5 }); } else { m.position.set(5.4, -0.05, 0.8); m.rotation.y = 0; pose(m, { sit: true }); } lookCam(t, [4, 7, 13], [3.5, 6.6, 11.5], [3.5, 4.3, 1]); }; };
S.caf_close = () => { const s = cafSet(); setFace(s.j, 'soft'); const m = avatar({ ...MARCUS, face: 'soft' }); seat(m, 5.4, 0.8, 0); const sw = box(1.2, 0.4, 1.2, 0xe8c080, 0.15); scene.add(sw); return (t) => { pose(m, { sit: true, armR: 'forward' }); sw.position.set(lerp(5.0, 2.7, clamp(t / 1.5)), 3.4, 3.0); lookCam(t, [3.7, 6.4, 9.5], [3.7, 6.0, 8.0], [3.7, 4.4, 1]); }; };

// ================= street + bench =================
function benchSet(o = {}) {
  if (o.rain) {
    newScene(gradTex([[0, '#6a7280'], [1, '#a8b0b8']]), [0x9aa2aa, 25, 90]);
    outdoorLights(0xc8d0e0, 0.8, 0xa0a8b8, 0x4a5048, 1.0, V(-20, 40, 20));
    ground(0x4a7a3c); road(0); neighborhood(false, -20, 20, 200);
  } else if (o.night) streetSet(true, DUSK_SKY);
  else streetSet();
  bench(6, 11.2, Math.PI);
  const ruiz = avatar({ ...ADULTS.ruiz, face: o.ruizFace || 'neutral' }); seat(ruiz, 6, 11.0, Math.PI); ruiz.position.y = 0.55;
  return { ruiz };
}
S.st_rush = () => { streetSet(); const cars = [car(-30, -3, 0, 0xd04040), car(20, 3, Math.PI, 0x3a6ab0), car(-60, -3, 0, 0xf0c040)]; const bus = box(16, 6, 4.2, 0xf2c230, 0.3); scene.add(bus); const kids = [0, 2, 3].map((i) => { const a = avatar({ ...KIDS[i], face: 'smile' }); scene.add(a); return a; }); return (t) => { cars[0].position.x = -30 + t * 14; cars[1].position.x = 20 - t * 12; cars[2].position.x = -60 + t * 16; bus.position.set(-10 + t * 9, 3.4, -3); adultsWalk(kids, t, 8.2, 5, 1, [-6, -10, -14]); lookCam(t, [16, 12, 3], [12, 11, 3.5], [0, 2, 6]); }; };
S.bn_alone = () => { const s = benchSet({ ruizFace: 'sad' }); return (t) => { pose(s.ruiz, { sit: true, headX: 0.15 }); lookCam(t, [6, 5.2, 2], [6, 5.0, 4.2], [6, 4.4, 11]); }; };
S.bn_pass = () => { const s = benchSet({ ruizFace: 'neutral' }); const ps = [0, 1, 2].map((i) => { const a = avatar(ADULTS.parents[i]); scene.add(a); return a; }); return (t) => { adultsWalk(ps, t, 7.6, 5, 1, [-4, -9, -14]); pose(s.ruiz, { sit: true, headY: Math.sin(t) * 0.3 }); lookCam(t, [10, 5.5, -1], [9, 5.5, 0], [4, 3.6, 9]); }; };
S.bn_wave = () => { const s = benchSet({ ruizFace: 'smile' }); const ps = [3, 4].map((i) => { const a = avatar(ADULTS.parents[i]); scene.add(a); return a; }); return (t) => { adultsWalk(ps, t, 7.6, 6, 1, [-6, -10]); const up = t > 0.4 && t < DUR * 0.6; pose(s.ruiz, { sit: true, armR: up ? 'up' : null, t: t * 0.4 }); if (t > DUR * 0.6) setFace(s.ruiz, 'sad'); faceCam(t, s.ruiz, { d0: 7, d1: 6, up: 0.4, yaw: 0.4 }); }; };
function lilyPass(s, t, speed = 3, x0 = -2) { if (!s.j) { s.j = avatar({ ...HERO, face: 'neutral' }); scene.add(s.j); s.l = avatar({ ...SIS, face: 'laugh' }); s.l.scale.setScalar(0.72); scene.add(s.l); } const x = x0 + t * speed; s.j.position.set(x, 0.4, 7.2); s.j.rotation.y = Math.PI / 2; s.l.position.set(x + 0.2, 0.4, 9.2); s.l.rotation.y = Math.PI / 2 + 0.6; pose(s.j, { walk: t * 7, amp: 0.5, armL: 'hold' }); pose(s.l, { walk: t * 9, amp: 0.6, armR: 'up', t }); }
S.bn_lily = () => { const s = benchSet({ ruizFace: 'smile' }); return (t) => { lilyPass(s, t, 3, 0); pose(s.ruiz, { sit: true, armR: 'up', t: t * 0.5 }); lookCam(t, [12, 5.5, 0], [11, 5.5, 1], [5, 3.4, 9]); }; };
S.bn_lily2 = () => { const s = benchSet({ ruizFace: 'smile' }); return (t) => { lilyPass(s, t * 0.3, 3, 4.4); s.j.visible = false; s.l.rotation.y = Math.PI * 0.85; faceCam(t, s.l, { d0: 3.6, d1: 3.0, up: 0.2 }); }; };
S.bn_drawing = () => { const s = benchSet({ ruizFace: 'happycry' }); const l = avatar({ ...SIS, face: 'laugh' }); l.scale.setScalar(0.72); l.position.set(6, 0.4, 7.6); l.rotation.y = 0; scene.add(l); const d = plane(1.5, 1.7, drawingTex); scene.add(d); return (t) => { pose(l, { armL: 'forward', armR: 'forward' }); pose(s.ruiz, { sit: true, armL: 'hold', armR: 'hold' }); d.position.set(6, 3.6, lerp(8.6, 9.4, clamp(t / DUR))); d.rotation.set(-0.3, Math.PI, 0); lookCam(t, [10, 6.5, 4], [9.2, 6.2, 5.2], [6, 4, 9.6]); }; };
S.bn_run = () => { const s = benchSet({ ruizFace: 'neutral' }); const j = avatar({ ...HERO, face: 'sad' }); scene.add(j); return (t) => { j.position.set(18 - t * 13, 0.4, 7.4); j.rotation.y = -Math.PI / 2; pose(j, { walk: t * 16, amp: 1.0 }); pose(s.ruiz, { sit: true, headY: clamp((t - 0.6) / 1.5) * -0.8 }); lookCam(t, [-2, 5, 2], [-3, 5, 2.5], [7, 3.5, 9]); }; };
S.rz_night = () => { const s = benchSet({ night: true, ruizFace: 'soft' }); const lamp = new THREE.PointLight(0xffd8a0, 60, 16); lamp.position.set(6, 10, 12); scene.add(lamp); const p = box(0.4, 10, 0.4, 0x333338, 0.05); p.position.set(9, 5, 12.5); scene.add(p); const d = plane(1.5, 1.7, drawingTex); scene.add(d); return (t) => { pose(s.ruiz, { sit: true, armL: 'hold', armR: 'hold', headX: 0.35 }); d.position.set(6, 3.9, 9.2); d.rotation.set(-0.9, Math.PI, 0); lookCam(t, [6.5, 7.2, 1.5], [6.3, 6.8, 3.0], [6, 4.2, 10]); }; };

// ================= rain =================
function rainSet() { const s = benchSet({ rain: true, ruizFace: 'surprised' }); const umb = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 12), mat(0x2a2a3a)); scene.add(umb); s.umb = umb; s.r = rain(1400, 4, 6); return s; }
S.rn_street = () => { const s = rainSet(); s.umb.position.set(6, 7.2, 11.2); const j = avatar({ ...HERO, face: 'sad' }); scene.add(j); return (t) => { s.r(t); j.position.set(18 - t * 11, 0.4, 7.6); j.rotation.y = -Math.PI / 2; pose(j, { walk: t * 15, amp: 1.0 }); pose(s.ruiz, { sit: true, armR: 'hold' }); lookCam(t, [-4, 5, -2], [-3, 4.8, -1], [8, 3.5, 8]); }; };
function fallen(s) { const j = avatar({ ...HERO, face: 'cry' }); j.rotation.set(-Math.PI / 2 + 0.25, 0.5, 0); j.position.set(5, 0.9, 6.2); scene.add(j); pose(j, { armL: 'forward', armR: 'forward' }); for (let i = 0; i < 5; i++) { const p = plane(1.1, 1.4, i === 2 ? textTex(['TARDY', 'SLIP'], { bg: '#ffb5c6', fg: '#a02848', size: 90, w: 400, h: 500 }) : textTex(['- - - -', '- - -'], { bg: '#f8f8f4', fg: '#99a', size: 60, w: 400, h: 500 })); p.rotation.set(-Math.PI / 2, 0, i * 0.7); p.position.set(3 + i * 1.1, 0.45, 4.6 + (i % 2) * 1.3); scene.add(p); } return j; }
S.rn_fall = () => { const s = rainSet(); s.umb.position.set(6, 7.2, 11.2); fallen(s); return (t) => { s.r(t); pose(s.ruiz, { sit: true }); lookCam(t, [0, 7, -2], [1.5, 6, 0], [5, 1, 6]); }; };
function ruizCrouch(s) { s.ruiz.position.set(7.0, -0.9, 7.2); s.ruiz.rotation.y = -Math.PI / 2 - 0.3; pose(s.ruiz, { sit: true, armR: 'up' }); s.ruiz.userData.arms[1].rotation.set(0, 0, 2.2); s.umb.position.set(5.6, 6.6, 6.6); }
S.rn_help = () => { const s = rainSet(); const j = avatar({ ...HERO, face: 'sad' }); j.position.set(4.6, -0.6, 6.6); j.rotation.y = Math.PI / 2 + 0.3; scene.add(j); pose(j, { sit: true }); ruizCrouch(s); setFace(s.ruiz, 'soft'); return (t) => { s.r(t); pose(s.ruiz, { sit: true, armL: 'forward' }); s.ruiz.userData.arms[1].rotation.set(0, 0, 2.2); lookCam(t, [2, 6.5, -2.5], [2.5, 6, -1.2], [5.6, 3.4, 6.8]); }; };
S.rn_slip = () => { const s = rainSet(); fallen(s).visible = false; s.umb.visible = false; return (t) => { s.r(t); lookCam(t, [5.4, 3.2, 2.4], [5.3, 2.4, 3.2], [5.2, 0.45, 4.6]); }; };
S.rn_ask = () => { const s = rainSet(); ruizCrouch(s); setFace(s.ruiz, 'soft'); return (t) => { s.r(t); talk(s.ruiz, t, 'soft', 'talk'); pose(s.ruiz, { sit: true }); s.ruiz.userData.arms[1].rotation.set(0, 0, 2.2); faceCam(t, s.ruiz, { d0: 4.6, d1: 3.8, up: 0.2 }); }; };
S.rn_nod = () => { const s = rainSet(); const j = avatar({ ...HERO, face: 'sad' }); j.position.set(4.6, -0.6, 6.6); j.rotation.y = Math.PI / 2 + 0.3; scene.add(j); s.umb.position.set(5.6, 6.6, 6.6); return (t) => { s.r(t); pose(j, { sit: true, headX: Math.max(0, Math.sin(t * 5)) * 0.35 }); faceCam(t, j, { d0: 4.2, d1: 3.5, up: 0.4 }); }; };

// ================= crossing guard =================
function guardSet() {
  newScene(MORNING_SKY(), [0xf4d8c0, 50, 150]);
  outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(30, 35, -25));
  ground(0x6aa64c);
  schoolBuilding(0, -26, 'SUNNY ELEMENTARY', 0xf0c860, 34, 10, 7, 55);
  fenceRow(-40, -4, -6, 0x5a5a66, 3.2); fenceRow(4, 40, -6, 0x5a5a66, 3.2);
  road(14);
  for (let i = 0; i < 8; i++) house(-60 + i * 16, 30, 11, 9, 7 + (i % 3), [0xe8dcc4, 0xc9d9ea, 0xefcfc0, 0xd3e4c8][i % 4], [0x8a3a30, 0x3e4a70, 0x5a3c28][i % 3], Math.PI);
  const r = avatar(ADULTS.ruizVest); scene.add(r);
  const sign = new THREE.Group(); const st = box(0.15, 3.4, 0.15, 0xaaaaaa, 0.02); sign.add(st); const oct = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 8), mat(0xd82a2a)); oct.rotation.x = Math.PI / 2; oct.position.y = 1.9; sign.add(oct); const sl = plane(1.3, 0.5, textTex('STOP', { bg: '#d82a2a', fg: '#fff', size: 180, w: 520, h: 200 })); sl.position.set(0, 1.9, 0.07); sign.add(sl);
  attach(r, 0, sign, -1.9);
  const j = avatar({ ...HERO, face: 'smile' }); scene.add(j);
  const l = avatar({ ...SIS, face: 'laugh' }); l.scale.setScalar(0.72); scene.add(l);
  return { r, j, l };
}
S.gd_vest = () => { const s = guardSet(); s.j.visible = s.l.visible = false; s.r.position.set(2, 0, 2); s.r.rotation.y = 0.3; return (t) => { pose(s.r, { armL: 'hold' }); faceCam(t, s.r, { d0: 9, d1: 7, up: 1.0, look: -1.0 }); }; };
S.gd_hand = () => { const s = guardSet(); s.r.position.set(2.5, 0, 2); s.r.rotation.y = -Math.PI / 2; s.j.position.set(-3.2, 0, 2.6); s.j.rotation.y = Math.PI / 2; s.l.position.set(-0.4, 0, 2.2); s.l.rotation.y = Math.PI / 2; return (t) => { pose(s.r, { armL: 'hold', armR: 'forward' }); pose(s.j, { armR: 'up', t }); pose(s.l, { armR: 'forward', armL: 'up', t }); lookCam(t, [-1, 6, 14], [-0.5, 5.5, 12], [-0.3, 3.5, 2]); }; };
S.gd_run = () => { const s = guardSet(); s.r.position.set(2.5, 0, 2); s.r.rotation.y = Math.PI; s.l.position.set(1, 0, 1.4); s.l.rotation.y = Math.PI; return (t) => { s.j.position.set(-3 - t * 12, 0.4, 8.6); s.j.rotation.y = -Math.PI / 2; pose(s.j, { walk: t * 16, amp: 1.0 }); pose(s.r, { armL: 'hold' }); lookCam(t, [8, 6, 22], [6, 6, 22], [-3 - t * 6, 3, 8]); }; };
S.gd_walk = () => { const s = guardSet(); s.j.visible = false; return (t) => { const z = lerp(2, -4.5, t / DUR); s.r.position.set(1.2, 0, z); s.r.rotation.y = Math.PI; s.l.position.set(-0.8, 0, z); s.l.rotation.y = Math.PI; pose(s.r, { walk: t * 6, amp: 0.4, armL: 'hold', armR: 'hold' }); pose(s.l, { walk: t * 8, amp: 0.5, armL: 'hold' }); s.l.userData.head.rotation.y = Math.PI * 0; lookCam(t, [0, 7, 14], [0, 6.5, 11], [0, 3, -2]); }; };
S.gd_final = () => { const s = guardSet(); s.j.visible = false; s.l.position.set(-1, 0, -12); s.l.rotation.y = 0; s.r.position.set(1.5, 0, -5.5); s.r.rotation.y = Math.PI; setFace(s.r, 'happycry'); return (t) => { pose(s.r, { armR: 'up', armL: 'hold', t: t * 0.6 }); pose(s.l, { armR: 'up', t }); lookCam(t, [8, 8, 14], [5, 14, 22], [0, 4, -6]); }; };

// ================= harlow: parking + dark class =================
S.pk_lot = () => {
  newScene(gradTex([[0, '#8ab2e6'], [0.6, '#f0c8a0'], [1, '#ffb070']]), [0xf0c8a8, 60, 160]);
  outdoorLights(0xffc890, 2.4, 0xcadcf0, 0x6c8a5a, 1.0, V(-40, 20, 30));
  ground(0x6aa64c); schoolBuilding(0, -24, 'TOWN HIGH SCHOOL', 0xb85a44, 40, 14, 4, 0);
  const lot = box(60, 0.1, 24, 0x55555c, 0); lot.position.set(0, 0.05, 2); scene.add(lot);
  for (let x = -24; x <= 24; x += 6) { const ln = box(0.25, 0.12, 6, 0xf0f0f0, 0); ln.position.set(x, 0.07, -4); scene.add(ln); }
  const cs = [car(-18, -4, Math.PI / 2, 0xd04040), car(-6, -4, Math.PI / 2, 0x3a6ab0), car(12, -4, Math.PI / 2, 0x50a060), car(-12, 8, -Math.PI / 2, 0xe0e0e8)];
  const pairs = [];
  [[-16, 0], [-4, 1], [14, 2]].forEach(([x, i]) => { const a = avatar({ ...ADULTS.parents[i], face: 'smile' }); a.position.set(x, 0, 0); a.rotation.y = Math.PI; scene.add(a); const k = avatar({ ...KIDS[i + 1], face: 'laugh' }); k.scale.setScalar(0.72); k.position.set(x, 0, -1.4); scene.add(k); pairs.push([a, k]); });
  const h = avatar({ ...TEACHER, face: 'sad' }); scene.add(h);
  return (t) => { pairs.forEach(([a, k]) => { pose(a, { armL: 'hug', armR: 'hug' }); pose(k, { armL: 'hug', armR: 'hug' }); }); h.position.set(lerp(4, 8, t / DUR), 0, 6); h.rotation.y = Math.PI / 2; pose(h, { walk: t * 5, amp: 0.35 }); lookCam(t, [26, 9, 22], [22, 8, 20], [0, 3, 0]); };
};
function darkClass() { const c = cls('tardy', { night: true, clock: [9, 40] }); c.kids.forEach((k) => k.visible = false); const dk = box(6, 0.3, 3.4, 0x8a6444, 0.05); dk.position.set(9, 3.4, -9.4); scene.add(dk); for (const sx of [-1, 1]) { const l = box(0.3, 3.4, 3.2, 0x6a4a34, 0.03); l.position.set(9 + sx * 2.7, 1.7, -9.4); scene.add(l); } const lamp = new THREE.PointLight(0xffd090, 45, 14); lamp.position.set(11, 6.5, -9.6); scene.add(lamp); const ls = box(1.4, 0.8, 1.4, 0x2a5a3a, 0.2); ls.position.set(11, 5.6, -10.0); scene.add(ls); const pp = plane(1.6, 1.2, textTex(['A+  B  C-'], { bg: '#fdfcf4', fg: '#c03030', size: 80, w: 500, h: 360 })); pp.rotation.x = -Math.PI / 2; pp.position.set(8.6, 3.57, -9.0); scene.add(pp); chair(9, -12, 0, 0x6a6a72); const h = avatar({ ...TEACHER, face: 'neutral' }); seat(h, 9, -11.8, 0); return h; }
S.dk_class = () => { const h = darkClass(); return (t) => { pose(h, { sit: true, armL: 'hold', armR: 'hold', headX: 0.25 }); lookCam(t, [-6, 9, 14], [-4, 8.5, 11], [7, 4, -11]); }; };
S.dk_board = () => { const h = darkClass(); const bl = new THREE.PointLight(0xffd8a0, 25, 14); bl.position.set(-5, 9, -14); scene.add(bl); return (t) => lookCam(t, [-5.2, 9.6, -12.5], [-5.6, 9.6, -14], [-5.6, 9.8, -19.7]); };
S.dk_face = () => { const h = darkClass(); setFace(h, 'sad'); return (t) => { pose(h, { sit: true, armL: 'hold', armR: 'hold', headX: 0.1 }); faceCam(t, h, { d0: 4.0, d1: 3.2, up: 0.3, yaw: 0.35 }); }; };

// ================= harlow: hospital cart / nurse =================
function cart() { const g = new THREE.Group(); const b = box(3, 2.2, 1.6, 0x8a6a4a, 0.1); b.position.y = 2.2; g.add(b); [0xc04040, 0x3a6ab0, 0x50a060, 0xe0b040, 0x8a5ab0].forEach((c, i) => { const bk = box(0.4, 1.2, 1.2, c, 0.03); bk.position.set(-1.1 + i * 0.5, 3.9, 0); g.add(bk); }); for (const sx of [-1.2, 1.2]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 12), mat(0x222)); w.rotation.z = Math.PI / 2; w.position.set(sx, 0.4, 0); g.add(w); } scene.add(g); return g; }
S.hc_cart = () => { hhSet({}); const h = avatar({ ...TEACHER, face: 'smile' }); scene.add(h); const c = cart(); return (t) => { const z = lerp(6, -2, t / DUR); h.position.set(1, 0, z + 3.2); h.rotation.y = Math.PI; c.position.set(1, 0, z); c.rotation.y = Math.PI / 2; pose(h, { walk: t * 5, amp: 0.35, armL: 'forward', armR: 'forward' }); lookCam(t, [5, 7, -10], [4.5, 6.6, -12], [1, 4, 4]); }; };
S.hc_cart2 = () => { hhSet({}); const h = avatar({ ...TEACHER, face: 'soft' }); scene.add(h); const c = cart(); return (t) => { const z = lerp(0, -3, t / DUR); h.position.set(1, 0, z + 3.2); h.rotation.y = Math.PI; c.position.set(1, 0, z); c.rotation.y = Math.PI / 2; pose(h, { walk: t * 5, amp: 0.35, armL: 'forward', armR: 'forward' }); faceCam(t, h, { d0: 6, d1: 5, up: 0.6, yaw: -0.4 }); }; };
function harlowHall(face) { hhSet({}); const h = avatar({ ...TEACHER, face }); h.position.set(-3.6, 0, 8.3); h.rotation.y = -Math.PI / 2 + 0.2; scene.add(h); return h; }
S.hc_shock = () => { const h = harlowHall('surprised'); return (t) => faceCam(t, h, { d0: 4.2, d1: 3.0, up: 0.2 }); };
S.hc_nurse = () => { const h = harlowHall('sad'); const n = avatar(ADULTS.nurse); n.position.set(-1.0, 0, 5.4); n.rotation.y = -0.6; scene.add(n); return (t) => { talk(n, t, 'neutral', 'talk'); h.rotation.y = Math.PI - 0.6; lookCam(t, [4.5, 6.5, 12.5], [4.0, 6.2, 11], [-2.4, 4.6, 6.8]); }; };
S.hc_hand = () => { const h = harlowHall('cry'); return (t) => { h.userData.arms[1].rotation.set(-1.3, 0, -0.7); faceCam(t, h, { d0: 3.8, d1: 3.2, up: 0.2 }); }; };
S.hc_hand2 = () => { const h = harlowHall('cry'); return (t) => { h.userData.arms[1].rotation.set(-1.3, 0, -0.7); h.userData.head.rotation.x = 0.2; faceCam(t, h, { d0: 3.0, d1: 2.6, up: 0.4, yaw: 0.4 }); }; };

// ================= monday =================
S.mn_late = () => { const c = cls('zero', { clock: [8, 21] }); c.hero.visible = false; const j = avatar({ ...HERO, face: 'sad' }); scene.add(j); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(-8, 0, -13); h.rotation.y = 0.5; scene.add(h); return (t) => { j.position.set(3.5, 0, lerp(18, 12, clamp(t / DUR))); j.rotation.y = Math.PI; pose(j, { walk: t * 9, amp: 0.7 }); lookCam(t, [1, 8, -2], [2, 7.5, 0], [3.5, 4.5, 13]); }; };
S.mn_board = () => { cls('zero', { clock: [8, 21] }); return (t) => lookCam(t, [-3, 9.4, -9], [-5, 9.6, -13], [-6, 9.4, -19.7]); };
S.mn_greet = () => { const c = cls('zero', { clock: [8, 21] }); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(3.5, 0, -6.5); h.rotation.y = 0; scene.add(h); return (t) => { talk(h, t, 'smile', 'talk'); pose(h, { armR: 'up', t: t * 0.3 }); faceCam(t, h, { d0: 6, d1: 5, up: 0.6 }); }; };
S.mn_desk = () => { const c = cls('zero'); c.hero.visible = false; const sw = box(1.6, 0.6, 1.2, 0xf0e2c0, 0.2); sw.position.set(7, 3.45, 6.6); scene.add(sw); const n = plane(1.2, 0.8, textTex(['Glad', "you're here."], { bg: '#fff6c0', fg: '#333', size: 70, w: 600, h: 400, font: '"Comic Relief", sans-serif' })); n.rotation.x = -Math.PI / 2; n.position.set(5.8, 3.15, 7.0); scene.add(n); return (t) => lookCam(t, [7.5, 7.4, 2.5], [7.2, 6.2, 4.0], [6.6, 3.3, 6.8]); };
S.mn_quote = () => { cls('quote'); return (t) => lookCam(t, [0, 9, -6], [-2, 9.2, -10], [-3.5, 9.4, -19.7]); };
S.mn_smile = () => { const c = cls('quote'); setFace(c.hero, 'smile'); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(-3, 0, -12.5); h.rotation.y = 0.6; scene.add(h); return (t) => { pose(c.hero, { sit: true, armR: 'forward' }); faceCam(t, h, { d0: 6.5, d1: 5.2, up: 0.4, yaw: 0.2 }); }; };

// ================= mom finale =================
S.gt_moms = () => { const s = guardSet(); s.r.visible = s.j.visible = s.l.visible = false; const pairs = []; [[-6, 0], [-1, 1], [4, 3], [9, 5]].forEach(([x, i]) => { const a = avatar({ ...ADULTS.parents[i], face: 'smile' }); a.position.set(x, 0, -3); a.rotation.y = 0.2; scene.add(a); const k = avatar({ ...KIDS[i % 6], face: 'laugh' }); k.scale.setScalar(0.72); k.position.set(x, 0, -2.0); k.rotation.y = Math.PI; scene.add(k); pairs.push([a, k]); }); return (t) => { pairs.forEach(([a, k]) => { pose(a, { armL: 'hug', armR: 'hug' }); pose(k, { armL: 'hug', armR: 'hug' }); }); lookCam(t, [-4, 6, 12], [3, 6.5, 12], [1, 3.5, -3]); }; };
S.hx_ext = () => { newScene(MORNING_SKY(), [0xf4d8c0, 60, 180]); outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(-30, 35, 30)); ground(0x6aa64c); road(18); hospitalBldg(0, -4, 0); return (t) => lookCam(t, [6, 6, 46], [4, 12, 26], [0, 10, -2], [2, 12, 2]); };
function windowView(o = {}) { streetSet(); const fr = new THREE.Group(); const fc = 0xf6f6f6; [[0, 2.2, 7.6, 0.4], [0, -2.2, 7.6, 0.4], [-3.6, 0, 0.4, 4.8], [3.6, 0, 0.4, 4.8], [0, 0, 0.25, 4.6]].forEach(([x, y, w, h]) => { const b = box(w, h, 0.3, fc, 0.03); b.position.set(x, y, 0); fr.add(b); }); scene.add(fr); return fr; }
function winCam(t, fr, look) { camera.position.set(10, 24, -24); camera.lookAt(...look); fr.position.copy(camera.position).add(camera.getWorldDirection(V(0, 0, 0)).multiplyScalar(4.0)); fr.quaternion.copy(camera.quaternion); }
S.wv_walk = () => { const fr = windowView(); const j = avatar({ ...HERO, face: 'neutral' }); const l = avatar(SIS); l.scale.setScalar(0.72); scene.add(j); scene.add(l); return (t) => { const x = -4 + t * 3; j.position.set(x, 0.4, 8.6); l.position.set(x, 0.4, 6.6); j.rotation.y = l.rotation.y = Math.PI / 2; pose(j, { walk: t * 7, amp: 0.5 }); pose(l, { walk: t * 9, amp: 0.6 }); winCam(t, fr, [x + 2, 0, 7]); }; };
S.wv_run = () => { const fr = windowView(); const j = avatar({ ...HERO, face: 'sad' }); scene.add(j); return (t) => { const x = 22 - t * 12; j.position.set(x, 0.4, 8.6); j.rotation.y = -Math.PI / 2; pose(j, { walk: t * 16, amp: 1 }); winCam(t, fr, [lerp(14, 4, t / DUR), 0, 7]); }; };
S.wv_ruiz = () => { const fr = windowView(); const r = avatar(ADULTS.ruizVest); const l = avatar(SIS); l.scale.setScalar(0.72); scene.add(r); scene.add(l); return (t) => { const x = -2 + t * 2.5; r.position.set(x, 0.4, 8.8); l.position.set(x, 0.4, 7.0); r.rotation.y = l.rotation.y = Math.PI / 2; pose(r, { walk: t * 6, amp: 0.4 }); pose(l, { walk: t * 8, amp: 0.5, armR: 'up', t }); winCam(t, fr, [x + 1, 0, 7]); }; };
S.wv_boys = () => { const fr = windowView(); const j = avatar({ ...HERO, face: 'smile' }); const m = avatar(MARCUS); scene.add(j); scene.add(m); return (t) => { const x = 18 - t * 9; j.position.set(x, 0.4, 8.8); m.position.set(x + 1, 0.4, 6.4); j.rotation.y = m.rotation.y = -Math.PI / 2; pose(j, { walk: t * 13, amp: 0.9 }); pose(m, { walk: t * 13 + 1, amp: 0.9 }); winCam(t, fr, [x - 2, 0, 7]); }; };
function famWalk(t, s, x, speed) { s.m.position.set(x, 0.4, 8.6); s.l.position.set(x + 0.3, 0.4, 6.6); s.j.position.set(x, 0.4, 10.6); [s.m, s.l, s.j].forEach((a) => a.rotation.y = Math.PI / 2); pose(s.m, { walk: t * 6, amp: 0.4, armL: 'hold', armR: 'hold' }); pose(s.l, { walk: t * 8, amp: 0.5, armL: 'hold' }); pose(s.j, { walk: t * 6, amp: 0.4, armR: 'hold' }); }
function famSet(sun = true) { streetSet(); const m = avatar(ADULTS.momCoat); const l = avatar({ ...SIS, face: 'laugh' }); l.scale.setScalar(0.72); const j = avatar({ ...HERO, face: 'smile' }); [m, l, j].forEach((a) => scene.add(a)); return { m, l, j }; }
S.fw_three = () => { const s = famSet(); return (t) => { const x = t * 4; famWalk(t, s, x); lookCam(t, [x + 13, 4.6, 1.5], [x + 12, 5, 1.8], [x + 1, 3.8, 8.6], [x + 1.4, 3.8, 8.6], false); }; };
S.fw_ruiz = () => { const s = famSet(); const r = avatar(ADULTS.ruizVest); r.position.set(14, 0.4, 11.6); r.rotation.y = -Math.PI / 2 - 0.5; scene.add(r); return (t) => { const x = 2 + t * 4; famWalk(t, s, x); pose(r, { armR: 'up', t }); faceCam(t, r, { d0: 8, d1: 6.5, up: 0.6, yaw: 0.2 }); }; };
S.fw_hug = () => { const s = guardSet(); s.r.position.set(6, 0, 3); s.r.rotation.y = -0.4; s.j.position.set(-2.6, 0, 3.2); s.j.rotation.y = 0.3; const m = avatar({ ...ADULTS.momCoat, face: 'happycry' }); m.position.set(0, 0, 1.4); m.rotation.y = Math.PI; scene.add(m); s.l.position.set(0, 0, -0.1); s.l.rotation.y = 0; return (t) => { pose(m, { armL: 'hug', armR: 'hug' }); pose(s.l, { armL: 'hug', armR: 'hug' }); pose(s.r, { armL: 'hold', armR: 'up', t: t * 0.5 }); lookCam(t, [-1.5, 5.5, -9], [-1, 5.2, -7.5], [0, 3.4, 1]); }; };
S.fw_son = () => { const s = famSet(); s.l.visible = false; return (t) => { const x = t * 4; s.m.position.set(x, 0.4, 8.6); s.j.position.set(x, 0.4, 10.6); [s.m, s.j].forEach((a) => a.rotation.y = Math.PI / 2); pose(s.m, { walk: t * 6, amp: 0.4, armL: 'hold' }); pose(s.j, { walk: t * 6, amp: 0.4, armR: 'hold' }); s.m.userData.head.rotation.y = -0.4; s.j.userData.head.rotation.y = 0.4; lookCam(t, [x - 9, 5, 4], [x - 9.5, 5.2, 4], [x, 4.2, 9.6], [x, 4.2, 9.6], false); }; };
S.fw_door = () => { newScene(MORNING_SKY(), [0xf4d8c0, 60, 160]); outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(-30, 35, 30)); ground(); schoolBuilding(0, -20, 'TOWN HIGH SCHOOL', 0xb85a44, 40, 14, 7, 58); const path = box(9, 0.12, 40, 0xc4c2bc, 0); path.position.set(0, 0.06, 0); scene.add(path); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(-5, 0, -11.5); h.rotation.y = 0.3; scene.add(h); const j = avatar({ ...HERO, face: 'smile' }); scene.add(j); return (t) => { j.position.set(0.5, 0, lerp(4, -9, t / DUR)); j.rotation.y = Math.PI; pose(j, { walk: t * 7, amp: 0.5 }); pose(h, { armR: 'up', t: t * 0.4 }); lookCam(t, [4, 5, 18], [3, 9, 14], [0, 6, -10], [0, 17, -14]); }; };
S.fw_seat = () => { const c = cls('ontime', { clock: [7, 59] }); c.kids.forEach((k) => setFace(k, 'smile')); setFace(c.hero, 'smile'); setFace(c.marcus, 'laugh'); c.marcus.rotation.y = 0.6; return (t) => { pose(c.marcus, { sit: true, armR: 'up', t }); lookCam(t, [-4, 9, -12], [-3, 8.5, -10], [4, 4, 7]); }; };
S.fw_board = () => { cls('ontime', { clock: [7, 59] }); return (t) => lookCam(t, [-2, 9.4, -9], [-4.6, 9.6, -13.5], [-5.8, 9.4, -19.7]); };
S.fw_smile = () => { const c = cls('ontime', { clock: [8, 0] }); setFace(c.hero, 'smile'); return (t) => { pose(c.hero, { sit: true }); faceCam(t, c.hero, { d0: 5.2, d1: 3.8, up: 0.5 }); }; };

S.tbc = () => { newScene(new THREE.Color(0x000000)); return (t) => { camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0); }; };

// ================= season 2 helpers =================
const DANNY = { shirt: 0xc0392b, pants: 0x2a3a5a, skin: 0xf0c8a0, hair: 'short', hairColor: 0x6a4a2a, glasses: true, hoodie: true, face: 'sad' };
const SOPHIE = { ...KIDS[2], face: 'neutral' };
const MIA = { shirt: 0xb8a0e0, pants: 0xb8a0e0, skin: 0xf0c8a0, hair: 'pigtails', hairColor: 0x6a3a20, short: true, face: 'sad' };
const ROSA = { ...ADULTS.nurse, face: 'soft' };
const CATCHER = { shirt: 0x5a6a3a, pants: 0x3a3a30, skin: 0xe0b890, hair: 'short', hairColor: 0x3a2a1a, cap: 0x4a5a2a, face: 'neutral' };
const LITTLE = { shirt: 0x6ab0e0, pants: 0x3a4a6a, skin: 0xd9a77e, hair: 'short', hairColor: 0x2a1a10, short: true, face: 'sleep' };

function dog(o = {}) {
  const g = new THREE.Group(); const c = o.color || 0xd8a060; const dark = 0x6a4428;
  const body = box(1.3, 1.2, 2.6, c, 0.3); body.position.y = 1.75; g.add(body);
  const head = new THREE.Group(); head.position.set(0, 2.7, 1.45); g.add(head);
  const hb = box(1.25, 1.15, 1.15, c, 0.32); head.add(hb);
  const sn = box(0.75, 0.5, 0.6, 0xf0d0a0, 0.15); sn.position.set(0, -0.2, 0.7); head.add(sn);
  const nose = box(0.3, 0.22, 0.15, 0x111111, 0.06); nose.position.set(0, -0.05, 1.02); head.add(nose);
  for (const s of [-1, 1]) {
    const e = box(0.16, 0.2, 0.06, 0x111111, 0.04); e.position.set(s * 0.3, 0.18, 0.58); head.add(e);
    const ear = box(0.32, 0.7, 0.35, dark, 0.12); ear.position.set(s * 0.62, 0.25, -0.05); ear.rotation.z = s * 0.25; head.add(ear);
  }
  const legs = [];
  for (const [x, z] of [[-0.42, 0.9], [0.42, 0.9], [-0.42, -0.9], [0.42, -0.9]]) { const p = new THREE.Group(); p.position.set(x, 1.3, z); const l = box(0.38, 1.3, 0.38, c, 0.1); l.position.y = -0.65; p.add(l); const paw = box(0.42, 0.22, 0.5, 0xf0d0a0, 0.08); paw.position.set(0, -1.2, 0.06); p.add(paw); g.add(p); legs.push(p); }
  const tail = new THREE.Group(); tail.position.set(0, 2.15, -1.25); const tb = box(0.22, 1.0, 0.22, c, 0.08); tb.position.y = 0.5; tail.add(tb); tail.rotation.x = -0.7; g.add(tail);
  if (o.collar) { const col = box(1.32, 0.22, 1.22, 0xd02a2a, 0.08); col.position.set(0, -0.62, -0.05); head.add(col); const tag = plane(0.7, 0.45, textTex('BISCUIT', { bg: '#f2c94c', fg: '#5a3a10', size: 110, w: 512, h: 300 })); tag.position.set(0, -0.92, 0.6); head.add(tag); }
  if (o.vest) { const v = box(1.45, 0.75, 1.7, 0xff7a1a, 0.15); v.position.set(0, 2.05, 0.1); g.add(v); const st = box(1.48, 0.15, 1.72, 0xe8f0a0, 0.03); st.position.set(0, 2.05, 0.1); g.add(st); }
  g.userData = { legs, tail, head };
  return g;
}
function dogPose(d, t, o = {}) {
  const { legs, tail, head } = d.userData;
  const ph = o.walk;
  legs.forEach((l, i) => { l.rotation.x = ph !== undefined ? Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 : 0; });
  if (o.sit) { legs[2].rotation.x = legs[3].rotation.x = 1.2; legs[0].rotation.x = legs[1].rotation.x = -0.25; d.rotation.x = -0.45; }
  if (o.lie) { legs[0].rotation.x = legs[1].rotation.x = -1.45; legs[2].rotation.x = legs[3].rotation.x = 1.45; }
  tail.rotation.z = o.wag === false ? 0 : Math.sin(t * (o.fast ? 22 : 12)) * 0.6;
  tail.rotation.x = o.droop ? 0.6 : -0.7;
  head.rotation.set(o.headX || 0, o.headY || 0, o.headZ || 0);
}
function snow(n = 900, cx = 0, cz = 0) {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
  const seeds = []; for (let i = 0; i < n; i++) seeds.push([Math.random() * 40 - 20, Math.random() * 20, Math.random() * 30 - 15, Math.random() * 6]);
  scene.add(m); const d = new THREE.Object3D();
  return (t) => { seeds.forEach(([x, y, z, ph], i) => { d.position.set(cx + x + Math.sin(t + ph) * 0.6, ((y - t * 2.5) % 20 + 20) % 20, cz + z); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; };
}
function leash() { const g = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 1, 0)]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x222222 })); scene.add(l); return (a, b) => { g.setFromPoints([a, b]); }; }
function handPos(av, arm = 1) { scene.updateMatrixWorld(); return av.userData.arms[arm].localToWorld(V(0, -2.0, 0)); }
function van(x, z, ry, text) {
  const g = new THREE.Group();
  const b = box(8, 4.2, 3.4, 0xf2f2f2, 0.3); b.position.set(-1, 2.6, 0); g.add(b);
  const cab = box(2.6, 3.2, 3.2, 0xf2f2f2, 0.3); cab.position.set(4.1, 2.1, 0); g.add(cab);
  const ws = box(0.2, 1.4, 2.8, 0x9ccbea, 0.05); ws.position.set(5.4, 2.9, 0); g.add(ws);
  for (const sx of [-3.5, 3.6]) for (const sz of [-1.6, 1.6]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 16), mat(0x1a1a1e)); w.rotation.x = Math.PI / 2; w.position.set(sx, 0.7, sz); g.add(w); }
  if (text) for (const s of [-1, 1]) { const p = plane(6.5, 1.4, textTex(text, { bg: '#f2f2f2', fg: '#1a5aa0', size: 120, w: 1400, h: 300 })); p.position.set(-1, 3.0, s * 1.72); p.rotation.y = s > 0 ? 0 : Math.PI; g.add(p); }
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
function notes() { const tex = textTex('♪', { bg: 'rgba(0,0,0,0)', fg: '#ffe680', size: 200, w: 256, h: 256 }); const arr = []; for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); scene.add(p); arr.push(p); } return (t, origin) => { arr.forEach((p, i) => { const u = (t * 0.4 + i / 6) % 1; p.position.set(origin.x + Math.sin(i * 2.3 + t) * 1.2, origin.y + u * 3.5, origin.z + 0.4); p.material.opacity = 1 - u; p.lookAt(camera.position); }); }; }
function lockerHall() {
  newScene(new THREE.Color(0x222222));
  indoorLights(0xfff6e8, 1.4, 1.0, V(10, 20, 20));
  room(26, 60, 13, 0xe6e0cc, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#cfcac0', '#b2ada2', 30), roughness: 0.4 }) });
  for (const s of [-1, 1]) for (let z = -28; z < 28; z += 2.2) { const l = box(0.9, 8, 2.1, 0x3d6fc2, 0.05); l.position.set(s * 12.5, 4, z); scene.add(l); }
}
function cafSet2() {
  newScene(new THREE.Color(0));
  indoorLights(0xfff2e0, 1.5, 1.0, V(-10, 20, 12));
  room(44, 40, 15, 0xe6d8b8, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#d8d0c0', '#c0b8a8', 30), roughness: 0.4 }) });
  for (const tz of [-8, 6]) { const tb = box(22, 0.3, 4, 0xd8dce0, 0.05); tb.position.set(0, 3.0, tz); scene.add(tb); for (const sz of [-1, 1]) { const b = box(22, 0.3, 1.4, 0x5a8ac0, 0.05); b.position.set(0, 1.9, tz + sz * 3); scene.add(b); } for (const sx of [-10, 10]) { const l = box(0.3, 3, 0.3, 0x777777, 0.02); l.position.set(sx, 1.5, tz); scene.add(l); } }
  const crowd = []; [[-8, 0], [-4, 2], [0, 4], [4, 3]].forEach(([x, i]) => { const a = avatar({ ...KIDS[i], face: 'laugh' }); seat(a, x, -11.1, 0); crowd.push(a); });
  const dn = avatar(DANNY); seat(dn, -7, 2.8, 0);
  const tray = box(2.4, 0.15, 1.6, 0x4a7ab0, 0.03); tray.position.set(-7, 3.25, 4.6); scene.add(tray);
  return { crowd, dn };
}
function bobHeads(list, t) { list.forEach((k, i) => { k.userData.head.position.y = 4.7 + Math.abs(Math.sin(t * 12 + i)) * 0.12; }); }

// ================= danny =================
S.dn_cafwide = () => { const s = cafSet2(); return (t) => { bobHeads(s.crowd, t); lookCam(t, [14, 11, 18], [10, 10, 16], [-2, 3, -1]); }; };
S.dn_alone = () => { const s = cafSet2(); return (t) => { pose(s.dn, { sit: true, headX: 0.25 }); faceCam(t, s.dn, { d0: 5, d1: 4, up: 0.6 }); }; };
S.dn_moving = () => { streetSet(); const v = van(-6, 12.5, 0, 'MOVING'); const d = avatar(DANNY); d.position.set(1, 0.4, 9); d.rotation.y = 0.4; scene.add(d); const bx = box(1.8, 1.4, 1.4, 0xc8a070, 0.05); scene.add(bx); return (t) => { pose(d, { armL: 'forward', armR: 'forward' }); bx.position.copy(handPos(d, 0)).add(V(1.0, 0.3, 0.4)); lookCam(t, [8, 6, 0], [6, 6.5, 1], [-1, 4, 11]); }; };
S.dn_intro = () => { const c = cls('tardy'); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(-1, 0, -12); scene.add(h); const d = avatar(DANNY); d.position.set(3, 0, -12); scene.add(d); return (t) => { talk(h, t, 'smile', 'talk'); pose(h, { armR: 'point' }); h.userData.arms[1].rotation.set(-0.4, 0, 1.2); lookCam(t, [1, 7, 4], [1, 6.6, 1], [1, 4.5, -12]); }; };
S.dn_whisper = () => { const c = cls('tardy'); c.kids.forEach((k, i) => { setFace(k, 'neutral'); }); return (t) => { c.kids.forEach((k, i) => { k.userData.head.rotation.y = Math.sin(t * 3 + i) * 0.4; }); lookCam(t, [1, 6.5, -11], [1, 6.5, -9], [1, 4.5, 6]); }; };
S.dn_tray = () => { const s = cafSet2(); return (t) => { pose(s.dn, { sit: true, armR: 'forward', headX: 0.3 }); lookCam(t, [-2, 6, 12], [-3, 5.8, 10.5], [-7, 4, 3.5]); }; };
S.dn_floor = () => { lockerHall(); const d = avatar(DANNY); d.position.set(-10.8, -1.0, -4); d.rotation.y = Math.PI / 2; scene.add(d); const tr = box(2.0, 0.15, 1.4, 0x4a7ab0, 0.03); tr.position.set(-8.4, 0.5, -4); scene.add(tr); return (t) => { pose(d, { sit: true, armL: 'forward', headX: 0.3 }); lookCam(t, [-2, 5.5, 3], [-3.5, 4.8, 1.5], [-10, 2.6, -4]); }; };
S.dn_cliff = () => { const s = cafSet2(); setFace(s.dn, 'sad'); const tr = box(2.4, 0.15, 1.6, 0x3aa060, 0.03); scene.add(tr); return (t) => { pose(s.dn, { sit: true, headX: 0.2 }); const p = clamp((t - DUR * 0.4) / (DUR * 0.4)); tr.position.set(lerp(-1, -3.8, p), 3.25, 4.6); if (p > 0.8) setFace(s.dn, 'surprised'); lookCam(t, [-5.5, 6.4, 11], [-5.6, 6.0, 9.6], [-5.6, 3.8, 3.5]); }; };
function dnTable(withJay = false, faces = {}) { const s = cafSet2(); const m = avatar({ ...MARCUS, face: faces.m || 'smile' }); seat(m, -3.6, 2.8, 0); const tr = box(2.4, 0.15, 1.6, 0x3aa060, 0.03); tr.position.set(-3.6, 3.25, 4.6); scene.add(tr); let j = null; if (withJay) { j = avatar({ ...HERO, face: faces.j || 'laugh' }); seat(j, -5.4, 9.2, Math.PI); } setFace(s.dn, faces.d || 'soft'); return { ...s, m, j }; }
S.dn_marcus = () => { const s = cafSet2(); const m = avatar({ ...MARCUS, face: 'smile' }); scene.add(m); setFace(s.dn, 'surprised'); return (t) => { const p = clamp(t / (DUR * 0.6)); if (p < 1) { m.position.set(lerp(4, -3.6, p), 0, 2.4); m.rotation.y = -Math.PI / 2; pose(m, { walk: t * 7, amp: 0.5 }); } else { m.position.set(-3.6, -0.05, 2.8); m.rotation.y = 0; pose(m, { sit: true }); } pose(s.dn, { sit: true, headY: 0.4 }); lookCam(t, [-4, 7, 13], [-4.5, 6.6, 11.5], [-5, 4, 3]); }; };
S.dn_mtalk = () => { const s = dnTable(); return (t) => { talk(s.m, t, 'smile', 'talk'); pose(s.m, { sit: true }); s.m.userData.head.rotation.y = -0.4; faceCam(t, s.m, { d0: 5, d1: 4.2, up: 0.5, yaw: -0.3 }); }; };
S.dn_face = () => { const s = dnTable(false, { d: 'surprised' }); return (t) => { if (t > DUR * 0.6) setFace(s.dn, 'soft'); pose(s.dn, { sit: true }); s.dn.userData.head.rotation.y = 0.4; faceCam(t, s.dn, { d0: 4.2, d1: 3.6, up: 0.4, yaw: 0.3 }); }; };
S.dn_mtalk2 = () => { const s = dnTable(); setFace(s.m, 'soft'); return (t) => { talk(s.m, t, 'soft', 'talk'); pose(s.m, { sit: true }); s.m.userData.head.rotation.y = -0.4; faceCam(t, s.m, { d0: 4.2, d1: 3.6, up: 0.4, yaw: -0.3 }); }; };
S.dn_jay = () => { const s = dnTable(); const j = avatar({ ...HERO, face: 'smile' }); scene.add(j); return (t) => { const p = clamp(t / (DUR * 0.6)); if (p < 1) { j.position.set(lerp(6, -5.4, p), 0, 9.6); j.rotation.y = -Math.PI / 2; pose(j, { walk: t * 7, amp: 0.5 }); } else { j.position.set(-5.4, -0.05, 9.0); j.rotation.y = Math.PI; pose(j, { sit: true }); } pose(s.m, { sit: true }); pose(s.dn, { sit: true }); lookCam(t, [4, 9, -2], [3, 8.5, -1], [-5, 3.5, 6]); }; };
S.dn_laugh = () => { const s = dnTable(true, { d: 'laugh', m: 'laugh', j: 'laugh' }); return (t) => { [s.dn, s.m].forEach((a) => pose(a, { sit: true })); bobHeads([s.dn, s.m, s.j], t); lookCam(t, [4, 7, 12], [3, 6.6, 11], [-5, 4.3, 5]); }; };
S.dn_full = () => { const s = dnTable(true, { d: 'laugh', m: 'laugh', j: 'laugh' }); const extra = [avatar({ ...SOPHIE, face: 'laugh' }), avatar({ ...KIDS[5], face: 'laugh' }), avatar({ ...KIDS[3], face: 'laugh' })]; seat(extra[0], -1.8, 9.2, Math.PI); seat(extra[1], 1.8, 9.2, Math.PI); seat(extra[2], 0, 2.8, 0); return (t) => { bobHeads([s.dn, s.m, s.j, ...extra], t); lookCam(t, [8, 14, 18], [6, 16, 20], [-2, 3, 6]); }; };
S.dn_smile = () => { const s = dnTable(true, { d: 'laugh' }); return (t) => { pose(s.dn, { sit: true }); faceCam(t, s.dn, { d0: 4.6, d1: 3.6, up: 0.4 }); }; };

// ================= rosa =================
function nightHall() { hhSet({ night: true }); const desk = box(6, 3.6, 2.4, 0xd0d8e0, 0.1); desk.position.set(3.5, 1.8, -14); scene.add(desk); const mon = box(1.8, 1.2, 0.2, 0x222228, 0.05); mon.position.set(5.6, 4.3, -14.4); scene.add(mon); }
S.rs_ext = () => { newScene(gradTex([[0, '#0a1030'], [1, '#2a2a5a']]), [0x101830, 60, 180]); outdoorLights(0x8aa0e0, 0.6, 0x4a5a9a, 0x1a2a20, 0.8, V(-30, 35, 30)); ground(0x2a4a2a); road(18); hospitalBldg(0, -4, 0); for (const [x, y] of [[-6, 8.5], [2, 12.5], [6, 4.5], [-2, 4.5], [10, 12.5]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); w.position.set(x, y, 3.12); scene.add(w); } const l = new THREE.PointLight(0xffe0a0, 80, 30); l.position.set(0, 6, 10); scene.add(l); return (t) => lookCam(t, [8, 4, 44], [5, 9, 30], [0, 9, -2], [0, 11, 0]); };
S.rs_desk = () => { nightHall(); const r = avatar({ ...ROSA, face: 'sad' }); r.position.set(3.5, 0, -16.5); scene.add(r); return (t) => { pose(r, { armL: 'forward', armR: 'forward', headX: 0.2 }); lookCam(t, [1, 6.5, -6], [2, 6.2, -8], [3.5, 4.5, -16]); }; };
S.rs_walk = () => { nightHall(); const r = avatar(ROSA); scene.add(r); return (t) => { const z = lerp(10, 0, t / DUR); r.position.set(-1, 0, z); r.rotation.y = Math.PI; pose(r, { walk: t * 6, amp: 0.4 }); lookCam(t, [2, 6.5, z - 9 + 0], [2, 6.5, z - 9], [-1, 4.5, z], [-1, 4.5, z], false); }; };
function rosaPhone(face) { nightHall(); const r = avatar({ ...ROSA, face }); r.position.set(-5.5, 0, 6); r.rotation.y = Math.PI / 2 + 0.3; scene.add(r); const ph = phone(); attach(r, 1, ph, -1.9); return r; }
S.rs_phone = () => { const r = rosaPhone('soft'); return (t) => { pose(r, {}); r.userData.arms[1].rotation.set(-2.45, 0, 0.7); talk(r, t, 'soft', 'talk'); faceCam(t, r, { d0: 6, d1: 5, up: 0.4, yaw: -0.3 }); }; };
S.rs_mia = () => { bedroomSet(true); const m = avatar(MIA); m.scale.setScalar(0.72); m.position.set(-5, 2.3, -9); scene.add(m); const ph = phone(); attach(m, 1, ph, -1.9); const bl = new THREE.PointLight(0x9ad0ff, 8, 6); bl.position.set(-4, 5, -7); scene.add(bl); return (t) => { pose(m, { sit: true }); m.userData.arms[1].rotation.set(-2.45, 0, 0.7); talk(m, t, 'sad', 'talksad'); faceCam(t, m, { d0: 4, d1: 3.2, up: 0.4, yaw: -0.3 }); }; };
S.rs_cry = () => { const r = rosaPhone('cry'); return (t) => { pose(r, { headX: 0.15 }); r.userData.arms[1].rotation.set(-2.45, 0, 0.7); faceCam(t, r, { d0: 3.6, d1: 3.0, up: 0.3, yaw: -0.5 }); }; };
S.rs_214 = () => { const s = hospRoom({ night: true, momFace: 'sleep' }); const r = avatar(ROSA); r.position.set(1.6, 0, -6.5); r.rotation.y = -Math.PI / 2 - 0.2; scene.add(r); return (t) => { pose(r, { armR: 'forward' }); lookCam(t, [8, 8, 6], [7, 7.6, 3.5], [-1, 4.4, -7]); }; };
S.rs_blanket = () => { hhSet({ night: true }); const j = jaySleeping(); const r = avatar(ROSA); r.position.set(-3.4, 0, 2.6); r.rotation.y = -Math.PI / 2; scene.add(r); const bl = box(2.4, 0.3, 2.6, 0x8ab0e0, 0.12); scene.add(bl); return (t) => { pose(r, { armL: 'forward', armR: 'forward', headX: 0.4 }); const p = ease(t / DUR); bl.position.set(lerp(-3.8, -5.4, p), lerp(4.2, 3.3, p), 2.6); bl.rotation.z = lerp(0, -0.6, p); lookCam(t, [1, 6.5, 10], [0, 6.2, 8.5], [-5, 3.8, 2.6]); }; };
function crowdHall(lit = 1) { hhSet({ night: lit < 1 }); const back = new THREE.PointLight(0xfff2d0, 120 * lit, 40); back.position.set(0, 8, -34); scene.add(back); const people = [[ADULTS.momCoat, -3, 'smile'], [HERO, -1, 'smile'], [{ ...SIS, face: 'laugh' }, 0.6, 'laugh'], [ADULTS.ruiz, 2.6, 'smile'], [TEACHER, 4.6, 'smile'], [MARCUS, -5, 'laugh']]; const avs = people.map(([o, x, f], i) => { const a = avatar({ ...o, face: f }); if (o === SIS || o.hair === 'pigtails') a.scale.setScalar(0.72); a.position.set(x, 0, -18 - (i % 2)); scene.add(a); return a; }); const banner = plane(9, 1.6, textTex('THANK YOU NURSE ROSA', { bg: '#ffffff', fg: '#d22d3a', size: 150, w: 2000, h: 340 })); banner.position.set(0, 7.0, -17.6); scene.add(banner); return { avs, banner }; }
S.rs_cliff = () => { nightHall(); const r = avatar(ROSA); scene.add(r); const glow = box(16, 12, 0.2, 0xffffff, 0, { emissive: 0xfff2d0, emissiveIntensity: 2 }); glow.position.set(0, 6, -39.5); scene.add(glow); const sil = [-3, -1, 1, 3].map((x) => { const a = avatar({ shirt: 0x111111, pants: 0x111111, skin: 0x111111, face: 'neutral' }); a.position.set(x, 0, -34); a.rotation.y = 0; scene.add(a); return a; }); return (t) => { r.position.set(0.5, 0, lerp(-4, -8, t / DUR)); r.rotation.y = Math.PI; pose(r, { walk: t * 5, amp: 0.3 }); lookCam(t, [2, 6, 6], [1.6, 5.8, 3], [0, 4, -34]); }; };
S.rs_crowd = () => { const s = crowdHall(); return (t) => { s.avs.forEach((a) => pose(a, { armL: 'up', armR: 'up', t })); lookCam(t, [0, 5.5, -2], [0, 5.6, -5], [0, 4.8, -18]); }; };
S.rs_banner = () => { const s = crowdHall(); return (t) => { s.avs.forEach((a) => pose(a, { armL: 'up', armR: 'up', t: t * 0.5 })); lookCam(t, [-4, 6.5, -10], [3, 6.5, -10], [-1, 6, -18], [1.5, 6, -18]); }; };
S.rs_momtalk = () => { const s = crowdHall(); const m = s.avs[0]; m.position.z = -15; return (t) => { talk(m, t, 'happycry', 'talk'); faceCam(t, m, { d0: 4.6, d1: 3.8, up: 0.3 }); }; };
S.rs_tears = () => { hhSet({}); const r = avatar({ ...ROSA, face: 'happycry' }); r.position.set(0, 0, -8); r.rotation.y = Math.PI; scene.add(r); return (t) => { r.userData.arms[1].rotation.set(-1.3, 0, -0.7); faceCam(t, r, { d0: 3.8, d1: 3.1, up: 0.3 }); }; };
S.rs_miarun = () => { const s = crowdHall(); const m = avatar({ ...MIA, face: 'laugh' }); m.scale.setScalar(0.72); scene.add(m); return (t) => { m.position.set(0.5, 0, lerp(-22, -11, t / DUR)); pose(m, { walk: t * 12, amp: 0.8, armL: 'up', armR: 'up', t }); lookCam(t, [1, 4.5, -2], [1, 4.0, -3], [0.5, 2.5, -14]); }; };
S.rs_hug = () => { hhSet({}); const r = avatar({ ...ROSA, face: 'happycry' }); r.position.set(0, -0.9, -8); r.rotation.y = Math.PI; scene.add(r); const m = avatar({ ...MIA, face: 'laugh' }); m.scale.setScalar(0.72); m.position.set(0, 0, -9.6); scene.add(m); return (t) => { pose(r, { sit: true, armL: 'hug', armR: 'hug' }); pose(m, { armL: 'hug', armR: 'hug' }); lookCam(t, [5, 4.5, -4], [4.2, 4.2, -5], [0, 3, -9]); }; };
S.rs_jaytalk = () => { hhSet({}); const j = avatar({ ...HERO, face: 'smile' }); j.position.set(0, 0, -12); scene.add(j); const bl = box(1.8, 0.8, 1.2, 0x8ab0e0, 0.15); scene.add(bl); return (t) => { pose(j, { armL: 'forward', armR: 'forward' }); bl.position.copy(handPos(j, 0)).add(V(0.75, 0.4, 0)); talk(j, t, 'smile', 'talk'); faceCam(t, j, { d0: 5, d1: 4.2, up: 0.4 }); }; };
S.rs_smile = () => { const s = crowdHall(); const r = avatar({ ...ROSA, face: 'happycry' }); r.position.set(1.2, 0, -14); r.rotation.y = Math.PI; scene.add(r); const m = avatar({ ...MIA, face: 'laugh' }); m.scale.setScalar(0.72); m.position.set(-0.4, 0, -14); m.rotation.y = Math.PI; scene.add(m); return (t) => { pose(r, { armL: 'hold' }); pose(m, { armR: 'hold' }); lookCam(t, [2, 5, -6], [3, 8, 2], [0.5, 4, -16]); }; };

// ================= biscuit =================
function benchMorning(o = {}) { const s = benchSet(o); const d = dog({ collar: o.collar, vest: o.vest }); scene.add(d); return { ...s, d }; }
S.dg_walks = () => { streetSet(); const pairs = [0, 2, 4].map((i, k) => { const a = avatar(ADULTS.parents[i]); scene.add(a); const d = dog({ color: [0x3a2a20, 0xf0e0c0, 0x8a6a4a][k] }); d.scale.setScalar(0.8); scene.add(d); return [a, d, leash()]; }); return (t) => { pairs.forEach(([a, d, L], i) => { const x = -10 + t * 3.5 - i * 7; a.position.set(x, 0.4, 7.6); a.rotation.y = Math.PI / 2; pose(a, { walk: t * 6 + i, amp: 0.4, armR: 'hold' }); d.position.set(x + 2.4, 0.4, 9.6); d.rotation.y = Math.PI / 2; dogPose(d, t, { walk: t * 10 + i }); L(handPos(a, 1), d.position.clone().add(V(0.9, 2.1, 0))); }); lookCam(t, [10, 6, -1], [9, 6, 0], [-2, 2.5, 8.5]); }; };
S.dg_alone = () => { streetSet(); const d = dog(); d.position.set(4, 0.4, 9.5); d.rotation.y = -0.6; scene.add(d); const can = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.8, 2.4, 16), mat(0x5a6a5a)); can.position.set(6, 1.6, 10.5); scene.add(can); return (t) => { dogPose(d, t, { sit: true, droop: true, wag: false, headX: 0.2 }); d.position.y = 0.4 + 0.2; lookCam(t, [-2, 3.4, 2], [-1, 3.2, 3], [4, 2, 9.5]); }; };
S.dg_name = () => { const s = benchMorning({ ruizFace: 'smile' }); s.d.position.set(3.2, 0.4, 9.4); s.d.rotation.y = Math.PI / 2 + 0.4; return (t) => { dogPose(s.d, t, { sit: true }); s.d.position.y = 0.6; pose(s.ruiz, { sit: true, headY: -0.5 }); lookCam(t, [5, 5, 1], [4.4, 4.8, 2], [4.8, 3, 10]); }; };
S.dg_feed = () => { const s = benchMorning({ ruizFace: 'smile' }); s.d.position.set(4.6, 0.4, 7.6); s.d.rotation.y = Math.PI * 0.2; const sw = box(1.0, 0.35, 0.9, 0xe8c080, 0.12); scene.add(sw); return (t) => { pose(s.ruiz, { sit: true, armR: 'forward' }); sw.position.copy(handPos(s.ruiz, 1)); dogPose(s.d, t, { fast: true, headX: -0.2 }); lookCam(t, [9, 4.5, 3], [8.4, 4.3, 3.8], [5.4, 3, 8.6]); }; };
function guardDog(vest) { const s = guardSet(); s.j.visible = s.l.visible = false; s.r.position.set(2, 0, 2); s.r.rotation.y = 0.2; const d = dog({ collar: vest, vest }); d.position.set(4.4, 0, 2.6); d.rotation.y = 0.3; scene.add(d); return { ...s, d }; }
S.dg_cross = () => { const s = guardDog(false); return (t) => { pose(s.r, { armL: 'hold' }); dogPose(s.d, t, { sit: true }); s.d.position.y = 0.2; lookCam(t, [5, 5, 13], [4.5, 4.6, 11], [3, 3, 2]); }; };
S.dg_lily = () => { const s = guardSet(); s.j.visible = false; s.r.position.set(-1, 0, 0); s.r.rotation.y = 0.4; const d = dog(); d.position.set(3.2, 0, 3); d.rotation.y = -Math.PI / 2; scene.add(d); s.l.position.set(1.1, 0, 3); s.l.rotation.y = Math.PI / 2; return (t) => { pose(s.l, { armR: 'forward' }); s.l.userData.arms[1].rotation.x = -1.0 + Math.sin(t * 6) * 0.25; dogPose(d, t, { fast: true, headX: -0.3 }); lookCam(t, [3, 4.2, 10], [2.6, 4.0, 8.6], [2.2, 2.4, 3]); }; };
S.dg_night = () => { const s = benchSet({ night: true }); s.ruiz.visible = false; const d = dog(); d.position.set(6, -0.45, 11); d.rotation.y = Math.PI / 2; scene.add(d); const sn = snow(900, 6, 8); const cold = new THREE.PointLight(0x9ab0ff, 20, 16); cold.position.set(6, 8, 6); scene.add(cold); return (t) => { sn(t); dogPose(d, t, { lie: true, wag: false, droop: true, headX: 0.4 }); lookCam(t, [6, 3.2, 3], [6, 2.6, 4.5], [6, 1.4, 11]); }; };
S.dg_van = () => { streetSet(); const v = van(0, 4, 0, 'ANIMAL CONTROL'); const d = dog(); d.position.set(4, 0.4, 10.2); d.rotation.y = -0.8; scene.add(d); return (t) => { const p = ease(t / DUR); v.position.x = lerp(-30, 0, p); dogPose(d, t, { headY: -0.6 }); lookCam(t, [10, 3.4, 16], [9, 3.4, 15], [0, 3, 5]); }; };
S.dg_cliff = () => { streetSet(); van(0, 4, 0, 'ANIMAL CONTROL'); const m = avatar(CATCHER); scene.add(m); const net = new THREE.Group(); const st = box(0.12, 4, 0.12, 0x8a8a8a, 0.02); st.position.y = 1.5; net.add(st); const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 8, 20), mat(0x333333)); hoop.position.y = 3.6; net.add(hoop); attach(m, 1, net, -2.0); return (t) => { m.position.set(lerp(1, 3.5, t / DUR), 0.4, lerp(6.6, 8.6, t / DUR)); m.rotation.y = 0.6; pose(m, { walk: t * 4, amp: 0.3, armR: 'forward' }); lookCam(t, [5.2, 1.8, 12], [5.0, 1.6, 11.4], [2.5, 4.5, 7]); }; };
S.dg_block = () => { const s = benchSet({}); const d = dog(); d.position.set(4, 0.4, 10.8); d.rotation.y = -2.4; scene.add(d); const m = avatar(CATCHER); m.position.set(1, 0.4, 6.4); m.rotation.y = 0.8; scene.add(m); return (t) => { const p = ease(t / DUR); s.ruiz.position.set(lerp(6, 3.2, p), lerp(0.55, 0.4, p), lerp(11, 8.6, p)); s.ruiz.rotation.y = lerp(Math.PI, Math.PI + 0.9, p); pose(s.ruiz, p < 0.3 ? { sit: true } : { walk: t * 5, amp: 0.3, armL: 'forward' }); dogPose(d, t, { droop: true, wag: false }); lookCam(t, [11, 5, 2], [10, 5, 3], [3.5, 3.5, 8.5]); }; };
S.dg_ruiztalk = () => { streetSet(); const r = avatar({ ...ADULTS.ruiz, face: 'angry' }); r.position.set(3, 0.4, 8.6); r.rotation.y = Math.PI + 0.9; scene.add(r); return (t) => { talk(r, t, 'angry', 'talksad'); pose(r, { armL: 'forward' }); faceCam(t, r, { d0: 5, d1: 4.2, up: -0.3, look: 0.1 }); }; };
S.dg_face = () => { streetSet(); const d = dog(); d.position.set(4, 0.4, 10.4); d.rotation.y = -2.6; scene.add(d); return (t) => { dogPose(d, t, { fast: t > DUR * 0.4, headX: -0.25, headZ: Math.sin(t * 2) * 0.15 }); scene.updateMatrixWorld(); const hp = d.userData.head.getWorldPosition(V(0, 0, 0)); const dir = V(Math.sin(d.rotation.y), 0, Math.cos(d.rotation.y)); camera.position.copy(hp).addScaledVector(dir, lerp(3.4, 2.6, t / DUR)).add(V(0, 0.4, 0)); camera.lookAt(hp); }; };
S.dg_collar = () => { streetSet(); const d = dog({ collar: true }); d.position.set(4, 0.4, 10.4); d.rotation.y = -2.6; scene.add(d); return (t) => { dogPose(d, t, { fast: true, headX: -0.35 }); scene.updateMatrixWorld(); const hp = d.userData.head.getWorldPosition(V(0, 0, 0)); const dir = V(Math.sin(d.rotation.y), 0, Math.cos(d.rotation.y)); camera.position.copy(hp).addScaledVector(dir, lerp(2.8, 2.2, t / DUR)).add(V(0, -0.5, 0)); camera.lookAt(hp.x, hp.y - 0.7, hp.z); }; };
S.dg_home = () => { newScene(new THREE.Color(0)); scene.add(new THREE.HemisphereLight(0xffd8b0, 0x3a2a20, 0.9)); const lamp = new THREE.PointLight(0xffb870, 80, 24); lamp.position.set(-4, 8, -2); scene.add(lamp); room(30, 28, 13, 0x8a5a44, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#6a4a34', '#5e422e'), roughness: 0.8 }) }); const rug = new THREE.Mesh(new THREE.CircleGeometry(4, 32), mat(0xb04a3a)); rug.rotation.x = -Math.PI / 2; rug.position.set(1, 0.02, 0); scene.add(rug); const fire = box(6, 5, 1.6, 0x6a6a72, 0.1); fire.position.set(1, 2.5, -13.2); scene.add(fire); const fl = box(3, 2, 0.4, 0xff9a3a, 0.1, { emissive: 0xff7a20, emissiveIntensity: 2 }); fl.position.set(1, 1.8, -12.4); scene.add(fl); const fire2 = new THREE.PointLight(0xff8a3a, 60, 20); fire2.position.set(1, 3, -10); scene.add(fire2); chair(-5, -2, 0.5, 0x6a4a6a); const r = avatar({ ...ADULTS.ruiz, face: 'soft' }); seat(r, -5, -2, 0.5); const d = dog({ collar: true }); d.position.set(1, -0.45, 0); d.rotation.y = 0.8; scene.add(d); return (t) => { fire2.intensity = 55 + Math.sin(t * 13) * 10; pose(r, { sit: true }); dogPose(d, t, { lie: true, wag: true }); lookCam(t, [6, 6, 12], [5, 5.6, 10], [-1, 2.5, -2]); }; };
S.dg_vest = () => { const s = guardDog(true); return (t) => { pose(s.r, { armL: 'hold', armR: 'up', t: t * 0.5 }); dogPose(s.d, t, { sit: true, fast: true }); s.d.position.y = 0.2; lookCam(t, [8, 4, 9], [7, 3.8, 8], [3.8, 2.4, 2.6]); }; };
S.dg_kids = () => { const s = guardDog(true); s.r.visible = false; s.d.position.set(1, 0, 4); const kids = [0, 2, 4].map((i, k) => { const a = avatar({ ...KIDS[i], face: 'laugh' }); a.scale.setScalar(0.72); a.position.set(-1 + k * 2, 0, 6.4); a.rotation.y = Math.PI; scene.add(a); return a; }); return (t) => { kids.forEach((a, i) => pose(a, { armR: 'forward', t })); dogPose(s.d, t, { fast: true }); lookCam(t, [-2, 6, -4], [-1, 5.6, -3], [1, 2.5, 5]); }; };
S.dg_final = () => { const s = benchMorning({ ruizFace: 'happycry', collar: true }); s.d.position.set(4.4, 2.5, 11.0); s.d.rotation.y = Math.PI; return (t) => { pose(s.ruiz, { sit: true, armR: 'forward', headY: -0.4 }); dogPose(s.d, t, { lie: true }); lookCam(t, [5, 5, 4], [5, 9, -6], [5, 3.6, 11], [5, 3, 11]); }; };

// ================= sophie =================
S.sp_hands = () => { const c = cls('tardy'); c.kids.forEach((k, i) => { if (i !== 2) setFace(k, 'laugh'); }); return (t) => { c.kids.forEach((k, i) => { if (i !== 2) pose(k, { sit: true, armR: 'up', t: t + i }); }); lookCam(t, [-6, 9, -14], [6, 9, -14], [-2, 4.5, 4], [2, 4.5, 4]); }; };
S.sp_quiet = () => { const c = cls('tardy'); const s = c.kids[2]; setFace(s, 'sad'); return (t) => { pose(s, { sit: true, headX: 0.35 }); faceCam(t, s, { d0: 6, d1: 4.6, up: 0.9 }); }; };
S.sp_close = () => { const c = cls('tardy'); const s = c.kids[2]; setFace(s, 'sad'); return (t) => { pose(s, { sit: true, headX: 0.2 }); faceCam(t, s, { d0: 3.4, d1: 2.9, up: 0.3, yaw: 0.25 }); }; };
S.sp_room = () => { bedroomSet(false); const s = avatar({ ...SOPHIE, face: 'sing' }); s.position.set(1, 0, -4); s.rotation.y = 0.3; scene.add(s); const brush = box(0.4, 1.6, 0.4, 0xe05a9a, 0.15); attach(s, 1, brush, -2.0); const n = notes(); return (t) => { pose(s, {}); s.userData.arms[1].rotation.set(-2.3, 0, 0.55); s.userData.head.rotation.z = Math.sin(t * 3) * 0.12; scene.updateMatrixWorld(); n(t, s.userData.head.getWorldPosition(V(0, 0, 0))); faceCam(t, s, { d0: 7, d1: 6, up: 0.5 }); }; };
S.sp_poster = () => { lockerHall(); const p = plane(4, 5, canvasTex(400, 500, (g, w, h) => { g.fillStyle = '#ffde5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c0306a'; g.font = 'bold 64px Poppins, sans-serif'; g.textAlign = 'center'; ['TALENT', 'SHOW', 'FRIDAY!'].forEach((l, i) => g.fillText(l, w / 2, 130 + i * 90)); g.font = '34px Poppins, sans-serif'; g.fillStyle = '#333'; g.fillText('Sign up with Ms. Harlow', w / 2, 440); })); p.position.set(-12.0, 6, -6); p.rotation.y = Math.PI / 2; scene.add(p); const s = avatar(SOPHIE); scene.add(s); return (t) => { s.position.set(-8, 0, lerp(4, -2, t / DUR)); s.rotation.y = Math.PI; pose(s, { walk: t * 5, amp: 0.35 }); s.userData.head.rotation.y = 0.9; lookCam(t, [-2, 6.5, -12], [-3, 6.4, -12], [-10, 5, -4]); }; };
S.sp_list = () => { const c = cls('tardy'); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(2, 0, -10); scene.add(h); const cl = plane(1.6, 2.0, textTex(['TALENT SHOW', '1. Sophie'], { bg: '#ffffff', fg: '#333', size: 70, w: 500, h: 620, font: '"Comic Relief", sans-serif' })); scene.add(cl); return (t) => { pose(h, { armL: 'hold', armR: 'hold' }); cl.position.copy(handPos(h, 0)).add(V(1.4, 0.9, 0.5)); faceCam(t, h, { d0: 6, d1: 4.8, up: -0.4, look: -0.8 }); }; };
S.sp_back = () => { const s = audSet({}); s.lily.visible = false; const so = avatar({ ...SOPHIE, face: 'sad' }); so.position.set(-10, 3, -16.4); so.rotation.y = 0.5; scene.add(so); return (t) => { so.position.x = -10 + Math.sin(t * 40) * 0.03; faceCam(t, so, { d0: 4.4, d1: 3.6, up: 0.3 }); }; };
function mic() { const g = new THREE.Group(); const st = box(0.15, 4.1, 0.15, 0x333333, 0.02); st.position.y = 2.05; g.add(st); const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), mat(0x222222)); head.position.y = 4.25; g.add(head); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.15, 16), mat(0x333333)); g.add(base); g.position.set(0, 3, -16.2); scene.add(g); return g; }
S.sp_call = () => { const s = audSet({ spot: 260 }); s.lily.visible = false; s.kids.forEach((k) => k.visible = false); mic(); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(-9, 3, -17); h.rotation.y = 0.6; scene.add(h); return (t) => { talk(h, t, 'smile', 'talk'); pose(h, { armR: 'up', t: t * 0.3 }); lookCam(t, [0, 7, 4], [0, 6.6, 0], [-2, 6, -17]); }; };
function spStage(face = 'surprised') { const s = audSet({ spot: 260 }); s.lily.visible = false; s.kids.forEach((k) => k.visible = false); mic(); const so = avatar({ ...SOPHIE, face }); so.position.set(0, 3, -17.6); scene.add(so); return { ...s, so }; }
S.sp_mic = () => { const s = spStage('surprised'); return (t) => faceCam(t, s.so, { d0: 6, d1: 4.6, up: 0.6, yaw: 0.5 }); };
S.sp_stare = () => { const s = spStage(); s.parents.forEach((p) => setFace(p, 'neutral')); return (t) => { s.parents.forEach((p) => pose(p, { sit: true })); lookCam(t, [0, 7.5, -14], [0, 7.2, -12], [0, 3.5, 8]); }; };
function lilySign(s) { const l = avatar({ ...SIS, face: 'laugh' }); l.scale.setScalar(0.72); l.position.set(-1.4, 0, -7.2); l.rotation.y = Math.PI; scene.add(l); const sg = plane(4.2, 2.2, canvasTex(840, 440, (g, w, h) => { g.fillStyle = '#fffdf2'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffcf2a'; g.beginPath(); g.arc(110, 110, 70, 0, 7); g.fill(); g.fillStyle = '#e0602a'; g.font = 'bold 64px "Comic Relief", sans-serif'; g.textAlign = 'center'; g.fillText('THE SUN', 520, 140); g.fillText('ALWAYS', 470, 240); g.fillText('COMES BACK', 440, 340); })); sg.position.set(-1.4, 5.4, -7.6); sg.rotation.y = Math.PI; scene.add(sg); return { l, sg }; }
S.sp_lily = () => { const s = spStage('surprised'); const L = lilySign(s); return (t) => { pose(L.l, { armL: 'up', armR: 'up', t: 0 }); L.sg.position.y = 5.4 + Math.sin(t * 3) * 0.15; lookCam(t, [1, 7, -15], [0, 6.8, -13], [-1.4, 4.5, -7]); }; };
S.sp_sign = () => { const s = spStage(); const L = lilySign(s); return (t) => { pose(L.l, { armL: 'up', armR: 'up', t: 0 }); L.sg.position.y = 5.4 + Math.sin(t * 3) * 0.1; lookCam(t, [-1.4, 5.6, -12.5], [-1.4, 5.5, -11.5], [-1.4, 5.4, -7.6]); }; };
S.sp_sing = () => { const s = spStage('sing'); const n = notes(); return (t) => { s.so.userData.head.rotation.z = Math.sin(t * 2.5) * 0.1; scene.updateMatrixWorld(); n(t, s.so.userData.head.getWorldPosition(V(0, 0, 0))); faceCam(t, s.so, { d0: 4.2, d1: 3.2, up: 0.3, yaw: 0.5 }); }; };
S.sp_stand = () => { const s = spStage('laugh'); s.parents.forEach((p) => { setFace(p, 'laugh'); p.position.y = 0; p.translateZ(-0.6); }); return (t) => { s.parents.forEach((p, i) => { const c = Math.sin(t * 18 + i) > 0; pose(p, { armL: c ? 'hug' : 'forward', armR: c ? 'hug' : 'forward' }); }); lookCam(t, [0, 8, -14], [0, 8.5, -11], [0, 4, 8]); }; };
S.sp_harlow = () => { const s = audSet({ bright: true }); const h = avatar({ ...TEACHER, face: 'happycry' }); h.position.set(0, 0, -9.5); h.rotation.y = Math.PI; scene.add(h); return (t) => { h.userData.arms[1].rotation.set(-1.3, 0, -0.7); faceCam(t, h, { d0: 4.4, d1: 3.6, up: 0.3 }); }; };
S.sp_smile = () => { const s = spStage('laugh'); return (t) => faceCam(t, s.so, { d0: 3.6, d1: 3.0, up: 0.25, yaw: -0.5 }); };

// ================= jayden s2 =================
function careerClass() { const c = cls('career'); const vis = [[ADULTS.doctor, -6], [ROSA, -2], [ADULTS.ruizVest, 2], [{ shirt: 0xc83a2a, pants: 0x2a2a30, skin: 0xc68e62, hair: 'short', hairColor: 0x1a120c, cap: 0xc83a2a, face: 'smile' }, 6]].map(([o, x]) => { const a = avatar({ ...o, face: 'smile' }); a.position.set(x, 0, -13.5); scene.add(a); return a; }); return { ...c, vis }; }
S.jy_career = () => { const c = careerClass(); return (t) => { c.vis.forEach((v, i) => pose(v, { armR: i === 2 ? 'up' : null, t })); lookCam(t, [0, 8, 6], [0, 7.5, 3], [0, 5, -14]); }; };
S.jy_desk = () => { const c = careerClass(); setFace(c.hero, 'neutral'); return (t) => { pose(c.hero, { sit: true, armR: 'pour', headZ: 0.12 }); c.hero.userData.arms[1].rotation.set(-1.6, 0, -0.5); faceCam(t, c.hero, { d0: 5, d1: 4, up: 0.4 }); }; };
S.jy_kids = () => { const c = careerClass(); [[0, 'Doctor!'], [2, 'YouTuber!'], [4, 'Astronaut!']].forEach(([i, txt]) => { setFace(c.kids[i], 'laugh'); bubbleOver(c.kids[i], txt, 1.1); }); return (t) => { [0, 2, 4].forEach((i) => pose(c.kids[i], { sit: true, armR: 'up', t })); lookCam(t, [-1, 9.5, -12], [1, 9.5, -11], [0, 5.5, 5]); }; };
S.jy_ask = () => { const c = careerClass(); c.vis.forEach((v) => v.visible = false); const h = avatar({ ...TEACHER, face: 'smile' }); h.position.set(4, 0, -6); scene.add(h); return (t) => { talk(h, t, 'smile', 'talk'); faceCam(t, h, { d0: 6, d1: 5, up: 0.6 }); }; };
S.jy_shrug = () => { const c = careerClass(); setFace(c.hero, 'sad'); return (t) => { pose(c.hero, { sit: true, headX: 0.2 }); faceCam(t, c.hero, { d0: 3.8, d1: 3.2, up: 0.3 }); }; };
S.jy_walk = () => { streetSet(true, DUSK_SKY); const j = avatar({ ...HERO, face: 'neutral' }); scene.add(j); return (t) => { const x = -t * 2.4; j.position.set(x, 0.4, 8.6); j.rotation.y = -Math.PI / 2; pose(j, { walk: t * 5, amp: 0.35, headX: 0.15 }); lookCam(t, [x - 9, 4, 3], [x - 8.5, 4.2, 3.2], [x, 4, 8.6], [x, 4, 8.6], false); }; };
S.jy_bench = () => { const s = benchSet({ night: true, ruizFace: 'soft' }); const lamp = new THREE.PointLight(0xffd8a0, 50, 16); lamp.position.set(6, 10, 12); scene.add(lamp); const j = avatar({ ...HERO, face: 'neutral' }); seat(j, 4.2, 11.0, Math.PI); j.position.y = 0.55; const d = dog({ collar: true }); d.position.set(8.6, 0.4, 9.8); d.rotation.y = -2.6; scene.add(d); return (t) => { pose(j, { sit: true, headX: 0.1 }); pose(s.ruiz, { sit: true, headY: -0.3 }); dogPose(d, t, { sit: true }); d.position.y = 0.6; lookCam(t, [5.5, 5.6, 2], [5.5, 5.2, 3.5], [5.5, 3.8, 10.5]); }; };
S.jy_door = () => { newScene(MORNING_SKY(), [0xf4d8c0, 60, 180]); outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(-30, 35, 30)); ground(0x6aa64c); road(18); hospitalBldg(0, -4, 0); const j = avatar({ ...HERO, face: 'neutral' }); scene.add(j); return (t) => { j.position.set(0, 0, lerp(16, 9, t / DUR)); j.rotation.y = Math.PI; pose(j, { walk: t * 5, amp: 0.35 }); lookCam(t, [2, 5, 26], [1.5, 5.5, 22], [0, 6, 2]); }; };
function kidChair() { hhSet({}); chair(-6.2, -6, Math.PI / 2, 0x7a8aa8); const k = avatar(LITTLE); k.scale.setScalar(0.72); scene.add(k); k.position.set(-6.0, 1.95 - 2 * 0.72, -6); k.rotation.y = Math.PI / 2; pose(k, { sit: true, headX: 0.35, headZ: 0.2 }); return k; }
S.jy_hall = () => { const k = kidChair(); const j = avatar({ ...HERO, face: 'neutral' }); scene.add(j); return (t) => { j.position.set(0, 0, lerp(8, 1, t / DUR)); j.rotation.y = Math.PI; pose(j, { walk: t * 5, amp: 0.35 }); lookCam(t, [2, 6.5, 14], [1.5, 6.2, 11], [-4, 3, -6]); }; };
S.jy_kid = () => { const k = kidChair(); return (t) => lookCam(t, [-2, 4.6, -3], [-2.8, 4.2, -3.8], [-6, 3.1, -6]); };
S.jy_rosa = () => { const k = kidChair(); const r = avatar(ROSA); r.position.set(-3.4, 0, -6); r.rotation.y = -Math.PI / 2; scene.add(r); const bl = box(2.0, 0.3, 2.2, 0xf0d080, 0.12); scene.add(bl); const j = avatar({ ...HERO, face: 'surprised' }); j.position.set(1.5, 0, 0); j.rotation.y = Math.PI + 0.5; scene.add(j); return (t) => { pose(r, { armL: 'forward', armR: 'forward', headX: 0.4 }); const p = ease(t / DUR); bl.position.set(lerp(-4.2, -5.6, p), lerp(3.6, 2.6, p), -6); bl.rotation.z = lerp(0, -0.5, p); lookCam(t, [4, 6.5, 6], [3.4, 6.2, 4.6], [-4, 3.4, -6]); }; };
S.jy_know = () => { hhSet({}); const j = avatar({ ...HERO, face: 'surprised' }); j.position.set(1.5, 0, 0); j.rotation.y = Math.PI + 0.5; scene.add(j); return (t) => { if (t > DUR * 0.55) setFace(j, 'soft'); faceCam(t, j, { d0: 3.8, d1: 3.0, up: 0.25 }); }; };
S.jy_answer = () => { const c = careerClass(); c.vis.forEach((v) => v.visible = false); c.hero.position.set(8.8, 0, 9.6); pose(c.hero, {}); setFace(c.hero, 'smile'); return (t) => { talk(c.hero, t, 'smile', 'talk'); faceCam(t, c.hero, { d0: 7, d1: 5.6, up: -0.4, look: -0.2 }); }; };
S.jy_clap = () => { const c = careerClass(); c.vis.forEach((v) => setFace(v, 'happycry')); c.kids.forEach((k) => setFace(k, 'laugh')); c.marcus.position.set(1.8, 0, 0.6); return (t) => { c.kids.forEach((k, i) => { if (i === 5) return; const cl = Math.sin(t * 18 + i) > 0; if (i === 1) pose(k, { armL: cl ? 'hug' : 'forward', armR: cl ? 'hug' : 'forward' }); else pose(k, { sit: true, armL: cl ? 'hug' : 'forward', armR: cl ? 'hug' : 'forward' }); }); lookCam(t, [-8, 9, -14], [-6, 8.6, -12], [2, 4.5, 5]); }; };
function familyTable() { newScene(new THREE.Color(0)); indoorLights(0xffd0a0, 1.4, 0.8, V(-12, 16, 8)); const l = new THREE.PointLight(0xffc888, 50, 20); l.position.set(0, 9, -3); scene.add(l); room(30, 28, 14, 0xf4e4c0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ddd0', '#c9bfae', 24), roughness: 0.5 }) }); windowOnWall(-8, 8, -13.75, 8, 5, [[0, '#0a1030'], [1, '#2a3060']]); const tb = box(8, 0.3, 5, 0xd2a066, 0.05); tb.position.set(0, 3.0, -3); scene.add(tb); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lg = box(0.3, 3, 0.3, 0x9a7044, 0.03); lg.position.set(sx * 3.5, 1.5, -3 + sz * 2); scene.add(lg); } chair(0, -6.6, 0, 0xc85a5a); const m = avatar({ ...ADULTS.momCoat, shirt: 0x6a8ac0, face: 'happycry' }); seat(m, 0, -6.6, 0); chair(-5, -3, Math.PI / 2, 0x3a6ab0); const j = avatar({ ...HERO, face: 'smile' }); seat(j, -5, -3, Math.PI / 2); chair(5, -3, -Math.PI / 2, 0xff8fc0); const li = avatar({ ...SIS, face: 'laugh' }); li.scale.setScalar(0.72); li.position.set(5, 2.0 - 2 * 0.72, -3); li.rotation.y = -Math.PI / 2; scene.add(li); pose(li, { sit: true }); [[-1.8, -4.4], [1.8, -4.4], [0, -1.5]].forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.7, 0.15, 20), mat(0xffffff)); p.position.set(x, 3.2, z); scene.add(p); }); return { m, j, li }; }
S.jy_dinner = () => { const s = familyTable(); return (t) => { pose(s.m, { sit: true }); pose(s.j, { sit: true }); talk(s.j, t, 'smile', 'talk'); lookCam(t, [4, 8.5, 10], [3, 8, 8.5], [0, 4.2, -3.5]); }; };
S.jy_momtalk = () => { const s = familyTable(); return (t) => { pose(s.m, { sit: true }); talk(s.m, t, 'happycry', 'talk'); faceCam(t, s.m, { d0: 5, d1: 4, up: 0.5 }); }; };
S.jy_town = () => { const f = S.town(); return (t) => { const a = t / DUR * 0.6; camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(Math.sin(0.6 + a) * 120, 80, Math.cos(0.6 + a) * 120); camera.lookAt(0, 0, 2); }; };
S.jy_smile = () => { streetSet(true, DUSK_SKY); const j = avatar({ ...HERO, face: 'smile' }); j.position.set(0, 0.4, 8.6); j.rotation.y = 0.3; scene.add(j); const warm = new THREE.DirectionalLight(0xffb070, 1.4); warm.position.set(10, 6, 30); scene.add(warm); return (t) => faceCam(t, j, { d0: 5, d1: 3.6, up: 0.3 }); };


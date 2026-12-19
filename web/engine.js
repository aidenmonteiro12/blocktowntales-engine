// ======================================================================
// STORY ENGINE: data-driven beats. A beat = one shot, described as JSON.
// ======================================================================
const HEX = (v, d) => (v === undefined || v === null) ? d : (typeof v === 'number' ? v : parseInt(String(v).replace('#', ''), 16));
const R2 = (dx, dz) => Math.atan2(dx, dz); // yaw that faces direction (dx,dz)

// ---------------------------------------------------------------- cast roster
const ROSTER = {
  jayden: { ...HERO, face: 'neutral' },
  lily: { ...SIS, face: 'smile', small: true },
  mom: { ...MOM, face: 'soft' },
  harlow: { ...TEACHER, face: 'neutral' },
  marcus: { ...MARCUS, face: 'smile' },
  ruiz: { ...ADULTS.ruiz },
  ruiz_vest: { ...ADULTS.ruizVest },
  doctor: { ...ADULTS.doctor },
  nurse: { ...ADULTS.nurse },
  rosa: { ...ROSA },
  dad: { ...ADULTS.dad },
  danny: { ...DANNY, face: 'neutral' },
  sophie: { ...SOPHIE },
  mia: { ...MIA, face: 'smile', small: true },
  biscuit: { type: 'dog', color: 0xd8a060, collar: true },
};
KIDS.forEach((k, i) => { ROSTER['kid' + i] = { ...k, face: 'smile' }; });
ADULTS.parents.forEach((k, i) => { ROSTER['adult' + i] = { ...k, face: 'smile' }; });
let CUSTOM = {};
window.defineCast = (obj) => { CUSTOM = {}; for (const [name, spec] of Object.entries(obj || {})) {
  const base = spec.base && (CUSTOM[spec.base] || ROSTER[spec.base]) ? { ...(CUSTOM[spec.base] || ROSTER[spec.base]) } : { shirt: 0x6a8ac0, pants: 0x3a3a48, skin: 0xd9a77e, hair: 'short', hairColor: 0x2a1a10 };
  const o = { ...base };
  for (const k of ['shirt', 'pants', 'skin', 'hairColor', 'cap', 'beanie', 'coat', 'shoes', 'color']) if (spec[k] !== undefined) o[k] = HEX(spec[k]);
  for (const k of ['hair', 'short', 'dress', 'hoodie', 'glasses', 'vest', 'straps', 'small', 'face', 'type', 'collar', 'sunflower']) if (spec[k] !== undefined) o[k] = spec[k];
  if (spec.hat === false) { delete o.cap; delete o.beanie; }
  CUSTOM[name] = o;
} return Object.keys(CUSTOM); };
function castSpec(who) {
  if (typeof who === 'object' && who) return who;
  return CUSTOM[who] || ROSTER[who] || ROSTER.kid0;
}

// ---------------------------------------------------------------- environments
const NIGHT_SKY = () => gradTex([[0, '#0b1030'], [0.6, '#232a58'], [1, '#43385e']]);
function outdoorBase(o) {
  const tm = o.time || 'day';
  if (o.weather === 'rain') { newScene(gradTex([[0, '#5e6674'], [1, '#a0a8b2']]), [0x8a929a, 25, 95]); outdoorLights(0xc8d0e0, 0.9, 0xa0a8b8, 0x4a5048, 1.1, V(-20, 40, 20)); }
  else if (tm === 'night') { newScene(NIGHT_SKY(), [0x161b36, 45, 150]); outdoorLights(0x9ab0ff, 0.8, 0x5a6aa0, 0x2a2a3a, 0.9, V(-30, 30, 20)); }
  else if (tm === 'dusk') { newScene(DUSK_SKY(), [0x3a3a60, 50, 150]); outdoorLights(0xffb08a, 1.5, 0x8a7ab0, 0x3a3a4a, 0.9, V(-40, 20, 30)); }
  else if (tm === 'morning') { newScene(MORNING_SKY(), [0xf4d8c0, 50, 150]); outdoorLights(0xffe2c0, 2.4, 0xcadcf0, 0x6c8a5a, 1.1, V(-40, 35, 25)); }
  else { newScene(DAY_SKY(), [0xdfe8f0, 60, 160]); outdoorLights(0xfff1dc, 2.6, 0xbfd8ff, 0x6c8a5a, 1.1, V(-30, 45, 30)); }
  ground(o.weather === 'snow' ? 0xeef2f6 : 0x6aa64c);
  return tm === 'night' || tm === 'dusk';
}
function indoorBase(o, warm = 0xfff2e0) {
  newScene(new THREE.Color(0x000000));
  if (o.time === 'night') {
    scene.add(new THREE.HemisphereLight(0x8a96c8, 0x2a2a3a, 1.0));
    const m = new THREE.DirectionalLight(0x9ab0ff, 0.7); m.position.set(8, 16, 12); m.castShadow = true; m.shadow.mapSize.set(1024, 1024); scene.add(m);
    const l = new THREE.PointLight(0xffd8a0, 40, 26); l.position.set(0, 9, 0); scene.add(l);
  } else indoorLights(warm, 1.5, 1.0, V(-10, 20, 14));
}
function lampPost(x, z, on) { const p = box(0.4, 10, 0.4, 0x333338, 0.05); p.position.set(x, 5, z); scene.add(p); const h = box(1.4, 0.5, 1.4, 0xfff2c0, 0.1, on ? { emissive: 0xffe0a0, emissiveIntensity: 2 } : {}); h.position.set(x, 10, z); scene.add(h); if (on) { const l = new THREE.PointLight(0xffd8a0, 45, 20); l.position.set(x, 9.5, z); scene.add(l); } }
function sofa(x, z, ry, c) { const g = new THREE.Group(); const s = box(7, 1.2, 3, c, 0.3); s.position.y = 1.4; g.add(s); const b = box(7, 2.6, 0.9, c, 0.3); b.position.set(0, 2.9, -1.2); g.add(b); for (const sx of [-1, 1]) { const a = box(0.9, 2.2, 3, c, 0.3); a.position.set(sx * 3.5, 2.0, 0); g.add(a); } for (const sx of [-1.6, 1.6]) { const c2 = box(3.1, 0.5, 2.5, new THREE.Color(c).multiplyScalar(1.12), 0.2); c2.position.set(sx, 2.15, 0.2); g.add(c2); } g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g; }
function shelf(x, z, ry, items) { const g = new THREE.Group(); const b = box(8, 8, 1.6, 0xb08458, 0.05); b.position.y = 4; g.add(b); const cols = [0xe04848, 0x4fa3e0, 0xf2c234, 0x3fae5a, 0xee8a3a, 0x9a6ad6]; for (const y of [1.6, 4.0, 6.4]) for (let i = 0; i < 7; i++) { const it = box(0.8, items ? 1.4 : 1.2, 0.8, cols[(i + y * 3) % 6 | 0], 0.12); it.position.set(-3.2 + i * 1.07, y + 0.4, 0.5); g.add(it); } g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g; }

// Each set returns: spots {name: {p:[x,y,z], ry, mode:'stand'|'seat'|'lie'|'floor'}}, wide {a,b,la,lb}, walk [dx,dz], bounds
const SETS = {};
const S_ = (x, z, ry, mode = 'stand', y = 0) => ({ p: [x, y, z], ry, mode });

SETS.street = (o) => {
  const lit = outdoorBase(o); road(0); neighborhood(lit, -20, 20, 260);
  if (o.weather !== 'snow' && o.time !== 'night') for (const x of [-30, 30]) car(x, -3.5, 0, x < 0 ? 0xd04040 : 0x4070c0);
  if (lit) { lampPost(-10, 11, true); lampPost(12, 11, true); }
  if (o.busstop) { const sh = box(7, 0.3, 3, 0x6a7a8a, 0.05); sh.position.set(0, 7.5, 11); scene.add(sh); for (const sx of [-3.3, 3.3]) { const pl = box(0.3, 7.3, 0.3, 0x5a6a7a, 0.03); pl.position.set(sx, 3.8, 12.2); scene.add(pl); } const gl = box(7, 6, 0.15, 0xbfe0f0, 0.02, { transparent: true, opacity: 0.4 }); gl.position.set(0, 4.2, 12.4); scene.add(gl); bench(0, 11.6, Math.PI); const sg = plane(2.4, 1.2, textTex('BUS', { bg: '#1a5aa0', fg: '#fff', size: 150, w: 480, h: 240 })); sg.position.set(-5, 8.5, 10.2); sg.rotation.y = Math.PI; scene.add(sg); const pole = box(0.2, 7, 0.2, 0x555, 0.02); pole.position.set(-5, 3.5, 10.2); scene.add(pole); }
  const sp = { A: S_(-2.6, 8.6, Math.PI, 'stand', 0.4), B: S_(2.6, 8.6, Math.PI, 'stand', 0.4), C: S_(0, 9.8, Math.PI, 'stand', 0.4), D: S_(-6.5, 8.6, Math.PI, 'stand', 0.4), E: S_(6.5, 8.6, Math.PI, 'stand', 0.4), road: S_(0, 2, Math.PI, 'stand', 0.1) };
  if (o.busstop) { sp.bench1 = S_(-1.1, 11.4, Math.PI, 'seat', 0.6); sp.bench2 = S_(1.1, 11.4, Math.PI, 'seat', 0.6); }
  return { spots: sp, wide: { a: [0, 6.5, -5], b: [0, 6.2, -2], la: [0, 4, 10] }, walk: [1, 0], extra: [[-14, 9.4], [15, 8], [-20, 8.6], [21, 9.6]], extraY: 0.4 };
};
SETS.park = (o) => {
  const lit = outdoorBase(o);
  const path = box(60, 0.1, 5, o.weather === 'snow' ? 0xdfe4ea : 0xc9b48a, 0); path.position.set(0, 0.05, 4); scene.add(path);
  for (const [x, z, s] of [[-14, -6, 1.2], [-6, -14, 1.1], [8, -12, 1.3], [16, -4, 1.1], [-22, 4, 1.0], [24, 8, 1.2], [-30, -16, 1.4], [30, -18, 1.3], [0, -26, 1.5]]) tree(x, z, s);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshStandardMaterial({ color: o.weather === 'snow' ? 0xcfe2f0 : 0x5a9ad0, roughness: 0.15 })); pond.rotation.x = -Math.PI / 2; pond.position.set(18, 0.08, -16); scene.add(pond);
  bench(0, -1, 0); lampPost(5, -2, lit); lampPost(-14, 7, lit);
  return { spots: { bench1: S_(-1.1, -0.8, 0, 'seat', 0.55), bench2: S_(1.1, -0.8, 0, 'seat', 0.55), A: S_(-3.2, 4, 0), B: S_(3.2, 4, 0), C: S_(0, 5.5, 0), D: S_(-7, 3.5, 0), E: S_(7, 3.5, 0), tree: S_(-12.5, -3.5, 0.3), grass: S_(-5, 9, 0, 'floor') },
    wide: { a: [0, 7, 24], b: [0, 6.5, 20], la: [0, 3.5, 0] }, walk: [1, 0], extra: [[-16, 4], [14, 5], [22, 2], [-24, 6]] };
};
SETS.school = (o) => {
  outdoorBase(o); schoolBuilding(0, -20, o.sign || 'TOWN HIGH SCHOOL', 0xb85a44, 40, 14, o.clock ? o.clock[0] : 8, o.clock ? o.clock[1] : 0);
  const path = box(9, 0.12, 40, 0xc4c2bc, 0); path.position.set(0, 0.06, 6); scene.add(path);
  for (const x of [-26, 26, -38, 38]) tree(x, -6, 1.1); road(26);
  const fl = box(0.25, 14, 0.25, 0xdddddd, 0.02); fl.position.set(14, 7, -4); scene.add(fl); const fg = plane(3, 1.8, canvasTex(300, 180, (g, w, h) => { for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#fff' : '#c33'; g.fillRect(0, i * h / 7, w, h / 7 + 1); } g.fillStyle = '#33a'; g.fillRect(0, 0, w * 0.4, h * 0.54); })); fg.position.set(15.6, 12.8, -4); scene.add(fg);
  return { spots: { A: S_(-2.6, -3, 0), B: S_(2.6, -3, 0), C: S_(0, -1, 0), door: S_(0, -10.5, 0), D: S_(-7, 0, 0), E: S_(7, 0, 0), steps: S_(-6, -11.6, 0, 'floor', 0.3) },
    wide: { a: [4, 7, 34], b: [3, 7.5, 27], la: [0, 7, -10] }, walk: [1, 0], extra: [[-10, 4], [10, 6], [-14, -2], [16, 2], [-4, 10]] };
};
SETS.classroom = (o) => {
  indoorBase(o);
  room(36, 34, 14, 0xe8dcc0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#b08458', '#a07a50'), roughness: 0.8 }), door: -12 });
  for (const [x, txt, c] of [[-8, ['READ', 'EVERY', 'DAY'], '#3a6ab0'], [8, ['BE', 'KIND'], '#c0503a']]) { const pp = plane(4, 5, textTex(txt, { bg: '#fdf6e4', fg: c, size: 90, w: 400, h: 500 })); pp.position.set(x, 8, 16.75); pp.rotation.y = Math.PI; scene.add(pp); }
  const shelfB = box(10, 4, 1.6, 0x8a6444, 0.05); shelfB.position.set(4, 2, 16.1); scene.add(shelfB);
  const bd = box(18, 7, 0.3, 0x2f4a3a, 0.05); bd.position.set(0, 7.5, -16.75); scene.add(bd);
  const lines = Array.isArray(o.board) ? o.board : (o.board ? [o.board] : ['']);
  const bt = plane(17, 6.2, textTex(lines, { bg: '#2f5a3e', fg: '#f4f4ec', size: lines.length > 2 ? 64 : 84, w: 1400, h: 510, font: '"Comic Relief", sans-serif' })); bt.position.set(0, 7.5, -16.55); scene.add(bt);
  const ck = clock(o.clock ? o.clock[0] : 8, o.clock ? o.clock[1] : 25, 1.2); ck.position.set(12.5, 11, -16.75); scene.add(ck);
  windowOnWall(17.75, 8, -2, 10, 5, o.time === 'night' ? [[0, '#101830'], [1, '#2a3060']] : [[0, '#a8c4e0'], [1, '#e0e6ec']], -Math.PI / 2);
  const tdesk = box(6, 3, 2.6, 0x8a6444, 0.08); tdesk.position.set(-9, 1.5, -11.5); scene.add(tdesk);
  const sp = { front: S_(0, -11, 0), A: S_(-4.5, -9, 0), B: S_(4.5, -9, 0), door: S_(-15.5, 4, Math.PI / 2), aisle: S_(0, 7, Math.PI) };
  const xs = [-10.5, -3.5, 3.5, 10.5], zs = [-3, 2.5, 8]; let n = 1; const seats = [];
  for (const z of zs) for (const x of xs) { desk(x, z); chair(x, z + 1.9, Math.PI, 0x3a6ab0); sp['desk' + n] = S_(x, z + 1.7, Math.PI, 'seat'); seats.push('desk' + n); n++; }
  return { spots: sp, seats, wide: { a: [14, 13, 15], b: [13, 12.5, 12], la: [-2, 3, -6] }, walk: [1, 0], bounds: [-17.5, 17.5, -16.5, 16.4] };
};
SETS.hallway = (o) => {
  lockerHall(); if (o.time === 'night') { scene.children.forEach((c) => { if (c.isLight) c.intensity *= 0.45; }); }
  const banner = plane(10, 2.2, textTex(o.sign || 'GO TIGERS!', { bg: '#f2c234', fg: '#7a3a10', size: 140, w: 1200, h: 260 })); banner.position.set(0, 10.5, -29.7); scene.add(banner);
  return { spots: { A: S_(-2.6, 2, 0), B: S_(2.6, 2, 0), C: S_(0, -4, 0), lockerL: S_(-10.4, 1, Math.PI / 2), lockerR: S_(10.4, 1, -Math.PI / 2), floor: S_(-10.6, 5, Math.PI / 2, 'floor') },
    wide: { a: [0, 8, 26], b: [0, 7.5, 21], la: [0, 4, -4] }, walk: [0, -1], extra: [[-9, -10], [9, -14], [-8, -20], [7, -6]], bounds: [-12, 12, -29, 40] };
};
SETS.bedroom = (o) => {
  bedroomSet(o.time === 'night');
  const bl = box(4.9, 0.6, 5.4, o.time === 'night' ? 0x4a5ea8 : 0xc6a8c8, 0.25); bl.position.set(-5, 2.75, -6.6); bl.visible = false; scene.add(bl);
  const dk = box(5, 0.3, 2.6, 0xcf9e62, 0.05); dk.position.set(10, 3.0, -12.8); scene.add(dk); for (const sx of [-1, 1]) { const l = box(0.25, 3, 2.4, 0x8a6444, 0.03); l.position.set(10 + sx * 2.3, 1.5, -12.8); scene.add(l); }
  chair(10, -10.6, Math.PI, 0xe0a040);
  const poster = plane(4, 5, textTex(o.sign ? [o.sign] : ['★'], { bg: '#3a6ab0', fg: '#ffd040', size: 160, w: 400, h: 500 })); poster.position.set(-14.75, 8, -4); poster.rotation.y = Math.PI / 2; scene.add(poster);
  return { spots: { bed: S_(-5, -6.0, 0, 'lie', 2.55), bedside: S_(-2.2, -8.2, Math.PI / 2, 'seat', 0.35), A: S_(2.5, -4, 0), B: S_(6.5, -3, 0), window: S_(6, -11.6, Math.PI), desk: S_(10, -10.8, Math.PI, 'seat'), floor: S_(1, -2, 0, 'floor') },
    blanket: bl, wide: { a: [9, 11, 14], b: [8, 10.5, 11], la: [-1, 3, -8] }, walk: [1, 0], bounds: [-14.5, 14.5, -14.5, 40] };
};
SETS.kitchen = (o) => {
  indoorBase(o, 0xffd9a8);
  room(34, 30, 14, 0xf4e4c0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ddd0', '#c9bfae', 24), roughness: 0.5 }), front: false });
  windowOnWall(-6, 8, -14.75, 8, 5, o.time === 'night' ? [[0, '#101830'], [1, '#2a3060']] : [[0, '#a8c4e0'], [1, '#f0e0c8']]);
  const fridge = box(5, 11, 4, 0xe9eef2, 0.2); fridge.position.set(13, 5.5, -12); scene.add(fridge);
  const ctr = box(16, 3.6, 3, 0xffffff, 0.05); ctr.position.set(-4, 1.8, -13.2); scene.add(ctr); const top = box(16.2, 0.3, 3.2, 0x6a6a72, 0.03); top.position.set(-4, 3.7, -13.2); scene.add(top);
  const table = box(8, 0.3, 4.6, 0xd2a066, 0.05); table.position.set(0, 3.0, -3.5); scene.add(table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = box(0.3, 3, 0.3, 0x9a7044, 0.03); l.position.set(sx * 3.6, 1.5, -3.5 + sz * 1.9); scene.add(l); }
  chair(-2.2, -6.4, 0, 0x3a6ab0); chair(2.2, -6.4, 0, 0xff8fc0); chair(-5.6, -3.5, Math.PI / 2, 0x50a060); chair(5.6, -3.5, -Math.PI / 2, 0xe0b040);
  if (o.time === 'night') { const l = new THREE.PointLight(0xffc888, 50, 20); l.position.set(0, 9, -3); scene.add(l); }
  return { spots: { table1: S_(-2.2, -6.6, 0, 'seat'), table2: S_(2.2, -6.6, 0, 'seat'), table3: S_(-5.8, -3.5, Math.PI / 2, 'seat'), table4: S_(5.8, -3.5, -Math.PI / 2, 'seat'), counter: S_(-4, -10.6, Math.PI), A: S_(-5, 2, 0), B: S_(5, 2, 0), C: S_(0, 3, 0), fridge: S_(9.5, -9, -0.6) },
    table: [0, 3.15, -3.5], wide: { a: [7, 10, 14], b: [6, 9.5, 11], la: [0, 3.5, -4] }, walk: [1, 0], bounds: [-16.5, 16.5, -14.5, 40] };
};
SETS.living = (o) => {
  indoorBase(o, 0xffe0b8);
  room(34, 30, 14, o.wall ? HEX(o.wall) : 0xd8c8b0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: plankTex('#9a7050', '#8a6444'), roughness: 0.8 }), front: false });
  windowOnWall(8, 8, -14.75, 8, 5, o.time === 'night' ? [[0, '#101830'], [1, '#2a3060']] : [[0, '#a8c4e0'], [1, '#f0e0c8']]);
  sofa(-2, -9.5, 0, o.sofa ? HEX(o.sofa) : 0x7a5a8a);
  const rug = box(12, 0.08, 8, 0xc06a4a, 0); rug.position.set(-2, 0.04, -3); scene.add(rug);
  const tb = box(4, 1.4, 2, 0x6a4a34, 0.05); tb.position.set(-2, 0.7, -3); scene.add(tb);
  const lampS = box(0.3, 7, 0.3, 0x333, 0.03); lampS.position.set(-8.5, 3.5, -11); scene.add(lampS); const sh = box(2, 1.6, 2, 0xfff0c8, 0.3, { emissive: 0xffd890, emissiveIntensity: 0.8 }); sh.position.set(-8.5, 7.4, -11); scene.add(sh);
  const pl = new THREE.PointLight(0xffd8a0, o.time === 'night' ? 40 : 15, 18); pl.position.set(-8.5, 7, -10); scene.add(pl);
  const door = box(0.3, 9, 5, 0x8a5a3a, 0.05); door.position.set(16.8, 4.5, -2); scene.add(door);
  const frame = plane(3.4, 2.6, textTex(o.photo ? [o.photo] : ['♥'], { bg: '#fdf6e4', fg: '#c04060', size: o.photo ? 70 : 150, w: 520, h: 400, font: '"Comic Relief", sans-serif' })); frame.position.set(-2, 9.2, -14.7); scene.add(frame);
  if (o.tree) { const tg = new THREE.Group(); for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(3.4 - i * 0.7, 2.8, 8), mat(0x2f7a3e)); c.position.y = 2.5 + i * 1.9; c.castShadow = true; tg.add(c); } const star = box(0.8, 0.8, 0.3, 0xffd040, 0.1, { emissive: 0xffd040, emissiveIntensity: 1.5 }); star.position.y = 10; tg.add(star); tg.position.set(11, 0, -10); scene.add(tg); const tl = new THREE.PointLight(0xffc070, 20, 12); tl.position.set(11, 6, -8); scene.add(tl); }
  return { spots: { couch1: S_(-3.6, -9.3, 0, 'seat', 0.2), couch2: S_(-0.4, -9.3, 0, 'seat', 0.2), A: S_(-6, 0, 0), B: S_(4, 0, 0), C: S_(-1, 2.5, 0), door: S_(14.2, -2, -Math.PI / 2), window: S_(8, -11.8, Math.PI), floor: S_(2, -3, 0, 'floor') },
    wide: { a: [8, 10, 15], b: [7, 9.5, 12], la: [-1, 3.5, -5] }, walk: [1, 0], bounds: [-16.5, 16.5, -14.5, 40] };
};
SETS.hospital = (o) => {
  newScene(new THREE.Color(0));
  indoorLights(o.time === 'night' ? 0x9ab0ff : 0xf4f8ff, o.time === 'night' ? 0.6 : 1.5, o.time === 'night' ? 0.6 : 1.0, V(-14, 18, 10));
  room(30, 30, 14, 0xbfe0da, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#e6ecea', '#d4dcda', 24), roughness: 0.35 }), front: false });
  windowOnWall(-6, 8.5, -14.75, 8, 6, o.time === 'night' ? [[0, '#101830'], [1, '#2a3060']] : [[0, '#9ab8e0'], [1, '#f2d0b0']]);
  bed(-3, -8, 0, 0x9cc6e6, 0xb0b6c0);
  const prop = box(3.4, 1.0, 2.6, 0xffffff, 0.4); prop.position.set(-3, 3.6, -9.6); prop.rotation.x = 0.9; scene.add(prop);
  const bl = box(4.9, 1.2, 5.6, 0x9cc6e6, 0.3); bl.position.set(-3, 2.9, -5.6); bl.visible = false; scene.add(bl);
  const pole = box(0.18, 10, 0.18, 0xb0b0b8, 0.02); pole.position.set(3, 5, -12); scene.add(pole);
  const bag = box(1.0, 1.4, 0.4, 0xdff0fa, 0.2); bag.position.set(3, 9.2, -12); scene.add(bag);
  const mon = box(3.4, 2.4, 0.6, 0x2a2e34, 0.08); mon.position.set(5.5, 7.5, -14.2); scene.add(mon);
  const mtex = canvasTex(512, 320, () => {});
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.0), new THREE.MeshBasicMaterial({ map: mtex })); scr.position.set(5.5, 7.5, -13.88); scene.add(scr);
  chair(2.6, -7, -Math.PI / 2, 0x7a8aa8);
  if (o.time === 'night') { const l = new THREE.PointLight(0xffe0b0, 30, 14); l.position.set(-1, 7, -6); scene.add(l); }
  const g = mtex.image.getContext('2d');
  const tick = (t) => { g.fillStyle = '#0a1a10'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#4af08a'; g.lineWidth = 5; g.beginPath(); for (let x = 0; x < 512; x += 4) { const u = ((x / 512) * 3 + t * 1.2) % 1; const y = u > 0.45 && u < 0.5 ? 160 - 110 * Math.sin((u - 0.45) / 0.05 * Math.PI) : 170; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.fillStyle = '#4af08a'; g.font = 'bold 60px sans-serif'; g.fillText('72', 400, 70); mtex.needsUpdate = true; };
  return { spots: { bed: S_(-3, -4.6, 0, 'lie', 2.6), bedside: S_(2.8, -7, -Math.PI / 2, 'seat'), A: S_(3.5, -2, -0.5), B: S_(7, 0, -0.4), door: S_(10, 4, -Math.PI / 2), window: S_(-6, -12, Math.PI) },
    blanket: bl, tick, wide: { a: [10, 10, 10], b: [9, 9.5, 7.5], la: [-1.5, 3.5, -7] }, walk: [1, 0], bounds: [-14.5, 14.5, -14.5, 40] };
};
SETS.hospital_hall = (o) => {
  hhSet({ night: o.time === 'night' });
  chair(-6.2, -6, Math.PI / 2, 0x7a8aa8); chair(-6.2, -9, Math.PI / 2, 0x7a8aa8);
  const desk2 = box(5, 3.6, 2.4, 0xe8eef0, 0.08); desk2.position.set(5.6, 1.8, -14); scene.add(desk2);
  return { spots: { A: S_(-2, 2, 0), B: S_(2, 2, 0), C: S_(0, -5, 0), chair: S_(-6.0, -6, Math.PI / 2, 'seat'), chair2: S_(-6.0, -9, Math.PI / 2, 'seat'), desk: S_(5.6, -16, 0) },
    wide: { a: [2, 6.5, 16], b: [1.5, 6.2, 12], la: [0, 4, -8] }, walk: [0, -1], extra: [[5, -22], [-3, -26]], bounds: [-7.5, 7.5, -39, 40] };
};
SETS.cafeteria = (o) => {
  indoorBase(o);
  room(40, 40, 15, 0xe6d8b8, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#d8d0c0', '#c0b8a8', 30), roughness: 0.4 }), front: false });
  for (const tz of [-8, 4]) { const tb = box(22, 0.3, 4, 0xd8dce0, 0.05); tb.position.set(0, 3.0, tz); scene.add(tb); for (const sz of [-1, 1]) { const b = box(22, 0.3, 1.4, 0x5a8ac0, 0.05); b.position.set(0, 1.9, tz + sz * 3); scene.add(b); } for (const sx of [-10, 10]) { const l = box(0.4, 3, 0.4, 0x777, 0.03); l.position.set(sx, 1.5, tz); scene.add(l); } }
  const sg = plane(12, 2.2, textTex(o.sign || 'CAFETERIA', { bg: '#c0503a', fg: '#fff', size: 140, w: 1300, h: 240 })); sg.position.set(0, 11.5, -19.7); scene.add(sg);
  const sp = { A: S_(-4, 10, 0), B: S_(4, 10, 0), C: S_(0, 12, 0) }; const seats = [];
  [-7.5, -2.5, 2.5, 7.5].forEach((x, i) => { sp['seat' + (i + 1)] = S_(x, 0.8, 0, 'seat'); seats.push('seat' + (i + 1)); });
  [-8, -4, 0, 4, 8].forEach((x, i) => { sp['back' + (i + 1)] = S_(x, -11.1, 0, 'seat'); seats.push('back' + (i + 1)); });
  return { spots: sp, seats, table: [0, 3.15, 3.0], wide: { a: [0, 10, 26], b: [0, 9.5, 22], la: [0, 3, -2] }, walk: [1, 0], bounds: [-19.5, 19.5, -19.5, 40] };
};
SETS.stage = (o) => {
  const s = audSet({ spot: o.spotlight === false ? 0 : 600, bright: o.crowd !== false });
  s.lily.visible = false; s.kids.forEach((k) => k.visible = false);
  if (o.crowd === false) s.parents.forEach((p) => p.visible = false);
  const sg = plane(16, 2.4, textTex(o.sign || 'TALENT SHOW', { bg: '#1a1014', fg: '#ffd040', size: 150, w: 1500, h: 240 })); sg.position.set(0, 15.5, -27.2); scene.add(sg);
  return { spots: { stage: S_(0, -17.6, 0, 'stand', 3), stageL: S_(-4.5, -18.5, 0, 'stand', 3), stageR: S_(4.5, -18.5, 0, 'stand', 3), wings: S_(-10.5, -17, 0.5, 'stand', 3), aisle: S_(0, 12, Math.PI), back: S_(3, 20, Math.PI) },
    crowd: s.parents, wide: { a: [0, 8, 16], b: [0, 7.5, 11], la: [0, 5, -18] }, walk: [1, 0], bounds: [-22.5, 22.5, -27, 27.5] };
};
SETS.store = (o) => {
  indoorBase(o);
  room(36, 30, 14, 0xf0ece0, 0, { floorMat: new THREE.MeshStandardMaterial({ map: checkerTex('#eeeeea', '#d8d8d2', 30), roughness: 0.3 }), front: false });
  shelf(-10, -13.8, 0); shelf(0, -13.8, 0, true); shelf(10, -13.8, 0); shelf(-17, 0, Math.PI / 2, true);
  const ctr = box(9, 3.6, 3, 0x8a5a3a, 0.05); ctr.position.set(8, 1.8, -2); scene.add(ctr); const reg = box(1.6, 1.2, 1.2, 0x333338, 0.1); reg.position.set(9.5, 4.2, -2.4); scene.add(reg);
  const sg = plane(14, 2.2, textTex(o.sign || 'CORNER STORE', { bg: '#2a7a4a', fg: '#fff', size: 140, w: 1400, h: 220 })); sg.position.set(0, 11.6, -14.7); scene.add(sg);
  return { spots: { counter: S_(8, -4.4, 0), A: S_(-3, 1, 0), B: S_(3, 2, -0.4), C: S_(-6, -8, Math.PI), door: S_(0, 10, Math.PI) }, wide: { a: [-6, 10, 16], b: [-5, 9.5, 13], la: [2, 3.5, -5] }, walk: [1, 0], bounds: [-17.5, 17.5, -14.5, 40] };
};
SETS.field = (o) => {
  const lit = outdoorBase(o);
  const f = box(70, 0.06, 44, o.weather === 'snow' ? 0xeef2f6 : 0x4f9a40, 0); f.position.set(0, 0.03, -6); scene.add(f);
  for (const [w, d, x, z] of [[70, 0.3, 0, 16], [70, 0.3, 0, -28], [0.3, 44, 0, -6]]) { const l = box(w, 0.08, d, 0xffffff, 0); l.position.set(x, 0.08, z); scene.add(l); }
  const goal = new THREE.Group(); for (const sx of [-5, 5]) { const p = box(0.4, 6, 0.4, 0xffffff, 0.05); p.position.set(sx, 3, 0); goal.add(p); } const cb = box(10.4, 0.4, 0.4, 0xffffff, 0.05); cb.position.y = 6; goal.add(cb); const net = box(10, 6, 0.1, 0xdddddd, 0, { transparent: true, opacity: 0.35 }); net.position.set(0, 3, -2.5); goal.add(net); goal.position.set(-6, 0, -26); scene.add(goal);
  const bl = box(8, 2.4, 3, 0xb0b0b8, 0.05); bl.position.set(16, 1.2, 12); scene.add(bl); const bl2 = box(8, 0.4, 3, 0x8a8a92, 0.05); bl2.position.set(16, 3.6, 14); scene.add(bl2);
  for (const [x, z] of [[-40, -30], [-46, 0], [44, -20], [40, 20]]) tree(x, z, 1.4);
  if (lit) { lampPost(-34, 18, true); lampPost(34, 18, true); }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat(0xffffff)); ball.position.set(1.5, 0.55, 3); ball.castShadow = true; scene.add(ball);
  return { spots: { A: S_(-3, 2, 0), B: S_(3, 2, 0), C: S_(0, -4, 0), goal: S_(-6, -24, 0), bleachers: S_(15, 12.2, 0, 'seat', 0.5), D: S_(-8, 0, 0.3), E: S_(8, 0, -0.3) },
    ball, wide: { a: [0, 9, 26], b: [0, 8.5, 21], la: [0, 3, -4] }, walk: [1, 0], extra: [[-12, -6], [10, -10], [-4, -14], [14, -2]] };
};
SETS.insert = (o) => {
  newScene(new THREE.Color(0x0a0a0c)); indoorLights(0xffe8c8, 1.6, 0.8, V(-6, 20, 8));
  const t = box(40, 1, 30, 0x8a6444, 0); t.position.y = -0.5; t.material = new THREE.MeshStandardMaterial({ map: plankTex('#8a6444', '#7c5a3c'), roughness: 0.8 }); scene.add(t);
  const lines = Array.isArray(o.text) ? o.text : [o.text || ''];
  const k = o.kind || 'note';
  if (k === 'phone') {
    const ph = box(4.6, 0.4, 9, 0x111116, 0.4); ph.position.y = 0.2; scene.add(ph);
    const scr = plane(4.1, 8.3, canvasTex(410, 830, (g, w, h) => { g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, w, h); g.fillStyle = '#222'; g.font = 'bold 28px Poppins, sans-serif'; g.textAlign = 'center'; g.fillText(o.from || 'Mom', w / 2, 60); let y = 130; lines.forEach((ln, i) => { const mine = ln.startsWith('>'); const txt = mine ? ln.slice(1).trim() : ln; g.font = '26px Poppins, sans-serif'; const ws = txt.split(' '); const rows = []; let cur = ''; ws.forEach((wd) => { if (g.measureText(cur + ' ' + wd).width > 280) { rows.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd; }); rows.push(cur); const bh = rows.length * 34 + 24; g.fillStyle = mine ? '#2a7cf0' : '#e2e4ea'; g.beginPath(); g.roundRect(mine ? w - 330 : 30, y, 300, bh, 22); g.fill(); g.fillStyle = mine ? '#fff' : '#222'; g.textAlign = 'left'; rows.forEach((r, j) => g.fillText(r, (mine ? w - 315 : 45), y + 40 + j * 34)); y += bh + 22; }); }), { emissive: 0.9 });
    scr.rotation.x = -Math.PI / 2; scr.position.y = 0.42; scene.add(scr);
  } else {
    const bg = k === 'drawing' ? '#fffdf2' : k === 'sign' ? '#ffde5a' : '#fdfcf4';
    const p = plane(8, 10.5, canvasTex(800, 1050, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); if (k !== 'drawing' && k !== 'sign') { g.strokeStyle = 'rgba(90,120,200,.35)'; g.lineWidth = 3; for (let y = 120; y < h; y += 62) { g.beginPath(); g.moveTo(40, y); g.lineTo(w - 40, y); g.stroke(); } g.strokeStyle = 'rgba(220,80,80,.5)'; g.beginPath(); g.moveTo(110, 0); g.lineTo(110, h); g.stroke(); } if (k === 'drawing') { g.fillStyle = '#ffcf2a'; g.beginPath(); g.arc(640, 160, 90, 0, 7); g.fill(); g.fillStyle = '#5aa84a'; g.fillRect(0, 860, w, 190); } g.fillStyle = k === 'sign' ? '#c0306a' : '#2a3a8a'; g.font = `${k === 'sign' ? 'bold 96px Poppins' : '64px "Comic Relief"'}, sans-serif`; g.textAlign = 'center'; const top = k === 'drawing' ? 330 : 200; lines.forEach((ln, i) => g.fillText(ln, w / 2, top + i * (k === 'sign' ? 130 : 96))); }));
    p.rotation.x = -Math.PI / 2; p.rotation.z = 0.06; p.position.y = 0.02; scene.add(p);
    if (k === 'letter') { const env = box(8.6, 0.1, 5, 0xe8d8b0, 0.02); env.position.set(3, 0.06, 6.5); env.rotation.y = -0.3; scene.add(env); }
  }
  return { spots: {}, wide: { a: [0.3, 15, 3.2], b: [0.1, 11.5, 2.2], la: [0, 0, 0.6] }, walk: [1, 0] };
};
SETS.town = (o) => { const f = S.town(); return { spots: {}, wide: null, townCam: true, walk: [1, 0] }; };

// ---------------------------------------------------------------- props
function prop(kind, text) {
  const g = new THREE.Group();
  if (kind === 'phone') return phone();
  if (kind === 'book') { const b = box(1.4, 0.35, 1.9, 0xc04040, 0.05); g.add(b); }
  else if (kind === 'paper' || kind === 'letter' || kind === 'card') { const p = plane(1.4, 1.8, textTex(text ? [].concat(text) : ['- - -', '- - - -'], { bg: kind === 'card' ? '#ffd0e0' : '#fdfcf4', fg: '#3a4a9a', size: 60, w: 420, h: 540, font: '"Comic Relief", sans-serif' })); p.rotation.x = -Math.PI / 2; g.add(p); }
  else if (kind === 'gift') { const b = box(1.6, 1.4, 1.6, 0xd03a4a, 0.08); g.add(b); const r1 = box(1.65, 1.45, 0.3, 0xffd040, 0.02); g.add(r1); const r2 = box(0.3, 1.45, 1.65, 0xffd040, 0.02); g.add(r2); }
  else if (kind === 'flower') { const st = box(0.12, 2.2, 0.12, 0x3a8a3a, 0.02); st.position.y = 0.6; g.add(st); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const p = box(0.4, 0.4, 0.1, 0xff6a9a, 0.1); p.position.set(Math.cos(a) * 0.35, 1.8 + Math.sin(a) * 0.35, 0); g.add(p); } const c = box(0.3, 0.3, 0.15, 0xffd040, 0.08); c.position.y = 1.8; g.add(c); }
  else if (kind === 'balloon') { const s = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 14), mat(0xe03a5a, { roughness: 0.3 })); s.scale.y = 1.2; s.position.y = 5.2; s.castShadow = true; g.add(s); const st = box(0.04, 4.2, 0.04, 0xffffff, 0); st.position.y = 2.2; g.add(st); }
  else if (kind === 'umbrella') { const st = box(0.12, 3.6, 0.12, 0x333, 0.02); st.position.y = 1.4; g.add(st); const c = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 12), mat(0x2a4a8a)); c.position.y = 3.6; c.castShadow = true; g.add(c); }
  else if (kind === 'backpack') { const b = box(1.6, 2.0, 0.9, 0x3a6ab0, 0.25); g.add(b); }
  else if (kind === 'trophy') { const c = box(0.9, 1.0, 0.9, 0xf2c234, 0.3, { metalness: 0.6, roughness: 0.3 }); c.position.y = 0.9; g.add(c); const b = box(0.7, 0.4, 0.7, 0x6a4a2a, 0.05); g.add(b); }
  else if (kind === 'sign') { const p = plane(3.6, 1.9, textTex([].concat(text || 'HI!'), { bg: '#fffdf2', fg: '#c0306a', size: 90, w: 720, h: 380 })); p.position.y = 1.6; g.add(p); }
  else if (kind === 'ball') { const s = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat(0xffffff)); g.add(s); }
  else if (kind === 'cake') { const c = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.1, 24), mat(0xffe0f0)); c.position.y = 0.55; g.add(c); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const cd = box(0.1, 0.6, 0.1, 0x6ab0ff, 0.02); cd.position.set(Math.cos(a) * 0.8, 1.4, Math.sin(a) * 0.8); g.add(cd); const fl = box(0.12, 0.2, 0.12, 0xffc040, 0.05, { emissive: 0xffa020, emissiveIntensity: 2 }); fl.position.set(Math.cos(a) * 0.8, 1.8, Math.sin(a) * 0.8); g.add(fl); } }
  else if (kind === 'tray') { const t = box(2.4, 0.15, 1.6, 0x4a7ab0, 0.03); g.add(t); const f = box(0.8, 0.3, 0.8, 0xe0b060, 0.1); f.position.set(-0.4, 0.2, 0); g.add(f); const m = box(0.4, 0.7, 0.4, 0xffffff, 0.05); m.position.set(0.7, 0.4, 0.2); g.add(m); }
  else if (kind === 'blanket') { const b = box(2.4, 0.3, 1.6, 0xf0d080, 0.12); g.add(b); }
  else if (kind === 'guitar') { const b = box(1.4, 1.8, 0.4, 0xc0703a, 0.3); g.add(b); const n = box(0.25, 2.4, 0.2, 0x5a3a1a, 0.03); n.position.y = 2.0; g.add(n); }
  else if (kind === 'jar') { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 16), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.6 })); j.position.y = 0.65; g.add(j); const c = box(0.8, 0.5, 0.8, 0xf2c234, 0.1); c.position.y = 0.3; g.add(c); }
  else { const b = box(1, 1, 1, 0xaaaaaa, 0.1); g.add(b); }
  return g;
}

// ---------------------------------------------------------------- fx
function floaters(char, color, n, origin, size = 0.9) {
  const tex = textTex(char, { bg: 'rgba(0,0,0,0)', fg: color, size: 200, w: 256, h: 256 }); const arr = [];
  for (let i = 0; i < n; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); scene.add(p); arr.push(p); }
  return (t, o2) => { const o = o2 || origin; arr.forEach((p, i) => { const u = (t * 0.4 + i / n) % 1; p.position.set(o.x + Math.sin(i * 2.3 + t) * 1.2, o.y + u * 3.5, o.z + 0.4); p.material.opacity = 1 - u; p.lookAt(camera.position); }); };
}
function confetti(n = 500, c = V(0, 0, 0)) {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.04, 0.32), new THREE.MeshBasicMaterial({ color: 0xffffff }), n); scene.add(m);
  const cols = [0xe04848, 0x3fae5a, 0xf2c234, 0x4fa3e0, 0xee8a3a, 0x9a6ad6].map((x) => new THREE.Color(x));
  const seeds = []; for (let i = 0; i < n; i++) { seeds.push([Math.random() * 30 - 15, Math.random() * 14, Math.random() * 24 - 12, Math.random() * 6]); m.setColorAt(i, cols[i % 6]); }
  const d = new THREE.Object3D();
  return (t) => { seeds.forEach(([x, y, z, ph], i) => { d.position.set(c.x + x + Math.sin(t * 2 + ph) * 0.5, c.y + ((y - t * 3) % 14 + 14) % 14, c.z + z); d.rotation.set(t * 3 + ph, t * 2 + ph, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; };
}


// ---------------------------------------------------------------- faces v2 (expressive, lip-sync, blink)
const face2Cache = {};
const HAPPY = new Set(['smile', 'laugh', 'happycry', 'soft', 'sing']);
const SADS = new Set(['sad', 'cry']);
function face2Tex(mood, mouth, blink) {
  const key = mood + '|' + mouth + '|' + (blink ? 1 : 0);
  if (face2Cache[key]) return face2Cache[key];
  const t = canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256); g.lineCap = 'round'; g.lineJoin = 'round';
    const ink = '#1b1b20'; g.strokeStyle = ink; g.fillStyle = ink;
    const happy = HAPPY.has(mood), sad = SADS.has(mood);
    const L = 90, R = 166, ey = sad ? 112 : 106;
    // brows
    g.lineWidth = 8;
    const br = (x0, y0, x1, y1, curve = 0) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - curve, x1, y1); g.stroke(); };
    if (sad) { br(64, 86, 108, 70, 2); br(192, 86, 148, 70, 2); }
    else if (mood === 'angry') { br(64, 70, 110, 88); br(192, 70, 146, 88); }
    else if (mood === 'surprised') { br(66, 66, 110, 62, 8); br(190, 66, 146, 62, 8); }
    else if (happy) { br(68, 80, 110, 76, 8); br(188, 80, 146, 76, 8); }
    else { br(70, 80, 108, 79, 2); br(186, 80, 148, 79, 2); }
    // eyes
    const closedLid = (x) => { g.lineWidth = 9; g.beginPath(); g.arc(x, ey - 6, 17, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); };
    const happyLid = (x) => { g.lineWidth = 10; g.beginPath(); g.arc(x, ey + 10, 18, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); };
    const eye = (x) => {
      const rx = mood === 'surprised' ? 15 : 13, ry = mood === 'surprised' ? 24 : (sad ? 19 : 22);
      g.fillStyle = ink; g.beginPath(); g.ellipse(x, ey, rx, ry, 0, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x + 4, ey - 8, 5.5, 6.5, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(x - 5, ey + 9, 2.6, 0, 7); g.fill(); g.fillStyle = ink;
    };
    if (blink || mood === 'sleep') { closedLid(L); closedLid(R); }
    else if (mood === 'laugh' || mood === 'happycry') { happyLid(L); happyLid(R); }
    else { eye(L); eye(R); }
    // cheeks + tears
    if (happy || mood === 'soft') { g.fillStyle = 'rgba(255,110,130,.33)'; g.beginPath(); g.ellipse(62, 150, 19, 11, 0, 0, 7); g.ellipse(194, 150, 19, 11, 0, 0, 7); g.fill(); }
    if (mood === 'cry' || mood === 'happycry') { g.fillStyle = 'rgba(90,176,255,.9)'; for (const x of [L + 8, R + 8]) { g.beginPath(); g.moveTo(x - 5, ey + 16); g.quadraticCurveTo(x - 7, ey + 52, x, ey + 62); g.quadraticCurveTo(x + 7, ey + 52, x + 5, ey + 16); g.fill(); } }
    // mouth
    g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 9;
    const tongue = (cx, cy, w) => { g.fillStyle = '#e8505e'; g.beginPath(); g.ellipse(cx, cy, w, w * 0.45, 0, 0, 7); g.fill(); g.fillStyle = ink; };
    const cx = 128;
    if (mood === 'sleep') { g.beginPath(); g.ellipse(cx, 172, 8, 10, 0, 0, 7); g.fill(); }
    else if (mood === 'sing') { const h = 14 + mouth * 7; g.beginPath(); g.ellipse(cx, 172, 15 + mouth * 3, h, 0, 0, 7); g.fill(); }
    else if (mood === 'surprised') { const h = 14 + mouth * 6; g.beginPath(); g.ellipse(cx, 178, 13 + mouth * 2, h, 0, 0, 7); g.fill(); }
    else if (happy) {
      if (mouth === 0) { g.beginPath(); g.arc(cx, 132, 46, 0.22 * Math.PI, 0.78 * Math.PI); g.stroke(); }
      else { const h = mouth === 1 ? 26 : 44; g.beginPath(); g.moveTo(cx - 40, 160); g.quadraticCurveTo(cx, 166, cx + 40, 160); g.quadraticCurveTo(cx + 34, 160 + h, cx, 162 + h); g.quadraticCurveTo(cx - 34, 160 + h, cx - 40, 160); g.closePath(); g.fill(); if (mouth === 2) tongue(cx, 162 + h * 0.72, 18); }
    }
    else if (sad) {
      if (mouth === 0) { g.beginPath(); g.arc(cx, 212, 34, 1.27 * Math.PI, 1.73 * Math.PI); g.stroke(); }
      else { const h = mouth === 1 ? 11 : 19; g.beginPath(); g.ellipse(cx, 186, 17 + mouth * 3, h, 0, 0, 7); g.fill(); g.lineWidth = 7; g.beginPath(); g.moveTo(cx - 30, 194); g.lineTo(cx - 20, 188); g.moveTo(cx + 30, 194); g.lineTo(cx + 20, 188); g.stroke(); }
    }
    else if (mood === 'angry') {
      if (mouth === 0) { g.beginPath(); g.arc(cx, 206, 30, 1.22 * Math.PI, 1.78 * Math.PI); g.stroke(); }
      else { g.beginPath(); g.ellipse(cx, 184, 20, 8 + mouth * 6, 0, 0, 7); g.fill(); }
    }
    else { // neutral
      if (mouth === 0) { g.beginPath(); g.moveTo(cx - 22, 172); g.quadraticCurveTo(cx, 175, cx + 22, 172); g.stroke(); }
      else { const h = mouth === 1 ? 12 : 20; g.beginPath(); g.ellipse(cx, 174, 18 + mouth * 3, h, 0, 0, 7); g.fill(); if (mouth === 2) tongue(cx, 174 + h * 0.5, 10); }
    }
  });
  face2Cache[key] = t; return t;
}
function face2(av, mood, mouth = 0, blink = false) {
  const k = mood + mouth + blink; if (av.userData.f2 === k) return; av.userData.f2 = k;
  av.userData.face.material.map = face2Tex(mood, mouth, blink); av.userData.face.material.needsUpdate = true;
}
function normMood(m) { if (m === 'talk') return ['neutral', 1]; if (m === 'talksad') return ['sad', 1]; return [m || 'neutral', 0]; }
// ---------------------------------------------------------------- actors
function makeActor(spec) {
  if (spec.type === 'dog') { const d = dog({ color: spec.color || 0xd8a060, collar: spec.collar }); scene.add(d); d.userData.isDog = true; return d; }
  const a = avatar(spec); if (spec.small) a.scale.setScalar(0.72); scene.add(a); return a;
}
function headOf(a) { scene.updateMatrixWorld(); if (a.userData.isDog) return a.userData.head.getWorldPosition(V(0, 0, 0)); return a.userData.head.getWorldPosition(V(0, 0, 0)); }

window.setupBeat = async (beat, dur) => {
  await ready;
  DUR = dur; camera.fov = 60; camera.updateProjectionMatrix();
  const b = beat || {};
  const setName = SETS[b.set] ? b.set : 'street';
  const opts = { ...b, time: b.time || (['street', 'park', 'school', 'field'].includes(setName) ? 'day' : 'day') };
  const ST = SETS[setName](opts);
  const updaters = [];
  if (ST.tick) updaters.push(ST.tick);
  if (ST.townCam) { current = (t) => { const a = t / DUR * 0.6; camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(Math.sin(0.6 + a) * 120, 80, Math.cos(0.6 + a) * 120); camera.lookAt(0, 0, 2); }; return true; }
  // weather
  if (b.weather === 'rain' || (b.fx || []).includes('rain')) updaters.push(rain(1400, 0, 6));
  if (b.weather === 'snow' || (b.fx || []).includes('snow')) updaters.push(snow(1100, 0, 6));
  // cast
  const cast = (b.cast || []).slice(0, 6);
  const used = {}; const actors = [];
  const spotNames = Object.keys(ST.spots);
  const standSpots = spotNames.filter((k) => ST.spots[k].mode === 'stand');
  cast.forEach((c, i) => {
    const spec = { ...castSpec(c.who) }; if (c.face) spec.face = c.face; if (!spec.face) spec.face = 'neutral';
    if (c.small !== undefined) spec.small = c.small;
    const av = makeActor(spec); av.userData.spec = spec;
    let sp = ST.spots[c.spot] || ST.spots[standSpots[i % Math.max(1, standSpots.length)]] || S_(i * 3 - 3, 0, 0);
    const key = c.spot || standSpots[i % Math.max(1, standSpots.length)];
    const k = used[key] = (used[key] || 0) + 1;
    const base = V(sp.p[0], sp.p[1], sp.p[2]);
    if (k > 1 && sp.mode === 'stand') { const side = V(Math.cos(sp.ry), 0, -Math.sin(sp.ry)); base.addScaledVector(side, (k % 2 ? -1 : 1) * 2.4 * Math.ceil((k - 1) / 2)); }
    actors.push({ c, av, sp, base, ry: sp.ry, spec, small: !!spec.small, s: spec.small ? 0.72 : 1 });
  });
  // pairing: hug / hold hands
  actors.forEach((A, i) => {
    if ((A.c.do === 'hug' || A.c.do === 'handhold') && A.c.with !== undefined && actors[A.c.with] && !A.paired) {
      const B = actors[A.c.with]; const mid = A.base.clone(); const side = V(Math.cos(A.sp.ry), 0, -Math.sin(A.sp.ry));
      const gap = A.c.do === 'hug' ? 0.95 : 1.6;
      A.base = mid.clone().addScaledVector(side, -gap); B.base = mid.clone().addScaledVector(side, gap); B.base.y = mid.y;
      if (A.c.do === 'hug') { A.ry = R2(side.x, side.z); B.ry = R2(-side.x, -side.z); A.faceTo = B; B.faceTo = A; }
      A.paired = B.paired = true; B.pairDo = A.c.do;
    }
  });
  // place + props
  actors.forEach((A) => {
    const { av, sp, c } = A;
    av.position.copy(A.base); av.rotation.y = A.ry;
    if (A.av.userData.isDog) { av.position.y = Math.max(0, A.base.y) + (sp.mode === 'seat' ? 0 : 0); return; }
    if (sp.mode === 'seat') { av.position.y = A.base.y + (A.small ? 0.51 : -0.05); av.translateZ(0.2); }
    if (sp.mode === 'floor') { av.position.y = A.base.y - 1.45 * A.s; }
    if (sp.mode === 'lie') { av.rotation.set(-Math.PI / 2 + 0.45, 0, 0); av.position.set(A.base.x, A.base.y, A.base.z); if (ST.blanket) ST.blanket.visible = true; }
    if (c.prop) { const pk = [].concat(c.prop)[0]; const obj = prop(pk, c.propText); if (['balloon', 'umbrella', 'flower', 'sign', 'guitar'].includes(pk)) { obj.rotation.x = Math.PI / 2 * 0; attach(av, 1, obj, -2.0); A.holdUp = pk; } else if (['backpack'].includes(pk)) { obj.position.set(0, 3, -0.75); av.add(obj); } else { attach(av, 0, obj, -2.0); A.hold = pk; } }
  });
  // placed props (on the table / at a spot)
  (b.props || []).forEach((p) => { const obj = prop(p.kind, p.text); const at = (p.at === 'table' && ST.table) ? V(...ST.table) : (ST.spots[p.at] ? V(...ST.spots[p.at].p) : V(0, 0, 0)); obj.position.copy(at); if (p.at === 'table' && ST.table) obj.position.y = ST.table[1]; if (p.kind === 'paper' || p.kind === 'letter') obj.position.y += 0.05; scene.add(obj); });
  if (ST.table && setName === 'cafeteria') actors.forEach((A) => { if (A.sp.mode === 'seat') { const t = prop('tray'); t.position.set(A.base.x, 3.25, A.base.z + 2.0); scene.add(t); } });
  // extras
  const nx = Math.min(b.extras | 0, 10);
  if (nx > 0) {
    const pool = [0, 1, 2, 3, 4, 5, 0, 1, 2, 3].map((i, j) => j < 6 ? { ...KIDS[(i + 2) % 6], face: 'smile' } : { ...ADULTS.parents[i], face: 'smile' });
    const extraFace = b.extrasFace || 'smile';
    if (ST.seats) { const free = ST.seats.filter((k) => !actors.some((A) => A.c.spot === k)); free.slice(0, nx).forEach((k, i) => { const sp = ST.spots[k]; const a = avatar({ ...pool[i % 6], face: extraFace }); face2(a, normMood(extraFace)[0]); seat(a, sp.p[0], sp.p[2], sp.ry); a.position.y = sp.p[1] - 0.05; if (setName === 'cafeteria') { const t = prop('tray'); t.position.set(sp.p[0], 3.25, sp.p[2] + 2.0); scene.add(t); } updaters.push((t) => pose(a, { sit: true, headY: Math.sin(t * 1.3 + i) * 0.25 })); }); }
    else if (ST.extra) ST.extra.slice(0, nx).forEach(([x, z], i) => { const a = avatar({ ...pool[i % 10], face: extraFace }); face2(a, normMood(extraFace)[0]); if (i % 3 === 0) a.scale.setScalar(0.85); a.position.set(x, ST.extraY || 0, z); a.rotation.y = Math.random() * 6; scene.add(a); updaters.push((t) => pose(a, { headY: Math.sin(t * 1.1 + i) * 0.3 })); });
  }
  if (ST.crowd && b.crowdFace) ST.crowd.forEach((p) => setFace(p, b.crowdFace));
  if (ST.crowd && b.crowdDo === 'clap') updaters.push((t) => ST.crowd.forEach((p, i) => { const c = Math.sin(t * 18 + i) > 0; pose(p, { sit: true, armL: c ? 'hug' : 'forward', armR: c ? 'hug' : 'forward' }); }));
  // bubble
  if (b.bubble && actors[b.bubble.who || 0]) bubbleOver(actors[b.bubble.who || 0].av, String(b.bubble.text).slice(0, 18), 1.0);
  // fx
  const fx = b.fx || [];
  const anchorActor = actors[0];
  if (fx.includes('notes')) { const n = floaters('♪', '#ffe680', 6); updaters.push((t) => n(t, anchorActor ? headOf(anchorActor.av) : V(0, 5, 0))); }
  if (fx.includes('zzz')) { const n = floaters('z', '#cfe0ff', 4); updaters.push((t) => n(t, anchorActor ? headOf(anchorActor.av) : V(0, 5, 0))); }
  if (fx.includes('hearts')) { const n = floaters('♥', '#ff5a8a', 6); updaters.push((t) => { const h = anchorActor ? headOf(anchorActor.av) : V(0, 5, 0); if (actors[1]) h.lerp(headOf(actors[1].av), 0.5); n(t, h); }); }
  if (fx.includes('confetti')) { const c0 = actors[0] ? actors[0].base.clone() : V(0, 0, 0); updaters.push(confetti(600, c0)); }
  if (fx.includes('stars')) { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }), 300); const d = new THREE.Object3D(); for (let i = 0; i < 300; i++) { d.position.set(Math.random() * 300 - 150, 40 + Math.random() * 60, -80 - Math.random() * 60); d.updateMatrix(); m.setMatrixAt(i, d.matrix); } scene.add(m); }
  // fill + key light so faces always read
  const fill = new THREE.DirectionalLight(0xfff0e0, b.time === 'night' ? 0.6 : 0.5); scene.add(fill); scene.add(fill.target);
  if ((b.time === 'night' || b.time === 'dusk') && actors[0]) { actors.slice(0, 2).forEach((A) => { const kl = new THREE.PointLight(0xffd8a8, 55, 18); kl.position.copy(A.base).add(V(2, 8, 4)); scene.add(kl); }); }
  // rim light for separation
  const rim = new THREE.DirectionalLight(b.time === 'night' ? 0xa8c0ff : 0xffe2c0, b.time === 'night' ? 1.4 : 0.9); scene.add(rim); scene.add(rim.target);
  actors.forEach((A) => { A.blinkSeed = Math.random(); });
  const mouthAt = (t) => { const e = b._mouth; if (!e) return -1; const k = Math.floor((t - (b._mouthOff || 0)) * 30); return k >= 0 && k < e.length ? e[k] : 0; };
  // ---------------- per-frame
  const walkDir = V(ST.walk[0], 0, ST.walk[1]);
  current = (t) => {
    const p = clamp(t / DUR);
    updaters.forEach((u) => u(t));
    actors.forEach((A, i) => {
      const { av, c } = A; const act = A.pairDo && !c.do ? A.pairDo : (c.do || 'stand');
      const lip = (c.do === 'talk' || c.do === 'sing' || c.do === 'cry') && b._mouth ? mouthAt(t) : -1;
      const face = A.spec.face || 'neutral';
      if (av.userData.isDog) {
        let walk; if (act === 'walk' || act === 'walk_in' || act === 'run') { const sp = act === 'run' ? 6 : 3; const off = act === 'walk_in' ? -(1 - ease(Math.min(1, p / 0.7))) * 8 : (t - DUR / 2) * sp; av.position.copy(A.base).addScaledVector(walkDir, off); av.rotation.y = R2(walkDir.x, walkDir.z); walk = t * (act === 'run' ? 22 : 12); if (act === 'walk_in' && p > 0.7) walk = undefined; }
        dogPose(av, t, { walk, sit: act === 'sit', lie: act === 'lie' || act === 'sleep', wag: act !== 'sad' && act !== 'lie', droop: act === 'sad' || act === 'lie', fast: act === 'happy' || act === 'jump' });
        if (act === 'jump') av.position.y = A.base.y + Math.abs(Math.sin(t * 6)) * 1.2;
        return;
      }
      const ps = { sit: A.sp.mode === 'seat' || A.sp.mode === 'floor', t: t + i };
      let pos = A.base.clone();
      if (A.sp.mode === 'seat') pos = av.position.clone();
      if (A.sp.mode === 'floor') pos.y = A.base.y - 1.45 * A.s;
      // facing
      if (c.facing === 'left') av.rotation.y = A.ry + Math.PI / 2; else if (c.facing === 'right') av.rotation.y = A.ry - Math.PI / 2; else if (c.facing === 'back') av.rotation.y = A.ry + Math.PI;
      else if (typeof c.facing === 'number' && actors[c.facing]) { const o = actors[c.facing].base; av.rotation.y = R2(o.x - A.base.x, o.z - A.base.z); }
      else if (A.faceTo) { av.rotation.y = R2(A.faceTo.base.x - A.base.x, A.faceTo.base.z - A.base.z); }
      if (A.sp.mode === 'lie') { const [m0, o0] = normMood(act === 'sleep' ? 'sleep' : face); face2(av, m0, act === 'talk' ? (lip >= 0 ? lip : (Math.floor(t * 8) % 2)) : o0, blinkAt(A, t)); return; }
      // actions
      if (act === 'walk' || act === 'run' || act === 'walk_in' || act === 'walk_out') {
        const sp = act === 'run' ? 7 : 3; let off, moving = true;
        if (act === 'walk_in') { const q = Math.min(1, p / 0.75); off = -(1 - ease(q)) * 9; moving = q < 1; }
        else if (act === 'walk_out') { const q = clamp((p - 0.15) / 0.85); off = ease(q) * 9; moving = q > 0; }
        else off = (t - DUR / 2) * sp;
        pos.addScaledVector(walkDir, off);
        if (moving) av.rotation.y = R2(walkDir.x, walkDir.z) + (c.facing === 'back' ? Math.PI : 0);
        ps.walk = moving ? t * (act === 'run' ? 13 : 6) : undefined; ps.amp = act === 'run' ? 0.9 : 0.45;
        if (A.hold) ps.armL = 'hold'; if (A.holdUp) ps.armR = 'hold';
      }
      let [mood, mouth] = normMood(face);
      if (act === 'cry') { ps.headX = 0.32; pos.y += Math.abs(Math.sin(t * 9)) * 0.04; mood = 'cry'; mouth = lip >= 0 ? lip : 0; }
      else if (act === 'talk') { mouth = lip >= 0 ? lip : (Math.floor(t * 8) % 2); ps.headY = Math.sin(t * 1.7) * 0.12; ps.headX = (ps.headX || 0) + (lip > 0 ? 0.03 : 0); }
      else if (act === 'sing') { mood = 'sing'; mouth = lip >= 0 ? Math.max(1, lip) : 1 + (Math.sin(t * 5) > 0 ? 1 : 0); }
      else if (act === 'laugh') { mood = 'laugh'; mouth = 2; pos.y += Math.abs(Math.sin(t * 12)) * 0.12; }
      else if (act === 'sleep') { mood = 'sleep'; ps.headX = 0.3; }
      else if (act === 'cheer' && HAPPY.has(mood)) mouth = 2;
      if (mood === 'laugh') mouth = Math.max(mouth, 2);
      face2(av, mood, mouth, blinkAt(A, t));
      if (act === 'wave') ps.armR = 'up';
      if (act === 'cheer') { ps.armL = 'up'; ps.armR = 'up'; pos.y += Math.abs(Math.sin(t * 7)) * 0.5; }
      if (act === 'clap') { const cl = Math.sin(t * 16 + i) > 0; ps.armL = cl ? 'hug' : 'forward'; ps.armR = cl ? 'hug' : 'forward'; }
      if (act === 'point') ps.armR = 'point';
      if (act === 'hug') { ps.armL = 'hug'; ps.armR = 'hug'; }
      if (act === 'handhold') { ps.armL = 'hold'; ps.armR = 'hold'; }
      if (act === 'give' || act === 'hold' || A.hold) { ps.armL = 'forward'; if (act === 'give') ps.armR = 'forward'; }
      if (A.holdUp) ps.armR = 'hold';
      if (act === 'jump') pos.y += Math.abs(Math.sin(t * 6)) * 1.4;
      if (act === 'shiver') pos.x += Math.sin(t * 40) * 0.04;
      if (act === 'look_down') ps.headX = 0.38;
      if (act === 'look_up') ps.headX = -0.35;
      if (act === 'sad_walk') { pos.addScaledVector(walkDir, (t - DUR / 2) * 2); av.rotation.y = R2(walkDir.x, walkDir.z); ps.walk = t * 5; ps.amp = 0.3; ps.headX = 0.3; }
      if (act === 'stand' || act === 'sit') ps.headY = Math.sin(t * 0.9 + i) * 0.06;
      if (c.headX !== undefined) ps.headX = c.headX;
      pose(av, ps);
      if (act === 'sing') av.userData.head.rotation.z = Math.sin(t * 2.5) * 0.1;
      av.userData.head.position.y = 4.7 + Math.sin(t * 2.3 + i * 1.7) * 0.035;
      if (!ps.walk && act !== 'clap' && act !== 'cheer' && act !== 'hug' && act !== 'wave' && !A.hold && !A.holdUp) { av.userData.arms[0].rotation.z += Math.sin(t * 1.4 + i) * 0.025; av.userData.arms[1].rotation.z -= Math.sin(t * 1.4 + i + 1) * 0.025; }
      if (A.sp.mode !== 'seat') av.position.copy(pos);
      else if (act === 'cry' || act === 'laugh') av.position.y = A.baseSeatY + (pos.y - A.base.y);
    });
    // ---------------- camera
    const cam = String(b.cam || 'wide'); const [mode, arg] = cam.split(':');
    const who = (n) => actors[Math.min(actors.length - 1, Math.max(0, n | 0))];
    const W2 = ST.wide;
    if (mode === 'close' && actors.length) { const A = who(arg); if (A.av.userData.isDog) dogCam(t, A); else faceCam(t, A.av, { d0: Math.max(4.2, 4.7 * A.s), d1: Math.max(3.6, 4.0 * A.s), up: A.sp.mode === 'seat' ? 0.6 : 0.3 * A.s, look: -0.25 * A.s, yaw: A.sp.mode === 'lie' ? 0 : (b.angle !== undefined ? b.angle : (A.sp.mode === 'seat' && ST.seats ? 0.42 : 0)) }); if (A.sp.mode === 'lie') lieCam(t, A, 6); }
    else if (mode === 'medium' && actors.length) { const A = who(arg); if (A.av.userData.isDog) dogCam(t, A, 9); else faceCam(t, A.av, { d0: 9.0 * A.s, d1: 7.8 * A.s, up: 0.5, look: -1.5 * A.s, yaw: b.angle || 0 }); if (A.sp.mode === 'lie') lieCam(t, A, 9); }
    else if (mode === 'low' && actors.length) { const A = who(arg); const h = headOf(A.av); const y = A.av.rotation.y; const d = V(Math.sin(y), 0, Math.cos(y)); camera.position.copy(h).addScaledVector(d, lerp(9.5, 8.5, ease(p)) * A.s); camera.position.y = A.av.position.y + 1.0 * A.s; camera.lookAt(h.x, h.y + 0.6 * A.s, h.z); }
    else if (mode === 'back' && actors.length) { const A = who(arg); const h = headOf(A.av); const y = A.av.rotation.y; const d = V(Math.sin(y), 0, Math.cos(y)); camera.position.copy(h).addScaledVector(d, -lerp(4.2, 3.6, ease(p))).add(V(Math.cos(y) * 1.2, 0.9, -Math.sin(y) * 1.2)); camera.lookAt(h.clone().addScaledVector(d, 8).add(V(0, -1.2, 0))); }
    else if (mode === 'follow' && actors.length) { const A = who(arg); const h = headOf(A.av); const camSide = V(-walkDir.z, 0, walkDir.x); const toCam = W2 ? V(W2.a[0], 0, W2.a[2]).sub(A.base) : V(0, 0, 1); if (camSide.dot(toCam) < 0) camSide.negate(); camera.position.copy(h).addScaledVector(camSide, 13).add(V(0, 0.6, 0)).addScaledVector(walkDir, 1.0); camera.lookAt(h.x, h.y - 1.8, h.z); }
    else if (mode === 'two' && actors.length > 1) { const ids = (arg || '0,1').split(',').map(Number); const A = who(ids[0]), B = who(ids[1] ?? 1); const ha = headOf(A.av), hb = headOf(B.av); const mid = ha.clone().lerp(hb, 0.5); const ab = hb.clone().sub(ha); ab.y = 0; const sep = ab.length(); const perp = V(-ab.z, 0, ab.x).normalize(); const fa = V(Math.sin(A.av.rotation.y), 0, Math.cos(A.av.rotation.y)).add(V(Math.sin(B.av.rotation.y), 0, Math.cos(B.av.rotation.y))); const ref = fa.lengthSq() > 0.1 ? fa : (W2 ? V(W2.a[0], 0, W2.a[2]).sub(mid) : V(0, 0, 1)); if (perp.dot(ref) < 0) perp.negate(); let dir = perp.clone(), d = Math.max(9.5, sep * 1.7 + 7); let hy = 0.6 + d * 0.12; if (sep > 4.5) { d = sep * 1.0 + 6; hy = 1.0 + d * 0.38; } d *= lerp(1.04, 0.94, ease(p)); camera.position.copy(mid).addScaledVector(dir, d).add(V(0, hy, 0)); camera.lookAt(mid.x, mid.y - 1.2, mid.z); }
    else if (mode === 'high') { const c0 = actors.length ? actors.reduce((v, A) => v.add(A.av.position), V(0, 0, 0)).multiplyScalar(1 / actors.length) : V(...(W2 ? W2.la : [0, 0, 0])); const dir = W2 ? V(W2.a[0] - c0.x, 0, W2.a[2] - c0.z).normalize() : V(0, 0, 1); camera.position.copy(c0).addScaledVector(dir, lerp(7, 5.5, ease(p))).add(V(0, lerp(17, 15, ease(p)), 0)); camera.lookAt(c0.x, c0.y + 1.5, c0.z); }
    else if (mode === 'pan' && W2) { const side = V(-(W2.la[2] - W2.a[2]), 0, W2.la[0] - W2.a[0]).normalize(); const off = lerp(-5, 5, ease(p)); camera.position.set(W2.b[0], W2.b[1], W2.b[2]).addScaledVector(side, off); camera.lookAt(V(...W2.la).addScaledVector(side, off * 0.8)); }
    else if (W2) { lookCam(t, W2.a, W2.b, W2.la, W2.lb); }
    if (['close', 'medium', 'two', 'low', 'back'].includes(mode)) { camera.position.x += Math.sin(t * 1.3) * 0.045; camera.position.y += Math.sin(t * 1.7 + 1) * 0.035; camera.rotateZ(Math.sin(t * 0.9) * 0.004); }
    if (actors.length) { const c0 = actors.reduce((v, A) => v.add(A.av.position), V(0, 0, 0)).multiplyScalar(1 / actors.length).add(V(0, 3.5, 0)); const away = c0.clone().sub(camera.position); away.y = 0; away.normalize(); rim.position.copy(c0).addScaledVector(away, 9).add(V(0, 6, 0)); rim.target.position.copy(c0); }
    if (ST.bounds) { const [x0, x1, z0, z1] = ST.bounds; camera.position.x = clamp(camera.position.x, x0, x1); camera.position.z = clamp(camera.position.z, z0, z1); camera.position.y = Math.min(camera.position.y, 13.2); }
    camera.position.y = Math.max(camera.position.y, 0.8);
    fill.position.copy(camera.position).add(V(0, 4, 0)); fill.target.position.copy(camera.position).add(camera.getWorldDirection(V(0, 0, 0)).multiplyScalar(10));
  };
  actors.forEach((A) => { A.baseSeatY = A.av.position.y; });
  return true;
};
function blinkAt(A, t) { const per = 2.6 + A.blinkSeed * 2.4; return ((t + A.blinkSeed * 7) % per) < 0.13; }
function dogCam(t, A, d = 5) { const h = headOf(A.av); const y = A.av.rotation.y; const dir = V(Math.sin(y), 0, Math.cos(y)); camera.position.copy(h).addScaledVector(dir, lerp(d, d * 0.85, ease(t / DUR))).add(V(0, 0.8, 0)); camera.lookAt(h.x, h.y - 0.3, h.z); }
function lieCam(t, A, d) { const h = headOf(A.av); const k = lerp(1, 0.9, ease(t / DUR)); camera.position.copy(h).add(V(d * 0.28 * k, d * 0.82 * k, d * 0.5 * k)); camera.lookAt(h.x, h.y - 0.3, h.z + 0.4); }

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORDS, CHUNKS, ENV, AUDIO_DUR, LINES } from './data.js';
let T = 0;

const W = 720, H = 1280, V3 = THREE.Vector3, PI = Math.PI;
const out = document.getElementById('out'), octx = out.getContext('2d');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W * 1.5, H * 1.5); renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, W / H, 0.05, 800);
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- toon look & outlines ----------
const grad = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 165, 225, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
const mc = {}; const toon = c => mc[c] ??= new THREE.MeshToonMaterial({ color: c, gradientMap: grad });
const oc = {};
function olMat(th) {
  if (oc[th]) return oc[th];
  const m = new THREE.MeshBasicMaterial({ color: 0x17181f, side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${th.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ol' + th; return oc[th] = m;
}
function M(geo, c, th = 0.025, mat) {
  const m = new THREE.Mesh(geo, mat || toon(c)); m.castShadow = true; m.receiveShadow = true;
  if (th > 0) { const o = new THREE.Mesh(geo, olMat(th)); o.castShadow = false; o.userData.ol = true; m.add(o); }
  return m;
}
const RB = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
const SPH = (r, s = 20) => new THREE.SphereGeometry(r, s, Math.round(s * 0.75));
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function sign(text, w, h, bg, fg, px, dbl = false) {
  const tex = canvasTex(1024, Math.round(1024 * h / w), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#2a1d12'; g.lineWidth = 18; g.strokeRect(9, 9, cw - 18, ch - 18);
    g.fillStyle = fg; g.font = `900 ${px}px InterB, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cw / 2, ch / 2 + 6);
  });
  const mat = basic(0xc8c8c8, { map: tex, side: dbl ? THREE.DoubleSide : THREE.FrontSide });
  const grp = new THREE.Group(); const a = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); grp.add(a);
  if (dbl) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(0xc8c8c8, { map: tex })); b.rotation.y = PI; b.position.z = -0.01; grp.add(b); a.material = basic(0xc8c8c8, { map: tex }); }
  return grp;
}

// ---------- 2D decal faces ----------
function drawFace(g, o, lidCol) {
  g.clearRect(0, 0, 256, 256);
  const ey = o.ey ?? 104, ex = o.ex ?? 50, k = o.k ?? 1;
  const eye = (x) => {
    const t = o.eyes ?? 'normal';
    g.fillStyle = '#16161c'; g.strokeStyle = '#16161c'; g.lineCap = 'round';
    if (t === 'happy') { g.lineWidth = 11 * k; g.beginPath(); g.arc(x, ey + 10, 18 * k, PI * 1.1, PI * 1.9); g.stroke(); return; }
    if (t === 'closed') { g.lineWidth = 10 * k; g.beginPath(); g.moveTo(x - 18 * k, ey); g.lineTo(x + 18 * k, ey); g.stroke(); return; }
    if (t === 'wide') { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, ey, 27 * k, 31 * k, 0, 0, 2 * PI); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = '#16161c'; g.beginPath(); g.arc(x + (o.lx ?? 0) * 8, ey + (o.ly ?? 0) * 8, 11 * k, 0, 2 * PI); g.fill(); return; }
    g.beginPath(); g.ellipse(x + (o.lx ?? 0) * 5, ey + (o.ly ?? 0) * 5, 14 * k, 21 * k, 0, 0, 2 * PI); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + (o.lx ?? 0) * 5 + 4 * k, ey - 8 * k, 5 * k, 0, 2 * PI); g.fill();
    if (t === 'half') { g.fillStyle = lidCol; g.fillRect(x - 24 * k, ey - 30 * k, 48 * k, 28 * k); g.fillStyle = '#16161c'; g.fillRect(x - 20 * k, ey - 4 * k, 40 * k, 7 * k); }
  };
  eye(128 - ex); eye(128 + ex);
  const br = o.brow; g.strokeStyle = '#16161c'; g.lineWidth = 10 * k; g.lineCap = 'round';
  const by = ey - 42 * k;
  if (br) {
    for (const s of [-1, 1]) {
      const x = 128 + s * ex; let yi = 0, yo = 0;
      if (br === 'up') yi = yo = -12; if (br === 'angry') { yi = 12; yo = -6; } if (br === 'sad') { yi = -12; yo = 6; } if (br === 'flat') yi = yo = 6;
      g.beginPath(); g.moveTo(x - s * 20 * k, by + yi); g.lineTo(x + s * 20 * k, by + yo); g.stroke();
    }
  }
  if (o.blush) { g.fillStyle = 'rgba(255,110,130,0.55)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(128 + s * 72, ey + 40, 18, 10, 0, 0, 2 * PI); g.fill(); } }
  const my = o.my ?? 176, m = o.mouth ?? 'smile';
  g.fillStyle = '#3a1418'; g.strokeStyle = '#16161c'; g.lineWidth = 9 * k;
  if (m === 'smile') { g.beginPath(); g.arc(128, my - 22, 30 * k, PI * 0.2, PI * 0.8); g.stroke(); }
  if (m === 'frown') { g.beginPath(); g.arc(128, my + 24, 28 * k, PI * 1.2, PI * 1.8); g.stroke(); }
  if (m === 'flat') { g.beginPath(); g.moveTo(128 - 26 * k, my); g.lineTo(128 + 26 * k, my); g.stroke(); }
  if (m === 'wavy') { g.beginPath(); for (let i = 0; i <= 6; i++) { const x = 128 - 30 * k + i * 10 * k, y = my + (i % 2 ? -6 : 6); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  if (m === 'o') { g.beginPath(); g.ellipse(128, my, 13 * k, 17 * k, 0, 0, 2 * PI); g.fill(); g.stroke(); }
  if (m === 'talk') { g.beginPath(); g.ellipse(128, my, 22 * k, 11 * k, 0, 0, 2 * PI); g.fill(); g.stroke(); }
  if (m === 'grin' || m === 'laugh' || m === 'open') {
    const hgt = m === 'grin' ? 20 : m === 'laugh' ? 40 : 30;
    g.beginPath(); g.moveTo(128 - 40 * k, my - 10); g.quadraticCurveTo(128, my - 16, 128 + 40 * k, my - 10); g.quadraticCurveTo(128 + 30 * k, my + hgt * k, 128, my + hgt * k); g.quadraticCurveTo(128 - 30 * k, my + hgt * k, 128 - 40 * k, my - 10); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(128 - 30 * k, my - 10, 60 * k, 9 * k);
    if (m !== 'grin') { g.fillStyle = '#e0606a'; g.beginPath(); g.ellipse(128, my + hgt * k - 9, 16 * k, 7 * k, 0, 0, 2 * PI); g.fill(); }
  }
  if (o.tear) { g.fillStyle = 'rgba(80,170,255,0.95)'; for (const s of [-1, 1]) { g.fillRect(128 + s * ex - 7, ey + 16, 14, 90); } }
  if (o.sweat) { g.fillStyle = '#7cc8ff'; g.strokeStyle = '#16161c'; g.lineWidth = 4; g.beginPath(); g.moveTo(206, 40); g.quadraticCurveTo(222, 72, 206, 80); g.quadraticCurveTo(190, 72, 206, 40); g.fill(); g.stroke(); }
  if (o.mustache) { g.fillStyle = '#6c727e'; g.strokeStyle = '#16161c'; g.lineWidth = 4; g.beginPath(); g.ellipse(128, my - 18, 34 * k, 10 * k, 0, 0, 2 * PI); g.fill(); g.stroke(); }
}
function faceSlot(size, z, y = 0, lid = '#f1c27d', baseOpts = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), basic(0xffffff, { map: tex, transparent: true, alphaTest: 0.05 }));
  mesh.position.set(0, y, z);
  const set = (o = {}) => { drawFace(c.getContext('2d'), { ...baseOpts, ...o }, lid); tex.needsUpdate = true; };
  set(); return { mesh, set };
}

// ---------- blocky Roblox characters ----------
const hex = c => '#' + c.toString(16).padStart(6, '0');
const ACT = [];
function human(o) {
  const skin = o.skin ?? 0xf1c27d, root = new THREE.Group(); root.name = o.name;
  const hips = new THREE.Group(); hips.position.y = 1.05; root.add(hips);
  const legs = [];
  for (const s of [1, -1]) {
    const p = new THREE.Group(); p.position.set(0.25 * s, 0, 0); hips.add(p);
    const leg = M(RB(0.46, 1.0, 0.48, 0.1), o.pants); leg.position.y = -0.46; p.add(leg);
    const sh = M(RB(0.5, 0.2, 0.64, 0.08), o.shoe ?? 0x2a2a2e); sh.position.set(0, -0.95, 0.07); p.add(sh); legs.push(p);
  }
  const torso = new THREE.Group(); hips.add(torso);
  const body = M(RB(1.02, 1.0, 0.58, 0.14), o.shirt); body.position.y = 0.5; torso.add(body);
  if (o.sash) { const sa = M(RB(0.16, 1.2, 0.62, 0.04), o.sash, 0.015); sa.position.set(0, 0.5, 0.01); sa.rotation.z = 0.7; torso.add(sa); }
  if (o.badge) { const bg = M(RB(0.16, 0.18, 0.06, 0.02), 0xffd34a, 0.01); bg.position.set(0.26, 0.74, 0.3); torso.add(bg); }
  if (o.hoodie) { const hd = M(RB(0.9, 0.3, 0.4, 0.12), o.shirt); hd.position.set(0, 1.0, -0.22); torso.add(hd); const pk = M(RB(0.6, 0.26, 0.06, 0.04), o.hoodie, 0.012); pk.position.set(0, 0.24, 0.3); torso.add(pk); }
  const arms = [], hands = [];
  for (const s of [1, -1]) {
    const p = new THREE.Group(); p.position.set(0.74 * s, 0.9, 0); torso.add(p);
    const a = M(RB(0.42, 0.88, 0.44, 0.12), o.sleeve ?? o.shirt); a.position.y = -0.36; p.add(a);
    const h = M(RB(0.38, 0.26, 0.4, 0.1), skin); h.position.y = -0.9; p.add(h);
    const mk = new THREE.Group(); mk.position.y = -1.0; p.add(mk); arms.push(p); hands.push(mk);
  }
  const head = new THREE.Group(); head.position.y = 1.0; torso.add(head);
  const hm = M(RB(0.86, 0.82, 0.82, 0.22), skin); hm.position.y = 0.43; head.add(hm);
  const face = faceSlot(0.78, 0.418, 0.42, hex(skin), o.baseFace || {}); head.add(face.mesh);
  const hair = o.hair ?? 0x4a2e1a, hs = o.hairStyle ?? 'messy';
  if (hs !== 'none') {
    const top = M(RB(0.94, 0.26, 0.9, 0.12), hair); top.position.set(0, 0.88, -0.02); head.add(top);
    const back = M(RB(0.94, 0.56, 0.24, 0.1), hair); back.position.set(0, 0.62, -0.36); head.add(back);
    if (hs === 'messy') for (let i = 0; i < 4; i++) { const f = M(RB(0.26, 0.22, 0.22, 0.08), hair); f.position.set(-0.33 + i * 0.22, 0.8, 0.36); f.rotation.z = (i - 1.5) * 0.15; head.add(f); }
    if (hs === 'slick') { const f = M(RB(0.94, 0.14, 0.3, 0.06), hair); f.position.set(0, 0.84, 0.3); head.add(f); }
    if (hs === 'long') { for (const s of [1, -1]) { const l = M(RB(0.2, 1.0, 0.5, 0.08), hair); l.position.set(0.47 * s, 0.32, -0.12); head.add(l); } const bk = M(RB(0.94, 1.1, 0.24, 0.1), hair); bk.position.set(0, 0.28, -0.38); head.add(bk); const fr = M(RB(0.94, 0.16, 0.24, 0.06), hair); fr.position.set(0, 0.8, 0.34); head.add(fr); }
    if (hs === 'pigtails') {
      const fr = M(RB(0.94, 0.16, 0.24, 0.06), hair); fr.position.set(0, 0.8, 0.34); head.add(fr);
      for (const s of [1, -1]) { const pg = M(RB(0.26, 0.68, 0.26, 0.1), hair); pg.position.set(0.56 * s, 0.52, -0.08); pg.rotation.z = -0.18 * s; head.add(pg); }
    }
  }
  if (o.hat === 'top') {
    const hat = new THREE.Group();
    const br = M(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 24), 0x1d1d26); hat.add(br);
    const cr = M(new THREE.CylinderGeometry(0.4, 0.42, 0.62, 24), 0x1d1d26); cr.position.y = 0.32; hat.add(cr);
    const bd = M(new THREE.CylinderGeometry(0.425, 0.425, 0.12, 24), 0xc0392b, 0); bd.position.y = 0.1; hat.add(bd);
    hat.position.y = 0.88; head.add(hat);
  }
  if (o.hat === 'cap') {
    const cap = new THREE.Group();
    const dome = M(RB(0.92, 0.34, 0.92, 0.15), 0x1e3566); dome.position.set(0, 0.9, -0.02); cap.add(dome);
    const visor = M(RB(0.76, 0.08, 0.46, 0.03), 0x16274d); visor.position.set(0, 0.78, 0.52); cap.add(visor);
    head.add(cap);
  }
  if (o.hat === 'alienBeanie') {
    const beanie = new THREE.Group();
    const col = 0x5ce62e;
    // Beanie crown + back hood
    const topDome = M(RB(0.96, 0.42, 0.94, 0.2), col, 0.024); topDome.position.set(0, 0.88, -0.02); beanie.add(topDome);
    const backHood = M(RB(0.96, 0.72, 0.26, 0.12), col, 0.022); backHood.position.set(0, 0.52, -0.38); beanie.add(backHood);
    // Two pointed alien ear flaps
    for (const s of [1, -1]) {
      const earFlap = M(new THREE.ConeGeometry(0.18, 0.44, 6), col, 0.02);
      earFlap.position.set(0.42 * s, 1.18, 0.05); earFlap.rotation.z = -0.32 * s; beanie.add(earFlap);
      const sideFlap = M(RB(0.16, 0.58, 0.44, 0.07), col, 0.02);
      sideFlap.position.set(0.48 * s, 0.46, -0.04); beanie.add(sideFlap);
    }
    // Small antenna on top
    const stalk = M(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 8), col, 0.015);
    stalk.position.set(0, 1.22, 0.02); beanie.add(stalk);
    const tip = M(SPH(0.1, 12), 0xd8ff3b, 0.018);
    tip.position.set(0, 1.4, 0.02); beanie.add(tip);
    // Three cute alien eyes on the front forehead band of the beanie
    for (const ex of [-0.22, 0, 0.22]) {
      const eyY = ex === 0 ? 0.94 : 0.90;
      const ew = M(SPH(0.085, 12), 0xffffff, 0.012); ew.scale.set(1, 1, 0.55); ew.position.set(ex, eyY, 0.45); beanie.add(ew);
      const ep = M(SPH(0.042, 10), 0x15161c, 0); ep.position.set(ex, eyY, 0.49); beanie.add(ep);
    }
    head.add(beanie);
  }
  const rig = { root, hips, torso, head, hm, arms, hands, legs, kind: 'human' };
  rig.pose = (p = {}) => {
    arms[0].rotation.set(p.aLx ?? 0, 0, p.aLz ?? 0.07); arms[1].rotation.set(p.aRx ?? 0, 0, -(p.aRz ?? 0.07));
    legs[0].rotation.set(p.lL ?? 0, 0, p.lLz ?? 0); legs[1].rotation.set(p.lR ?? 0, 0, -(p.lRz ?? 0));
    torso.rotation.set(p.tx ?? 0, p.ty ?? 0, p.tz ?? 0); head.rotation.set(p.hx ?? 0, p.hy ?? 0, p.hz ?? 0);
    hips.position.y = 1.05 + (p.y ?? 0);
  };
  const bs = hash(ACT.length + 11);
  rig.face = o2 => {
    o2 = { ...(o2 || {}) };
    if ((!o2.eyes || o2.eyes === 'normal') && ((T * 0.45 + bs) % 1) < 0.045) o2.eyes = 'closed';
    face.set(o2);
  };
  rig.pose(); ACT.push(rig); return rig;
}

// ---------- custom 3D puppies & wobbly stick dog ----------
function makeFluffyPuppy() {
  const root = new THREE.Group(), fur = 0xfaf7f2, earCol = 0xe8d8c8;
  const body = M(RB(0.46, 0.4, 0.62, 0.16), fur, 0.02); body.position.y = 0.28; root.add(body);
  const head = new THREE.Group(); head.position.set(0, 0.56, 0.24); root.add(head);
  const hm = M(RB(0.48, 0.44, 0.44, 0.18), fur, 0.02); head.add(hm);
  for (const s of [1, -1]) {
    const ear = M(RB(0.14, 0.3, 0.2, 0.06), earCol, 0.015);
    ear.position.set(0.28 * s, -0.02, 0); ear.rotation.z = -0.22 * s; head.add(ear);
    const leg = M(RB(0.14, 0.22, 0.14, 0.05), fur, 0.015);
    leg.position.set(0.14 * s, 0.11, 0.18); root.add(leg);
    const bleg = leg.clone(); bleg.position.z = -0.18; root.add(bleg);
  }
  const tail = M(RB(0.1, 0.24, 0.1, 0.04), fur, 0.015);
  tail.position.set(0, 0.44, -0.34); tail.rotation.x = -0.5; root.add(tail);
  const f = faceSlot(0.42, 0.225, 0.0, hex(fur), { ex: 48, ey: 108, my: 168, k: 1.25 });
  head.add(f.mesh);
  const rig = { root, head, tail, kind: 'puppy' };
  rig.face = o => f.set({ eyes: 'happy', mouth: 'grin', blush: true, ...o });
  rig.pose = (p = {}) => { tail.rotation.z = Math.sin(T * 14) * 0.45; head.rotation.z = p.hz ?? 0.08; };
  rig.face(); ACT.push(rig); return rig;
}

function makeWobblyDog() {
  const root = new THREE.Group(), col = 0xc9a06b;
  const piv = new THREE.Group(); root.add(piv);
  const body = M(RB(0.32, 0.24, 0.72, 0.05), col, 0.02); body.position.y = 0.46; body.rotation.z = 0.12; piv.add(body);
  const head = new THREE.Group(); head.position.set(0.05, 0.72, 0.36); piv.add(head);
  const hm = M(RB(0.38, 0.34, 0.34, 0.06), col, 0.02); hm.rotation.z = -0.15; head.add(hm);
  const ear1 = M(RB(0.08, 0.28, 0.1, 0.03), 0x8f6438, 0.015); ear1.position.set(0.22, 0.14, 0); ear1.rotation.z = -0.5; head.add(ear1);
  const ear2 = M(RB(0.08, 0.16, 0.1, 0.03), 0x8f6438, 0.015); ear2.position.set(-0.2, -0.06, 0); ear2.rotation.z = 0.3; head.add(ear2);
  // Uneven crooked stick legs
  const legSpecs = [[0.14, 0.42, 0.24, 0.18], [-0.14, 0.34, 0.24, -0.22], [0.14, 0.36, -0.24, -0.16], [-0.14, 0.44, -0.24, 0.2]];
  for (const [x, h, z, rz] of legSpecs) {
    const l = M(RB(0.08, h, 0.08, 0.02), 0x7a5230, 0.015);
    l.position.set(x, h / 2, z); l.rotation.z = rz; piv.add(l);
  }
  const f = faceSlot(0.34, 0.175, 0, hex(col), { ex: 54, ey: 100, my: 170, k: 1.2 });
  head.add(f.mesh);
  const rig = { root, piv, head, kind: 'wobblyDog' };
  rig.face = o => f.set({ eyes: 'wide', mouth: 'wavy', ...o });
  rig.pose = (p = {}) => {
    piv.rotation.z = p.fall ?? 0;
    piv.position.y = (p.fall ?? 0) * 0.22;
  };
  rig.face(); ACT.push(rig); return rig;
}

// ---------- world & environment ----------
const town = new THREE.Group(); scene.add(town);
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), basic(0xffffff, { side: THREE.BackSide, fog: false })); scene.add(sky);
const skyTex = {};
for (const [k, top, mid, bot] of [
  ['day', '#3b9be8', '#8fd0f8', '#e6f6ff'],
  ['gold', '#eb7a48', '#f7ae68', '#ffe4b5'],
  ['storm', '#101829', '#1e2c44', '#334866']
]) {
  skyTex[k] = canvasTex(16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, top); gr.addColorStop(0.44, mid); gr.addColorStop(0.52, bot); gr.addColorStop(1, bot);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
const hemi = new THREE.HemisphereLight(0xffffff, 0x7c8a5a, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 120 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sun); scene.add(sun.target);

function mood(k) {
  sky.material.map = skyTex[k]; sky.material.needsUpdate = true;
  const L = {
    day: [0xd6eeff, 0x7c8a5a, 1.2, 0xffffff, 2.35, [18, 30, 16]],
    gold: [0xffd6a4, 0x6a4e36, 1.05, 0xffc47e, 2.25, [-22, 15, 14]],
    storm: [0x6e88b8, 0x1b2436, 0.72, 0x8fb2e8, 1.35, [-12, 24, -10]]
  }[k];
  hemi.color.set(L[0]); hemi.groundColor.set(L[1]); hemi.intensity = L[2];
  sun.color.set(L[3]); sun.intensity = L[4]; sun.position.set(...L[5]); sun.target.position.set(0, 0, 0);
  renderer.toneMappingExposure = k === 'storm' ? 0.92 : 1.14;
}

// Suburban Bloxburg ground & neighborhood backdrop (kept cleanly outside center stage!)
const grassGround = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), toon(0x6ec452));
grassGround.rotation.x = -PI / 2; grassGround.receiveShadow = true; town.add(grassGround);

const plazaGroup = new THREE.Group(); town.add(plazaGroup);
const road = new THREE.Mesh(new THREE.PlaneGeometry(12, 80), toon(0x4c525e));
road.rotation.x = -PI / 2; road.position.set(0, 0.015, 0); road.receiveShadow = true; plazaGroup.add(road);
for (let z = -34; z <= 34; z += 4) {
  const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.0), basic(0xffd633));
  dash.rotation.x = -PI / 2; dash.position.set(0, 0.02, z); plazaGroup.add(dash);
}
for (const s of [-1, 1]) {
  const sw = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 80), toon(0xd4cfc4));
  sw.rotation.x = -PI / 2; sw.position.set(7.8 * s, 0.02, 0); sw.receiveShadow = true; plazaGroup.add(sw);
  // White picket fence along outer sidewalk
  for (let z = -26; z <= 26; z += 1.4) {
    const pk = M(RB(0.14, 1.0, 0.1, 0.02), 0xfafaf8, 0.015);
    pk.position.set(10.2 * s, 0.5, z); plazaGroup.add(pk);
  }
}
// Background Bloxburg cottages & brick school far behind camera safe zone (z = -25)
const schoolBldg = new THREE.Group(); schoolBldg.position.set(0, 0, -25); plazaGroup.add(schoolBldg);
{
  const b = M(RB(18, 8.5, 6, 0.3), 0xc44b3b, 0.06); b.position.y = 4.25; schoolBldg.add(b);
  const rf = M(RB(19.2, 1.0, 6.8, 0.25), 0x454a54, 0.05); rf.position.y = 8.9; schoolBldg.add(rf);
  const d = M(RB(3.2, 4.4, 0.4, 0.1), 0x2c528c, 0.04); d.position.set(0, 2.2, 3.05); schoolBldg.add(d);
  for (const wx of [-5.8, -3.2, 3.2, 5.8]) {
    const w = M(RB(1.8, 1.8, 0.2, 0.05), 0x8fd4ff, 0.03); w.position.set(wx, 5.2, 3.05); schoolBldg.add(w);
  }
}
function cottage(x, z, ry, wallCol, roofCol) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
  const b = M(RB(6.5, 5.2, 5.8, 0.25), wallCol, 0.05); b.position.y = 2.6; g.add(b);
  const rf = M(new THREE.ConeGeometry(5.2, 2.8, 4), roofCol, 0.05); rf.rotation.y = PI / 4; rf.position.y = 6.5; g.add(rf);
  const dr = M(RB(1.2, 2.5, 0.2, 0.05), 0x6b4228, 0.03); dr.position.set(0, 1.25, 2.92); g.add(dr);
  plazaGroup.add(g);
}
cottage(-17, -14, PI / 2, 0xf2e6d0, 0xb8473a);
cottage(17, -14, -PI / 2, 0xf5d67a, 0x3b6cb8);
cottage(-17, 6, PI / 2, 0x9cd4e8, 0x6b4a3a);
cottage(17, 6, -PI / 2, 0xf29b8a, 0x4b7a47);

// Cozy kitchen group (used in Shot 5 for Mom's pancakes)
const kitchenGroup = new THREE.Group(); town.add(kitchenGroup);
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), toon(0xc48b52));
  floor.rotation.x = -PI / 2; floor.position.y = 0.025; floor.receiveShadow = true; kitchenGroup.add(floor);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), toon(0xd9383a));
  rug.rotation.x = -PI / 2; rug.position.set(0, 0.03, 0); kitchenGroup.add(rug);
  const wall = M(RB(20, 9, 0.6, 0.1), 0xfff3dc, 0.04); wall.position.set(0, 4.5, -5.5); kitchenGroup.add(wall);
  const win = M(RB(4.4, 3.0, 0.3, 0.08), 0x9ee0ff, 0.03); win.position.set(0, 4.8, -5.2); kitchenGroup.add(win);
  // Wooden breakfast table
  const tblTop = M(RB(3.2, 0.2, 2.0, 0.06), 0x8c562b, 0.025); tblTop.position.set(0, 1.25, 0.6); kitchenGroup.add(tblTop);
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.7, 0.7]) {
    const leg = M(RB(0.18, 1.25, 0.18, 0.04), 0x6e411e, 0.02); leg.position.set(sx, 0.625, 0.6 + sz); kitchenGroup.add(leg);
  }
}

// Lake & Bridge group (used in Shots 11–16)
const lakeGroup = new THREE.Group(); town.add(lakeGroup);
{
  const water = new THREE.Mesh(new THREE.PlaneGeometry(60, 11.5), toon(0x2d8cf0));
  water.rotation.x = -PI / 2; water.position.set(0, 0.03, -2.0); water.receiveShadow = true; lakeGroup.add(water);
  const lakeRoad = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 44), toon(0x4c525e));
  lakeRoad.rotation.x = -PI / 2; lakeRoad.position.set(0, 0.02, 0); lakeRoad.receiveShadow = true; lakeGroup.add(lakeRoad);
  // Wooden dock on left shore
  const dock = M(RB(3.2, 0.22, 4.6, 0.05), 0x9e6738, 0.025); dock.position.set(-4.2, 0.28, 2.4); lakeGroup.add(dock);
  for (const px of [-5.5, -2.9]) for (const pz of [0.4, 4.2]) {
    const post = M(new THREE.CylinderGeometry(0.14, 0.14, 0.9, 10), 0x6b4222, 0.02); post.position.set(px, 0.45, pz); lakeGroup.add(post);
  }
}

// ---------- custom 3D story props ----------
const PROPS = [];
const prop = o => { PROPS.push(o); return o; };

// 1. Sketchpad + Pencil + Chunky Green Crayon
function makeSketchpad(style = 'neat') {
  const g = new THREE.Group();
  const pad = M(RB(0.68, 0.05, 0.86, 0.02), 0xfafaf5, 0.015); g.add(pad);
  const art = canvasTex(256, 256, (c) => {
    c.fillStyle = '#fafaf5'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#222'; c.lineWidth = 6; c.strokeRect(10, 10, 236, 236);
    if (style === 'neat') {
      c.strokeStyle = '#e03a3a'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 64, 0, PI * 2); c.stroke();
      c.fillStyle = '#ffd21f'; c.beginPath(); c.arc(128, 128, 32, 0, PI * 2); c.fill();
    } else {
      c.strokeStyle = '#2ecc40'; c.lineWidth = 18; c.lineCap = 'round';
      c.beginPath(); c.moveTo(28, 190); c.lineTo(85, 65); c.lineTo(130, 185); c.lineTo(185, 60); c.lineTo(230, 180); c.stroke();
      c.beginPath(); c.moveTo(22, 130); c.lineTo(234, 120); c.stroke();
    }
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.8), basic(0xffffff, { map: art }));
  top.rotation.x = -PI / 2; top.position.y = 0.03; g.add(top);
  return g;
}
const padNeat = prop(makeSketchpad('neat'));
const padMessy = prop(makeSketchpad('messy'));
const pencil = prop(M(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 8), 0xffcc22, 0.012));
const greenCrayon = prop(new THREE.Group());
{
  const body = M(new THREE.CylinderGeometry(0.065, 0.065, 0.62, 12), 0x39e639, 0.016); greenCrayon.add(body);
  const tip = M(new THREE.ConeGeometry(0.065, 0.18, 12), 0x39e639, 0.015); tip.position.y = 0.4; greenCrayon.add(tip);
  const band = M(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 12), 0x164a16, 0); band.position.y = 0.08; greenCrayon.add(band);
}

// 2. Pink Cupcake (Shot 1)
const cupcake = prop(new THREE.Group());
{
  const base = M(new THREE.CylinderGeometry(0.24, 0.17, 0.24, 14), 0xffd23f, 0.018); base.position.y = 0.12; cupcake.add(base);
  const frost = M(SPH(0.26, 14), 0xff66a3, 0.02); frost.scale.set(1, 0.78, 1); frost.position.y = 0.28; cupcake.add(frost);
  const cherry = M(SPH(0.07, 10), 0xe61e2a, 0.012); cherry.position.y = 0.48; cupcake.add(cherry);
}

// 3. Mayor's Golden Mansion (Shot 2)
const goldMansion = prop(new THREE.Group());
{
  const main = M(RB(8.6, 5.6, 5.2, 0.2), 0xffcf33, 0.05); main.position.y = 2.8; goldMansion.add(main);
  const roof = M(RB(9.2, 0.8, 5.8, 0.18), 0xd93829, 0.05); roof.position.y = 5.9; goldMansion.add(roof);
  const upper = M(RB(4.4, 2.4, 3.6, 0.16), 0xffe066, 0.04); upper.position.y = 7.4; goldMansion.add(upper);
  const upperRoof = M(new THREE.ConeGeometry(3.4, 2.0, 4), 0xd93829, 0.04); upperRoof.rotation.y = PI / 4; upperRoof.position.y = 9.5; goldMansion.add(upperRoof);
  for (const cx of [-3.2, -1.5, 1.5, 3.2]) {
    const col = M(new THREE.CylinderGeometry(0.24, 0.28, 5.2, 12), 0xffffff, 0.03); col.position.set(cx, 2.6, 2.75); goldMansion.add(col);
  }
  const door = M(RB(2.0, 3.2, 0.3, 0.06), 0xffffff, 0.03); door.position.set(0, 1.6, 2.65); goldMansion.add(door);
}

// 4. Neighbor's Candy-Red Sports Car (Shot 3)
const sportsCar = prop(new THREE.Group());
{
  const chassis = M(RB(2.3, 0.65, 4.4, 0.16), 0xe62929, 0.035); chassis.position.y = 0.62; sportsCar.add(chassis);
  const cabin = M(RB(1.9, 0.56, 2.1, 0.16), 0x26384d, 0.03); cabin.position.set(0, 1.15, -0.2); sportsCar.add(cabin);
  const spoiler = M(RB(2.2, 0.12, 0.4, 0.03), 0x1b1d24, 0.02); spoiler.position.set(0, 1.16, -1.95); sportsCar.add(spoiler);
  for (const wx of [-1.15, 1.15]) for (const wz of [-1.35, 1.35]) {
    const wh = M(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), 0x1b1d24, 0.025);
    wh.rotation.z = PI / 2; wh.position.set(wx, 0.42, wz); sportsCar.add(wh);
  }
  for (const hx of [-0.75, 0.75]) {
    const hl = new THREE.Mesh(SPH(0.16, 10), basic(0xfff49c)); hl.position.set(hx, 0.68, 2.22); sportsCar.add(hl);
  }
}

// 5. Cool Kid's Shiny Red BMX Bike (Shots 4 & 6)
const neatBike = prop(new THREE.Group());
{
  for (const wz of [-0.72, 0.72]) {
    const wh = M(new THREE.TorusGeometry(0.36, 0.07, 10, 20), 0x1e2028, 0.02);
    wh.rotation.y = PI / 2; wh.position.set(0, 0.42, wz); neatBike.add(wh);
  }
  const frame = M(RB(0.14, 0.16, 1.2, 0.04), 0xe62929, 0.02); frame.position.set(0, 0.66, 0); frame.rotation.x = 0.25; neatBike.add(frame);
  const seat = M(RB(0.28, 0.1, 0.36, 0.04), 0x1e2028, 0.015); seat.position.set(0, 0.92, -0.25); neatBike.add(seat);
  const bar = M(RB(0.74, 0.1, 0.1, 0.03), 0xd4d8e0, 0.015); bar.position.set(0, 1.12, 0.56); neatBike.add(bar);
}

// 6. Mom's Steaming Pancake Stack (Shot 5)
const pancakeStack = prop(new THREE.Group());
{
  const plate = M(new THREE.CylinderGeometry(0.62, 0.48, 0.08, 20), 0xffffff, 0.02); plate.position.y = 0.04; pancakeStack.add(plate);
  for (let i = 0; i < 5; i++) {
    const pk = M(new THREE.CylinderGeometry(0.44 - i * 0.015, 0.46 - i * 0.015, 0.09, 18), i % 2 ? 0xe89c38 : 0xd98426, 0.015);
    pk.position.y = 0.12 + i * 0.085; pancakeStack.add(pk);
  }
  const butter = M(RB(0.2, 0.08, 0.2, 0.02), 0xffe44d, 0.012); butter.position.y = 0.55; pancakeStack.add(butter);
}

// 7. Green Hat Kid's Square-Wheeled Bike (Shot 8)
const squareBike = prop(new THREE.Group());
const sqWheels = [];
{
  for (const wz of [-0.72, 0.72]) {
    const wh = M(RB(0.16, 0.68, 0.68, 0.03), 0x5c4028, 0.02);
    wh.position.set(0, 0.42, wz); squareBike.add(wh); sqWheels.push(wh);
  }
  const frame = M(RB(0.14, 0.16, 1.2, 0.04), 0x76b839, 0.02); frame.position.set(0, 0.66, 0); frame.rotation.x = -0.15; squareBike.add(frame);
  const seat = M(RB(0.28, 0.1, 0.36, 0.04), 0x3b2818, 0.015); seat.position.set(0, 0.88, -0.25); squareBike.add(seat);
  const bar = M(RB(0.74, 0.1, 0.1, 0.03), 0x8a8f99, 0.015); bar.position.set(0, 1.05, 0.56); squareBike.add(bar);
}

// 8. Intact & Snapped Wooden Bridge + Giant Thick Green Crayon Bridge (Shots 12–16)
const woodBridge = prop(new THREE.Group());
{
  const deck = M(RB(6.6, 0.32, 11.4, 0.06), 0x9c6434, 0.035); deck.position.set(0, 0.25, -2.0); woodBridge.add(deck);
  for (const rx of [-3.1, 3.1]) {
    const rail = M(RB(0.22, 0.85, 11.4, 0.04), 0x7a4b24, 0.025); rail.position.set(rx, 0.78, -2.0); woodBridge.add(rail);
  }
}

const brokenBridge = prop(new THREE.Group());
{
  const halfN = M(RB(6.6, 0.32, 4.6, 0.06), 0x9c6434, 0.035);
  halfN.position.set(0, -0.15, -5.6); halfN.rotation.x = 0.26; brokenBridge.add(halfN);
  const halfS = M(RB(6.6, 0.32, 4.6, 0.06), 0x9c6434, 0.035);
  halfS.position.set(0, -0.15, 1.6); halfS.rotation.x = -0.26; brokenBridge.add(halfS);
}

const crayonBridge = prop(new THREE.Group());
{
  const cols = [0x39e639, 0x26c726, 0x5ef244];
  // Thick main crayon deck logs
  for (let i = 0; i < 7; i++) {
    const log = M(RB(1.05, 0.65, 11.8, 0.12), cols[i % 3], 0.03);
    log.position.set(-3.0 + i * 1.0, 0.38 + Math.sin(i * 1.9) * 0.08, -2.0);
    log.rotation.y = (hash(i + 10) - 0.5) * 0.08;
    crayonBridge.add(log);
  }
  // Wild, thick, crooked zig-zag crayon crossbeams & side trusses
  for (let i = 0; i < 10; i++) {
    const beam = M(RB(7.6, 0.45, 0.55, 0.1), cols[(i + 1) % 3], 0.028);
    beam.position.set((hash(i + 20) - 0.5) * 0.6, 0.68, -7.2 + i * 1.15);
    beam.rotation.y = (i % 2 ? 0.24 : -0.24);
    crayonBridge.add(beam);
  }
  for (const sx of [-3.3, 3.3]) {
    for (let i = 0; i < 5; i++) {
      const truss = M(RB(0.45, 0.48, 2.8, 0.1), cols[i % 3], 0.025);
      truss.position.set(sx, 1.25 + (i % 2) * 0.2, -6.2 + i * 2.1);
      truss.rotation.x = i % 2 ? 0.35 : -0.35;
      truss.rotation.z = sx > 0 ? -0.15 : 0.15;
      crayonBridge.add(truss);
    }
  }
}

// 9. Yellow Blocky School Bus (Shots 12, 15, 16)
const schoolBus = prop(new THREE.Group());
{
  const body = M(RB(2.9, 2.3, 6.8, 0.2), 0xffc81a, 0.045); body.position.set(0, 1.65, 0); schoolBus.add(body);
  const hood = M(RB(2.7, 1.35, 1.6, 0.16), 0xffc81a, 0.04); hood.position.set(0, 1.18, 4.0); schoolBus.add(hood);
  const ws = M(RB(2.5, 0.95, 0.12, 0.04), 0x8fd4ff, 0.02); ws.position.set(0, 2.15, 3.42); schoolBus.add(ws);
  const stripe = M(RB(2.96, 0.22, 6.84, 0.03), 0x1b1d24, 0.015); stripe.position.set(0, 1.45, 0); schoolBus.add(stripe);
  for (const wx of [-1.45, 1.45]) for (const wz of [-2.0, 2.4]) {
    const wh = M(new THREE.CylinderGeometry(0.55, 0.55, 0.36, 16), 0x1b1d24, 0.03);
    wh.rotation.z = PI / 2; wh.position.set(wx, 0.55, wz); schoolBus.add(wh);
  }
  for (const hx of [-0.9, 0.9]) {
    const hl = new THREE.Mesh(SPH(0.2, 10), basic(0xfff59e)); hl.position.set(hx, 1.15, 4.82); schoolBus.add(hl);
  }
}

// ---------- cast ----------
const greenHatKid = human({ name: 'greenHatKid', shirt: 0x5ce62e, pants: 0x22252e, shoe: 0x1b1d24, skin: 0xf7cfa0, hairStyle: 'none', hat: 'alienBeanie' });
const mayor = human({ name: 'mayor', shirt: 0x232533, pants: 0x232533, shoe: 0x1b1d24, skin: 0xf5cba7, hair: 0x5c3a21, hairStyle: 'slick', hat: 'top', sash: 0xd92b2b });
const neighbor = human({ name: 'neighbor', shirt: 0x2b6ce6, sleeve: 0xf4f6fa, pants: 0x243b6b, shoe: 0xf4f6fa, skin: 0xd99b66, hair: 0xf2c94c, hairStyle: 'messy' });
const coolKid = human({ name: 'coolKid', shirt: 0xe03a3a, hoodie: 0xc22b2b, pants: 0x6c7382, shoe: 0xe03a3a, skin: 0xf5cba7, hair: 0x4a2e1a, hairStyle: 'messy' });
const schoolGirl = human({ name: 'schoolGirl', shirt: 0xf7d038, pants: 0x355c99, shoe: 0xf4f6fa, skin: 0xd99b66, hair: 0x5c3820, hairStyle: 'pigtails' });
const mom = human({ name: 'mom', shirt: 0xf598b8, pants: 0x3a64a8, shoe: 0xf4f6fa, skin: 0xf7cfa0, hair: 0x6e4226, hairStyle: 'long' });
const busDriver = human({ name: 'busDriver', shirt: 0x243b6b, badge: true, pants: 0x1d2538, shoe: 0x1b1d24, skin: 0xd99b66, hair: 0x8a8f99, hairStyle: 'slick', hat: 'cap', baseFace: { mustache: true } });
const fluffyPuppy = makeFluffyPuppy();
const wobblyDog = makeWobblyDog();

ACT.forEach(a => scene.add(a.root));
PROPS.forEach(p => scene.add(p));

// ---------- helpers ----------
function put(a, x, y, z, ry = 0, s = 1) { const o = a.root || a; o.visible = true; o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s); return a; }
function attach(a, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = a.root || a; parent.add(o); o.visible = true; o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return a; }
function boxOf(list) { scene.updateMatrixWorld(true); const b = new THREE.Box3(); list.forEach(o => b.expandByObject(o.root || o)); return b; }
function headBox(r) { scene.updateMatrixWorld(true); return new THREE.Box3().expandByObject(r.head); }

const SAFE = { x: 0.86, top: 0.86, bot: -0.31 }, SHIFT = (SAFE.top + SAFE.bot) / 2, HALFY = (SAFE.top - SAFE.bot) / 2;
function setProj(fov) { camera.fov = fov; camera.aspect = W / H; camera.updateProjectionMatrix(); camera.projectionMatrix.elements[9] = -SHIFT; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
function basis(f, roll) { let up = new V3(0, 1, 0); if (Math.abs(f.y) > 0.995) up.set(0, 0, -1); const r = new V3().crossVectors(f, up).normalize(); const u = new V3().crossVectors(r, f).normalize(); if (roll) { r.applyAxisAngle(f, roll); u.applyAxisAngle(f, roll); } return { r, u }; }
const MIN_CAM_Y = 0.45;
function fit(box, opts = {}) {
  let o = { ...opts }, r;
  for (let i = 0; i < 40; i++) { r = fit0(box, o); if (r.pos.y >= MIN_CAM_Y || (o.pitch ?? 0.1) >= 0.02) break; o.pitch = (o.pitch ?? 0.1) * 0.88 + 0.004; }
  if (r.pos.y < MIN_CAM_Y) r.pos.y = MIN_CAM_Y;
  return r;
}
function fit0(box, { yaw = 0, pitch = 0.1, zoom = 1, fov = 35, roll = 0 } = {}) {
  const c = box.getCenter(new V3()); const dir = new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); const f = dir.clone().negate(); const { r, u } = basis(f, roll);
  const cs = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) cs.push(new V3(x, y, z));
  const ty = Math.tan(fov * PI / 360), tx = ty * W / H;
  const ok = d => { const cp = c.clone().addScaledVector(dir, d); for (const p of cs) { const v = p.clone().sub(cp); const z = v.dot(f); if (z < 0.05) return false; if (Math.abs(v.dot(r) / (z * tx)) > SAFE.x || Math.abs(v.dot(u) / (z * ty)) > HALFY) return false; } return true; };
  let lo = 0.05, hi = 600; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; ok(m) ? hi = m : lo = m; }
  return { pos: c.clone().addScaledVector(dir, hi * Math.max(1, zoom)), look: c, up: u, fov };
}
function applyCam(c) { camera.position.copy(c.pos); camera.up.copy(c.up); camera.lookAt(c.look); setProj(c.fov); }

// ---------- motion & framing helpers ----------
const ss = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const cl = x => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const DEF = { yaw: 0, pitch: 0.1, zoom: 1, fov: 35, roll: 0 };
function mv(box, k, a, b = {}, hand = 0, tight = 0.80) {
  const q = ss(k), o = {};
  for (const key in DEF) { const va = a[key] ?? DEF[key], vb = b[key] ?? va; o[key] = va + (vb - va) * q; }
  if (hand) { o.yaw += Math.sin(T * 1.3) * 0.022 * hand; o.pitch += Math.sin(T * 1.7 + 1) * 0.015 * hand; }
  const c = fit(box, o);
  if (tight < 1) c.pos.copy(c.look).addScaledVector(c.pos.clone().sub(c.look), tight);
  c.pos.x = Math.max(-10.5, Math.min(10.5, c.pos.x));
  c.pos.z = Math.max(-14.0, Math.min(19.0, c.pos.z));
  c.pos.y = Math.max(0.45, c.pos.y);
  return c;
}
function shk(c, amp) { if (amp > 0) c.pos.add(new V3((hash(T * 97.3) - 0.5) * amp, (hash(T * 89.1 + 3) - 0.5) * amp, (hash(T * 83.7 + 7) - 0.5) * amp)); return c; }
const pop = k => 1 + 0.45 * (1 - ss(k * 7));
const walk = (t, amp = 0.6, f = 9) => ({ lL: Math.sin(t * f) * amp, lR: -Math.sin(t * f) * amp, aLx: -Math.sin(t * f) * amp * 0.8, aRx: Math.sin(t * f) * amp * 0.8 });

// ---------- 2D cartoon VFX & dynamic captions ----------
function caption(t) {
  let ci = -1; for (let i = 0; i < CHUNKS.length; i++) if (CHUNKS[i][0] <= t + 0.02) ci = i; if (ci < 0) return;
  const [c0, c1, idx] = CHUNKS[ci]; if (t > c1 + 0.6 && (ci + 1 >= CHUNKS.length || CHUNKS[ci + 1][0] > t + 0.6)) return;
  const words = idx.map(i => WORDS[i]); let act = 0; words.forEach((w, i) => { if (w[0] <= t) act = i; });
  let px = 62; const g = octx; const meas = () => { g.font = `900 ${px}px InterB, Arial Black, sans-serif`; return words.map(w => g.measureText(w[2].toUpperCase()).width); };
  let ws = meas(), gap = 34, tot = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1); while (tot > W - 70) { px -= 4; ws = meas(); tot = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1); }
  let x = (W - tot) / 2; const y = 930; g.textBaseline = 'middle'; g.lineJoin = 'round';
  words.forEach((w, i) => { const s = i === act ? 1.08 : 1; g.save(); g.translate(x + ws[i] / 2, y); g.scale(s, s); g.textAlign = 'center'; g.lineWidth = 16; g.strokeStyle = '#121218'; g.strokeText(w[2].toUpperCase(), 0, 0); g.fillStyle = i === act ? '#ffd21f' : '#ffffff'; g.fillText(w[2].toUpperCase(), 0, 0); g.restore(); x += ws[i] + gap; });
}
function vignette() { const g = octx, gr = g.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.45, H * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.30)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
function poofCloud(cx, cy, p, sc = 1.0) {
  if (p <= 0 || p >= 1) return;
  const g = octx, alpha = p < 0.7 ? 0.96 : (1 - p) / 0.3;
  g.save(); g.globalAlpha = Math.max(0, alpha);
  const puffs = 11;
  for (let i = 0; i < puffs; i++) {
    const ang = (i / puffs) * PI * 2;
    const dist = (28 + hash(i + 41) * 55) * Math.sin(p * PI * 0.75) * sc;
    const r = (36 + hash(i + 42) * 32) * (1 - p * 0.35) * sc;
    const x = cx + Math.cos(ang) * dist, y = cy + Math.sin(ang) * dist;
    g.fillStyle = '#ffffff'; g.strokeStyle = '#17181f'; g.lineWidth = 6;
    g.beginPath(); g.arc(x, y, Math.max(4, r), 0, PI * 2); g.fill(); g.stroke();
  }
  g.restore();
}
function sparkleStars(cx, cy, t, spread = 160, count = 12) {
  const g = octx; g.save();
  for (let i = 0; i < count; i++) {
    const ph = (t * 2.4 + hash(i + 50)) % 1;
    const sc = Math.sin(ph * PI);
    if (sc <= 0.05) continue;
    const ang = hash(i + 51) * PI * 2;
    const dist = (0.3 + hash(i + 52) * 0.7) * spread;
    const x = cx + Math.cos(ang) * dist, y = cy + Math.sin(ang) * dist;
    const r = (12 + hash(i + 53) * 10) * sc;
    g.save(); g.translate(x, y); g.fillStyle = '#ffe135'; g.strokeStyle = '#17181f'; g.lineWidth = 3;
    g.beginPath();
    for (let j = 0; j < 8; j++) {
      const rr = j % 2 === 0 ? r : r * 0.35;
      const a = (j / 8) * PI * 2;
      j === 0 ? g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  g.restore();
}
function floatingHearts(cx, cy, t) {
  const g = octx; g.save();
  for (let i = 0; i < 5; i++) {
    const ph = (t * 1.3 + i * 0.2) % 1;
    const x = cx + Math.sin(t * 3 + i) * 35 + (i - 2) * 28;
    const y = cy - ph * 140;
    const a = Math.sin(ph * PI);
    g.globalAlpha = a; g.fillStyle = '#ff3b6b'; g.font = '900 34px InterB, sans-serif';
    g.fillText('♥', x, y);
  }
  g.restore();
}
function rainStorm(t, count = 70) {
  const g = octx; g.save(); g.strokeStyle = 'rgba(175, 210, 255, 0.55)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const sp = 950 + hash(i + 700) * 450;
    const x = (hash(i + 701) * (W + 200) - t * 220 + (W + 200) * 4) % (W + 200) - 100;
    const y = (hash(i + 702) * H + t * sp) % H;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 12, y + 34); g.stroke();
  }
  g.restore();
}
function lightningBolt(cx, yTop, yBot) {
  const g = octx; g.save();
  g.strokeStyle = '#fff9a6'; g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(cx, yTop);
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    const yy = lerp(yTop, yBot, i / steps);
    const xx = i === steps ? cx : cx + (i % 2 ? 42 : -38);
    g.lineTo(xx, yy);
  }
  g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke();
  g.restore();
}
function impact(text, x, y, size, fill, rot = -0.08) { const g = octx; g.save(); g.translate(x, y); g.rotate(rot); g.font = `900 ${size}px InterB, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.22; g.strokeStyle = '#121218'; g.strokeText(text, 0, 0); g.fillStyle = fill; g.fillText(text, 0, 0); g.restore(); }
function flash(a, col = '255,250,230') { octx.fillStyle = `rgba(${col},${a})`; octx.fillRect(0, 0, W, H); }

// ---------- reset ----------
function reset() {
  ACT.forEach(a => {
    scene.add(a.root); a.root.visible = false; a.root.position.set(0, 0, 0); a.root.rotation.set(0, 0, 0); a.root.scale.setScalar(1);
    a.pose && a.pose();
    if (a.kind === 'human') a.face({});
    if (a.face && a.kind !== 'human') a.face();
  });
  PROPS.forEach(p => { scene.add(p); p.visible = false; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); p.scale.setScalar(1); });
  sqWheels.forEach(w => { w.rotation.set(0, 0, 0); w.position.y = 0.42; });
  plazaGroup.visible = true;
  kitchenGroup.visible = false;
  lakeGroup.visible = false;
  mood('day');
}

const L = (i, fallback) => (typeof LINES !== 'undefined' && LINES[i]) ? LINES[i][0] : fallback;

// ---------- 16 close-zoom, clear-view shots synced to voiceover ----------
const S = [];
const shot = (t0, t1, fn) => S.push({ t0, t1, fn });

// 1. HOOK: "In this town, whatever you draw, instantly comes to life."
shot(0.0, L(1, 4.4), (u, t, k) => {
  mood('day');
  put(greenHatKid, 0, 0, 2.0, 0);
  attach(padNeat, greenHatKid.hands[0], 0, -0.05, 0.35, 0.45, 0, 0);
  const popK = cl((k - 0.42) / 0.58);
  if (popK > 0) {
    attach(cupcake, greenHatKid.hands[1], 0, 0.04, 0.25);
    cupcake.scale.setScalar(Math.min(1, popK * 1.4));
  }
  greenHatKid.pose({
    aLx: -0.95, aLz: -0.25,
    aRx: popK > 0 ? -1.15 : -0.75 + Math.sin(t * 16) * 0.22,
    aRz: 0.25,
    hx: 0.1
  });
  greenHatKid.face({
    eyes: popK > 0.25 ? 'happy' : 'normal',
    mouth: popK > 0 ? (popK < 0.4 ? 'o' : 'grin') : 'smile',
    brow: popK > 0 ? 'up' : null
  });
  return {
    cam: mv(boxOf([greenHatKid]), k, { yaw: -0.28, pitch: 0.08, zoom: 1.0, fov: 36 }, { yaw: 0.18, pitch: 0.06, zoom: 1.0 }, 1, 0.78),
    fx: () => {
      if (popK > 0 && popK < 0.65) poofCloud(W * 0.42, H * 0.48, popK / 0.65, 0.95);
      if (popK > 0.15) sparkleStars(W * 0.42, H * 0.46, t, 140, 10);
    }
  };
});

// 2. "Our mayor sketched a golden mansion and poof, he moved right in."
shot(L(1, 4.4), L(2, 9.2), (u, t, k) => {
  mood('day');
  const poofT = 0.44;
  const hasMansion = k >= poofT;
  put(mayor, 0, 0, 2.4, 0);
  attach(padNeat, mayor.hands[0], 0, -0.05, 0.35, 0.4, 0, 0);
  if (hasMansion) {
    const grow = Math.min(1, (k - poofT) * 5);
    put(goldMansion, 0, 0, -4.6, 0, grow);
  }
  mayor.pose({
    aLx: -0.9, aLz: -0.2,
    aRx: hasMansion ? -2.35 + Math.sin(t * 10) * 0.15 : -0.8 + Math.sin(t * 14) * 0.2,
    aRz: 0.25,
    y: hasMansion ? Math.abs(Math.sin(t * 8)) * 0.22 : 0
  });
  mayor.face({ eyes: hasMansion ? 'happy' : 'normal', mouth: hasMansion ? 'laugh' : 'grin', brow: 'up' });
  const targetBox = hasMansion ? boxOf([mayor, goldMansion]) : boxOf([mayor]);
  return {
    cam: mv(targetBox, k, { yaw: 0.24, pitch: 0.06, zoom: 1.0, fov: 40 }, { yaw: -0.2, pitch: 0.1, zoom: 1.0 }, 1, 0.80),
    fx: () => {
      if (k >= poofT && k < poofT + 0.36) poofCloud(W * 0.5, H * 0.40, (k - poofT) / 0.36, 1.85);
      if (hasMansion) {
        sparkleStars(W * 0.5, H * 0.34, t, 240, 14);
        if (k < poofT + 0.35) impact('POOF!', W * 0.5, 220, 88 * pop(k - poofT), '#ffd21f', -0.06);
      }
    }
  };
});

// 3. "My neighbor drew a sports car."
shot(L(2, 9.2), L(3, 12.2), (u, t, k) => {
  mood('day');
  const carPop = cl((k - 0.25) / 0.75);
  put(neighbor, 2.2, 0, 2.0, -0.5);
  attach(padNeat, neighbor.hands[0], 0, -0.05, 0.35, 0.4, 0, 0);
  if (carPop > 0) {
    put(sportsCar, -0.6, 0, lerp(1.2, 2.8, ss(carPop)), 0.15, Math.min(1, carPop * 3));
  }
  neighbor.pose({
    aLx: -0.85, aLz: -0.2,
    aRx: carPop > 0.2 ? -2.4 + Math.sin(t * 12) * 0.25 : -0.7,
    aRz: 0.3
  });
  neighbor.face({ eyes: 'happy', mouth: 'grin', brow: 'up' });
  return {
    cam: mv(carPop > 0 ? boxOf([neighbor, sportsCar]) : boxOf([neighbor]), k, { yaw: 0.32, pitch: 0.1, zoom: 1.0, fov: 38 }, { yaw: -0.18, pitch: 0.08, zoom: 1.0 }, 1, 0.80),
    fx: () => {
      if (carPop > 0 && carPop < 0.45) poofCloud(W * 0.45, H * 0.54, carPop / 0.45, 1.35);
      if (carPop > 0.1) sparkleStars(W * 0.45, H * 0.50, t, 180, 12);
    }
  };
});

// 4. "At school, cool kids drew shiny bikes and fluffy puppies."
shot(L(3, 12.2), L(4, 16.5), (u, t, k) => {
  mood('day');
  put(coolKid, -1.5, 0.35, 1.6, 0.2);
  put(neatBike, -1.5, 0, 1.6, 0.2);
  coolKid.pose({ aLx: -1.05, aRx: -1.05, lL: 0.45, lR: 0.45 });
  coolKid.face({ eyes: 'normal', mouth: 'grin', brow: 'up' });

  put(schoolGirl, 1.4, 0, 1.8, -0.22);
  attach(fluffyPuppy, schoolGirl.torso, 0, 0.42, 0.46, 0, 0.15, 0);
  fluffyPuppy.pose();
  fluffyPuppy.face();
  schoolGirl.pose({ aLx: -0.95, aLz: -0.35, aRx: -0.95, aRz: 0.35, y: Math.abs(Math.sin(t * 7)) * 0.1 });
  schoolGirl.face({ eyes: 'happy', mouth: 'smile', blush: true });

  return {
    cam: mv(boxOf([coolKid, neatBike, schoolGirl]), k, { yaw: -0.22, pitch: 0.08, zoom: 1.0, fov: 38 }, { yaw: 0.22, pitch: 0.08, zoom: 1.0 }, 1, 0.78),
    fx: () => {
      if (k < 0.32) poofCloud(W * 0.35, H * 0.52, k / 0.32, 1.2);
      sparkleStars(W * 0.35, H * 0.50, t, 140, 8);
      floatingHearts(W * 0.66, H * 0.42, t);
    }
  };
});

// 5. "My mom even doodled hot pancakes every morning."
shot(L(4, 16.5), L(5, 20.1), (u, t, k) => {
  mood('gold');
  plazaGroup.visible = false;
  kitchenGroup.visible = true;
  const cakePop = cl((k - 0.32) / 0.68);
  put(mom, -1.2, 0, 0.6, 1.35);
  attach(padNeat, mom.hands[0], 0, -0.05, 0.35, 0.4, 0, 0);
  if (cakePop > 0) {
    put(pancakeStack, 0.25, 1.35, 0.6, 0, Math.min(1, cakePop * 3));
  }
  mom.pose({
    aLx: -0.9, aLz: -0.2,
    aRx: cakePop > 0.2 ? -1.15 : -0.75 + Math.sin(t * 15) * 0.2,
    aRz: 0.22
  });
  mom.face({ eyes: 'happy', mouth: 'smile', blush: true });
  return {
    cam: mv(boxOf([mom]).expandByPoint(new V3(0.7, 1.8, 0.6)), k, { yaw: 0.28, pitch: 0.14, zoom: 1.0, fov: 36 }, { yaw: -0.15, pitch: 0.12, zoom: 1.0 }, 1, 0.78),
    fx: () => {
      if (cakePop > 0 && cakePop < 0.45) poofCloud(W * 0.58, H * 0.50, cakePop / 0.45, 0.95);
      if (cakePop > 0.1) sparkleStars(W * 0.58, H * 0.46, t, 120, 9);
    }
  };
});

// 6. "If you drew neat, life was easy."
shot(L(5, 20.1), L(6, 23.0), (u, t, k) => {
  mood('day');
  put(coolKid, -1.6, 0.35, 1.2, 0.15);
  put(neatBike, -1.6, 0, 1.2, 0.15);
  coolKid.pose({ aLx: -1.05, aRx: -1.05, lL: 0.45, lR: 0.45 });
  coolKid.face({ eyes: 'happy', mouth: 'laugh' });

  put(schoolGirl, 0.3, 0, 1.5, 0);
  attach(fluffyPuppy, schoolGirl.torso, 0, 0.42, 0.46, 0, 0, 0);
  schoolGirl.pose({ aLx: -0.95, aLz: -0.35, aRx: -0.95, aRz: 0.35 });
  schoolGirl.face({ eyes: 'happy', mouth: 'grin' });

  put(greenHatKid, 2.3, 0, 1.8, -0.35);
  attach(padMessy, greenHatKid.hands[0], 0, -0.05, 0.35, 0.4, 0, 0);
  greenHatKid.pose({ aLx: -0.75, aLz: -0.2, aRx: 0.1, hz: -0.08 });
  greenHatKid.face({ eyes: 'normal', mouth: 'frown', brow: 'sad', sweat: true });

  return {
    cam: mv(boxOf([coolKid, schoolGirl, greenHatKid]), k, { yaw: -0.18, pitch: 0.08, zoom: 1.0, fov: 38 }, { yaw: 0.24, pitch: 0.06, zoom: 1.0 }, 1, 0.80),
    fx: () => { sparkleStars(W * 0.34, H * 0.44, t, 150, 8); }
  };
});

// 7. "But me? I was the worst artist in town."
shot(L(6, 23.0), L(8, 27.6), (u, t, k) => {
  mood('day');
  put(greenHatKid, 0, 0, 2.2, 0);
  attach(padMessy, greenHatKid.hands[0], 0, -0.05, 0.38, 0.55, 0, 0);
  greenHatKid.pose({ aLx: -1.05, aLz: -0.2, aRx: -0.85, aRz: 0.25, hx: 0.08, hz: Math.sin(t * 3) * 0.05 });
  greenHatKid.face({ eyes: 'normal', mouth: 'wavy', brow: 'sad', sweat: true });
  return {
    cam: mv(boxOf([greenHatKid]), k, { yaw: 0.22, pitch: 0.06, zoom: 1.0, fov: 34 }, { yaw: -0.14, pitch: 0.04, zoom: 1.0 }, 1, 0.74),
    fx: () => {}
  };
});

// 8. "My bikes had square wheels."
shot(L(8, 27.6), L(9, 30.2), (u, t, k) => {
  mood('day');
  const collapse = ss((k - 0.38) / 0.4);
  put(squareBike, 0, -collapse * 0.24, 2.0, 0.25);
  squareBike.rotation.z = collapse * 0.55;
  sqWheels.forEach((w, idx) => {
    w.rotation.z = collapse * (idx === 0 ? 1.15 : -1.15);
    w.rotation.x = collapse * 0.85;
  });
  put(greenHatKid, -collapse * 0.35, 0.32 - collapse * 0.32, 2.0, 0.25);
  greenHatKid.root.rotation.z = collapse * 0.45;
  greenHatKid.pose({
    aLx: collapse > 0.2 ? -2.2 : -1.0,
    aRx: collapse > 0.2 ? -2.1 : -1.0,
    lL: 0.4, lR: 0.4
  });
  greenHatKid.face({ eyes: 'wide', mouth: 'o', brow: 'up', sweat: true });
  return {
    cam: shk(mv(boxOf([greenHatKid, squareBike]), k, { yaw: -0.35, pitch: 0.08, zoom: 1.0, fov: 36 }, { yaw: 0.2, pitch: 0.1, zoom: 1.0 }, 1, 0.78), collapse > 0.1 && collapse < 0.7 ? 0.12 : 0),
    fx: () => {
      if (k < 0.35) poofCloud(W * 0.5, H * 0.55, k / 0.35, 1.1);
    }
  };
});

// 9. "My wobbly dog fell over whenever it barked."
shot(L(9, 30.2), L(10, 33.8), (u, t, k) => {
  mood('day');
  const barkT = 0.42;
  const fall = ss((k - barkT) / 0.35);
  put(wobblyDog, 0.85, 0, 2.1, -0.35);
  wobblyDog.pose({ fall: fall * (PI * 0.48) });
  wobblyDog.face({ eyes: fall > 0.3 ? 'closed' : 'wide', mouth: k > 0.28 && k < 0.58 ? 'open' : 'wavy' });

  put(greenHatKid, -0.85, 0, 2.1, 0.3);
  greenHatKid.pose({ aLx: -0.6, aRx: -0.6, hz: -0.1 });
  greenHatKid.face({ eyes: fall > 0.2 ? 'closed' : 'wide', mouth: 'wavy', brow: 'sad', sweat: true });

  return {
    cam: mv(boxOf([greenHatKid, wobblyDog]), k, { yaw: 0.2, pitch: 0.1, zoom: 1.0, fov: 36 }, { yaw: -0.18, pitch: 0.12, zoom: 1.0 }, 1, 0.78),
    fx: () => {
      if (k < 0.3) poofCloud(W * 0.62, H * 0.62, k / 0.3, 0.9);
      if (k >= 0.3 && k < 0.62) impact('WOOF?!', W * 0.68, 460, 56 * pop(k - 0.3), '#ffd21f', 0.1);
    }
  };
});

// 10. "Everyone laughed at me."
shot(L(10, 33.8), L(11, 36.2), (u, t, k) => {
  mood('day');
  if (k < 0.55) {
    put(coolKid, -0.8, 0, 2.2, 0.2);
    put(schoolGirl, 0.8, 0, 2.2, -0.2);
    coolKid.pose({ aRx: -1.45, tx: 0.15, y: Math.abs(Math.sin(t * 14)) * 0.12 });
    coolKid.face({ eyes: 'happy', mouth: 'laugh', brow: 'up' });
    schoolGirl.pose({ aLx: -1.45, tx: 0.15, y: Math.abs(Math.sin(t * 14 + 1)) * 0.12 });
    schoolGirl.face({ eyes: 'happy', mouth: 'laugh', brow: 'up' });
    return {
      cam: mv(boxOf([coolKid, schoolGirl]), k * 1.8, { yaw: -0.15, pitch: 0.06, zoom: 1.0, fov: 34 }, { yaw: 0.15, pitch: 0.06, zoom: 1.0 }, 1, 0.75),
      fx: () => {}
    };
  } else {
    put(greenHatKid, 0, 0, 2.2, 0);
    attach(padMessy, greenHatKid.hands[0], 0, -0.05, 0.35, 0.4, 0, 0);
    greenHatKid.pose({ aLx: -0.95, aLz: -0.35, aRx: -0.95, aRz: 0.35, hx: 0.18 });
    greenHatKid.face({ eyes: 'sad', mouth: 'frown', brow: 'sad', tear: true });
    return {
      cam: mv(headBox(greenHatKid), (k - 0.55) * 2.2, { yaw: 0.16, pitch: 0.04, zoom: 1.0, fov: 30 }, { yaw: -0.1, pitch: 0.02, zoom: 1.0 }, 1, 0.78),
      fx: () => {}
    };
  }
});

// 11. "I stopped drawing completely, sitting alone by the lake."
shot(L(11, 36.2), L(12, 40.3), (u, t, k) => {
  mood('gold');
  plazaGroup.visible = false;
  lakeGroup.visible = true;
  put(woodBridge, 0, 0, 0, 0);
  // Sitting on the edge of the wooden dock over the water
  put(greenHatKid, -4.2, -0.58, 0.35, PI);
  put(padMessy, -3.1 - ss(k) * 0.35, 0.42, 0.85, 0.3);
  greenHatKid.pose({
    lL: 1.45, lR: 1.45,
    aLx: -0.35, aRx: -0.35,
    hx: 0.22 + Math.sin(t * 2) * 0.04
  });
  greenHatKid.face({ eyes: 'normal', mouth: 'frown', brow: 'sad' });
  return {
    cam: mv(boxOf([greenHatKid, padMessy]), k, { yaw: -0.48, pitch: 0.32, zoom: 1.0, fov: 38 }, { yaw: -0.25, pitch: 0.26, zoom: 1.0 }, 1, 0.80),
    fx: () => {}
  };
});

// 12. "Then one stormy night, lightning struck the town bridge… and snapped it in half. A bus was trapped."
shot(L(12, 40.3), L(14, 46.8), (u, t, k) => {
  mood('storm');
  plazaGroup.visible = false;
  lakeGroup.visible = true;
  const strikeT = 0.28;
  const snapped = k >= strikeT;
  if (!snapped) {
    put(woodBridge, 0, 0, 0, 0);
  } else {
    put(brokenBridge, 0, 0, 0, 0);
  }
  const busZ = lerp(6.8, 3.6, ss(Math.min(1, k * 1.45)));
  put(schoolBus, 0, 0, busZ, PI);
  schoolBus.rotation.x = snapped && k > 0.5 ? -0.09 + Math.sin(t * 22) * 0.02 : 0;
  attach(busDriver, schoolBus, 0, 0.72, 2.35, 0, 0, 0);
  busDriver.pose({ aLx: -1.35, aRx: -1.35, hx: 0.15 });
  busDriver.face({ eyes: 'wide', mouth: 'o', brow: 'sad', sweat: true });

  if (k < 0.68) {
    return {
      cam: shk(mv(boxOf([schoolBus, snapped ? brokenBridge : woodBridge]), k * 1.4, { yaw: 0.42, pitch: 0.18, zoom: 1.0, fov: 42 }, { yaw: -0.28, pitch: 0.14, zoom: 1.0 }, 0, 0.82), k >= strikeT && k < strikeT + 0.28 ? 0.28 : 0.04),
      fx: () => {
        rainStorm(t, 80);
        if (k >= strikeT && k < strikeT + 0.18) {
          lightningBolt(W * 0.5, 0, H * 0.58);
          flash(0.75, '230,245,255');
        }
      }
    };
  } else {
    // Close-up through bus windshield on panicked Bus Driver!
    return {
      cam: shk(mv(headBox(busDriver), (k - 0.68) * 3.1, { yaw: 0.12, pitch: 0.06, zoom: 1.0, fov: 32 }, { yaw: -0.12, pitch: 0.04, zoom: 1.0 }, 0, 0.80), 0.1),
      fx: () => { rainStorm(t, 85); }
    };
  }
});

// 13. "The best artists froze, too scared to mess up. So I grabbed my crayon."
shot(L(14, 46.8), L(16, 51.2), (u, t, k) => {
  mood('storm');
  plazaGroup.visible = false;
  lakeGroup.visible = true;
  put(brokenBridge, 0, 0, 0, 0);
  put(schoolBus, 0, 0, 3.6, PI);
  schoolBus.rotation.x = -0.08;

  if (k < 0.48) {
    put(coolKid, -1.6, 0, 5.2, PI);
    put(schoolGirl, -0.5, 0, 5.4, PI);
    put(pencil, -1.6, 0.04, 4.7, 0.4);
    coolKid.pose({ aLx: -0.35, aLz: 0.35, aRx: -0.35, aRz: 0.35 });
    coolKid.face({ eyes: 'wide', mouth: 'o', brow: 'sad', sweat: true });
    schoolGirl.pose({ aLx: -0.4, aLz: 0.35, aRx: -0.4, aRz: 0.35 });
    schoolGirl.face({ eyes: 'wide', mouth: 'wavy', brow: 'sad', sweat: true });
    return {
      cam: mv(boxOf([coolKid, schoolGirl]), k * 2.0, { yaw: -0.25, pitch: 0.06, zoom: 1.0, fov: 35 }, { yaw: 0.15, pitch: 0.06, zoom: 1.0 }, 1, 0.76),
      fx: () => { rainStorm(t, 75); }
    };
  } else {
    put(greenHatKid, 1.3, 0, 5.4, PI);
    attach(padMessy, greenHatKid.hands[0], 0, -0.05, 0.35, 0.45, 0, 0);
    attach(greenCrayon, greenHatKid.hands[1], 0, -0.06, 0.25, 1.2, 0, 0);
    greenHatKid.pose({ aLx: -1.05, aLz: -0.2, aRx: -1.45, aRz: 0.25, hx: -0.05 });
    greenHatKid.face({ eyes: 'normal', mouth: 'flat', brow: 'angry' });
    return {
      cam: mv(boxOf([greenHatKid]), (k - 0.48) * 1.9, { yaw: 0.28, pitch: 0.04, zoom: 1.0, fov: 34 }, { yaw: -0.15, pitch: 0.02, zoom: 1.0 }, 1, 0.74),
      fx: () => { rainStorm(t, 75); }
    };
  }
});

// 14. "I didn't care about pretty lines. I scribbled a giant, thick, messy bridge."
shot(L(16, 51.2), L(18, 55.6), (u, t, k) => {
  mood('storm');
  plazaGroup.visible = false;
  lakeGroup.visible = true;
  put(brokenBridge, 0, 0, 0, 0);
  put(schoolBus, 0, 0, 3.6, PI);
  schoolBus.rotation.x = -0.08;

  put(greenHatKid, 1.3, 0, 5.4, PI);
  attach(padMessy, greenHatKid.hands[0], 0, -0.05, 0.35, 0.5, 0, 0);
  attach(greenCrayon, greenHatKid.hands[1], 0, -0.06, 0.25, 1.15, 0, 0);
  const scribble = Math.sin(t * 28) * 0.32;
  greenHatKid.pose({
    aLx: -1.05, aLz: -0.2,
    aRx: -1.15 + scribble, aRz: 0.25 + Math.cos(t * 24) * 0.2,
    tx: 0.1
  });
  greenHatKid.face({ eyes: 'normal', mouth: 'grin', brow: 'angry' });
  return {
    cam: shk(mv(boxOf([greenHatKid]), k, { yaw: -0.32, pitch: 0.08, zoom: 1.0, fov: 34 }, { yaw: 0.25, pitch: 0.04, zoom: 1.0 }, 1, 0.74), 0.06),
    fx: () => {
      rainStorm(t, 75);
      sparkleStars(W * 0.48, H * 0.52, t, 130, 12);
      if (k > 0.85) flash((k - 0.85) / 0.15, '255,255,255');
    }
  };
});

// 15. "Poof… it popped to life, crooked and ugly, and it held."
shot(L(18, 55.6), L(19, 59.8), (u, t, k) => {
  mood('gold');
  plazaGroup.visible = false;
  lakeGroup.visible = true;
  const bounce = k > 0.28 && k < 0.7 ? Math.sin((k - 0.28) * 18) * 0.12 * (1 - (k - 0.28)) : 0;
  put(crayonBridge, 0, bounce, 0, 0, Math.min(1, k * 4.5));
  const busZ = lerp(3.6, -1.6, ss(k));
  put(schoolBus, 0, 0.58 + bounce, busZ, PI);
  attach(busDriver, schoolBus, 0, 0.72, 2.35, 0, 0, 0);
  busDriver.pose({ aRx: -2.35, aLx: -1.1 });
  busDriver.face({ eyes: 'happy', mouth: 'laugh', brow: 'up' });

  return {
    cam: mv(boxOf([schoolBus, crayonBridge]), k, { yaw: 0.46, pitch: 0.16, zoom: 1.0, fov: 42 }, { yaw: -0.32, pitch: 0.12, zoom: 1.0 }, 0, 0.82),
    fx: () => {
      if (k < 0.35) {
        poofCloud(W * 0.5, H * 0.52, k / 0.35, 1.9);
        impact('POOF!', W * 0.5, 220, 92 * pop(k), '#5ef244', -0.06);
      }
      sparkleStars(W * 0.5, H * 0.50, t, 240, 16);
    }
  };
});

// 16. "Everyone cheered as the bus crossed. In this town, whatever you draw comes to life, and messy is strong."
shot(L(19, 59.8), 999.0, (u, t, k) => {
  mood('gold');
  plazaGroup.visible = false;
  lakeGroup.visible = true;
  put(crayonBridge, 0, 0, 0, 0);
  put(schoolBus, 0, 0.58, -7.2, PI);

  // Cheering crowd lifts Green Hat Kid on their shoulders!
  put(mayor, -1.15, 0, 4.4, 0.25);
  put(mom, 1.15, 0, 4.4, -0.25);
  put(coolKid, -0.75, 0, 5.4, 0.15);
  put(schoolGirl, 0.75, 0, 5.4, -0.15);

  const bob = Math.abs(Math.sin(t * 7)) * 0.15;
  mayor.pose({ aLx: -2.4, aRx: -2.4, y: bob * 0.5 }); mayor.face({ eyes: 'happy', mouth: 'laugh' });
  mom.pose({ aLx: -2.4, aRx: -2.4, y: bob * 0.5 }); mom.face({ eyes: 'happy', mouth: 'smile', blush: true });
  coolKid.pose({ aLx: -2.5, aRx: -2.5, y: bob }); coolKid.face({ eyes: 'happy', mouth: 'laugh' });
  schoolGirl.pose({ aLx: -2.5, aRx: -2.5, y: bob }); schoolGirl.face({ eyes: 'happy', mouth: 'grin' });

  put(greenHatKid, 0, 1.95 + bob, 4.7, 0);
  attach(padMessy, greenHatKid.hands[0], 0, -0.05, 0.35, 0.35, 0, 0);
  attach(greenCrayon, greenHatKid.hands[1], 0, -0.06, 0.25, 1.1, 0, 0);
  greenHatKid.pose({
    lL: 0.35, lR: -0.35,
    aLx: -2.2, aLz: -0.25,
    aRx: -2.45 + Math.sin(t * 9) * 0.15, aRz: 0.3
  });
  greenHatKid.face({ eyes: 'happy', mouth: 'grin', brow: 'up', blush: true });

  if (k < 0.58) {
    return {
      cam: mv(boxOf([greenHatKid, mayor, mom, coolKid, schoolGirl]), k * 1.7, { yaw: -0.25, pitch: 0.08, zoom: 1.0, fov: 38 }, { yaw: 0.22, pitch: 0.06, zoom: 1.0 }, 1, 0.78),
      fx: () => {
        sparkleStars(W * 0.5, H * 0.36, t, 220, 16);
        floatingHearts(W * 0.5, H * 0.32, t);
      }
    };
  } else {
    // Heartfelt final close-up push-in on Green Hat Kid
    return {
      cam: mv(headBox(greenHatKid), (k - 0.58) * 2.38, { yaw: 0.18, pitch: 0.04, zoom: 1.0, fov: 32 }, { yaw: -0.08, pitch: 0.02, zoom: 1.0 }, 1, 0.76),
      fx: () => {
        sparkleStars(W * 0.5, H * 0.38, t, 180, 14);
      }
    };
  }
});

const END = AUDIO_DUR, DUR = Math.round((AUDIO_DUR + 0.5) * 100) / 100;
window.SHOT_COUNT = S.length;
window.SHOTS = S.map(s => [s.t0, s.t1]);
window.DUR = DUR;
function draw(t) {
  T = t; octx.setTransform(1.5, 0, 0, 1.5, 0, 0);
  if (t >= END) { octx.fillStyle = '#000'; octx.fillRect(0, 0, W, H); return; }
  let s = S.find(s => t >= s.t0 && t < s.t1) || S[S.length - 1];
  reset(); const u = t - s.t0, k = cl(u / (s.t1 - s.t0)); const r = s.fn(u, t, k);
  ACT.forEach((a, i) => { if (a.kind === 'human' && a.root.visible) a.head.rotation.z += Math.sin(t * 1.6 + i) * 0.035; });
  applyCam(r.cam); renderer.render(scene, camera);
  octx.drawImage(renderer.domElement, 0, 0, W, H); vignette(); r.fx && r.fx(); caption(t);
}
window.renderFrame = t => { draw(t); return out.toDataURL('image/jpeg', 0.92); };
window.renderShot = (i, tt) => { const s = S[i - 1]; return window.renderFrame(tt ?? (s.t0 + s.t1) / 2); };
document.fonts.load('900 60px InterB').then(() => { window.ready = true; });

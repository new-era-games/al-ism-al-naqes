/* three.js ships with the game, split into three text parts so it can live in the repo */
let THREE;
try {
  const parts = await Promise.all(['./lib1.js', './lib2.js', './lib3.js'].map(f => fetch(f).then(r => {
    if (!r.ok) throw new Error('lib ' + r.status);
    return r.text();
  })));
  const src = parts.map((t, i) => (i < parts.length - 1 ? t.replace(/[\r\n]+$/, '') : t)).join('');
  const blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  THREE = await import(blobUrl);
} catch (e) {
  if (window.__bootFail) window.__bootFail('lib');
  throw e;
}

/* ============================================================
   الشارع — haunted city block
   ============================================================ */

const host = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !/Android/i.test(navigator.userAgent);
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04050a);
scene.fog = new THREE.FogExp2(0x070a10, 0.032);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.04, 90);
camera.rotation.order = 'YXZ';
const player = { pos: new THREE.Vector3(0, 1.62, 27.2), yaw: 0, pitch: 0, bob: 0, speed: 1.9, vel: { x: 0, z: 0 }, camYaw: 0, camPitch: 0 };

/* ---------------- ugly procedural textures ---------------- */
function makeTex(size, draw, repX = 1, repY = 1, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function grain(g, s, n, a) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() * 255;
    g.fillStyle = `rgba(${v},${v},${v},${a})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
function blotches(g, s, n, rgb, maxR, alpha) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = 8 + Math.random() * maxR;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${rgb},${alpha})`);
    grd.addColorStop(0.6, `rgba(${rgb},${alpha * 0.5})`);
    grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}
// wet, peeling, stained plaster
function dampWall(seed) {
  return makeTex(512, (g, s) => {
    g.fillStyle = '#3a3833'; g.fillRect(0, 0, s, s);
    // peeling patches
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * s, y = Math.random() * s, w = 20 + Math.random() * 90, h = 14 + Math.random() * 70;
      g.fillStyle = `rgba(${70 + Math.random() * 20},${66 + Math.random() * 18},${58 + Math.random() * 16},${0.10 + Math.random() * 0.22})`;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos(k) * w * (0.4 + Math.random() * 0.6), y + Math.sin(k * 1.7) * h * (0.3 + Math.random() * 0.7));
      g.closePath(); g.fill();
    }
    // water stains with rings
    for (let i = 0; i < 9; i++) {
      const x = Math.random() * s, y = Math.random() * s * 0.8, r = 26 + Math.random() * 70;
      blotches(g, s, 1, '52,40,26', r, 0.22);
      g.strokeStyle = 'rgba(40,30,18,.18)';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.stroke();
      g.beginPath(); g.arc(x, y, r * 0.55, 0, 7); g.stroke();
    }
    // mould creeping up from the bottom
    blotches(g, s, 26, '18,26,18', 60, 0.30);
    const lg = g.createLinearGradient(0, s * 0.55, 0, s);
    lg.addColorStop(0, 'rgba(10,16,12,0)'); lg.addColorStop(1, 'rgba(10,16,12,.55)');
    g.fillStyle = lg; g.fillRect(0, s * 0.55, s, s * 0.45);
    // drips from the ceiling
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * s, w = 1 + Math.random() * 3, h = 20 + Math.random() * 160;
      const dg = g.createLinearGradient(0, 0, 0, h);
      dg.addColorStop(0, 'rgba(26,20,12,.30)'); dg.addColorStop(1, 'rgba(26,20,12,0)');
      g.fillStyle = dg; g.fillRect(x, 0, w, h);
    }
    // cracks: hairline thin, and they run downward from where the plaster let go
    for (let i = 0; i < 10; i++) {
      let x = Math.random() * s, y = Math.random() * s * 0.65;
      g.strokeStyle = 'rgba(12,10,8,' + (0.22 + Math.random() * 0.2).toFixed(2) + ')';
      g.lineWidth = 0.3 + Math.random() * 0.45;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 10; k++) { x += (Math.random() - 0.5) * 7; y += 7 + Math.random() * 16; g.lineTo(x, y); }
      g.stroke();
      if (Math.random() < 0.55) {
        g.lineWidth = 0.28;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 18, y + 12 + Math.random() * 18); g.stroke();
      }
    }
    grain(g, s, 9000, 0.06);
  }, 1.6, 1.1);
}
const wallA = dampWall(1), wallB = dampWall(2), wallC = dampWall(3);

const streetTex = makeTex(512, (g, s) => {
  g.fillStyle = '#15161a'; g.fillRect(0, 0, s, s);
  blotches(g, s, 30, '10,10,12', 80, 0.4);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${30 + Math.random() * 20},${30 + Math.random() * 20},${34 + Math.random() * 20},${0.15 + Math.random() * 0.25})`;
    g.fillRect(Math.random() * s, Math.random() * s, 6 + Math.random() * 26, 4 + Math.random() * 18);
  }
  g.strokeStyle = 'rgba(6,6,8,.8)'; g.lineWidth = 1.6;
  for (let i = 0; i < 22; i++) {
    let x = Math.random() * s, y = Math.random() * s;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  grain(g, s, 14000, 0.07);
}, 6, 18);

const tileTex = makeTex(512, (g, s) => {
  g.fillStyle = '#26241f'; g.fillRect(0, 0, s, s);
  const n = 4, t = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 30 + Math.random() * 18;
    g.fillStyle = `rgb(${v + 6},${v + 2},${v - 4})`;
    g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
    if (Math.random() < 0.3) {
      g.strokeStyle = 'rgba(8,8,8,.7)'; g.lineWidth = 1;
      let x = i * t + 6, y = j * t + 6;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * t * 0.5; y += (Math.random() - 0.5) * t * 0.5; g.lineTo(x, y); }
      g.stroke();
    }
  }
  blotches(g, s, 24, '14,12,10', 50, 0.4);
  grain(g, s, 8000, 0.06);
}, 3, 3);

const concreteTex = makeTex(256, (g, s) => {
  g.fillStyle = '#2b2a26'; g.fillRect(0, 0, s, s);
  blotches(g, s, 20, '14,14,12', 40, 0.35);
  g.strokeStyle = 'rgba(8,8,8,.5)';
  for (let i = 0; i < 10; i++) {
    let x = Math.random() * s, y = Math.random() * s;
    g.lineWidth = 0.5 + Math.random();
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 30; y += (Math.random() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  grain(g, s, 6000, 0.07);
}, 2, 2);

/* --- brick showing through peeled paint --- */
const brickTex = makeTex(256, (g, s) => {
  g.fillStyle = '#3a2b22'; g.fillRect(0, 0, s, s);
  const bh = s / 8;
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * (s / 8);
    for (let c = -1; c < 4; c++) {
      const x = off + c * (s / 4), y = r * bh;
      const v = 62 + Math.random() * 26;
      g.fillStyle = `rgb(${v},${v * 0.62},${v * 0.48})`;
      g.fillRect(x + 2, y + 2, s / 4 - 4, bh - 4);
      g.fillStyle = `rgba(20,14,10,${0.15 + Math.random() * 0.25})`;
      g.fillRect(x + 2, y + 2 + Math.random() * bh * 0.5, s / 4 - 4, 2);
    }
  }
  g.fillStyle = 'rgba(160,150,130,.18)';
  for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) {
    const off = (r % 2) * (s / 8);
    g.fillRect(off + c * (s / 4) + s / 8 - 1, r * bh + 2, 2, bh - 4);
  }
  blotches(g, s, 10, '18,14,10', 40, 0.4);
  grain(g, s, 4000, 0.06);
}, 2, 2);

/* --- a closed shop shutter with graffiti --- */
const shutterTex = makeTex(256, (g, s) => {
  g.fillStyle = '#2a2c2c'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 8) {
    g.fillStyle = `rgba(${50 + Math.random() * 20},${52 + Math.random() * 20},${52 + Math.random() * 18},1)`;
    g.fillRect(0, y, s, 5);
    g.fillStyle = 'rgba(10,10,10,.5)'; g.fillRect(0, y + 5, s, 3);
  }
  const cols = ['#b8442e', '#2f6f8f', '#c9a13a', '#7a4f8a', '#3f8a5a'];
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = cols[i % cols.length];
    g.globalAlpha = 0.55 + Math.random() * 0.3;
    g.lineWidth = 3 + Math.random() * 6;
    g.beginPath();
    let x = Math.random() * s, y = Math.random() * s;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 90; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = 1;
  blotches(g, s, 14, '12,10,8', 40, 0.45);
  grain(g, s, 3000, 0.08);
}, 1, 1);

/* --- sand and rubbish gathered along the kerb --- */
const sandTex = makeTex(256, (g, s) => {
  g.clearRect(0, 0, s, s);
  const grd = g.createLinearGradient(0, 0, 0, s);
  grd.addColorStop(0, 'rgba(96,84,62,.0)');
  grd.addColorStop(0.55, 'rgba(96,84,62,.55)');
  grd.addColorStop(1, 'rgba(84,72,52,.9)');
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${110 + Math.random() * 60},${96 + Math.random() * 50},${70 + Math.random() * 40},${0.2 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * s, s * 0.3 + Math.random() * s * 0.7, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
}, 4, 2);

const M = {
  wallA: new THREE.MeshStandardMaterial({ map: wallA, bumpMap: wallA, bumpScale: 0.1, roughness: 1.0, metalness: 0.0 }),
  brick: new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickTex, bumpScale: 0.12, roughness: 0.95 }),
  shutter: new THREE.MeshStandardMaterial({ map: shutterTex, bumpMap: shutterTex, bumpScale: 0.08, roughness: 0.72, metalness: 0.35 }),
  sand: new THREE.MeshStandardMaterial({ map: sandTex, transparent: true, roughness: 1, depthWrite: false }),
  wallB: new THREE.MeshStandardMaterial({ map: wallB, bumpMap: wallB, bumpScale: 0.1, roughness: 1.0 }),
  wallC: new THREE.MeshStandardMaterial({ map: wallC, bumpMap: wallC, bumpScale: 0.1, roughness: 1.0 }),
  street: new THREE.MeshStandardMaterial({ map: streetTex, bumpMap: streetTex, bumpScale: 0.09, roughness: 0.92, color: 0x8f8b84 }),
  tile: new THREE.MeshStandardMaterial({ map: tileTex, bumpMap: tileTex, bumpScale: 0.05, roughness: 0.62 }),
  concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.95, color: 0x6a655d }),
  wood: new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.85 }),
  woodOld: new THREE.MeshStandardMaterial({ color: 0x3a2c1e, roughness: 0.9 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x4a4a46, roughness: 0.45, metalness: 0.7 }),
  metalDark: new THREE.MeshStandardMaterial({ color: 0x2a2a26, roughness: 0.6, metalness: 0.5 }),
  black: new THREE.MeshStandardMaterial({ color: 0x040404, roughness: 1 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 1 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xc4bdab, roughness: 0.95, emissive: 0x2a2210, emissiveIntensity: 1.1 }),
  brick: new THREE.MeshStandardMaterial({ color: 0x2e2420, roughness: 0.95 }),
};

/* ---------------- world helpers ---------------- */
const world = new THREE.Group();
scene.add(world);
const colliders = [];      // {x0,x1,z0,z1}
const interactables = [];  // {kind, mesh, ...}

function collider(x0, x1, z0, z1) { colliders.push({ x0, x1, z0, z1 }); }

function box(w, h, d, mat, x, y, z, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
function plane(w, h, mat, x, y, z, rx, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx || 0, ry || 0, 0);
  m.receiveShadow = true;
  return m;
}

// a shadow that does not belong to anything
const shadowTex = makeTex(128, (g, s) => {
  g.clearRect(0, 0, s, s);
  const grd = g.createRadialGradient(s * 0.5, s * 0.55, 4, s * 0.5, s * 0.5, s * 0.5);
  grd.addColorStop(0, 'rgba(0,0,0,.92)'); grd.addColorStop(0.55, 'rgba(0,0,0,.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
}, 1, 1, false);
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.85, depthWrite: false });

function wrongShadow(w, h, x, y, z, ry, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shadowMat.clone());
  m.material.opacity = opacity === undefined ? 0.8 : opacity;
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.renderOrder = 2;
  world.add(m);
  return m;
}
// a human silhouette that stands where nobody stands
const figureTex = makeTex(128, (g, s) => {
  g.clearRect(0, 0, s, s);
  g.fillStyle = 'rgba(0,0,0,.92)';
  g.beginPath(); g.arc(s * 0.5, s * 0.17, s * 0.085, 0, 7); g.fill();
  g.beginPath();
  g.moveTo(s * 0.40, s * 0.26); g.lineTo(s * 0.60, s * 0.26);
  g.lineTo(s * 0.66, s * 0.66); g.lineTo(s * 0.56, s * 0.66);
  g.lineTo(s * 0.60, s * 0.98); g.lineTo(s * 0.52, s * 0.98);
  g.lineTo(s * 0.50, s * 0.72); g.lineTo(s * 0.48, s * 0.98); g.lineTo(s * 0.40, s * 0.98);
  g.lineTo(s * 0.44, s * 0.66); g.lineTo(s * 0.34, s * 0.66); g.closePath(); g.fill();
}, 1, 1, false);
const figureMat = new THREE.MeshBasicMaterial({ map: figureTex, transparent: true, opacity: 0.9, depthWrite: false });

/* ---------------- the street ---------------- */
const ROAD_HALF = 1.95, WALK_EDGE = 2.55, FRONT = 2.6, STREET_Z0 = -36, STREET_Z1 = 32;
// the town was not built along the well. It was built around it.
const SQ = { x: 7.6, z0: -31.0, z1: -19.0 };
// the one value that sets how dark the whole game is; lift it if he cannot see on his phone
const AMBIENT_FLOOR = 2.6;

// no road and no kerbs: one worn tiled floor wall to wall, the way a حارة is
const road = plane(FRONT * 2 - 0.3, STREET_Z1 - STREET_Z0, M.tile, 0, 0.001, (STREET_Z0 + STREET_Z1) / 2, -Math.PI / 2);
world.add(road);
// a gutter line where the floor meets each wall
[-1, 1].forEach(sgn => {
  const gutter = plane(0.22, STREET_Z1 - STREET_Z0, M.street, sgn * (FRONT - 0.28), 0.0025, (STREET_Z0 + STREET_Z1) / 2, -Math.PI / 2);
  world.add(gutter);
});
// the road surface itself: worn patches and old repairs, no markings
const patchMat = new THREE.MeshStandardMaterial({ color: 0x121110, roughness: 1, transparent: true, opacity: 0.5 });
for (let i = 0; i < 14; i++) {
  const w = 0.8 + Math.random() * 2.4, l = 1.2 + Math.random() * 3.2;
  const px = (Math.random() - 0.5) * (ROAD_HALF * 1.6), pz = STREET_Z0 + 4 + Math.random() * (STREET_Z1 - STREET_Z0 - 8);
  world.add(plane(w, l, patchMat, px, 0.0035, pz, -Math.PI / 2));
}

/* ---------------- houses ---------------- */
const houses = {};

function buildHouse(cfg) {
  const { id, num, side, z, w = 7, d = 6, h = 2.9, mat = M.wallA, doorOpen = false, doorway = 1.25, front = FRONT } = cfg;
  const sgn = side === 'R' ? 1 : -1;
  const xFront = sgn * front;
  const xBack = sgn * (front + d);
  const z0 = z - w / 2, z1 = z + w / 2;
  const g = new THREE.Group();
  world.add(g);
  const T = 0.28;

  // floor + ceiling
  g.add(plane(d, w, M.tile, (xFront + xBack) / 2, 0.005, z, -Math.PI / 2));
  g.add(plane(d, w, M.concrete, (xFront + xBack) / 2, h, z, Math.PI / 2));

  // side walls
  g.add(box(d, h, T, mat, (xFront + xBack) / 2, h / 2, z0 + T / 2));
  g.add(box(d, h, T, mat, (xFront + xBack) / 2, h / 2, z1 - T / 2));
  collider(Math.min(xFront, xBack), Math.max(xFront, xBack), z0 - 0.05, z0 + T);
  collider(Math.min(xFront, xBack), Math.max(xFront, xBack), z1 - T, z1 + 0.05);
  // back wall
  g.add(box(T, h, w, mat, xBack, h / 2, z));
  collider(sgn > 0 ? xBack - T : xBack, sgn > 0 ? xBack : xBack + T, z0, z1);

  // front wall with a doorway
  const dz0 = z - doorway / 2, dz1 = z + doorway / 2;
  const segW1 = dz0 - z0, segW2 = z1 - dz1;
  g.add(box(T, h, segW1, mat, xFront, h / 2, z0 + segW1 / 2));
  g.add(box(T, h, segW2, mat, xFront, h / 2, dz1 + segW2 / 2));
  const doorH = 2.15;
  g.add(box(T, h - doorH, doorway, mat, xFront, doorH + (h - doorH) / 2, z));
  collider(sgn > 0 ? xFront - T / 2 : xFront - T / 2, sgn > 0 ? xFront + T / 2 : xFront + T / 2, z0, dz0);
  collider(sgn > 0 ? xFront - T / 2 : xFront - T / 2, sgn > 0 ? xFront + T / 2 : xFront + T / 2, dz1, z1);
  // lintel collider is above head height, skip

  // outside facade: dirt band, number plate, windows
  const numTex = makeTex(128, (gg, s) => {
    gg.fillStyle = '#1a1a17'; gg.fillRect(0, 0, s, s);
    gg.fillStyle = '#cfc7b4';
    gg.font = 'bold 84px serif';
    gg.textAlign = 'center'; gg.textBaseline = 'middle';
    gg.fillText(num, s / 2, s / 2 + 4);
    grain(gg, s, 1200, 0.25);
  }, 1, 1);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshStandardMaterial({ map: numTex, roughness: 0.9 }));
  plate.position.set(xFront + sgn * (T / 2 + 0.01), 1.95, z + doorway / 2 + 0.55);
  plate.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.add(plate);

  // upper facade (the building above the ground floor)
  const upper = box(0.5, 6.2, w, M.wallB, xFront + sgn * 0.25, h + 3.1, z, false);
  world.add(upper);
  // a couple of windows, some lit
  for (let i = 0; i < 3; i++) {
    const lit = Math.random() < 0.35;
    const wx = xFront + sgn * 0.02, wy = h + 1.0 + i * 1.7, wz = z0 + 1.2 + i * 2.1;
    const winMat = lit
      ? new THREE.MeshBasicMaterial({ color: Math.random() < 0.2 ? 0x2b4a30 : 0x7a5c33 })
      : new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 1 });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), winMat);
    win.position.set(wx, wy, wz);
    win.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2;
    world.add(win);

  }

  const house = { id, num, side, sgn, z, w, d, h, xFront, xBack, z0, z1, group: g, doorOpen };
  houses[id] = house;
  return house;
}

/* ---------------- doors ---------------- */
const doors = [];

function addDoor(house, opts = {}) {
  const { sgn, xFront, z, doorway = 1.25 } = house;
  const hgt = opts.height || 2.13;
  const pivot = new THREE.Group();
  pivot.position.set(xFront, 0, z - doorway / 2);
  world.add(pivot);
  const panelMat = opts.burnt ? new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 1 })
    : new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.9 });
  const panel = box(0.07, hgt, doorway - 0.04, panelMat, 0, hgt / 2, doorway / 2);
  pivot.add(panel);
  pivot.add(box(0.09, 0.5, doorway - 0.34, new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 }), 0, hgt * 0.66, doorway / 2, false));
  pivot.add(box(0.09, 0.5, doorway - 0.34, new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 }), 0, hgt * 0.3, doorway / 2, false));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M.metal);
  knob.position.set(-0.06, 1.02, doorway - 0.16);
  pivot.add(knob);
  // heavy old lock plate and a worn strip where hands go
  pivot.add(box(0.05, 0.16, 0.1, M.metalDark, -0.05, 0.95, doorway - 0.2, false));
  pivot.add(box(0.02, 0.5, 0.14, new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 1 }), 0.04, 1.05, doorway - 0.2, false));
  // threshold step at the bottom of the doorway
  world.add(box(0.5, 0.09, doorway + 0.1, M.concrete, xFront + sgn * 0.18, 0.045, z, false));
  world.add(box(0.16, 0.14, doorway + 0.06, M.concrete, xFront + sgn * 0.42, 0.07, z, false));

  const col = { x0: xFront - 0.15, x1: xFront + 0.15, z0: z - doorway / 2, z1: z + doorway / 2 };
  colliders.push(col);

  const door = {
    kind: 'door', house, pivot, open: !!opts.open, t: opts.open ? 1 : 0, col,
    locked: !!opts.locked, needsKey: !!opts.needsKey, label: opts.locked ? 'الباب مقفول' : 'افتح',
    openAngle: sgn * 1.5,
  };
  interactables.push(door);
  doors.push(door);
  return door;
}
function toggleDoor(d) {
  if (d.locked && d.needsKey && hasKey) { d.locked = false; audio.creak(panOf(d.pivot.position), 0.7); toast('فُتح الباب بالمفتاح', 2200); }
  if (d.locked) { audio.knock(0.5); toast(d.needsKey ? 'مقفول. تحتاج إلى مفتاح' : 'لا يُفتح'); return; }
  d.open = !d.open;
  audio.creak(panOf(d.pivot.position), d.open ? 1 : 0.6);
  if (d.open) d.col.x0 = d.col.x1 = 9999; else { d.col.x0 = d.house.xFront - 0.15; d.col.x1 = d.house.xFront + 0.15; }
  if (!d.open) { d.col.z0 = d.house.z - 0.62; d.col.z1 = d.house.z + 0.62; }
}

/* ---------------- props ---------------- */
function propTable(g, x, y, z, w = 1.1, d = 0.7, h = 0.75) {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  t.add(box(w, 0.06, d, M.woodOld, 0, h, 0));
  [[-w / 2 + 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.06], [-w / 2 + 0.06, d / 2 - 0.06], [w / 2 - 0.06, d / 2 - 0.06]]
    .forEach(([a, b]) => t.add(box(0.06, h, 0.06, M.wood, a, h / 2, b)));
  g.add(t);
  collider(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  return t;
}
function propChair(g, x, z, rotY = 0, scale = 1) {
  const c = new THREE.Group();
  c.position.set(x, 0, z);
  c.rotation.y = rotY;
  c.scale.setScalar(scale);
  c.add(box(0.44, 0.05, 0.44, M.wood, 0, 0.44, 0));
  // two uprights and slats, so the back is not a solid board
  for (const ox of [-0.19, 0.19]) c.add(box(0.04, 0.52, 0.04, M.wood, ox, 0.7, -0.2));
  for (const oy of [0.6, 0.78, 0.94]) c.add(box(0.4, 0.045, 0.035, M.woodOld, 0, oy, -0.2, false));
  [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([a, b]) => c.add(box(0.035, 0.44, 0.035, M.wood, a, 0.22, b)));
  g.add(c);
  collider(x - 0.3, x + 0.3, z - 0.3, z + 0.3);
  return c;
}
function propBed(g, x, z, rotY = 0, w = 1.2, l = 2.0) {
  const b = new THREE.Group();
  b.position.set(x, 0, z);
  b.rotation.y = rotY;
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0x4a4740, roughness: 1 });
  const duvetMat = new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 1 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0x6a6154, roughness: 1 });
  // frame, legs and a headboard you can see behind
  b.add(box(w, 0.18, l, M.wood, 0, 0.2, 0));
  for (const [lx, lz] of [[-w / 2 + 0.07, -l / 2 + 0.07], [w / 2 - 0.07, -l / 2 + 0.07], [-w / 2 + 0.07, l / 2 - 0.07], [w / 2 - 0.07, l / 2 - 0.07]])
    b.add(box(0.07, 0.12, 0.07, M.wood, lx, 0.06, lz));
  b.add(box(w + 0.06, 0.62, 0.06, M.wood, 0, 0.55, -l / 2 - 0.02));
  b.add(box(w + 0.1, 0.06, 0.09, M.woodOld, 0, 0.88, -l / 2 - 0.02, false));
  // mattress, then the duvet thrown over the lower half, then two pillows
  b.add(box(w - 0.06, 0.14, l - 0.06, sheetMat, 0, 0.36, 0));
  b.add(box(w - 0.02, 0.1, l * 0.58, duvetMat, 0, 0.45, l * 0.17));
  b.add(box(w - 0.12, 0.06, 0.14, sheetMat, 0, 0.52, l * 0.44, false));
  for (const ox of [-w * 0.22, w * 0.22]) b.add(box(w * 0.38, 0.11, 0.3, pillowMat, ox, 0.47, -l / 2 + 0.24));
  g.add(b);
  collider(x - w / 2 - 0.05, x + w / 2 + 0.05, z - l / 2 - 0.05, z + l / 2 + 0.05);
  return b;
}
function propShelf(g, x, z, rotY = 0, h = 1.8) {
  const s = new THREE.Group();
  s.position.set(x, 0, z);
  s.rotation.y = rotY;
  s.add(box(1.1, h, 0.3, M.wood, 0, h / 2, 0));
  for (let i = 1; i < 4; i++) s.add(box(1.0, 0.03, 0.26, M.woodOld, 0, (h / 4) * i, 0.01));
  g.add(s);
  collider(x - 0.6, x + 0.6, z - 0.25, z + 0.25);
  return s;
}
function propBoxes(g, x, z, n = 3) {
  for (let i = 0; i < n; i++) {
    const s = 0.3 + Math.random() * 0.35;
    g.add(box(s, s * 0.8, s, M.brick, x + (Math.random() - 0.5) * 0.9, s * 0.4 + (i > 1 ? 0.3 : 0), z + (Math.random() - 0.5) * 0.9));
  }
  collider(x - 0.7, x + 0.7, z - 0.7, z + 0.7);
}

/* ---------------- notes (clues) ---------------- */
const notes = [];

function addNote(house, x, y, z, ry, data) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), M.paper);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  world.add(m);
  const note = { kind: 'note', mesh: m, data, houseId: house ? house.id : null };
  interactables.push(note);
  notes.push(note);
  return note;
}
function readNote(n) {
  const d = n.data;
  const seenBefore = !!d.read;
  if (d.id === 'key') hasKey = true;
  if (d.id === 'tape') hasTape = true;
  if (d.id === 'record') hasRecord = true;
  // you have to have looked at them once before, then come back knowing more
  if (d.variant && hasTape && hasRecord && seenBefore) { fullName = true; }
  if (d.clip && !audio.muted) playHuda();
  if (!n.data.read) {
    n.data.read = true;
    readCount++;
    bookEntries.push({ title: n.data.title, text: n.data.text });
    audio.page();
    worseT = 0;
    if (worseStep > 0) worseStep = Math.max(0, worseStep - 1);
    checkProgress();
  }
  const body = (d.variant && fullName) ? d.text2 : d.text;
  showNote(d.title, body);
  if (d.id === 'key') toast('أخذت المفتاح', 2400);
  if (d.variant && fullName) toast('اكتمل الاسم', 3000);
}

/* ---------------- street lamps ---------------- */
const lamps = [];
[[-1, -28, -(SQ.x - 0.3)], [1, -16], [-1, -4], [1, 8], [-1, 20], [1, -23, SQ.x - 0.3]].forEach(([side, z, xo], i) => {
  const sgn = side;
  const px = xo !== undefined ? xo : sgn * (FRONT - 0.3);
  const g = new THREE.Group();
  g.position.set(px, 0, z);
  world.add(g);
  // the post, bolted to the wall
  g.add(box(0.1, 5.0, 0.1, M.metal, 0, 2.5, 0));
  for (const y of [1.0, 2.4, 3.8]) g.add(box(0.22, 0.05, 0.05, M.metal, -sgn * 0.11, y, 0, false));
  // the arm reaches out over the alley, and the shade hangs from it
  const armLen = 0.85;
  g.add(box(armLen, 0.06, 0.06, M.metal, -sgn * armLen / 2, 4.95, 0, false));
  const hx = -sgn * armLen;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x181814, roughness: 0.8, metalness: 0.4, side: THREE.DoubleSide }));
  shade.position.set(hx, 4.86, 0);
  g.add(shade);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.6, emissive: 0xffb060, emissiveIntensity: 1.4 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), headMat);
  head.position.set(hx, 4.76, 0);
  g.add(head);
  const light = new THREE.PointLight(0xffa757, 22, 15, 1.45);
  light.position.set(hx, 4.7, 0);
  light.castShadow = i === 2;
  light.shadow.mapSize.set(512, 512);
  light.shadow.bias = -0.002;
  g.add(light);
  lamps.push({ group: g, light, headMat, base: 22 });
});

/* ---------------- alley detail ---------------- */
const barList = [];
function bar(x, y, z, sx, sy, sz, ry) { barList.push({ x, y, z, sx, sy, sz, ry: ry || 0 }); }
function buildBars() {
  if (!barList.length) return;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x262624, roughness: 0.55, metalness: 0.65 });
  const im = new THREE.InstancedMesh(geo, mat, barList.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  barList.forEach((b, i) => {
    e.set(0, b.ry, 0); q.setFromEuler(e); v.set(b.x, b.y, b.z); sc.set(b.sx, b.sy, b.sz);
    m.compose(v, q, sc); im.setMatrixAt(i, m);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = false;
  world.add(im);
}

const stainTex = makeTex(64, (g, s) => {
  g.clearRect(0, 0, s, s);
  const grd = g.createLinearGradient(0, 0, 0, s);
  grd.addColorStop(0, 'rgba(40,34,24,.85)'); grd.addColorStop(0.6, 'rgba(46,38,26,.45)'); grd.addColorStop(1, 'rgba(46,38,26,0)');
  g.fillStyle = grd; g.fillRect(s * 0.3, 0, s * 0.4, s);
}, 1, 1, false);
const stainMat = new THREE.MeshBasicMaterial({ map: stainTex, transparent: true, depthWrite: false });

const stainMatIn = new THREE.MeshBasicMaterial({ map: stainTex, transparent: true, depthWrite: false, color: 0x2b2620, opacity: 0.9 });
function dripStain(x, y, z, w, h, ry, mat) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat || stainMat);
  m.position.set(x, y, z); m.rotation.y = ry || 0;
  world.add(m);
}

function balcony(side, z, y, opts = {}) {
  const sgn = side === 'R' ? 1 : -1;
  const xIn = sgn * (FRONT - 0.02);
  const depth = 0.85, wide = 2.3;
  const g = new THREE.Group();
  world.add(g);
  // slab
  g.add(box(depth, 0.12, wide, M.concrete, xIn - sgn * depth / 2, y, z, false));
  // brackets
  g.add(box(depth * 0.8, 0.08, 0.08, M.metal, xIn - sgn * depth * 0.4, y - 0.18, z - wide * 0.35, false));
  g.add(box(depth * 0.8, 0.08, 0.08, M.metal, xIn - sgn * depth * 0.4, y - 0.18, z + wide * 0.35, false));
  // railing
  const rx = xIn - sgn * depth * 0.92;
  bar(rx, y + 0.95, z, 0.04, 0.04, wide, 0);
  bar(rx, y + 0.55, z, 0.04, 0.04, wide, 0);
  for (let i = 0; i <= 7; i++) bar(rx, y + 0.48, z - wide / 2 + i * (wide / 7), 0.03, 0.9, 0.03, 0);
  // side rails
  bar(xIn - sgn * depth * 0.5, y + 0.95, z - wide / 2, depth * 0.9, 0.04, 0.04, 0);
  bar(xIn - sgn * depth * 0.5, y + 0.95, z + wide / 2, depth * 0.9, 0.04, 0.04, 0);
  // shutters behind the balcony
  const shMat = new THREE.MeshStandardMaterial({ color: 0x243028, roughness: 0.8 });
  g.add(box(0.06, 1.5, 1.0, shMat, xIn + sgn * 0.06, y + 1.15, z - 0.55, false));
  g.add(box(0.06, 1.5, 1.0, shMat, xIn + sgn * 0.06, y + 1.15, z + 0.55, false));
  // what hangs on it
  if (opts.dish) satelliteDish(xIn - sgn * 0.55, y + 0.62, z + wide * 0.28, sgn);
  if (opts.laundry) {
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), new THREE.MeshStandardMaterial({ color: [0x6d5f52, 0x3f4a52, 0x7a6a5c][i], roughness: 1, side: THREE.DoubleSide }));
      c.position.set(xIn - sgn * depth * 0.55, y + 0.7, z - 0.5 + i * 0.5);
      c.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2;
      c.rotation.z = (Math.random() - 0.5) * 0.2;
      world.add(c);
    }
  }
  dripStain(xIn + sgn * 0.03, y - 0.9, z - 0.4, 0.35, 1.4, sgn > 0 ? -Math.PI / 2 : Math.PI / 2);
}

function satelliteDish(x, y, z, sgn) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  world.add(g);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide }));
  dish.rotation.set(-0.9, 0, sgn > 0 ? -0.5 : 0.5);
  g.add(dish);
  g.add(box(0.05, 0.5, 0.05, M.metal, 0, -0.25, 0, false));
  g.add(box(0.22, 0.22, 0.06, M.metalDark, 0, -0.42, 0, false));
}

function acUnit(x, y, z, sgn) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  world.add(g);
  g.add(box(0.3, 0.45, 0.62, new THREE.MeshStandardMaterial({ color: 0x9b988e, roughness: 0.75 }), 0, 0, 0, false));
  const grill = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), new THREE.MeshStandardMaterial({ color: 0x33332f, roughness: 0.9 }));
  grill.position.set(sgn * 0.16, 0, 0); grill.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2;
  g.add(grill);
  g.add(box(0.32, 0.06, 0.66, M.metal, 0, -0.26, 0, false));
  dripStain(x - sgn * 0.16, y - 0.75, z, 0.3, 1.3, sgn > 0 ? Math.PI / 2 : -Math.PI / 2);
}

function cable(y, z, sag, thick) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = -FRONT + t * (FRONT * 2);
    pts.push(new THREE.Vector3(x, y - Math.sin(t * Math.PI) * sag, z + Math.sin(t * 3) * 0.15));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, thick || 0.018, 4, false), new THREE.MeshStandardMaterial({ color: 0x14140f, roughness: 0.9 }));
  world.add(tube);
}

function alleyDetail() {
  // balconies above eye level, on both sides
  balcony('R', 8.4, 3.5, { dish: true, laundry: true });
  balcony('R', -4.2, 3.8, { laundry: true });
  balcony('L', 12.2, 3.4, { dish: true });
  balcony('L', -15.8, 3.7, { laundry: true });
  balcony('L', 2.6, 4.0, { dish: true });

  // window grilles over the ground-floor windows
  for (const side of ['R', 'L']) {
    const sgn = side === 'R' ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const z = -20 + i * 11;
      const x = sgn * (FRONT + 0.03);
      bar(x, 2.15, z, 0.05, 1.15, 0.05, 0);
      bar(x, 2.15, z + 1.0, 0.05, 1.15, 0.05, 0);
      bar(x, 1.62, z + 0.5, 0.05, 0.05, 1.0, 0);
      bar(x, 2.68, z + 0.5, 0.05, 0.05, 1.0, 0);
    }
  }

  // air conditioners with their drip stains
  acUnit(FRONT - 0.2, 2.6, 6.6, 1);
  acUnit(-(FRONT - 0.2), 2.35, -3.4, -1);
  acUnit(FRONT - 0.2, 2.75, -17.2, 1);
  acUnit(-(FRONT - 0.2), 2.5, 13.4, -1);

  // the tangle overhead
  cable(5.6, 3.0, 0.5, 0.02);
  cable(5.9, -1.5, 0.62, 0.016);
  cable(5.4, -8.0, 0.55, 0.022);
  cable(6.1, 7.0, 0.4, 0.014);
  cable(5.2, -14.0, 0.7, 0.018);
  cable(6.3, 12.0, 0.45, 0.016);
  // one hanging loose
  const loose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.2, 5.4, 3.2), new THREE.Vector3(2.0, 4.6, 3.1), new THREE.Vector3(2.3, 3.9, 3.3),
  ]), 10, 0.014, 4, false), new THREE.MeshStandardMaterial({ color: 0x14140f, roughness: 0.9 }));
  world.add(loose);
  // junction boxes on the walls
  for (const [x, y, z, sgn] of [[FRONT - 0.06, 4.3, 5.0, 1], [-(FRONT - 0.06), 4.1, -2.0, -1], [FRONT - 0.06, 4.4, -12.0, 1]]) {
    const b = box(0.12, 0.3, 0.22, new THREE.MeshStandardMaterial({ color: 0x4a4a44, roughness: 0.8 }), x, y, z, false);
    world.add(b);
  }

  // a closed shop shutter with graffiti, and a sign over it
  const shop = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.5), M.shutter);
  shop.position.set(FRONT - 0.03, 1.28, 12.4);
  shop.rotation.y = -Math.PI / 2;
  world.add(shop);
  world.add(box(0.12, 0.4, 2.6, new THREE.MeshStandardMaterial({ color: 0x1e2420, roughness: 0.85 }), FRONT - 0.08, 2.75, 12.4, false));

  // crates and a broken chair
  for (let i = 0; i < 3; i++) {
    world.add(box(0.5, 0.34, 0.42, M.woodOld, FRONT - 0.5 + (i % 2) * 0.1, 0.17 + i * 0.35, -10.6 + (i % 2) * 0.3, true));
  }
  world.add(box(0.5, 0.34, 0.42, M.woodOld, -(FRONT - 0.6), 0.17, 14.2, true));
  const broken = new THREE.Group();
  broken.position.set(-(FRONT - 0.7), 0, 4.4);
  broken.rotation.y = 1.1; broken.rotation.z = 0.12;
  broken.add(box(0.42, 0.05, 0.42, M.woodOld, 0, 0.42, 0));
  broken.add(box(0.42, 0.42, 0.05, M.woodOld, 0, 0.62, -0.19));
  broken.add(box(0.04, 0.42, 0.04, M.woodOld, -0.17, 0.21, 0.17));
  broken.add(box(0.04, 0.42, 0.04, M.woodOld, 0.17, 0.21, 0.17));
  world.add(broken);

  // a wooden ladder against the wall
  const lad = new THREE.Group();
  lad.position.set(FRONT - 0.35, 0, -13.2);
  lad.rotation.z = 0.16;
  lad.add(box(0.06, 3.0, 0.06, M.woodOld, 0, 1.5, -0.22));
  lad.add(box(0.06, 3.0, 0.06, M.woodOld, 0, 1.5, 0.22));
  for (let i = 0; i < 7; i++) lad.add(box(0.05, 0.04, 0.44, M.woodOld, 0, 0.3 + i * 0.42, 0, false));
  world.add(lad);

  // rubbish bags and a bench
  for (const [bx, bz, s2] of [[FRONT - 0.8, 1.6, 0.42], [FRONT - 0.7, 2.1, 0.34], [-(FRONT - 0.8), -6.4, 0.38], [-(FRONT - 0.9), -19.2, 0.45]]) {
    const bag = new THREE.Mesh(new THREE.SphereGeometry(s2, 8, 6), new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.85 }));
    bag.position.set(bx, s2 * 0.8, bz);
    bag.scale.y = 0.8;
    world.add(bag);
  }
  const bench = new THREE.Group();
  bench.position.set(-(FRONT - 0.55), 0, -9.5);
  bench.rotation.y = 0.2;
  bench.add(box(0.4, 0.06, 1.5, M.woodOld, 0, 0.44, 0));
  bench.add(box(0.06, 0.44, 0.06, M.metalDark, -0.14, 0.22, -0.6, false));
  bench.add(box(0.06, 0.44, 0.06, M.metalDark, -0.14, 0.22, 0.6, false));
  bench.add(box(0.06, 0.44, 0.06, M.metalDark, 0.14, 0.22, -0.6, false));
  bench.add(box(0.06, 0.44, 0.06, M.metalDark, 0.14, 0.22, 0.6, false));
  world.add(bench);

  // drain in the road
  for (const [dx, dz] of [[1.6, 3.2], [-1.3, -11.0]]) {
    world.add(box(0.7, 0.06, 0.5, new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }), dx, 0.02, dz, false));
    for (let i = 0; i < 5; i++) bar(dx - 0.28 + i * 0.14, 0.05, dz, 0.05, 0.03, 0.46, 0);
  }

  // sand and rubbish where the water runs
  const sandGeo = new THREE.PlaneGeometry(1.1, 58);
  for (const sgn of [-1, 1]) {
    const m = new THREE.Mesh(sandGeo, M.sand);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sgn * (ROAD_HALF - 0.2), 0.012, -2);
    world.add(m);
  }

  // something faint at the far end so the alley ends somewhere
  const farLamp = new THREE.PointLight(0xffb070, 5, 12, 1.8);
  farLamp.position.set(0, 3.6, -33);
  world.add(farLamp);
  const farGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb070 }));
  farGlow.position.set(0, 3.6, -33);
  world.add(farGlow);

  // pipes running down the walls
  for (const [px, pz, sgn2] of [[FRONT - 0.08, 1.0, 1], [-(FRONT - 0.08), -12.5, -1], [FRONT - 0.08, -6.2, 1]]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), new THREE.MeshStandardMaterial({ color: 0x3a3a34, roughness: 0.7, metalness: 0.3 }));
    pipe.position.set(px, 2.3, pz);
    world.add(pipe);
    world.add(box(0.1, 0.06, 0.16, M.metalDark, px, 4.5, pz, false));
    dripStain(px + sgn2 * 0.02, 1.6, pz, 0.22, 1.6, sgn2 > 0 ? -Math.PI / 2 : Math.PI / 2);
  }

  // a couple of weak warm pools so it is not one flat darkness
  const poolA = new THREE.PointLight(0xff9a4e, 9, 10, 1.7);
  poolA.position.set(-2.1, 2.2, 7.5);
  world.add(poolA);
  const poolB = new THREE.PointLight(0xffb066, 8, 9, 1.7);
  poolB.position.set(2.2, 2.0, -8.5);
  world.add(poolB);
  const poolC = new THREE.PointLight(0xff8a3a, 7, 8, 1.7);
  poolC.position.set(-2.3, 2.1, -18);
  world.add(poolC);

  buildBars();
}

/* ---------------- houses on the street ---------------- */
const h7 = buildHouse({ id: 'h7', num: '٧', side: 'R', z: 6, mat: M.wallA, h: 2.85 });
const h5 = buildHouse({ id: 'h5', num: '٥', side: 'R', z: -6, mat: M.wallC, h: 2.9 });
const h3 = buildHouse({ id: 'h3', num: '٣', side: 'R', z: -18, mat: M.wallB, h: 2.45 });
const h12 = buildHouse({ id: 'h12', num: '١٢', side: 'L', z: 10, mat: M.wallC, h: 3.1 });
const h9 = buildHouse({ id: 'h9', num: '٩', side: 'L', z: -2, mat: M.wallA, h: 2.8 });
const h14 = buildHouse({ id: 'h14', num: '١٤', side: 'L', z: -14, mat: M.wallB, h: 2.9 });

/* ===== بيت ٧ — الحاج سليمان (مقفول) ===== */
{
  const H = h7;
  const d = addDoor(H, { open: false, locked: true, needsKey: true });
  const ix = (H.xFront + H.xBack) / 2;
  propTable(H.group, ix - 0.3, 0, H.z + 1.3, 1.4, 0.8, 0.8);
  propShelf(H.group, H.xBack + 0.2, H.z - 1.4, Math.PI / 2, 2.0);
  propChair(H.group, ix - 1.0, H.z + 1.3, 1.5, 1.0);
  const dl = new THREE.PointLight(0xffcf9a, 15, 8, 1.5);
  dl.position.set(ix - 0.3, 1.1, H.z + 1.1);
  H.group.add(dl);
  const deskLamp = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.17, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2a26, emissive: 0xffb070, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
  deskLamp.position.set(ix - 0.3, 1.06, H.z + 1.1);
  deskLamp.rotation.x = Math.PI;
  H.group.add(deskLamp);
  addNote(H, ix - 0.3, 0.88, H.z + 1.3, 0, {
    id: 'record', key: true, title: 'دفتر الأسماء',
    text: 'سنة ١٩٦٣ — ................ (مشطوب)\nسنة ١٩٨١ — سعاد إبراهيم\nسنة ١٩٩٩ — محمود فتحي\nسنة ٢٠١٧ — نادية سليم\nسنة ٢٠٢٥ — هدى مصطفى\n\nكل جيل اسم. مكتوب فوق: "اللي بيتدفع مش بيموت. اللي بيتدفع بيسافر."',
  });
  // a name struck out so hard the paper tore
  const tornTex = makeTex(128, (g, s) => {
    g.fillStyle = '#b8b09c'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#221e18'; g.lineWidth = 2;
    for (let i = 0; i < 22; i++) { g.beginPath(); g.moveTo(6 + Math.random() * 20, 10 + Math.random() * 26); g.lineTo(40 + Math.random() * 60, 12 + Math.random() * 24); g.stroke(); }
    grain(g, s, 1200, 0.25);
  }, 1, 1);
  const torn = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.16), new THREE.MeshStandardMaterial({ map: tornTex, roughness: 1 }));
  torn.position.set(ix + 0.5, 0.86, H.z + 1.5);
  torn.rotation.x = -Math.PI / 2;
  H.group.add(torn);
}

/* ===== بيت ١٢ — أم سعاد ===== */
{
  const H = h12;
  addDoor(H, { open: false });
  const ix = (H.xFront + H.xBack) / 2;
  propBed(H.group, ix - 1.4, H.z - 1.3, Math.PI / 2, 1.05, 1.85);
  propTable(H.group, ix + 1.2, 0, H.z - 1.6, 0.6, 0.5, 0.85);
  const big = propChair(H.group, ix + 1.2, H.z + 0.8, -1.2, 1.5);
  // the cassette player, still warm
  const player = box(0.34, 0.12, 0.22, new THREE.MeshStandardMaterial({ color: 0x1d1d1a, roughness: 0.8 }), ix + 1.2, 0.92, H.z - 1.6);
  H.group.add(player);
  const redLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3a1a }));
  redLed.position.set(ix + 1.32, 0.96, H.z - 1.52);
  H.group.add(redLed);
  const pl = new THREE.PointLight(0xff5a2a, 0.6, 1.4, 2);
  pl.position.set(ix + 1.32, 0.96, H.z - 1.5);
  H.group.add(pl);
  const ll = new THREE.PointLight(0xffb066, 9, 8, 1.6);
  ll.position.set(ix - 0.6, 2.1, H.z + 0.6);
  H.group.add(ll);
  addNote(H, ix + 1.2, 0.98, H.z - 1.6, 0, {
    id: 'tape', key: true, title: 'شريط كاسيت',
    text: 'صوت جدي، بيسعل قبل ما يتكلم:\n"أول مرة دفعنا اسم. كنا لسه صغيرين. البنت اللي كانت بتشتغل عند سيد الحارة... اسمها كان سُـ..."\n\nالشريط بيقطع هنا. وبعدين مفيش غير صوت ماية.\n\nوعلى علبة الشريط، بخط هدى: \"صوت عم رجب. ١٤ / ٣\".',
  });
  addNote(H, ix - 0.2, 1.35, H.z0 + 0.18, 0, {
    id: 'suad', title: 'ورقة على الحيطة',
    text: 'أنا مش هقفل الباب بالليل. لو قفلته، بتفضل تخبط.\nوأنا عارفة مين اللي بيخبط، ومش هقول لحد.',
  });
  wrongShadow(1.15, 1.95, H.xBack - 0.55, 1.05, H.z - 2.1, -Math.PI / 2, 0.5);
}

/* ===== بيت ٥ — فاضي (بيتعلم منه) ===== */
{
  const H = h5;
  addDoor(H, { open: true });
  const ix = (H.xFront + H.xBack) / 2;
  propBoxes(H.group, ix + 0.6, H.z + 1.2, 3);
  addNote(H, H.xBack - 0.2, 1.5, H.z - 1.6, Math.PI / 2, {
    id: 'empty5', title: 'ورقة على الحيطة',
    text: 'البيت فاضي من سنين. اللي يسكن فيه بيمشي في نفس الشهر.\nبيقولوا سافر. كلهم بيسافروا في نفس الشهر.',
  });
  const l = new THREE.PointLight(0x9fb0c0, 3.0, 6, 1.7);
  l.position.set(ix, 2.2, H.z);
  H.group.add(l);
}

/* ===== بيت ٣ — فاضي (حكاية صغيرة) ===== */
{
  const H = h3;
  addDoor(H, { open: false });
  const ix = (H.xFront + H.xBack) / 2;
  propChair(H.group, ix + 1.0, H.z + 0.9, -1.1, 1.0);
  propTable(H.group, ix - 0.4, 0, H.z - 1.2, 0.9, 0.6, 0.7);
  addNote(H, ix - 0.4, 0.78, H.z - 1.2, 0, {
    id: 'story3', title: 'ورقة على الترابيزة',
    text: 'الماية اللي تحت البلاط سمعتها أول مرة وأنا عندي سبع سنين.\nأبويا قالي دي مواسير. بعدها بشهر، بنت الجيران سافرت.\nمحدش قال رايحة فين.',
  });
  const ll = new THREE.PointLight(0xffb066, 4.0, 6, 1.8);
  ll.position.set(ix, 2.2, H.z);
  H.group.add(ll);
}

/* ===== بيت ٩ — المفتاح ===== */
{
  const H = h9;
  addDoor(H, { open: true });
  const ix = (H.xFront + H.xBack) / 2;
  propShelf(H.group, H.xBack + 0.2, H.z - 1.0, Math.PI / 2, 1.6);
  propChair(H.group, ix + 1.2, H.z + 1.0, 0.6, 1.0);
  const key = new THREE.Group();
  key.position.set(H.xBack - 0.2, 1.35, H.z + 0.6);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 12), M.metal);
  key.add(ring);
  key.add(box(0.012, 0.1, 0.03, M.metal, 0, -0.07, 0, false));
  const tag = box(0.055, 0.02, 0.085, M.woodOld, 0.07, -0.05, 0, false);
  key.add(tag);
  H.group.add(key);
  interactables.push({ kind: 'note', mesh: ring, houseId: H.id, data: { id: 'key', key: true, title: 'مفتاح على الحيطة', text: 'مفتاح قديم معلق على مسمار، ومعلق معاه لوح خشب مكتوب عليه: ٧.\nالبيت اللي بابه مقفول من سنين.' } });
  const l = new THREE.PointLight(0xffc98a, 4.0, 6, 1.8);
  l.position.set(ix, 2.1, H.z);
  H.group.add(l);
}

/* ===== بيت ١٤ — الباب اللي مش بيتفتح ===== */
{
  const H = h14;
  addDoor(H, { open: false, locked: true });
  const pin = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.22), M.paper);
  pin.position.set(H.xFront + 0.06, 1.45, H.z + 0.1);
  pin.rotation.y = Math.PI / 2;
  world.add(pin);
  interactables.push({ kind: 'note', mesh: pin, houseId: H.id, data: { id: 'story14', title: 'ورقة على الباب', text: 'متخبطش.\nالباب ده مش هيفتح. اللي جرب قبلك سمع نفس الخبط اللي انت سمعته.\nبس هو سمع كمان صوت ماية.' } });
}


/* ---------------- interiors: the three houses that matter ---------------- */
function interiorDetail() {
  /* --- shared textures --- */
  const rugTex = makeTex(256, (g, s) => {
    g.fillStyle = '#4a2a22'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#7d5a3a'; g.lineWidth = 3;
    for (let i = 0; i < 5; i++) { g.strokeRect(18 + i * 6, 18 + i * 6, s - 36 - i * 12, s - 36 - i * 12); }
    g.fillStyle = '#2b1a14';
    for (let i = 0; i < 40; i++) g.fillRect(Math.random() * s, Math.random() * s, 6, 3);
    blotches(g, s, 10, '20,14,10', 30, 0.5);
    grain(g, s, 2400, 0.12);
  }, 1, 1);
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 });
  const clockTex = makeTex(128, (g, s) => {
    g.fillStyle = '#c9c1ac'; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 3, 0, 7); g.fill();
    g.strokeStyle = '#241f18'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = '#1a1610'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * (s * 0.36), s / 2 + Math.sin(a) * (s * 0.36));
      g.lineTo(s / 2 + Math.cos(a) * (s * 0.44), s / 2 + Math.sin(a) * (s * 0.44)); g.stroke();
    }
    // stopped at ten past three, in every house
    g.lineWidth = 5; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + s * 0.05, s / 2 - s * 0.28); g.stroke();
    g.lineWidth = 3.5; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + s * 0.3, s / 2 + s * 0.06); g.stroke();
    grain(g, s, 1200, 0.3);
  }, 1, 1);
  const mirrorTex = makeTex(128, (g, s) => {
    const grd = g.createLinearGradient(0, 0, s, s);
    grd.addColorStop(0, '#20262a'); grd.addColorStop(0.5, '#3a4038'); grd.addColorStop(1, '#12161a');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    // the room in the glass, and someone standing in it
    g.fillStyle = 'rgba(8,10,10,.75)';
    g.fillRect(0, s * 0.62, s, s * 0.38);
    g.fillStyle = 'rgba(6,8,8,.85)';
    g.beginPath(); g.arc(s * 0.62, s * 0.34, s * 0.075, 0, 7); g.fill();
    g.fillRect(s * 0.56, s * 0.4, s * 0.12, s * 0.34);
    blotches(g, s, 12, '70,80,80', 22, 0.25);
  }, 1, 1);
  const mirrorMat = new THREE.MeshStandardMaterial({ map: mirrorTex, roughness: 0.25, metalness: 0.5 });
  const bookMat = new THREE.MeshStandardMaterial({ color: 0x5a2a22, roughness: 0.9 });
  const bookMat2 = new THREE.MeshStandardMaterial({ color: 0x243a2e, roughness: 0.9 });

  const rug = (g, x, z, w, d, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), rugMat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = ry || 0;
    m.position.set(x, 0.012, z);
    g.add(m);
  };
  const wardrobe = (g, x, z, ry, h2) => {
    const HH = h2 || 1.95;
    const w2 = new THREE.Group(); w2.position.set(x, 0, z); w2.rotation.y = ry || 0;
    // carcass: back, two sides, a top rail, a plinth, and a gap under the doors
    w2.add(box(1.0, HH, 0.04, M.wood, 0, HH / 2, -0.26));
    for (const ox of [-0.48, 0.48]) w2.add(box(0.05, HH, 0.52, M.wood, ox, HH / 2, 0));
    w2.add(box(1.0, 0.06, 0.52, M.wood, 0, HH - 0.03, 0));
    w2.add(box(1.0, 0.14, 0.5, M.wood, 0, 0.07, 0));
    w2.add(box(0.96, 0.05, 0.44, M.woodOld, 0, HH * 0.62, 0, false)); // the shelf inside
    // two doors, shut, with a dark gap under them and a gap between them
    for (const ox of [-0.245, 0.245]) w2.add(box(0.46, HH - 0.3, 0.03, M.woodOld, ox, 0.14 + (HH - 0.3) / 2 + 0.02, 0.27));
    const d2 = box(0.46, HH - 0.3, 0.03, M.woodOld, 0.52, 0.14 + (HH - 0.3) / 2 + 0.02, 0.42);
    d2.rotation.y = 0.55; w2.add(d2);
    g.add(w2);
    collider(x - 0.55, x + 0.55, z - 0.35, z + 0.35);
  };
  const clock = (g, x, y, z, ry) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.8 }));
    c.position.set(x, y, z); c.rotation.y = ry;
    g.add(c);
  };
  const mirror = (g, x, y, z, ry) => {
    g.add(box(0.5, 0.72, 0.03, M.wood, x, y, z));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.64), mirrorMat);
    m.position.set(x + Math.sin(ry) * 0.02, y, z + Math.cos(ry) * 0.02);
    m.rotation.y = ry;
    g.add(m);
  };
  const bulbOnWire = (g, x, z, len, warm) => {
    g.add(box(0.012, len, 0.012, M.black, x, 2.9 - len / 2, z, false));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: warm ? 0xffb060 : 0xffd8a0, emissiveIntensity: 1.5 }));
    b.position.set(x, 2.9 - len, z);
    g.add(b);
    const l = new THREE.PointLight(warm ? 0xffb066 : 0xffd0a0, 7, 7, 1.7);
    l.position.set(x, 2.9 - len, z);
    g.add(l);
  };
  const shoes = (g, x, z, ry) => {
    for (const o of [-0.09, 0.09]) {
      const sh = box(0.1, 0.07, 0.26, new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 }), x + Math.cos(ry) * o, 0.035, z + Math.sin(ry) * o, false);
      sh.rotation.y = ry; g.add(sh);
    }
  };
  const books = (g, x, y, z, n, ry) => {
    for (let i = 0; i < n; i++) {
      const b = box(0.04, 0.22 + Math.random() * 0.06, 0.16, i % 2 ? bookMat : bookMat2, x + Math.cos(ry) * (i * 0.045), y + 0.11, z + Math.sin(ry) * (i * 0.045));
      b.rotation.y = ry; g.add(b);
    }
  };
  const glass = (g, x, y, z) => {
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.026, 0.09, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a7a52, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    gl.position.set(x, y + 0.045, z); g.add(gl);
  };

  /* ===== بيت ١٢ — أم سعاد: she sits and listens ===== */
  {
    const H = h12, ix = (H.xFront + H.xBack) / 2, iz = H.z;
    rug(H.group, ix, iz + 0.4, 2.4, 2.0, 0.1);
    // a sofa against the back wall, sagging in the middle
    const sofa = new THREE.Group(); sofa.position.set(H.xBack + 0.55, 0, iz + 1.4); sofa.rotation.y = Math.PI / 2;
    const fab = new THREE.MeshStandardMaterial({ color: 0x3a3026, roughness: 1 });
    const fab2 = new THREE.MeshStandardMaterial({ color: 0x453728, roughness: 1 });
    const fab3 = new THREE.MeshStandardMaterial({ color: 0x2f2820, roughness: 1 });
    // base, seat cushions, back cushions, arms, and legs you can see under it
    sofa.add(box(1.7, 0.26, 0.78, fab, 0, 0.22, 0));
    for (const ox of [-0.42, 0.42]) sofa.add(box(0.78, 0.16, 0.66, fab2, ox, 0.42, 0.02));
    for (const ox of [-0.42, 0.42]) { const bc = box(0.76, 0.44, 0.18, fab3, ox, 0.62, -0.26); bc.rotation.x = -0.12; sofa.add(bc); }
    for (const ox of [-0.87, 0.87]) sofa.add(box(0.14, 0.5, 0.78, fab, ox, 0.4, 0));
    for (const [lx, lz] of [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.3], [0.75, 0.3]]) sofa.add(box(0.06, 0.12, 0.06, M.wood, lx, 0.06, lz));
    H.group.add(sofa);
    collider(H.xBack + 0.2, H.xBack + 0.95, iz + 0.5, iz + 2.3);
    clock(H.group, H.xBack + 0.16, 1.9, iz - 1.6, Math.PI / 2);
    // her chair, turned to face the back wall, where she listens at night
    propChair(H.group, ix - 0.4, iz - 2.0, 0, 1.0);
    // tea and the tapes she plays over and over
    glass(H.group, ix + 1.1, 0.86, iz - 1.5);
    glass(H.group, ix + 1.3, 0.86, iz - 1.7);
    for (let i = 0; i < 5; i++) {
      const t = box(0.1, 0.02, 0.065, new THREE.MeshStandardMaterial({ color: 0x141412, roughness: 0.7 }), ix + 0.75 + (i % 2) * 0.12, 0.87, iz - 1.9 + Math.floor(i / 2) * 0.09, false);
      t.rotation.y = Math.random() * 0.4; H.group.add(t);
    }
    // the photo of a girl nobody will name
    H.group.add(box(0.02, 0.38, 0.32, new THREE.MeshStandardMaterial({ color: 0x6a5a42, roughness: 0.85 }), H.xBack + 0.145, 1.55, iz + 0.2, false));
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.32), new THREE.MeshStandardMaterial({ map: figureTex, roughness: 0.9, transparent: true, color: 0xd8cfbc, emissive: 0x141210, emissiveIntensity: 1 }));
    ph.position.set(H.xBack + 0.17, 1.55, iz + 0.2); ph.rotation.y = Math.PI / 2;
    H.group.add(ph);
    bulbOnWire(H.group, ix - 0.9, iz + 0.9, 0.55, true);
    // the door she will not lock, and the chair wedged under the handle
    H.group.add(box(0.06, 0.06, 0.7, M.woodOld, H.xFront - 0.35, 1.0, H.z + 0.1, false));
  }

  /* ===== بيت ٧ — الحاج سليمان: the record of names ===== */
  {
    const H = h7, ix = (H.xFront + H.xBack) / 2, iz = H.z;
    rug(H.group, ix, iz - 0.6, 2.2, 1.8, 0);
    // ledgers on a shelf, on boards that are actually there
    for (const sy of [0.5, 0.95, 1.4]) {
      H.group.add(box(0.3, 0.04, 0.95, M.woodOld, H.xBack - 0.28, sy, iz - 1.55, false));
      H.group.add(box(0.03, 0.06, 0.95, M.wood, H.xBack - 0.13, sy + 0.05, iz - 1.55, false));
    }
    for (const sy of [0.5, 0.95]) for (const sx of [-0.3, 0.3]) H.group.add(box(0.05, 0.5, 0.05, M.wood, H.xBack - 0.4, sy + 0.25, iz - 1.55 + sx));
    for (let i = 0; i < 9; i++) books(H.group, H.xBack - 0.36, 0.54 + Math.floor(i / 3) * 0.45, iz - 1.95 + (i % 3) * 0.28, 4, Math.PI / 2);
    // a filing cabinet, one drawer out
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x2c302c, roughness: 0.7, metalness: 0.3 });
    H.group.add(box(0.5, 1.1, 0.7, cabMat, H.xBack - 0.4, 0.55, iz + 1.9));
    for (let d = 0; d < 3; d++) {
      H.group.add(box(0.03, 0.28, 0.6, new THREE.MeshStandardMaterial({ color: 0x333833, roughness: 0.6, metalness: 0.4 }), H.xBack - 0.665, 0.24 + d * 0.32, iz + 1.9, false));
      H.group.add(box(0.02, 0.02, 0.16, M.metal, H.xBack - 0.685, 0.24 + d * 0.32, iz + 1.9, false));
    }
    // the drawer that is pulled out, and the papers in it
    H.group.add(box(0.42, 0.2, 0.46, cabMat, H.xBack - 0.78, 0.86, iz + 1.9, false));
    H.group.add(box(0.36, 0.05, 0.4, M.paper, H.xBack - 0.78, 0.97, iz + 1.9, false));
    collider(H.xBack - 0.8, H.xBack - 0.1, iz + 1.5, iz + 2.3);
    // the wall of everyone who went before, small and unframed
    for (let i = 0; i < 7; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.16), new THREE.MeshStandardMaterial({ map: figureTex, roughness: 0.9, transparent: true, color: 0xd8cfbc, emissive: 0x141210, emissiveIntensity: 1 }));
      H.group.add(box(0.02, 0.19, 0.16, new THREE.MeshStandardMaterial({ color: 0x6a5a42, roughness: 0.85 }), H.xBack - 0.145, 1.35 + (i % 3) * 0.26, iz - 0.9 + Math.floor(i / 3) * 0.3 + (i % 2) * 0.1, false));
      p.position.set(H.xBack - 0.17, 1.35 + (i % 3) * 0.26, iz - 0.9 + Math.floor(i / 3) * 0.3 + (i % 2) * 0.1);
      p.rotation.y = -Math.PI / 2;
      p.rotation.z = (Math.random() - 0.5) * 0.12;
      H.group.add(p);
    }
    clock(H.group, H.xBack - 0.16, 2.0, iz + 0.6, -Math.PI / 2);
    bulbOnWire(H.group, ix + 0.5, iz + 0.2, 0.7, false);
    shoes(H.group, H.xFront - 0.6, iz - 0.5, Math.PI / 2);
  }

  /* ===== بيته — أوضة هدى ===== */
  {
    const g = world;
    wardrobe(g, -1.95, 26.2, Math.PI / 2, 1.9);
    rug(g, 0.1, 27.6, 1.9, 2.4, 0);
    mirror(g, 2.05, 1.45, 27.2, -Math.PI / 2);
    shoes(g, 0.55, 24.7, 0.4);
    books(g, 1.1, 0.75, 29.2, 4, 0);
    // her school bag, still by the bed
    g.add(box(0.3, 0.34, 0.14, new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 1 }), -0.55, 0.17, 29.1));
  }

  /* ===== the other houses: something small in each ===== */
  {
    const H5 = h5, i5 = (H5.xFront + H5.xBack) / 2;
    bulbOnWire(H5.group, i5, H5.z + 1.6, 0.9, false);
    shoes(H5.group, H5.xFront - 0.5, H5.z - 1.6, 0);
    const H3 = h3, i3 = (H3.xFront + H3.xBack) / 2;
    rug(H3.group, i3, H3.z + 0.3, 1.6, 1.4, 0.2);
    glass(H3.group, i3 - 0.3, 0.7, H3.z - 1.2);
    clock(H3.group, H3.xBack + 0.16, 1.7, H3.z + 0.8, -Math.PI / 2);
  }
}
interiorDetail();

/* painted lower band, skirting, cornice, corner stains, door frames — a room, not a box */
function dressRooms() {
  const T = 0.28;
  const bandA = new THREE.MeshStandardMaterial({ color: 0x2f3a33, roughness: 1 });
  const bandB = new THREE.MeshStandardMaterial({ color: 0x3b332a, roughness: 1 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x1b1814, roughness: 0.9 });
  const cornMat = new THREE.MeshStandardMaterial({ color: 0x232019, roughness: 1 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2119, roughness: 0.9 });
  let n = 0;
  for (const id of Object.keys(houses)) {
    const H = houses[id];
    const g = H.group;
    const sgn = H.sgn;
    const xa = Math.min(H.xFront, H.xBack) + T / 2, xb = Math.max(H.xFront, H.xBack) - T / 2;
    const za = H.z0 + T, zb = H.z1 - T;
    const wZ = zb - za, wX = xb - xa;
    const cx = (xa + xb) / 2, cz = (za + zb) / 2;
    const band = (n++ % 2) ? bandA : bandB;
    const backX = sgn > 0 ? xb - 0.012 : xa + 0.012;
    const frontX = sgn > 0 ? xa + 0.012 : xb - 0.012;
    const inX = -sgn;                       // +1 means inward is +x
    const face = (w, h, mat, x, y, z, ry) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
    };
    // back wall
    face(wZ, 1.15, band, backX, 0.575, cz, inX > 0 ? Math.PI / 2 : -Math.PI / 2);
    g.add(box(0.035, 0.12, wZ, skirtMat, backX + inX * 0.015, 0.06, cz, false));
    g.add(box(0.07, 0.07, wZ, cornMat, backX + inX * 0.03, H.h - 0.045, cz, false));
    // front wall, in two pieces either side of the doorway
    const dz0 = H.z - 0.625, dz1 = H.z + 0.625;
    if (dz0 - za > 0.05) {
      face(dz0 - za, 1.15, band, frontX, 0.475, (za + dz0) / 2, inX > 0 ? -Math.PI / 2 : Math.PI / 2);
      g.add(box(0.035, 0.12, dz0 - za, skirtMat, frontX - inX * 0.015, 0.06, (za + dz0) / 2, false));
    }
    if (zb - dz1 > 0.05) {
      face(zb - dz1, 1.15, band, frontX, 0.475, (dz1 + zb) / 2, inX > 0 ? -Math.PI / 2 : Math.PI / 2);
      g.add(box(0.035, 0.12, zb - dz1, skirtMat, frontX - inX * 0.015, 0.06, (dz1 + zb) / 2, false));
    }
    g.add(box(0.07, 0.07, wZ, cornMat, frontX - inX * 0.03, H.h - 0.045, cz, false));
    // side walls
    face(wX, 1.15, band, cx, 0.575, za + 0.012, 0);
    g.add(box(wX, 0.12, 0.035, skirtMat, cx, 0.06, za + 0.03, false));
    g.add(box(wX, 0.07, 0.07, cornMat, cx, H.h - 0.045, za + 0.035, false));
    face(wX, 1.15, band, cx, 0.575, zb - 0.012, Math.PI);
    g.add(box(wX, 0.12, 0.035, skirtMat, cx, 0.06, zb - 0.03, false));
    g.add(box(wX, 0.07, 0.07, cornMat, cx, H.h - 0.045, zb - 0.035, false));
    // a chair rail where the paint stops
    g.add(box(0.05, 0.045, wZ, frameMat, backX + inX * 0.025, 1.16, cz, false));
    g.add(box(wX, 0.045, 0.05, frameMat, cx, 1.16, za + 0.025, false));
    g.add(box(wX, 0.045, 0.05, frameMat, cx, 1.16, zb - 0.025, false));
    // stains running down from the corners
    dripStain(backX + inX * 0.02, 1.9, za + 0.4, 0.5, 2.2, inX > 0 ? Math.PI / 2 : -Math.PI / 2, stainMatIn);
    dripStain(backX + inX * 0.02, 1.9, zb - 0.5, 0.4, 1.9, inX > 0 ? Math.PI / 2 : -Math.PI / 2, stainMatIn);
    dripStain(cx + wX * 0.3, 1.85, za + 0.02, 0.45, 2.0, 0, stainMatIn);
    // a door frame with a lintel, so the doorway is built, not a hole
    for (const jz of [dz0 - 0.03, dz1 + 0.03])
      g.add(box(0.09, 2.2, 0.07, frameMat, H.xFront + (sgn > 0 ? -0.02 : 0.02), 1.1, jz));
    g.add(box(0.09, 0.1, 1.42, frameMat, H.xFront + (sgn > 0 ? -0.02 : 0.02), 2.24, H.z, false));
  }
}
dressRooms();

/* every bare point light gets a fixture, so no light floats in the dark */
function dressLights() {
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xffb877, emissiveIntensity: 1.6 });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x1b1b16, roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide });
  const seen = new Set();
  for (const id of Object.keys(houses)) {
    const H = houses[id];
    const lights = [];
    H.group.traverse(o => { if (o.isPointLight) lights.push(o); });
    for (const L of lights) {
      const key = `${L.position.x.toFixed(2)},${L.position.y.toFixed(2)},${L.position.z.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // is there already something solid within a hand's width of it?
      let dressed = false;
      H.group.traverse(o => {
        if (dressed || !o.isMesh || o.isPointLight) return;
        const dx = o.position.x - L.position.x, dy = o.position.y - L.position.y, dz = o.position.z - L.position.z;
        if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.3 && Math.abs(dz) < 0.25) dressed = true;
      });
      if (dressed) continue;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), bulbMat);
      bulb.position.copy(L.position);
      H.group.add(bulb);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 10, 1, true), shadeMat);
      shade.position.set(L.position.x, L.position.y + 0.1, L.position.z);
      H.group.add(shade);
      // and a wire up to the ceiling
      const up = Math.max(0.1, H.h - L.position.y - 0.05);
      H.group.add(box(0.012, up, 0.012, M.black, L.position.x, L.position.y + up / 2 + 0.05, L.position.z, false));
    }
  }
}
dressLights();

alleyDetail();

/* ---------------- blank facades between houses ---------------- */
function fillWall(side, z0, z1) {
  const sgn = side === 'R' ? 1 : -1;
  const w = z1 - z0;
  if (w <= 0.1) return;
  world.add(box(0.5, 9, w, M.wallB, sgn * (FRONT + 0.25), 4.5, (z0 + z1) / 2, false));
  collider(sgn * FRONT - 0.3, sgn * FRONT + 0.3, z0, z1);
}
fillWall('R', -36, SQ.z0); fillWall('R', -14.5, -9.5); fillWall('R', 9.5, 24);
fillWall('L', -36, SQ.z0); fillWall('L', -10.5, -5.5); fillWall('L', 1.5, 6.5); fillWall('L', 13.5, 24);

/* ---------------- the square around the well ---------------- */
{
  const T = 0.5;
  const wallAt = (x0, x1, z0, z1, h = 9) => {
    world.add(box(Math.max(T, x1 - x0), h, Math.max(T, z1 - z0), M.wallB, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, false));
    collider(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1));
  };
  // floor of the square, the same worn tile as the alley, with a ring gutter round the well
  world.add(plane(SQ.x * 2 - 0.3, SQ.z1 - SQ.z0, M.tile, 0, 0.0012, (SQ.z0 + SQ.z1) / 2, -Math.PI / 2));
  for (let i = 0; i < 10; i++) {
    const w = 0.9 + Math.random() * 2.6, l = 1.0 + Math.random() * 3.0;
    world.add(plane(w, l, patchMat, (Math.random() - 0.5) * (SQ.x * 1.7), 0.0038, SQ.z0 + 1.5 + Math.random() * (SQ.z1 - SQ.z0 - 3), -Math.PI / 2));
  }
  // south side, with the alley mouth left open
  wallAt(2.6, SQ.x + T, SQ.z0 - T, SQ.z0);
  wallAt(-SQ.x - T, -2.6, SQ.z0 - T, SQ.z0);
  // east wall: broken by a house, so only the stubs are built
  wallAt(SQ.x, SQ.x + T, SQ.z0 - T, -30);
  wallAt(SQ.x, SQ.x + T, -23, -21.5);
  // west wall: the same, with its own house
  wallAt(-SQ.x - T, -SQ.x, SQ.z0 - T, -28.5);
  wallAt(-SQ.x - T, -SQ.x, -21.5, -17.5);
  // the two returns that carry the eye from the wide square back into the narrow alley
  wallAt(2.6, SQ.x + T, -22.0, -21.5);
  wallAt(-SQ.x - T, -2.6, -18.0, -17.5);
  // corner piers, so the turns read as built, not as gaps
  for (const [px2, pz] of [[SQ.x + 0.15, SQ.z0 - 0.15], [-SQ.x - 0.15, SQ.z0 - 0.15], [SQ.x + 0.15, -21.65], [-SQ.x - 0.15, -17.65]]) {
    world.add(box(0.85, 9.4, 0.85, M.wallA, px2, 4.7, pz, false));
    collider(px2 - 0.45, px2 + 0.45, pz - 0.45, pz + 0.45);
  }
  // two houses facing into the square, each from a different year
  const sqE = buildHouse({ id: 'h1', num: '١', side: 'R', z: -26.5, w: 7, d: 6, h: 3.35, mat: M.wallA, front: SQ.x });
  const sqW = buildHouse({ id: 'h16', num: '١٦', side: 'L', z: -25, w: 7, d: 5.5, h: 2.55, mat: M.wallC, front: SQ.x });
  addDoor(sqE, { open: false });
  addDoor(sqW, { open: false, locked: true });
  const lE = new THREE.PointLight(0xffb877, 5, 7, 1.8);
  lE.position.set(SQ.x - 0.9, 2.3, -26.5);
  sqE.group.add(lE);
  const lW = new THREE.PointLight(0x9fb0c0, 3, 6, 1.9);
  lW.position.set(-SQ.x + 0.9, 2.1, -25);
  sqW.group.add(lW);
  // two lamps on posts, so the square is a room and not a hole in the light
  const lampPost = (x, z, col, inten, dist) => {
    world.add(box(0.13, 3.3, 0.13, M.metalDark, x, 1.65, z, false));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe6c0, emissive: 0xffb066, emissiveIntensity: 2.6 }));
    head.position.set(x, 3.3, z); world.add(head);
    const L = new THREE.PointLight(col, inten, dist, 1.7); L.position.set(x, 3.24, z); world.add(L);
    collider(x - 0.18, x + 0.18, z - 0.18, z + 0.18);
  };
  lampPost(4.9, -22.4, 0xffb877, 7, 12);
  lampPost(-4.9, -28.4, 0xffc48a, 5.5, 10);
}

/* ---------------- the player's own house ---------------- */
const HOME = { x0: -2.2, x1: 2.2, z0: 24, z1: 31, h: 2.9 };
{
  const { x0, x1, z0, z1, h } = HOME;
  const g = new THREE.Group();
  world.add(g);
  g.add(plane(x1 - x0, z1 - z0, M.tile, 0, 0.005, (z0 + z1) / 2, -Math.PI / 2));
  g.add(plane(x1 - x0, z1 - z0, M.concrete, 0, h, (z0 + z1) / 2, Math.PI / 2));
  g.add(box(x1 - x0, h, 0.28, M.wallA, 0, h / 2, z1));           // back
  g.add(box(0.28, h, z1 - z0, M.wallA, x0, h / 2, (z0 + z1) / 2)); // left
  g.add(box(0.28, h, z1 - z0, M.wallA, x1, h / 2, (z0 + z1) / 2)); // right
  collider(x0 - 0.3, x1 + 0.3, z1 - 0.3, z1 + 0.3);
  collider(x0 - 0.3, x0 + 0.1, z0, z1);
  collider(x1 - 0.1, x1 + 0.3, z0, z1);
  // front wall with a doorway at x = 0
  const dw = 1.2;
  g.add(box((x0 * -1) - dw / 2, h, 0.28, M.wallA, (x0 - dw / 2) / 2, h / 2, z0));
  g.add(box(x1 - dw / 2, h, 0.28, M.wallA, (x1 + dw / 2) / 2, h / 2, z0));
  g.add(box(dw, h - 2.15, 0.28, M.wallA, 0, 2.15 + (h - 2.15) / 2, z0));
  collider(x0, -dw / 2, z0 - 0.2, z0 + 0.2);
  collider(dw / 2, x1, z0 - 0.2, z0 + 0.2);

  // the door of his own house
  const pivot = new THREE.Group();
  pivot.position.set(-dw / 2, 0, z0);
  world.add(pivot);
  pivot.add(box(dw - 0.04, 2.13, 0.07, new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.9 }), dw / 2, 1.06, 0));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M.metal);
  knob.position.set(dw - 0.16, 1.02, -0.06);
  pivot.add(knob);
  const col = { x0: -dw / 2, x1: dw / 2, z0: z0 - 0.15, z1: z0 + 0.15 };
  colliders.push(col);
  const homeDoor = { kind: 'door', house: { xFront: 0, z: z0, id: 'home' }, pivot, open: true, t: 1, col, locked: false, openAngle: -1.5, isHome: true };
  pivot.rotation.y = -1.5;
  col.x0 = col.x1 = 9999;
  interactables.push(homeDoor);
  doors.push(homeDoor);

  propBed(g, -1.25, 28.4, Math.PI / 2, 1.0, 2.0);
  propTable(g, 1.3, 0, 29.2, 0.9, 0.55, 0.72);
  propChair(g, 1.3, 28.3, Math.PI, 1.0);
  // هدى's photos, pinned on the wall
  const photoTex2 = makeTex(128, (gg, ss) => {
    const grd = gg.createLinearGradient(0, 0, 0, ss);
    grd.addColorStop(0, '#7a6a4e'); grd.addColorStop(1, '#2a2318');
    gg.fillStyle = grd; gg.fillRect(0, 0, ss, ss);
    gg.fillStyle = 'rgba(24,20,15,.85)';
    gg.beginPath(); gg.arc(ss * 0.5, ss * 0.4, ss * 0.12, 0, 7); gg.fill();
    gg.beginPath(); gg.moveTo(ss * 0.32, ss * 0.98); gg.lineTo(ss * 0.42, ss * 0.56); gg.lineTo(ss * 0.58, ss * 0.56); gg.lineTo(ss * 0.68, ss * 0.98); gg.closePath(); gg.fill();
    // the girl in the background, always the same, always out of focus
    gg.fillStyle = 'rgba(20,16,12,.55)';
    gg.beginPath(); gg.arc(ss * 0.80, ss * 0.46, ss * 0.07, 0, 7); gg.fill();
    gg.fillRect(ss * 0.76, ss * 0.52, ss * 0.09, ss * 0.34);
    grain(gg, ss, 1400, 0.14);
  }, 1, 1);
  const photoMat2 = new THREE.MeshStandardMaterial({ map: photoTex2, roughness: 0.85 });
  [[-0.52, 1.62], [0.0, 1.72], [0.52, 1.60]].forEach(([px, py]) => {
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), photoMat2);
    ph.position.set(px, py, 30.83);
    ph.rotation.y = Math.PI;
    g.add(ph);
  });
  const photoNote = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), photoMat2);
  photoNote.position.set(-0.52, 1.62, 30.80);
  photoNote.rotation.y = Math.PI;
  g.add(photoNote);
  interactables.push({ kind: 'note', mesh: photoNote, houseId: 'home', data: { id: 'heda', key: true, title: 'صور هدى', variant: true,
    text: 'صور هدى من سنة ٢٠١٩ لسنة ٢٠٢٥.\nفي كل صورة، في الخلفية، نفس البنت. واقفة في نفس المكان.\nمش هدى. ومحدش في الحارة عارفها.',
    text2: 'بصيت في الصور تاني.\nفي آخر صورة، البنت اللي في الخلفية لابسة بلوزة المدرسة، وعلى صدرها شريط اسم.\nمكتوب عليه: سُهى عبد الحميد.\n\nنفس الاسم اللي جدي كان بيحاول يقوله في الشريط.' } });
  const l = new THREE.PointLight(0xffb877, 9, 9, 1.5);
  l.position.set(0, 2.5, 27.6);
  g.add(l);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffbb77, emissiveIntensity: 1.6 }));
  bulb.position.set(0, 2.55, 27.6);
  g.add(bulb);
  addNote(null, -1.05, 0.62, 28.05, 0, {
    id: 'huda_measure', title: 'ورقة بخط هدى',
    text: 'ورقة مطوية تحت المخدة، بخط هدى:\n\"علمت على مستوى الماية يوم ١٤ / ٣.\nتلات ليالي ورا بعض رجعت قبل الفجر أتأكد.\nسمعت خبط من تحت. وبعدها الماية نزلت.\nمش بتنشف. في حاجة بتنزلها.\"\n\nوتحت الكلام توقيع: هـ. ونفس التاريخ على حرف البير.',
  });
  // her recorder, on the bed beside the page: press it and her voice comes out
  const recG = new THREE.Group();
  recG.position.set(-1.62, 0.56, 28.78);
  recG.rotation.y = -0.4;
  const recBody = box(0.17, 0.055, 0.11, M.metalDark, 0, 0, 0, false);
  recG.add(recBody);
  const recLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3a1a }));
  recLed.position.set(0.06, 0.032, 0.03);
  recG.add(recLed);
  world.add(recG);
  interactables.push({ kind: 'note', mesh: recBody, houseId: 'home', data: {
    id: 'huda_rec', clip: true, title: 'مسجل هدى',
    text: 'I marked the water level on the 14th of March.\nThree nights running I came back before dawn.\nI heard knocking from below. Then the water dropped.\nIt wasn\'t drying up. Something was pulling it down.\n\nتسجيل هدى. التاريخ على الشريط: ١٤ / ٣.',
  } });
  addNote(null, 1.3, 0.8, 29.2, 0, {
    id: 'n0', title: 'ورقة على الترابيزة',
    text: 'رجعت الحارة بعد سبع سنين.\nأوضة هدى زي ما هي. هدومها، سريرها، صورها.\nكلهم بيقولوا سافرت. محدش بيقول رايحة فين.\n\nوتحت البلاط، في صوت ماية.',
  });
  // the end of the street behind his house
  world.add(box(13.4, 9, 0.6, M.wallB, 0, 4.5, 31.6, false));
  collider(-6.7, 6.7, 31.3, 32.0);
  world.add(box(13.4, 9, 0.6, M.wallB, 0, 4.5, -36.6, false));
  collider(-6.7, 6.7, -36.9, -36.3);
}

/* ---------------- the iron bar, leaning by his own door ---------------- */
const barPick = new THREE.Group();
{
  const iron = new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.6, metalness: 0.6 });
  const shaft = box(0.055, 1.14, 0.055, iron, 0, 0.57, 0, false);
  barPick.add(shaft);
  const hook = box(0.055, 0.2, 0.13, iron, 0, 1.12, 0.04, false);
  hook.rotation.x = -0.6;
  barPick.add(hook);
  const grip = box(0.072, 0.26, 0.072, new THREE.MeshStandardMaterial({ color: 0x231b13, roughness: 1 }), 0, 0.18, 0, false);
  barPick.add(grip);
  barPick.position.set(1.55, 0.02, 24.55);
  barPick.rotation.set(-0.08, 0, 0.17);
  world.add(barPick);
  // the thing you aim at is bigger than the thing you see: a bar is thin on a phone
  const barHit = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.34, 0.44),
    new THREE.MeshBasicMaterial({ visible: false }));
  barHit.position.set(1.55, 0.62, 24.55);
  world.add(barHit);
  interactables.push({ kind: 'item', mesh: barHit, houseId: 'home', data: {
    id: 'bar', title: 'عتلة حديد', act: 'خُد', prompt: 'عتلة',
    text: 'عتلة حديد تقيلة، مسنونة من الطرف، متسندة على حيطة البيت من زمان.\nالحديد ده أقدم من البيت نفسه.',
  } });
}

/* ---------------- the well under the alley ---------------- */
const WELL = { x: 0, z: -25 };
const wellG = new THREE.Group();
wellG.position.set(WELL.x, 0, WELL.z);
world.add(wellG);
// a stone parapet, built up block by block, so it reads as something the town built round the hole
const stoneMats = [M.wallB, M.wallC, M.wallA];
const NB = 16, WR = 1.16;
for (let i = 0; i < NB; i++) {
  const a = (i / NB) * Math.PI * 2;
  const hh = 0.82 + Math.sin(i * 2.7) * 0.06;
  const st = box(0.50, hh, 0.34, stoneMats[i % 3], Math.sin(a) * WR, hh / 2, Math.cos(a) * WR, true);
  st.rotation.y = a;
  wellG.add(st);
}
// coping: a dark ring that caps the parapet
const copeMat = new THREE.MeshStandardMaterial({ color: 0x3b352b, roughness: 0.95 });
const cope = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.11, 8, 26), copeMat);
cope.rotation.x = -Math.PI / 2; cope.position.y = 0.9; cope.castShadow = true; wellG.add(cope);
// a low kerb of stone on the paving, so the ground itself says keep back
const kerb = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.78, 0.09, 26, 1, false), new THREE.MeshStandardMaterial({ color: 0x2c2823, roughness: 1 }));
kerb.position.y = 0.045; kerb.receiveShadow = true; wellG.add(kerb);
// the hole itself
const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const hole = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), holeMat);
hole.rotation.x = -Math.PI / 2;
hole.position.y = 0.72;
wellG.add(hole);
// a wet glint far down in it
const glint = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: 0x1b2a33 }));
glint.rotation.x = -Math.PI / 2;
glint.position.y = -1.2;
wellG.add(glint);
// the iron arch over it, the drum of rope, and the bucket that never came back up
for (const sx of [-1, 1]) wellG.add(box(0.09, 2.05, 0.09, M.metalDark, sx * 1.02, 1.02, 0, true));
wellG.add(box(2.2, 0.09, 0.09, M.metalDark, 0, 2.05, 0, true));
const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 12), M.woodOld);
drum.rotation.z = Math.PI / 2; drum.position.set(0, 1.86, 0); wellG.add(drum);
wellG.add(box(0.025, 1.1, 0.025, M.woodOld, 0.2, 1.28, 0.03, false));
const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 12, 1, true), M.metalDark);
bucket.position.set(0.2, 0.62, 0.03); wellG.add(bucket);
const bucketB = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), M.black);
bucketB.rotation.x = -Math.PI / 2; bucketB.position.set(0.2, 0.48, 0.03); wellG.add(bucketB);
collider(WELL.x - 1.45, WELL.x + 1.45, WELL.z - 1.45, WELL.z + 1.45);
const wellLight = new THREE.PointLight(0x6fa8c0, 2.2, 6, 1.6);
wellLight.position.set(WELL.x, 0.3, WELL.z);
world.add(wellLight);
// a pencil line on the parapet, with a date, and the water now three fingers above it
const markTex = makeTex(96, (g, s) => {
  g.clearRect(0, 0, s, s);
  g.strokeStyle = 'rgba(214,210,198,.8)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(6, s * 0.66); g.lineTo(s - 6, s * 0.63); g.stroke();
  g.fillStyle = 'rgba(214,210,198,.7)'; g.font = '13px sans-serif';
  g.fillText('١٤ / ٣', 8, s * 0.4);
  for (let i = 0; i < 5; i++) { g.fillRect(6 + Math.random() * (s - 14), s * 0.66 + Math.random() * 3, 2, 2); }
}, 1, 1);
const markMat = new THREE.MeshStandardMaterial({ map: markTex, transparent: true, roughness: 1, depthWrite: false });
const wellMark = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), markMat);
wellMark.position.set(0.34, 0.66, -23.8);
world.add(wellMark);
interactables.push({ kind: 'note', mesh: wellMark, houseId: null, data: {
  id: 'well_mark', title: 'علامة على حرف البير',
  text: 'على حرف البير، بخط رصاص، شرطة وتاريخ: ١٤ / ٣.\nوالماية دلوقتي أعلى من الشرطة بتلات صوابع.\n\nاللي عمل الشرطة كان واقف هنا، وقاس، وشاف الماية تنزل. ووقف يرسم بدل ما يمشي.',
} });

/* ---------------- the thing at the end of the street ---------------- */
const ghost = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.0), figureMat.clone());
ghost.visible = false;
world.add(ghost);
const ghostState = { active: false, timer: 0, seenTimer: 0, kind: 'idle' };

function showGhost(x, z, opacity = 0.9) {
  ghost.position.set(x, 1.0, z);
  ghost.material.opacity = opacity;
  ghost.visible = true;
  ghostState.active = true;
  ghostState.seenTimer = 0;
  audio.whisper(0.5);
}
function hideGhost() { ghost.visible = false; ghostState.active = false; }

/* ---------------- in-engine cutscenes ---------------- */
const cine = { active: false, shot: 0, t: 0, shots: [], onEnd: null };
const VOICE = ['voice/voice/v1.b64', 'voice/voice/v2.b64', 'voice/voice/v3.b64', 'voice/voice/v4.b64', 'voice/voice/v5.b64'];
const OLDMAN = 'voice/voice/oldman.b64';
const HUDA = 'voice/voice/huda.b64';
let voiceEl = null;
const clipCache = {};

/* the voice files ship as text so they can live in the repo; decoded here once */
async function loadClip(path) {
  if (clipCache[path]) return clipCache[path];
  const r = await fetch(path);
  if (!r.ok) throw new Error('clip ' + r.status);
  const b64 = (await r.text()).replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
  clipCache[path] = url;
  return url;
}
function preloadClips() {
  VOICE.concat([OLDMAN, HUDA]).forEach(p => { loadClip(p).catch(() => {}); });
}
function playClip(path) {
  stopVoice();
  if (audio.muted) return;
  const go = (url) => {
    try {
      voiceEl = new Audio(url);
      voiceEl.volume = 0.95;
      voiceEl.play().catch(() => {});
    } catch (e) {}
  };
  if (clipCache[path]) go(clipCache[path]);
  else loadClip(path).then(go).catch(() => {});
}
function playVoice(i) {
  if (i === undefined || i === null) return;
  playClip(VOICE[i]);
}
function playOldMan() { playClip(OLDMAN); }
function playHuda() { playClip(HUDA); }
function stopVoice() {
  if (voiceEl) { try { voiceEl.pause(); voiceEl.currentTime = 0; } catch (e) {} voiceEl = null; }
}
const elCine = document.getElementById('cine');
const elCineText = document.getElementById('cineText');

function playCine(shots, onEnd) {
  cine.active = true; cine.shot = 0; cine.t = 0; cine.shots = shots; cine.onEnd = onEnd || null;
  paused = true;
  elCine.classList.remove('hidden'); elCine.classList.remove('out');
  el.hud.classList.add('cine');
  setCineText(shots[0] ? shots[0].text : '');
  playVoice(shots[0] ? shots[0].voice : undefined);
  ghost.visible = false;
}
function setCineText(t) {
  if (!t) { elCineText.classList.remove('on'); return; }
  elCineText.innerHTML = t;
  elCineText.classList.add('on');
}
function endCine() {
  cine.active = false;
  el.hud.classList.remove('cine');
  stopVoice();
  setCineText('');
  elCine.classList.add('out');
  setTimeout(() => elCine.classList.add('hidden'), 950);
  paused = false;
  if (cine.onEnd) cine.onEnd();
}
function updateCine(dtT) {
  const sh = cine.shots[cine.shot];
  if (!sh) { endCine(); return; }
  cine.t += dtT;
  const k = Math.min(1, cine.t / sh.dur);
  const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  camera.position.lerpVectors(sh.p0, sh.p1, e);
  const look = sh.l0.clone().lerp(sh.l1, e);
  camera.lookAt(look);
  if (sh.tick) sh.tick(k);
  if (k >= 1) {
    cine.shot++; cine.t = 0;
    const nx = cine.shots[cine.shot];
    if (!nx) { endCine(); return; }
    setCineText(nx.text);
    playVoice(nx.voice);
  }
}

/* the well's own props: rubble that fills it, and a hand */
const rubble = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.18, 20), new THREE.MeshStandardMaterial({ color: 0x1a1814, roughness: 1 }));
rubble.position.set(WELL.x, 1.4, WELL.z);
rubble.visible = false;
world.add(rubble);
const hand = new THREE.Group();
{
  const skin = new THREE.MeshStandardMaterial({ color: 0x6d6558, roughness: 0.9 });
  const palm = box(0.16, 0.2, 0.06, skin, 0, 0, 0, false);
  hand.add(palm);
  for (let i = 0; i < 4; i++) hand.add(box(0.03, 0.14, 0.03, skin, -0.055 + i * 0.037, 0.16, 0, false));
  hand.add(box(0.03, 0.1, 0.03, skin, 0.1, 0.05, 0, false));
  hand.position.set(WELL.x, -1.4, WELL.z);
  hand.rotation.z = 0.25;
  hand.visible = false;
  world.add(hand);
}

const P = (x, y, z) => new THREE.Vector3(x, y, z);
const introShots = [
  // — the alley mouth: the car stops, the engine rings a second longer
  {
    dur: 6.0, p0: P(0.55, 1.34, -31.5), p1: P(0.15, 1.30, -29.2),
    l0: P(0, 1.45, 6), l1: P(0, 1.45, 6), text: '',
    tick(k) {
      if (!this._e) { this._e = true; audio.engine(); setTimeout(() => audio.engineStop(), 1300); }
    },
  },
  // — he steps onto the old tiles, and the water starts
  {
    dur: 6.5, p0: P(0, 1.62, -28.5), p1: P(0, 1.60, -22.5),
    l0: P(0, 1.35, -8), l1: P(0, 1.05, -4), text: '',
    tick(k) {
      if (!this._st) { this._st = true; setTimeout(() => audio.step(), 400); setTimeout(() => audio.step(), 900); }
      if (k > 0.28 && !this._w) { this._w = true; audio.drip(1); setTimeout(() => audio.drip(0.8), 700); setTimeout(() => audio.drip(0.6), 1500); }
    },
  },
  // — he looks down: not a drop anywhere, and the sound under one tile
  {
    dur: 5.5, p0: P(0, 1.62, -20.5), p1: P(0, 1.16, -19.0),
    l0: P(0, 0.1, -15), l1: P(0.35, 0.02, -14.2), text: '',
    tick(k) {
      if (k > 0.2 && !this._d2) { this._d2 = true; audio.drip(1.1); setTimeout(() => audio.drip(0.9), 620); setTimeout(() => audio.drip(1.0), 1300); }
    },
  },
  // — at his door, key in hand, and a voice from behind
  {
    dur: 9.6, p0: P(0, 1.56, 22.2), p1: P(0, 1.52, 23.2),
    l0: P(0, 1.42, 24.0), l1: P(0.2, 1.15, 9.0),
    text: '«Huda? Huda left a long time ago, son.<br>Everybody here leaves when their turn comes.»',
    tick(k) {
      if (k > 0.12 && !this._key) { this._key = true; audio.burst({ dur: 0.5, type: 'bandpass', freq: 2600, q: 3, gain: 0.05 }); }
      if (k > 0.06 && !this._ar) { this._ar = true; playOldMan(); }
    },
  },
  // — he turns: nobody, a long shadow on the ground, and the water louder
  {
    dur: 5.0, p0: P(0, 1.58, 21.0), p1: P(0, 1.55, 18.0),
    l0: P(0, 0.9, 14), l1: P(0, 0.15, 11.0), text: '',
    tick(k) {
      if (k > 0.15 && !this._sh) {
        this._sh = true;
        wrongShadow(1.5, 3.6, 0.4, 0.02, 11.0, 0, 0.85);
        audio.drip(1.2); setTimeout(() => audio.drip(1.1), 800);
      }
    },
  },
  // — sixty three: the well, before the houses
  { dur: 6.5, p0: P(0, 1.75, 15), p1: P(0, 1.5, -1), l0: P(0, 1.2, -25), l1: P(0, 0.6, -25), text: '<b>حارة البئر</b>1963. There was a well here before the houses.', voice: 0 },
  {
    dur: 7.0, p0: P(1.2, 3.6, -20), p1: P(0, 4.6, -23.4), l0: P(0, 0.2, -25), l1: P(0, 0.1, -25),
    text: 'They filled it in one night. Stones, then earth.', voice: 1,
    tick(k) {
      rubble.visible = true;
      rubble.position.y = 1.4 - k * 1.25;
      if (k > 0.1 && !this._s) { this._s = true; audio.thump(48, 0.4, 1.4); setTimeout(() => audio.thump(42, 0.3, 1.8), 900); }
    },
  },
  {
    dur: 8.0, p0: P(0.1, 1.2, -22.2), p1: P(0, 0.95, -23.3), l0: P(0, 0.15, -25), l1: P(0, 0.1, -25),
    text: 'Before the clay dried, a hand went into the water.', voice: 2,
    tick(k) {
      hand.visible = true;
      hand.position.y = -1.3 + Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * 1.55;
      if (k > 0.62) hand.position.y = 0.25 - (k - 0.62) * 4.2;
      if (k > 0.05 && !this._w) { this._w = true; audio.drip(0.9); }
    },
  },
  { dur: 4.0, p0: P(0, 1.1, -22.6), p1: P(0, 1.6, -21.5), l0: P(0, 0.1, -25), l1: P(0, 1.0, -25), text: 'Nobody said her name again.', voice: 3 },
];
function playIntro() {
  rubble.visible = false; rubble.position.y = 1.4;
  hand.visible = false; hand.position.y = -1.3;
  lamps.forEach(l => { l.light.intensity = 0.02; l.headMat.emissiveIntensity = 0.05; });
  scene.fog.density = 0.075;
  scene.getObjectByProperty('type', 'AmbientLight').intensity = AMBIENT_FLOOR + 3.8;
  moon.intensity = 4.6;
  playCine(introShots, () => {
    scene.fog.density = 0.032;
    scene.getObjectByProperty('type', 'AmbientLight').intensity = AMBIENT_FLOOR;
    moon.intensity = 1.9;
    lamps.forEach(l => { l.light.intensity = l.base; l.headMat.emissiveIntensity = 1.4; });
    rubble.visible = false; hand.visible = false;
    toast('حارة البئر. البيت الذي خلفك هو بيتك.', 3600);
  });
}

/* ---------------- the ending: two choices ---------------- */
const elChoice = document.getElementById('choice');
function openChoice() {
  wellDone = true;
  paused = true;
  audio.whisper(0); audio.thump(34, 0.45, 3.2);
  playVoice(4);
  elChoice.classList.remove('hidden');
}
function playEnding(kind) {
  elChoice.classList.add('hidden');
  stopVoice();
  clearMonsters();
  const shots = [
    { dur: 5.0, p0: P(0, 1.7, -22.4), p1: P(0, 4.5, -26.5), l0: P(0, 0.2, -25), l1: P(0, 0.1, -25), text: kind === 'say' ? 'قلت اسمها في الحارة.' : 'قلت اسمك.' },
    { dur: 4.0, p0: P(0, 5.2, -27), p1: P(0, 6.2, -31), l0: P(0, 0.2, -25), l1: P(0, 0.2, -25), text: '' },
  ];
  lamps.forEach((l, i) => setTimeout(() => { l.light.intensity = 0.02; l.headMat.emissiveIntensity = 0.02; }, i * 420));
  playCine(shots, () => {
    showEnd(kind === 'say' ? 'سُهى' : 'الاسم اللي تحت',
      kind === 'say'
        ? 'الماية سكتت.\nالخبط على الباب وقف.\nهدى مش هترجع. بس البنت اللي في البير ارتاحت.'
        : 'الصبح لقوا هدى واقفة على باب البيت.\nومحدش في الحارة سأل مين اللي بقى تحت.\nالاسم كان على كل لسان، وبعد شوية نسوه.');
    setTimeout(() => el.endScreen.classList.add('hidden'), 11000);
  });
}
document.getElementById('sayName').addEventListener('click', () => playEnding('say'));
document.getElementById('payName').addEventListener('click', () => playEnding('pay'));

/* ---------------- audio (no music) ---------------- */
const audio = {
  ctx: null, master: null, muted: false,
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    const len = 3 * this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.4; }
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 250; lp.Q.value = 0.7;
    const g = this.ctx.createGain(); g.gain.value = 0.24;
    src.connect(lp); lp.connect(g); g.connect(this.master); src.start();
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  /* water under the ground: it is there before you hear it, and it never stops */
  water: { node: null, src: null },
  startWater() {
    if (!this.ctx || this.water.node) return;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.6;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 460; lp.Q.value = 2.2;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master);
    try { src.start(); } catch (e) { return; }
    this.water.node = g; this.water.src = src; this.water.lp = lp;
  },
  tone: { node: null, src: null, lp: null },
  startTone() {
    if (!this.ctx || this.tone.node) return;
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.9;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(lp); lp.connect(g); g.connect(this.master);
    try { src.start(); } catch (e) { return; }
    this.tone.node = g; this.tone.src = src; this.tone.lp = lp;
  },
  setRoom(v, hz) {
    if (!this.tone.node) return;
    const t = this.ctx.currentTime;
    this.tone.node.gain.setTargetAtTime(Math.max(0, Math.min(0.09, v)), t, 0.6);
    if (hz) this.tone.lp.frequency.setTargetAtTime(hz, t, 0.8);
  },
  setWater(v) {
    if (!this.water.node) return;
    const t = this.ctx.currentTime;
    const g = Math.max(0, Math.min(0.34, v));
    this.water.node.gain.setTargetAtTime(g, t, 0.35);
    this.water.lp.frequency.setTargetAtTime(380 + g * 700, t, 0.5);
  },
  burst({ dur = 0.5, type = 'bandpass', freq = 800, q = 1.2, gain = 0.2, pan = 0, sweepTo = null }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.04, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(f); f.connect(g); g.connect(p); p.connect(this.master); }
    else { s.connect(f); f.connect(g); g.connect(this.master); }
    s.start(t0); s.stop(t0 + dur + 0.02);
  },
  thump(freq = 55, gain = 0.3, dur = 0.28) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.55), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  },
  creak(pan = 0, sc = 1) {
    this.burst({ dur: 1.2 * sc, type: 'bandpass', freq: 480, q: 3.4, gain: 0.15 * sc, pan, sweepTo: 1500 });
    this.thump(72, 0.1, 0.5);
  },
  knock(gain = 1) {
    this.thump(90, 0.22 * gain, 0.16);
    setTimeout(() => this.thump(84, 0.16 * gain, 0.14), 170);
    setTimeout(() => this.thump(88, 0.12 * gain, 0.12), 330);
  },
  step(surface) {
    const pan = (Math.random() - 0.5) * 0.4;
    if (surface === 'stone') this.burst({ dur: 0.1, type: 'bandpass', freq: 1050, q: 1.5, gain: 0.038, pan });
    else if (surface === 'wood') this.burst({ dur: 0.16, type: 'bandpass', freq: 260, q: 1.1, gain: 0.06, pan });
    else this.burst({ dur: 0.14, type: 'lowpass', freq: 380, q: 0.7, gain: 0.055, pan });
  },
  page() { this.burst({ dur: 0.3, type: 'highpass', freq: 2200, q: 0.6, gain: 0.06 }); },
  drip(gain = 0.6) {
    this.thump(1100, 0.03 * gain, 0.09);
    setTimeout(() => this.burst({ dur: 0.5, type: 'bandpass', freq: 1400, q: 6, gain: 0.05 * gain, sweepTo: 700 }), 90);
  },
  engine() {
    if (!this.ctx || this.muted) return;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 44;
    const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 88;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140; lp.Q.value = 1.2;
    const g = this.ctx.createGain(); g.gain.value = 0.0;
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.master);
    g.gain.linearRampToValueAtTime(0.13, this.ctx.currentTime + 0.4);
    o.start(); o2.start();
    this._eng = { o, o2, g };
  },
  engineStop() {
    if (!this._eng || !this.ctx) return;
    const { o, o2, g } = this._eng;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.9);
    setTimeout(() => { try { o.stop(); o2.stop(); } catch (e) {} }, 1100);
    this._eng = null;
  },
  whisper(pan = 0) { this.burst({ dur: 2.2, type: 'bandpass', freq: 900, q: 1.1, gain: 0.05, pan, sweepTo: 400 }); },
};

/* ---------------- ui ---------------- */
const el = {
  act: document.getElementById('act'),
  prompt: document.getElementById('prompt'),
  cross: document.getElementById('cross'),
  hud: document.getElementById('hud'),
  intro: document.getElementById('intro'),
  noteScreen: document.getElementById('noteScreen'),
  noteTitle: document.getElementById('noteTitle'),
  noteBody: document.getElementById('noteBody'),
  noteClose: document.getElementById('noteClose'),
  bookScreen: document.getElementById('bookScreen'),
  bookBody: document.getElementById('bookBody'),
  bookClose: document.getElementById('bookClose'),
  book: document.getElementById('book'),
  endScreen: document.getElementById('endScreen'),
  endTitle: document.getElementById('endTitle'),
  endSub: document.getElementById('endSub'),
  mute: document.getElementById('mute'),
  toast: document.getElementById('toast'),
  joyBase: document.getElementById('joyBase'),
  joyKnob: document.getElementById('joyKnob'),
  gear: document.getElementById('gear'),
  settings: document.getElementById('settings'),
  sens: document.getElementById('sens'),
  sensVal: document.getElementById('sensVal'),
  setClose: document.getElementById('setClose'),
};

let paused = false;
let hasKey = false, hasTape = false, hasRecord = false, fullName = false, wellDone = false;
const bookEntries = [];
let readCount = 0;

let lookSens = 1;
try { const v = parseFloat(localStorage.getItem('street_sens')); if (v > 0) lookSens = v; } catch (e) {}
function applySens() {
  el.sens.value = String(lookSens);
  el.sensVal.textContent = lookSens.toFixed(1) + '×';
}
el.sens.addEventListener('input', () => {
  lookSens = parseFloat(el.sens.value);
  applySens();
  try { localStorage.setItem('street_sens', String(lookSens)); } catch (e) {}
});
el.gear.addEventListener('click', () => { applySens(); el.settings.classList.remove('hidden'); paused = true; });
el.setClose.addEventListener('click', () => { el.settings.classList.add('hidden'); paused = false; });

function toast(text, ms) {
  el.toast.textContent = text;
  el.toast.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.toast.classList.remove('on'), ms || 2600);
}
function showNote(title, text) {
  el.noteTitle.textContent = title;
  el.noteBody.textContent = text;
  el.noteScreen.classList.remove('hidden');
  paused = true;
}
el.noteClose.addEventListener('click', () => { el.noteScreen.classList.add('hidden'); paused = false; });
el.bookClose.addEventListener('click', () => { el.bookScreen.classList.add('hidden'); paused = false; });
el.book.addEventListener('click', () => {
  if (!bookEntries.length) { toast('الدفتر فارغ'); return; }
  el.bookBody.textContent = '';
  bookEntries.forEach(e => {
    const t = document.createElement('div');
    t.className = 'noteTitle'; t.textContent = e.title;
    const b = document.createElement('div');
    b.className = 'noteBody'; b.textContent = e.text;
    b.style.marginBottom = '18px';
    el.bookBody.appendChild(t); el.bookBody.appendChild(b);
  });
  el.bookScreen.classList.remove('hidden');
  paused = true;
});
function showEnd(title, sub) {
  el.endTitle.textContent = title;
  el.endSub.textContent = sub;
  el.endScreen.classList.remove('hidden');
}

function checkProgress() {
  if (fullName) return;
  if (readCount === 2) { showGhost(player.pos.x + 2.2, player.pos.z - 12, 0.55); audio.whisper(-0.4); }
  if (readCount === 4) { audio.knock(0.7); setTimeout(() => audio.knock(0.5), 1400); }
  if (readCount === 5) { showGhost(player.pos.x - 3.0, player.pos.z - 7, 0.7); audio.whisper(0.5); }
  if (readCount === 7) { showGhost(player.pos.x, player.pos.z - 4.5, 0.85); audio.thump(40, 0.3, 1.2); }
}

/* ---------------- lights ---------------- */
scene.add(new THREE.AmbientLight(0x33445a, AMBIENT_FLOOR));
const moon = new THREE.DirectionalLight(0x7d9bc4, 1.9);
moon.position.set(-10, 16, -12);
scene.add(moon);
const bounce = new THREE.PointLight(0x6d8399, 3.2, 4.0, 1.8);
scene.add(bounce);
const strayLight = new THREE.PointLight(0xffb070, 14, 11, 1.5);
strayLight.position.set(-1.4, 0.35, -9.5);
scene.add(strayLight);

/* ---------------- pickables ---------------- */
const pickables = [];
interactables.forEach(it => {
  if (it.kind === 'door') {
    it.pivot.traverse(n => { if (n.isMesh) { n.userData.ref = it; pickables.push(n); } });
  } else if (it.mesh) {
    it.mesh.userData.ref = it;
    pickables.push(it.mesh);
  }
});

function panOf(p) {
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const v = new THREE.Vector3().copy(p).sub(camera.position).normalize();
  return Math.max(-1, Math.min(1, v.dot(right) * 1.4));
}

const ray = new THREE.Raycaster();
let target = null;

function updateTarget() {
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  ray.far = 3.1;
  const hits = ray.intersectObjects(pickables, false);
  const h = hits.find(x => x.distance < 3.0);
  const it = h ? h.object.userData.ref : null;
  if (it !== target) {
    target = it;
    el.cross.classList.toggle('on', !!it);
    el.act.classList.toggle('on', !!it);
    el.prompt.classList.toggle('on', !!it);
    if (it) {
      if (it.kind === 'door') {
        el.act.textContent = it.locked ? 'مقفول' : (it.open ? 'اقفل' : 'افتح');
        el.prompt.textContent = it.locked ? 'الباب مقفول' : (it.open ? '' : 'باب');
      } else {
        el.act.textContent = (it.data && it.data.act) ? it.data.act : 'اقرأ';
        el.prompt.textContent = (it.data && it.data.prompt) ? it.data.prompt : 'ورقة';
      }
    } else {
      // nothing in reach: no stale word left on the button
      el.act.textContent = '';
      el.prompt.textContent = '';
    }
  }
}

/* ---------------- controls ---------------- */
const look = { id: null, x: 0, y: 0 };
const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
const keys = {};
const R_JOY = 48;
const DEAD = 0.12;
const BASE_LOOK = 0.0034;     // radians per pixel at 1.0x

window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

const LEFT_ZONE = 0.44;       // share of the width that belongs to the thumbstick

function startJoy(e) {
  joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.dx = 0; joy.dy = 0;
  el.joyBase.style.left = e.clientX + 'px';
  el.joyBase.style.top = e.clientY + 'px';
  el.joyBase.classList.add('on');
  el.joyKnob.style.transform = 'translate(0px,0px)';
}
function startLook(e) {
  look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY;
}

function onDown(e) {
  if (e.target.closest('.screen') || e.target.id === 'gear' || e.target.id === 'book' || e.target.id === 'mute') return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (joy.id === null && e.clientX < window.innerWidth * LEFT_ZONE) { startJoy(e); }
  else if (look.id === null) { startLook(e); }
  if (e.pointerType !== 'mouse') e.preventDefault();
}
function onMove(e) {
  if (e.pointerId === joy.id) {
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > R_JOY) { dx = dx / len * R_JOY; dy = dy / len * R_JOY; }
    let nx = dx / R_JOY, ny = dy / R_JOY;
    const m = Math.hypot(nx, ny);
    if (m < DEAD) { nx = 0; ny = 0; } else {
      const k = (m - DEAD) / (1 - DEAD) / m;
      nx *= k; ny *= k;
    }
    joy.dx = nx; joy.dy = ny;
    el.joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    e.preventDefault();
  } else if (e.pointerId === look.id) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY;
    player.yaw -= dx * BASE_LOOK * lookSens;
    player.pitch = Math.max(-1.15, Math.min(1.05, player.pitch - dy * BASE_LOOK * 0.86 * lookSens));
    e.preventDefault();
  }
}
function onUp(e) {
  if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; el.joyBase.classList.remove('on'); }
  if (e.pointerId === look.id) look.id = null;
}
window.addEventListener('pointerdown', onDown, { passive: false });
window.addEventListener('pointermove', onMove, { passive: false });
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);

/* the action button is a tap, never a drag: if the thumb slides, it becomes a look */
const actBtn = el.act;
let actPress = null;
actBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  actPress = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
  try { actBtn.setPointerCapture(e.pointerId); } catch (err) {}
  actBtn.classList.add('press');
}, { passive: false });
actBtn.addEventListener('pointermove', (e) => {
  if (!actPress || e.pointerId !== actPress.id) return;
  const d = Math.hypot(e.clientX - actPress.x, e.clientY - actPress.y);
  if (!actPress.moved && d > 14) {
    actPress.moved = true;
    actBtn.classList.remove('press');
    startLook({ pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY });
  }
  if (actPress.moved && look.id === e.pointerId) {
    player.yaw -= (e.clientX - look.x) * BASE_LOOK * lookSens;
    player.pitch = Math.max(-1.15, Math.min(1.05, player.pitch - (e.clientY - look.y) * BASE_LOOK * 0.86 * lookSens));
    look.x = e.clientX; look.y = e.clientY;
  }
  e.preventDefault();
}, { passive: false });
function endAct(e, fire) {
  if (!actPress || e.pointerId !== actPress.id) return;
  const quick = performance.now() - actPress.t < 420;
  const wasDrag = actPress.moved;
  actBtn.classList.remove('press');
  actPress = null;
  if (fire && !wasDrag && quick) doAction();
  if (wasDrag && look.id === e.pointerId) look.id = null;
  try { actBtn.releasePointerCapture(e.pointerId); } catch (err) {}
}
actBtn.addEventListener('pointerup', (e) => { e.preventDefault(); endAct(e, true); }, { passive: false });
actBtn.addEventListener('pointercancel', (e) => endAct(e, false));
actBtn.addEventListener('lostpointercapture', (e) => { if (actPress && e.pointerId === actPress.id) endAct(e, false); });

function doAction() {
  if (!target) return;
  if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
  if (target.kind === 'door') toggleDoor(target);
  else if (target.kind === 'item') takeBar(target);
  else readNote(target);
  updateTarget();
}

/* ---------------- collision ---------------- */
const RAD = 0.3;
function resolve(p) {
  for (const b of colliders) {
    const x0 = b.x0 - RAD, x1 = b.x1 + RAD, z0 = b.z0 - RAD, z1 = b.z1 + RAD;
    if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const dl = p.x - x0, dr = x1 - p.x, db = p.z - z0, df = z1 - p.z;
      const m = Math.min(dl, dr, db, df);
      if (m === dl) p.x = x0; else if (m === dr) p.x = x1;
      else if (m === db) p.z = z0; else p.z = z1;
    }
  }
  p.x = Math.max(-12.6, Math.min(12.6, p.x));
  p.z = Math.max(-36.2, Math.min(31.2, p.z));
}
collider(3.1, 6.6, 23.9, 32);
collider(-6.6, -3.1, 23.9, 32);

/* ============================================================
   الحديدة — the iron bar in his hand, and what comes up out
   of the water under the tiles
   ============================================================ */

let hasBar = false, hp = 3, hurtCool = 0;
const MAXHP = 3;

/* the bar, seen from inside his own hand */
const barIron = new THREE.MeshStandardMaterial({ color: 0x45413b, roughness: 0.5, metalness: 0.55, emissive: 0x0b0d10, emissiveIntensity: 1 });
const barG = new THREE.Group();
{
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.98, 0.058), barIron);
  shaft.position.y = 0.22; barG.add(shaft);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.2, 0.13), barIron);
  hook.position.set(0, 0.7, 0.035); hook.rotation.x = -0.5; barG.add(hook);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.24, 0.078), new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 1 }));
  grip.position.y = -0.26; barG.add(grip);
}
barG.position.set(0.42, -0.5, -0.72);
barG.rotation.set(-0.3, 0, -0.32);
barG.visible = false;
camera.add(barG);
scene.add(camera);

function updateHp() {
  const h = document.getElementById('hp');
  if (!h) return;
  h.classList.toggle('on', hasBar);
  h.innerHTML = '';
  for (let i = 0; i < MAXHP; i++) {
    const s = document.createElement('span');
    s.className = i < hp ? 'full' : 'gone';
    h.appendChild(s);
  }
}

function flashScreen(a) {
  const f = document.getElementById('flash');
  if (!f) return;
  f.style.transition = 'opacity .1s linear';
  f.style.background = '#3d0f0a';
  f.style.opacity = String(a);
  clearTimeout(flashScreen._t);
  flashScreen._t = setTimeout(() => {
    f.style.transition = 'opacity .9s linear';
    f.style.background = '#000';
    f.style.opacity = '0';
  }, 140);
}

/* ---- the swing ---- */
const swing = { t: -1, hit: false };
function swingBar() {
  if (!hasBar || paused || cine.active || hp <= 0) return;
  if (swing.t >= 0 && swing.t < 0.34) return;
  swing.t = 0; swing.hit = false;
  audio.burst({ dur: 0.22, type: 'bandpass', freq: 1500, q: 1.6, gain: 0.05, sweepTo: 620 });
  if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
}
function updateSwing(dtT) {
  if (!hasBar) { barG.visible = false; return; }
  barG.visible = true;
  if (swing.t < 0) {
    const b = Math.sin(player.bob) * 0.018;
    barG.position.set(0.42, -0.5 + b, -0.72);
    barG.rotation.set(-0.3, 0, -0.32);
    return;
  }
  swing.t += dtT;
  const k = Math.min(1, swing.t / 0.42);
  const arc = Math.sin(k * Math.PI);
  barG.position.set(0.42 - arc * 0.55, -0.5 + arc * 0.2, -0.72 - arc * 0.1);
  barG.rotation.set(-0.3 - arc * 0.75, arc * 0.3, -0.32 + arc * 2.4);
  if (!swing.hit && k > 0.3) { swing.hit = true; swingHit(); }
  if (k >= 1) swing.t = -1;
}
function swingHit() {
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
  let best = null, bestD = 9;
  for (const m of monsters) {
    if (m.dying > 0) continue;
    const v = new THREE.Vector3(m.pos.x - camera.position.x, 0, m.pos.z - camera.position.z);
    const d = v.length();
    if (d > 2.85 || d < 0.01) continue;
    if (v.normalize().dot(flat) < 0.45) continue;
    if (d < bestD) { bestD = d; best = m; }
  }
  if (!best) { audio.burst({ dur: 0.26, type: 'bandpass', freq: 460, q: 1.1, gain: 0.055 }); return; }
  hitMonster(best);
}
function hitMonster(m) {
  if (m.kind === 'watcher') {
    audio.burst({ dur: 0.5, type: 'highpass', freq: 2600, q: 0.7, gain: 0.07 });
    toast('الحديدة عدّت فيه. زي ما تكون ضربت هوا.', 2800);
    return;
  }
  m.hp--; m.stun = 1.15;
  const dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z, d = Math.hypot(dx, dz) || 1;
  m.pos.x += dx / d * 1.5; m.pos.z += dz / d * 1.5;
  audio.thump(64, 0.3, 0.3);
  audio.burst({ dur: 0.36, type: 'lowpass', freq: 620, q: 1.4, gain: 0.14 });
  if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) {} }
  if (m.hp <= 0) {
    m.dying = 0.9;
    audio.whisper(panOf(m.pos));
    audio.thump(34, 0.3, 1.2);
    toast('الحديدة نزلت فيه. وبعدها مفيش حاجة.', 2600);
  } else {
    toast('رجع خطوة. بس مش هيمشي كتير.', 2200);
  }
}

/* ---- what comes up out of the water ---- */
const monsters = [];
let sightT = 0, sightDone = false, spawnT = 26, watcherSpawned = false, noSpawn = false;

function monsterMesh(kind) {
  const tall = kind === 'watcher';
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({
    color: tall ? 0x121a1e : 0x27302f, roughness: tall ? 0.9 : 0.26, metalness: tall ? 0 : 0.2,
    emissive: 0x070c0e, emissiveIntensity: 1,
  });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x161c1f, roughness: 0.8, metalness: 0.12, emissive: 0x0a1114, emissiveIntensity: 1 });
  const H = tall ? 2.4 : 1.82;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(tall ? 0.3 : 0.4, tall ? 0.9 : 0.6, 0.26), cloth);
  torso.position.y = H * 0.63; g.add(torso);
  // shoulders, so it reads as a body and not a slab when it is close
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(tall ? 0.4 : 0.5, 0.15, 0.24), cloth);
  shoulders.position.set(0, H * 0.77, 0.02); shoulders.rotation.x = -0.12; g.add(shoulders);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.09), skin);
  neck.position.set(0, H * 0.85, 0.02); g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.23, 0.2), skin);
  head.position.set(0, H * 0.93, 0.07); head.rotation.x = 0.16; g.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: tall ? 0x9ec6cf : 0x8fb9c1 });
  const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.015, 0.012), eyeMat);
  e1.position.set(-0.045, H * 0.95, 0.14); g.add(e1);
  const e2 = e1.clone(); e2.position.x = 0.045; g.add(e2);
  const arms = [];
  for (const s of [-1, 1]) {
    const len = tall ? 1.15 : 0.86;
    const geo = new THREE.BoxGeometry(0.1, len, 0.11);
    geo.translate(0, -len / 2 + 0.06, 0);
    const arm = new THREE.Mesh(geo, skin);
    arm.position.set(s * (tall ? 0.2 : 0.26), H * 0.62, 0);
    g.add(arm); arms.push(arm);
  }
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, H * 0.42, 0.14), cloth);
    leg.position.set(s * 0.12, H * 0.21, 0);
    g.add(leg);
  }
  g.userData.arms = arms;
  return g;
}

function spawnMonster(kind, x, z) {
  if (monsters.length >= 3) return null;
  const g = monsterMesh(kind);
  g.position.set(x, 0, z);
  world.add(g);
  const m = {
    kind, g, pos: new THREE.Vector3(x, 0, z),
    yaw: Math.atan2(player.pos.x - x, player.pos.z - z),
    hp: kind === 'watcher' ? 99 : 2, speed: kind === 'watcher' ? 1.05 : 1.3,
    t: Math.random() * 4, stun: 0, dying: 0, stepT: 0.3, alert: false,
    home: new THREE.Vector3(x, 0, z), wander: null,
  };
  g.rotation.y = m.yaw;
  monsters.push(m);
  return m;
}

function clearMonsters() {
  for (const m of monsters) world.remove(m.g);
  monsters.length = 0;
}

function resolveMonster(p) {
  const R = 0.34;
  for (const b of colliders) {
    const x0 = b.x0 - R, x1 = b.x1 + R, z0 = b.z0 - R, z1 = b.z1 + R;
    if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const dl = p.x - x0, dr = x1 - p.x, db = p.z - z0, df = z1 - p.z;
      const mn = Math.min(dl, dr, db, df);
      if (mn === dl) p.x = x0; else if (mn === dr) p.x = x1;
      else if (mn === db) p.z = z0; else p.z = z1;
    }
  }
  p.x = Math.max(-12.6, Math.min(12.6, p.x));
  p.z = Math.max(-36.2, Math.min(31.2, p.z));
}

function hurtPlayer(m) {
  hp--; hurtCool = 2.0;
  audio.thump(38, 0.42, 0.9);
  audio.burst({ dur: 0.5, type: 'bandpass', freq: 900, q: 0.7, gain: 0.12 });
  if (navigator.vibrate) { try { navigator.vibrate([30, 40, 60]); } catch (e) {} }
  flashScreen(0.5);
  updateHp();
  const dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z, d = Math.hypot(dx, dz) || 1;
  m.pos.x += dx / d * 1.05; m.pos.z += dz / d * 1.05;
  m.stun = 1.5; m.alert = true;
  if (hp > 0) toast('إيده لمستك. ابعد عنه.', 2400);
  else knockOut();
}

function knockOut() {
  const f = document.getElementById('flash');
  if (f) { f.style.transition = 'opacity .5s linear'; f.style.background = '#000'; f.style.opacity = '1'; }
  paused = true;
  setTimeout(() => {
    player.pos.set(0, 1.62, 27.2); player.yaw = 0; player.pitch = 0;
    player.camYaw = 0; player.camPitch = 0; player.vel.x = 0; player.vel.z = 0;
    hp = MAXHP; hurtCool = 3.5;
    updateHp();
    clearMonsters();
    paused = false;
    if (f) { f.style.transition = 'opacity 1.4s linear'; f.style.opacity = '0'; }
    toast('صحيت على سريرك. الشارع سابك ترجع.', 3400);
  }, 1500);
}

function updateMonsters(dtT) {
  if (paused) return;
  hurtCool = Math.max(0, hurtCool - dtT);
  for (let i = monsters.length - 1; i >= 0; i--) {
    const m = monsters[i];
    const dx = player.pos.x - m.pos.x, dz = player.pos.z - m.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (m.dying > 0) {
      m.dying -= dtT;
      const k = Math.max(0, m.dying) / 0.9;
      m.g.position.y = -(1 - k) * 1.5;
      m.g.scale.setScalar(0.55 + k * 0.45);
      if (m.dying <= 0) { world.remove(m.g); monsters.splice(i, 1); }
      continue;
    }
    if (dist > 30) { world.remove(m.g); monsters.splice(i, 1); continue; }

    let spd = 0, vx = 0, vz = 0, moving = false;
    if (m.stun > 0) {
      m.stun -= dtT;
    } else if (m.kind === 'watcher') {
      const want = 7.5;
      if (dist > want + 1.2) { vx = dx / dist; vz = dz / dist; moving = true; spd = 1.05; }
      else if (dist < want - 2.5) { vx = -dx / dist; vz = -dz / dist; moving = true; spd = 0.95; }
    } else if (m.alert || dist < 17) {
      if (!m.alert) { m.alert = true; audio.whisper(panOf(m.pos)); }
      if (dist > 1.45) { vx = dx / dist; vz = dz / dist; moving = true; spd = m.speed + Math.min(0.45, noise * 0.5); }
    } else {
      if (!m.wander || (Math.abs(m.pos.x - m.wander.x) < 0.7 && Math.abs(m.pos.z - m.wander.z) < 0.7)) {
        m.wander = {
          x: Math.max(-2.1, Math.min(2.1, m.home.x + (Math.random() - 0.5) * 2.4)),
          z: Math.max(-34, Math.min(30, m.home.z + (Math.random() - 0.5) * 16)),
        };
      }
      const wx = m.wander.x - m.pos.x, wz = m.wander.z - m.pos.z, wd = Math.hypot(wx, wz) || 1;
      vx = wx / wd; vz = wz / wd; moving = true; spd = 0.45;
    }

    if (moving && spd > 0) {
      const step = spd * dtT;
      const bx = m.pos.x, bz = m.pos.z;
      m.pos.x += vx * step; m.pos.z += vz * step;
      resolveMonster(m.pos);
      if (Math.hypot(m.pos.x - bx, m.pos.z - bz) < step * 0.35) {
        m.pos.x = bx - vz * step; m.pos.z = bz + vx * step;
        resolveMonster(m.pos);
      }
      m.t += dtT * (spd * 4.0 + 1.2);
      m.stepT -= dtT;
      if (m.stepT <= 0) {
        m.stepT = m.kind === 'watcher' ? 0.95 : 0.62;
        audio.burst({ dur: 0.3, type: 'lowpass', freq: 300, q: 0.8, gain: 0.05, pan: panOf(m.pos) });
      }
    } else {
      m.t += dtT * 1.2;
    }

    m.g.position.x = m.pos.x; m.g.position.z = m.pos.z;
    const face = Math.atan2(dx, dz);
    m.yaw += Math.atan2(Math.sin(face - m.yaw), Math.cos(face - m.yaw)) * Math.min(1, dtT * 3.5);
    m.g.rotation.y = m.yaw;
    const sw = Math.sin(m.t);
    m.g.position.y = Math.abs(Math.cos(m.t)) * 0.03;
    m.g.rotation.z = sw * 0.05;
    const arms = m.g.userData.arms;
    if (arms) { arms[0].rotation.x = sw * 0.5; arms[1].rotation.x = -sw * 0.5; }

    if (m.kind !== 'watcher' && dist < 1.55 && hurtCool <= 0 && m.stun <= 0) hurtPlayer(m);
  }
}

function streetSpawnPoint(minD, maxD) {
  for (let i = 0; i < 14; i++) {
    const a = player.yaw + (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.9;
    const d = minD + Math.random() * (maxD - minD);
    const x = Math.max(-2.2, Math.min(2.2, player.pos.x - Math.sin(a) * d));
    const z = Math.max(-35, Math.min(30.5, player.pos.z - Math.cos(a) * d));
    if (Math.hypot(x - player.pos.x, z - player.pos.z) < minD * 0.8) continue;
    return { x, z };
  }
  return null;
}

function takeBar(it) {
  hasBar = true;
  barPick.visible = false;
  audio.burst({ dur: 0.4, type: 'bandpass', freq: 700, q: 1.4, gain: 0.09, sweepTo: 300 });
  toast('خدت العتلة. الحديدة تقيلة في إيدك.', 3000);
  updateHp();
  const atkBtn = document.getElementById('atk');
  if (atkBtn) atkBtn.classList.add('on');
  const i = interactables.indexOf(it);
  if (i >= 0) interactables.splice(i, 1);
  const j = pickables.indexOf(it.mesh);
  if (j >= 0) pickables.splice(j, 1);
  target = null;
  el.act.classList.remove('on'); el.prompt.classList.remove('on'); el.cross.classList.remove('on');
}

/* the attack button: a tap, never a drag, same as the action button */
{
  const atkBtn = document.getElementById('atk');
  if (atkBtn) {
    atkBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      atkBtn.classList.add('press');
      swingBar();
    }, { passive: false });
    atkBtn.addEventListener('pointerup', (e) => { e.preventDefault(); atkBtn.classList.remove('press'); }, { passive: false });
    atkBtn.addEventListener('pointercancel', () => atkBtn.classList.remove('press'));
    atkBtn.addEventListener('lostpointercapture', () => atkBtn.classList.remove('press'));
  }
}
window.addEventListener('keydown', (e) => {
  const k = (e.key || '').toLowerCase();
  if (k === ' ' || k === 'f') { if (hasBar) { e.preventDefault(); swingBar(); } }
});

/* ---------------- loop ---------------- */
const clock = new THREE.Clock();
let stepAccum = 0, ambientTimer = 14;
let noise = 0, noiseCool = 6, worseT = 0, worseStep = 0, heartT = 3;

/* the city gets worse when you wander without learning anything */
function cityWorse() {
  worseStep++;
  scene.fog.density = Math.min(0.075, scene.fog.density + 0.007);
  const alive = lamps.filter(l => l.light.intensity > 0.05);
  if (alive.length > 1) {
    const l = alive[Math.floor(Math.random() * alive.length)];
    l.light.intensity = 0.02;
    l.headMat.emissiveIntensity = 0.02;
    audio.knock(0.7);
  } else {
    showGhost(player.pos.x + (Math.random() - 0.5) * 6, player.pos.z - 8, 0.7);
  }
  if (worseStep === 3) audio.whisper(0.3);
  if (worseStep >= 5) { showGhost(player.pos.x, player.pos.z - 6, 0.85); audio.thump(36, 0.35, 2); }
  toast(worseStep === 1 ? 'أصبح الشارع أظلم' : (worseStep === 2 ? 'ثمة شيء يقترب' : 'لا شيء ينتظر'), 2600);
}

/* loud movement pulls it toward you */
function reactToNoise() {
  const ang = player.yaw + Math.PI + (Math.random() - 0.5) * 0.8;
  const dist = 5 + Math.random() * 3;
  showGhost(player.pos.x + Math.sin(ang) * dist, player.pos.z - Math.cos(ang) * dist, 0.75);
  audio.knock(0.6);
  const alive = lamps.filter(l => l.light.intensity > 0.05);
  if (alive.length > 2 && Math.random() < 0.5) {
    const l = alive[Math.floor(Math.random() * alive.length)];
    l.light.intensity = 0.02; l.headMat.emissiveIntensity = 0.02;
  }
}

function currentRoom() {
  for (const id of Object.keys(houses)) {
    const H = houses[id];
    const x0 = Math.min(H.xFront, H.xBack), x1 = Math.max(H.xFront, H.xBack);
    if (player.pos.x > x0 && player.pos.x < x1 && player.pos.z > H.z0 && player.pos.z < H.z1) return H;
  }
  return null;
}

function update(dt, dtT) {
  if (cine.active) { updateCine(dtT); return; }
  let mx = joy.dx, mz = -joy.dy;
  if (keys['w'] || keys['arrowup']) mz += 1;
  if (keys['s'] || keys['arrowdown']) mz -= 1;
  if (keys['a'] || keys['arrowleft']) mx -= 1;
  if (keys['d'] || keys['arrowright']) mx += 1;
  const mag = Math.hypot(mx, mz);
  const running = mag > 0.86;
  let tx = 0, tz = 0;
  if (!paused && mag > 0.08) {
    const s = Math.min(1, mag);
    player.speed = running ? 3.2 : 1.9;
    noise = Math.min(1, noise + (running ? 0.5 : 0.16) * dtT);
    if (running) stepAccum += dt * 0.55;
    const nx = mx / mag * s, nz = mz / mag * s;
    const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const rgt = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const v = fwd.multiplyScalar(nz).add(rgt.multiplyScalar(nx));
    tx = v.x * player.speed; tz = v.z * player.speed;
    player.bob += dt * 8.5;
    stepAccum += dt;
    if (stepAccum > (running ? 0.34 : 0.5)) { stepAccum = 0; audio.step(currentRoom() ? 'stone' : 'tile'); }
  }
  // ramp instead of snap: the thumb has weight, so the feet do too
  const ramp = 1 - Math.exp(-11 * dt);
  player.vel.x += (tx - player.vel.x) * ramp;
  player.vel.z += (tz - player.vel.z) * ramp;
  if (Math.abs(player.vel.x) > 0.001 || Math.abs(player.vel.z) > 0.001) {
    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;
    resolve(player.pos);
  }
  // the closer to the well, the clearer the water under the tiles; indoors it is muffled
  const room = currentRoom();
  for (const id in houses) {
    const HH = houses[id];
    const dd = Math.hypot(player.pos.x - (HH.xFront + HH.xBack) / 2, player.pos.z - HH.z);
    const near2 = dd < 13;
    if (HH.group.visible !== near2) HH.group.visible = near2;
  }
  if (audio.water.node) {
    const dw = Math.hypot(player.pos.x - WELL.x, player.pos.z - WELL.z);
    const near = Math.max(0, 1 - dw / 26);
    audio.setWater((0.05 + near * near * 0.28) * (room ? 0.5 : 1));
  }
  if (audio.tone.node) audio.setRoom(room ? 1 : 0, room ? 150 + (room.id.charCodeAt(1) % 5) * 11 : 240);
  camera.position.set(player.pos.x, 1.62 + Math.sin(player.bob) * 0.012, player.pos.z);
  const follow = 1 - Math.exp(-24 * dt);
  player.camYaw += (player.yaw - player.camYaw) * follow;
  player.camPitch += (player.pitch - player.camPitch) * follow;
  camera.rotation.set(player.camPitch, player.camYaw, 0);
  bounce.position.set(player.pos.x, 1.2, player.pos.z);

  // doors swing
  for (const d of doors) {
    const goal = d.open ? 1 : 0;
    d.t += (goal - d.t) * Math.min(1, dt * 5);
    if (d.isHome) d.pivot.rotation.y = -1.5 * d.t;
    else d.pivot.rotation.y = d.openAngle * d.t;
  }

  // lamps breathe badly
  for (const l of lamps) {
    if (l.light.intensity > 0.05) {
      const f = 1 + (Math.random() - 0.5) * 0.06;
      l.light.intensity = Math.max(0.02, l.base * f * (Math.random() < 0.004 ? 0.25 : 1));
      l.headMat.emissiveIntensity = 1.4 * (l.light.intensity / l.base);
    }
  }
  strayLight.intensity = 14 + Math.sin(performance.now() * 0.0013) * 2.2;

  // the figure: it goes when you look at it
  if (ghost.visible) {
    const to = new THREE.Vector3().copy(ghost.position).sub(camera.position);
    const dist = to.length();
    const dir = to.normalize();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    if (dir.dot(fwd) > 0.93) ghostState.seenTimer += dtT; else ghostState.seenTimer = Math.max(0, ghostState.seenTimer - dtT * 0.5);
    if (ghostState.seenTimer > 0.85 || dist < 3.4) {
      hideGhost();
      audio.whisper(0.2);
      scene.fog.density = Math.max(0.055, scene.fog.density - 0.02);
    }
    ghost.lookAt(camera.position.x, ghost.position.y, camera.position.z);
  }

  // noise dies down, but the street remembers it
  if (mag <= 0.08) noise = Math.max(0, noise - 0.30 * dtT);
  noiseCool -= dtT;
  if (noise > 0.9 && noiseCool <= 0) { noiseCool = 14; noise = 0.35; reactToNoise(); }

  // wandering with nothing learned makes it worse
  worseT += dtT;
  if (worseT > 55) { worseT = 0; cityWorse(); }

  heartT -= dtT;
  if (heartT <= 0 && !audio.muted) {
    heartT = 3.4 - noise * 1.6 - Math.min(1.2, worseStep * 0.2);
    if (noise > 0.35 || worseStep > 0) audio.thump(42, 0.05 + noise * 0.10, 0.3);
  }

  // small sounds that come from behind
  ambientTimer -= dtT;
  if (ambientTimer <= 0) {
    ambientTimer = 16 + Math.random() * 26;
    const r = Math.random();
    if (r < 0.35) { audio.step(); setTimeout(() => audio.step(), 460); }
    else if (r < 0.6) audio.knock(0.35);
    else if (r < 0.8) audio.whisper((Math.random() - 0.5) * 1.6);
    else audio.thump(38, 0.18, 1.6);
  }

  // standing at the well with the name in his head
  if (fullName && !wellDone && !paused) {
    const dx = player.pos.x - WELL.x, dz = player.pos.z - WELL.z;
    if (dx * dx + dz * dz < 12) { openChoice(); }
  }

  // something comes up out of the water, and it is not a story any more
  if (!paused && hp > 0 && !noSpawn) {
    if (!sightDone) {
      if (!currentRoom()) {
        sightT += dtT;
        if (sightT > 5) {
          const p = streetSpawnPoint(11, 15);
          if (p) {
            const m = spawnMonster('drowned', p.x, p.z);
            if (m) {
              m.alert = true; m.speed = 1.15; sightDone = true;
              toast('في حاجة واقفة في الشارع. مش بتتحرك. لسه.', 3400);
              audio.whisper(0);
            }
          }
        }
      }
    } else {
      spawnT -= dtT;
      if (spawnT <= 0) {
        spawnT = 26 + Math.random() * 20;
        const alive = monsters.filter(m => m.kind === 'drowned' && m.dying <= 0).length;
        if (alive < 2 && !currentRoom()) {
          const p = streetSpawnPoint(16, 24);
          if (p) spawnMonster('drowned', p.x, p.z);
        }
      }
    }
    // the one the bar cannot touch: it only comes once the name is known
    if (fullName && !watcherSpawned && !currentRoom()) {
      const p = streetSpawnPoint(9, 12);
      if (p) { spawnMonster('watcher', p.x, p.z); watcherSpawned = true; audio.whisper(0.2); }
    }
  }
  updateMonsters(dtT);
  updateSwing(dtT);
  updateTarget();
}

function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  update(Math.min(0.05, raw), Math.min(0.5, raw));
  renderer.render(scene, camera);
}

/* ---------------- camera fit (landscape first) ---------------- */
const HFOV = 92;
function fitCamera() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  const vFov = 2 * Math.atan(Math.tan(HFOV * Math.PI / 360) / camera.aspect) * 180 / Math.PI;
  camera.fov = Math.max(42, Math.min(84, vFov));
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
  document.body.classList.toggle('portrait', h > w * 1.02);
}
window.addEventListener('resize', fitCamera);
window.addEventListener('orientationchange', () => setTimeout(fitCamera, 260));

/* ---------------- start ---------------- */
document.getElementById('startBtn').addEventListener('click', () => {
  el.intro.classList.add('hide');
  el.hud.classList.remove('hidden');
  audio.init(); audio.resume(); audio.startWater(); audio.startTone();
  preloadClips();
  playIntro();
});
el.mute.addEventListener('click', () => {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.9;
  if (audio.muted) stopVoice();
  el.mute.textContent = audio.muted ? '✕' : '♪';
});

fitCamera();
try {
  renderer.render(scene, camera);
} catch (e) {
  if (window.__bootFail) window.__bootFail('webgl');
}
window.__booted = true;
var bootEl = document.getElementById('boot');
if (bootEl) bootEl.classList.add('hide');
frame();

/* ---------------- debug hooks (for visual checks) ---------------- */
window.__dbg = {
  player, camera, houses, notes, doors, scene, audio,
  go(x, z, yaw, pitch) { player.pos.x = x; player.pos.z = z; if (yaw !== undefined) player.yaw = yaw; if (pitch !== undefined) player.pitch = pitch; player.camYaw = player.yaw; player.camPitch = player.pitch; player.vel.x = 0; player.vel.z = 0; },
  readAll() { notes.forEach(n => { if (!n.data.read) readNote(n); }); el.noteScreen.classList.add('hidden'); paused = false; },
  readOne(id) { const n = notes.find(x => x.data.id === id); if (n) { readNote(n); el.noteScreen.classList.add('hidden'); paused = false; } },
  read(id) {
    const it = interactables.find(x => x.data && x.data.id === id);
    if (!it) return { ok: false };
    readNote(it);
    const body = el.noteBody ? el.noteBody.textContent : '';
    return { ok: true, title: it.data.title, body, flags: { hasKey, hasTape, hasRecord, fullName } };
  },
  closeScreens() { [el.noteScreen, el.bookScreen, el.settings, elChoice].forEach(x => x.classList.add('hidden')); paused = false; },
  cineState: () => ({ active: cine.active, shot: cine.shot, endHidden: el.endScreen.classList.contains('hidden'), title: el.endTitle.textContent }),
  doorsState: () => doors.map(d => ({ id: d.house ? d.house.id : null, locked: !!d.locked, open: !!d.open })),
  perf() {
    const r = renderer.info.render;
    return { calls: r.calls, tris: r.triangles, geoms: renderer.info.memory.geometries, texs: renderer.info.memory.textures, lights: scene.children.filter(o => o.isLight).length };
  },
  ghostAt(x, z) { showGhost(x, z, 0.9); },
  hasBar: () => hasBar,
  hp: () => hp,
  giveBar() {
    hasBar = true; barPick.visible = false; updateHp();
    const b = document.getElementById('atk'); if (b) b.classList.add('on');
    return true;
  },
  monsters: () => monsters.map(m => ({
    kind: m.kind, x: +m.pos.x.toFixed(2), z: +m.pos.z.toFixed(2), hp: m.hp,
    alert: m.alert, dying: +m.dying.toFixed(2), stun: +m.stun.toFixed(2),
    dist: +Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z).toFixed(2),
  })),
  spawn(kind, x, z) { const m = spawnMonster(kind || 'drowned', x === undefined ? player.pos.x : x, z === undefined ? player.pos.z - 5 : z); if (m) m.alert = true; return !!m; },
  swing: () => { swingBar(); return true; },
  sightDone: () => sightDone,
  setHp(n) { hp = n; updateHp(); return hp; },
  noSpawn(on) { noSpawn = !!on; return noSpawn; },
  clearMonsters: () => { clearMonsters(); return true; },
  paused: () => paused,
  step(sec, dt) {
    const d = dt || 1 / 60;
    let t = 0;
    while (t < sec) {
      camera.updateMatrixWorld();
      update(d, d);
      t += d;
    }
    return true;
  },
  render() { renderer.render(scene, camera); return true; },
  shadows: () => renderer.shadowMap.enabled,
  barPickup: () => ({ visible: barPick.visible, x: barPick.position.x, z: barPick.position.z }),
  playIntro, openChoice, playEnding,
  skipCine() {
    cine.active = false; cine.shot = 0; cine.t = 0;
    elCine.classList.add('hidden'); elCine.classList.add('out');
    el.hud.classList.remove('cine');
    stopVoice();
    scene.fog.density = 0.032;
    scene.getObjectByProperty('type', 'AmbientLight').intensity = AMBIENT_FLOOR;
    moon.intensity = 1.9;
    lamps.forEach(l => { l.light.intensity = l.base; l.headMat.emissiveIntensity = 1.4; });
    paused = false;
  },
  flags: () => ({ hasKey, hasTape, hasRecord, fullName, wellDone }),
  openHouse(id) { const d = doors.find(d => d.house && d.house.id === id); if (d && !d.open) toggleDoor(d); },
  get target() { return target; },
  rayTest() {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2(0, 0), camera);
    r.far = 6;
    return r.intersectObjects(pickables, false).slice(0, 6).map(h => ({
      d: +h.distance.toFixed(2),
      kind: h.object.userData.ref ? h.object.userData.ref.kind : 'none',
      id: h.object.userData.ref && h.object.userData.ref.house ? h.object.userData.ref.house.id : (h.object.userData.ref && h.object.userData.ref.data ? h.object.userData.ref.data.id : '?'),
    }));
  },
  pickCount: () => pickables.length,
};

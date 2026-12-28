/* Design My 3D Home: the house. Everything is built in code, in metres.
   x runs left to right, z runs back to front (road at +z), y is up. */
(() => {
const T = THREE, D2 = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const back = t => { t = clamp(t); const c = 1.25; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const PH = 0.4;      // plinth
const H = 3.0;       // ground floor wall height
const F1 = 3.15;     // first floor level, inside the house group
const H1 = 2.9;      // first floor wall height

/* ---------- shared uniforms and the paint sweep ---------- */
const U = { sweep: { value: -40 }, night: { value: 0 } };
function patch(m, cut) {
  m.onBeforeCompile = s => {
    s.uniforms.uSweep = U.sweep;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpp = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wpp = instanceMatrix * wpp;
        #endif
        vWP = (modelMatrix * wpp).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uSweep;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sd = vWP.x*.86 + vWP.z*.38 + vWP.y*.34 - uSweep;
        float clay = step(0., sd);
        ${cut ? 'if (clay > .5) discard;' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.86,1.), clay);'}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${cut ? '' : 'totalEmissiveRadiance *= 1. - clay;'}
        totalEmissiveRadiance += vec3(1.,.48,.02) * 1.6 * (1.-smoothstep(.0,.13,abs(sd)));`);
  };
  m.customProgramCacheKey = () => cut ? 'cut' : 'clay';
  return m;
}

/* ---------- textures drawn on canvas ---------- */
let aniso = 4;
function tex(w, h, size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / size[0], 1 / size[1]);
  t.anisotropy = aniso; if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
}
const grain = (g, w, h, n, a, r = 1.5) => { for (let i = 0; i < n; i++) { g.fillStyle = rnd() > .5 ? `rgba(255,255,255,${a * rnd()})` : `rgba(0,0,0,${a * rnd()})`; const s = r * (0.4 + rnd()); g.fillRect(rnd() * w, rnd() * h, s, s); } };
const TX = {
  wood: () => tex(512, 512, [1.2, 1.2], (g, w, h) => {
    for (let i = 0; i < 4; i++) { const y = i * h / 4, l = 205 + rnd() * 40; g.fillStyle = `rgb(${l},${l},${l})`; g.fillRect(0, y, w, h / 4);
      for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(60,40,30,${.03 + rnd() * .1})`; g.lineWidth = .6 + rnd() * 1.6; const yy = y + rnd() * h / 4; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + rnd() * 9 - 4, w * .6, yy + rnd() * 9 - 4, w, yy); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 1.6); g.fillRect((i * 173 + 60) % w, y, 1.6, h / 4); } }),
  marble: () => tex(1024, 1024, [2.4, 2.4], (g, w, h) => {
    g.fillStyle = '#f6f5f2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { let x = rnd() * w, y = rnd() * h, a = .5 + rnd() * .8; g.strokeStyle = `rgba(120,122,130,${.05 + rnd() * .16})`; g.lineWidth = .7 + rnd() * 3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (rnd() - .5) * .9; x += Math.cos(a) * 34; y += Math.sin(a) * 34; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(120,120,125,.4)'; for (let i = 0; i < 4; i++) { g.fillRect(0, i * 256, w, 2); g.fillRect(i * 256, 0, 2, h); } }),
  oxide: () => tex(512, 512, [3, 3], (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const r = 20 + rnd() * 80, x = rnd() * w, y = rnd() * h, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(80,20,10,${rnd() * .12})`); q.addColorStop(1, 'rgba(80,20,10,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }),
  plaster: () => tex(512, 512, [2.2, 2.2], (g, w, h) => { g.fillStyle = '#fbfbfb'; g.fillRect(0, 0, w, h); grain(g, w, h, 9000, .025, 1.5); }),
  grass: () => tex(512, 512, [2.2, 2.2], (g, w, h) => { g.fillStyle = '#7ba04e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.strokeStyle = `hsla(${78 + rnd() * 34},${38 + rnd() * 22}%,${24 + rnd() * 34}%,.55)`; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 6 - 3, y - 4 - rnd() * 7); g.stroke(); } }),
  earth: () => tex(512, 512, [5, 5], (g, w, h) => { g.fillStyle = '#c9b595'; g.fillRect(0, 0, w, h); grain(g, w, h, 16000, .16, 2.4); }),
  road: () => tex(512, 512, [4, 4], (g, w, h) => { g.fillStyle = '#75777c'; g.fillRect(0, 0, w, h); grain(g, w, h, 26000, .2, 2); }),
  paver: () => tex(512, 512, [1.6, 1.6], (g, w, h) => { g.fillStyle = '#8f8b86'; g.fillRect(0, 0, w, h); const s = w / 8; for (let y = 0; y < 8; y++) for (let x = -1; x < 8; x++) { const l = 176 + rnd() * 34; g.fillStyle = `rgb(${l},${l - 5},${l - 12})`; g.fillRect(x * s + (y % 2) * s / 2 + 2, y * s + 2, s - 4, s - 4); } grain(g, w, h, 6000, .12); }),
  stone: () => tex(512, 512, [1.5, 1.5], (g, w, h) => { g.fillStyle = '#6a625a'; g.fillRect(0, 0, w, h); let y = 0; while (y < h) { const r = Math.min(20 + rnd() * 26, h - y); let x = 0; while (x < w) { const c = Math.min(50 + rnd() * 110, w - x), l = 150 + rnd() * 85; g.fillStyle = `rgb(${l},${l * .95},${l * .88})`; g.fillRect(x + 1.5, y + 1.5, c - 3, r - 3); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 1.5, y + 1.5, c - 3, 3); x += c; } y += r; } grain(g, w, h, 9000, .16); }),
  rooftile: () => tex(256, 256, [1, 1], (g, w, h) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const l = 190 + rnd() * 55, q = g.createLinearGradient(x * 64, 0, x * 64 + 64, 0); q.addColorStop(0, '#666'); q.addColorStop(.25, `rgb(${l},${l},${l})`); q.addColorStop(.7, `rgb(${l * .9},${l * .9},${l * .9})`); q.addColorStop(1, '#666'); g.fillStyle = q; g.fillRect(x * 64, y * 64, 64, 64); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x * 64, y * 64 + 57, 64, 7); } }),
  fabric: () => tex(256, 256, [.35, .35], (g, w, h) => { g.fillStyle = '#eee'; g.fillRect(0, 0, w, h); for (let i = 0; i < 256; i += 4) { g.fillStyle = `rgba(0,0,0,${.05 + rnd() * .07})`; g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 2); } }),
  bath: () => tex(256, 256, [1.2, 1.2], (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,30,40,.3)'; for (let i = 0; i < 2; i++) { g.fillRect(0, i * 128, w, 2); g.fillRect(i * 128, 0, 2, h); } }),
  leaf: () => tex(256, 256, [1, 1], (g, w, h) => { for (let i = 0; i < 62; i++) { const x = 30 + rnd() * 196, y = 30 + rnd() * 196; g.save(); g.translate(x, y); g.rotate(rnd() * 6.3); g.fillStyle = `hsl(${84 + rnd() * 28},${36 + rnd() * 18}%,${24 + rnd() * 24}%)`; g.beginPath(); g.ellipse(0, 0, 7 + rnd() * 5, 19 + rnd() * 9, 0, 0, 7); g.fill(); g.restore(); } }),
  frond: () => tex(128, 512, [1, 1], (g, w, h) => { g.lineCap = 'round'; for (let y = 6; y < h - 4; y += 6) { const l = 60 * Math.sin(Math.PI * clamp(y / h * .92 + .07)) + 3; for (const s of [-1, 1]) { g.strokeStyle = `hsl(${80 + rnd() * 22},${42 + rnd() * 14}%,${26 + rnd() * 18}%)`; g.lineWidth = 4; g.beginPath(); g.moveTo(64, y); g.lineTo(64 + s * l, y - 22); g.stroke(); } } g.strokeStyle = '#8a9a4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, h); g.stroke(); })
};
const cache = {}; const tx = n => cache[n] ||= TX[n]();

/* ---------- materials ---------- */
const M = {}, OWN = ['ext', 'ext2', 'accent', 'floor'];
function mat(n, color, o = {}, cut) { return M[n] = patch(new T.MeshStandardMaterial({ color, roughness: .85, ...o }), cut); }
function ownMats(id) { // each home keeps its own wall, trim and floor colours
  const o = {}; o.ext = mat('ext' + id, '#f4f3ef', { map: tx('plaster') }); o.ext2 = mat('ext2' + id, '#4b5058', { map: tx('plaster') });
  o.accent = mat('accent' + id, '#1f6f68', { map: tx('plaster') }); o.floor = mat('floor' + id, '#ffffff', { map: tx('marble'), roughness: .16 }); return o;
}
function materials() {
  ownMats('');
  mat('int', '#f3f1ec', { map: tx('plaster') });
  mat('slab', '#e9e8e4'); mat('plinth', '#8d8a86', { map: tx('stone') });
  mat('floorB', '#c99a6b', { map: tx('wood'), roughness: .5 });
  mat('bathT', '#bcd3d6', { map: tx('bath'), roughness: .25 });
  mat('frame', '#33302e', { roughness: .5, metalness: .3 }); mat('teak', '#9a5f35', { map: tx('wood'), roughness: .5 });
  mat('slat', '#b0713f', { map: tx('wood'), roughness: .6 }); mat('walnut', '#6d4630', { map: tx('wood'), roughness: .5 });
  mat('stoneC', '#d9cdbd', { map: tx('stone') }); mat('tile', '#c4593a', { map: tx('rooftile'), roughness: .8 });
  mat('steel', '#c9ced4', { metalness: .9, roughness: .25 }); mat('black', '#1d1e21', { roughness: .4, metalness: .2 });
  mat('white', '#fbfbf9', { roughness: .5 }); mat('granite', '#26272b', { roughness: .15 });
  mat('sofa', '#d9d3c7', { map: tx('fabric'), roughness: 1 }); mat('cush', '#f0a51e', { map: tx('fabric'), roughness: 1 });
  mat('cush2', '#27418f', { map: tx('fabric'), roughness: 1 }); mat('rug', '#e6dfd1', { map: tx('fabric'), roughness: 1 });
  mat('linen', '#fbfaf6', { map: tx('fabric'), roughness: 1 }); mat('kit', '#2f5d62', { roughness: .35 });
  mat('art', '#f4b63d', { roughness: .9 }); mat('leafS', '#ffffff', { map: tx('leaf'), alphaTest: .45, side: T.DoubleSide });
  mat('wallT', '#d98a5c', { map: tx('plaster') }); mat('pot', '#efece6', { roughness: .6 }); mat('curtain', '#f7f2e6', { map: tx('fabric'), side: T.DoubleSide, emissive: '#ffc983', emissiveIntensity: 0 });
  mat('lamp', '#fff6e2', { emissive: '#ffd9a0', emissiveIntensity: .8 }); mat('room', '#e8dfcf', { emissive: '#ff9d48', emissiveIntensity: 0 });
  mat('glass', '#a9c8d6', { transparent: true, opacity: .26, roughness: .04, metalness: .2, envMapIntensity: 1.6, depthWrite: false });
  mat('rail', '#b9dbe0', { transparent: true, opacity: .32, roughness: .04, metalness: .1, envMapIntensity: 1.5, depthWrite: false, side: T.DoubleSide });
  mat('car', '#c5281c', { roughness: .22, metalness: .35 }); mat('carG', '#14181d', { roughness: .08, metalness: .5 }); mat('tyre', '#1b1b1c');
  mat('light', '#ffffff', { emissive: '#fff2d8', emissiveIntensity: .5 });
  // things that only exist in the finished world
  mat('grass', '#ffffff', { map: tx('grass'), roughness: 1 }, 1); mat('paver', '#ffffff', { map: tx('paver') }, 1);
  mat('road', '#ffffff', { map: tx('road'), roughness: .95 }, 1); mat('wallC', '#eceae4', { map: tx('plaster') }, 1);
  mat('leaf', '#ffffff', { map: tx('leaf'), alphaTest: .45, side: T.DoubleSide, roughness: 1 }, 1);
  mat('frond', '#ffffff', { map: tx('frond'), alphaTest: .4, side: T.DoubleSide, roughness: 1 }, 1);
  mat('bark', '#8a745c', { roughness: 1 }, 1); mat('gate', '#2b2c30', { roughness: .5, metalness: .4 }, 1);
  mat('line', '#f3f1e8', {}, 1); mat('conc', '#b9b7b1', { map: tx('plaster') }, 1); mat('auto', '#f2b70f', { roughness: .35 }, 1); mat('blk', '#202124', { roughness: .5 }, 1);
  [['n1', '#e9c9a0'], ['n2', '#d8e0dc'], ['n3', '#e7b9a8'], ['n4', '#f0ead9'], ['n5', '#b9ccd8']].forEach(([n, c]) => mat(n, c, { map: tx('plaster') }, 1));
  mat('nwin', '#3c4a55', { roughness: .1, metalness: .4, emissive: '#ffbe72', emissiveIntensity: 0 }, 1); mat('nfr', '#f7f5ef', {}, 1);
  M.shade = new T.MeshBasicMaterial({ color: '#1a1d2c', transparent: true, depthWrite: false, toneMapped: false, map: tex(8, 128, [1, 1], (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.6, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,.36)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }) });
  M.blob = new T.MeshBasicMaterial({ color: '#141726', transparent: true, depthWrite: false, toneMapped: false, map: tex(128, 128, [1, 1], (g) => { const q = g.createRadialGradient(64, 64, 14, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(.6, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }) });
}

/* ---------- geometry collector: one mesh per material ---------- */
const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e3 = new T.Euler(), nm = new T.Matrix3(), v3 = new T.Vector3();
class Kit {
  constructor(parent, o = {}) { this.g = new T.Group(); parent.add(this.g); this.b = {}; this.o = o; }
  geo(m, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    m4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(rx, ry, rz)), new T.Vector3(s, s, s)); nm.getNormalMatrix(m4);
    const b = this.b[m] ||= { p: [], n: [], u: [], i: [] }, P = g.attributes.position, N = g.attributes.normal, W = g.attributes.uv, o = b.p.length / 3;
    for (let k = 0; k < P.count; k++) { v3.fromBufferAttribute(P, k).applyMatrix4(m4); b.p.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); b.n.push(v3.x, v3.y, v3.z); b.u.push(W ? W.getX(k) : 0, W ? W.getY(k) : 0); }
    if (g.index) for (let k = 0; k < g.index.count; k++) b.i.push(g.index.getX(k) + o); else for (let k = 0; k < P.count; k++) b.i.push(k + o);
    return this;
  }
  box(m, x0, x1, y0, y1, z0, z1) { return this.cube(m, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); }
  cube(m, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = f * 4; k < f * 4 + 4; k++) u.setXY(k, u.getX(k) * S[f][0] + x * .37, u.getY(k) * S[f][1] + y * .21);
    return this.geo(m, g, x, y, z, ry, rx, rz);
  }
  soft(m, w, h, d, x, y, z, r = .06, ry = 0, rx = 0, rz = 0) {   // rounded box
    r = Math.min(r, w / 2, h / 2, d / 2); const g = new T.BoxGeometry(w, h, d, 6, 6, 6), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = new T.Vector3();
    const hs = [w / 2, h / 2, d / 2], snap = (v, a) => { const s = Math.round(v / a * 3); return Math.sign(s) * [0, a - r, a - r * .5, a][Math.abs(s)]; };
    for (let k = 0; k < p.count; k++) {
      const P = [p.getX(k), p.getY(k), p.getZ(k)].map((v, i) => snap(v, hs[i])), I = P.map((v, i) => clamp(v, -(hs[i] - r), hs[i] - r));
      c.set(P[0] - I[0], P[1] - I[1], P[2] - I[2]).normalize(); n.setXYZ(k, c.x, c.y, c.z); p.setXYZ(k, I[0] + c.x * r, I[1] + c.y * r, I[2] + c.z * r); u.setXY(k, (P[0] + P[2]), P[1] + P[2]);
    }
    return this.geo(m, g, x, y, z, ry, rx, rz);
  }
  cyl(m, r0, r1, h, x, y, z, seg = 16, rx = 0, rz = 0) { return this.geo(m, new T.CylinderGeometry(r1, r0, h, seg), x, y, z, 0, rx, rz); }
  ball(m, r, x, y, z) { return this.geo(m, new T.SphereGeometry(r, 18, 12), x, y, z); }
  blob(w, d, x, z, y = .012) { const g = new T.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return this.geo('blob', g, x, y, z); }
  done() {
    for (const k in this.b) { const b = this.b[k], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setIndex(b.i);
      const s = new T.Mesh(g, (this.o.m && this.o.m[k]) || M[k]), see = k === 'glass' || k === 'rail' || k === 'shade' || k === 'blob'; s.castShadow = !see && !this.o.flat; s.receiveShadow = !see; if (see) s.renderOrder = k === 'glass' || k === 'rail' ? 3 : 1; this.g.add(s); }
    this.b = {}; return this;
  }
}
function wall(k, w, h, y, upper) {
  const [ax, c, a, b, ops, side, skin = 'int'] = w, t = side ? .2 : .12, x = ax === 'x';
  const e = x ? t / 2 : 0, A = a - e, B = b + e;
  const put = (m, u0, u1, y0, y1, c0, c1) => u1 - u0 > .001 && y1 - y0 > .001 && (x ? k.box(m, u0, u1, y + y0, y + y1, c0, c1) : k.box(m, c0, c1, y + y0, y + y1, u0, u1));
  const solid = (m, c0, c1, A, B, y1 = h) => { let u = A; for (const [p, ww, s, hd] of [...ops].sort((q, r) => q[0] - r[0])) { const q = .003; put(m, u, p - ww / 2, 0, y1, c0, c1); put(m, p - ww / 2 - q, p + ww / 2 + q, 0, s, c0, c1); put(m, p - ww / 2 - q, p + ww / 2 + q, hd, y1, c0, c1); u = p + ww / 2; } put(m, u, B, 0, y1, c0, c1); };
  solid(side ? 'ext' : 'int', c - t / 2, c + t / 2, A, B);
  if (side) { const i = c - side * t / 2; solid(skin, Math.min(i, i - side * .015), Math.max(i, i - side * .015), a + .1, b - .1); }
  if (!upper) for (const s of side ? [-side] : [-1, 1]) {  // soft contact shade where wall meets floor
    const g = new T.PlaneGeometry(b - a, .7); g.rotateX(-Math.PI / 2); const o = c + s * (t / 2 + .35); ops.some(p => p[4] === 'open' || p[4] === 'main') || k.geo('shade', g, x ? (a + b) / 2 : o, y + .008, x ? o : (a + b) / 2, x ? (s > 0 ? Math.PI : 0) : (s > 0 ? -Math.PI / 2 : Math.PI / 2));
  }
  for (const [p, ww, s, hd, kind] of ops) {
    const f = .05, fd = .07, fm = 'frame', bar = (u0, u1, y0, y1, d = fd, m = fm) => put(m, u0, u1, y0, y1, c - d / 2, c + d / 2), L = p - ww / 2, R = p + ww / 2;
    if (kind === 'open') continue;
    if (kind === 'door' || kind === 'main') { bar(L, L + .06, 0, hd, t + .03, 'teak'); bar(R - .06, R, 0, hd, t + .03, 'teak'); bar(L, R, hd - .06, hd, t + .03, 'teak'); continue; }
    bar(L, L + f, s, hd); bar(R - f, R, s, hd); bar(L, R, hd - f, hd); bar(L, R, s, s + f);
    const n = kind === 'slide' ? 3 : Math.max(1, Math.round(ww / .8)); for (let i = 1; i < n; i++) bar(L + ww * i / n - .025, L + ww * i / n + .025, s, hd);
    put('glass', L, R, s, hd, c - .006, c + .006);
    if (side && s > .2) put('slab', L - .08, R + .08, s - .06, s, c + (side > 0 ? 0 : -.18), c + (side > 0 ? .18 : 0));
    if (upper) { const i = c - side * .45; put('room', L - .3, R + .3, s - .3, hd + .3, i - .01, i + .01); const j = c - side * .25; for (const [u0, u1] of [[L - .05, L + ww * .2], [R - ww * .2, R + .05]]) put('curtain', u0, u1, s - .1, hd + .05, j - .02, j + .02); }
    else if (side && ww > 1.05) curtain(k, x, c - side * .19, L, R, y, hd);
  }
}
function curtain(k, x, c, L, R, y, hd) {
  const W = (R - L) * .24; for (const [u, s] of [[L - .12, 1], [R + .12 - W, 1]]) { const g = new T.PlaneGeometry(W, hd + .1, 28, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / W * 34) * .035); g.computeVertexNormals(); k.geo('curtain', g, x ? u + W / 2 : c, y + (hd + .1) / 2 + .02, x ? c : u + W / 2, x ? 0 : Math.PI / 2); }
  const len = R - L + .5; k.cyl('frame', .014, .014, len, x ? (L + R) / 2 : c, y + hd + .14, x ? c : (L + R) / 2, 8, x ? 0 : Math.PI / 2, x ? Math.PI / 2 : 0);
}
/* ---------- furniture catalogue ---------- */
const sofa = (k, L, seats) => { k.blob(L + .7, 1.6, 0, 0); k.soft('sofa', L, .24, .86, 0, .24, 0, .05); k.soft('sofa', L, .56, .22, 0, .56, -.34, .08); for (const s of [-1, 1]) k.soft('sofa', .2, .46, .9, s * (L / 2 - .04), .4, 0, .08); const w = (L - .3) / seats; for (let i = 0; i < seats; i++) { const x = -L / 2 + .15 + w * (i + .5); k.soft('sofa', w - .02, .17, .66, x, .44, .08, .06); k.soft('sofa', w - .04, .4, .18, x, .7, -.2, .08, 0, -.14); } for (const x of [-L / 2 + .2, L / 2 - .2]) for (const z of [-.3, .3]) k.cyl('walnut', .02, .028, .13, x, .065, z, 8); };
const plant = (k, s = 1, n = 46) => { k.blob(.9 * s, .9 * s, 0, 0); k.cyl('pot', .15 * s, .2 * s, .38 * s, 0, .19 * s, 0, 24); k.cyl('walnut', .02, .015, .7 * s, 0, .7 * s, 0, 6); leaves(k, 'leafS', 0, 1.15 * s, 0, .42 * s, .5 * s, n, .36 * s); };
const F = {
  rug: k => { k.soft('rug', 3.1, .025, 2.5, 0, .014, 0, .012); k.soft('cush2', 2.8, .006, 2.2, 0, .026, 0, .003); k.soft('rug', 2.66, .008, 2.06, 0, .028, 0, .004); },
  sofa: k => { sofa(k, 2.5, 3); k.soft('cush', .44, .42, .15, -.82, .72, -.02, .07, .2, -.28); k.soft('cush2', .42, .4, .15, -.48, .7, .02, .07, -.15, -.3); k.soft('cush', .44, .42, .15, .85, .72, -.02, .07, -.2, -.28); },
  chair: k => { k.blob(1.3, 1.3, 0, 0); k.soft('cush2', .8, .2, .78, 0, .38, 0, .08); k.soft('cush2', .8, .62, .18, 0, .7, .32, .09, 0, .12); for (const s of [-1, 1]) k.soft('cush2', .13, .28, .72, s * .37, .56, 0, .06); for (const x of [-.3, .3]) for (const z of [-.28, .28]) k.cyl('teak', .018, .026, .3, x, .15, z, 8); },
  table: k => { k.blob(1.5, 1.2, 0, 0, .04); k.soft('granite', 1.1, .035, .62, 0, .37, 0, .015); k.box('teak', -.5, -.44, .03, .36, -.26, .26); k.box('teak', .44, .5, .03, .36, -.26, .26); k.box('teak', -.45, .45, .13, .16, -.24, .24); k.soft('art', .3, .035, .21, -.2, .405, .05, .008, .2); k.soft('white', .26, .03, .19, -.2, .438, .05, .008, -.1); k.cyl('pot', .06, .085, .14, .28, .46, -.05); leaves(k, 'leafS', .28, .6, -.05, .13, .13, 14, .16); },
  tv: k => { k.blob(2.6, .9, 0, 0); k.soft('walnut', 2.2, .34, .4, 0, .34, 0, .02); k.box('black', -.75, .75, .78, 1.66, -.17, -.13); k.cube('slat', 2.4, 1.7, .03, 0, 1.42, -.195); k.soft('white', .13, .26, .1, .9, .64, 0, .03); k.soft('cush', .16, .2, .16, -.9, .61, 0, .06); },
  plant: k => plant(k, 1.25, 60),
  lamp: k => { k.cyl('black', .14, .14, .03, 0, .015, 0, 24); k.cyl('black', .013, .013, 1.5, 0, .76, 0, 8); k.cyl('lamp', .2, .15, .28, 0, 1.6, 0, 28); },
  dining: k => { k.blob(2.8, 2.1, 0, 0); k.soft('teak', 1.75, .05, .92, 0, .75, 0, .02); for (const x of [-.75, .75]) for (const z of [-.36, .36]) k.cyl('teak', .025, .036, .73, x, .365, z, 10); k.cyl('white', .12, .2, .07, 0, .81, 0, 28); k.ball('cush', .06, -.04, .86, 0); k.ball('art', .06, .07, .86, .04); k.ball('car', .055, .02, .86, -.07); for (const [x, z, r] of [[-.45, .74, Math.PI], [.45, .74, Math.PI], [-.45, -.74, 0], [.45, -.74, 0], [-1.13, 0, Math.PI / 2], [1.13, 0, -Math.PI / 2]]) { const c = Math.cos(r), s = Math.sin(r), P = (u, v) => [x + u * c + v * s, z - u * s + v * c]; let [a, b] = P(0, 0); k.soft('cush2', .43, .07, .43, a, .46, b, .03, r); [a, b] = P(0, -.2); k.soft('teak', .42, .3, .035, a, .8, b, .015, r); for (const u of [-.18, .18]) for (const v of [-.18, .18]) { [a, b] = P(u, v); k.cyl('teak', .015, .018, v < 0 ? .92 : .44, a, v < 0 ? .46 : .22, b, 8); } } },
  pooja: k => { k.blob(1.4, .9, 0, 0); k.soft('teak', 1.0, .5, .42, 0, .25, 0, .02); for (const x of [-.42, .42]) k.cyl('teak', .035, .035, .9, x, .95, .12, 14); k.box('teak', -.5, .5, 1.4, 1.48, -.21, .21); k.geo('teak', new T.ConeGeometry(.42, .42, 4, 1), 0, 1.69, 0, Math.PI / 4); k.ball('cush', .05, 0, 1.93, 0); k.box('art', -.4, .4, .52, 1.4, -.19, -.17); k.cyl('steel', .07, .02, .1, -.2, .55, .08, 16); k.cyl('steel', .07, .02, .1, .2, .55, .08, 16); k.ball('lamp', .028, -.2, .63, .08); k.ball('lamp', .028, .2, .63, .08); },
  counter: k => { k.soft('kit', 2.9, .82, .58, .05, .45, 0, .012); k.box('granite', -1.45, 1.5, .87, .91, -.3, .32); k.soft('kit', 1.0, .7, .34, -.95, 1.85, -.13, .012); k.soft('white', .9, .7, .34, 1.02, 1.85, -.13, .012); k.box('steel', -.1, .5, .912, .93, -.2, .2); k.cyl('steel', .012, .012, .3, .2, 1.06, -.22, 8); for (let x = -1.2; x < 1.5; x += .58) k.box('steel', x, x + .22, .72, .74, .29, .31); },
  hob: k => { k.soft('kit', .58, .82, 2.1, 0, .45, 0, .012); k.box('granite', -.3, .32, .87, .91, -1.08, 1.06); k.box('black', -.24, .22, .912, .925, -.1, .6); for (const z of [.08, .42]) k.cyl('steel', .09, .09, .02, 0, .935, z, 20); k.cyl('steel', .11, .12, .14, 0, 1.0, .42, 20); },
  fridge: k => { k.blob(1.1, 1.1, 0, 0); k.soft('steel', .66, 1.75, .66, 0, .88, 0, .03); k.box('black', -.345, -.335, 1.1, 1.11, -.3, .3); k.box('black', -.36, -.34, .7, 1.0, .22, .25); },
  wc: k => { k.soft('white', .38, .36, .52, 0, .2, .12, .12); k.soft('white', .4, .4, .17, 0, .58, -.2, .05); },
  basin: k => { k.soft('walnut', .8, .5, .42, 0, .5, 0, .02); k.soft('white', .5, .13, .34, 0, .81, .02, .05); k.box('steel', -.3, .3, 1.2, 1.9, -.215, -.2); },
  bed: k => { k.blob(2.7, 2.8, 0, 0); k.soft('walnut', 1.95, .24, 2.1, 0, .2, .02, .04); k.soft('linen', 1.82, .24, 2, 0, .42, .03, .09); k.soft('sofa', 2.2, .95, .12, 0, .68, -1.06, .05); for (const s of [-1, 1]) { k.soft('linen', .72, .16, .44, s * .43, .62, -.68, .08, 0, -.25); k.soft('cush', .4, .15, .34, s * .3, .66, -.4, .07, 0, -.5); } k.soft('cush2', 1.88, .08, .8, 0, .52, .62, .035); },
  side: k => { k.soft('walnut', .45, .42, .45, 0, .22, 0, .02); k.cyl('lamp', .13, .09, .2, 0, .72, 0, 24); k.cyl('steel', .012, .012, .22, 0, .54, 0, 8); },
  wardrobe: k => { k.blob(1, 2, 0, 0); k.soft('teak', .58, 2.25, 1.6, 0, 1.13, 0, .012); for (const z of [-.4, 0, .4]) k.box('black', .285, .295, .06, 2.2, z - .003, z + .003); for (const z of [-.05, .05]) k.box('steel', .295, .315, .95, 1.25, z - .01, z + .01); },
  car: k => car(k)
};
function car(k) {
  k.blob(2.5, 4.6, 0, 0); const S = pts => { const s = new T.Shape(); pts.forEach((p, i) => i ? (p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p)); return s; };
  const ex = (s, w, b) => { const g = new T.ExtrudeGeometry(s, { depth: w - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -w / 2 + b); g.rotateY(-Math.PI / 2); return g; };
  k.geo('car', ex(S([[-1.8, .3], [1.75, .3], [1.92, .34, 1.9, .55], [1.86, .76, 1.6, .8], [.95, .93], [-1.72, .95], [-1.9, .93, -1.9, .6], [-1.92, .32, -1.8, .3]]), 1.66, .07));
  k.geo('carG', ex(S([[-1.62, .92], [1.0, .9], [.42, 1.32], [.25, 1.42, 0, 1.42], [-1.0, 1.42], [-1.3, 1.42, -1.42, 1.28]]), 1.46, .08));
  k.soft('car', 1.24, .06, 1.35, 0, 1.485, -.5, .03);
  for (const z of [-1.18, 1.2]) for (const x of [-.74, .74]) { k.cyl('tyre', .31, .31, .2, x, .31, z, 26, 0, Math.PI / 2); k.cyl('steel', .19, .19, .21, x, .31, z, 10, 0, Math.PI / 2); }
  for (const x of [-.6, .6]) { k.soft('light', .34, .12, .1, x, .66, 1.86, .04); k.soft('car', .3, .14, .08, x, .74, -1.9, .03); } k.soft('black', 1.0, .18, .06, 0, .46, 1.94, .03); k.soft('white', .46, .1, .03, 0, .46, 1.98, .01);
}
function leaves(k, m, x, y, z, rx, ry, n, s) {
  for (let i = 0; i < n; i++) { const a = rnd() * 6.283, u = rnd() * 2 - 1, r = .55 + .45 * Math.sqrt(rnd()), c = Math.sqrt(1 - u * u), dx = Math.cos(a) * c, dz = Math.sin(a) * c; const g = new T.PlaneGeometry(s, s), N = g.attributes.normal; k.geo(m, g, x + dx * rx * r, y + u * ry * r, z + dz * rx * r, rnd() * 6.3, rnd() * 3, rnd() * 3, .8 + rnd() * .5);
    const b = k.b[m].n; for (let q = b.length - 12; q < b.length; q += 3) { b[q] = dx * .8; b[q + 1] = u * .6 + .6; b[q + 2] = dz * .8; } }
}
const BAL = (() => { const g = new THREE.LatheGeometry([[.05, -.4], [.05, -.34], [.025, -.3], [.055, -.12], [.03, .08], [.022, .24], [.045, .3], [.045, .36]].map(p => new THREE.Vector2(...p)), 10); return g; })();
function col(k, x, z, y0, y1) { k.box('white', x - .24, x + .24, y0, y0 + .5, z - .24, z + .24); k.cyl('white', .17, .13, y1 - y0 - .7, x, (y0 + .5 + y1 - .2) / 2, z, 24); k.box('white', x - .22, x + .22, y1 - .2, y1, z - .22, z + .22); }
function parapet(k, m, h, [x0, x1, z0, z1]) { const y = H1 + .15; k.box(m, x0, x0 + .15, y, y + h, z0, 5.5); k.box(m, x1 - .15, x1, y, y + h, z0, z1); k.box(m, x0, x1, y, y + h, z0, z0 + .15); k.box(m, .5, x1, y, y + h, z1 - .1, z1 + .05); }
function tri(k, m, P, uvs) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs.flat(), 2)); g.computeVertexNormals(); k.geo(m, g); }
function quad(k, m, a, b, c, d) { // a,b lower edge; c,d upper; double sided with thickness hint
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), W = Math.hypot((d[0] + c[0] - a[0] - b[0]) / 2, (d[1] + c[1] - a[1] - b[1]) / 2, (d[2] + c[2] - a[2] - b[2]) / 2), o = i => { const p = [a, b, c, d][i], t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]) + (p[2] - a[2]) * (b[2] - a[2])) / L; return [t * 1.2, i < 2 ? 0 : W * 1.2]; };
  tri(k, m, [a, b, c, a, c, d], [o(0), o(1), o(2), o(0), o(2), o(3)]); const l = p => [p[0], p[1] - .1, p[2]]; tri(k, 'teak', [l(b), l(a), l(d), l(b), l(d), l(c)], [o(1), o(0), o(3), o(1), o(3), o(2)]); tri(k, 'teak', [l(a), l(b), b, l(a), b, a], [o(0), o(1), o(1), o(0), o(1), o(0)]);
}
function slope(k, x0, x1, z0, z1, y, h) { quad(k, 'tile', [x0, y, z1], [x1, y, z1], [x1, y + h, z0], [x0, y + h, z0]); }
function roof(k, x0, x1, z0, z1, y, h, kind) {
  if (kind === 'gable') { const m = (x0 + x1) / 2; quad(k, 'tile', [x0, y, z0], [x0, y, z1], [m, y + h, z1], [m, y + h, z0]); quad(k, 'tile', [x1, y, z1], [x1, y, z0], [m, y + h, z0], [m, y + h, z1]);
    const z = z1 - .5; tri(k, 'ext', [[x0 + .4, y, z], [x1 - .4, y, z], [m, y + h - .18, z]], [[0, 0], [5, 0], [2.5, 1.3]]); k.geo('teak', new T.CircleGeometry(.24, 28), m, y + .5, z + .02); k.cyl('tile', .09, .09, z1 - z0, m, y + h, (z0 + z1) / 2, 10, Math.PI / 2); }
  else { const q = (x1 - x0) / 2, c = (x0 + x1) / 2, a = z0 + q * .9, b = z1 - q * .9, t = y + h, A = [c, t, a], B = [c, t, b];
    quad(k, 'tile', [x0, y, z0], [x0, y, z1], B, A); quad(k, 'tile', [x1, y, z1], [x1, y, z0], A, B); quad(k, 'tile', [x0, y, z1], [x1, y, z1], B, B); quad(k, 'tile', [x1, y, z0], [x0, y, z0], A, A);
    k.cyl('tile', .09, .09, b - a, c, t, (a + b) / 2, 10, Math.PI / 2); }
}
/* ---------- the plot and the street ---------- */
function tree(k, x, z, h, r, n = 120) { k.cyl('bark', .16, .09, h, x, h / 2, z, 9); for (let i = 0; i < 5; i++) { const a = i * 1.26 + x; k.cyl('bark', .05, .02, r * 1.3, x + Math.cos(a) * r * .35, h + r * .1, z + Math.sin(a) * r * .35, 6, Math.sin(a) * .8, -Math.cos(a) * .8); } for (const [dx, dy, dz, s] of [[0, .5, 0, 1], [.6, .1, .2, .75], [-.55, .2, -.3, .75], [.05, .15, .6, .7], [.1, .2, -.6, .7]]) leaves(k, 'leaf', x + dx * r, h + dy * r + .3, z + dz * r, r * s * .75, r * s * .62, Math.round(n * s / 2.4), r * .62); }
function palm(k, x, z, h) {
  const bend = .9; let px = x, py = 0; for (let i = 1; i <= 12; i++) { const t = i / 12, nx = x + bend * t * t, ny = h * t, a = Math.atan2(nx - px, ny - py); k.cyl('bark', .15 - .06 * (t - .08), .15 - .06 * t, Math.hypot(nx - px, ny - py) + .03, (px + nx) / 2, (py + ny) / 2, z, 9, 0, -a); px = nx; py = ny; }
  for (let i = 0; i < 17; i++) { const L = 2.5 + rnd() * .7, g = new T.PlaneGeometry(.95, L, 2, 9), p = g.attributes.position, up = i < 7 ? .95 : .35, dr = i < 7 ? 1.5 : 2.4; for (let j = 0; j < p.count; j++) { const t = (p.getY(j) + L / 2) / L, X = p.getX(j); p.setXYZ(j, X, up * t * L * .75 - dr * t * t - Math.abs(X) * .45, t * L * .88); } g.computeVertexNormals(); k.geo('frond', g, px, py, z, i * 2.4); }
  for (let i = 0; i < 5; i++) k.ball('leaf', .13, px + Math.cos(i * 1.25) * .2, py - .18, z + Math.sin(i * 1.25) * .2);
}
function site(parent, o, [g0, g1], hedge = -5.5, tr = [-5, 6.35]) { // plot, compound wall, gate and garden
  const k = new Kit(parent, o);
  k.box('grass', -6.1, 6.1, -.1, .02, -7.6, 7.6); k.box('paver', g0, g1, 0, .04, 5.2, 7.6); k.box('paver', -6, 6, .02, .035, 6.9, 7.5); k.box('paver', 4.7, 5.9, 0, .035, -7.4, 5.5);
  const W = (x0, x1, z0, z1) => { k.box('wallC', x0, x1, 0, 1.35, z0, z1); k.box('conc', x0 - .04, x1 + .04, 1.35, 1.42, z0 - .04, z1 + .04); };
  W(-6.15, -6, -7.6, 7.6); W(6, 6.15, -7.6, 7.6); W(-6.15, 6.15, -7.7, -7.55); W(-6.15, g0, 7.5, 7.65); W(g1, 6.15, 7.5, 7.65);
  for (const x of [g0, g1]) { k.box('wallC', x - .2, x + .2, 0, 1.75, 7.38, 7.78); k.box('conc', x - .26, x + .26, 1.75, 1.83, 7.32, 7.84); k.ball('lamp', .12, x, 1.96, 7.58); }
  const L = Math.min(3.7, g1 - g0 + .2), left = g0 + 6 > L + .4, a = left ? g0 - .5 - L : g1 + .4; if (left || 6 - g1 > L) { for (let x = a; x < a + L; x += .14) k.box('gate', x, x + .05, .12, 1.5, 7.34, 7.38); k.box('gate', a, a + L, .1, .16, 7.32, 7.4); k.box('gate', a, a + L, 1.46, 1.52, 7.32, 7.4); }
  tree(k, tr[0], tr[1], 1.5, 1.0, 110); for (let x = -3.6; x < 4.6; x += .72) if (x < g0 - .3 || x > g1 + .3) leaves(k, 'leaf', x, .32, 6.15, .34, .3, 12, .4);
  for (let z = -6.4; z < 5; z += 1.1) leaves(k, 'leaf', hedge, .35, z, .3, .34, 10, .42); k.done(); return k.g;
}
function neighbour(k, x, z, w, d, fl, c, turn) {
  const s = turn ? -1 : 1, f = z + s * d / 2, h = fl * 3.1; k.box(c, x - w / 2, x + w / 2, 0, h + .8, z - d / 2, z + d / 2); k.box('conc', x - w / 2 - .06, x + w / 2 + .06, h + .8, h + .88, z - d / 2 - .06, z + d / 2 + .06);
  for (let i = 0; i < fl; i++) { const y = i * 3.1; k.box('nfr', x - w / 2 - .12, x + w / 2 + .12, y + 2.95, y + 3.12, Math.min(f, f + s * (i ? .5 : 1.1)), Math.max(f, f + s * (i ? .5 : 1.1)));
    for (const u of [-.3, .24]) { const X = x + w * u; k.box('nfr', X - .78, X + .78, y + .92, y + 2.3, f - .04, f + .04 + s * .02); for (const v of [-.37, .37]) k.box('nwin', X + v - .33, X + v + .33, y + 1.0, y + 2.22, f - .06, f + .07 * s + .001); k.box('nfr', X - .9, X + .9, y + 2.38, y + 2.45, f - .02, f + s * .5 + (s < 0 ? .02 : 0)); }
    for (const sx of [-1, 1]) for (const v of [-.25, .2]) { const X = x + sx * w / 2; k.box('nwin', X - .03, X + .03, y + 1, y + 2.2, z + d * v - .5, z + d * v + .5); }
    if (i) { for (let q = 0; q < 9; q++) k.box('gate', x - w / 2 + .1 + q * (w - .2) / 8 - .015, x - w / 2 + .1 + q * (w - .2) / 8 + .015, y + .02, y + .9, f + s * 1.0 - .015, f + s * 1.0 + .015); k.box('gate', x - w / 2, x + w / 2, y + .88, y + .93, f + s - .02, f + s + .02); k.box('nfr', x - w / 2 - .1, x + w / 2 + .1, y - .02, y + .06, f - .01, f + s * 1.08); } }
  k.cyl('blk', .62, .62, 1.0, x + w * .25, h + 1.9, z - d * .2, 20); k.cyl('blk', .62, .2, .25, x + w * .25, h + 2.5, z - d * .2, 20); k.box('conc', x + w * .25 - .7, x + w * .25 + .7, h + .7, h + 1.4, z - d * .2 - .7, z - d * .2 + .7);
}
function street(parent) {
  const flat = new Kit(parent, { flat: 1 }); flat.box('road', -70, 70, -.12, -.02, 9.4, 15.6); flat.box('conc', -70, 70, -.12, .05, 8.5, 9.4); flat.box('conc', -70, 70, -.12, .05, 15.6, 16.4);
  for (let x = -68; x < 70; x += 4) if (x < -7 || x > 8) flat.box('line', x, x + 2, -.03, -.012, 12.44, 12.56); flat.done();
  const G = []; const add = (f, dl) => { const k = new Kit(parent); f(k); k.done(); k.g.userData.d = dl; G.push(k.g); };
  add(k => neighbour(k, -12.8, .4, 9.5, 11, 2, 'n1'), 0); add(k => neighbour(k, 13.2, -.4, 10, 11, 3, 'n2'), .05); add(k => neighbour(k, -25, 0, 11, 12, 3, 'n5'), .15); add(k => neighbour(k, 26, .6, 11, 11, 1, 'n3'), .2);
  add(k => { neighbour(k, -8, -16, 11, 10, 2, 'n4'); neighbour(k, 7, -17, 12, 10, 2, 'n3'); neighbour(k, 22, -17, 12, 10, 3, 'n1'); neighbour(k, -23, -17, 13, 10, 2, 'n2'); }, .1);
  add(k => { neighbour(k, -38, 0, 11, 12, 2, 'n3'); neighbour(k, 39, 0, 11, 12, 2, 'n4'); neighbour(k, -11, 25.5, 11, 11, 2, 'n2', 1); neighbour(k, 4, 25.5, 11, 11, 1, 'n1', 1); neighbour(k, 18, 25.5, 11, 11, 3, 'n5', 1); neighbour(k, -26, 25.5, 11, 11, 3, 'n4', 1); }, .2);
  add(k => { palm(k, -7.4, 6.9, 7.4); palm(k, 19.6, 5, 8.4); palm(k, -18.6, 6.6, 6.6); }, .3); add(k => { tree(k, 8.0, 7.1, 2.3, 1.7, 190); tree(k, -31, 7, 2.6, 2.2, 160); tree(k, 32, 7, 2.6, 2.3, 160); tree(k, -2, -10.4, 3, 2, 120); }, .35);
  add(k => { const P = [-21, -6.9, 7, 21]; for (const x of P) { k.cyl('conc', .13, .09, 7.6, x, 3.8, 8.9, 10); k.box('conc', x - .06, x + .06, 6.9, 7.02, 8.1, 9.7); k.box('gate', x - .03, x + .03, 6.2, 6.26, 8.9, 10.5); k.soft('lamp', .16, .08, .5, x, 6.18, 10.4, .03); }
    for (let i = 0; i < 3; i++) for (const z of [8.2, 8.9, 9.6]) { const c = new T.CatmullRomCurve3([0, .25, .5, .75, 1].map(t => new T.Vector3(mix(P[i], P[i + 1], t), 7.04 - 1.4 * t * (1 - t), z))); k.geo('blk', new T.TubeGeometry(c, 14, .012, 4)); } }, .4);
  add(k => { // auto-rickshaw waiting on the road
    const x = -6.4, z = 10.6; k.soft('auto', 2.5, .62, 1.24, x, .66, z, .14); k.soft('blk', 1.75, .62, 1.2, x - .3, 1.66, z, .2); k.box('carG', x + .62, x + .68, .98, 1.72, z - .5, z + .5); k.box('auto', x - 1.12, x - 1.05, .9, 1.5, z - .5, z + .5); for (const [a, b] of [[-.8, -.55], [-.8, .55], [1.0, 0]]) k.cyl('blk', .25, .25, .13, x + a, .25, z + b, 20, Math.PI / 2); k.ball('lamp', .09, x + 1.24, .74, z); for (const b of [-.55, .55]) k.box('blk', x + .55, x + .6, .9, 1.6, z + b - .02, z + b + .02); }, .5);
  return { flat: flat.g, G };
}
/* ---------- elevations: three over one shell ---------- */
function elevDuplex(parent, o) {
  const out = {}; const mk = (n, f) => { const k = new Kit(parent, o); f(k); k.done(); out[n] = k.g; };
  const T1 = H1 + .02; // y inside the upper group, 0 = first floor level
  mk('modern', k => {
    // portal frame round the bedroom, floating slab over the balcony, timber screen
    k.box('ext', -4.75, -4.45, -.35, T1 + .75, 5.5, 6.15); k.box('ext', .45, .75, -.35, T1 + .75, 5.5, 6.15); k.box('ext', -4.75, .75, T1 + .4, T1 + .75, 4.6, 6.15); k.box('ext', -4.75, .75, -.35, -.05, 5.5, 6.15);
    k.box('ext2', -4.45, .45, T1 - .1, T1 + .4, 5.58, 5.64); for (let x = -4.38; x < -3.62; x += .11) k.box('slat', x, x + .05, -.05, T1 + .4, 5.72, 5.84);
    k.box('ext', .75, 4.95, T1, T1 + .22, 2.2, 6.0); k.box('slat', .8, 4.88, T1 - .03, T1, 2.4, 5.94); k.box('ext2', 4.62, 4.84, 0, T1, 5.6, 5.9);
    for (let i = 0; i < 3; i++) k.cyl('lamp', .07, .07, .02, 1.5 + i * 1.2, T1 - .035, 4, 18);
    k.box('rail', .7, 4.55, .08, 1.02, 5.44, 5.46); k.box('rail', 4.44, 4.46, .08, 1.02, 2.4, 5.45); k.box('steel', .7, 4.58, 1.02, 1.07, 5.42, 5.48); k.box('steel', 4.42, 4.48, 1.02, 1.07, 2.4, 5.48);
    parapet(k, 'ext', .75, [-4.6, 4.6, -5.6, 2.3]); k.box('ext2', .5, 4.7, -.42, -.02, 5.5, 5.72);
    k.box('ext2', 3.9, 4.35, -3.55, -.4, 5.1, 5.45);
  });
  mk('classic', k => {
    // Mangalore-tiled roofs, turned columns, balusters
    roof(k, -5.0, 1.0, 1.4, 6.5, T1 + .1, 1.2, 'gable'); roof(k, -5.05, 5.05, -6.05, 6.1, T1 + .1, 2.0, 'hip');
    k.box('white', -4.75, .75, T1 - .12, T1 + .1, 5.42, 5.72); k.box('white', -4.7, 4.75, -.3, -.05, 5.45, 5.78);
    slope(k, -4.95, .75, 5.5, 6.35, -.05, .42);
    for (const [x, z] of [[4.2, 5.2], [.95, 5.2]]) { col(k, x, z, 0, T1); } k.box('white', .6, 4.6, T1 - .3, T1 + .1, 4.95, 5.45);
    for (let x = .85; x < 4.4; x += .2) k.geo('white', BAL, x, .5, 5.4); for (let z = 2.6; z < 5.4; z += .2) k.geo('white', BAL, 4.45, .5, z); k.box('white', .55, 4.6, .86, .98, 5.3, 5.5); k.box('white', 4.35, 4.55, .86, .98, 2.4, 5.5); k.box('white', .55, 4.6, .02, .12, 5.3, 5.5);
    col(k, 4.15, 5.2, -3.55, -.3); col(k, .85, 5.35, -3.55, -.3);
    for (const x of [-3.72, -.28]) k.soft('teak', .5, 2.1, .06, x - .0, 1.35, 5.66, .01); k.box('teak', -3.6, -.4, 2.42, 2.56, 5.6, 5.7);
  });
  mk('stone', k => {
    // stone tower, pergola, steel lines
    k.box('stoneC', -4.85, -3.75, -3.55, T1 + 1.5, 5.5, 5.95); k.box('stoneC', -4.85, -4.6, -3.55, T1 + 1.5, 3.6, 5.5); k.box('ext2', -4.95, -3.65, T1 + 1.5, T1 + 1.62, 3.5, 6.05);
    k.box('ext2', -3.75, 1.0, T1 + .02, T1 + .26, 2.2, 6.35); k.box('ext2', -3.75, 1.0, -.3, -.02, 5.5, 6.1); k.box('ext2', .72, 1.0, -.02, T1 + .02, 5.5, 6.1);
    for (let z = 2.5; z < 6; z += .42) k.box('slat', .9, 4.9, T1 + .02, T1 + .2, z, z + .09); k.box('ext2', 4.62, 4.8, 0, T1 + .02, 5.6, 5.78); k.box('ext2', .9, 4.95, T1 - .14, T1 + .02, 5.6, 5.78);
    for (let y = .2; y < 1.1; y += .17) { k.box('black', .7, 4.5, y, y + .025, 5.44, 5.465); k.box('black', 4.45, 4.475, y, y + .025, 2.4, 5.45); } for (let x = .9; x < 4.6; x += .9) k.box('black', x, x + .04, 0, 1.08, 5.42, 5.46); k.box('teak', .7, 4.52, 1.05, 1.1, 5.41, 5.49);
    parapet(k, 'ext', .8, [-4.6, 4.6, -5.6, 2.3]); k.box('stoneC', 3.8, 4.4, -3.55, -.02, 4.95, 5.45); k.box('ext2', .5, 4.7, -.4, -.02, 5.5, 5.75);
  });
  return out;
}
/* ---------- the three sample homes ----------
   wall: axis, fixed coordinate, from, to, openings [centre, width, sill, head, kind], outside direction, inner skin
   Every plot is 40 x 50 ft with the road at the front (+z). */
const hip = Math.PI / 2;
const HOMES = {
  duplex: {
    x: 0, name: 'Vihaan Villa', gate: [.5, 5.6], own: { walls: 19 },
    rooms: [['Living', -4.5, .5, 1, 5.5, -2, 3.1], ['Dining', -3, .5, -2, 1, -1.2, -.55], ['Pooja', -4.5, -3, -2, -.4, -3.72, -1.2, 1], ['Kitchen', -4.5, -1.3, -5.5, -2, -2.9, -3.8], ['Bath', -1.3, .9, -5.5, -3.4, -.2, -4.5, 1], ['Bedroom', .9, 4.5, -5.5, -1, 2.7, -3.3], ['Car porch', .5, 4.5, 2.3, 5.5, 2.5, 4]],
    walls: [
      ['x', 5.5, -4.5, .5, [[-2.1, 2.8, .45, 2.35, 'win']], 1], ['z', -4.5, 1, 5.5, [[2.0, 1.1, .9, 2.2, 'win']], -1, 'accent'],
      ['z', -4.5, -2, 1, [[.3, .8, .9, 2.2, 'win']], -1], ['z', -4.5, -5.5, -2, [[-3.9, 1.3, 1.1, 2.2, 'win']], -1],
      ['x', -5.5, -4.5, -1.3, [[-2.6, 1, 1.15, 2.2, 'win']], -1], ['x', -5.5, -1.3, .9, [[-.2, .6, 1.7, 2.3, 'win']], -1],
      ['x', -5.5, .9, 4.5, [[2.7, 1.6, .8, 2.2, 'win']], -1], ['z', 4.5, -5.5, -1, [[-3.4, 1.6, .8, 2.2, 'win']], 1],
      ['z', 4.5, -1, 2.3, [[.7, .8, 1.2, 2.6, 'win']], 1], ['x', 2.3, .5, 4.5, [[1.3, 1.15, 0, 2.3, 'main']], 1], ['z', .5, 2.3, 5.5, [], 1],
      ['x', -2, -4.5, -1.3, [[-2, .95, 0, 2.15, 'open']], 0], ['z', -3, -2, -.4, [[-1.2, .8, 0, 2.15, 'open']], 0], ['x', -.4, -4.5, -3, [], 0],
      ['z', -1.3, -5.5, -2, [], 0], ['x', -3.4, -1.3, .9, [[-.5, .75, 0, 2.1, 'door']], 0], ['z', .9, -5.5, -1, [[-2.65, .9, 0, 2.1, 'door']], 0],
      ['x', -1, .9, 4.5, [], 0], ['z', 2.2, -1, 2.3, [[-.35, 1.1, 0, 2.3, 'open']], 0]
    ],
    marks: [[-4.3, 2.2, -3.45, 4.7], [-2.6, 2.65, -2, 3.75], [0, 2.7, .38, 4.9], [-2.1, -1, -.4, -.1], [2.3, -4.25, 4.4, -2.35], [3.7, -4.1, 4.3, -3.4], [3.7, -3.2, 4.3, -2.5], [1, -5.38, 1.6, -3.8], [-4.38, -5.38, -1.42, -4.8], [-4.38, -4.8, -3.8, -2.7], [2.2, 2.75, 3.9, 6.3]], posts: [[4.2, 5.2]], stairs: 1,
    base(k) {
      k.box('plinth', -4.65, 4.65, -PH, -.02, -5.65, 5.65); k.box('slab', -4.68, 4.68, -.06, -.012, -5.68, 5.68);
      k.box('floor', -4.5, .5, -.02, 0, -2, 5.5); k.box('floor', .5, 4.5, -.02, 0, -1, 2.3); k.box('floor', -4.5, -1.3, -.02, 0, -5.5, -2); k.box('floor', -1.3, .9, -.02, 0, -3.4, -1); k.box('floorB', .9, 4.5, -.02, 0, -5.5, -1); k.box('bathT', -1.3, .9, -.02, .001, -5.5, -3.4); k.box('granite', .5, 4.68, -.02, -.006, 2.3, 5.68);
      k.box('slab', .55, 4.66, -.27, -.16, 5.6, 6.0); k.box('slab', .55, 4.66, -.4, -.27, 5.6, 6.35);
    },
    extra(k) { for (let i = 0; i < 9; i++) { k.box('granite', 3.4, 4.4, i * .175, (i + 1) * .175, 1.95 - i * .24, 2.2 - i * .24); k.box('granite', 2.3, 3.3, 1.575 + i * .175, 1.575 + (i + 1) * .175, -.25 + i * .24, 0 + i * .24); } k.box('granite', 2.3, 4.4, 1.4, 1.575, -.95, -.2); k.box('int', .384, .401, 0, H, 2.184, 2.41); k.box('int', .384, .61, 0, H, 2.184, 2.201); },
    furn: [['rug', -2.2, 3.3], ['sofa', -3.88, 3.45, hip], ['chair', -1.75, 4.72, .5], ['table', -2.3, 3.2, hip], ['tv', .2, 3.8, -hip], ['plant', -4.05, 1.4], ['lamp', .02, 5], ['dining', -1.25, -.55], ['pooja', -3.75, -1.72], ['counter', -2.9, -5.08], ['hob', -4.08, -3.72], ['fridge', -1.75, -2.5], ['wc', -.95, -4.9], ['basin', .45, -5.15], ['bed', 3.35, -3.3, -hip], ['side', 4.18, -4.72], ['side', 4.18, -1.9], ['wardrobe', 1.3, -4.6], ['car', 3.05, 4.5]],
    lamps: [[-2, 2.7, 3], [2.4, 3.1, 4.2], [2.6, 5.9, 4]],
    upper(k, U0, o) {
      const sl = (y0, y1, m) => { k.box(m, -4.6, 2.2, y0, y1, -5.6, 2.3); k.box(m, 2.2, 4.6, y0, y1, -5.6, -1); k.box(m, -4.6, .5, y0, y1, 2.3, 5.6); k.box(m, .5, 4.6, y0, y1, 2.3, 5.6); k.box(m, 4.4, 4.6, y0, y1, -1, 2.3); }; sl(-.15, 0, 'ext'); k.box('int', -4.4, .4, -.165, -.15, -1.9, 5.4); k.box('int', .4, 2.2, -.165, -.15, -1, 2.2); k.box('bathT', .5, 4.55, 0, .01, 2.35, 5.5);
      k.box('white', -3.7, -.4, -.24, -.16, 1.7, 4.8); for (const [x, z] of [[-3.3, 2], [-.8, 2], [-3.3, 4.5], [-.8, 4.5]]) k.cyl('lamp', .06, .06, .02, x, -.25, z, 16);
      pendants(k, -1.6, -.9, -.55); fan(k, -2.06, 3.24);
      this.up.forEach(w => wall(k, w, H1, 0, true)); k.box('slab', -4.6, 4.6, H1, H1 + .15, -5.6, 2.35); k.box('slab', -4.6, .55, H1, H1 + .15, 2.35, 5.6);
      const h = new Kit(U0, o); h.box('ext', 2.1, 4.6, H1 + .15, H1 + 2.3, -1.1, 2.0); h.box('ext2', 2.0, 4.7, H1 + 2.3, H1 + 2.42, -1.2, 2.1); tank(h, -2.5, H1 + .15, -3.6); h.done(); return h.g;
    },
    up: [
      ['x', 5.5, -4.5, .5, [[-2, 3.1, .3, 2.4, 'win']], 1], ['z', -4.5, -5.5, 5.5, [[3, 1.2, .8, 2.2, 'win'], [-.6, 1.2, .8, 2.2, 'win'], [-3.8, 1.2, .8, 2.2, 'win']], -1],
      ['x', -5.5, -4.5, 4.5, [[-2.8, 1.4, .8, 2.2, 'win'], [2.6, 1.4, .8, 2.2, 'win']], -1], ['z', 4.5, -5.5, 2.3, [[-3.4, 1.6, .8, 2.2, 'win'], [.7, .8, .8, 2.4, 'win']], 1],
      ['x', 2.3, .5, 4.5, [[2.5, 2.4, 0, 2.35, 'slide']], 1], ['z', .5, 2.3, 5.5, [[3.7, .9, .8, 2.2, 'win']], 1]
    ],
    elev: elevDuplex, styles: { modern: ['#f4f3ef', '#474c55'], classic: ['#f3dfb4', '#8f5a3c'], stone: ['#dfe3e4', '#3a3d43'] }, wall: '#1f6f68',
    views: { living: [[.25, 1.95, .2], [-3.3, 1.35, 3.8]], dining: [[-3.6, 2, 4.4], [-.6, 1.2, -1]], kitchen: [[-1.65, 2, -2.35], [-3.8, 1.15, -4.9]], bedroom: [[1.35, 1.95, -1.4], [3.7, .95, -4.1]] }
  },

  single: {
    x: 60, name: 'Lakshmi Nivasam', gate: [-3.6, -.6], hedge: -5.5, tree: [4.4, 6.4],
    rooms: [['Hall', -4.5, .9, -.9, 3.7, -1.7, 1.5], ['Dining', -4.5, -1.4, -2.7, -.9, -2.9, -1.75, 1], ['Kitchen', -4.5, -1.4, -5.5, -2.7, -2.9, -3.8], ['Bath', -1.4, .9, -5.5, -2.7, -.2, -4, 1], ['Bedroom', .9, 4.5, -5.5, -1.5, 2.7, -3.4], ['Bedroom 2', .9, 4.5, 1.9, 5.5, 2.75, 3.8], ['Bath', 2.4, 4.5, -1.5, 1.9, 3.5, .3, 1], ['Pooja', .9, 2.4, .2, 1.9, 1.65, 1.1, 1], ['Sit-out', -4.5, -.9, 3.7, 5.5, -2.7, 4.6]],
    walls: [
      ['x', 3.7, -4.5, -.9, [[-3.45, 1.2, .8, 2.2, 'win'], [-1.7, 1.1, 0, 2.3, 'main']], 1], ['z', -.9, 3.7, 5.5, [], -1], ['x', 5.5, -.9, .9, [[0, 1, .8, 2.2, 'win']], 1], ['x', 5.5, .9, 4.5, [[2.7, 1.9, .6, 2.25, 'win']], 1],
      ['z', -4.5, -.9, 3.7, [[-.1, .9, .9, 2.2, 'win']], -1, 'accent'], ['z', -4.5, -5.5, -.9, [[-1.8, .9, .9, 2.2, 'win'], [-4.1, 1.2, 1.1, 2.2, 'win']], -1],
      ['x', -5.5, -4.5, -1.4, [[-2.9, 1, 1.15, 2.2, 'win']], -1], ['x', -5.5, -1.4, .9, [[-.25, .6, 1.7, 2.3, 'win']], -1], ['x', -5.5, .9, 4.5, [[2.7, 1.6, .8, 2.2, 'win']], -1],
      ['z', 4.5, -5.5, -1.5, [[-3.5, 1.4, .8, 2.2, 'win']], 1], ['z', 4.5, -1.5, 1.9, [[.2, .6, 1.7, 2.3, 'win']], 1], ['z', 4.5, 1.9, 5.5, [[3.7, 1.2, .8, 2.2, 'win']], 1],
      ['x', -2.7, -4.5, -1.4, [[-2.1, .95, 0, 2.15, 'open']], 0], ['z', -1.4, -5.5, -2.7, [], 0], ['x', -2.7, -1.4, .9, [[-.3, .75, 0, 2.1, 'door']], 0], ['z', .9, -5.5, -1.5, [], 0],
      ['x', -1.5, .9, 4.5, [[1.6, .85, 0, 2.1, 'door']], 0], ['z', 2.4, -1.5, 1.9, [[-.7, .75, 0, 2.1, 'door']], 0], ['x', .2, .9, 2.4, [[1.65, .8, 0, 2.15, 'open']], 0], ['z', .9, .2, 5.5, [[2.95, .85, 0, 2.1, 'door']], 0], ['x', 1.9, .9, 4.5, [], 0]
    ],
    marks: [[-4.3, .6, -3.45, 3.1], [-2.6, 1.3, -2, 2.4], [.4, .2, .78, 2.3], [-3.6, -2.3, -2.2, -1.3], [2.3, -4.45, 4.4, -2.55], [2.3, 2.95, 4.4, 4.85], [1, -5.38, 1.6, -3.7], [-4.38, -5.38, -1.5, -4.8]], posts: [[-4.3, 5.3], [-2.7, 5.3]],
    base(k) {
      k.box('plinth', -4.65, 4.65, -PH, -.02, -5.65, 5.65); k.box('slab', -4.68, 4.68, -.06, -.012, -5.68, 5.68);
      k.box('floor', -4.5, .9, -.02, 0, -2.7, 3.7); k.box('floor', -.9, .9, -.02, 0, 3.7, 5.5); k.box('floor', .9, 2.4, -.02, 0, -1.5, 1.9); k.box('floor', -4.5, -1.4, -.02, 0, -5.5, -2.7); k.box('floorB', .9, 4.5, -.02, 0, -5.5, -1.5); k.box('floorB', .9, 4.5, -.02, 0, 1.9, 5.5); k.box('bathT', -1.4, .9, -.02, .001, -5.5, -2.7); k.box('bathT', 2.4, 4.5, -.02, .001, -1.5, 1.9); k.box('granite', -4.68, -.9, -.02, -.006, 3.7, 5.68);
      k.box('slab', -3.4, -.95, -.27, -.16, 5.6, 5.95); k.box('slab', -3.4, -.95, -.4, -.27, 5.6, 6.3); k.soft('teak', 1.5, .07, .5, -3.6, .44, 4.15, .02); for (const x of [-4.2, -3]) k.box('teak', x - .03, x + .03, 0, .42, 3.95, 4.35);
    },
    extra(k) { k.box('int', -.99, -.88, 0, H, 3.584, 3.601); },
    furn: [['rug', -2.3, 1.85], ['sofa', -3.88, 1.9, hip], ['chair', -1.8, 3.0, .35], ['table', -2.35, 1.8, hip], ['tv', .62, 1.35, -hip], ['plant', -4.05, 3.3], ['dining4', -2.95, -1.8], ['counter', -2.98, -5.08], ['fridge', -4.05, -3.15, Math.PI], ['wc', -.95, -4.8], ['basin', .4, -5.12], ['bed', 3.35, -3.5, -hip], ['side', 4.18, -4.9], ['wardrobe', 1.3, -4.4], ['bed', 3.35, 3.95, -hip], ['wardrobe', 2.0, 2.3, -hip], ['wc', 3.3, 1.35, Math.PI], ['pooja', 1.65, 1.6, Math.PI]],
    lamps: [[-1.9, 2.7, 1.6], [-2.6, 2.9, 4.8], [2.7, 2.7, 3.7]],
    upper(k, U0, o) {
      k.box('ext', -4.6, 4.6, -.15, 0, -5.6, 5.6); k.box('int', -4.4, 4.4, -.165, -.15, -5.4, 3.6); k.box('int', -.8, 4.4, -.165, -.15, 3.6, 5.4); k.box('slat', -4.5, -1, -.17, -.15, 3.8, 5.5); for (const x of [-3.7, -1.8]) k.cyl('lamp', .07, .07, .02, x, -.18, 4.7, 18);
      k.box('white', -3.9, -.6, -.24, -.16, .2, 3.2); fan(k, -2.2, 1.7); pendants(k, -3.3, -2.6, -1.8);
      const h = new Kit(U0, o); tank(h, 2.4, 0, -3.8); h.done(); return h.g;
    },
    elev(parent, o) {
      const out = {}, mk = (n, f) => { const k = new Kit(parent, o); f(k); k.done(); out[n] = k.g; }, par = (k, m, h) => { k.box(m, -4.6, -4.45, 0, h, -5.6, 5.6); k.box(m, 4.45, 4.6, 0, h, -5.6, 5.6); k.box(m, -4.6, 4.6, 0, h, -5.6, -5.45); k.box(m, -4.6, 4.6, 0, h, 5.45, 5.6); };
      mk('modern', k => {
        par(k, 'ext', .75); k.box('ext', .75, 1.05, -3.15, 1.25, 5.5, 6.05); k.box('ext', 4.45, 4.75, -3.15, 1.25, 5.5, 6.05); k.box('ext', .75, 4.75, .85, 1.25, 4.9, 6.05); k.box('ext2', 1.05, 4.45, -.55, .85, 5.58, 5.64); for (let x = 1.08; x < 1.7; x += .11) k.box('slat', x, x + .05, -3.05, .85, 5.72, 5.84);
        k.box('ext2', -5.0, .75, -.42, .02, 5.4, 6.0); k.box('ext2', -4.55, -4.2, -3.15, -.4, 5.1, 5.45); k.box('slat', -4.4, .6, .02, .5, 5.62, 5.68); k.box('steel', -4.5, .7, 1.0, 1.05, 5.5, 5.55); for (let x = -4.4; x < .7; x += 1) k.box('steel', x, x + .03, .7, 1.0, 5.51, 5.54);
      });
      mk('classic', k => {
        roof(k, .4, 5.1, 1.6, 6.5, -.02, 1.15, 'gable'); roof(k, -5.05, 5.05, -6.05, 6.15, -.02, 2.05, 'hip'); k.box('white', -4.65, 4.65, -.3, -.02, 5.45, 5.74);
        for (const x of [-4.25, -2.75, -1.15]) col(k, x, 5.32, -3.15, -.28); for (let x = -4.0; x < -3.5; x += .2) k.geo('white', BAL, x, -2.72, 5.35); k.box('white', -4.3, -3.3, -2.36, -2.25, 5.26, 5.46);
        for (const x of [1.42, 3.98]) k.soft('teak', .42, 1.7, .06, x, -1.72, 5.66, .01); k.box('teak', 1.6, 3.8, -.84, -.72, 5.6, 5.7);
      });
      mk('stone', k => {
        par(k, 'ext', .55); k.box('stoneC', .5, 1.35, -3.55, 1.5, 5.45, 5.95); k.box('ext2', .4, 1.45, 1.5, 1.62, 5.3, 6.05); k.box('ext2', 1.35, 5.0, -.2, .1, 5.0, 6.4); k.box('ext2', 4.7, 5.0, -3.15, .1, 5.5, 6.3); k.box('stoneC', 1.35, 4.65, -3.15, -2.6, 5.58, 5.7);
        k.box('ext2', -4.95, .5, -.2, -.02, 5.4, 6.3); for (let z = 5.7; z < 6.3; z += .2) k.box('slat', -4.8, .45, -.02, .1, z, z + .08); k.box('stoneC', -4.6, -4.1, -3.15, -.2, 5.05, 5.5); k.box('black', -2.72, -2.66, -3.15, -.2, 5.4, 5.46); k.box('black', -2.5, -2.44, -3.15, -.2, 5.4, 5.46);
      }); return out;
    },
    styles: { modern: ['#eef0f1', '#3f4650'], classic: ['#f2cda0', '#8f5a3c'], stone: ['#e9e2d6', '#3a3d43'] }, wall: '#b4553f',
    views: { living: [[.35, 1.95, -.6], [-3.2, 1.3, 2.4]], kitchen: [[-1.75, 2, -3.0], [-3.7, 1.15, -5.2]], bedroom: [[1.3, 1.95, -1.9], [3.7, .95, -4.3]], bedroom2: [[1.25, 1.95, 5.1], [3.7, .9, 3.0]] }
  },

  court: {
    x: 120, name: 'Manduva Illu', gate: [-1.7, 1.1], hedge: -5.75, tree: [4.9, 6.75],
    rooms: [['Living', -5, -1.7, -1.3, 4, -3.3, 2.1], ['Courtyard', -1.7, 1, -1.6, 1.4, -.35, .1, 1], ['Kitchen', -5, -1.9, -6, -3, -3.4, -4.3], ['Dining', -1.9, 1.9, -6, -1.6, 0, -3.7], ['Pooja', -5, -3.5, -3, -1.3, -4.25, -2.1, 1], ['Bedroom', 1.9, 5, .4, 4, 3.5, 2.3], ['Bath', 1.9, 5, -1.9, .4, 3.5, -.75, 1], ['Bedroom 2', 1.9, 5, -6, -1.9, 3.5, -4], ['Verandah', -5, 5, 4, 5.5, 3.2, 4.85, 1]],
    walls: [
      ['x', 4, -5, 5, [[-3.3, 1.5, .7, 2.2, 'win'], [-.3, 1.25, 0, 2.35, 'main'], [3.45, 1.5, .7, 2.2, 'win']], 1], ['z', -5, -1.3, 4, [[-.1, 1, .8, 2.2, 'win']], -1, 'accent'], ['z', -5, -6, -1.3, [[-4.3, 1.2, 1.1, 2.2, 'win']], -1],
      ['x', -6, -5, 5, [[-3.5, 1, 1.15, 2.2, 'win'], [0, 1.6, .8, 2.2, 'win'], [3.4, 1.4, .8, 2.2, 'win']], -1], ['z', 5, -6, 4, [[-4, 1.3, .8, 2.2, 'win'], [-.7, .6, 1.7, 2.3, 'win'], [2.3, 1.3, .8, 2.2, 'win']], 1],
      ['z', 1.9, .4, 4, [[1.4, .9, 0, 2.1, 'door']], 0], ['x', .4, 1.9, 5, [], 0], ['z', 1.9, -1.9, .4, [[-.8, .75, 0, 2.1, 'door']], 0], ['x', -1.9, 1.9, 5, [], 0], ['z', 1.9, -6, -1.9, [[-2.7, .9, 0, 2.1, 'door']], 0],
      ['z', -1.9, -6, -3, [[-3.6, .9, 0, 2.15, 'open']], 0], ['x', -3, -5, -1.9, [], 0], ['x', -1.3, -5, -3.5, [], 0], ['z', -3.5, -3, -1.3, [[-2.15, .8, 0, 2.15, 'open']], 0]
    ],
    marks: [[-4.85, .9, -4, 3.5], [-3.1, 1.6, -2.5, 2.7], [-.9, -4.2, .9, -3.2], [2.8, 1.3, 4.9, 3.2], [2.8, -5.2, 4.9, -3.3], [-4.88, -5.88, -2, -5.3], [-1.7, -1.6, 1, 1.4], [-.65, -.4, -.05, .2]], posts: [[-4.7, 5.3], [-2.8, 5.3], [-1.3, 5.3], [.7, 5.3], [2.8, 5.3], [4.7, 5.3], [-1.7, 1.4], [1, 1.4], [-1.7, -1.6], [1, -1.6]],
    base(k) {
      k.box('plinth', -5.15, 5.15, -PH, -.02, -6.15, 5.65); const S = (x0, x1, z0, z1, m = 'floor') => k.box(m, x0, x1, -.05, 0, z0, z1);
      S(-5.15, -1.7, -6.15, 4); S(-1.7, 1, 1.4, 4); S(-1.7, 1, -6.15, -1.6); S(1, 1.9, -6.15, 4); S(1.9, 5.15, -6.15, -1.9, 'floorB'); S(1.9, 5.15, .4, 4, 'floorB'); S(1.9, 5.15, -1.9, .4, 'bathT'); S(-5.18, 5.18, 4, 5.68, 'granite'); k.box('paver', -1.7, 1, -.03, .012, -1.6, 1.4);
      for (const [a, b, c, d] of [[-1.76, 1.06, 1.36, 1.5], [-1.76, 1.06, -1.7, -1.56], [-1.8, -1.66, -1.7, 1.5], [.96, 1.1, -1.7, 1.5]]) k.box('granite', a, b, -.02, .1, c, d);
      k.soft('wallT', .62, .72, .62, -.35, .36, -.1, .03); k.soft('wallT', .8, .1, .8, -.35, .05, -.1, .03); k.soft('wallT', .74, .08, .74, -.35, .74, -.1, .03); k.cube('art', .24, .24, .02, -.35, .42, .215, 0, 0, Math.PI / 4); leaves(k, 'leafS', -.35, 1.12, -.1, .3, .34, 46, .22);
      k.box('slab', -1.6, 1.0, -.27, -.16, 5.6, 5.95); k.box('slab', -1.6, 1.0, -.4, -.27, 5.6, 6.3);
      for (const [a, b] of [[-4.55, -2.95], [2.95, 4.55]]) { k.box('white', a, b, 0, .42, 5.05, 5.55); k.box('granite', a - .02, b + .02, .42, .47, 5.02, 5.58); }
    },
    extra(k) { for (const x of [-1.7, 1]) for (const z of [-1.6, 1.4]) { k.box('granite', x - .15, x + .15, 0, .3, z - .15, z + .15); k.cyl('teak', .1, .075, 2.4, x, 1.5, z, 18); k.box('teak', x - .32, x + .32, 2.68, 2.8, z - .07, z + .07); k.box('teak', x - .07, x + .07, 2.68, 2.8, z - .32, z + .32); } },
    furn: [['rug', -2.95, 2.2], ['sofa', -4.38, 2.2, hip], ['table', -2.85, 2.15, hip], ['chair', -2.4, 3.35, .5], ['plant', -4.5, .75], ['swing', -2.9, -.55, .3], ['dining', 0, -3.7], ['counter', -3.45, -5.58], ['hob', -4.58, -4.25], ['pooja', -4.3, -2.7], ['bed', 3.85, 2.25, -hip], ['wardrobe', 2.95, .8, -hip], ['bed', 3.85, -4.25, -hip], ['wardrobe', 2.95, -2.3, hip], ['wc', 4.35, -1.45], ['basin', 3.0, -1.55]],
    lamps: [[-3.2, 2.9, 1.6], [0, 2.9, 4.9], [3.4, 2.9, 2.2]],
    upper(k) {
      const O = [-5.75, 5.75, -6.75, 6.3], R = [-3.35, 3.0, -3.85, 3.15], I = [-1.45, .75, -1.35, 1.15], ye = -.22, yr = 1.45, yi = -.12;
      const P = (r, a, b, y) => [r[a], y, r[2 + b]]; // outer slopes, then slopes that drain into the courtyard
      quad(k, 'tile', P(O, 0, 1, ye), P(O, 1, 1, ye), P(R, 1, 1, yr), P(R, 0, 1, yr)); quad(k, 'tile', P(O, 1, 0, ye), P(O, 0, 0, ye), P(R, 0, 0, yr), P(R, 1, 0, yr)); quad(k, 'tile', P(O, 0, 0, ye), P(O, 0, 1, ye), P(R, 0, 1, yr), P(R, 0, 0, yr)); quad(k, 'tile', P(O, 1, 1, ye), P(O, 1, 0, ye), P(R, 1, 0, yr), P(R, 1, 1, yr));
      quad(k, 'tile', P(I, 1, 1, yi), P(I, 0, 1, yi), P(R, 0, 1, yr), P(R, 1, 1, yr)); quad(k, 'tile', P(I, 0, 0, yi), P(I, 1, 0, yi), P(R, 1, 0, yr), P(R, 0, 0, yr)); quad(k, 'tile', P(I, 0, 1, yi), P(I, 0, 0, yi), P(R, 0, 0, yr), P(R, 0, 1, yr)); quad(k, 'tile', P(I, 1, 0, yi), P(I, 1, 1, yi), P(R, 1, 1, yr), P(R, 1, 0, yr));
      for (const z of [R[2], R[3]]) k.cyl('tile', .1, .1, R[1] - R[0], (R[0] + R[1]) / 2, yr, z, 10, 0, hip); for (const x of [R[0], R[1]]) k.cyl('tile', .1, .1, R[3] - R[2], x, yr, (R[2] + R[3]) / 2, 10, hip);
      for (const [x, z] of [[R[0], R[2]], [R[1], R[2]], [R[0], R[3]], [R[1], R[3]]]) k.ball('tile', .15, x, yr + .05, z);
      k.box('teak', -5.1, 5.1, -.42, -.24, 5.2, 5.4);
    },
    elev(parent, o) {
      const out = {}, X = [-4.7, -2.8, -1.35, .75, 2.8, 4.7], mk = (n, f) => { const k = new Kit(parent, o); f(k); k.done(); out[n] = k.g; };
      mk('classic', k => { for (const x of X) { k.box('granite', x - .18, x + .18, -3.17, -2.8, 5.12, 5.48); k.cyl('teak', .13, .09, 2.35, x, -1.6, 5.3, 20); k.soft('teak', .3, .1, .3, x, -2.72, 5.3, .04); k.box('teak', x - .4, x + .4, -.52, -.4, 5.22, 5.38); } k.box('ext2', -5.12, 5.12, -3.17, -2.55, 4.1, 4.13); });
      mk('white', k => { for (const x of X) col(k, x, 5.3, -3.15, -.4); for (const a of [-4.35, -2.45, 1.05, 3.1]) for (let i = 0; i < 6; i++) if (a < -2.5 ? a + i * .22 < -3 : a > 1 && a < 2 ? a + i * .22 < 2.5 : a < 0 ? a + i * .22 < -1.6 : 0) k.geo('white', BAL, a + i * .22, -2.3, 5.3); for (const x of [-4.2, -2.4, 2.55, 4.35]) k.soft('teak', .28, 1.55, .05, x, -1.7, 4.14, .01); k.box('white', -5.1, 5.1, -.24, -.12, 5.3, 5.7); });
      mk('stone', k => { for (const x of X) { k.box('stoneC', x - .2, x + .2, -3.17, -.4, 5.1, 5.5); } k.box('stoneC', -5.13, -1.1, -3.17, -2.45, 4.1, 4.2); k.box('stoneC', .5, 5.13, -3.17, -2.45, 4.1, 4.2); for (const s of [-1, 1]) k.box('stoneC', s * 5.1 - .05, s * 5.1 + .05, -3.17, -2.45, -6.1, 4.1); });
      return out;
    },
    styles: { classic: ['#f6e3bf', '#a63a26'], white: ['#eef1f0', '#6c7a80'], stone: ['#dcd6ca', '#5a5148'] }, wall: '#e0a02c',
    views: { living: [[-1.3, 2, -.9], [-4.1, 1.3, 2.6]], courtyard: [[-3.9, 2, 3.4], [.4, 1.3, -1.1]], kitchen: [[-2.2, 2, -3.3], [-4.3, 1.15, -5.6]], bedroom: [[2.25, 1.95, 3.6], [4.4, .9, 1.3]] }
  }
};
function tank(k, x, y, z) { k.box('slab', x - .6, x + .6, y, y + .5, z - .6, z + .6); k.cyl('black', .55, .55, .9, x, y + .95, z, 24); k.cyl('black', .55, .2, .22, x, y + 1.5, z, 24); }
function fan(k, x, z) { k.box('teak', x - .04, x + .04, -.32, -.24, z - .04, z + .04); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .4; k.cube('teak', .62, .012, .13, x + Math.cos(a) * .42, -.36, z + Math.sin(a) * .42, -a); } }
function pendants(k, a, b, z) { for (const x of [a, b]) { k.cyl('black', .006, .006, .75, x, -.55, z, 6); k.cyl('art', .17, .05, .2, x, -1.0, z, 24); k.ball('lamp', .06, x, -1.08, z); } }
F.dining4 = k => { k.blob(2, 1.6, 0, 0); k.soft('teak', 1.2, .05, .75, 0, .75, 0, .02); for (const x of [-.5, .5]) for (const z of [-.28, .28]) k.cyl('teak', .022, .03, .73, x, .365, z, 8); k.cyl('white', .1, .16, .06, 0, .8, 0, 24); k.ball('cush', .055, 0, .85, 0); for (const s of [-1, 1]) for (const x of [-.32, .32]) { k.soft('cush2', .4, .07, .4, x, .46, s * .58, .03); k.soft('teak', .4, .3, .035, x, .8, s * .78, .015); for (const u of [-.16, .16]) for (const v of [-.16, .16]) k.cyl('teak', .014, .016, .44, x + u, .22, s * .58 + v, 6); } };
F.swing = k => { k.blob(2, 1, 0, 0); k.soft('teak', 1.6, .08, .62, 0, .5, 0, .02); k.soft('cush2', 1.5, .08, .54, 0, .57, 0, .035); for (const x of [-.68, .68]) for (const z of [-.24, .24]) k.cyl('steel', .012, .012, 2.7, x, 1.88, z, 6); k.soft('cush', .4, .36, .14, -.5, .78, -.12, .06, 0, -.25); };

/* one live home: plan, walls, furniture, upper part, elevations and garden, each animated by a number from 0 to 1 */
class Home {
  constructor(scene, id) {
    const d = this.d = HOMES[id]; this.id = id; this.x = d.x; this.m = id === 'duplex' ? { ext: M.ext, ext2: M.ext2, accent: M.accent, floor: M.floor } : ownMats('@' + id); const o = this.o = { m: this.m };
    this.g = new T.Group(); this.g.position.x = d.x; scene.add(this.g); const h = this.h = new T.Group(); this.g.add(h);
    const pm = this.pm = PLANM.clone(); pm.uniforms.map.value = planTexture(d); const pg = new T.PlaneGeometry(16.4, 16.4); pg.rotateX(-hip); this.plan = new T.Mesh(pg, pm); this.plan.renderOrder = 2; this.g.add(this.plan);
    const b = new Kit(h, o); d.base(b); b.done(); this.base = b.g;
    this.walls = d.walls.map(w => { const k = new Kit(h, o); wall(k, w, H, 0); k.done(); k.g.userData.d = ((w[0] === 'x' ? (w[2] + w[3]) / 2 + w[1] : w[1] + (w[2] + w[3]) / 2) + 10) / 20; return k.g; });
    { const k = new Kit(h, o); d.extra(k); k.done(); k.g.userData.d = .85; this.walls.push(k.g); }
    this.doors = []; for (const [ax, c, , , ops] of d.walls) for (const [p, w, , hd, kind] of ops) if (kind === 'main' || kind === 'door') { const M0 = kind === 'main', k = new Kit(h, o), W = w - .12, m = M0 || w > .8 ? 'teak' : 'white'; k.box(m, 0, W, .01, hd - .06, -.022, .022); k.box('steel', W - .1, W - .06, .95, 1.15, -.06, .06); if (M0) for (const y of [.25, 1.25]) k.box('walnut', .15, W - .15, y, y + .8, -.034, .034); k.done(); const q = p - w / 2 + .06; k.g.position.set(ax === 'x' ? q : c, 0, ax === 'x' ? c : q); const r = ax === 'x' ? 0 : -hip; k.g.userData = { r, o: M0 ? 0 : ax === 'x' ? 1.2 : -.5, main: M0 }; this.doors.push(k.g); }
    this.items = d.furn.map(([n, x, z, r = 0], i) => { const k = new Kit(h, o); k.g.position.set(x, 0, z); k.g.rotation.y = r; F[n](k); k.done(); k.g.userData.x = i / d.furn.length; return k.g; });
    this.upper = new T.Group(); h.add(this.upper); const U0 = new T.Group(); U0.position.y = F1; this.upper.add(U0); const uk = new Kit(U0, o); this.top = d.upper(uk, U0, o); uk.done(); this.ev = d.elev(U0, o);
    this.plot = site(this.g, o, d.gate, d.hedge, d.tree); this.pick = { wall: d.wall, floor: 'marble' }; this.style(Object.keys(d.styles)[0]); this.wall(d.wall);
  }
  style(n) { for (const k in this.ev) this.ev[k].visible = k === n; if (this.top) this.top.visible = n !== 'classic'; const [a, b] = this.d.styles[n]; this.m.ext.color.set(a); this.m.ext2.color.set(b); Object.assign(this.pick, { style: n, out: a }); return a; }
  outside(c) { this.m.ext.color.set(c); this.pick.out = c; } wall(c) { this.m.accent.color.set(c); this.pick.wall = c; }
  floor(n) { const [t, c, r] = FLR[n], f = this.m.floor; f.map = tx(t); f.color.set(c); f.roughness = r; f.needsUpdate = true; this.pick.floor = n; }
  set(plan, rise, furn, up, door, fade) {
    const y = PH * ease(rise * 1.6), a = (1 - ease((furn - .2) * 2.5)) * (1 - fade); this.h.position.y = y; this.base.visible = rise > .002; this.plan.position.y = y + .032 + (rise > .002 ? .004 : 0); this.pm.uniforms.r.value = clamp(plan); this.pm.uniforms.a.value = a; this.plan.visible = a > .01 && plan > 0;
    for (const g of this.walls) { const t = ease((rise - .12 - g.userData.d * .4) / .46); g.visible = t > .001; g.scale.y = Math.max(t, .001); }
    for (const g of this.doors) { const t = ease((rise - .75) / .25), u = g.userData; g.visible = t > .01; g.scale.y = Math.max(.01, t); g.rotation.y = u.r + (u.main ? 1.45 * door : u.o); }
    for (const g of this.items) { const t = back((furn - g.userData.x * .6) / .4); g.visible = t > .02; g.scale.setScalar(Math.max(.02, t)); }
    this.upper.visible = up > .015; this.upper.position.y = 15 * (1 - ease(up)) ** 1.2;
  }
  grow(b, plan = 1) { this.set(plan * clamp(b / .16), clamp((b - .14) / .36), clamp((b - .46) / .26), clamp((b - .7) / .28), 0, 0); }
}
const FLR = { marble: ['marble', '#ffffff', .16], wood: ['wood', '#c08a58', .42], oxide: ['oxide', '#a63a26', .2] };
/* ---------- the 2D drawing ---------- */
const ft = m => { let i = Math.round(m * 39.37), f = Math.floor(i / 12); i -= f * 12; return i ? `${f}'${i}"` : `${f}'`; };
function planTexture(d, raw) {
  const S = 2048, R = 16.4, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = S / R, X = v => S / 2 + v * k, F = '"Anek Telugu","Anek Latin",system-ui,sans-serif';
  g.strokeStyle = g.fillStyle = '#fff'; const ln = (x0, z0, x1, z1, w = 2) => { g.lineWidth = w; g.beginPath(); g.moveTo(X(x0), X(z0)); g.lineTo(X(x1), X(z1)); g.stroke(); }, bx = (x0, z0, x1, z1, w = 2) => { g.lineWidth = w; g.strokeRect(X(x0), X(z0), (x1 - x0) * k, (z1 - z0) * k); };
  g.setLineDash([22, 12]); bx(-6.05, -7.6, 6.05, 7.6, 2.5); g.setLineDash([]);
  g.globalAlpha = .62; // furniture, thin
  for (const m of d.marks) bx(...m);
  if (d.stairs) { for (let i = 0; i < 10; i++) { ln(2.3, -.0 + i * .23, 3.3, -.0 + i * .23, 1.6); ln(3.4, -.0 + i * .23, 4.4, -.0 + i * .23, 1.6); } ln(3.35, 0, 3.35, 2.1, 2); } g.globalAlpha = 1;
  for (const [ax, q, a, b, ops, side] of d.walls) {
    const t = side ? .2 : .12, x = ax === 'x', e = t / 2, r = (u0, u1) => x ? g.fillRect(X(u0), X(q - e), (u1 - u0) * k, t * k) : g.fillRect(X(q - e), X(u0), t * k, (u1 - u0) * k), L = (u0, o0, u1, o1, w) => x ? ln(u0, q + o0, u1, q + o1, w) : ln(q + o0, u0, q + o1, u1, w);
    let u = a - e; for (const [p, w, , , kind] of [...ops].sort((m, n) => m[0] - n[0])) { const A = p - w / 2, B = p + w / 2; r(u, A); u = B;
      if (kind === 'win') { L(A, -e, B, -e, 2.5); L(A, 0, B, 0, 2.5); L(A, e, B, e, 2.5); } else if (kind !== 'open') { const s = kind === 'main' ? -1 : ax === 'x' ? -1 : 1; L(A, 0, A, s * w, 5); g.lineWidth = 2; g.beginPath(); if (x) g.arc(X(A), X(q), w * k, s < 0 ? -Math.PI / 2 : 0, s < 0 ? 0 : Math.PI / 2); else g.arc(X(q), X(A), w * k, 0, Math.PI / 2); g.stroke(); } }
    r(u, b + e);
  }
  for (const [x, z] of d.posts) g.fillRect(X(x) - 15, X(z) - 15, 30, 30);
  g.textAlign = 'center'; for (const [n, x0, x1, z0, z1, x, z, sm] of d.rooms) { const s = sm ? 26 : 38; g.font = `600 ${s}px ${F}`; const t = `${ft(x1 - x0)} × ${ft(z1 - z0)}`; g.globalCompositeOperation = 'destination-out'; const w = Math.max(g.measureText(n).width, g.measureText(t).width * .74) + 18; g.fillRect(X(x) - w / 2, X(z) - s, w, s * 2.05); g.globalCompositeOperation = 'source-over'; g.fillText(n, X(x), X(z)); g.font = `400 ${s * .74}px ${F}`; g.fillText(t, X(x), X(z) + s * .85); }
  g.font = `500 32px ${F}`; const dim = (x0, z0, x1, z1, t, v) => { ln(x0, z0, x1, z1, 2); for (const [x, z] of [[x0, z0], [x1, z1]]) ln(x - .09, z + .09, x + .09, z - .09, 4); g.save(); g.translate(X((x0 + x1) / 2), X((z0 + z1) / 2)); if (v) g.rotate(-Math.PI / 2); g.fillText(t, 0, -12); g.restore(); };
  { const X0 = Math.min(...d.walls.map(w => w[0] === 'z' ? w[1] : 9)), X1 = -X0, Z0 = Math.min(...d.walls.map(w => w[0] === 'x' ? w[1] : 9)); dim(X0, Z0 - .75, X1, Z0 - .75, ft(X1 - X0)); dim(X0 - .72, Z0, X0 - .72, 5.5, ft(5.5 - Z0), 1); g.fillText('Road', X(-3), X(7.98)); }
  if (raw) return c;
  const t = new T.CanvasTexture(c); t.anisotropy = aniso; t.colorSpace = T.SRGBColorSpace; return t;
}

/* ---------- world ---------- */
const BLUE = [29, 63, 216]; let PLANM;
const lerpRGB = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), css = c => `rgb(${c.map(Math.round).join()})`;
window.Home3D = function (canvas, opt = {}) {
  const small = Math.min(innerWidth, innerHeight) < 600, bg = opt.bg;
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep });
  R.setClearColor(0, 0); R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2)); aniso = Math.min(8, R.capabilities.getMaxAnisotropy());
  const S = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 500);
  materials();
  // reflections come from a small sky box
  { const E = new T.Scene(); E.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float y=normalize(p).y;vec3 c=y>0.?mix(vec3(1.15,1.1,1.02),vec3(.42,.62,.98),pow(y,.6)):mix(vec3(.85,.8,.72),vec3(.5,.46,.4),-y);float s=max(dot(normalize(p),normalize(vec3(-.6,.7,.7))),0.);c+=vec3(1.,.9,.7)*pow(s,60.)*9.;gl_FragColor=vec4(c,1.);}' }))); const P = new T.PMREMGenerator(R); S.environment = P.fromScene(E, .02).texture; P.dispose(); }
  const sun = new T.DirectionalLight('#fff1d8', 3), hemi = new T.HemisphereLight('#dfeaff', '#cbb79c', .5); sun.castShadow = true; sun.shadow.mapSize.set(small ? 1536 : 2560, small ? 1536 : 2560); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; S.add(sun, sun.target, hemi);
  const lamps = [[9, 16], [7, 12], [6, 9]].map(([d, p]) => { const l = new T.PointLight('#ffc98a', 0, d, 1.6); l.userData.p = p; S.add(l); return l; });

  const flat = (w, h, m, y, par = S) => { const g = new T.PlaneGeometry(w, h); g.rotateX(-hip); const o = new T.Mesh(g, m); o.position.y = y; par.add(o); return o; };
  const grid = flat(90, 90, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 1 }, c: { value: new T.Vector2() } }, vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform float a;uniform vec2 c;float l(vec2 q,float s,float w){vec2 f=abs(fract(q/s-.5)-.5)*s;vec2 d=fwidth(q);vec2 v=1.-smoothstep(d*w,d*(w+1.),f);return max(v.x,v.y);}void main(){float r=1.-smoothstep(9.,36.,length(p.xz-c));gl_FragColor=vec4(1.,1.,1.,a*r*max(l(p.xz,1.,.2)*.11,l(p.xz,5.,.4)*.2));}' }), -.03);
  const catcher = flat(110, 110, new T.ShadowMaterial({ color: '#06124f', opacity: .34, depthWrite: false }), -.02); catcher.receiveShadow = true;
  const earthM = new T.MeshStandardMaterial({ map: tx('earth'), roughness: 1, transparent: true }), eR = { value: 16 }, eC = { value: new T.Vector2() }; earthM.onBeforeCompile = s => { s.uniforms.uSweep = U.sweep; s.uniforms.uR = eR; s.uniforms.uC = eC; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform float uSweep;uniform float uR;uniform vec2 uC;').replace('#include <color_fragment>', '#include <color_fragment>\nif(vWP.x*.86+vWP.z*.38>uSweep)discard; diffuseColor.a*=1.-smoothstep(uR*.45,uR,length(vWP.xz-uC));'); };
  const earth = flat(240, 240, earthM, -.06); { const u = earth.geometry.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * 240, u.getY(i) * 240); } earth.receiveShadow = true;

  PLANM = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: null }, r: { value: 0 }, a: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D map;uniform float r,a;void main(){vec4 c=texture2D(map,u);float d=u.x*.55+(1.-u.y)*.45;float k=smoothstep(r*1.12-.1,r*1.12-.12,d);float e=smoothstep(.035,0.,abs(d-r*1.12+.11))*step(r,.995);gl_FragColor=vec4(mix(vec3(1.),vec3(1.,.72,.1),e),c.a*k*a);}' });
  const homes = { duplex: new Home(S, 'duplex') }, need = id => homes[id] ||= new Home(S, id);
  const st = street(S);

  /* the wall that gets moved, then broken */
  const BR = 15 * 9, brick = new T.InstancedMesh(new T.BoxGeometry(.235, .285, .14), new T.MeshStandardMaterial({ color: '#ffb21a', roughness: .8 }), BR); brick.castShadow = true; brick.frustumCulled = false; S.add(brick);
  const br = [...Array(BR)].map((_, i) => ({ x: -4.3 + (i % 15) * .245, y: Math.floor(i / 15), a: rnd() * 6.3, s: .5 + rnd(), t: rnd() })), mt = new T.Object3D();
  function bricks(s) { brick.visible = s.brick > .01; if (!brick.visible) return; const k = ease(s.bk); br.forEach((b, i) => { const h = clamp(s.bh * 9 - b.y), f = clamp(k * 1.5 - b.t * .3 - (9 - b.y) * .02), y0 = b.y * .3 + .15; mt.position.set(b.x + Math.cos(b.a) * b.s * f * 1.3, PH * ease(s.rise * 1.6) + mix(y0 * Math.max(.02, Math.min(1, s.bh * 1)), .12, ease(f * f)) + Math.sin(f * 3.14) * .5, 1 + s.mv + (b.t - .3) * 3.6 * f); mt.rotation.set(f * b.a, f * b.s * 4, f * b.t * 5); mt.scale.set(1, Math.max(.05, h), 1).multiplyScalar(s.brick); mt.updateMatrix(); brick.setMatrixAt(i, mt.matrix); }); brick.instanceMatrix.needsUpdate = true; }

  /* the phone the courtyard home stands on */
  const phone = new T.Group(); phone.position.x = 120; S.add(phone); { const k = new Kit(phone); const sc = (m, w, d, r, y, h) => { const s = new T.Shape(), a = w / 2, b = d / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); const g = new T.ExtrudeGeometry(s, { depth: h, bevelSize: .12, bevelThickness: .12, bevelSegments: 3, curveSegments: 12 }); g.rotateX(-hip); k.geo(m, g, 0, y, 0); }; M.case = new T.MeshStandardMaterial({ color: '#0d1a4d', roughness: .3, metalness: .5 }); M.screen = new T.MeshStandardMaterial({ color: '#3f63f5', roughness: .35 }); M.bar = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }); M.go = new T.MeshBasicMaterial({ color: '#ffb21a', toneMapped: false }); sc('case', 14.6, 27, 2, -.9, .7); sc('screen', 13.7, 26, 1.6, -.17, .02); k.soft('case', 4, .1, .9, 0, -.02, -11.9, .3); k.soft('go', 9.5, .06, 1.7, 0, 0, 10.6, .4); for (const x of [-4.4, -2.7, 2.7, 4.4]) k.box('bar', x - .35, x + .35, -.02, 0, -10.2, -9.9); k.done(); }
  const phoneLift = .95;

  /* five homes for the builder pack: walls only, merged, so they stay light */
  const row = new T.Group(); row.position.x = -60; S.add(row); let rowOn = false; const rowG = [];
  function buildRow() { rowOn = true; const sh = {}; for (const id of ['duplex', 'single', 'court']) { const d = HOMES[id], o = { m: ownMats('#' + id) }, g = new T.Group(), h = new T.Group(); h.position.y = PH; g.add(h); const k = new Kit(h, o); d.base(k); d.walls.forEach(w => wall(k, w, H, 0, false)); k.done(); const u = new T.Group(); u.position.y = F1; h.add(u); const uk = new Kit(u, o), top = d.upper(uk, u, o); uk.done(); const st = { duplex: 'modern', single: 'classic', court: 'white' }[id], ev = d.elev(u, o); for (const n in ev) if (n !== st) u.remove(ev[n]); if (top && st === 'classic') u.remove(top); o.m.ext.color.set({ duplex: '#cfdbe4', single: '#f2cda0', court: '#f6f2e8' }[id]); o.m.ext2.color.set(d.styles[st][1]); site(g, o, d.gate, d.hedge, d.tree); sh[id] = g; }
    ['single', 'duplex', 'court', 'duplex', 'single'].forEach((id, i) => { const c = rowG.some(g => g.userData.id === id) ? sh[id].clone() : sh[id]; c.userData.id = id; c.scale.setScalar(.62); c.position.set((i - 2) * 8.6, 0, i % 2 ? -4.2 : 2); row.add(c); rowG.push(c); }); }

  /* the empty plot that carries the visitor's name */
  const plot = new T.Group(); plot.position.x = -130; S.add(plot); const pc = document.createElement('canvas'); pc.width = 1024; pc.height = 1280; const pt = new T.CanvasTexture(pc); pt.colorSpace = T.SRGBColorSpace; pt.anisotropy = aniso; const pmat = new T.MeshBasicMaterial({ map: pt, transparent: true, depthWrite: false, toneMapped: false }); flat(12, 15, pmat, .01, plot);

  /* the logo as a real folding sheet, golden ratio proportions */
  const PHI = (1 + 5 ** .5) / 2, RT = PHI ** .5, logo = new T.Group(); logo.position.set(-190, 0, 0); S.add(logo); const seg = [[RT, '#ffffff'], [1, '#ffb21a'], [Math.hypot(RT / 2, 1 / PHI), '#ffcb57'], [Math.hypot(RT / 2, 1 / PHI), '#ffb21a'], [1, '#e08a00']].map(([L, c]) => { const m = new T.Mesh(new T.BoxGeometry(L, .035, PHI), new T.MeshStandardMaterial({ color: c, roughness: .6, envMapIntensity: .6 })); m.castShadow = m.receiveShadow = true; logo.add(m); m.userData.L = L; return m; });
  { const lp = flat(RT * .82, PHI * .82, new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: tex(512, 640, [1, 1], (g, w, h) => { g.strokeStyle = '#1d3fd8'; g.lineWidth = 22; g.lineCap = 'square'; const P = (...a) => { g.beginPath(); a.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](20 + x * (w - 40), 20 + y * (h - 40))); g.stroke(); }; P([0, 0], [1, 0], [1, 1], [0, 1], [0, .62]); P([0, .4], [0, 0]); P([0, .4], [.5, .4], [.5, 0]); P([.5, .62], [.5, 1]); }) }), .02, seg[0]); lp.renderOrder = 2; }
  function fold(f) { const sl = Math.atan(1 / PHI / (RT / 2)), rel = [0, hip, sl - hip, -2 * sl, sl - hip]; let x = RT / 2, y = .02, a = 0; seg.forEach((m, i) => { a += rel[i] * ease(f * 1.6 - (i - 1) * .15); const dx = i ? -Math.cos(a) : 0, dy = i ? Math.sin(a) : 0, L = m.userData.L; if (!i) { m.position.set(x + RT / 2, y, 0); return; } m.position.set(x + dx * L / 2, y + dy * L / 2, 0); m.rotation.z = -a; x += dx * L; y += dy * L; }); }

  /* words that stand inside the scene */
  const labels = {}, LM = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { map: { value: null }, r: { value: 0 }, n: { value: 1 }, c: { value: new T.Color() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D map;uniform float r,n;uniform vec3 c;void main(){float ln=floor((1.-u.y)*n);float d=(ln*.55+u.x)/(n*.55+.45);float w=r*1.25;float k=smoothstep(w,w-.2,d);vec2 q=u;q.y-=(1.-k)*.06;float a=texture2D(map,q).a*k;gl_FragColor=vec4(c,a);\n#include <colorspace_fragment>\n}' });
  function setLabels(defs) {
    for (const d of defs) {
      const c = document.createElement('canvas'), g = c.getContext('2d'), px = 150, fam = '"Anek Telugu","Anek Latin","Noto Sans Telugu",sans-serif', lh = d.te ? 1.32 : 1.06, fz = i => i >= d.lines.length ? px * .42 : px, all = [...d.lines, ...(d.sub || [])], ft_ = i => { g.font = `${i >= d.lines.length ? 500 : 680} ${fz(i)}px ${fam}`; if ('fontStretch' in g) g.fontStretch = d.te || i >= d.lines.length ? 'normal' : 'semi-expanded'; if ('letterSpacing' in g) g.letterSpacing = d.te || i >= d.lines.length ? '0px' : '-3px'; };
      const wd = Math.max(...all.map((t, i) => { ft_(i); return g.measureText(t).width; })) + 20, hs = all.map((_, i) => fz(i) * (i >= d.lines.length ? 1.5 : lh)), hh = hs.reduce((a, b) => a + b, 0) + px * .3, q = Math.min(1, 2048 / wd); c.width = wd * q; c.height = hh * q; g.scale(q, q); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = d.align || 'left'; let y = 0; all.forEach((t, i) => { ft_(i); y += hs[i]; g.fillText(t, d.align === 'center' ? wd / 2 : 6, y - fz(i) * (d.te ? .28 : .16)); });
      const t = new T.CanvasTexture(c); t.anisotropy = aniso; let m = labels[d.id]; if (!m) { m = labels[d.id] = new T.Mesh(new T.PlaneGeometry(1, 1), LM.clone()); m.renderOrder = 2; S.add(m); m.frustumCulled = false; } else m.material.uniforms.map.value.dispose();
      let w = d.w, h = w * c.height / c.width * (d.stretch || 1); if (d.maxH && h > d.maxH) { w *= d.maxH / h; h = d.maxH; } m.userData = { d, w, h }; m.scale.set(w, h, 1); m.material.uniforms.map.value = t; m.material.uniforms.n.value = all.length; m.material.uniforms.c.value.set(d.color); const [x, yy, z] = d.at;
      m.rotation.set(0, 0, 0); if (d.on === 'ground') { m.rotation.set(-hip, 0, d.turn || 0); m.position.set(x + (d.align === 'center' || d.turn ? 0 : w / 2), yy, z + (d.turn ? 0 : h / 2)); } else if (d.on === 'left') { m.rotation.y = hip; m.position.set(x, yy, z); } else { m.rotation.y = d.turn || 0; m.position.set(x + (d.align === 'center' ? 0 : w / 2), yy, z); }
    } api.dirty();
  }
  function plotName(name, sub) { const g = pc.getContext('2d'), w = 1024, h = 1280; g.clearRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 5; g.setLineDash([34, 20]); g.strokeRect(20, 20, w - 40, h - 40); g.setLineDash([]); for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { g.beginPath(); g.arc(x, y, 14, 0, 7); g.fillStyle = '#ffb21a'; g.fill(); } g.fillStyle = '#fff'; g.textAlign = 'center'; let f = 130; do { g.font = `660 ${f}px "Anek Telugu","Anek Latin",sans-serif`; f -= 6; } while (g.measureText(name).width > w - 130 && f > 30); g.fillText(name, w / 2, h / 2); g.font = '500 46px "Anek Telugu","Anek Latin",sans-serif'; g.fillText(sub, w / 2, h / 2 + 86); pt.needsUpdate = true; api.dirty(); }

  let dirty = true, W = 1, HH = 1; const pv = new T.Vector3(), nightC = new T.Color('#8fa4ff');
  const api = {
    HOMES, home: need, info: R.info, setLabels, plotName, planCanvas: id => planTexture(HOMES[id], 1), warm() { need('single'); need('court'); if (!rowOn) buildRow(); },
    dirty() { dirty = true; R.shadowMap.needsUpdate = true; }, needs: () => dirty,
    lighter() { const p = R.getPixelRatio(); if (p > 1) { R.setPixelRatio(Math.max(1, p * .75)); api.size(W, HH); } },
    size(w, h) { W = w; HH = h; R.setSize(w, h, false); dirty = true; },
    screen(x, y, z) { pv.set(x, y, z).project(cam); return [(pv.x + 1) / 2 * W, (1 - pv.y) / 2 * HH]; },
    render(s) {
      dirty = false; const wide = W / HH, main = s.main || 'duplex', cx = s.solo ? HOMES[main].x : 0, tX = s.at[0], n = clamp(s.night), sv = clamp(s.street), p = clamp(s.paint);
      const day = clamp(s.day ?? ease((p - .1) / .7)), sh = JSON.stringify([s.rise, s.up, s.furn, sv, s.door, n, s.bs, s.bc, s.bk, s.mv, s.bh, s.brick, s.ph, s.lg, s.row, Math.round(tX / 8), main].map(v => typeof v === 'number' ? Math.round(v * 300) : v));
      if (sh !== api._sh) { api._sh = sh; R.shadowMap.needsUpdate = true; }
      U.sweep.value = p >= 1 && !s.sw ? 1e5 : cx * .86 + mix(-24, 24, p) + (s.sw || 0); U.night.value = n;
      for (const id in homes) { const h = homes[id], x = h.x; h.g.visible = s.solo ? id === main : Math.abs(x - tX) < 48; if (!h.g.visible) continue; if (id === main) { h.set(s.plan, s.rise, s.furn, s.up, s.door, Math.min(1, Math.max(ease(p * 5), ease(s.up), ease((s.sw - 10) / 20)))); h.plot.visible = p > 0; } else { const b = id === 'single' ? s.bs : s.bc; h.grow(b); h.plot.visible = b > .42; } }
      if (homes.court) homes.court.g.position.y = s.solo ? 0 : phoneLift * ease(s.ph); phone.visible = !s.solo && s.ph > .01 && Math.abs(120 - tX) < 48; phone.position.y = phoneLift - .02 - 7 * (1 - ease(s.ph)); 
      row.visible = rowOn && !s.solo && Math.abs(-60 - tX) < 58; if (row.visible) rowG.forEach((g, i) => { const t = back(clamp((s.row - Math.abs(i - 2) * .14) / .5)); g.scale.set(.62, Math.max(.001, .62 * t), .62); g.visible = t > .01; });
      plot.visible = Math.abs(-130 - tX) < 40; pmat.opacity = clamp(s.pl); logo.visible = Math.abs(-190 - tX) < 30; if (logo.visible) { logo.scale.setScalar(4.1); logo.rotation.y = s.lr || 0; fold(clamp(s.lg)); } bricks(s);
      for (const id in labels) { const m = labels[id], r = s.tx?.[id] || 0; m.visible = r > .002 && !s.solo; m.material.uniforms.r.value = r; }
      grid.material.uniforms.a.value = (1 - ease(day * 1.4)); grid.visible = day < .8; grid.position.x = catcher.position.x = Math.round(tX); grid.material.uniforms.c.value.set(tX, 0); catcher.material.opacity = .34 * (1 - ease((day - .3) * 2)); catcher.visible = day < .8; catcher.position.y = phone.visible ? -.02 : -.02;
      earth.visible = p > 0 && day > .001 && !(s.sw); earth.position.x = cx; eR.value = mix(17, 95, ease(sv)); eC.value.set(cx, 3);
      st.flat.visible = sv > .01; st.flat.position.set(cx, -.05 * (1 - sv), 0); st.flat.scale.x = Math.max(.01, ease(sv * 2)); st.G.forEach(g => { const t = ease((sv - g.userData.d) / .5); g.visible = t > .005; g.scale.y = Math.max(.005, t); g.position.x = cx; });
      sun.intensity = mix(3.5, .28, n); sun.color.set('#fff0d6').lerp(nightC, n); hemi.intensity = mix(.55, .22, n); const env = mix(.5, .16, n); if (env !== api._e) { api._e = env; for (const k in M) if (M[k].isMeshStandardMaterial) M[k].envMapIntensity = env * (k === 'glass' || k === 'rail' ? 2 : 1); earthM.envMapIntensity = env; }
      const lh = HOMES[main]; lamps.forEach((l, i) => { l.intensity = l.userData.p * n; const q = lh.lamps[i]; l.position.set(lh.x + q[0], q[1], q[2]); }); M.room.emissiveIntensity = 1.3 * n; M.curtain.emissiveIntensity = .85 * n; M.lamp.emissiveIntensity = mix(.7, 3, n); M.nwin.emissiveIntensity = .75 * n;
      R.toneMappingExposure = mix(mix(.95, 1.32, clamp(s.inside) * clamp((8 - s.eye[2]) / 5)), 1.15, n);
      const sr = sv > .02 ? 27 : row.visible ? 25 : 13; if (sun.shadow.camera.right !== sr) { Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 1, far: 90 }); sun.shadow.camera.updateProjectionMatrix(); R.shadowMap.needsUpdate = true; }
      const sx = Math.round(tX / 2) * 2; if (sun.target.position.x !== (sv > .02 || s.inside > .5 ? cx : sx)) R.shadowMap.needsUpdate = true; const S0 = sv > .02 || s.inside > .5 ? cx : sx; sun.target.position.set(S0, 1, 1); sun.position.set(S0 - 17, 26, 25);
      // camera
      let [ex, ey, ez] = s.eye, [ax, ay, az] = s.at, fov = s.fov; const dx = ex - ax, dz = ez - az;
      if (s.yaw) { const c = Math.cos(s.yaw), q = Math.sin(s.yaw); if (s.inside > .5) { ax = ex - dx * c - dz * q; az = ez + dx * q - dz * c; } else { ex = ax + dx * c + dz * q; ez = az - dx * q + dz * c; } }
      const narrow = clamp((1.25 - wide) / .75); if (s.inside > .5) fov = mix(fov, fov * 1.32, narrow); else { const f = mix(1, s.far || 1.75, narrow); ex = ax + (ex - ax) * f; ey = ay + (ey - ay) * f; ez = az + (ez - az) * f; }
      cam.fov = fov; cam.aspect = wide; cam.position.set(ex, ey, ez); cam.lookAt(ax, ay, az); const o = wide <= 1 ? [0, s.my || 0] : [(s.ox || 0) * (1 - narrow * .6), s.oy || 0]; cam.setViewOffset(W, HH, -o[0] * W, o[1] * HH, W, HH); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      for (const id in labels) { const m = labels[id]; if (m.visible && m.userData.d.on === 'back') { const l = Math.hypot(ex - ax, ez - az), d = m.userData.d; m.position.set(ax - (ex - ax) / l * d.at[2], d.at[1], az - (ez - az) / l * d.at[2]); m.rotation.y = Math.atan2(ex - ax, ez - az); } }
      if (bg) { const fx = ax - ex, fz = az - ez, fl = Math.hypot(fx, fz) || 1; const Y = e => { const [, y] = api.screen(ex + fx / fl * 300, ey + e, ez + fz / fl * 300); return clamp(y / HH * 100, -200, 300); }, steep = (ey - ay) / fl > 3, h0 = steep ? -60 : Y(0), h1 = steep ? -160 : Y(150), B = (d, e) => css(lerpRGB(BLUE, lerpRGB(d, e, n), day)); bg.style.background = `linear-gradient(${B([129, 181, 235], [52, 69, 134])} ${h1}%,${B([190, 216, 243], [150, 104, 134])} ${mix(h0, h1, .42)}%,${B([231, 241, 249], [239, 161, 124])} ${h0}%,${B([231, 241, 249], [89, 89, 137])} ${h0 + 22}%)`; }
      R.render(S, cam);
    }
  };
  return api;
};
Object.assign(window.Home3D, { clamp, mix, ease, HOMES });
})();

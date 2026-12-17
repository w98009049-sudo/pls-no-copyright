// materials.js – prozedurale PBR-Sätze und Material-Fabrik für Voltrift Royale
// Parameter (Schärfe und Stil):
//  VR.U.uSharp   (4)     Triplanar-Schärfe, höher = härtere Grenzen
//  VR.U.uStep    (3)     Stufen der Triplanar-Gewichte, niedriger = gröbere Treppen
//  VR.U.uBands   (4)     Farbstufen im Cel-Look
//  VR.U.uTile    (0.09)  Texturdichte
//  makePBR.colors        Anzahl der Farbstufen = harte Materialbänder
//  makePBR.bump          Stärke der Normal-Map
//  VR.quality.*.tex      Texturauflösung je Qualitätsstufe
// Abhängigkeit: three.js (global) und shaders.js (vorher laden)
const VR = window.VR = window.VR || {};

VR.blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
VR.blank.needsUpdate = true;

VR.quality = {
  low:    { tex: 256,  shadow: 1024, aniso: 2,  pixel: 1.0 },
  medium: { tex: 512,  shadow: 2048, aniso: 8,  pixel: 1.5 },
  high:   { tex: 1024, shadow: 4096, aniso: 16, pixel: 1.5 }
};

// Periodisches Rauschen, damit Texturen nahtlos kacheln
VR.hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
VR.pnoise = (x, y, p) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const X = ((xi % p) + p) % p, Y = ((yi % p) + p) % p, X1 = (X + 1) % p, Y1 = (Y + 1) % p;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = VR.hash(X, Y), b = VR.hash(X1, Y), c = VR.hash(X, Y1), d = VR.hash(X1, Y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
VR.pfbm = (x, y, p, o = 5) => {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < o; i++) { s += a * VR.pnoise(x * f, y * f, p * f); a *= 0.5; f *= 2; }
  return s;
};

// Gelände-Höhe, identisch zur Spiel-Formel
VR.terr = (x, z) => Math.sin(x * 0.018) * Math.cos(z * 0.022) * 9 + Math.sin((x + z) * 0.05) * 2.5 + Math.cos(x * 0.007 + z * 0.011) * 6;

// PBR-Satz: Albedo mit harten Stufen, Normal, Roughness, AO
VR.makePBR = o => {
  const N = o.res, P = o.period || 4, n = N * N;
  const H = new Float32Array(n), R = new Float32Array(n);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N * P, v = y / N * P;
    H[i] = VR.pfbm(u, v, P, 5);
    R[i] = VR.pfbm(u + 31.7, v + 9.2, P, 3);
  }
  let mn = Infinity, mx = -Infinity;
  for (const h of H) { if (h < mn) mn = h; if (h > mx) mx = h; }
  for (let i = 0; i < n; i++) H[i] = (H[i] - mn) / (mx - mn);

  const cv = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cs = { a: cv(), n: cv(), r: cv(), o: cv() }, im = {};
  for (const k in cs) im[k] = cs[k].getContext('2d').createImageData(N, N);
  const K = o.colors.length;

  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, d = i * 4;
    const c = o.colors[Math.min(K - 1, Math.floor(H[i] * K))];   // harte Farbstufen
    im.a.data.set([c[0], c[1], c[2], 255], d);
    const rv = Math.round((o.rough[0] + (o.rough[1] - o.rough[0]) * R[i]) * 255);
    im.r.data.set([rv, rv, rv, 255], d);
    const av = Math.round((0.55 + 0.45 * H[i]) * 255);
    im.o.data.set([av, av, av, 255], d);
    const hl = H[y * N + (x - 1 + N) % N], hr = H[y * N + (x + 1) % N];
    const hu = H[((y - 1 + N) % N) * N + x], hd = H[((y + 1) % N) * N + x];
    const nx = (hl - hr) * o.bump * 4, ny = (hu - hd) * o.bump * 4;
    const L = Math.hypot(nx, ny, 1);
    im.n.data.set([(nx / L * 0.5 + 0.5) * 255, (ny / L * 0.5 + 0.5) * 255, (0.5 / L + 0.5) * 255, 255], d);
  }
  for (const k in cs) cs[k].getContext('2d').putImageData(im[k], 0, 0);

  const T = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = o.aniso || 1;
    return t;
  };
  return { albedo: T(cs.a, true), normal: T(cs.n, false), rough: T(cs.r, false), ao: T(cs.o, false) };
};

VR.buildSets = (res, aniso) => ({
  grass: VR.makePBR({ res, aniso, period: 4, rough: [0.8, 0.95], bump: 1.0,
    colors: [[38, 84, 30], [56, 112, 40], [78, 134, 52], [100, 156, 66]] }),
  rock: VR.makePBR({ res, aniso, period: 4, rough: [0.7, 0.95], bump: 1.6,
    colors: [[70, 72, 80], [98, 98, 108], [124, 122, 130], [150, 146, 152]] }),
  sand: VR.makePBR({ res, aniso, period: 4, rough: [0.85, 0.95], bump: 0.6,
    colors: [[186, 166, 112], [206, 186, 132], [224, 204, 156]] })
});

// Patches anwenden. Jede Kombination aus Teilen ist eine eigene Shader-Variante,
// die erst kompiliert wird, wenn das Material gerendert wird.
VR.bake = (mat, key, tex, parts) => {
  const t = { g: (tex && tex.g) || VR.blank, r: (tex && tex.r) || VR.blank, s: (tex && tex.s) || VR.blank, n: (tex && tex.n) || VR.blank };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, VR.U, {
      uTexG: { value: t.g }, uTexR: { value: t.r }, uTexS: { value: t.s }, uNrmG: { value: t.n },
      uCel: { value: parts.includes('cel') ? 1 : 0 }
    });
    VR.helpers(s);
    parts.forEach(p => VR.patches[p](s));
  };
  mat.customProgramCacheKey = () => key;
  return mat;
};

VR.terrainMaterial = (tex, cel) => VR.bake(
  new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
  'terrain' + (cel ? '|cel' : ''), tex, cel ? ['terrain', 'nrm', 'cel'] : ['terrain', 'nrm']);

VR.rockMaterial = (set, cel) => VR.bake(
  new THREE.MeshStandardMaterial({ normalMap: set.normal, roughnessMap: set.rough, aoMap: set.ao, roughness: 1, metalness: 0 }),
  'rock' + (cel ? '|cel' : ''), { g: set.albedo, n: set.normal }, cel ? ['rock', 'nrm', 'cel'] : ['rock', 'nrm']);

VR.waterMaterial = cel => VR.bake(
  new THREE.MeshStandardMaterial({ color: 0x1d6fa8, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.85 }),
  'water' + (cel ? '|cel' : ''), null, cel ? ['water', 'cel'] : ['water']);

VR.foliageMaterial = cel => VR.bake(
  new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.8 }),
  'foliage' + (cel ? '|cel' : ''), null, cel ? ['foliage', 'cel'] : ['foliage']);
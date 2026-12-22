/* ================= 🏙️ the 3D world =================
   A little town grows inside the board ring: every tile has a lot with a landmark or a business.
   Ventures are built when bought and grow with every ⭐. Money flies around as coins,
   tokens wear what their players have achieved (cap, shield, crown, debt ball),
   and coin towers in the middle show everyone's net worth.
   Everything here is visual: the game never waits for it, and guests rebuild it from the shared state. */

/* ---------- shared geometry & a "kit" that merges many simple parts into one mesh ---------- */
const G3 = {};
/** used by many objects: disposeTree() leaves it alone */
const mark = o => { o.userData.shared = true; return o; };
function g3(){ if (G3.box) return G3;
  G3.box = mark(new THREE.BoxGeometry(1, 1, 1));
  G3.sph = mark(new THREE.SphereGeometry(1, 12, 8));
  G3.cyls = {}; G3.cones = {}; G3.tori = {};
  G3.cyl = seg => G3.cyls[seg] || (G3.cyls[seg] = mark(new THREE.CylinderGeometry(1, 1, 1, seg)));
  G3.cone = seg => G3.cones[seg] || (G3.cones[seg] = mark(new THREE.ConeGeometry(1, 1, seg)));
  G3.torus = (t, arc) => { const k = t + '|' + arc; return G3.tori[k] || (G3.tori[k] = mark(new THREE.TorusGeometry(1, t, 6, 18, arc))); };
  G3.prism = (() => { const v = [], tri = (...p) => p.forEach(q => v.push(...q));
    const a = [-.5,0,-.5], b = [-.5,0,.5], c = [-.5,1,0], d = [.5,0,-.5], e = [.5,0,.5], f = [.5,1,0];
    tri(a,b,c); tri(d,f,e); tri(b,e,f); tri(b,f,c); tri(a,c,f); tri(a,f,d); tri(a,d,e); tri(a,e,b);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; })();
  const star = new THREE.Shape(); for (let k = 0; k < 10; k++){ const r = k % 2 ? .045 : .1, a = Math.PI/2 + k*Math.PI/5; k ? star.lineTo(Math.cos(a)*r, Math.sin(a)*r) : star.moveTo(Math.cos(a)*r, Math.sin(a)*r); }
  G3.star = new THREE.ExtrudeGeometry(star, {depth:.035, bevelEnabled:false}); G3.star.translate(0, 0, -.0175);
  const sh = new THREE.Shape(); sh.moveTo(0, .12); sh.lineTo(.1, .09); sh.lineTo(.09, -.02); sh.quadraticCurveTo(.06, -.1, 0, -.13); sh.quadraticCurveTo(-.06, -.1, -.09, -.02); sh.lineTo(-.1, .09); sh.closePath();
  G3.shield = new THREE.ExtrudeGeometry(sh, {depth:.03, bevelEnabled:true, bevelThickness:.008, bevelSize:.008, bevelSegments:1}); G3.shield.translate(0, 0, -.015);
  G3.coin = new THREE.CylinderGeometry(.1, .1, .03, 16);
  G3.spark = new THREE.OctahedronGeometry(.045);
  G3.bit = new THREE.PlaneGeometry(.09, .055);
  [G3.prism, G3.star, G3.shield, G3.coin, G3.spark, G3.bit].forEach(mark);
  // simple lighting models: much cheaper per pixel than physically based ones, and gold looks like gold without a surrounding to reflect
  G3.mats = {
    matte:new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true}),
    metal:new THREE.MeshPhongMaterial({vertexColors:true, shininess:70, specular:'#77643a', emissive:'#1f1606'}),
    glow: new THREE.MeshBasicMaterial({vertexColors:true}),
    glass:new THREE.MeshPhongMaterial({vertexColors:true, shininess:90, specular:'#8fa3b8', transparent:true, opacity:.72})
  };
  G3.gold = new THREE.MeshPhongMaterial({color:'#ffc93c', shininess:80, specular:'#8f7026', emissive:'#4a3200'});
  Object.values(G3.mats).forEach(mark); mark(G3.gold);
  G3.colorMats = {};
  return G3; }
const colorMat = c => g3().colorMats[c] || (G3.colorMats[c] = mark(new THREE.MeshLambertMaterial({color:c})));
const _m4 = new THREE.Matrix4(), _q3 = new THREE.Quaternion(), _e3 = new THREE.Euler(), _v3 = new THREE.Vector3(), _s3 = new THREE.Vector3(), _c3 = new THREE.Color();

class Kit {
  constructor(seed = 1){ g3(); this.P = {matte:[], metal:[], glow:[], glass:[]}; this.mode = 'matte'; this.top = 0; this.seed = seed; }
  rnd(){ this.seed = (this.seed*16807) % 2147483647; return (this.seed - 1)/2147483646; }
  put(geo, color, p, r, s, top){ _m4.compose(_v3.set(p[0], p[1], p[2]), _q3.setFromEuler(_e3.set(r[0], r[1], r[2])), _s3.set(s[0], s[1], s[2]));
    this.P[this.mode].push({geo, color, m:_m4.clone()}); if (top > this.top) this.top = top; return this; }
  /* y is the bottom of the part */
  box(c, w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0){ return this.put(G3.box, c, [x, y + h/2, z], [rx, ry, rz], [w, h, d], y + h); }
  cyl(c, r, h, x = 0, y = 0, z = 0, seg = 10){ return this.put(G3.cyl(seg), c, [x, y + h/2, z], [0, 0, 0], [r, h, r], y + h); }
  tube(c, r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 8){ return this.put(G3.cyl(seg), c, [x, y, z], [rx, ry, rz], [r, h, r], y); }   // centred, any angle
  cone(c, r, h, x = 0, y = 0, z = 0, seg = 10, ry = 0){ return this.put(G3.cone(seg), c, [x, y + h/2, z], [0, ry, 0], [r, h, r], y + h); }
  sph(c, r, x, y, z, sx = 1, sy = 1, sz = 1){ return this.put(G3.sph, c, [x, y, z], [0, 0, 0], [r*sx, r*sy, r*sz], y + r*sy); }
  prism(c, w, h, d, x = 0, y = 0, z = 0, ry = 0){ return this.put(G3.prism, c, [x, y, z], [0, ry, 0], [w, h, d], y + h); }
  torus(c, R, t, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI*2){ return this.put(G3.torus(+(t/R).toFixed(3), +arc.toFixed(3)), c, [x, y, z], [rx, ry, rz], [R, R, R], y + R); }
  geo(g, c, x, y, z, rx = 0, ry = 0, rz = 0, s = 1){ return this.put(g, c, [x, y, z], [rx, ry, rz], [s, s, s], y); }
  as(mode, fn){ const m = this.mode; this.mode = mode; fn(); this.mode = m; return this; }
  /** walls with windows on every side, a door at the front and a roof; returns the height of the top */
  block({x = 0, z = 0, w, d, y = 0, floors = 1, fh = .25, wall, roof = 'flat', roofC = '#5b6475', door = '#4a3426', win = '#ffe08a', trim = null}){
    const h = floors*fh; this.box(wall, w, h, d, x, y, z);
    if (trim) for (let f = 1; f < floors; f++) this.box(trim, w + .012, .02, d + .012, x, y + f*fh - .01, z);
    this.as('glow', () => {
      const lit = () => this.rnd() < .78 ? win : '#3d4a63';
      for (let f = 0; f < floors; f++){ const wy = y + f*fh + fh*.38;
        const cols = Math.max(1, Math.floor(w/.2)); for (let k = 0; k < cols; k++){ const wx = x - w/2 + (k + .5)*w/cols;
          if (f === 0 && door && Math.abs(wx - x) < w/cols*.55) continue;
          this.box(lit(), .09, .1, .012, wx, wy, z + d/2 + .004); this.box(lit(), .09, .1, .012, wx, wy, z - d/2 - .004); }
        const sc = Math.max(1, Math.floor(d/.2)); for (let k = 0; k < sc; k++){ const wz = z - d/2 + (k + .5)*d/sc;
          this.box(lit(), .012, .1, .09, x - w/2 - .004, wy, wz); this.box(lit(), .012, .1, .09, x + w/2 + .004, wy, wz); } } });
    if (door) this.box(door, .1, .17, .02, x, y, z + d/2 + .005);
    const top = y + h;
    if (roof === 'flat'){ this.box(roofC, w + .04, .03, d + .04, x, top, z); return top + .03; }
    if (roof === 'gable'){ this.prism(roofC, w + .06, Math.min(.22, d*.55), d + .08, x, top, z); return top + Math.min(.22, d*.55); }
    return top; }
  /** striped awning over the front */
  awning(a, b, w, x, y, z, n = 6){ for (let k = 0; k < n; k++) this.box(k % 2 ? b : a, w/n + .001, .02, .17, x - w/2 + (k + .5)*w/n, y, z + .07, 0, .38); return this; }
  /** one mesh per material; still = these parts never move on their own (see Town) */
  build(still = false){ const g = new THREE.Group();
    for (const kind in this.P){ const ps = this.P[kind]; if (!ps.length) continue;
      const mesh = new THREE.Mesh(mergeColored(ps), G3.mats[kind]); mesh.castShadow = kind === 'matte' || kind === 'metal'; mesh.receiveShadow = kind === 'matte'; if (still) mesh.userData.still = kind; g.add(mesh); }
    g.userData.top = this.top; return g; }
}
function mergeColored(parts){
  let total = 0; const gs = parts.map(pt => { const g = pt.geo.index ? pt.geo.toNonIndexed() : pt.geo.clone(); g.applyMatrix4(pt.m); total += g.attributes.position.count; return g; });
  const pos = new Float32Array(total*3), nor = new Float32Array(total*3), col = new Float32Array(total*3); let o = 0;
  gs.forEach((g, k) => { const n = g.attributes.position.count; pos.set(g.attributes.position.array, o*3); nor.set(g.attributes.normal.array, o*3);
    _c3.set(parts[k].color); for (let j = 0; j < n; j++){ col[(o + j)*3] = _c3.r; col[(o + j)*3 + 1] = _c3.g; col[(o + j)*3 + 2] = _c3.b; } o += n; g.dispose(); });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere(); return out; }
/** put the attributes of several (non-indexed) geometries into one */
function joinGeos(list, attrs = {position:3, normal:3, uv:2}){ const out = new THREE.BufferGeometry(); list = list.map(g => { if (!g.index) return g; const n = g.toNonIndexed(); g.dispose(); return n; });
  for (const a in attrs){ const arr = new Float32Array(list.reduce((s, g) => s + g.attributes[a].array.length, 0)); let o = 0;
    list.forEach(g => { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; }); out.setAttribute(a, new THREE.BufferAttribute(arr, attrs[a])); }
  out.computeBoundingSphere(); return out; }
/** free the graphics memory of a model; whatever is shared with others is marked and stays */
function disposeTree(o){ o.traverse(n => { if (n.isInstancedMesh) n.dispose(); if (n.geometry && !n.isSprite && !n.geometry.userData.shared) n.geometry.dispose();
  if (n.material) [].concat(n.material).forEach(m => { if (m.userData.shared) return; if (m.map && !m.map.userData.shared) m.map.dispose(); m.dispose(); }); }); }

/* ---------- small textures: emoji badges and text signs ---------- */
/** shrink the font until the whole line fits */
function fitLine(x, text, weight, size, maxW){ let s = size; x.font = `${weight} ${s}px ${TEXT_FONT}`; while (s > 14 && x.measureText(text).width > maxW){ s -= 2; x.font = `${weight} ${s}px ${TEXT_FONT}`; } return s; }
const TEX3 = {};
function emojiTex(e){ return TEX3['e' + e] || (TEX3['e' + e] = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `92px ${EMOJI_FONT}`; x.fillText(e, 64, 70); return mark(canvasTex(c)); })()); }
function emojiSprite(e, size = .34){ const s = new THREE.Sprite(new THREE.SpriteMaterial({map:emojiTex(e), transparent:true})); s.scale.set(size, size, 1); return s; }
function textSprite(txt, color = '#fff', size = .5, bg = null){ const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  const draw = t2 => { x.clearRect(0, 0, 512, 128); x.textAlign = 'center'; x.textBaseline = 'middle'; fitLine(x, t2, 900, bg ? 60 : 72, bg ? 440 : 480);
    if (bg){ const w = Math.min(508, x.measureText(t2).width + 56); x.fillStyle = bg; x.beginPath(); if (x.roundRect) x.roundRect(256 - w/2, 20, w, 88, 44); else x.rect(256 - w/2, 20, w, 88); x.fill(); }
    else { x.lineWidth = 12; x.strokeStyle = 'rgba(10,18,32,.85)'; x.lineJoin = 'round'; x.strokeText(t2, 256, 66); }
    x.fillStyle = color; x.fillText(t2, 256, 66); };
  draw(txt); const tex = canvasTex(c), s = new THREE.Sprite(new THREE.SpriteMaterial({map:tex, transparent:true, depthTest:false})); s.renderOrder = 20; s.scale.set(size*4, size, 1);
  s.userData.draw = t2 => { draw(t2); tex.needsUpdate = true; };
  return s; }
/** the FOR SALE signs share one picture (4 × 3 signs); it is drawn again when the language or currency changes */
const SIGNS = {key:'', mat:null, order:null};
function signKit(){
  if (!SIGNS.mat){ const c = SIGNS.c = document.createElement('canvas'); c.width = 1024; c.height = 480; SIGNS.order = TILES.map((t, i) => i).filter(i => TILES[i].t === 'venture');
    SIGNS.mat = mark(new THREE.MeshLambertMaterial({map:mark(canvasTex(c))})); }
  if (SIGNS.key !== LANG + CUR){ SIGNS.key = LANG + CUR; const x = SIGNS.c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    SIGNS.order.forEach((i, n) => { x.setTransform(1, 0, 0, 1, (n % 4)*256, Math.floor(n/4)*160); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 160); x.strokeStyle = x.fillStyle = '#1d3557'; x.lineWidth = 10; x.strokeRect(5, 5, 246, 150);
      fitLine(x, L('FOR SALE'), 900, 36, 226); x.fillText(L('FOR SALE'), 128, 50); fitLine(x, money(TILES[i].price), 900, 58, 226); x.fillText(money(TILES[i].price), 128, 108); });
    SIGNS.mat.map.needsUpdate = true; }
  return SIGNS; }
function saleSign(i){ const s = signKit(), n = s.order.indexOf(i);
  const side = back => { const p = new THREE.PlaneGeometry(.5, .31), uv = p.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (n % 4 + uv.getX(k))/4, 1 - (Math.floor(n/4) + 1 - uv.getY(k))/3);
    if (back) p.rotateY(Math.PI); p.translate(0, 0, back ? -.008 : .008); return p; };
  const m = new THREE.Mesh(joinGeos([side(false), side(true)]), s.mat); m.castShadow = true; m.userData.still = 'sign'; return m; }      // printed on both sides, readable from both

/* ---------- the models ----------
   Lot frame: x runs along the street (±0.6), +z faces the tiles (front), the ground is y = 0. */
const VENTURE3D = {
  1(k, lv){ // 🍋 lemonade stand → kiosk → juice bar
    if (lv) k.block({z:-.17, w:.95, d:.28, floors:lv, wall:'#fff2b3', roofC:'#f79d65'});
    k.box('#c98b4f', .6, .24, .22, 0, 0, .12); k.box('#ffd23f', .6, .12, .012, 0, .06, .232);
    [-.27, .27].forEach(x => [.02, .22].forEach(z => k.cyl('#e9e1d3', .012, .42, x, 0, z, 6)));
    k.awning('#ffffff', '#f79d65', .66, 0, .42, .06, 6);
    for (let n = 0; n < 4; n++) k.sph('#ffe14d', .035, -.18 + n*.07, .27, .1, 1.2, 1, 1);
    k.as('glass', () => k.cyl('#fff59a', .04, .1, .2, .24, .12)); },
  3(k, lv){ // 🐕 dog walking: dog house, a dog and a bone → pet shop
    if (lv) k.block({x:-.12, z:-.17, w:.8, d:.28, floors:lv, wall:'#ffe0cc', roofC:'#c0392b'});
    k.box('#d35d47', .34, .22, .26, .3, 0, .04); k.prism('#7a3b2e', .4, .14, .32, .3, .22, .04); k.box('#2b1d16', .1, .13, .02, .3, 0, .175);
    const dc = '#d9a066', dx = -.18, dz = .15; k.box(dc, .2, .09, .08, dx, .08, dz); k.box(dc, .09, .08, .08, dx + .13, .13, dz); k.box('#7b4a2a', .03, .05, .02, dx + .13, .2, dz + .03);
    k.box('#7b4a2a', .03, .05, .02, dx + .13, .2, dz - .03); [-.07, .07].forEach(x => [-.03, .03].forEach(z => k.cyl(dc, .014, .08, dx + x, 0, dz + z, 6)));
    k.tube(dc, .012, .09, dx - .12, .17, dz, 0, 0, .7); k.box('#222', .02, .02, .02, dx + .18, .14, dz);
    k.tube('#ffffff', .012, .1, .02, .012, .28, 0, 0, Math.PI/2); [-1, 1].forEach(s => k.sph('#ffffff', .018, .02 + s*.05, .015, .28)); },
  5(k, lv){ // 🌱 lawn care: a lawn, a mower, bushes → garden centre
    if (lv) k.block({z:-.17, w:.9, d:.28, floors:lv, wall:'#e8f7dc', roofC:'#3f7d3a', roof:'gable'});
    k.box('#6ab04c', 1.08, .03, .34, 0, 0, .13);
    for (let n = 0; n < 7; n++) k.box('#5a9a3e', .06, .006, .32, -.45 + n*.15, .03, .13);
    k.box('#e74c3c', .17, .07, .12, .12, .05, .14); k.box('#333', .12, .02, .1, .12, .12, .14);
    [[-.06, .07], [.06, .07], [-.06, -.07], [.06, -.07]].forEach(([x, z]) => k.tube('#222', .032, .02, .12 + x, .045, .14 + z, 0, 0, Math.PI/2, 10));
    k.tube('#9aa0a6', .01, .3, .02, .2, .14, 0, 0, .95); k.tube('#9aa0a6', .01, .14, -.08, .3, .14, Math.PI/2, 0, 0);
    [[-.38, .2], [-.25, .05], [.4, .22]].forEach(([x, z]) => { k.cyl('#7a5230', .02, .08, x, .03, z, 6); k.cone('#2e8b57', .08, .2, x, .1, z, 7); }); },
  7(k, lv){ // 📚 tutoring: schoolhouse with a bell tower
    const top = k.block({z:-.04, w:.8, d:.38, floors:1 + lv, wall:'#f6e3c5', roof:'gable', roofC:'#b23a48', trim:'#d8c3a0'});
    k.box('#f6e3c5', .12, .16, .12, 0, top - .05, -.04); k.prism('#b23a48', .16, .12, .16, 0, top + .11, -.04); k.as('metal', () => k.sph('#e7b84a', .035, 0, top + .06, .025));
    ['#e63946', '#457b9d', '#f4a261'].forEach((c, n) => k.box(c, .16 - n*.02, .035, .12, .38, n*.035, .24, n*.25)); },
  9(k, lv){ // 🧁 bake sale: bakery with a giant cupcake on the roof
    const top = k.block({z:-.05, w:.82, d:.36, floors:1 + lv, wall:'#ffe0ea', roofC:'#e07a8f', trim:'#f7c3d1'});
    k.awning('#ffffff', '#ff7aa2', .82, 0, .26, .13, 8);
    k.cyl('#e07a5f', .12, .1, 0, top, -.05, 12); k.sph('#fff0f6', .14, 0, top + .14, -.05, 1, .75, 1); k.sph('#ff8fb1', .09, 0, top + .23, -.05, 1, .8, 1);
    k.sph('#d7263d', .035, 0, top + .32, -.05); },
  11(k, lv){ // 🧸 babysitting: a house with a teddy bear and a slide
    k.block({x:-.14, z:-.07, w:.66, d:.34, floors:1 + lv, wall:'#d4e8ff', roof:'gable', roofC:'#6c8ebf', trim:'#b9d3f2'});
    const b = '#b07d4f', bx = .38, bz = .18; k.sph(b, .07, bx, .07, bz); k.sph(b, .05, bx, .17, bz); k.sph(b, .02, bx - .04, .21, bz); k.sph(b, .02, bx + .04, .21, bz);
    k.sph('#e9c8a2', .03, bx, .05, bz + .055, 1, .8, .5); k.sph(b, .025, bx - .07, .09, bz + .02); k.sph(b, .025, bx + .07, .09, bz + .02);
    k.box('#ffb703', .07, .02, .3, .05, .09, .2, 0, .5); k.tube('#adb5bd', .008, .22, .05, .1, .06, 0, 0, 0); },
  13(k, lv){ // 🚲 bike repair: garage with a roll-up door and a bike
    k.block({z:-.08, w:.82, d:.34, floors:1 + lv, wall:'#d5dbe3', roofC:'#43aa8b', door:null});
    for (let n = 0; n < 5; n++) k.box(n % 2 ? '#8d99ae' : '#6c7a91', .34, .035, .01, -.15, .01 + n*.035, .095);
    const bx = .25, bz = .22; [-.1, .1].forEach(x => k.torus('#222', .07, .012, bx + x, .075, bz));
    k.tube('#43aa8b', .01, .2, bx, .1, bz, 0, 0, Math.PI/2); k.tube('#43aa8b', .01, .12, bx - .05, .12, bz, 0, 0, .9); k.tube('#43aa8b', .01, .12, bx + .05, .12, bz, 0, 0, -.9);
    k.tube('#333', .008, .08, bx - .08, .2, bz, Math.PI/2, 0, 0); },
  15(k, lv){ // 👕 thrift flipping: shop with a clothes rack
    k.block({z:-.08, w:.82, d:.34, floors:1 + lv, wall:'#e8f5e9', roofC:'#2d6a4f', trim:'#cde8d5'});
    k.awning('#ffffff', '#43aa8b', .82, 0, .25, .09, 8);
    [-.25, .25].forEach(x => k.cyl('#9aa0a6', .01, .26, x, 0, .24, 6)); k.tube('#9aa0a6', .01, .52, 0, .26, .24, 0, 0, Math.PI/2);
    ['#e63946', '#ffb703', '#3a86ff', '#8338ec', '#06d6a0'].forEach((c, n) => k.box(c, .07, .12, .015, -.2 + n*.1, .12, .24)); },
  17(k, lv){ // 🎨 art commissions: studio with a skylight, easel and canvas
    const top = k.block({z:-.08, w:.82, d:.34, floors:1 + lv, wall:'#fbfbfb', roofC:'#43aa8b', trim:'#e6e6e6'});
    k.as('glass', () => k.prism('#9bd2ff', .4, .12, .22, -.1, top, -.08));
    const ex = .28, ez = .2; k.tube('#8b5a2b', .01, .32, ex - .06, .15, ez, .12, 0, .18); k.tube('#8b5a2b', .01, .32, ex + .06, .15, ez, .12, 0, -.18); k.tube('#8b5a2b', .01, .3, ex, .14, ez - .07, -.4, 0, 0);
    k.box('#ffffff', .2, .16, .015, ex, .14, ez + .02, 0, -.15); ['#e63946', '#ffb703', '#3a86ff'].forEach((c, n) => k.box(c, .05, .1, .004, ex - .06 + n*.06, .17, ez + .03, 0, -.15)); },
  19(k, lv){ // 💻 web design: glass office with a glowing monitor on top
    const fl = 2 + lv; k.as('glass', () => k.box('#7fb3ff', .62, fl*.22, .32, -.1, 0, -.08));
    k.as('glow', () => { for (let f = 1; f <= fl; f++) k.box('#d6ecff', .63, .01, .33, -.1, f*.22 - .03, -.08); });
    k.box('#2f3b52', .64, .03, .34, -.1, fl*.22, -.08); const top = fl*.22 + .03;
    k.box('#1d2433', .26, .16, .02, -.1, top + .02, -.08); k.cyl('#1d2433', .015, .03, -.1, top, -.08); k.as('glow', () => k.box('#5bd1ff', .23, .13, .006, -.1, top + .035, -.067));
    k.box('#dfe6ef', .2, .01, .14, .35, .1, .18); k.box('#9aa5b4', .18, .012, .12, .35, 0, .18); k.as('glow', () => k.box('#7ee0ff', .18, .1, .006, .35, .11, .115)); },
  21(k, lv){ // 🎬 video channel: studio with a big play-button screen and a camera on a tripod
    const top = k.block({z:-.08, w:.8, d:.34, floors:1 + lv, wall:'#3b3f4a', roofC:'#1d2433', win:'#ff8fa3'});
    k.box('#ff0033', .36, .24, .03, -.06, top + .02, -.04); k.as('glow', () => k.geo(G3.cone(3), '#ffffff', -.06, top + .14, -.02, Math.PI/2, 0, -Math.PI/2, .07));
    const cx = .3, cz = .22; [[-.05, 0], [.05, 0], [0, -.06]].forEach(([x, z]) => k.tube('#555', .008, .2, cx + x*.6, .09, cz + z*.6, z ? -.3 : 0, 0, x ? (x > 0 ? -.3 : .3) : 0));
    k.box('#222', .12, .08, .08, cx, .19, cz); k.tube('#111', .03, .05, cx, .23, cz + .06, Math.PI/2, 0, 0); k.cyl('#222', .03, .02, cx - .02, .27, cz); },
  23(k, lv){ // 🚀 app startup: a sleek tower (the rocket on top is its own object, so it can launch)
    const fl = 2 + lv; k.block({z:-.06, w:.5, d:.34, floors:fl, fh:.22, wall:'#f1f5fb', roofC:'#5b8fd6', win:'#9fd3ff', trim:'#cfdaea'});
    k.box('#5b8fd6', .54, .05, .38, 0, 0, -.06); k.box('#dfe6ef', .3, .02, .12, .38, 0, .2); }
};
/** the rocket on top of the app startup */
function rocketModel(){ const k = new Kit(23);
  k.cyl('#ffffff', .055, .2, 0, 0, 0, 12); k.cone('#e63946', .055, .1, 0, .2, 0, 12);
  [0, 2.1, 4.2].forEach(a => k.box('#5b8fd6', .02, .08, .07, Math.sin(a)*.055, 0, Math.cos(a)*.055, a));
  k.as('glow', () => { k.cyl('#9fd3ff', .022, .005, 0, .13, .054); k.cone('#ffb703', .035, .07, 0, -.07, 0, 8); });
  return k.build(); }

const LANDMARK3D = {
  quiz(k){ k.cyl('#d8e4ff', .2, .08, 0, 0, .05, 14); k.cyl('#3a86ff', .16, .04, 0, .08, .05, 14); },
  bill(k){ k.box('#e9e6ff', .9, .03, .4, 0, 0, 0);
    k.box('#20232b', .26, .46, .05, -.1, .03, .02, 0, -.12); k.as('glow', () => k.box('#7ad1ff', .22, .38, .006, -.1, .07, .05, 0, -.12));
    k.box('#ffffff', .2, .02, .14, .28, .03, .1, .3); k.prism('#e2e8f0', .2, .06, .14, .28, .05, .1, .3); k.as('glow', () => k.sph('#ff6b6b', .025, .34, .12, .13)); },
  life(k){ k.box('#ffeede', .9, .03, .4, 0, 0, 0);
    [-.2, 0, .2].forEach((r, n) => k.box(n === 1 ? '#e76f51' : '#f4a261', .26, .015, .36, .18 + n*.04, .03 + n*.016, .04, r));
    k.box('#fff', .2, .012, .3, .22, .08, .05, -.05); },
  mall(k){ k.block({z:-.08, w:.86, d:.36, floors:2, wall:'#ffc2d4', roofC:'#d6336c', trim:'#ffadc5', win:'#fff3a3'});
    k.awning('#ffffff', '#d6336c', .86, 0, .24, .1, 8);
    [['#ff6b9a', -.32], ['#9b5de5', .32]].forEach(([c, x]) => { k.box(c, .14, .17, .07, x, 0, .24); k.torus('#333', .035, .007, x, .17, .24, 0, 0, 0, Math.PI); }); },
  bank(k){ k.box('#e9e4d8', .9, .04, .42, 0, 0, -.02); k.box('#ddd6c6', .8, .04, .36, 0, .04, -.03);
    k.box('#f4efe4', .7, .3, .24, 0, .08, -.08);
    for (let n = 0; n < 5; n++) k.cyl('#ffffff', .028, .28, -.3 + n*.15, .08, .09, 10);
    k.box('#f4efe4', .76, .05, .32, 0, .36, -.04); k.prism('#efe7d6', .76, .14, .32, 0, .41, -.04, 0);
    k.as('metal', () => k.tube('#ffc93c', .05, .015, 0, .47, .12, Math.PI/2, 0, 0, 16)); },
  tax(k){ k.box('#e9ecef', .9, .03, .4, 0, 0, -.02);
    const top = k.block({z:-.08, w:.7, d:.3, floors:2, wall:'#eef0f4', roofC:'#adb5bd', trim:'#d5dae1', win:'#fff1b0'});
    k.cyl('#ced4da', .12, .06, 0, top, -.08, 14); k.as('metal', () => k.sph('#9aa5b1', .12, 0, top + .06, -.08, 1, .8, 1));
    k.cyl('#adb5bd', .006, .2, .28, top, -.08, 6); k.box('#2a9d8f', .1, .06, .005, .33, top + .13, -.08);
    k.box('#ffffff', .12, .005, .2, .34, .03, .17, .2); k.tube('#ffffff', .02, .14, .34, .04, .26, 0, .2, Math.PI/2); },
  payday(k){ // stacks of coins (the big spinning coin is separate)
    k.cyl('#2f6b3a', .3, .04, 0, 0, 0, 16);
    k.as('metal', () => [[-.12, .02, 7], [.1, -.08, 10], [.06, .14, 5], [-.14, -.14, 4]].forEach(([x, z, n]) => { for (let c = 0; c < n; c++) k.cyl('#ffc93c', .07, .025, x, .04 + c*.027, z, 14); })); },
  bootcamp(k){ k.box('#c8b48a', .55, .02, .55, 0, 0, 0);
    k.cone('#f4a261', .26, .34, -.05, .02, -.05, 4, Math.PI/4); k.prism('#3a2a1a', .13, .15, .03, -.05, .02, .12);
    k.cyl('#8b5a2b', .006, .42, -.05, .3, -.05, 5); k.box('#e63946', .1, .06, .004, .0, .64, -.05);
    [0, 1.05, 2.1].forEach(a => k.tube('#6b4226', .018, .16, .16 + Math.cos(a)*.0, .035, .16, 0, a, Math.PI/2)); },
  market(k){ k.box('#22344f', .6, .05, .6, 0, 0, 0); k.box('#2e4566', .52, .02, .52, 0, .05, 0); },
  gobootcamp(k){ k.box('#4a1f24', .5, .03, .5, 0, 0, 0);
    k.cyl('#2b2d33', .1, .1, -.08, .03, -.08, 14);
    k.as('metal', () => { k.box('#b8c0cc', .26, .14, .18, .14, .1, .12, .6); k.tube('#9aa0a6', .008, .16, .25, .2, .03, 0, .6, .7); });
    [['#ff006e', .1], ['#3a86ff', .16], ['#ffbe0b', .12], ['#06d6a0', .18]].forEach(([c, x], n) => k.box(c, .07, .07, .07, x + (n % 2)*.04, .22 + (n > 1 ? .06 : 0), .1 + (n % 2 ? .04 : -.02), n));
    [[.02, .06], [.22, .2], [.08, .22], [.2, .02]].forEach(([x, z]) => k.tube('#222', .02, .015, x, .03, z, 0, .6, Math.PI/2, 8)); }
};

/* ---------- world state ---------- */
const W3 = { anim:new Set(), root:null, lots:[], towers:[], piggy:null, coinTowers:null, ready:false, now:0 };
/** where a tile's lot is: corners stand on the tile, the rest on its inner edge; next to a corner it moves aside, so it doesn't run into the lot around the corner */
const LOT = i => i % 6 === 0 ? {x:-.38, y:.125, z:-.38, s:1.1, r:Math.PI/4} : i % 6 === 1 ? {x:-.4, y:.011, z:-1.13, s:1.04, r:0} : i % 6 === 5 ? {x:.4, y:.006, z:-1.13, s:1.04, r:0} : {x:0, y:.006, z:-1.17, s:1.16, r:0};
const easeOutBack = t => { const c = 1.6; return 1 + (c + 1)*Math.pow(t - 1, 3) + c*Math.pow(t - 1, 2); };
/** run fn(t 0..1, dt) for ms milliseconds of animation time (paused while the tab is hidden) */
function animate(ms, fn, done){ const a = {t:0, ms, fn, done}; W3.anim.add(a); if (W3.anim.size > 260){ const first = W3.anim.values().next().value; finishAnim(first); } return a; }
function finishAnim(a){ if (!W3.anim.has(a)) return; W3.anim.delete(a); try { a.fn(1, 0); if (a.done) a.done(); } catch(e){} }
/** idle animations that run forever (spinning coins, bobbing signs…) */
const IDLE = new Set(); W3.idle = IDLE;

AFRAME.registerComponent('world', {
  init(){ W3.root = this.el.object3D; buildSkyline(this.el.object3D); buildCenterpieces(this.el.object3D);
    this.el.sceneEl.systems.shadow.setShadowMapEnabled(true); $('#sun').setAttribute('light', {shadowMapWidth:Q.shadow, shadowMapHeight:Q.shadow}); },
  tick(t, dt){ dt = Math.min(dt || 16, 50); W3.now = t;
    if (W3.coinTowers) W3.coinTowers.visible = S.phase !== 'setup';
    for (const a of [...W3.anim]){ a.t += dt; const k = Math.min(1, a.t/a.ms); try { a.fn(k, dt); } catch(e){ W3.anim.delete(a); continue; } if (k >= 1){ W3.anim.delete(a); if (a.done) try { a.done(); } catch(e){} } }
    const s = calm() ? 1 : t/1000; IDLE.forEach(f => { try { f(s, dt/1000); } catch(e){ IDLE.delete(f); } });
    tickTokens(s); Town.tick(); Pace.shadows(); }
});

/* ---------- the still parts of all lots as a few big meshes ----------
   Walls, roofs, windows and signs of a finished lot never move, so they are copied into one mesh per material:
   5 draw calls instead of up to a hundred, and the same again for the shadows.
   A lot that changes is taken out, plays its animation with its own meshes and is put back once it has settled. */
const Town = { parts:new Map(), meshes:{}, due:0,
  soon(ms = 300){ this.due = W3.now + ms; },
  out(i){ const p = this.parts.get(i); if (!p) return; p.own.forEach(m => { m.visible = true; }); this.parts.delete(i); this.join(); },
  clear(){ this.parts.forEach(p => p.own.forEach(m => { m.visible = true; })); this.parts.clear(); this.join(); },
  tick(){ if (!this.due || W3.now < this.due) return; if (W3.lots.some(tc => tc && tc.moving > 0)) return this.soon(); this.due = 0; let fresh = false;
    W3.lots.forEach((tc, i) => { if (!tc || !tc.lotModel || this.parts.has(i)) return; fresh = true; tc.lotModel.updateWorldMatrix(true, true); const p = {own:[], geo:{}};
      tc.lotModel.children.forEach(m => { const kind = m.userData.still; if (!kind) return; m.visible = false; p.own.push(m); p.geo[kind] = m.geometry.clone().applyMatrix4(m.matrixWorld); });
      this.parts.set(i, p); });
    if (fresh) this.join(); },
  join(){ for (const kind of ['matte', 'metal', 'glow', 'glass', 'sign']){ const old = this.meshes[kind]; if (old){ W3.root.remove(old); old.geometry.dispose(); delete this.meshes[kind]; }
      const list = [...this.parts.values()].map(p => p.geo[kind]).filter(Boolean); if (!list.length) continue;
      const m = this.meshes[kind] = new THREE.Mesh(joinGeos(list, kind === 'sign' ? {position:3, normal:3, uv:2} : {position:3, normal:3, color:3}), kind === 'sign' ? signKit().mat : G3.mats[kind]);
      m.castShadow = kind !== 'glow' && kind !== 'glass'; m.receiveShadow = kind === 'matte'; m.matrixAutoUpdate = false; W3.root.add(m); } Pace.wake(200); }
};
/** this lot is moving; the returned function says that it has settled */
function lotMoves(tc){ tc.moving = (tc.moving || 0) + 1; let open = true; return () => { if (!open) return; open = false; tc.moving--; Town.soon(); }; }

/* ---------- lots: one per tile, built from the state ---------- */
function lotState(i){ const t = TILES[i], o = S.owners[i], p = o >= 0 && S.players[o];
  if (t.t === 'venture') return p ? `v|${o}|${p.color}|${S.levels[i]}` : 's';
  return 'l|' + t.t + (t.t === 'payday' ? '|' + CUR : ''); }
/** called from the tile component whenever a tile is redrawn */
function syncLot(tc, i){
  if (!tc.lot){ const at = LOT(i); tc.lot = new THREE.Group(); tc.lot.position.set(at.x, at.y, at.z); tc.lot.scale.setScalar(at.s); tc.lot.rotation.y = at.r; tc.g.add(tc.lot); W3.lots[i] = tc; }
  signKit();
  const st = lotState(i), prev = tc.lotState, market = TILES[i].t === 'market';
  if (st === prev){ if (market) updateMarketBars(tc, true); return; }
  const [kind, owner, , lvS] = st.split('|'), [pk, po, , plS] = (prev || '').split('|');
  const lv = +lvS || 0, plv = +plS || 0;
  const animateIt = W3.ready && prev !== undefined && S.phase !== 'setup' && !calm();
  const old = tc.lotModel, drop = () => { tc.lot.remove(old); disposeTree(old); };
  Town.out(i);
  const model = makeLotModel(i, kind, +owner, lv); tc.lotModel = model; tc.lotState = st; tc.lot.add(model); Town.soon();
  if (market) updateMarketBars(tc, false);
  if (!old) return;
  const gotBuilt = kind === 'v' && (pk !== 'v' || po !== owner), lostIt = kind !== 'v' && pk === 'v', grew = kind === 'v' && pk === 'v' && po === owner && lv > plv;
  if (!animateIt || !(gotBuilt || lostIt || grew)) return drop();
  const settled = lotMoves(tc);
  if (grew){ drop(); model.scale.set(1, .6, 1);
    animate(650, t => model.scale.set(1 + Math.sin(t*Math.PI)*.08, .6 + .4*easeOutBack(t), 1 + Math.sin(t*Math.PI)*.08), settled);
    sparkle(worldOf(tc.lot, model.userData.top + .2), '#ffc93c', 18); if (i === 23) launchRocket(model); return; }
  // the old one sinks, the new one rises
  animate(380, t => old.scale.set(1, Math.max(.01, 1 - t), 1), drop);
  model.scale.set(1, .01, 1);
  animate(260, () => {}, () => { dust(tc.lot); animate(750, t => model.scale.set(1, Math.max(.01, easeOutBack(t)), 1), settled);
    if (gotBuilt){ sparkle(worldOf(tc.lot, .5), S.players[+owner] ? S.players[+owner].color : '#ffc93c', 14); if (i === 23) launchRocket(model); } });
}
function worldOf(obj, y = 0){ const v = new THREE.Vector3(0, y, 0); obj.localToWorld(v); return v; }
function makeLotModel(i, kind, owner, lv){
  const t = TILES[i], k = new Kit(i*7 + lv + 3);
  let g;
  if (kind === 'v'){
    const p = S.players[owner], col = p ? p.color : '#ffffff';
    k.box(col, 1.22, .018, .7, 0, 0, 0); k.box('#d9dde3', 1.1, .02, .58, 0, 0, 0);       // the lot, bordered in the owner's colour
    VENTURE3D[i](k, lv);
    const top = k.top, flx = i === 23 ? -.2 : .5, flz = -.25;
    k.cyl('#d8dde6', .008, .3, flx, top, flz, 6);                                      // flag pole
    g = k.build(true);
    const flag = new THREE.Mesh(G3.box, colorMat(col)); flag.scale.set(.14, .085, .008); flag.position.set(flx + .07, top + .25, flz); g.add(flag);
    const wave = s => { flag.rotation.y = Math.sin(s*3 + i)*.25; }; IDLE.add(wave); g.userData.idle = [wave];
    // the venture's sign floats above it
    const sign = emojiSprite(t.emoji, .28); sign.position.set(i === 23 ? .3 : 0, top + .26, .05); g.add(sign);
    const bob = s => { sign.position.y = top + .26 + Math.sin(s*2 + i)*.03; }; IDLE.add(bob); g.userData.idle.push(bob);
    // ⭐ for each level
    if (lv){ const sk = new Kit(); sk.as('metal', () => { for (let n = 0; n < lv; n++) sk.geo(G3.star, '#ffc93c', (n - (lv - 1)/2)*.2, 0, 0); }); const stars = sk.build();
      stars.position.set(i === 23 ? .3 : 0, top + .5, .05); stars.children.forEach(m => { m.castShadow = false; }); g.add(stars); const spin = s => { stars.rotation.y = s*1.5; }; IDLE.add(spin); g.userData.idle.push(spin); }
    if (i === 23){ const r = rocketModel(); r.position.set(0, top, -.06); r.name = 'rocket'; g.add(r); }
  } else if (kind === 's'){ // for sale: a green lot, a sign and two traffic cones
    k.box('#5f9150', 1.12, .016, .62, 0, 0, 0); k.box('#83b56c', 1.06, .02, .56, 0, 0, 0); for (let n = 0; n < 9; n++) k.cone(n % 2 ? '#6da257' : '#97c67e', .018, .05, k.rnd()*.9 - .45, .02, -.24 + k.rnd()*.22, 4); k.cyl('#8b5a2b', .015, .34, -.2, 0, .1, 6); k.cyl('#8b5a2b', .015, .34, .2, 0, .1, 6);
    [[-.42, .15], [.42, .15]].forEach(([x, z]) => { k.cone('#ff7b00', .045, .12, x, .02, z, 8); k.as('glow', () => k.cyl('#ffffff', .03, .015, x, .07, z, 8)); });
    g = k.build(true); const sign = saleSign(i); sign.position.set(0, .34, .11); g.add(sign);
  } else {
    LANDMARK3D[t.t](k); g = k.build(true); g.userData.idle = []; addLandmarkExtras(g, i, t.t);
  }
  g.userData.idle = g.userData.idle || [];
  const keep = g.userData.idle; g.addEventListener('removed', () => keep.forEach(f => IDLE.delete(f)));
  return g; }
function addLandmarkExtras(g, i, type){ const idle = g.userData.idle, add = f => { IDLE.add(f); idle.push(f); };
  if (type === 'quiz'){ // a big floating question mark
    const k = new Kit(); k.as('metal', () => { k.torus('#3a86ff', .1, .032, 0, .14, 0, 0, 0, -Math.PI*.15, Math.PI*1.35); k.tube('#3a86ff', .032, .09, .0, .02, 0); k.sph('#3a86ff', .04, 0, -.1, 0); });
    const q = k.build(); q.position.set(0, .45, .05); g.add(q); add(s => { q.rotation.y = s*1.2 + i; q.position.y = .45 + Math.sin(s*2 + i)*.05; }); }
  if (type === 'life'){ // a big die tumbling slowly
    const kit = diceKit(), die = new THREE.Mesh(kit.geo, kit.mat); die.scale.setScalar(.2);
    die.castShadow = true; die.position.set(-.2, .3, 0); g.add(die); add(s => { die.rotation.set(s*.7 + i, s*.9, s*.4); die.position.y = .3 + Math.sin(s*1.8 + i)*.05; }); }
  if (type === 'bill'){ const e = emojiSprite('🧾', .22); e.position.set(-.1, .62, .05); g.add(e); add(s => { e.position.y = .62 + Math.sin(s*2.2)*.03; }); }
  if (type === 'mall'){ const e = emojiSprite('🛍️', .3); e.position.set(0, .72, -.05); g.add(e); add(s => { e.position.y = .72 + Math.sin(s*2 + 1)*.03; }); }
  if (type === 'tax'){ const e = emojiSprite('🧾', .24); e.position.set(-.25, .75, -.05); g.add(e); add(s => { e.position.y = .75 + Math.sin(s*1.7)*.03; }); }
  if (type === 'bank'){ // a piggy bank beside the bank, with a coin that drops in now and then
    const p = piggyModel(.55); p.position.set(.34, .04, .2); p.rotation.y = -.5; g.add(p);
    const c = new THREE.Mesh(G3.coin, G3.gold); c.rotation.x = Math.PI/2; c.scale.setScalar(.45); g.add(c);
    add(s => { const k = (s*.4 + i*.13) % 1; c.visible = k < .5; c.position.set(.34, .4 - Math.min(1, k*2)*.2, .2); c.rotation.y = s*4; }); }
  if (type === 'payday'){ // a big spinning coin with the currency symbol
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#ffc93c'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#b8860b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 84px ${TEXT_FONT}`; x.fillText(CUR === 'EUR' ? '€' : '$', 64, 70);
    const face = new THREE.MeshPhongMaterial({map:canvasTex(c), shininess:80, specular:'#8f7026'}), disc = new THREE.CylinderGeometry(.17, .17, .04, 28), rim = disc.groups[0].count;
    disc.clearGroups(); disc.addGroup(0, rim, 0); disc.addGroup(rim, disc.index.count - rim, 1);
    const coin = new THREE.Mesh(disc, [G3.gold, face]); coin.rotation.x = Math.PI/2; coin.castShadow = true;
    const holder = new THREE.Group(); holder.add(coin); holder.position.set(0, .55, 0); g.add(holder);
    add(s => { holder.rotation.y = s*1.6; holder.position.y = .55 + Math.sin(s*2)*.05; }); }
  if (type === 'bootcamp'){ // a flickering campfire
    const k = new Kit(); k.as('glow', () => { k.cone('#ff7b00', .05, .14, 0, 0, 0, 6); k.cone('#ffd23f', .03, .09, 0, 0, 0, 6); });
    const f = k.build(); f.position.set(.16, .04, .16); g.add(f); add(s => { f.scale.set(1, .8 + Math.abs(Math.sin(s*9))*.35 + Math.sin(s*23)*.06, 1); }); }
  if (type === 'gobootcamp'){ // a siren with turning lights
    const lk = new Kit(); lk.as('glow', () => { lk.box('#ff2d55', .15, .06, .03, .075, -.03); lk.box('#2d7bff', .15, .06, .03, -.075, -.03); }); const lights = lk.build();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 8, 0, Math.PI*2, 0, Math.PI/2), new THREE.MeshPhongMaterial({color:'#ffffff', transparent:true, opacity:.35, shininess:90}));
    lights.position.set(-.08, .18, -.08); dome.position.set(-.08, .13, -.08); g.add(lights, dome); add(s => { lights.rotation.y = s*5; }); }
  if (type === 'market'){ const bars = new THREE.InstancedMesh(G3.box, colorMat('#ffffff'), 7); bars.castShadow = true; bars.frustumCulled = false; g.add(bars); g.userData.bars = bars; g.userData.heights = Array(7).fill(.1);
    const arrow = new THREE.Group(); const shaft = new THREE.Mesh(G3.cyl(8), new THREE.MeshLambertMaterial({color:'#2ec4b6', emissive:'#2ec4b6', emissiveIntensity:.35}));
    shaft.scale.set(.02, .22, .02); const head = new THREE.Mesh(G3.cone(8), shaft.material); head.scale.set(.05, .08, .05); head.position.y = .15;
    arrow.add(shaft, head); arrow.position.set(.0, .75, 0); g.add(arrow); g.userData.arrow = arrow; g.userData.arrowMat = shaft.material;
    add(s => { arrow.rotation.y = s*1.2; arrow.position.y = .75 + Math.sin(s*2)*.04; }); }
}
/** a piggy bank (savings!) */
function piggyModel(s = 1){ const k = new Kit(); const p = '#ff9fb8', d = '#e0718f';
  k.sph(p, .2*s, 0, .2*s, 0, 1.25, 1, 1); k.tube(p, .07*s, .06*s, .25*s, .2*s, 0, 0, 0, Math.PI/2, 10); k.as('glow', () => { k.sph('#7a2a40', .015*s, .285*s, .21*s, .025*s); k.sph('#7a2a40', .015*s, .285*s, .21*s, -.025*s); });
  [[.13, .1], [.13, -.1], [-.13, .1], [-.13, -.1]].forEach(([x, z]) => k.cyl(d, .035*s, .08*s, x*s, 0, z*s, 8));
  k.cone(d, .045*s, .07*s, .12*s, .36*s, .08*s, 6); k.cone(d, .045*s, .07*s, .12*s, .36*s, -.08*s, 6);
  k.as('glow', () => { k.sph('#1d1d1d', .018*s, .2*s, .29*s, .09*s); k.sph('#1d1d1d', .018*s, .2*s, .29*s, -.09*s); k.box('#5a1f30', .1*s, .01*s, .025*s, 0, .395*s, 0); });
  k.torus(d, .04*s, .01*s, -.26*s, .24*s, 0, 0, Math.PI/2, 0, Math.PI*1.5);
  return k.build(); }
/** move the market's bar chart to the latest prices */
function updateMarketBars(tc, animateIt){ const g = tc.lotModel; if (!g || !g.userData.bars) return;
  const h = (S.mkt && S.mkt.h || []).map(x => x.idx).slice(-7); while (h.length < 7) h.unshift(MKT_START);
  const lo = Math.min(...h)*.92, hi = Math.max(...h, lo + 1);
  const bars = g.userData.bars, from = [...g.userData.heights], goal = h.map(v => .06 + (v - lo)/(hi - lo)*.42);
  h.forEach((v, n) => bars.setColorAt(n, _c3.set(n === 0 || v >= h[n - 1] ? '#2ec4b6' : '#ef476f'))); bars.instanceColor.needsUpdate = true;
  const set = t => { goal.forEach((y1, n) => { const y = g.userData.heights[n] = lerp(from[n], y1, ease(t)); bars.setMatrixAt(n, _m4.makeScale(.05, y, .05).setPosition(-.21 + n*.07, .07 + y/2, 0)); }); bars.instanceMatrix.needsUpdate = true; };
  if (animateIt && goal.some((y, n) => Math.abs(y - from[n]) > .001)) animate(600, set); else set(1);
  const last = S.mkt ? S.mkt.last.idx : 0; g.userData.arrow.rotation.z = last < 0 ? Math.PI : 0; g.userData.arrowMat.color.set(last < 0 ? '#ef476f' : '#2ec4b6'); g.userData.arrowMat.emissive.set(last < 0 ? '#ef476f' : '#2ec4b6'); }
function launchRocket(model){ const r = model.getObjectByName('rocket'); if (!r) return; const y0 = r.position.y;
  animate(1600, t => { const k = t < .45 ? t/.45 : t < .55 ? 1 : 1 - (t - .55)/.45; r.position.y = y0 + Math.pow(k, 2)*2.4; r.rotation.y = t*12; }, () => { r.position.y = y0; });
  for (let n = 0; n < 6; n++) setTimeout(() => puff(worldOf(r, -.05), '#e9ecef'), n*90); }

/* ---------- the middle of the board: coin towers (net worth) and a piggy bank (savings) ---------- */
function buildCenterpieces(root){ g3();
  W3.coinTowers = new THREE.Group(); root.add(W3.coinTowers);
  const pig = piggyModel(1.6); pig.position.set(-1.6, .006, 1.3); pig.rotation.y = -1.25; root.add(pig); W3.piggy = pig;
  IDLE.add(s => { pig.position.y = Math.abs(Math.sin(s*1.3))*.03; }); }
const TOWER_SPOTS = [[1.15, -1.95], [1.75, -1.4], [2.3, -.85], [.6, -2.5]];
function syncTowers(){ const root = W3.coinTowers; if (!root) return;
  const n = S.players.length;
  if (root.userData.n !== n || root.userData.key !== S.gameId){ // rebuild the stands
    while (root.children.length){ const c = root.children[0]; root.remove(c); disposeTree(c); }
    root.userData.n = n; root.userData.key = S.gameId; W3.towers = [];
    S.players.forEach((p, k) => { const [x, z] = TOWER_SPOTS[k] || TOWER_SPOTS[0]; const grp = new THREE.Group(); grp.position.set(x, 0, z);
      const base = new THREE.Mesh(G3.cyl(20), colorMat(p.color)); base.scale.set(.2, .05, .2); base.position.y = .025; base.receiveShadow = true; grp.add(base);
      const im = new THREE.InstancedMesh(G3.coin, G3.gold, 24); im.count = 0; im.castShadow = true; grp.add(im);
      const label = textSprite(p.name, '#ffffff', Q.small ? .17 : .14, 'rgba(10,18,32,.8)'); grp.add(label);
      root.add(grp); W3.towers[k] = {grp, im, label, shown:0, text:''}; }); }
  S.players.forEach((p, k) => { const tw = W3.towers[k]; if (!tw) return;
    const nw = p.out ? 0 : netWorth(p), want = p.out ? 0 : clamp(Math.round(nw/80), 1, 24);
    if (tw.shown !== want){ const from = tw.shown; tw.shown = want; const m = new THREE.Matrix4();
      const set = cnt => { tw.im.count = cnt; for (let c = 0; c < cnt; c++){ m.makeRotationY(c*.7); m.setPosition(Math.sin(c*1.7)*.012, .07 + c*.033, Math.cos(c*1.3)*.012); tw.im.setMatrixAt(c, m); } tw.im.instanceMatrix.needsUpdate = true; tw.label.position.y = .22 + cnt*.033; };
      if (!W3.ready || from === 0 && !tw.text) set(want);
      else { const steps = Math.abs(want - from); animate(Math.min(900, 90*steps + 120), t => set(Math.round(lerp(from, want, t)))); } }
    const text = `${p.name} · ${money(nw)}`; if (tw.text !== text){ tw.text = text; tw.label.userData.draw(text); } }); }

/* ---------- skyline around the table ---------- */
function buildSkyline(root){ g3();
  // the ground: a pool of light around the table that fades into the night
  const gc = document.createElement('canvas'); gc.width = gc.height = 256; const gx = gc.getContext('2d'), gr = gx.createRadialGradient(128, 128, 14, 128, 128, 128);
  [[0, '#3d6c9c'], [.2, '#2c527b'], [.42, '#1b3352'], [.8, '#0f1b2f'], [1, '#0d1626']].forEach(([o, col]) => gr.addColorStop(o, col)); gx.fillStyle = gr; gx.fillRect(0, 0, 256, 256);
  const floor = new THREE.CircleGeometry(46, 48); floor.rotateX(-Math.PI/2); floor.translate(0, -.32, 0); const fm = new THREE.Mesh(floor, new THREE.MeshLambertMaterial({map:canvasTex(gc)})); fm.receiveShadow = true; root.add(fm);
  const table = new Kit(); table.box('#1d3557', 11.6, .3, 11.6, 0, -.3, 0); table.box('#2f5583', 11.74, .07, 11.74, 0, -.31, 0); root.add(table.build());      // the table under the board
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#16233a'; x.fillRect(0, 0, 64, 128);
  for (let r = 0; r < 16; r++) for (let q = 0; q < 6; q++){ x.fillStyle = Math.random() < .42 ? (Math.random() < .5 ? '#ffd98a' : '#9fd3ff') : '#22334f'; x.fillRect(4 + q*10, 4 + r*8, 6, 5); }
  const tex = canvasTex(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const geos = []; let seed = 7; const r = () => (seed = (seed*16807) % 2147483647)/2147483647;
  for (let n = 0; n < 70; n++){ const a = n/70*Math.PI*2 + r()*.05, d = 19 + r()*9, w = 1.2 + r()*2.2, h = 2 + r()*r()*11, dd = 1.2 + r()*2;
    const g = new THREE.BoxGeometry(w, h, dd); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k)*w/2, uv.getY(k)*h/4);
    g.rotateY(-a); g.translate(Math.cos(a)*d, h/2 - .35, Math.sin(a)*d); geos.push(g); }
  const geo = joinGeos(geos);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({map:tex, fog:true})); root.add(mesh);
  // a few slow drifting coins high above, for atmosphere
  const sky = new THREE.InstancedMesh(G3.coin, G3.gold, 6); sky.frustumCulled = false; root.add(sky);
  IDLE.add(s => { for (let n = 0; n < 6; n++){ const a = n/6*Math.PI*2 + s*.05, rr = 12 + (n % 3)*1.5, hh = 5.5 + (n % 3)*.9;
      sky.setMatrixAt(n, _m4.compose(_v3.set(Math.cos(a)*rr, hh + Math.sin(s*.8 + n)*.3, Math.sin(a)*rr), _q3.setFromEuler(_e3.set(Math.PI/2.4, s*.8 + n, 0)), _s3.set(1.6, 1.6, 1.6))); } sky.instanceMatrix.needsUpdate = true; }); }

/* ---------- tokens: accessories that show what each player has done ---------- */
const TOKEN_TOP = { orb:.42, rocket:.57, gem:.49, donut:.34 };
function accessory(name){ const k = new Kit();
  if (name === 'cap'){ k.cyl('#1d1d1d', .07, .05, 0, 0, 0, 12); k.box('#1d1d1d', .2, .02, .2, 0, .05, 0, Math.PI/4); k.as('metal', () => { k.tube('#ffc93c', .006, .1, .08, .02, .0, 0, 0, .2); k.sph('#ffc93c', .016, .09, -.03, 0); }); }
  if (name === 'crown'){ k.as('metal', () => { k.cyl('#ffc93c', .1, .05, 0, 0, 0, 14); for (let n = 0; n < 5; n++){ const a = n/5*Math.PI*2; k.cone('#ffc93c', .028, .07, Math.cos(a)*.085, .05, Math.sin(a)*.085, 5); } });
    k.as('glow', () => [0, 2, 4].forEach(n => { const a = n/5*Math.PI*2 + .6; k.sph(['#e63946', '#3a86ff', '#06d6a0'][n/2], .016, Math.cos(a)*.1, .028, Math.sin(a)*.1); })); }
  if (name === 'shield'){ k.as('metal', () => k.geo(G3.shield, '#3a86ff', 0, 0, 0)); k.as('glow', () => k.box('#ffffff', .03, .12, .036, 0, -.06, 0)); }
  if (name === 'ball'){ k.as('metal', () => { k.sph('#2b2d33', 1, 0, 0, 0); }); }
  if (name === 'halo'){ k.as('glow', () => k.torus('#ffd23f', .23, .012, 0, 0, 0, Math.PI/2, 0, 0)); }
  if (name === 'cloud'){ [[0, 0, 0, .09], [.08, -.01, .02, .07], [-.08, -.01, -.01, .07], [.03, .04, -.03, .065]].forEach(([x, y, z, r]) => k.sph('#6c7689', r, x, y, z, 1.2, .9, 1));
    k.as('glow', () => [-.06, 0, .06].forEach((x, n) => k.tube('#8ec5ff', .006, .07, x, -.1 - n*.02, .01, 0, 0, .3))); }
  return k.build(); }
function syncTokenGear(){
  const living = S.players.filter(p => !p.out), nws = living.map(p => netWorth(p)), best = Math.max(...nws);
  const leaderOk = living.length > 1 && S.round >= 2 && nws.filter(v => v === best).length === 1;
  S.players.forEach((p, pi) => { const tok = TOK[pi]; if (!tok) return; const o = tok.object3D;
    const gear = o.userData.gear || (o.userData.gear = {}), top = TOKEN_TOP[p.shape] || .42;
    const want = { cap:(p.courses || []).length > 0, shield:!!p.ins, ball:p.debt > 0, crown:leaderOk && !p.out && netWorth(p) === best, halo:p.goal && p.savings >= p.goal.amount, cloud:!p.out && (p.wb ?? 60) < 25 };
    for (const name in want){
      if (want[name] && !gear[name]){ const a = accessory(name); gear[name] = a; o.add(a); a.userData.base = 1;
        if (name === 'cap') a.position.set(0, top - .02, 0); if (name === 'crown') a.position.set(0, top + .14, 0); if (name === 'shield') a.position.set(.22, .32, 0);
        if (name === 'halo') a.position.set(0, .02, 0); if (name === 'cloud') a.position.set(0, top + (want.crown ? .42 : .3), 0); if (name === 'ball') a.position.set(-.26, .06, .08);
        if (W3.ready){ a.userData.popping = true; a.scale.setScalar(.01); animate(500, t => a.scale.setScalar(Math.max(.01, easeOutBack(t))*a.userData.base), () => { a.userData.popping = false; }); sparkle(worldOf(a), name === 'ball' ? '#666' : '#ffd23f', 8); } }
      else if (!want[name] && gear[name]){ const a = gear[name]; delete gear[name]; a.userData.popping = true; animate(350, t => a.scale.setScalar(Math.max(.01, 1 - t)*a.userData.base), () => { o.remove(a); disposeTree(a); }); } }
    if (gear.ball){ const lim = D().credit ? Math.max(100, creditLimit(p)) : 400, r = clamp(.045 + p.debt/lim*.11, .045, .16); gear.ball.userData.base = r; if (!gear.ball.userData.popping) gear.ball.scale.setScalar(r); gear.ball.position.y = r; } }); }
function tickTokens(s){ S.players.forEach((p, pi) => { const tok = TOK[pi]; if (!tok || !tok.object3D.userData.gear) return; const gear = tok.object3D.userData.gear;
  if (gear.crown) gear.crown.rotation.y = s*1.4; if (gear.shield){ gear.shield.rotation.y = s*1.1; gear.shield.position.y = .32 + Math.sin(s*2 + pi)*.03; }
  if (gear.halo) gear.halo.rotation.y = s;
  if (gear.cloud){ gear.cloud.position.x = Math.sin(s*1.3 + pi)*.05; gear.cloud.rotation.y = Math.sin(s*.7)*.4; } });
  // the current player's token breathes a little
  const c = cur(), pi = c ? pidx(c) : -1;
  TOK.forEach((t, k) => { if (!t || t.object3D.userData.squash) return; const sc = k === pi && S.phase !== 'setup' && !S.over ? 1 + Math.sin(s*4)*.035 : 1; t.object3D.scale.set(1, sc, 1); }); }

/* ---------- effects: coins, floating amounts, sparkles, dust, confetti ---------- */
function fxRoot(){ return W3.root || $('a-scene').object3D; }
function tokenPos(pi){ const t = TOK[pi]; const v = t ? t.object3D.position.clone() : (S.players[pi] ? tokenWorld(pi, S.players[pi].pos) : new THREE.Vector3()); v.y += .35; return v; }
function lotPos(i){ const tc = W3.lots[i]; if (!tc || !tc.lot) return new THREE.Vector3(tilePos(i).x*.75, .4, tilePos(i).z*.75); const top = tc.lotModel && tc.lotModel.userData.top || .3; return worldOf(tc.lot, top*.8 + .1); }
const piggyPos = () => W3.piggy ? worldOf(W3.piggy, .6) : new THREE.Vector3(-1.5, .6, 1.2);
/** Particles of one kind are a single instanced mesh, so a shower of coins or confetti is one draw call. */
class Pool {
  constructor(geo, mat, n, shadow = false){ this.n = n; this.free = Array.from({length:n}, (_, k) => n - 1 - k); const im = this.im = new THREE.InstancedMesh(geo, mat, n);
    im.frustumCulled = false; im.castShadow = shadow; im.visible = false; for (let k = 0; k < n; k++){ im.setMatrixAt(k, _m4.makeScale(0, 0, 0)); im.setColorAt(k, _c3.set('#ffffff')); } fxRoot().add(im); }
  /** a free particle, or -1 */
  take(color = '#ffffff'){ const k = this.free.pop(); if (k === undefined) return -1; this.im.setColorAt(k, _c3.set(color)); this.im.instanceColor.needsUpdate = true; this.im.visible = true; return k; }
  put(k, x, y, z, rx, ry, rz, s){ this.im.setMatrixAt(k, _m4.compose(_v3.set(x, y, z), _q3.setFromEuler(_e3.set(rx, ry, rz)), _s3.set(s, s, s))); this.im.instanceMatrix.needsUpdate = true; }
  give(k){ this.im.setMatrixAt(k, _m4.makeScale(0, 0, 0)); this.im.instanceMatrix.needsUpdate = true; this.free.push(k); if (this.free.length === this.n) this.im.visible = false; }
}
const POOLS = {}, MAKE_POOL = { coin:() => new Pool(G3.coin, G3.gold, 48, true), spark:() => new Pool(G3.spark, new THREE.MeshBasicMaterial(), 120),
  puff:() => new Pool(G3.sph, new THREE.MeshBasicMaterial({transparent:true, opacity:.5}), 60), bit:() => new Pool(G3.bit, new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), 140) };
const pool = kind => POOLS[kind] || (POOLS[kind] = MAKE_POOL[kind]());
function coinsFly(a, b, n = 5, opt = {}){ if (!a || !b) return; const P = pool('coin'), h = .8 + a.distanceTo(b)*.25;
  for (let k = 0; k < n; k++){ const c = P.take(), last = k === n - 1, jx = (Math.random() - .5)*.25, jz = (Math.random() - .5)*.25, spin = 6 + Math.random()*6;
    setTimeout(() => animate(650 + Math.random()*200, t => { if (c < 0) return; const e = ease(t); P.put(c, lerp(a.x, b.x + jx, e), lerp(a.y, b.y, t) + Math.sin(Math.PI*t)*h, lerp(a.z, b.z + jz, e), t*spin, t*3, 0, 1); },
      () => { if (c >= 0) P.give(c); if (last){ if (opt.end) opt.end(); sparkle(b, opt.color || '#ffd23f', 5); } }), k*70); } }
function floatText(pos, txt, color){ const s = textSprite(txt, color, .3); s.position.copy(pos); s.position.y += .25; fxRoot().add(s);
  const y0 = s.position.y; animate(1700, t => { s.position.y = y0 + t*.9; s.material.opacity = t < .7 ? 1 : 1 - (t - .7)/.3; }, () => { fxRoot().remove(s); s.material.map.dispose(); s.material.dispose(); }); }
function sparkle(pos, color = '#ffd23f', n = 10){ const P = pool('spark');
  for (let k = 0; k < n; k++){ const c = P.take(k % 3 ? color : '#ffffff'); if (c < 0) return; let x = pos.x, y = pos.y, z = pos.z, vy = .6 + Math.random()*1.2; const vx = (Math.random() - .5)*1.6, vz = (Math.random() - .5)*1.6;
    animate(700 + Math.random()*300, (t, dt) => { const d = dt/1000; x += vx*d; y += vy*d; z += vz*d; vy -= 2.4*d; P.put(c, x, y, z, t*9, t*7, 0, t < .5 ? 1.15 : 2.3*(1 - t)); }, () => P.give(c)); } }
function puff(pos, color = '#cfd6e0'){ const P = pool('puff'), c = P.take(color); if (c < 0) return;
  animate(700, t => P.put(c, pos.x, pos.y + t*.17, pos.z, 0, 0, 0, (.05 + t*.18)*(t > .6 ? (1 - t)/.4 : 1)), () => P.give(c)); }
function dust(lot){ for (let k = 0; k < 8; k++){ const a = k/8*Math.PI*2, p = worldOf(lot, .05); p.x += Math.cos(a)*.4; p.z += Math.sin(a)*.25; puff(p); } }
function confetti(){ if (calm()) return; const P = pool('bit'), cols = ['#ffbe0b', '#fb5607', '#ff006e', '#8338ec', '#3a86ff', '#06d6a0'];
  for (let k = 0; k < 140; k++){ const c = P.take(cols[k % cols.length]); if (c < 0) return; const x = (Math.random() - .5)*10, z = (Math.random() - .5)*10, y = 5 + Math.random()*3, drift = (Math.random() - .5)*1.6, r = Math.random()*6 + 2;
    animate(2600 + Math.random()*1800, t => P.put(c, x + drift*t, y - t*(y - .1), z, t*r*3, t*r*2, t*r, 1), () => P.give(c)); } }
function bigArrow(up){ const tc = W3.lots[TILES.findIndex(t => t.t === 'market')]; const at = tc ? worldOf(tc.lot, 0) : new THREE.Vector3(-3.5, 0, -3.5);
  const col = up ? '#2ec4b6' : '#ef476f', mat = new THREE.MeshStandardMaterial({color:col, emissive:col, emissiveIntensity:.5, transparent:true});
  const g = new THREE.Group(), sh = new THREE.Mesh(G3.cyl(10), mat), hd = new THREE.Mesh(G3.cone(10), mat); sh.scale.set(.09, .9, .09); hd.scale.set(.22, .35, .22); hd.position.y = .62; g.add(sh, hd);
  if (!up) g.rotation.z = Math.PI; g.position.copy(at); fxRoot().add(g);
  animate(1800, t => { g.position.y = up ? .5 + t*2 : 3 - t*2.4; g.rotation.y = t*4; mat.opacity = t > .8 ? (1 - t)/.2 : 1; }, () => { fxRoot().remove(g); mat.dispose(); }); }
function shieldFlash(pi){ const p = tokenPos(pi); const m = new THREE.Mesh(G3.sph, new THREE.MeshStandardMaterial({color:'#3a86ff', emissive:'#3a86ff', emissiveIntensity:.4, transparent:true, opacity:.45}));
  m.position.copy(p); m.position.y -= .1; fxRoot().add(m); animate(900, t => { m.scale.setScalar(.2 + t*.4); m.material.opacity = .45*(1 - t); }, () => { fxRoot().remove(m); m.material.dispose(); }); }
function medal(pi, e){ const s = emojiSprite(e || '🏅', .5); const p = tokenPos(pi); s.position.copy(p); s.renderOrder = 21; s.material.depthTest = false; fxRoot().add(s);
  animate(1800, t => { s.position.y = p.y + .3 + easeOutBack(Math.min(1, t*2))*.6; const k = t < .15 ? t/.15 : 1; s.scale.setScalar(.5*k); s.material.opacity = t > .75 ? (1 - t)/.25 : 1; },
    () => { fxRoot().remove(s); s.material.dispose(); }); sparkle(p, '#ffd23f', 12); }
function topple(pi){ const t = TOK[pi]; if (!t) return; const o = t.object3D; o.userData.toppling = true; o.visible = true;
  animate(1200, k => { o.rotation.z = Math.min(1, k*1.6)*Math.PI/2; o.position.y = .12 - Math.max(0, k - .5)*.6; }, () => { o.visible = false; o.rotation.z = 0; o.userData.toppling = false; }); }

/** play an effect here; the host also sends it to every guest */
function fx(kind, d = {}){ playFx(kind, d); bcast({t:'fx', kind, d}); }
function playFx(kind, d){ if (!W3.ready) return; const n = x => Math.floor(+x), ok = pi => n(pi) >= 0 && n(pi) < S.players.length, okT = i => n(i) >= 0 && n(i) < 24;
  const P = o => o && ok(o.pi) ? tokenPos(n(o.pi)) : o && okT(o.tile) ? lotPos(n(o.tile)) : o && o.piggy ? piggyPos() : null;
  switch (kind){
    case 'coins': coinsFly(P(d.from), P(d.to), clamp(n(d.n) || 4, 1, 10), {color:d.color === 'blue' ? '#7ab8ff' : undefined, end:d.to && d.to.piggy ? () => wigglePiggy() : null}); break;
    case 'payday': if (ok(d.pi)){ const p = tokenPos(n(d.pi)), top = p.clone(); top.y += 2.6; coinsFly(top, p, 8);
        if (+d.save > 0) setTimeout(() => coinsFly(p, piggyPos(), 3, {color:'#7ab8ff', end:wigglePiggy}), 900); } break;
    case 'market': bigArrow(!!d.up); break;
    case 'badge': if (ok(d.pi)) medal(n(d.pi), String(d.e || '🏅').slice(0, 4)); break;
    case 'shield': if (ok(d.pi)) shieldFlash(n(d.pi)); break;
    case 'set': setTiles(String(d.g)).forEach(i => sparkle(lotPos(i), '#ffd23f', 12)); break;
    case 'confetti': confetti(); break;
    case 'topple': if (ok(d.pi)) topple(n(d.pi)); break;
  } }
function wigglePiggy(){ const p = W3.piggy; if (!p) return; animate(500, t => { p.rotation.z = Math.sin(t*Math.PI*4)*.12*(1 - t); p.scale.setScalar(1 + Math.sin(t*Math.PI)*.08); }); }

/* ---------- money popups: show every change of cash and savings above the token ---------- */
const POP = {};
function syncMoneyPops(){ if (!W3.ready || S.phase === 'setup') return;
  S.players.forEach((p, pi) => { const cash = p.cash + (p.funMoney || 0), sav = p.savings, key = S.gameId + '|' + pi;
    const was = POP[key]; POP[key] = {cash, sav};
    if (!was) return;
    const dc = cash - was.cash, ds = sav - was.sav; if (!dc && !ds) return;
    clearTimeout(was.tm); const acc = {dc:(was.acc ? was.acc.dc : 0) + dc, ds:(was.acc ? was.acc.ds : 0) + ds};
    POP[key].acc = acc; POP[key].tm = setTimeout(() => { POP[key].acc = null; const pos = tokenPos(pi);
      if (acc.dc) floatText(pos, (acc.dc > 0 ? '+' : '−') + money(Math.abs(acc.dc)), acc.dc > 0 ? '#5df2a8' : '#ff6b81');
      if (acc.ds){ const p2 = pos.clone(); p2.y += .35; floatText(p2, '🐷 ' + (acc.ds > 0 ? '+' : '−') + money(Math.abs(acc.ds)), '#8ec5ff'); } }, 220); }); }

/** called from updateUI on every device */
function syncWorld(){ if (!W3.root || S.phase === 'setup' || !S.players.length) return;
  syncTowers(); syncTokenGear(); syncMoneyPops(); }
/** a new game or a resumed one: the town rises from the ground, the camera swoops in */
function worldIntro(){ W3.ready = false; for (const k in POP) delete POP[k];
  if (W3.coinTowers){ W3.coinTowers.userData.key = null; }
  setTimeout(() => { W3.ready = true; syncWorld(); }, 50);
  if (!calm()){ Town.clear();
    W3.lots.forEach((tc, i) => { if (!tc || !tc.lotModel) return; const m = tc.lotModel, settled = lotMoves(tc); m.scale.set(1, .01, 1);
      setTimeout(() => animate(700, t => m.scale.set(1, Math.max(.01, easeOutBack(t)), 1), settled), 250 + i*55); }); }
  Layout.measure(); const c = CAM(); if (c) c.swoop(); }

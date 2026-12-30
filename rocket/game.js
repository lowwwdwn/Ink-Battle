/* Ink League: drawing, sound, input and menus. The match itself lives in sim.js. */
(function () {
'use strict';
var T = THREE, S = window.Sim, A = S.A, $ = function (i) { return document.getElementById(i); };
var INK = 0x1f3a9e, PAPER = '#fbf9ef', TEAM = [0x2f6bff, 0xf0398f], TCSS = ['#2f6bff', '#f0398f'], TNAME = ['Blue', 'Pink'], YEL = 0xffd21f;
var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
var isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

/* ---------- saved choices ---------- */
var opt = { size: 2, skill: 0, minutes: 3, players: 1, side: 'with', body: 0, mute: false };
try { var sv = JSON.parse(localStorage.getItem('inkleague') || '{}'); for (var kk in opt) if (typeof sv[kk] === typeof opt[kk]) opt[kk] = sv[kk]; } catch (e) {}
function save() { try { localStorage.setItem('inkleague', JSON.stringify(opt)); } catch (e) {} }

/* ---------- scene ---------- */
var renderer;
try { renderer = new T.WebGLRenderer({ canvas: $('c'), antialias: true }); }
catch (e) { $('ov').innerHTML = '<div class="card"><h2>No 3D here</h2><p>This browser has WebGL turned off, and Ink League needs it. Try another browser or device.</p></div>'; return; }
var PR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setClearColor(PAPER); renderer.autoClear = false;
var scene = new T.Scene(), cams = [new T.PerspectiveCamera(62, 1, 0.2, 260), new T.PerspectiveCamera(62, 1, 0.2, 260)];
scene.add(new T.HemisphereLight(0xffffff, 0xc9d2ee, 0.62));
var sun = new T.DirectionalLight(0xffffff, 0.55); sun.position.set(12, 40, -18); scene.add(sun);
function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c) { var t = new T.CanvasTexture(c); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; }
function rnd(a, b) { return a + Math.random() * (b - a); }

/* pitch markings, drawn like someone used a ruler for only half of them */
function pitchTex() {
  var c = canvas(1024, 2048), g = c.getContext('2d'), sx = 1024 / 60, sy = 2048 / 96;
  function x(v) { return (v + 30) * sx; } function y(v) { return (48 - v) * sy; }
  g.fillStyle = '#fffdf5'; g.fillRect(0, 0, 1024, 2048);
  g.fillStyle = 'rgba(47,107,255,.13)'; g.fillRect(0, y(0), 1024, 1024);
  g.fillStyle = 'rgba(240,57,143,.13)'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(110,150,225,.42)'; g.lineWidth = 2;
  for (var i = -30; i <= 30; i += 2) { g.beginPath(); g.moveTo(x(i), 0); g.lineTo(x(i), 2048); g.stroke(); }
  for (i = -48; i <= 48; i += 2) { g.beginPath(); g.moveTo(0, y(i)); g.lineTo(1024, y(i)); g.stroke(); }
  /* highlighter goal boxes */
  [[1, TCSS[1]], [-1, TCSS[0]]].forEach(function (e) {
    g.save(); g.beginPath(); g.rect(x(-15), Math.min(y(e[0] * 28), y(e[0] * 42)), 30 * sx, 14 * sy); g.clip();
    g.strokeStyle = e[1]; g.globalAlpha = 0.26; g.lineWidth = 17;
    for (var k = -20; k < 40; k++) { g.beginPath(); g.moveTo(x(-16 + k * 1.7), y(e[0] * 43)); g.lineTo(x(-24 + k * 1.7), y(e[0] * 27)); g.stroke(); }
    g.restore();
  });
  function line(pts, w) {
    g.strokeStyle = '#1f3a9e'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w || 9;
    for (var r = 0; r < 2; r++) {
      g.globalAlpha = r ? 0.55 : 0.95; g.beginPath();
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])) / 5));
        for (var j = i ? 1 : 0; j <= n; j++) { var f = j / n; g[i || j ? 'lineTo' : 'moveTo'](x(a[0] + (b[0] - a[0]) * f) + rnd(-2.5, 2.5), y(a[1] + (b[1] - a[1]) * f) + rnd(-2.5, 2.5)); }
      }
      g.stroke(); g.lineWidth = 3;
    }
    g.globalAlpha = 1;
  }
  function circ(cx, cz, r, a0, a1) { var p = []; for (var i = 0; i <= 40; i++) { var a = a0 + (a1 - a0) * i / 40; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } line(p); }
  line([[-30, 0], [30, 0]]); circ(0, 0, 9, 0, 6.4); circ(0, 0, 0.6, 0, 6.4);
  [1, -1].forEach(function (s) {
    line([[-15, 42 * s], [-15, 28 * s], [15, 28 * s], [15, 42 * s]]); circ(0, 28 * s, 6, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI);
    line([[-8, 37 * s], [8, 37 * s]], 6);
  });
  /* margin scribbles */
  g.fillStyle = 'rgba(31,58,158,.5)'; g.textAlign = 'center';
  function note(t, X, Z, s, r) { g.save(); g.translate(x(X), y(Z)); g.scale(-1, 1); g.rotate(r); g.font = s + 'px "Gochi Hand","Comic Sans MS",cursive'; g.fillText(t, 0, 0); g.restore(); }
  note('nice save!', -21, -24, 46, -0.2); note('7 x 8 = 56', 21, 11, 40, 0.15); note('GO GO GO', 20, -12, 52, -0.12); note('do not flip here', -20, 20, 38, 0.2); note('shoot >', 7, 17, 38, -1.5); note('< shoot', -7, -17, 38, -1.5);
  return tex(c);
}
var SDF = [
  'float rb(vec3 p,vec3 h,float r){vec3 q=abs(p)-(h-r);return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}',
  'float dA(vec3 p){return rb(p-vec3(0.,' + A.HY + '.,0.),vec3(' + A.HX + '.,' + A.HY + '.,' + A.HZ + '.),' + A.R + '.);}',
  'float dB(vec3 p){return rb(vec3(p.x,p.y-' + (A.GH / 2).toFixed(3) + ',abs(p.z)-' + (A.HZ + (A.GD - A.GIN) / 2).toFixed(3) + '),vec3(' + A.GX.toFixed(3) + ',' + (A.GH / 2).toFixed(3) + ',' + ((A.GD + A.GIN) / 2).toFixed(3) + '),' + A.GR.toFixed(3) + ');}'].join('\n');
function shell(hx, hy, hz, r, cy, cz, frag, uni) {
  var g = new T.BoxBufferGeometry(2, 2, 2, 24, 24, 24), p = g.attributes.position, n = g.attributes.normal;
  function m(u, h) { var a = Math.abs(u), s = u < 0 ? -1 : 1; return a < 0.334 ? u * 3 * (h - r) : s * (h - r + r * Math.tan((a - 1 / 3) * 1.5 * Math.PI / 4)); }
  for (var i = 0; i < p.count; i++) {
    var x = m(p.getX(i), hx), y = m(p.getY(i), hy), z = m(p.getZ(i), hz);
    var a = Math.max(-hx + r, Math.min(hx - r, x)), b = Math.max(-hy + r, Math.min(hy - r, y)), c = Math.max(-hz + r, Math.min(hz - r, z));
    var dx = x - a, dy = y - b, dz = z - c, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
    p.setXYZ(i, a + dx * r, b + dy * r + cy, c + dz * r + cz); n.setXYZ(i, dx, dy, dz);
  }
  g.computeBoundingSphere();
  return new T.Mesh(g, new T.ShaderMaterial({
    side: T.BackSide, transparent: true, extensions: { derivatives: true }, uniforms: uni,
    vertexShader: 'varying vec3 P;varying vec3 N;void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: 'precision highp float;varying vec3 P;varying vec3 N;\n' + SDF + '\nconst vec3 ink=vec3(.122,.227,.62);const vec3 blue=vec3(.184,.42,1.);const vec3 pink=vec3(.94,.224,.56);\nfloat ln(float v,float w){float f=fwidth(v);return (1.-smoothstep(w,w+f*1.5,abs(v)))*clamp(w*3./max(f,.0001),0.,1.);}\nfloat gr(float v,float s,float w){return ln((fract(v/s+.5)-.5)*s,w);}\n' + frag
  }));
}
var uField = { map: { value: null } };
var field = shell(A.HX, A.HY, A.HZ, A.R, A.HY, 0, [
  'uniform sampler2D map;void main(){float g=dB(P);if(g<-.012)discard;',
  'vec3 tm=P.z>0.?pink:blue;vec3 fl=texture2D(map,vec2((P.x+30.)/60.,(P.z+48.)/96.)).rgb;',
  'float along=abs(N.x)>abs(N.z)?P.z:P.x;float grid=max(gr(P.y,2.,.035),gr(along,2.,.035));if(P.y>12.)grid=max(gr(P.x,6.,.05),gr(P.z,6.,.05))*step(.5,abs(N.y))+grid*step(abs(N.y),.5)*.6;',
  'float band=smoothstep(4.9,5.,P.y)*(1.-smoothstep(6.1,6.2,P.y));float hatch=smoothstep(.25,.35,abs(fract((along+P.y)*.5)-.5));',
  'float low=1.-smoothstep(1.5,6.,P.y);vec3 wall=mix(vec3(1.,.993,.965),tm,.10+.12*low);float a=mix(.36,.94,low);',
  'wall=mix(wall,vec3(.43,.59,.9),grid*.55);a=max(a,grid*.45);wall=mix(wall,tm,band*mix(.55,.85,hatch));a=max(a,band*.9);',
  'float edge=max(ln(P.y-5.,.07),ln(P.y-6.15,.07));wall=mix(wall,ink,edge);a=max(a,edge);',
  'float f=1.-smoothstep(.0,.9,P.y);vec3 c=mix(wall,fl,f);a=mix(a,1.,f);if(P.y>17.)a*=.35;',
  'float seam=ln(P.y-1.2,.05)*.6;c=mix(c,ink,seam);',
  'float rim=1.-smoothstep(.16,.2,g);rim*=step(.02,P.y);c=mix(c,ink,rim);a=max(a,rim);gl_FragColor=vec4(c,a);}'].join('\n'), uField);
scene.add(field);
[1, -1].forEach(function (s) {
  var m = shell(A.GX, A.GH / 2, (A.GD + A.GIN) / 2, A.GR, A.GH / 2, s * (A.HZ + (A.GD - A.GIN) / 2), [
    'void main(){float g=dA(P);if(g<.012)discard;vec3 tm=P.z>0.?pink:blue;',
    'vec3 q=P;float net=max(max(gr(q.x+q.y,1.1,.045),gr(q.x-q.y,1.1,.045))*step(.5,abs(N.z)),max(gr(q.z+q.y,1.1,.045),gr(q.z-q.y,1.1,.045))*step(abs(N.z),.5));',
    'if(abs(N.y)>.7)net=max(gr(q.x+q.z,1.1,.045),gr(q.x-q.z,1.1,.045));float fl=step(P.y,.05);',
    'vec3 c=mix(vec3(1.,.993,.965),tm,fl>.5?.55:.38);c=mix(c,ink,net*(fl>.5?.12:.75));gl_FragColor=vec4(c,1.);}'].join('\n'), {});
  m.renderOrder = 1; scene.add(m);
  /* the goal frame: a fat marker line */
  var pts = [], r = A.GR, cx = A.GX - r, cy = A.GH - r, i; pts.push(new T.Vector3(-A.GX, 0, 0), new T.Vector3(-A.GX, 2.5, 0));
  for (i = 0; i <= 6; i++) pts.push(new T.Vector3(-cx - Math.cos(i / 6 * Math.PI / 2) * r, cy + Math.sin(i / 6 * Math.PI / 2) * r, 0));
  for (i = 6; i >= 0; i--) pts.push(new T.Vector3(cx + Math.cos(i / 6 * Math.PI / 2) * r, cy + Math.sin(i / 6 * Math.PI / 2) * r, 0));
  pts.push(new T.Vector3(A.GX, 2.5, 0), new T.Vector3(A.GX, 0, 0));
  var curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  [[0.24, TEAM[s > 0 ? 1 : 0], T.FrontSide], [0.33, INK, T.BackSide]].forEach(function (e) {
    var t = new T.Mesh(new T.TubeBufferGeometry(curve, 60, e[0], 8), new T.MeshBasicMaterial({ color: e[1], side: e[2] })); t.position.z = s * (A.HZ + 0.05); scene.add(t);
  });
});

/* the stands and sky: one long doodle wrapped round the pitch */
var backdrop = (function () {
  var W = 2048, H = 512, c = canvas(W, H), g = c.getContext('2d'), i, x, y;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(110,150,225,.22)'; g.lineWidth = 1.5;
  for (i = 0; i < W; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); } for (i = 0; i < H; i += 32) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
  g.lineWidth = 3; g.strokeStyle = '#1f3a9e'; g.lineJoin = 'round';
  function cloud(x, y, s) { g.beginPath(); g.arc(x, y, 18 * s, Math.PI * 0.6, Math.PI * 1.6); g.arc(x + 22 * s, y - 14 * s, 20 * s, Math.PI * 1.1, Math.PI * 1.9); g.arc(x + 48 * s, y, 17 * s, Math.PI * 1.4, Math.PI * 0.4); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
  cloud(150, 110, 1.3); cloud(560, 70, 1); cloud(1010, 130, 1.5); cloud(1390, 80, 1.1); cloud(1800, 120, 1.4);
  g.fillStyle = '#ffd21f'; g.beginPath(); g.arc(780, 95, 34, 0, 7); g.fill(); g.stroke();
  for (i = 0; i < 12; i++) { var a = i * Math.PI / 6; g.beginPath(); g.moveTo(780 + Math.cos(a) * 44, 95 + Math.sin(a) * 44); g.lineTo(780 + Math.cos(a) * 62, 95 + Math.sin(a) * 62); g.stroke(); }
  [[360, 90, 1], [1600, 60, -1], [1210, 95, 1]].forEach(function (p) { g.save(); g.translate(p[0], p[1]); g.scale(p[2], 1); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(62, 14); g.lineTo(12, 30); g.lineTo(16, 16); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(16, 16); g.lineTo(62, 14); g.stroke(); g.restore(); });
  for (var row = 0; row < 7; row++) {
    y = 232 + row * 40; g.fillStyle = row % 2 ? '#e8ecfa' : '#f5f3e6'; g.fillRect(0, y + 14, W, 40); g.lineWidth = 3; g.beginPath(); for (x = 0; x <= W; x += 32) g[x ? 'lineTo' : 'moveTo'](x, y + 14 + (x % W ? rnd(-2, 2) : 0)); g.stroke();
    for (x = 12 + row % 2 * 14; x < W - 8; x += 28) {
      if (Math.random() < 0.1) continue;
      var end = Math.cos(x / W * Math.PI * 2), hy = y + rnd(-3, 5), t = Math.random() < 0.5 + end * 0.45 ? 1 : 0;
      g.lineWidth = 2.5; g.fillStyle = Math.random() < 0.2 ? '#ffd21f' : TCSS[t]; g.beginPath(); g.moveTo(x - 10, y + 24); g.lineTo(x - 8, hy + 9); g.lineTo(x + 8, hy + 9); g.lineTo(x + 10, y + 24); g.fill(); g.stroke();
      if (Math.random() < 0.3) { g.beginPath(); g.moveTo(x - 8, hy + 10); g.lineTo(x - 13, hy - 10); g.moveTo(x + 8, hy + 10); g.lineTo(x + 13, hy - 10); g.stroke(); }
      g.fillStyle = '#fffdf5'; g.beginPath(); g.arc(x, hy, 8.5, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#1f3a9e'; g.fillRect(x - 4, hy - 3, 2.5, 3); g.fillRect(x + 2, hy - 3, 2.5, 3); g.lineWidth = 1.6; g.beginPath(); g.arc(x, hy + 1, 3.5, 0.2, 2.9); g.stroke();
    }
  }
  var t2 = tex(c); t2.wrapS = T.RepeatWrapping;
  var m = new T.Mesh(new T.CylinderBufferGeometry(88, 74, 76, 48, 1, true), new T.MeshBasicMaterial({ map: t2, side: T.BackSide, depthWrite: false }));
  m.position.y = 26; m.renderOrder = -1; scene.add(m); return m;
})();

/* ---------- models ---------- */
var ramp = new T.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, T.LuminanceFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
var toon = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }), inkMat = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
/* parts: [geometry, colour, x,y,z, rx,ry,rz]. Returns a body mesh and an inverted-hull outline, one draw call each. */
function build(parts, w) {
  var pos = [], nor = [], col = [], out = [], m = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), v = new T.Vector3(), C = new T.Color();
  parts.forEach(function (d) {
    var g = d[0].index ? d[0].toNonIndexed() : d[0]; g.computeBoundingBox();
    var P = g.attributes.position, N = g.attributes.normal, b = g.boundingBox, i;
    e.set(d[5] || 0, d[6] || 0, d[7] || 0); q.setFromEuler(e); m.compose(new T.Vector3(d[2], d[3], d[4]), q, new T.Vector3(1, 1, 1)); C.set(d[1]);
    var cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2;
    var sx = 1 + 2 * w / Math.max(0.05, b.max.x - b.min.x), sy = 1 + 2 * w / Math.max(0.05, b.max.y - b.min.y), sz = 1 + 2 * w / Math.max(0.05, b.max.z - b.min.z);
    for (i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyQuaternion(q); nor.push(v.x, v.y, v.z); col.push(C.r, C.g, C.b);
      v.set((P.getX(i) - cx) * sx + cx, (P.getY(i) - cy) * sy + cy, (P.getZ(i) - cz) * sz + cz).applyMatrix4(m); out.push(v.x, v.y, v.z);
    }
  });
  function geo(p) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return g; }
  var a = geo(pos); a.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); a.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  var r = new T.Group(); r.add(new T.Mesh(a, toon)); r.add(new T.Mesh(geo(out), inkMat)); return r;
}
function box(x, y, z) { return new T.BoxBufferGeometry(x, y, z); }
function cyl(a, b, h, n) { return new T.CylinderBufferGeometry(a, b, h, n || 12); }
function wedge(w, h, d) { /* slopes down towards the front */
  var g = box(w, h, d), p = g.attributes.position; for (var i = 0; i < p.count; i++) if (p.getZ(i) > 0 && p.getY(i) > 0) p.setY(i, -h * 0.28); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
var ball6 = new T.SphereBufferGeometry(0.21, 10, 8), pup = new T.SphereBufferGeometry(0.1, 8, 6);
function eyes(y, z, x) { x = x || 0.27; return [[ball6, 0xffffff, x, y, z], [ball6, 0xffffff, -x, y, z], [pup, 0x16205a, x * 0.95, y + 0.03, z + 0.15], [pup, 0x16205a, -x * 0.95, y + 0.03, z + 0.15]]; }
var H = Math.PI / 2;
var BODIES = ['Pencil', 'Eraser', 'Sharpener'];
function carParts(kind, c) {
  var nozzle = [cyl(0.24, 0.34, 0.4), 0x55608f, 0, 0.12, -1.5, H]; /* flame end */
  if (kind === 0) return [[cyl(0.56, 0.56, 1.9, 6), c, 0, 0.1, -0.2, H], [cyl(0.02, 0.56, 0.95, 6), 0xf6d9a4, 0, 0.1, 1.2, H], [cyl(0.02, 0.17, 0.3, 6), 0x2a2f55, 0, 0.1, 1.56, H], [cyl(0.62, 0.62, 0.3, 12), 0xffd21f, 0, 0.1, -1.08, H], [box(0.1, 0.62, 0.7), c, 0.55, 0.42, -0.95, 0, 0, -0.5], [box(0.1, 0.62, 0.7), c, -0.55, 0.42, -0.95, 0, 0, 0.5], [box(1.5, 0.16, 1.7), 0x55608f, 0, -0.24, 0], nozzle].concat(eyes(0.68, 0.3));
  if (kind === 1) return [[box(1.35, 0.72, 1.35), c, 0, 0.12, -0.45], [box(1.22, 0.62, 1.1), 0xfff4f0, 0, 0.12, 0.75], [box(1.38, 0.16, 0.3), 0xffd21f, 0, 0.42, -0.45], [box(1.5, 0.16, 1.9), 0x55608f, 0, -0.26, 0], [box(1.5, 0.08, 0.34), c, 0, 0.86, -1.02], [box(0.1, 0.4, 0.2), 0x55608f, 0.5, 0.64, -1.02], [box(0.1, 0.4, 0.2), 0x55608f, -0.5, 0.64, -1.02], nozzle].concat(eyes(0.52, 0.78, 0.3));
  return [[wedge(1.45, 0.85, 2.5), c, 0, 0.14, 0.05], [box(0.7, 0.06, 1.05), 0xdfe5f5, 0, 0.35, 0.45, 0.24], [cyl(0.09, 0.09, 0.1), 0x55608f, 0, 0.42, 0.42, 0.24], [box(1.5, 0.16, 1.9), 0x55608f, 0, -0.26, 0], [box(1.55, 0.09, 0.4), 0xffd21f, 0, 0.86, -1.1], [box(0.1, 0.4, 0.24), 0x55608f, 0.55, 0.66, -1.1], [box(0.1, 0.4, 0.24), 0x55608f, -0.55, 0.66, -1.1], nozzle].concat(eyes(0.66, -0.25, 0.34));
}
var wheelG = build([[cyl(0.38, 0.38, 0.3, 14), 0x2a2f55, 0, 0, 0, 0, 0, H], [cyl(0.18, 0.18, 0.33, 8), 0xffffff, 0, 0, 0, 0, 0, H], [box(0.35, 0.08, 0.3), 0x2a2f55, 0, 0, 0]], 0.03).children[0].geometry;
function CarView(c, kind) {
  this.g = build(carParts(kind, TEAM[c.team]), 0.055); this.wh = []; this.c = c;
  for (var i = 0; i < 4; i++) { var h = new T.Group(), m = new T.Mesh(wheelG, toon); h.add(m); h.position.set(i % 2 ? 0.76 : -0.76, -0.25, i < 2 ? 0.82 : -0.82); this.g.add(h); this.wh.push(h); }
  this.sh = new T.Mesh(shadeG, new T.MeshBasicMaterial({ map: shadeT, transparent: true, depthWrite: false })); this.sh.renderOrder = 3; scene.add(this.sh); scene.add(this.g);
}
/* hatched pencil shadow */
var shadeT = (function () { var c = canvas(128, 128), g = c.getContext('2d'); g.beginPath(); g.arc(64, 64, 58, 0, 7); g.clip(); g.strokeStyle = 'rgba(31,58,158,.75)'; g.lineWidth = 5; for (var i = -128; i < 256; i += 11) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i - 60, 128); g.stroke(); } return tex(c); })();
var ringT = (function () { var c = canvas(128, 128), g = c.getContext('2d'); g.strokeStyle = '#1f3a9e'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,210,31,.45)'; g.fill(); return tex(c); })();
var shadeG = new T.PlaneBufferGeometry(1, 1); shadeG.rotateX(-H);
var ballG = new T.Group();
(function () { /* classic football panels, worked out per pixel */
  var W = 512, HH = 256, c = canvas(W, HH), g = c.getContext('2d'), im = g.createImageData(W, HH), d = im.data, f = (1 + Math.sqrt(5)) / 2, V5 = [], V6 = [], i, j;
  [[0, 1, f], [1, f, 0], [f, 0, 1]].forEach(function (b) { for (var s = 0; s < 4; s++) { var k = 0, v = b.map(function (n) { if (!n) return 0; var r = (s >> k & 1) ? -n : n; k++; return r; }), l = Math.sqrt(1 + f * f); V5.push([v[0] / l, v[1] / l, v[2] / l]); } });
  for (i = 0; i < 12; i++) for (j = i + 1; j < 12; j++) for (var k = j + 1; k < 12; k++) { var a = V5[i], b = V5[j], e = V5[k], dt = function (p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }; if (dt(a, b) > 0.4 && dt(a, e) > 0.4 && dt(b, e) > 0.4) { var m = [a[0] + b[0] + e[0], a[1] + b[1] + e[1], a[2] + b[2] + e[2]], l = Math.sqrt(dt(m, m)); V6.push([m[0] / l, m[1] / l, m[2] / l]); } }
  for (var y = 0; y < HH; y++) for (var x = 0; x < W; x++) {
    var th = y / HH * Math.PI, ph = x / W * Math.PI * 2, px = -Math.cos(ph) * Math.sin(th), py = Math.cos(th), pz = Math.sin(ph) * Math.sin(th), b1 = -9, b2 = -9, pent = false;
    for (i = 0; i < 32; i++) { var p = i < 12 ? V5[i] : V6[i - 12], q = p[0] * px + p[1] * py + p[2] * pz - (i < 12 ? 0.018 : 0); if (q > b1) { b2 = b1; b1 = q; pent = i < 12; } else if (q > b2) b2 = q; }
    var o = (y * W + x) * 4, C = b1 - b2 < 0.022 ? [31, 58, 158] : pent ? [255, 210, 31] : [255, 253, 245]; d[o] = C[0]; d[o + 1] = C[1]; d[o + 2] = C[2]; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  ballG.add(new T.Mesh(new T.SphereBufferGeometry(S.BR, 32, 24), new T.MeshToonMaterial({ map: tex(c), gradientMap: ramp })));
  ballG.add(new T.Mesh(new T.SphereBufferGeometry(S.BR + 0.075, 24, 16), inkMat)); scene.add(ballG);
})();
var ballSh = new T.Mesh(shadeG, new T.MeshBasicMaterial({ map: ringT, transparent: true, depthWrite: false })); ballSh.renderOrder = 3; scene.add(ballSh);

/* ink splats that stay on the pitch */
var splatT = (function () { var c = canvas(256, 256), g = c.getContext('2d'), i; g.fillStyle = '#fff'; g.beginPath(); for (i = 0; i <= 44; i++) { var a = i / 44 * Math.PI * 2, r = i === 44 ? 0 : (i % 4 === 0 ? rnd(85, 122) : rnd(56, 72)); if (i === 44) break; g[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fill(); for (i = 0; i < 16; i++) { a = rnd(0, 7); r = rnd(85, 116); g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, rnd(3, 11), 0, 7); g.fill(); } return tex(c); })();
var splats = [], splatI = 0;
for (var si = 0; si < 26; si++) { var sm = new T.Mesh(shadeG, new T.MeshBasicMaterial({ map: splatT, transparent: true, opacity: 0.8, depthWrite: false })); sm.visible = false; sm.renderOrder = 2; scene.add(sm); splats.push(sm); }
function splat(x, z, s, col) { var m = splats[splatI++ % splats.length]; m.visible = true; m.position.set(Math.max(-24, Math.min(24, x)), 0.02 + splatI % 26 * 0.0015, Math.max(-36, Math.min(36, z))); m.scale.set(s, 1, s); m.rotation.y = rnd(0, 7); m.material.color.setHex(col); }

/* flying ink */
var NP = 640, pt = { p: new Float32Array(NP * 3), c: new Float32Array(NP * 3), s: new Float32Array(NP), v: new Float32Array(NP * 3), l: new Float32Array(NP), m: new Float32Array(NP), z: new Float32Array(NP), g: new Float32Array(NP), i: 0 };
var ptG = new T.BufferGeometry(); ptG.setAttribute('position', new T.BufferAttribute(pt.p, 3)); ptG.setAttribute('color', new T.BufferAttribute(pt.c, 3)); ptG.setAttribute('size', new T.BufferAttribute(pt.s, 1));
var ptM = new T.ShaderMaterial({ uniforms: { k: { value: 500 } }, vertexShader: 'attribute vec3 color;attribute float size;uniform float k;varying vec3 C;void main(){C=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=size*k/max(.1,-m.z);}', fragmentShader: 'precision mediump float;varying vec3 C;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(d>.39?vec3(.122,.227,.62):C,1.);}' });
var pts3 = new T.Points(ptG, ptM); pts3.frustumCulled = false; scene.add(pts3);
var tc = new T.Color();
function puff(x, y, z, vx, vy, vz, size, life, col, g) { var i = pt.i = (pt.i + 1) % NP, j = i * 3; pt.p[j] = x; pt.p[j + 1] = y; pt.p[j + 2] = z; pt.v[j] = vx; pt.v[j + 1] = vy; pt.v[j + 2] = vz; tc.setHex(col); pt.c[j] = tc.r; pt.c[j + 1] = tc.g; pt.c[j + 2] = tc.b; pt.z[i] = size; pt.l[i] = pt.m[i] = life; pt.g[i] = g || 0; }
function burst(p, n, sp, size, col, g) { for (var i = 0; i < n; i++) { var a = rnd(0, 6.28), u = rnd(-0.3, 1), r = Math.sqrt(1 - Math.min(1, u * u)), s = rnd(0.3, 1) * sp; puff(p.x, p.y, p.z, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, size * rnd(0.5, 1.2), rnd(0.5, 1.2), Array.isArray(col) ? col[i % col.length] : col, g); } }
function movePts(dt) {
  for (var i = 0; i < NP; i++) { if (pt.l[i] <= 0) { pt.s[i] = 0; continue; } var j = i * 3; pt.l[i] -= dt; pt.v[j + 1] -= pt.g[i] * dt; for (var k = 0; k < 3; k++) pt.p[j + k] += pt.v[j + k] * dt; if (pt.p[j + 1] < 0.15) { pt.p[j + 1] = 0.15; pt.v[j + 1] *= -0.3; pt.v[j] *= 0.8; pt.v[j + 2] *= 0.8; } pt.s[i] = pt.z[i] * Math.min(1, pt.l[i] / pt.m[i] * 1.8); }
  ptG.attributes.position.needsUpdate = ptG.attributes.color.needsUpdate = ptG.attributes.size.needsUpdate = true;
}

/* boost pads: ink bottles and drops */
var padV = [];
function makePads(m) {
  padV.forEach(function (g) { scene.remove(g); g.traverse(function (o) { if (o.geometry && o.geometry !== shadeG) o.geometry.dispose(); }); }); padV = m.pads.map(function (p) {
    var g = p.big ? build([[cyl(0.75, 0.85, 1.2, 10), YEL, 0, 1.5, 0], [cyl(0.35, 0.55, 0.35, 10), 0xffffff, 0, 2.28, 0], [cyl(0.42, 0.42, 0.35, 10), INK, 0, 2.62, 0], [box(0.9, 0.5, 1.72), 0xffffff, 0, 1.45, 0]], 0.07) : build([[cyl(0.5, 0.62, 0.22, 12), YEL, 0, 0.12, 0]], 0.06);
    g.position.set(p.x, 0, p.z); scene.add(g); return g;
  });
}

/* ---------- sound ---------- */
var AC, out, eng = [], noiseB;
function audio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  var K = window.AudioContext || window.webkitAudioContext; if (!K) return;
  try {
    AC = new K(); out = AC.createGain(); out.gain.value = opt.mute ? 0 : 0.5; out.connect(AC.destination);
    noiseB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); var d = noiseB.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (i = 0; i < 2; i++) {
      var o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(out); o.start();
      var n = AC.createBufferSource(), nf = AC.createBiquadFilter(), ng = AC.createGain(); n.buffer = noiseB; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.6; ng.gain.value = 0; n.connect(nf); nf.connect(ng); ng.connect(out); n.start();
      eng.push({ o: o, g: g, n: ng });
    }
  } catch (e) { AC = null; }
}
function tone(f0, f1, len, vol, type, at) { if (!AC) return; var t = AC.currentTime + (at || 0), o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); }
function hiss(f, len, vol, up) { if (!AC) return; var t = AC.currentTime, n = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); n.buffer = noiseB; n.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 0.8; g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + (up || 0.01)); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(b); b.connect(g); g.connect(out); n.start(t, Math.random() * 0.5); n.stop(t + len + 0.05); }
function engines(on) { if (!AC) return; eng.forEach(function (e, i) { var c = on && humans[i], t = AC.currentTime; if (!c || c.dead > 0) { e.g.gain.setTargetAtTime(0, t, 0.05); e.n.gain.setTargetAtTime(0, t, 0.05); return; } e.o.frequency.setTargetAtTime(46 + c.v.length() * 5 + (c.ground ? 0 : 30), t, 0.06); e.g.gain.setTargetAtTime(0.07, t, 0.1); e.n.gain.setTargetAtTime(c.boosting ? 0.2 : 0, t, 0.04); }); }

/* ---------- input ---------- */
var keys = {}, mouse = { l: false, r: false }, tch = { on: false, x: 0, y: 0, J: false, B: false, D: false }, camPrev = [false, false], padPrev = {};
var SOLO = { up: ['KeyW', 'ArrowUp'], dn: ['KeyS', 'ArrowDown'], lt: ['KeyA', 'ArrowLeft'], rt: ['KeyD', 'ArrowRight'], j: ['Space', 'KeyK'], b: ['ShiftLeft', 'ShiftRight', 'KeyJ'], d: ['KeyQ', 'KeyL'], c: ['KeyE', 'KeyC'] };
var DUO = [{ up: ['KeyW'], dn: ['KeyS'], lt: ['KeyA'], rt: ['KeyD'], j: ['Space'], b: ['ShiftLeft', 'KeyF'], d: ['KeyQ'], c: ['KeyE'] }, { up: ['ArrowUp'], dn: ['ArrowDown'], lt: ['ArrowLeft'], rt: ['ArrowRight'], j: ['Enter', 'NumpadEnter'], b: ['ShiftRight', 'Slash'], d: ['Period'], c: ['Comma'] }];
function dn(l) { for (var i = 0; i < l.length; i++) if (keys[l[i]]) return true; return false; }
window.addEventListener('keydown', function (e) {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) togglePause(); return; }
  if (mode !== 'play') return;
  if (!e.ctrlKey && !e.metaKey && !e.altKey) { keys[e.code] = true; if (isTouch && tch.on) setTouch(false); if (e.target.tagName !== 'BUTTON' || /Arrow|Space|Enter/.test(e.code)) e.preventDefault(); }
});
window.addEventListener('keyup', function (e) { keys[e.code] = false; if (mode === 'play' && /Space|Enter/.test(e.code)) e.preventDefault(); });
window.addEventListener('blur', function () { keys = {}; mouse.l = mouse.r = false; });
$('c').addEventListener('mousedown', function (e) { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
window.addEventListener('mouseup', function (e) { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
document.addEventListener('visibilitychange', function () { if (document.hidden) { if (mode === 'play') togglePause(); if (AC && AC.suspend) AC.suspend(); } else if (AC) AC.resume(); });

/* touch: left half is a floating stick, right half finds the nearest button, so thumbs can slide */
var tLayer = $('touch'), stickId = null, sx0 = 0, sy0 = 0;
function setTouch(on) { tch.on = on; tch.x = tch.y = 0; tch.J = tch.B = tch.D = false; tLayer.className = on ? '' : 'off'; document.body.className = on ? 'touch' : ''; }
function touches(e) {
  e.preventDefault(); audio(); if (!tch.on) return;
  var w = window.innerWidth, st = false, press = { J: false, B: false, D: false, C: false }, i, t, L = e.touches;
  if (e.type === 'touchstart' && stickId === null) for (i = 0; i < e.changedTouches.length; i++) { t = e.changedTouches[i]; if (t.clientX < w * 0.45) { stickId = t.identifier; sx0 = t.clientX; sy0 = t.clientY; var sk = $('stick').style; sk.left = sx0 - 68 + 'px'; sk.top = sy0 - 68 + 'px'; sk.bottom = 'auto'; } }
  for (i = 0; i < L.length; i++) {
    t = L[i];
    if (t.identifier === stickId) { st = true; var dx = (t.clientX - sx0) / 52, dy = (sy0 - t.clientY) / 52, m = Math.sqrt(dx * dx + dy * dy); if (m > 1) { dx /= m; dy /= m; } tch.x = dx; tch.y = dy; }
    else ['J', 'B', 'D', 'C'].forEach(function (k) { var r = $('t' + k).getBoundingClientRect(), x = t.clientX - (r.left + r.width / 2), y = t.clientY - (r.top + r.height / 2); if (x * x + y * y < Math.pow(r.width / 2 + 10, 2)) press[k] = true; });
  }
  if (!st) { stickId = null; tch.x = tch.y = 0; var z = $('stick').style; z.left = z.top = z.bottom = ''; }
  $('knob').style.webkitTransform = $('knob').style.transform = 'translate(' + tch.x * 40 + 'px,' + -tch.y * 40 + 'px)';
  if (press.C && !tch.C && views[0]) views[0].ballCam = !views[0].ballCam;
  ['J', 'B', 'D', 'C'].forEach(function (k) { if (tch[k] !== press[k]) { tch[k] = press[k]; $('t' + k).className = 'tb' + (press[k] ? ' on' : ''); } });
}
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (n) { tLayer.addEventListener(n, touches, { passive: false }); });
$('c').addEventListener('touchstart', function (e) { if (mode === 'play' && !tch.on && views.length === 1) setTouch(true); }, { passive: true });

function pads() { var r = []; try { var g = navigator.getGamepads ? navigator.getGamepads() : []; for (var i = 0; i < g.length; i++) if (g[i] && g[i].connected && g[i].buttons.length > 9) r.push(g[i]); } catch (e) {} return r; }
function dz(v) { return Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84; }
function readInput() {
  var gp = pads(), two = humans.length > 1;
  humans.forEach(function (c, i) {
    var k = c.c, m = two ? DUO[i] : SOLO, x = (dn(m.rt) ? 1 : 0) - (dn(m.lt) ? 1 : 0), y = (dn(m.up) ? 1 : 0) - (dn(m.dn) ? 1 : 0), cam = dn(m.c);
    k.thr = y; k.steer = k.yaw = x; k.pitch = y; k.roll = 0; k.jump = dn(m.j) || !two && mouse.r; k.boost = dn(m.b) || !two && mouse.l; k.drift = dn(m.d);
    if (!two && tch.on) {
      var mg = Math.sqrt(tch.x * tch.x + tch.y * tch.y);
      if (mg > 0.18) { k.steer = k.yaw = Math.max(-1, Math.min(1, tch.x * 1.25)); k.pitch = Math.abs(tch.y) > 0.25 ? tch.y : 0; k.thr = tch.y > -0.45 ? 1 : -1; }
      else if (tch.B) k.thr = 1;
      k.jump = k.jump || tch.J; k.boost = k.boost || tch.B; k.drift = k.drift || tch.D;
    }
    var g = two ? (gp.length > 1 ? gp[i] : i === 1 ? gp[0] : null) : gp[0];
    if (g) {
      var gx = dz(g.axes[0]), gy = -dz(g.axes[1]), B = function (n) { return g.buttons[n] ? g.buttons[n].value || (g.buttons[n].pressed ? 1 : 0) : 0; };
      if (gx) k.steer = k.yaw = gx; if (gy) k.pitch = gy; var th = B(7) - B(6); if (Math.abs(th) > 0.05) k.thr = th;
      k.jump = k.jump || B(0) > 0.5; k.boost = k.boost || B(1) > 0.5; k.drift = k.drift || B(2) > 0.5; cam = cam || B(3) > 0.5; k.roll = B(5) - B(4);
    }
    if (cam && !camPrev[i]) views[i].ballCam = !views[i].ballCam; camPrev[i] = cam;
  });
}

/* ---------- match flow ---------- */
var match, carV = [], humans = [], views = [], mode = 'menu', names = [], acc = 0, frames = [], goalAt = 0, rp = null, cheer = 0, bigT = 0, lastOpts = null;
var BOTN = ['Smudge', 'Blot', 'Scribble', 'Staple', 'Inky', 'Doodle'];
function start(o) {
  carV.forEach(function (v) { scene.remove(v.g); scene.remove(v.sh); v.g.children[0].geometry.dispose(); v.g.children[1].geometry.dispose(); });
  splats.forEach(function (s) { s.visible = false; });
  match = new S.Match(o); makePads(match); humans = []; frames = []; rp = null; acc = 0; var b = 0;
  names = match.cars.map(function (c) { if (c.human >= 0) { humans[c.human] = c; return o.humans.length > 1 ? 'Player ' + (c.human + 1) : 'You'; } return BOTN[b++ % 6]; });
  carV = match.cars.map(function (c, i) { return new CarView(c, c.human === 0 ? opt.body : (c.human === 1 ? (opt.body + 1) % 3 : (c.slot + c.team + 1) % 3)); });
  $('views').innerHTML = ''; views = humans.map(function (c, i) {
    var d = document.createElement('div'), n = humans.length; d.className = 'view'; d.style.top = i * 100 / n + '%'; d.style.height = 100 / n + '%';
    d.innerHTML = '<div class="ptr off"><i></i><i></i></div><div class="cam"></div><div class="dial"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#fffdf5" stroke="#1f3a9e" stroke-width="15"/><circle cx="50" cy="50" r="42" fill="none" stroke="#fffdf5" stroke-width="10"/><circle class="arc" cx="50" cy="50" r="42" fill="none" stroke="#ffd21f" stroke-width="10" stroke-dasharray="0 264" transform="rotate(-90 50 50)"/></svg><span></span></div>';
    $('views').appendChild(d);
    return { el: d, car: c, ballCam: true, arc: d.querySelector('.arc'), num: d.querySelector('span'), cam: d.querySelector('.cam'), ptr: d.querySelector('.ptr'), pos: new T.Vector3(), dir: new T.Vector3(c.f.x, 0, c.f.z), up: new T.Vector3(0, 1, 0), fov: 62, snap: true, shake: 0, b: -1 };
  });
  $('views').className = ''; $('rep').className = 'off'; say('');
}
function play(o) {
  lastOpts = o; audio(); start(o); mode = 'play'; keys = {}; $('ov').className = 'off'; $('pauseB').className = ''; $('board').className = o.free ? 'off' : ''; setTouch(isTouch && o.humans.length === 1);
  if (document.activeElement) document.activeElement.blur(); hud(true);
}
function quick() { play({ size: opt.size, skill: opt.skill, minutes: opt.minutes, humans: opt.players === 2 ? (opt.side === 'with' ? [0, 0] : [0, 1]) : [0] }); }
function togglePause() { if (mode === 'play') { mode = 'pause'; engines(false); card('pause'); } else if (mode === 'pause') { mode = 'play'; $('ov').className = 'off'; audio(); } }
function menu() { mode = 'menu'; start({ size: 3, skill: 2, minutes: 9, humans: [] }); $('board').className = 'off'; $('pauseB').className = 'off'; $('rep').className = 'off'; setTouch(false); engines(false); card('menu'); }

function say(t, sub, col, time) { var b = $('big'); b.textContent = t; b.style.color = col || ''; if (sub) { var s = document.createElement('small'); s.textContent = sub; b.appendChild(s); } b.className = ''; void b.offsetWidth; b.className = t ? 'pop' : ''; bigT = t ? time || 1 : 0; }
function events() {
  var live = mode === 'play', E = match.ev;
  for (var i = 0; i < E.length; i++) {
    var e = E[i], c = e.a, own = c && c.human >= 0;
    if (e.k === 'count' && live) { if (e.a > 0) { say(String(e.a), '', '', 1); tone(440, 440, 0.15, 0.3, 'square'); } else { say('Go!', '', '', 0.7); tone(880, 880, 0.4, 0.3, 'square'); } }
    else if (e.k === 'tick' && live) { tone(660, 660, 0.08, 0.2, 'square'); if (match.clock <= 5.5) say(String(Math.ceil(match.clock)), '', '', 0.8); }
    else if (e.k === 'hit') { if (live) { tone(150 + e.b * 3, 55, 0.18, Math.min(0.7, 0.12 + e.b * 0.02)); hiss(700, 0.09, Math.min(0.3, e.b * 0.012)); } if (e.b > 9) burst(match.ball.p, Math.min(22, e.b | 0), 9, 0.32, [TEAM[c.team], YEL], 12); if (own) shakeFor(c, e.b * 0.012); }
    else if (e.k === 'bounce' && live) tone(120, 60, 0.12, Math.min(0.3, e.a * 0.015));
    else if (e.k === 'jump' && own) tone(210, 420, 0.13, 0.13, 'triangle');
    else if (e.k === 'dodge' && own) { tone(300, 700, 0.18, 0.13, 'triangle'); hiss(1500, 0.2, 0.12); }
    else if (e.k === 'land' && own) tone(90, 45, 0.1, Math.min(0.3, e.b * 0.03));
    else if (e.k === 'pad') { if (own) { tone(e.b.big ? 500 : 700, e.b.big ? 1300 : 1000, e.b.big ? 0.28 : 0.1, 0.15, 'triangle'); } burst(e.b.big ? { x: e.b.x, y: 1.4, z: e.b.z } : { x: e.b.x, y: 0.3, z: e.b.z }, e.b.big ? 12 : 4, 5, 0.3, YEL, 12); }
    else if (e.k === 'bump' && live) tone(110, 50, 0.12, 0.25, 'triangle');
    else if (e.k === 'demo') { burst(e.b.p, 46, 15, 0.6, [TEAM[e.b.team], INK, YEL], 14); splat(e.b.p.x, e.b.p.z, 6, TEAM[e.b.team]); if (live) { hiss(300, 0.5, 0.6); tone(160, 30, 0.5, 0.5, 'sawtooth'); if (own || e.b.human >= 0) say('Splat!', names[match.cars.indexOf(c)] + ' flattened ' + names[match.cars.indexOf(e.b)], '', 1.1); } }
    else if (e.k === 'save' && live) { hiss(1100, 1.2, 0.15, 0.2); if (own) say('Saved!', '', '', 0.8); }
    else if (e.k === 'ot' && live) { say('Overtime', 'Next goal wins', '', 1.6); }
    else if (e.k === 'goal') {
      cheer = 3; goalAt = frames.length; goalFx(e.a); if (live) {
        var who = e.b ? names[match.cars.indexOf(e.b)] : '';
        say('Goal!', (who ? who + ', ' : '') + Math.round(e.c * 3.6) + ' km/h', TCSS[e.a], 1.7);
        views.forEach(function (v) { v.shake = 1; }); [392, 494, 587, 784].forEach(function (f, i) { tone(f, f, 0.5, 0.17, 'sawtooth', i * 0.09); }); hiss(1000, 3, 0.35, 0.3); hiss(200, 0.6, 0.6);
      }
    } else if (e.k === 'over' && live) finish();
  }
  E.length = 0;
}
function goalFx(team) { var p = match.ball.p, s = p.z > 0 ? 1 : -1, c = TEAM[team]; burst({ x: p.x, y: p.y, z: s * 42 }, 190, 30, 1, [c, c, c, YEL], 14); for (var i = 0; i < 6; i++) splat(p.x + rnd(-13, 13), s * rnd(22, 36), rnd(6, 13), c); }
function shakeFor(c, a) { views.forEach(function (v) { if (v.car === c) v.shake = Math.min(0.6, v.shake + a); }); }
function finish() {
  mode = 'over'; engines(false); setTouch(false); $('pauseB').className = $('views').className = 'off'; say('');
  var h = humans[0].team, won = match.winner === h; cheer = 6; [523, 659, 784, 1046].forEach(function (f, i) { tone(won || humans.length > 1 ? f : f * 0.6, won ? f : f * 0.55, 0.5, 0.2, 'triangle', i * 0.14); }); hiss(1000, 3, 0.3, 0.3);
  card('over');
}

/* ---------- menus ---------- */
var CARDKIND = '';
function seg(key, label, list) { return '<div class="row"><label>' + label + '</label><div class="seg">' + list.map(function (e) { return '<button data-k="' + key + '" data-v="' + e[0] + '" aria-pressed="' + (opt[key] === e[0]) + '">' + e[1] + '</button>'; }).join('') + '</div></div>'; }
function card(kind) {
  CARDKIND = kind; var o = $('ov'), h = '', st = o.scrollTop;
  if (kind === 'menu') {
    h = '<h1><span>Ink League</span></h1><p>Rocket cars. One big ball. Put it in the net.</p><div class="rows">' +
      seg('size', 'Teams', [[1, '1v1'], [2, '2v2'], [3, '3v3']]) + seg('skill', 'Bots', [[0, 'Easy'], [1, 'Medium'], [2, 'Hard']]) + seg('minutes', 'Match length', [[1, '1 min'], [3, '3 min'], [5, '5 min']]) +
      seg('body', 'Your car', BODIES.map(function (b, i) { return [i, b]; })) + seg('players', 'Players on this device', [[1, 'Just me'], [2, 'Split screen']]) +
      (opt.players === 2 ? seg('side', 'Player 1 and 2', [['with', 'Same team'], ['vs', 'Rivals']]) : '') + '</div>' +
      '<button class="go" data-a="play">Kick off</button><div class="two"><button data-a="free">Practice</button><button data-a="help">How to play</button></div>';
  } else if (kind === 'pause') h = '<h2>Paused</h2><button class="go" data-a="resume">Keep playing</button><div class="two"><button data-a="again">Restart</button><button data-a="menu">Main menu</button></div>' + helpTable();
  else if (kind === 'help') h = '<h2>How to play</h2><p>Hit the ball with your car. Drive over yellow ink to fill your boost. Jump, then tilt and jump again to flip: that\'s your hardest shot. Hit a rival at top speed to splat them.</p>' + helpTable() + '<button class="go" data-a="back">Got it</button>';
  else if (kind === 'over') {
    var w = match.winner, me = humans[0].team, rows = match.cars.map(function (c, i) { return { c: c, n: names[i] }; }).sort(function (a, b) { return a.c.team - b.c.team || b.c.goals - a.c.goals; });
    h = '<h2 style="color:' + TCSS[w] + '">' + (humans.length > 1 && humans[1].team !== me || w !== me ? TNAME[w] + ' wins' : 'You win!') + '</h2><p style="font-size:30px">' + match.score[0] + ' to ' + match.score[1] + '</p><table><tr><th>Player</th><th>Goals</th><th>Saves</th><th>Touches</th><th>Splats</th></tr>' +
      rows.map(function (r) { return '<tr><td><span class="dot" style="background:' + TCSS[r.c.team] + '"></span>' + r.n + '</td><td>' + r.c.goals + '</td><td>' + r.c.saves + '</td><td>' + r.c.touches + '</td><td>' + r.c.demos + '</td></tr>'; }).join('') + '</table><button class="go" data-a="again">Rematch</button><div class="two"><button data-a="menu">Main menu</button></div>';
  }
  o.innerHTML = '<div class="card">' + h + '</div>'; o.className = kind === 'menu' || kind === 'help' ? 'menu' : 'mid'; o.scrollTop = st;
}
function helpTable() {
  var two = opt.players === 2, r = two ? [['', 'Player 1', 'Player 2'], ['Drive', 'WASD', 'Arrows'], ['Jump', 'Space', 'Enter'], ['Boost', 'Left Shift or F', 'Right Shift or /'], ['Drift, air roll', 'Q', '.'], ['Ball camera', 'E', ',']] :
    [['', 'Keyboard', 'Gamepad'], ['Drive', 'WASD or arrows', 'Triggers, stick'], ['Jump', 'Space', 'A'], ['Boost', 'Shift or click', 'B'], ['Drift, air roll', 'Q', 'X'], ['Ball camera', 'E', 'Y'], ['Pause', 'P or Esc', '']];
  return '<table class="keys">' + r.map(function (e, i) { var t = i ? 'td' : 'th'; return '<tr>' + e.map(function (x) { return '<' + t + '>' + x + '</' + t + '>'; }).join('') + '</tr>'; }).join('') + '</table>' + (two ? '<p>With one gamepad, player 2 gets it. With two, you get one each.</p>' : isTouch ? '<p>On a touch screen, put your left thumb anywhere to steer. In the air the same stick tilts your car.</p>' : '');
}
$('ov').addEventListener('click', function (e) {
  var b = e.target; while (b && b.tagName !== 'BUTTON') b = b.parentElement; if (!b) return; audio();
  var k = b.getAttribute('data-k'), a = b.getAttribute('data-a'); tone(520, 640, 0.06, 0.1, 'triangle');
  if (k) { var v = b.getAttribute('data-v'); opt[k] = typeof opt[k] === 'number' ? +v : v; save(); card('menu'); var f = $('ov').querySelector('[data-k="' + k + '"][data-v="' + v + '"]'); if (f) f.focus({ preventScroll: true }); }
  else if (a === 'play') quick(); else if (a === 'free') play({ free: true, size: 1, skill: 0, minutes: 5, humans: opt.players === 2 ? [0, 0] : [0] });
  else if (a === 'help') card('help'); else if (a === 'back') card('menu'); else if (a === 'resume') togglePause(); else if (a === 'again') play(lastOpts); else if (a === 'menu') menu();
});
function mute() { $('muteB').textContent = opt.mute ? 'Sound off' : 'Sound on'; if (out) out.gain.value = opt.mute ? 0 : 0.5; }
$('muteB').onclick = function () { opt.mute = !opt.mute; save(); mute(); audio(); this.blur(); };
$('pauseB').onclick = function () { togglePause(); this.blur(); };
$('skipB').onclick = function () { endReplay(); };

/* ---------- replay ---------- */
var tq = new T.Quaternion(), tv = new T.Vector3(), tw = new T.Vector3(), tu = new T.Vector3(), cv = new T.Vector3();
function record() {
  var n = match.cars.length, f = new Float32Array(7 + n * 8), b = match.ball; f.set([b.p.x, b.p.y, b.p.z, b.q.x, b.q.y, b.q.z, b.q.w]);
  for (var i = 0; i < n; i++) { var c = match.cars[i]; f.set([c.p.x, c.p.y, c.p.z, c.q.x, c.q.y, c.q.z, c.q.w, c.dead > 0 ? 2 : c.boosting ? 1 : 0], 7 + i * 8); }
  frames.push(f); if (frames.length > 420) { frames.shift(); goalAt--; }
}
function startReplay() { rp = { i: Math.max(0, goalAt - 230), end: Math.min(frames.length - 1, goalAt + 40), at: goalAt, blown: false }; var f = frames[goalAt - 1] || frames[0]; rp.s = f[2] > 0 ? 1 : -1; rp.t = 0; rp.held = true; $('rep').className = ''; $('views').className = 'off'; say('Replay', '', '', 1); }
function endReplay() { if (!rp) return; rp = null; $('rep').className = 'off'; $('views').className = ''; frames = []; match.afterGoal(); snap(); events(); }
function snap() { views.forEach(function (v) { v.snap = true; }); }

/* ---------- per-frame drawing ---------- */
function pose(dt) {
  var f = rp && frames[Math.min(frames.length - 1, Math.floor(rp.i))], b = match.ball, i;
  if (f) { ballG.position.set(f[0], f[1], f[2]); ballG.quaternion.set(f[3], f[4], f[5], f[6]); } else { ballG.position.copy(b.p); ballG.quaternion.copy(b.q); }
  ballG.visible = f ? rp.i < rp.at : match.state !== 'goal'; ballSh.visible = ballG.visible && Math.abs(ballG.position.z) < 46;
  var hh = Math.max(0, ballG.position.y - S.BR); ballSh.position.set(ballG.position.x, 0.07, ballG.position.z); i = 2.6 + hh * 0.16; ballSh.scale.set(i, 1, i); ballSh.material.opacity = 0.55 + Math.min(0.45, hh * 0.1);
  for (i = 0; i < carV.length; i++) {
    var v = carV[i], c = v.c, g = v.g, o = 7 + i * 8, st;
    if (f) { g.position.set(f[o], f[o + 1], f[o + 2]); g.quaternion.set(f[o + 3], f[o + 4], f[o + 5], f[o + 6]); st = f[o + 7]; } else { g.position.copy(c.p); g.quaternion.copy(c.q); st = c.dead > 0 ? 2 : c.boosting ? 1 : 0; }
    g.visible = st !== 2; v.sh.visible = g.visible && g.position.y < 16; v.sh.position.set(g.position.x, 0.055 + i * 0.002, g.position.z); v.sh.scale.set(2.5, 1, 3.4); tu.set(0, 0, 1).applyQuaternion(g.quaternion); v.sh.rotation.y = Math.atan2(tu.x, tu.z); v.sh.material.opacity = Math.max(0.12, 0.8 - g.position.y * 0.06);
    for (var w = 0; w < 4; w++) { if (w < 2) v.wh[w].rotation.y = -c.steerV * 0.45; v.wh[w].children[0].rotation.x += (c.spin || 0) * dt / 0.38; }
    if (st === 1 && mode !== 'pause' && dt > 0) {
      var fast = !f && c.v.length() > S.FAST; tw.copy(g.position).addScaledVector(tu, -1.75); tv.set(0, 1, 0).applyQuaternion(g.quaternion); tw.addScaledVector(tv, 0.12);
      for (w = 0; w < (fast ? 2 : 1); w++) puff(tw.x + rnd(-0.12, 0.12), tw.y + rnd(-0.1, 0.1), tw.z + rnd(-0.12, 0.12), -tu.x * 5 + rnd(-1, 1), -tu.y * 5 + rnd(-0.6, 1.2), -tu.z * 5 + rnd(-1, 1), rnd(0.45, 0.8), rnd(0.25, 0.55), Math.random() < 0.35 ? YEL : TEAM[c.team], 0);
    }
  }
  match.pads.forEach(function (p, i) { var g = padV[i]; g.visible = p.t <= 0; if (p.big) { g.rotation.y += dt * 1.4; g.position.y = Math.sin(clockT * 2.4 + i) * 0.16; } });
}
function aimCam(v, cam, asp, dt) {
  var c = v.car, p = c.p, b = match.ball.p, k = v.snap ? 1 : 1 - Math.exp(-7 * dt), wall = c.ground && c.u.y < 0.8;
  if (v.ballCam && match.state !== 'goal') { tv.subVectors(b, p); var fl = Math.sqrt(tv.x * tv.x + tv.z * tv.z); if (fl < 1.5) tv.copy(v.dir); else { tv.y = Math.max(-fl * 0.35, Math.min(fl * 1.1, tv.y)); tv.normalize(); } tu.set(0, 1, 0); }
  else { if (c.ground) { tv.copy(c.f); if (c.spin < -4) tv.negate(); } else { tv.copy(c.v); if (tv.length() < 3) tv.copy(c.f); tv.y *= 0.4; tv.normalize(); } tu.copy(wall ? c.u : Y1); }
  v.dir.lerp(tv, k * 0.9); if (v.dir.lengthSq() < 0.01) v.dir.copy(tv); v.dir.normalize(); v.up.lerp(tu, k * 0.7).normalize(); if (v.snap) { v.dir.copy(tv); v.up.copy(tu); }
  var back = 7.4;
  tw.copy(p).addScaledVector(v.dir, -back).addScaledVector(v.up, 2.7);
  for (var i = 0; i < 2; i++) { var h = S.arena(tw); if (h.s < 0.7) tw.addScaledVector(h.n, 0.7 - h.s); }
  if (v.snap) v.pos.copy(tw); else v.pos.lerp(tw, 1 - Math.exp(-16 * dt)); v.snap = false;
  cam.position.copy(v.pos); v.shake *= Math.exp(-5 * dt); if (v.shake > 0.01 && !calm) { cam.position.x += rnd(-1, 1) * v.shake * 0.5; cam.position.y += rnd(-1, 1) * v.shake * 0.5; }
  tw.copy(p).addScaledVector(v.up, 1.7).addScaledVector(v.dir, 9); cam.up.copy(v.up); cam.lookAt(tw);
  v.fov += (60 + (calm ? 0 : c.v.length() * 0.45) - v.fov) * (1 - Math.exp(-5 * dt)); setFov(cam, v.fov, asp);
}
var Y1 = new T.Vector3(0, 1, 0);
function setFov(cam, f, asp) { cam.aspect = asp; if (asp < 1.25) f = Math.min(92, 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.25 / asp) * 180 / Math.PI); else if (asp > 2.2) f *= 0.86; cam.fov = f; cam.updateProjectionMatrix(); }
var orb = 0.6;
function sideCam(cam, asp, dt) { orb += dt * 0.05; tv.set(Math.sin(orb) * 23, 9 + Math.sin(orb * 1.7) * 2, Math.cos(orb) * 30); cam.up.copy(Y1); cam.position.lerp(tv, 0.04); if (cam.position.length() < 6) cam.position.copy(tv); cv.lerp(match.ball.p, 0.05); tw.copy(cv); cam.lookAt(tw); setFov(cam, 58, asp); if (mode === 'menu' && asp > 1.1) { var W = window.innerWidth, h = window.innerHeight; cam.setViewOffset(W, h, -Math.min(230, W * 0.17), 0, W, h); } else cam.clearViewOffset(); }
function replayCam(cam, asp, dt) { var s = rp.s; cam.clearViewOffset(); tv.set(ballG.position.x > 0 ? -15 : 15, 6.5, s * 24); if (!rp.t) { cam.position.copy(tv); cv.copy(ballG.position); } rp.t += dt; cam.position.lerp(tv, 0.01); cv.lerp(ballG.position, 0.18); if (rp.i >= rp.at) cv.lerp(tw.set(0, 3, s * 42), 0.05); cam.up.copy(Y1); cam.lookAt(cv); setFov(cam, Math.max(26, 62 - cam.position.distanceTo(cv) * 0.5), asp); }

var lastS = '', lastC = '';
function hud(force) {
  var s = match.score.join(), c; if (s !== lastS || force) { lastS = s; $('s0').textContent = match.score[0]; $('s1').textContent = match.score[1]; }
  var t = match.ot ? Math.floor(match.clock) : Math.ceil(match.clock); c = (match.ot ? '+' : '') + Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2);
  if (c !== lastC || force) { lastC = c; $('clock').textContent = c; $('clock').className = match.ot || t <= 30 ? 'hot' : ''; }
  views.forEach(function (v, i) {
    var b = Math.round(v.car.boost); if (b !== v.b) { v.b = b; v.num.textContent = match.free ? '\u221e' : b; v.arc.setAttribute('stroke-dasharray', b * 2.64 + ' 264'); }
    var m = 'Ball camera ' + (v.ballCam ? 'on' : 'off'); if (m !== v.m) { v.m = m; v.cam.textContent = m + (humans.length > 1 ? '' : ' (E)'); }
    var W = v.el.clientWidth, HH = v.el.clientHeight; tv.copy(ballG.position).applyMatrix4(cams[i].matrixWorldInverse); var behind = tv.z > 0; tv.copy(ballG.position).project(cams[i]);
    var x = behind ? -tv.x : tv.x, y = behind ? -tv.y : tv.y, offs = behind || Math.abs(x) > 1 || Math.abs(y) > 1;
    if (offs && match.state !== 'goal') { var l = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.8) || 1; x /= l; y /= l; v.ptr.className = 'ptr'; v.ptr.style.webkitTransform = v.ptr.style.transform = 'translate(' + (x + 1) / 2 * W + 'px,' + (1 - y) / 2 * HH + 'px) rotate(' + Math.atan2(-y * HH, x * W) + 'rad)'; } else if (v.ptr.className !== 'ptr off') v.ptr.className = 'ptr off';
  });
}

var W0 = 0, H0 = 0, last = 0, clockT = 0, slow = 0, seen = 0;
function size() { W0 = window.innerWidth; H0 = window.innerHeight; renderer.setPixelRatio(PR); renderer.setSize(W0, H0, false); }
window.addEventListener('resize', size);
function sim(dt) {
  acc += dt; var n = 0;
  while (acc >= S.STEP && n++ < 10) { acc -= S.STEP; match.step(); if (match.tick % 2 === 0) record(); if (match.ev.length) events(); if (mode === 'over') return; }
  if (n > 9) acc = 0;
}
function frame(now) {
  requestAnimationFrame(frame); var raw = (now - last) / 1000, dt = Math.min(0.08, Math.max(0, raw)); last = now; clockT += dt;
  /* drop resolution if this device can't keep up */
  if (raw < 0.3) { seen++; slow += raw; if (seen === 90) { if (slow / 90 > 0.026 && PR > 0.7) { PR = Math.max(0.7, PR * 0.8); size(); } seen = 0; slow = 0; } }
  tick(dt);
}
function tick(dt) {
  if (mode === 'play') {
    readInput();
    if (rp) {
      var any = humans.some(function (c) { return c.c.jump; }); if (!any) rp.held = false;
      rp.i += dt * 60 * (rp.i > rp.at - 45 && rp.i < rp.at + 12 ? 0.5 : 1);
      if (rp.i >= rp.at && !rp.blown) { rp.blown = true; burst({ x: frames[rp.at - 1] ? frames[rp.at - 1][0] : 0, y: 2.5, z: rp.s * 42 }, 160, 28, 1, [TEAM[rp.s > 0 ? 0 : 1], YEL], 14); tone(160, 40, 0.5, 0.4, 'sawtooth'); hiss(1000, 1.5, 0.25, 0.1); }
      if (rp.i >= rp.end || any && !rp.held) endReplay();
    } else { sim(dt); if (mode === 'play' && match.state === 'goal' && match.t <= 0) { if (match.free) { match.afterGoal(); snap(); } else startReplay(); } }
    engines(!rp && mode === 'play');
  } else if (mode === 'menu') { sim(dt); if (match.state === 'goal' && match.t <= 0) match.afterGoal(); if (match.state === 'over') menuMatch(); }
  if (bigT > 0 && mode !== 'pause' && (bigT -= dt) <= 0) say('');
  if (mode !== 'pause') movePts(dt); pose(mode === 'pause' ? 0 : dt);
  if (cheer > 0) { cheer -= dt; backdrop.position.y = 26 + (calm ? 0 : Math.abs(Math.sin(clockT * 9)) * 0.9); }
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W0, H0); renderer.clear();
  if (rp || mode === 'menu' || mode === 'over') { if (rp) replayCam(cams[0], W0 / H0, dt); else sideCam(cams[0], W0 / H0, dt); draw(cams[0], 0, 0, W0, H0); }
  else {
    var n = views.length, h = H0 / n; renderer.setScissorTest(n > 1);
    for (var i = 0; i < n; i++) { cams[i].clearViewOffset(); if (mode !== 'pause') aimCam(views[i], cams[i], W0 / h, dt); else setFov(cams[i], views[i].fov, W0 / h); draw(cams[i], 0, H0 - (i + 1) * h, W0, h); }
    hud();
  }
}
function menuMatch() { start({ size: 3, skill: 2, minutes: 9, humans: [] }); }
function draw(cam, x, y, w, h) { renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); ptM.uniforms.k.value = h * PR / (2 * Math.tan(cam.fov * Math.PI / 360)); renderer.render(scene, cam); }

uField.map.value = pitchTex();
if (document.fonts && document.fonts.load) document.fonts.load('40px "Gochi Hand"').then(function () { var o = uField.map.value; uField.map.value = pitchTex(); o.dispose(); }, function () {});
size(); mute(); menu(); requestAnimationFrame(frame);
window.INK = { tick: tick, get match() { return match; }, get views() { return views; }, get mode() { return mode; }, get humans() { return humans; }, get replay() { return rp; } };
})();

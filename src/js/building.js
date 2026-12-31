/*
 * 3D building for the home screen (WebGL 2, no libraries, works offline).
 *
 * The Ibn-e-Adam IT Park, modelled after the design picture of the building: bronze fin and canopy with
 * six roof lights, dark frame around a glass front of 13 bays, slate slab and clad wall on the right,
 * open lobby with steps and planter, side buildings, forecourt and evening sky.
 * It is cut into storeys, so a floor can slide out when it is chosen. What the picture does not show
 * (back, left side, rooms inside) is made up. The pictures on the back wall of a floor are the real
 * 360° places of that floor (from tour-data.js).
 *
 * The sign on the glass is the real one: the red SI mark with "SAYLANI / IBN E ADAM / IT PARK", drawn as
 * outlines, so it is sharp at every size.
 *
 * How the picture is made: the evening sky is painted once into a texture and used for the backdrop, the
 * reflections and the light on the metal; the scene is drawn upside down into a small picture for the damp
 * forecourt; then come soft contact shadows, glow, colours and smooth edges.
 *
 *   var b = Building3D.create(canvas, { floors: [{ lit: true, photos: [url, ...] }, ...] });
 *   b.start() · b.stop() · b.highlight(i) · b.open(i, done) · b.reset() · b.anchor(i) · b.on('pick', fn)
 */
(function () {
  'use strict';

  var HG = 2.3, HU = 1.75, BAND = .34;                  // ground and upper floor heights, lower edge of the dark frame

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function hex(c) {                                      // "#2076ee" -> linear rgb
    c = c.trim().replace('#', '');
    if (c.length === 3) c = c.replace(/./g, '$&$&');
    return [0, 2, 4].map(function (i) { return Math.pow(parseInt(c.substr(i, 2), 16) / 255, 2.2); });
  }

  /* ---------- small matrix helpers (column-major) ---------- */
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function perspective(f, aspect, sx, sy, n, fr) {       // sx, sy: shift the picture without distorting it
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]);
  }
  function lookAt(e, c) {
    var z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = norm([z[2], 0, -z[0]]);
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1]);
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  /* ---------- geometry builder: position 3, normal 3, colour 3, glow 1, inside 1, kind 1 (this.K) ---------- */
  function Mesh() { this.v = new Float32Array(6144); this.n = 0; this.K = 0; }            // n: numbers in use
  Mesh.prototype.add = function (x, y, z, nx, ny, nz, r, g, b, glow, inside, kind) {
    var v = this.v, i = this.n;
    if (i + 12 > v.length) { this.v = new Float32Array(v.length * 2); this.v.set(v); v = this.v; }
    v[i] = x; v[i + 1] = y; v[i + 2] = z; v[i + 3] = nx; v[i + 4] = ny; v[i + 5] = nz;
    v[i + 6] = r; v[i + 7] = g; v[i + 8] = b; v[i + 9] = glow; v[i + 10] = inside; v[i + 11] = kind;
    this.n = i + 12;
  };
  Mesh.prototype.data = function () { return this.v.subarray(0, this.n); };
  Mesh.prototype.quad = function (a, b, c, d, n, col, glow, inside) {
    glow = glow || 0; inside = inside || 0;
    for (var k = 0; k < 6; k++) {
      var p = k === 1 ? b : k === 2 || k === 4 ? c : k === 5 ? d : a;
      this.add(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], glow, inside, this.K);
    }
  };
  // inside: number, or { px, nx, py, ny, pz, nz } to light single faces from the room
  Mesh.prototype.box = function (x0, y0, z0, x1, y1, z1, col, glow, inside) {
    var f = function (k) { return typeof inside === 'object' ? (inside[k] || 0) : (inside || 0); };
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, glow, f('px'));
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, glow, f('nx'));
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, glow, f('py'));
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, glow, f('ny'));
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, glow, f('pz'));
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, glow, f('nz'));
    return this;
  };
  Mesh.prototype.wedge = function (x0, y0, z0, x1, y1, z1, tx, front, back, col) {      // box with a smaller top
    var a = [x0, y0, z1], b = [x1, y0, z1], c = [x1, y0, z0], d = [x0, y0, z0], A = [-tx, y1, z1 - front], B = [tx, y1, z1 - front], C = [tx, y1, z0 + back], D = [-tx, y1, z0 + back], h = y1 - y0;
    this.quad(a, b, B, A, norm([0, front, h]), col); this.quad(c, d, D, C, norm([0, back, -h]), col);
    this.quad(b, c, C, B, norm([h, x1 - tx, 0]), col); this.quad(d, a, A, D, norm([-h, x1 - tx, 0]), col); this.quad(A, B, C, D, [0, 1, 0], col);
    return this;
  };
  Mesh.prototype.cyl = function (x, z, y0, y1, r0, r1, seg, col, glow, inside) {
    for (var i = 0; i < seg; i++) {
      var a = i / seg * 2 * Math.PI, b = (i + 1) / seg * 2 * Math.PI, m = (a + b) / 2;
      var p = function (t, r, y) { return [x + Math.sin(t) * r, y, z + Math.cos(t) * r]; };
      this.quad(p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), norm([Math.sin(m), (r0 - r1) / (y1 - y0), Math.cos(m)]), col, glow, inside);
      if (r1 > .001) this.quad([x, y1, z], p(a, r1, y1), p(b, r1, y1), [x, y1, z], [0, 1, 0], col, glow, inside);
    }
    return this;
  };
  Mesh.prototype.ring = function (x, y, z, r, w, seg, col, glow, inside) {      // flat ring lamp
    for (var i = 0; i < seg; i++) {
      var a = i / seg * 2 * Math.PI, b = (i + 1) / seg * 2 * Math.PI;
      var p = function (t, q, h) { return [x + Math.sin(t) * q, h, z + Math.cos(t) * q]; };
      this.quad(p(a, r - w, y), p(a, r, y), p(b, r, y), p(b, r - w, y), [0, 1, 0], col, glow, inside);
      this.quad(p(a, r - w, y - .05), p(b, r - w, y - .05), p(b, r, y - .05), p(a, r, y - .05), [0, -1, 0], col, glow, inside);
      this.quad(p(a, r, y - .05), p(b, r, y - .05), p(b, r, y), p(a, r, y), [Math.sin(a), 0, Math.cos(a)], col, glow, inside);
    }
    return this;
  };
  // Smooth skin over rings of points: skin(i, j) gives [colour, kind, glow] of a patch, or null for a hole
  Mesh.prototype.skin = function (G, closed, skin, inside) {
    var M = this, n = G.length, k = G[0].length, N = [], i, j;
    var mid = G.map(function (g) { return [0, 1, 2].map(function (a) { return g.reduce(function (s, p) { return s + p[a]; }, 0) / k; }); });
    var sub = function (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
    for (i = 0; i < n; i++) { N.push([]); for (j = 0; j < k; j++) {
      var a = sub(G[Math.min(n - 1, i + 1)][j], G[Math.max(0, i - 1)][j]), b = closed ? sub(G[i][(j + 1) % k], G[i][(j + k - 1) % k]) : sub(G[i][Math.min(k - 1, j + 1)], G[i][Math.max(0, j - 1)]);
      var c = norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]), o = sub(G[i][j], mid[i]);
      N[i].push(c[0] * o[0] + c[1] * o[1] + c[2] * o[2] < 0 ? [-c[0], -c[1], -c[2]] : c);
    } }
    for (i = 0; i < n - 1; i++) for (j = 0; j < (closed ? k : k - 1); j++) {
      var q = (j + 1) % k, s = skin(i, j); if (!s) continue;
      var P = [[i, j], [i + 1, j], [i + 1, q], [i, q]], A = G[i][j], e = sub(G[i + 1][q], A), f = sub(G[i][q], G[i + 1][j]), m = N[i][j];
      var out = (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2] > 0;
      (out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).forEach(function (h) { var g = P[h], p = G[g[0]][g[1]], w = N[g[0]][g[1]]; M.add(p[0], p[1], p[2], w[0], w[1], w[2], s[0][0], s[0][1], s[0][2], s[2] || 0, inside || 0, s[1] || 0); });
    }
    return this;
  };
  // Rounded limb: list of [x, y, z, radius across, radius in depth]
  Mesh.prototype.limb = function (L, seg, col, inside) {
    var s = [col, 0, 0];
    return this.skin(L.map(function (l) { var g = []; for (var i = 0; i < seg; i++) { var a = i / seg * 6.2832; g.push([l[0] + Math.sin(a) * l[3], l[1], l[2] + Math.cos(a) * l[4]]); } return g; }), true, function () { return s; }, inside);
  };

  /* ---------- colours of the building (linear) ---------- */
  var EDGE = [.33, .275, .24], BRONZE = [.155, .080, .050], COPPER = [.56, .385, .265], FRAME = [.040, .054, .074], SLATE = [.066, .098, .130],
      CLAD = [.40, .33, .29], JOINT = [.02, .016, .014], STEEL = [.022, .024, .030], TILE = [.50, .43, .36], WALL = [.52, .43, .33],
      WOOD = [.42, .25, .13], TEAL = [.05, .085, .085], DESK = [.55, .45, .33], CHAIR = [.28, .30, .30], RAIL = [.72, .20, .05],
      LEAF = [.050, .105, .034], LAMP = [1, .70, .36], DARK = [.045, .045, .052], STONE = [.20, .21, .23], WHITE = [.40, .43, .48],
      SOIL = [.13, .075, .055], PAVE = [.15, .105, .09], LINE = [.62, .64, .68];

  // Main lines of the building, measured from the picture of the real design
  var XL = -5.3, XR = 5.3, FX0 = -3.57, GX0 = -2.27, GX1 = 4.2, FX1 = 4.35, SX1 = 5.05;    // fin, frame, glass, frame, slab, blade
  var ZB = -4, ZG = 3.85, ZP = 4.2, ZF = 4.75, ZC = 4.9, ZS = 4.35;                         // back, glass, copper, frame, canopy edge, slab
  var BAYS = 13;

  function desk(m, x, z, y, w, plain) {
    m.box(x - w / 2, y + .34, z - .2, x + w / 2, y + .39, z + .2, DESK, 0, 1);
    m.box(x - w / 2, y, z - .18, x - w / 2 + .05, y + .34, z + .18, DARK, 0, 1);
    m.box(x + w / 2 - .05, y, z - .18, x + w / 2, y + .34, z + .18, DARK, 0, 1);
    if (!plain) m.box(x - .13, y + .39, z - .06, x + .13, y + .58, z - .03, DARK, 0, 1);  // screen
    m.box(x - .03, y, z + .38, x + .03, y + .16, z + .44, DARK, 0, 1);
    m.box(x - .12, y + .16, z + .3, x + .12, y + .2, z + .52, CHAIR, 0, 1);               // chair
    m.box(x - .12, y + .2, z + .49, x + .12, y + (plain ? .36 : .46), z + .52, CHAIR, 0, 1);
  }
  function person(m, x, z, y, s) {                       // a figure in dark clothes, walking
    var R = rnd(Math.round((x * 31 + z * 17 + 400) * 97)), tone = [[.018, .020, .028], [.030, .026, .024], [.014, .022, .036]][Math.floor(R() * 3)], low = [.012, .012, .016], skinTone = [.16, .085, .055];
    var step = (R() - .5) * .16, turn = R() * 6.28, c = Math.cos(turn), n = Math.sin(turn); s *= .84;
    var at = function (L) { return L.map(function (l) { return [x + (l[0] * c + l[2] * n) * s, y + l[1] * s, z + (l[2] * c - l[0] * n) * s, l[3] * s, (l[4] || l[3]) * s]; }); };
    m.K = 0;
    [-1, 1].forEach(function (q) {
      m.limb(at([[q * .052, 0, q * step + .02, .001], [q * .052, .005, q * step + .02, .042, .062], [q * .052, .05, q * step, .036, .04], [q * .05, .25, q * step * .6, .045], [q * .046, .47, 0, .062]]), 8, low, .06);
      m.limb(at([[q * .105, .775, 0, .012], [q * .122, .745, 0, .038], [q * .134, .60, -q * step * .4, .031], [q * .126, .44, -q * step * .8, .023], [q * .122, .39, -q * step * .9, .018], [q * .120, .36, -q * step * .9, .001]]), 7, tone, .06);
    });
    m.limb(at([[0, .42, 0, .092, .070], [0, .52, 0, .092, .070], [0, .62, 0, .102, .074], [0, .73, 0, .122, .072], [0, .775, 0, .108, .060], [0, .80, 0, .046, .040], [0, .83, 0, .032]]), 12, tone, .06);
    m.limb(at([[0, .815, 0, .030], [0, .845, .004, .036], [0, .875, .006, .050], [0, .905, .004, .054], [0, .935, 0, .048], [0, .957, 0, .028], [0, .963, 0, .001]]), 10, skinTone, .06);
    m.limb(at([[0, .895, -.012, .054], [0, .925, -.008, .056], [0, .952, -.004, .044], [0, .972, 0, .001]]), 10, [.010, .009, .010], .06);
  }
  function rnd(seed) { var s = seed; return function () { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; }
  function tree(m, x, z, h, r, seed) {                   // dark crown made of many small leaf clusters
    var R = rnd(seed * 977 + 5), k, a, q, yy;
    m.K = 0; m.cyl(x, z, 0, h * .55, .11, .06, 7, [.035, .022, .016], 0, .1);
    for (k = 0; k < 7; k++) {
      a = k * 2.4 + seed; q = r * (.35 + .3 * R()); yy = h * (.4 + .06 * k);
      var ex = x + Math.sin(a) * q, ez = z + Math.cos(a) * q, w = .028;
      m.quad([x - w, yy - .3, z], [x + w, yy - .3, z], [ex + w, yy + .35, ez], [ex - w, yy + .35, ez], [0, 0, 1], [.035, .022, .016]);
      m.quad([x + w, yy - .3, z], [x - w, yy - .3, z], [ex - w, yy + .35, ez], [ex + w, yy + .35, ez], [0, 0, -1], [.035, .022, .016]);
    }
    var c = [LEAF[0] * .5, LEAF[1] * .45, LEAF[2] * .5];
    for (k = 0; k < 15; k++) {                           // 15 boughs of 30 leaves
      a = k * 2.4 + seed; var el = 1 - 2 * (k + .5) / 15, sp = Math.sqrt(1 - el * el), rr = r * (.55 + .25 * R());
      foliage(m, x + Math.sin(a) * rr * sp, h * .71 + el * h * .19, z + Math.cos(a) * rr * sp, r * (.40 + .16 * R()), r < .6 ? 44 : 150, r < .6 ? .042 : .074, c, R);
    }
  }
  var LEAVES = 1;                                        // phones: part of the leaves, each a little larger
  function foliage(m, x, y, z, r, n, size, col, R, ins) { // loose leaves around a point, seen from both sides
    if (LEAVES < 1) { size *= Math.pow(LEAVES, -.42); n = Math.ceil(n * LEAVES); }
    for (var k = 0; k < n; k++) {
      var d = norm([R() - .5, (R() - .5) * .8, R() - .5]), q = r * (.55 + .5 * R()), p = [x + d[0] * q, y + d[1] * q * .85, z + d[2] * q];
      var u = norm([R() - .5, R() - .5, R() - .5]), w = norm([u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]), s = size * (.6 + .8 * R()), t = (.6 + .9 * R()) * lerp(.35, 1.15, clamp((q / r - .55) * 2 * (.6 + .4 * d[1]) + .25, 0, 1));
      var A = [p[0] - u[0] * s, p[1] - u[1] * s, p[2] - u[2] * s], B = [p[0] + w[0] * s * .6, p[1] + w[1] * s * .6, p[2] + w[2] * s * .6], C = [p[0] + u[0] * s, p[1] + u[1] * s, p[2] + u[2] * s], D = [p[0] - w[0] * s * .6, p[1] - w[1] * s * .6, p[2] - w[2] * s * .6];
      var f = [col[0] * t, col[1] * t, col[2] * t];
      m.quad(A, B, C, D, d, f, 0, ins || .04); m.quad(D, C, B, A, d, f, 0, ins || .04);
    }
  }
  function hedge(m, x0, z0, x1, z1, y, n, seed) {
    var R = rnd(seed * 331 + 3);
    for (var k = 0; k < n; k++) { var s = .16 + .16 * R(); foliage(m, lerp(x0, x1, R()), y + s * .35, lerp(z0, z1, R()), s, 12, .075, [LEAF[0] * (.7 + R()), LEAF[1] * (.7 + .6 * R()), LEAF[2]], R); }
  }
  function car(m, x, z, yaw, col, roofCol) {             // saloon car, nose along +z before turning
    var c = Math.cos(yaw), s = Math.sin(yaw), t = new Mesh(), k, i, GLASS = [.010, .013, .018], TYRE = [.010, .010, .011], RIM = [.30, .31, .33];
    // body: place along the car, half width, lower edge, height of the bonnet, belt line or boot
    var B = [[1.615, .36, .25, .39], [1.60, .43, .22, .43], [1.54, .485, .19, .475], [1.40, .512, .175, .505], [1.16, .526, .17, .530], [.80, .53, .17, .555], [.40, .532, .17, .568], [0, .532, .17, .572], [-.40, .532, .17, .572], [-.80, .53, .17, .570], [-1.12, .524, .17, .566], [-1.36, .512, .18, .556], [-1.52, .488, .20, .53], [-1.59, .45, .24, .48], [-1.605, .40, .27, .43]];
    var half = function (w, lo, hi) { return [[w * .80, lo], [w * .94, lo + .02], [w * .985, lo + .09], [w, lo + (hi - lo) * .52], [w * .982, lo + (hi - lo) * .70], [w * .955, hi - .035], [w * .90, hi - .010], [w * .80, hi], [w * .42, hi + .010]]; };
    var ringOf = function (h, z, top) { var g = h.map(function (p) { return [p[0], p[1], z]; }); g.push([0, top, z]); h.slice().reverse().forEach(function (p) { g.push([-p[0], p[1], z]); }); return g; };
    var paint = [col, 8, 0], sill = [[.012, .012, .014], 0, 0], roof = [roofCol || col, 8, 0], glass = [GLASS, 9, 0];
    var body = B.map(function (b) { return ringOf(half(b[1], b[2], b[3]), b[0], b[3] + .014); });
    t.skin(body, false, function (i, j) { return j < 1 || j > 16 ? sill : paint; });
    [0, B.length - 1].forEach(function (e) { var q = B[e], zz = q[0], n = e ? -1 : 1, g = body[e]; for (i = 0; i < g.length - 1; i++) { var o = [0, (q[2] + q[3]) / 2, zz]; if (n > 0) t.quad(o, g[i], g[i + 1], o, [0, 0, 1], col); else t.quad(o, g[i + 1], g[i], o, [0, 0, -1], col); } });
    // cabin: windows all round, roof and pillars in the colour of the car
    var top = [[.74, 0], [.62, .26], [.46, .57], [.30, .84], [.17, .965], [0, 1], [-.30, 1], [-.54, .975], [-.70, .87], [-.88, .60], [-1.04, .30], [-1.18, 0]];
    t.skin(top.map(function (q) { var h = q[1], w = lerp(.475, .385, h), y = function (f) { return .556 + .318 * h * f; }; return ringOf([[.482, .552], [lerp(.48, w, .5), y(.45)], [w + .012, y(.86)], [w - .012, y(.94)], [w - .07, y(.985)]], q[0], y(1.012)); }), false, function (i, j) {
      var side = Math.min(j, 9 - j), flat = i >= 4 && i <= 6;
      return side < 2 ? (i === 5 && side < 2 ? glass : (i < 1 || i > 9 ? paint : glass)) : side < 4 ? (side === 3 && !flat ? glass : roof) : (flat ? roof : glass);
    });
    t.K = 0; [-1, 1].forEach(function (q) {
      t.box(q * .462 - .012, .575, -.245, q * .462 + .012, .80, -.195, [.010, .010, .012]);                  // pillar between the doors
      t.K = 8; t.box(q * .575 - .045, .585, .50, q * .575 + .045, .645, .56, col); t.K = 0;                    // mirrors
      t.K = .8; t.box(q * .522 - .004, .553, -1.0, q * .522 + .004, .563, .62, [.30, .31, .33]); t.K = 0;       // trim under the windows
    });
    // wheels: dark arch, tyre, five-spoke rim
    [[-1, 1.02], [1, 1.02], [-1, -1.0], [1, -1.0]].forEach(function (w) {
      var sd = w[0], SEG = 26, disc = function (X, r0, r1, colour, kind, pick) {
        t.K = kind || 0;
        for (i = 0; i < SEG; i++) {
          if (pick && !pick(i)) continue;
          var a = i / SEG * 6.2832, b = (i + 1) / SEG * 6.2832, P = function (u, r) { return [X, .235 + Math.sin(u) * r, w[1] + Math.cos(u) * r]; };
          if (sd > 0) t.quad(P(a, r0), P(b, r0), P(b, r1), P(a, r1), [1, 0, 0], colour); else t.quad(P(a, r1), P(b, r1), P(b, r0), P(a, r0), [-1, 0, 0], colour);
        }
      };
      disc(sd * .5345, 0, .285, [.003, .003, .004]);
      disc(sd * .540, .150, .232, TYRE); disc(sd * .543, .138, .152, RIM, .8); disc(sd * .5385, 0, .14, [.018, .018, .020]);
      disc(sd * .543, .03, .14, RIM, .8, function (q) { return q % 5 < 2; }); disc(sd * .544, 0, .036, RIM, .8);
      t.K = 0; for (i = 0; i < SEG; i++) { var a = i / SEG * 6.2832, b = (i + 1) / SEG * 6.2832, r = .235, x0 = sd > 0 ? .40 : -.54, x1 = x0 + .14; t.quad([x0, .235 + Math.sin(b) * r, w[1] + Math.cos(b) * r], [x1, .235 + Math.sin(b) * r, w[1] + Math.cos(b) * r], [x1, .235 + Math.sin(a) * r, w[1] + Math.cos(a) * r], [x0, .235 + Math.sin(a) * r, w[1] + Math.cos(a) * r], [0, Math.sin(a), Math.cos(a)], TYRE); }
    });
    // lamps, grille, bumpers, plates
    [-1, 1].forEach(function (q) { t.box(q * .33 - .115, .435, -1.612, q * .33 + .115, .475, -1.59, [.62, .025, .015], .20); t.box(q * .345 - .10, .385, 1.585, q * .345 + .10, .435, 1.622, [.75, .78, .80], .10); });
    t.box(-.20, .355, 1.60, .20, .43, 1.622, [.012, .012, .014]); t.box(-.13, .30, -1.615, .13, .36, -1.60, [.55, .55, .50]);
    t.K = .8; t.box(-.42, .255, -1.622, .42, .275, -1.60, RIM); t.box(-.42, .255, 1.61, .42, .275, 1.632, RIM);
    t.K = 0; t.quad([-.60, .012, 1.66], [.60, .012, 1.66], [.60, .012, -1.66], [-.60, .012, -1.66], [0, 1, 0], [.002, .002, .003]);
    for (k = 0; k < t.n; k += 12) {
      var v = t.v, px = v[k], pz = v[k + 2], nx = v[k + 3], nz = v[k + 5];
      m.add(px * c + pz * s + x, v[k + 1], -px * s + pz * c + z, nx * c + nz * s, v[k + 4], -nx * s + nz * c, v[k + 6], v[k + 7], v[k + 8], v[k + 9], v[k + 10], v[k + 11]);
    }
  }

  // The parts every storey shares: bronze fin, slate slab, clad side wall. The building is cut into
  // storeys here, so one storey can slide out; put together they read as one front.
  function shell(m, h, y0, i) {
    var k, z, seen = i > 0;
    m.K = .7; m.box(XL, y0, ZB, XL + .2, h, ZC, EDGE, 0, 0);
    m.K = 3; m.quad([XL + .203, y0, ZC - .02], [XL + .203, y0, ZP], [XL + .203, h, ZP], [XL + .203, h, ZC - .02], [1, 0, 0], BRONZE, 0, 0);
    m.K = .55; m.box(FX1, y0, ZB, SX1, h, ZS, SLATE, 0, { nx: seen ? .5 : 0 });
    m.K = .42; m.box(SX1, y0, ZB, XR, h, ZS + .16, CLAD, 0, 0);
    m.K = .7; m.quad([SX1, y0, ZS + .163], [XR, y0, ZS + .163], [XR, h, ZS + .163], [SX1, h, ZS + .163], [0, 0, 1], [.36, .27, .22], i < 2 ? .16 : .07);
    m.K = 0; m.box(XR - .01, h - .02, ZB, XR + .008, h, ZS + .17, JOINT); m.box(XL - .008, h - .02, ZB, XL + .01, h, ZC + .005, JOINT);
    for (k = 0; k < 4; k++) { z = lerp(ZB, ZS, (k + 1) / 5); m.box(XR - .01, y0, z - .012, XR + .006, h, z + .012, JOINT); m.box(XL - .006, y0, z - .012, XL + .01, h, z + .012, JOINT); }
    m.K = .42; m.box(XL + .2, y0, ZB, FX1, h, ZB + .07, CLAD, 0, 0);                        // back wall, outside
    m.K = 0; m.box(XL + .2, y0, ZB + .07, FX1, h, ZB + .14, WALL, 0, { pz: 1 });
    if (!seen) return;
    m.K = 2;                                                                                // windows in the side and back walls
    var y1 = .30, y2 = h - .22, s1 = i === 1 ? 1.0 : .02, s2 = i === 4 ? h - .5 : h;       // right: one tall opening over floors 2 to 4
    m.quad([XR + .009, s1, 1.9], [XR + .009, s1, -3.5], [XR + .009, s2, -3.5], [XR + .009, s2, 1.9], [1, 0, 0], [.20, .125, .08], .5);
    m.quad([XL - .009, y1, -3.5], [XL - .009, y1, 2.6], [XL - .009, y2, 2.6], [XL - .009, y2, -3.5], [-1, 0, 0], [.30, .22, .16], .5);
    m.quad([3.9, y1, ZB - .009], [-4.7, y1, ZB - .009], [-4.7, y2, ZB - .009], [3.9, y2, ZB - .009], [0, 0, -1], [.30, .22, .16], .5);
    m.K = 0;
    m.box(XR, s1 - .02, -3.55, XR + .07, s1 + .035, 1.95, LAMP, .75); m.box(XL - .05, y1 - .05, -3.55, XL, y1, 2.65, LAMP, .4); m.box(-4.75, y1 - .05, ZB - .05, 3.95, y1, ZB, LAMP, .4);
    for (k = 0; k <= 6; k++) { z = lerp(-3.5, 1.9, k / 6); m.box(XR, s1, z - .025, XR + .06, s2, z + .025, STEEL); z = lerp(-3.5, 2.6, k / 6); m.box(XL - .06, y1, z - .025, XL, y2, z + .025, STEEL); z = lerp(-4.7, 3.9, k / 6); m.box(z - .025, y1, ZB - .06, z + .025, y2, ZB, STEEL); }
  }

  function upperFloor(i, top) {
    var m = new Mesh(), g = new Mesh(), h = HU, y = .16, k, x;
    m.K = 0;
    m.box(XL + .2, 0, ZB + .1, FX1, y, ZG - .02, [.34, .28, .22], 0, { ny: .9, pz: .8 });
    m.quad([XL + .2, y + .004, ZG - .05], [FX1, y + .004, ZG - .05], [FX1, y + .004, ZB + .14], [XL + .2, y + .004, ZB + .14], [0, 1, 0], TILE, 0, 1);
    shell(m, h, 0, i);
    // copper panels between the fin and the dark frame
    m.K = 4; m.box(XL + .2, 0, ZG - .1, FX0 + .05, h, ZP, COPPER, 0, { nz: .8 });
    m.K = 0;
    [i === 1 ? .62 : 1.05].forEach(function (jy) { m.box(XL + .2, jy - .012, ZP - .01, FX0, jy + .012, ZP + .008, JOINT); m.box(XL + .205, jy - .012, ZP, XL + .215, jy + .012, ZC - .02, JOINT); });
    m.box(-4.36, 0, ZP - .01, -4.345, h, ZP + .006, [.20, .12, .08]);
    // dark frame with its bronze inner sides
    m.K = .38;
    m.box(FX0, 0, ZG - .1, GX0, h, ZF, FRAME, 0, { nz: .6 });
    m.box(GX1, 0, ZG - .1, FX1, h, ZF, FRAME, 0, { nz: .6 });
    m.K = .3;
    m.quad([GX0 + .004, 0, ZF - .03], [GX0 + .004, 0, ZG], [GX0 + .004, h, ZG], [GX0 + .004, h, ZF - .03], [1, 0, 0], BRONZE, i === 1 ? 1.0 : (top ? .8 : .42));
    m.quad([GX1 - .004, 0, ZG], [GX1 - .004, 0, ZF - .03], [GX1 - .004, h, ZF - .03], [GX1 - .004, h, ZG], [-1, 0, 0], BRONZE, i === 1 ? 1.6 : (top ? 1.4 : .8));
    m.K = 0;
    m.box(GX0, .0, ZG, GX0 + .012, .03, ZF - .1, JOINT);
    if (top) { m.box(GX0, h - .05, ZF - .17, GX1, h - .012, ZF - .11, LAMP, 1.5); }
    if (i === 1) {                                       // lower edge of the frame, with the lobby ceiling behind it
      m.K = .38; m.box(FX0, -BAND, ZG - .1, FX1, .05, ZF, FRAME, 0, 0);
      m.K = 0; m.quad([GX0, .054, ZF - .03], [GX1, .054, ZF - .03], [GX1, .054, ZG], [GX0, .054, ZG], [0, 1, 0], [.55, .33, .19], .85);
      m.box(GX0, .055, ZG + .02, GX1, .085, ZG + .07, LAMP, 1.5);
      m.box(XL + .2, -BAND, ZB + .1, FX1, -.02, ZP - .1, [.42, .30, .21], 0, { ny: 1.1 });
      m.box(XL + .2, -BAND, ZP - .1, FX0, 0, ZP, BRONZE, .1, 0);
    }
    // curtain wall
    for (k = 1; k < BAYS; k++) { x = lerp(GX0, GX1, k / BAYS); m.box(x - .009, 0, ZG - .02, x + .009, h, ZG + .022, STEEL); }
    m.box(GX0, -.006, ZG - .02, GX1, .012, ZG + .012, STEEL);
    g.quad([GX0, 0, ZG], [GX1, 0, ZG], [GX1, h, ZG], [GX0, h, ZG], [0, 0, 1], [i === 1 ? .46 : .62, i, 1]);

    var ly = h - .3;
    if (i === 1) {                                       // SMVT: labs behind glass, green tree, teal wall, ring lamps
      m.box(-3.9, y, -.6, -1.5, 1.25, -.52, TEAL, 0, 1);
      for (k = 0; k < 6; k++) m.box(-3.75 + k * .38, .55, -.52, -3.5 + k * .38, 1.1, -.47, LAMP, .5, -1);
      m.cyl(.1, .2, y, y + .16, 1.05, 1.05, 24, WOOD, 0, 1);
      m.cyl(.1, .2, y + .16, .95, .07, .05, 7, [.16, .09, .05], 0, 1);
      var R1 = rnd(501); [[.1, 1.2, .2, .42], [.42, 1.08, .42, .30], [-.25, 1.05, 0, .32], [.1, 1.08, -.2, .3], [-.1, 1.12, .5, .28]].forEach(function (q) { foliage(m, q[0], q[1], q[2], q[3], 90, .06, [.055, .13, .045], R1, .8); });
      for (k = 0; k < 3; k++) desk(m, -3.3 + k * 1.05, 1.9, y, .8);
      desk(m, 2.4, 1.7, y, 1.1); desk(m, 3.7, 1.7, y, 1.1); desk(m, 3.1, .1, y, 1.2);
      m.box(1.62, y, .9, 1.66, 1.35, ZG - .1, STEEL, 0, .5);                                // lab partition
      m.box(1.62, y, -.7, 1.66, 1.35, -.66, STEEL, 0, .5);
      for (k = 0; k < 8; k++) m.box(-4.4 + k * .16, y, -2.0, -4.36 + k * .16, .8, -1.96, RAIL, 0, 1);
      m.box(-4.44, .78, -2.02, -3.2, .84, -1.94, RAIL, 0, 1);
      [[2.4, 1.6, .55], [3.7, 1.3, .42], [3.2, 0, .6], [-1.6, 1.9, .5], [.3, 2.4, .45]].forEach(function (r) { m.ring(r[0], ly, r[1], r[2], .07, 28, LAMP, 2.6, -1); });
      m.box(-1.4, ly, 1.4, 1.2, ly + .05, 1.47, LAMP, 2.2, -1);
    } else if (i === 2) {                                // rows of desks
      for (var r = 0; r < 2; r++) for (k = 0; k < 4; k++) desk(m, -3.3 + k * 2.15, 1.5 - r * 2.4, y, 1.2, true);
      for (k = 0; k < 4; k++) m.box(-3.3 + k * 2.2, ly, -1.6, -3.24 + k * 2.2, ly + .05, 2.9, LAMP, 2.0, -1);
    } else if (i === 3) {                                // round tables
      [[-3, 1.4], [-.4, .2], [2.6, 1.5], [-2.4, -1.3], [2.2, -1.2]].forEach(function (t) {
        m.cyl(t[0], t[1], y + .3, y + .36, .62, .62, 20, DESK, 0, 1); m.cyl(t[0], t[1], y, y + .3, .08, .08, 8, DARK, 0, 1);
        for (var q = 0; q < 4; q++) { var an = q * Math.PI / 2 + .5; m.cyl(t[0] + Math.sin(an) * .9, t[1] + Math.cos(an) * .9, y, y + .22, .17, .17, 10, CHAIR, 0, 1); }
        m.ring(t[0], ly, t[1], .5, .07, 24, LAMP, 2.0, -1);
      });
    } else {                                             // open office
      for (k = 0; k < 4; k++) { desk(m, -3.2 + k * 2.1, 2.1, y, 1.3); desk(m, -3.2 + k * 2.1, -.4, y, 1.3); }
      m.box(-1.2, y, -2.2, 1.4, 1.1, -2.1, TEAL, 0, 1);
    }
    return { m: m, g: g, h: h };
  }

  function groundFloor() {
    var m = new Mesh(), g = new Mesh(), h = HG, b = .34, t = HG - BAND, k, x;               // b: podium, t: lobby ceiling
    m.K = 0;
    m.box(XL, 0, ZB, XR, b, ZF - .05, STONE, 0, { py: 0 });
    m.quad([XL + .2, b + .004, ZF - .05], [FX1, b + .004, ZF - .05], [FX1, b + .004, ZB + .14], [XL + .2, b + .004, ZB + .14], [0, 1, 0], [.62, .46, .34], 0, .95);
    shell(m, h, 0, 0);
    // bronze wall left of the lobby, lit from below
    m.K = 3; m.box(XL + .2, b, ZP - .5, -4.0, t, ZP, BRONZE, 0, 0);
    m.quad([-3.998, b, ZP], [-3.998, b, 2.6], [-3.998, t, 2.6], [-3.998, t, ZP], [1, 0, 0], BRONZE, .35);
    // steps, planter
    m.K = 0;
    [[-4.25, -1.75], [.40, FX1]].forEach(function (s) {
      for (k = 0; k < 4; k++) { m.box(s[0], 0, ZF - .1, s[1], b * (1 - k / 4) - .01, ZF + .02 + .25 * (k + 1), [.17, .165, .17], 0, { py: .18 - k * .03 }); m.box(s[0], b * (1 - k / 4) - .03, ZF + .012 + .25 * (k + 1), s[1], b * (1 - k / 4) - .008, ZF + .026 + .25 * (k + 1), [.62, .55, .5], .05, .25); }
    });
    m.box(XL, 0, ZF - .1, -4.25, .22, ZF + .25, STONE); m.box(FX1, 0, ZS, XR + .12, .16, ZF + .35, STONE);
    m.box(-1.75, 0, ZF - .4, .40, .50, ZF + 1.45, [.30, .31, .33]); m.box(-1.66, .46, ZF - .3, .31, .515, ZF + 1.36, SOIL);
    hedge(m, -1.55, ZF - .2, .22, ZF + 1.25, .5, 46, 7);
    // lobby glass: left shop front, glass porch, main front with doors
    var fr = function (x0, x1, z, n, doors) {
      for (k = 0; k <= n; k++) { x = lerp(x0, x1, k / n); m.box(x - .02, b, z - .03, x + .02, t, z + .03, STEEL, 0, 0); }
      m.box(x0, 1.36, z - .025, x1, 1.40, z + .025, STEEL); m.box(x0, b, z - .03, x1, b + .05, z + .03, STEEL); m.box(x0, t - .06, z - .03, x1, t, z + .03, STEEL);
      (doors || []).forEach(function (d) { m.box(d - .012, b, z - .035, d + .012, 1.36, z + .035, STEEL); m.box(d - .10, .75, z + .03, d - .08, 1.05, z + .05, LAMP, .2); m.box(d + .08, .75, z + .03, d + .10, 1.05, z + .05, LAMP, .2); });
      g.quad([x0, b, z], [x1, b, z], [x1, t, z], [x0, t, z], [0, 0, 1], [.10, 0, 0]);
    };
    fr(-4.0, -1.7, 2.6, 4); fr(-1.7, -.78, 4.1, 2); fr(-.36, GX1, 2.1, 7, [1.73]);
    [[-1.7, 2.6, 4.1], [-.36, 2.1, 3.9]].forEach(function (s) {
      g.quad([s[0], b, s[2]], [s[0], b, s[1]], [s[0], t, s[1]], [s[0], t, s[2]], [1, 0, 0], [.10, 0, 0]);
      for (k = 0; k < 3; k++) { var z = lerp(s[1], s[2], k / 2); m.box(s[0] - .02, b, z - .02, s[0] + .02, t, z + .02, STEEL); }
      m.box(s[0] - .02, 1.36, s[1], s[0] + .02, 1.4, s[2], STEEL);
    });
    m.K = .3; m.box(-.80, b, 2.0, -.36, t, 4.25, [.075, .06, .052], .0, { px: .35, pz: .10 }); m.box(3.28, b, 4.0, 3.5, t, 4.22, [.075, .06, .052], 0, { nx: .3, nz: .8 });
    // lobby inside
    m.K = 0;
    m.box(1.0, b, -1.2, 3.4, 1.0, -.7, WOOD, 0, 1); m.box(.95, 1.0, -1.25, 3.45, 1.06, -.65, [.7, .68, .64], 0, 1);
    m.box(-3.9, b, -1.6, -2.3, 1.7, -1.5, [.55, .44, .34], 0, 1); m.box(-.2, b, -2.9, 4.2, t, -2.8, [.74, .52, .33], 0, 1); for (k = 0; k < 6; k++) m.box(.1 + k * .7, .9, -2.8, .6 + k * .7, 1.5, -2.77, LAMP, k % 2 ? .75 : .42); m.box(-3.13, b, -1.5, -3.09, 1.55, -1.48, DARK, 0, 1);
    for (k = 0; k < 5; k++) { x = .2 + k * .85; m.cyl(x, .9, b, b + .36, .26, .26, 14, k % 2 ? DARK : WOOD, 0, 1); }
    for (k = 0; k < 3; k++) { m.box(-3.6 + k * .8, b, .9, -3.2 + k * .8, b + .4, 1.4, k % 2 ? WOOD : CHAIR, 0, 1); }
    for (k = 0; k < 4; k++) m.box(-.2, t - .12, -2.6 + k * 1.15, 4.1, t - .08, -2.53 + k * 1.15, LAMP, 2.0, 0);
    for (k = 0; k < 3; k++) m.box(-3.8, t - .12, -1.2 + k * 1.2, -1.8, t - .08, -1.13 + k * 1.2, LAMP, 1.9, 0);
    [[.9, .9, .42], [2.9, .8, .5], [-2.9, .8, .38]].forEach(function (r) { m.ring(r[0], t - .3, r[1], r[2], .06, 28, LAMP, 2.2); });
    m.box(0, 1.2, ZB + .15, 3.8, 1.26, ZB + .3, LAMP, .9); m.box(0, .8, ZB + .15, 3.8, .86, ZB + .3, LAMP, .7);
    for (k = 0; k < 5; k++) m.box(-1.45 + k * .13, t - .04, 4.5, -1.41 + k * .13, t - .03, 4.55, LAMP, 1.2);
    // plants and lamp at the entrance, people for scale
    m.cyl(3.72, 4.35, b, b + .26, .12, .15, 9, DARK, 0, .1); hedge(m, 3.62, 4.25, 3.84, 4.45, b + .3, 9, 21);
    m.box(4.675, .87, ZS, 4.725, .92, ZS + .04, [1, .70, .40], 3.4);
    person(m, -2.55, 3.75, b, 1); person(m, .1, 3.1, b, 1.02); person(m, 3.0, 4.4, b, .98); person(m, .62, 5.0, b * .5, .92);
    return { m: m, g: g, h: h };
  }

  function roof() {                                      // dark frame top, open terrace, bronze canopy with six roof lights
    var m = new Mesh(), g = new Mesh(), c0 = 2.0, c1 = 2.3, k, x;
    m.K = 0; m.box(XL + .2, 0, ZB + .1, FX1, .12, ZG + .1, [.30, .24, .20], 0, { ny: .8, py: .3 });
    m.K = .38; m.box(FX0, 0, ZG - .1, FX1, .68, ZF, FRAME, 0, { nz: .3 });
    m.K = .7; m.box(XL, 0, ZB, XL + .2, c0, ZC, EDGE);
    m.K = 3; m.quad([XL + .203, 0, ZC - .02], [XL + .203, 0, ZP], [XL + .203, c0, ZP], [XL + .203, c0, ZC - .02], [1, 0, 0], BRONZE);
    m.K = 4; m.box(XL + .2, 0, 3.0, FX0 + .05, c0, ZP, COPPER);
    m.K = 0; m.box(XL + .2, .56, ZP - .01, FX0, .584, ZP + .008, JOINT); m.box(-4.36, 0, ZP - .01, -4.345, c0, ZP + .006, [.20, .12, .08]);
    m.K = .3; m.box(FX0 + .05, .1, ZB + .1, FX1, c0, 3.2, [.27, .165, .125], .05);                // terrace wall
    m.K = 0; for (k = 1; k < 11; k++) { x = lerp(FX0, FX1, k / 11); m.box(x - .009, .1, 3.19, x + .009, c0, 3.21, [.10, .05, .035]); }
    m.K = .3; [1.95, 2.85, 3.75].forEach(function (q) { m.box(q - .08, .6, 4.15, q + .08, c0, 4.32, [.035, .026, .022]); });
    m.K = .55; m.box(FX1, 0, ZB, SX1, 2.2, ZS, SLATE);
    m.K = .42; m.box(SX1, 0, ZB, XR, 2.65, ZS + .16, CLAD);
    m.K = 0; m.box(XR - .01, 1.0, ZB, XR + .008, 1.02, ZS + .17, JOINT);
    // canopy
    m.K = .7; m.box(XL, c0, ZB, FX1, c1, ZC, EDGE);
    m.K = .4; m.quad([XL + .2, c0 - .004, ZB + .1], [FX1 - .05, c0 - .004, ZB + .1], [FX1 - .05, c0 - .004, ZC - .06], [XL + .2, c0 - .004, ZC - .06], [0, -1, 0], [.21, .092, .052], .20);
    m.K = 0; m.quad([-2.5, c0 - .008, 3.25], [1.75, c0 - .008, 3.25], [1.75, c0 - .008, 4.35], [-2.5, c0 - .008, 4.35], [0, -1, 0], STEEL);
    for (k = 0; k < 6; k++) {
      x = -2.42 + k * .70; m.K = 5;
      m.quad([x, c0 - .012, 3.33], [x + .58, c0 - .012, 3.33], [x + .58, c0 - .012, 4.27], [x, c0 - .012, 4.27], [0, -1, 0], [1, 1, 1]);
      m.quad([x, c1 + .012, 4.27], [x + .58, c1 + .012, 4.27], [x + .58, c1 + .012, 3.33], [x, c1 + .012, 3.33], [0, 1, 0], [.8, .8, .8]);
    }
    m.K = 0; m.quad([XL + .25, c1 + .006, ZC - .3], [FX1 - .05, c1 + .006, ZC - .3], [FX1 - .05, c1 + .006, ZB + .1], [XL + .25, c1 + .006, ZB + .1], [0, 1, 0], [.12, .12, .13]);
    m.box(-3.6, c1, -3.0, -1.4, c1 + .55, -1.4, [.22, .22, .24]);
    for (k = 0; k < 3; k++) { m.box(.2 + k * 1.1, c1, -2.8, 1.0 + k * 1.1, c1 + .42, -2.0, [.26, .27, .29]); m.cyl(.6 + k * 1.1, -2.4, c1 + .42, c1 + .46, .28, .28, 14, DARK); }
    return { m: m, g: g, h: 2.65 };
  }

  // Two-storey side buildings. dir 'x': front looks along +z, dir 'z': front looks along +x.
  function wing(dir, at, a0, a1, deep, side) {
    var m = new Mesh(), n = Math.round((a1 - a0) / 1.25), k, a;
    var B = function (u0, y0, w0, u1, y1, w1, col, glow, ins) {                              // u: along the front, w: out of the front
      if (dir === 'x') m.box(u0, y0, at + w0, u1, y1, at + w1, col, glow, ins); else m.box(at + w0, y0, u0, at + w1, y1, u1, col, glow, ins);
    };
    var Q = function (y0, y1, gain) {
      if (dir === 'x') m.quad([a0, y0, at - .25], [a1, y0, at - .25], [a1, y1, at - .25], [a0, y1, at - .25], [0, 0, 1], [1, .60, .28], gain);
      else m.quad([at - .25, y0, a1], [at - .25, y0, a0], [at - .25, y1, a0], [at - .25, y1, a1], [1, 0, 0], [1, .60, .28], gain);
    };
    m.K = .12;
    B(a0, 0, -deep, a1, 4.0, -.3, [.20, .21, .24]);
    B(a0, 3.02, -deep, a1, 4.05, 0, WHITE); B(a0, 1.46, -deep, a1, 2.06, 0, WHITE);
    B(a0, 0, -.9, a0 + .25, 4.0, -.02, WHITE); B(a1 - .25, 0, -.9, a1, 4.0, -.02, WHITE);
    m.K = 0; B(a0, 3.40, -.01, a1, 3.415, .006, [.12, .13, .15]); B(a0, 3.72, -.01, a1, 3.735, .006, [.12, .13, .15]);
    m.K = 2; Q(.12, 1.46, .95); Q(2.06, 3.02, .62);
    m.K = 0;
    for (k = 0; k <= n; k++) { a = lerp(a0 + .2, a1 - .2, k / n); B(a - .025, .1, -.26, a + .025, 1.46, -.16, STEEL); B(a - .02, 2.06, -.26, a + .02, 3.02, -.16, STEEL); }
    B(a0, 2.96, -.24, a1, 3.0, -.05, LAMP, .8); B(a0, 1.41, -.24, a1, 1.45, -.05, LAMP, 1.0);
    for (k = 0; k < 4; k++) { a = lerp(a0 + 1, a1 - 3, k / 3.2); B(a, 4.0, -deep * .6, a + 1.4, 4.22, -deep * .6 + 1, DARK); }
    return m;
  }

  // Forecourt: road marks, pavements, cars, trees
  function* site() {
    var m = new Mesh(), k, x;
    var flat = function (x0, z0, x1, z1, y, col, ins) { m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], col, 0, ins || 0); };
    m.K = 0;
    [[-.35, 6.9, -.25, 10.6], [1.35, 6.9, 1.45, 10.6], [-.25, 6.9, 1.35, 6.99], [-.25, 8.7, 1.35, 8.79], [4.6, 7.6, 4.7, 9.6], [-5.0, 7.4, -4.9, 9.2]].forEach(function (l) { m.K = 6; flat(l[0], l[1], l[2], l[3], .018, LINE); });
    for (k = 0; k < 8; k++) { x = -9.3 + k * .46; m.quad([x, .018, 5.6], [x + .2, .018, 5.6], [x + .75, .018, 3.7], [x + .55, .018, 3.7], [0, 1, 0], LINE); }
    m.K = 7;
    m.box(-13.0, 0, -7, -10.4, .07, 18, PAVE); m.K = 0; m.box(-10.45, 0, -7, -10.35, .10, 18, [.30, .29, .29]);
    m.K = 7; m.box(XR + .1, 0, 1.0, 22, .07, 5.4, PAVE); m.K = 0; m.box(XR + .1, 0, 5.35, 22, .11, 5.48, [.30, .29, .29]);
    m.box(6.3, .07, 2.6, 22, .34, 3.7, SOIL);
    hedge(m, 6.4, 2.75, 21, 3.6, .32, 120, 3); yield; hedge(m, -12.7, -6, -12.1, 17, .08, 130, 4); yield;
    tree(m, 8.7, 3.0, 4.1, 1.35, 2); yield; tree(m, 15.5, 3.0, 3.9, 1.3, 9); yield; tree(m, -11.0, 6.0, 4.2, 1.45, 5); yield; tree(m, -11.1, 0.4, 4.0, 1.3, 8); yield;
    [6.9, 7.5, 10.4, 11.2].forEach(function (q, j) { tree(m, q, 2.1, 2.0, .42, 11 + j); }); yield;
    car(m, -6.9, 9.6, 2.62, [.012, .013, .017]); car(m, -2.9, 9.4, 2.55, [.012, .013, .017], [.45, .48, .52]); yield;
    car(m, -8.6, 6.6, 2.5, [.42, .45, .49]); car(m, 6.7, 8.4, 2.95, [.40, .42, .45]); car(m, 9.6, 7.5, 2.35, [.012, .013, .017]); yield;
    person(m, -5.6, 5.9, 0, 1); person(m, 12.4, 4.4, .07, 1); person(m, 13.1, 4.5, .07, .95);
    // dark line of trees and roofs far away
    var R = rnd(77), n = 150, h0 = 2.6;
    for (k = 0; k < n; k++) {
      var a = k / n * 6.2832, b = (k + 1) / n * 6.2832, r = 74, h1 = 3.2 + 2.6 * R() * R() + (R() > .9 ? 1.8 : 0);
      m.quad([Math.sin(b) * r, 0, Math.cos(b) * r], [Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * r, k % 3 ? h1 : h0, Math.cos(a) * r], [Math.sin(b) * r, h1, Math.cos(b) * r], [-Math.sin(a), 0, -Math.cos(a)], [.02, .022, .03]);
      h0 = h1;
    }
    return m;
  }

  /* ---------- the sign: SI mark and "SAYLANI / IBN E ADAM / IT PARK", measured from the real one ---------- */
  var SIGN = (function () {
    var GLYPH = {                                        // capitals on a grid 100 high
      S: 'M68 6L61 25C54 21 46 19 39 19C31 19 27 22 27 27C27 33 32 35 43 40C62 48 71 56 71 71C71 90 56 101.5 34 101.5C20 101.5 9 99 1 94V72C11 78 22 82 32 82C41 82 46 79 46 73C46 67 41 64 30 59C11 51 3 43 3 29C3 10 17 -1.5 39 -1.5C50 -1.5 60 1 68 6Z',
      A: 'M32 0H61L93 100H67L61 79H31L25 100H0ZM46 24L37 59H55Z',
      Y: 'M0 0H27L45 37L63 0H89L57 62V100H33V62Z',
      L: 'M0 0H24V80H60V100H0Z',
      N: 'M0 0H29L60 62V0H83V100H54L23 38V100H0Z',
      I: 'M0 0H24V100H0Z',
      B: 'M0 0H46C68 0 75 11 75 26C75 37 69 45 59 48C72 50 79 59 79 72C79 90 68 100 46 100H0ZM24 19V40H42C48 40 51 36 51 29.5C51 22 48 19 42 19ZM24 58V81H44C51 81 54 77 54 69.5C54 62 51 58 44 58Z',
      E: 'M0 0H64V20H24V39H60V59H24V80H65V100H0Z',
      D: 'M0 0H38C70 0 88 18 88 49C88 82 69 100 36 100H0ZM24 20V80H36C53 80 62 70 62 50C62 30 53 20 37 20Z',
      M: 'M0 0H33L55 62L77 0H110V100H87V36L64 100H46L23 36V100H0Z',
      T: 'M0 0H82V20H53V100H29V20H0Z',
      P: 'M0 0H40C63 0 75 11 75 32C75 53 62 65 39 65H24V100H0ZM24 20V46H37C46 46 51 41 51 32.5C51 24 46 20 38 20Z',
      R: 'M0 0H40C63 0 74 10 74 30C74 44 67 53 55 57L83 100H55L33 62H24V100H0ZM24 19V43H37C45 43 50 39 50 30.5C50 23 45 19 37 19Z',
      K: 'M0 0H24V42L53 0H81L48 46L84 100H55L30 60L24 68V100H0Z'
    };
    var W = 228.8, H = 60, RED = '#fb2a35', TEXT = [['SAYLANI', 0, .15, .143, [76.8, 87.7, 99.3, 114.3, 123.7, 138, 152], '#ffffff'],
      ['IBNEADAM', 19, .2075, .2075, [76.75, 84.75, 102.5, 128, 147.25, 168, 185.25, 206], RED], ['ITPARK', 44.5, .1425, .1425, [77, 81.75, 99.6, 110, 125.1, 138.4], RED]];
    var shapes = [];                                     // { colour, loops: [[x, y], ...] }: outer edge clockwise, holes the other way
    function outline(d) {
      var loops = [], cur, p = [0, 0];
      d.replace(/([MLHVCZ])([^MLHVCZ]*)/g, function (_, c, a) {
        var v = (a.match(/-?[\d.]+/g) || []).map(Number), i, s, q;
        if (c === 'M') { p = v; cur = [p]; } else if (c === 'H') cur.push(p = [v[0], p[1]]); else if (c === 'V') cur.push(p = [p[0], v[0]]);
        else if (c === 'L') for (i = 0; i < v.length; i += 2) cur.push(p = [v[i], v[i + 1]]);
        else if (c === 'C') for (i = 0; i < v.length; i += 6) {
          q = p; for (s = 1; s <= 8; s++) { var k = s / 8, u = 1 - k; cur.push([0, 1].map(function (h) { return u * u * u * q[h] + 3 * u * u * k * v[i + h] + 3 * u * k * k * v[i + 2 + h] + k * k * k * v[i + 4 + h]; })); }
          p = [v[i + 4], v[i + 5]];
        } else loops.push(cur);
      });
      return loops;
    }
    // the mark: four bars 9.4 high with gaps of 4.1; the upper three join to an S, the "i" stands beside them
    ['M0 0H53.6V9.4H11.7V13.5H53.6V36.4H0V27H41.9V22.9H0Z', 'M0 40.5H53.6V49.9H0Z', 'M57 0H68.8V9.4H57Z', 'M57 13.5H68.8V49.9H57Z'].forEach(function (d) {
      shapes.push({ colour: RED, loops: outline(d).map(function (l) { return l.map(function (p) { return [p[0], p[1] + 4.75]; }); }) });
    });
    TEXT.forEach(function (l) { l[0].split('').forEach(function (c, i) {
      shapes.push({ colour: l[5], loops: outline(GLYPH[c]).map(function (g) { return g.map(function (p) { return [l[4][i] + p[0] * l[3], l[1] + p[1] * l[2]]; }); }) });
    }); });
    return { w: W, h: H, shapes: shapes };
  })();

  /* ---------- shaders ---------- */
  var HEAD = '#version 300 es\nprecision highp float;\n';
  var NOISE = 'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}' +
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}';
  // The evening sky. It is painted once: across = compass direction, up = root of the height, so the horizon gets the most room.
  var F_SKY = HEAD + 'in vec2 U;out vec4 o;const vec3 SUN=vec3(.0099,.0349,-.9993);' + NOISE +
    'float fbm(vec2 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.53;}return s;}' +
    'vec3 grad(vec3 d,float w){float y=max(d.y,0.);' +
    'vec3 zen=vec3(.022,.060,.112),mid=mix(vec3(.056,.100,.165),vec3(.125,.210,.275),w),hor=mix(vec3(.185,.155,.175),vec3(1.05,.53,.25),w*w);' +
    'vec3 c=mix(hor,mid,smoothstep(0.,.24,y));c=mix(c,zen,smoothstep(.14,.80,y));' +
    'float s=max(dot(d,SUN),0.);return c+vec3(1.,.50,.20)*(pow(s,26.)*.42+pow(s,260.)*1.3+pow(s,2600.)*2.2);}' +
    'float dens(vec2 q,int n){return fbm(q,n)+.24*(vn(q*.42+7.)-.5);}' +
    'void main(){float a=(U.x-.5)*6.28318,y=U.y*U.y;vec3 d=vec3(sin(a)*sqrt(max(1.-y*y,0.)),y,-cos(a)*sqrt(max(1.-y*y,0.)));' +
    'float w=dot(normalize(d.xz+vec2(1e-4)),normalize(SUN.xz))*.5+.5;vec3 c=grad(d,w);' +
    'vec2 q=d.xz/(y+.16)*vec2(3.3,3.9)+vec2(2.3,4.7);float n=dens(q*1.25,8),cov=smoothstep(.455,.69,n)*smoothstep(.012,.13,y);' +
    // the low sun lights the clouds from the side: look how much cloud lies between this spot and the sun
    'float th=0.;for(int i=1;i<=6;i++)th+=max(dens(q*1.25+vec2(-.02,-.075*float(i)),5)-.49,0.);float lit=exp(-th*4.6),core=smoothstep(.50,.80,n);' +
    'vec3 dk=mix(vec3(.036,.047,.076),vec3(.082,.090,.120),w),br=mix(vec3(.30,.205,.205),vec3(1.02,.56,.31),w);' +
    'float top=smoothstep(.2,.8,y);vec3 cl=mix(dk,br,lit*lit*mix(1.,.40,top))*mix(1.12,.74,core);' +
    'float thin=cov*(1.-cov)*4.;cl+=br*thin*.20*(.35+w)*(1.-top*.5);' +
    'c=mix(c,cl,cov*.90);' +
    'float ci=smoothstep(.50,.86,fbm(d.xz/(y+.22)*vec2(1.1,5.2)+11.,5))*smoothstep(.05,.30,y)*(1.-cov);c+=mix(vec3(.05,.05,.06),vec3(.20,.13,.10),w)*ci*.55;' +   // thin high veil
    'o=vec4(c,cov);}';
  // Reading the painted sky: l = blur (0 sharp, 6 very soft)
  var SKY = 'uniform sampler2D sky;const vec3 SUN=vec3(.0099,.0349,-.9993);' + NOISE +
    'vec3 env(vec3 d,float l){vec3 c=textureLod(sky,vec2(atan(d.x,-d.z)*.1591549+.5,sqrt(clamp(d.y,.00002,1.))),l).rgb;return SKYDEC;}';
  var OUTLINE = 'float edge(float y,float H){return smoothstep(.042,.012,min(abs(y),abs(H-y)));}';
  var V_SOLID = HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in vec3 m;' +
    'uniform mat4 VP;uniform vec3 T;uniform float mir;out vec3 P,L,N,C,M;invariant gl_Position;' +
    'void main(){L=p;P=p+T;N=n;C=c;M=m;gl_Position=VP*vec4(P.x,P.y*mir,P.z,1.0);}';
  var V_DEPTH = HEAD + 'layout(location=0) in vec3 p;uniform mat4 VP;uniform vec3 T;uniform float mir;invariant gl_Position;void main(){vec3 P=p+T;gl_Position=VP*vec4(P.x,P.y*mir,P.z,1.0);}', F_DEPTH = HEAD + 'void main(){}';
  // M: x glow, y light from inside the room, z kind (0..1 metal, 2 lit window, 3 bronze lit from below, 4 copper panel, 5 roof light)
  // further kinds: 6 painted line, 7 paving, 8 car paint, 9 car window
  var F_SOLID = HEAD + 'in vec3 P,L,N,C,M;uniform float lit,hot,H,mir;uniform vec3 acc,eye;out vec4 o;' + SKY + OUTLINE +
    'void main(){if(P.y<-.004)discard;vec3 n=normalize(N),v=normalize(eye-P);float k=M.z,metal=k<1.5?k:(k>3.5&&k<4.5?.45:(k>2.5&&k<3.5?.35:0.)),ins=clamp(M.y,0.,1.);vec3 col,C0=C;' +
    'float far=length(eye-P),fine=smoothstep(34.,12.,far);vec3 r0=reflect(-v,n);float rl=log2(max(length(dFdx(r0)),length(dFdy(r0)))*900.+.0001);' +
    'if(k>4.5&&k<5.5){col=env(vec3(-v.x,abs(v.y)+.12,-v.z),.6)*C*.85;}' +
    'else if(k>1.5&&k<2.5){' +                                                             // lit rooms behind small windows
    'vec2 q=vec2(abs(n.x)>.5?L.z:L.x,L.y);vec3 vd=-v;float side=abs(n.x)>.5?1.:0.,dn=max(abs(side>.5?vd.x:vd.z),.15);float ql=side>.5?vd.z:vd.x;' +
    'float fy=fract(L.y*.62+.06),bay=q.x+ql/dn*1.1,fz=fy+vd.y/dn*.35;' +                    // a little depth: the back of the room moves behind the window
    'float room=floor(bay*.62+.5),tone=h21(vec2(room,floor(L.y*.6)*3.+2.)),px=fwidth(bay)*2.5+.015,py=fwidth(fz)*1.8+.010;' +
    'float u=fract(bay*.62+.5),base=mix(.30,.92,tone)*mix(.45,1.05,smoothstep(.05,.85,fz));' +
    'base*=.72+.55*exp(-pow((u-.5)*3.4,2.))*smoothstep(.95,.35,abs(fz-.62)*1.6);' +                   // light washing down the back wall
    'float wall=smoothstep(px*.62+.012,.012,min(u,1.-u));base*=1.-.55*wall;' +                         // walls between the rooms
    'float cab=h21(vec2(floor(bay*1.55),7.)),cu=fract(bay*1.55),ch=.20+.20*cab,inside=smoothstep(0.,px*1.5,min(cu,1.-cu)-.06)*step(.30,cab);base*=1.-.62*inside*smoothstep(ch+py,ch-py,fz);' +   // furniture
    'float pic=step(.45,h21(vec2(floor(bay*1.24+.5),5.)))*smoothstep(0.,px,.17-abs(fract(bay*1.24+.5)-.5))*smoothstep(0.,py,.10-abs(fz-.56));base*=1.-.45*pic;' +                               // pictures on the wall
    'float lampRow=smoothstep(py*1.5,0.,abs(fz-.86)-.010)*smoothstep(0.,px,.27-abs(u-.5));base+=1.15*lampRow;base+=.16*smoothstep(.30,.0,abs(fz-.86))*smoothstep(.45,.1,abs(u-.5));' +
    'vec3 r=reflect(-v,n);float f=.06+.94*pow(1.-max(dot(n,v),0.),4.);' +
    'col=C*M.x*base*mix(vec3(1.,.80,.58),vec3(1.,.90,.78),h21(vec2(room,8.)))*mix(.35,1.,min(lit*1.6,1.))+env(vec3(r.x,abs(r.y),r.z),1.5)*f*.5;}' +
    'else{' +
    // materials: panels are never quite flat, metal is brushed, stone and render have grain, paving has joints
    'if(k>.2&&k<1.5){vec2 cell=floor(vec2(P.x+P.z,P.y)*.57);n=normalize(n+(vec3(h21(cell),h21(cell+3.),h21(cell+7.))-.5)*.022+(vec3(vn(vec2(P.x+P.z,P.y)*1.3),vn(vec2(P.z-P.x,P.y)*1.1+5.),0.)-.5)*vec3(.011,.011,0.));' +
    'vec2 s=abs(n.y)>.6?P.xz:vec2(P.x+P.z,P.y);C0*=1.+fine*.16*(vn(s*vec2(5.,95.))-.5)+.10*(vn(s*1.7)-.5);}' +
    'else if(k<.2&&ins<.4){vec2 s=abs(n.y)>.6?P.xz:vec2(P.x+P.z,P.y);C0*=.90+.20*vn(s*6.)+fine*.22*(vn(s*42.)-.5);}' +
    'else if(k<.2&&M.y>.7){if(n.y>.9){vec2 g=P.xz*1.35,e=abs(fract(g)-.5);float w=fwidth(g.x)+fwidth(g.y);C0*=(.90+.16*h21(floor(g)))*mix(1.,.72,smoothstep(.485-w*.6,.495,max(e.x,e.y))*smoothstep(.5,.1,w));}' +
    'else{vec2 s=vec2(P.x+P.z,P.y);float wood=step(C.b*1.7,C.r);C0*=mix(.93+.14*vn(s*2.4),.80+.36*vn(vec2(s.x*26.,s.y*1.6)),wood*.8);' +
    'float sc=abs(fract(P.x*.72)-.5);C0*=.86+.42*step(.6,abs(n.z))*exp(-sc*sc*22.)*smoothstep(.1,.95,L.y/H);}}' +
    'else if(k>5.5&&k<6.5){float wear=vn(P.xz*3.1)*.55+vn(P.xz*17.)*.45;C0=mix(C0*.74,vec3(.02,.021,.024),smoothstep(.50,.74,wear)*.75);}' +
    'else if(k>6.5&&k<7.5){vec2 g=P.xz*vec2(1.25,1.9);g.x+=.5*mod(floor(g.y),2.);vec2 e=abs(fract(g)-.5);float w=fwidth(g.x)+fwidth(g.y);C0*=(.74+.46*h21(floor(g)))*mix(1.,.55,smoothstep(.482-w*.5,.492,max(e.x,e.y)))*(.86+.28*vn(P.xz*8.));}' +
    'float back=dot(n.xz,normalize(SUN.xz));' +
    'vec3 side=mix(vec3(.060,.080,.120),vec3(.34,.20,.12),smoothstep(-.25,1.,back)),up=vec3(.070,.098,.160),dn=vec3(.022,.020,.022);' +
    'vec3 light=(n.y>0.?mix(side,up,n.y):mix(side,dn,-n.y))*(1.-ins*.8);' +
    'float hgt=clamp(L.y/H,0.,1.);' +
    'float ao=mix(1.,mix(.55,1.,smoothstep(0.,1.1,min(5.1-abs(L.x),3.9-abs(L.z)))),step(.99,n.y)*step(.9,ins));' +
    'light+=max(M.y,0.)*vec3(1.,.58,.26)*lit*ao*.66*(.42+.62*max(n.y,0.)+.30*abs(n.z)+.12*abs(n.x)+.35*max(-n.y,0.))*mix(.8,1.25,hgt);' +
    // warm light from the lobby on everything around the entrance
    'float d=length((P-vec3(.2,1.1,3.6))*vec3(.55,1.,1.));light+=(1.-ins)*vec3(1.,.55,.25)*.42*exp(-d*.75)*(.35+.65*max(max(-n.z,n.z)*.6,n.y));' +
    'vec3 r=reflect(-v,n);float coat=step(7.5,k),blur=coat>.5?max(k>8.5?.8:1.3,rl):mix(4.8,3.1,metal);' +
    'vec3 en=mix(vec3(.010,.010,.014),env(vec3(r.x,abs(r.y)+.02,r.z),blur),smoothstep(-.22,.20,r.y));' +
    'float nv=max(dot(n,v),0.),f=pow(1.-nv,5.);vec3 F=mix(vec3(.035),C0*1.5+.02,metal);F+=(1.-F)*f*mix(.25,.6,metal);if(coat>.5)F=vec3(.045+.80*pow(1.-nv,4.));' +
    'float pn=.90+.20*h21(floor(vec2(P.x+P.z,P.y)*.57));' +
    'if(M.y>.7&&n.y>.9&&k<.2){vec2 q=fract(P.xz*vec2(.55,.7))-.5;light+=vec3(1.,.72,.42)*lit*exp(-dot(q,q)*9.)*.22*(.4+.6*f);}' +
    'col=C0*light*(1.-metal*.45)+en*F*(1.-ins)*mix(1.,pn,metal);' +
    'if(k>3.5&&k<4.5){float g=exp(-pow((P.x+4.62)/.21,2.))+.30*exp(-pow((P.x+4.5)/.55,2.)),g2=exp(-pow((P.x+3.92)/.16,2.))*.22;float yy=P.y;' +                                  // copper, lit from below
    'float fall=smoothstep(11.,4.,yy)*1.15+.35*smoothstep(3.8,2.3,yy)+.10;float cell=fract(yy*.52+.1);' +
    'if(n.z>.5)col+=C0*vec3(1.,.63,.27)*(g+g2)*fall*mix(.80,1.12,cell)*1.05+C0*vec3(1.,.72,.55)*.055;}' +
    'if(k>2.5&&k<3.5)col=col*.55+C0*vec3(1.,.52,.24)*(2.3*exp(-max(P.y-.34,0.)*1.15)+.30*exp(-max(P.y-2.,0.)*.35)+.03);' +
    'col+=C*M.x*(M.y<-.5?smoothstep(.22,1.,lit):mix(.30,1.,clamp(lit*1.3,0.,1.)))*(mir<0.&&M.y<-.5?.12:1.);' +
    'if(P.x>4.3&&P.z>4.2)col+=C0*vec3(1.,.55,.25)*3.2*exp(-length((P-vec3(4.7,.92,4.36))*vec3(1.,.8,1.))*4.2);' +
    'float rim=pow(1.-abs(dot(n,v)),2.5);' +
    'col+=acc*hot*(1.-ins)*step(M.x,.9)*(1.5*edge(L.y,H)*step(abs(n.y),.5)+.02+.12*rim);}' +
    'if(mir<0.)col*=exp(-P.y*.30);' +
    'col/=1.+max(max(col.r,max(col.g,col.b))-1.1,0.)*.5;' +                                  // very bright lamps would leave jagged edges
    'o=vec4(col,1.);}';
  // Coated curtain-wall glass: mirrors the evening sky and the city line, rooms shine through
  var F_GLASS = HEAD + 'in vec3 P,L,N,C,M;uniform float lit,hot,mir,H;uniform vec3 acc,eye;out vec4 o;' + SKY + OUTLINE +
    'void main(){if(P.y<-.004)discard;vec3 n=normalize(N),v=normalize(eye-P);if(dot(n,v)<0.)n=-n;' +
    'float cur=C.z,px=(L.x+2.27)/6.47*13.;if(cur>.5){float a=h21(vec2(floor(px),C.y+2.)),b=h21(vec2(floor(px)+7.,C.y));n=normalize(n+vec3(a-.5,(b-.5)*.8,0.)*.020);}' +
    'vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),5.);' +
    'float R=C.x+(1.-C.x)*f*.8;R=mix(R,R*.42,hot*cur);' +
    'vec3 e=env(vec3(r.x,abs(r.y)+.002,r.z),cur>.5?.7:2.);' +
    // the city line opposite, far away and dim, with a few lamps
    'float az=atan(r.x,r.z),b1=az*15.,b2=az*34.,w=.03+fwidth(b1)*2.;' +
    'float u1=smoothstep(1.-w,1.,fract(b1)),u2=smoothstep(1.-w*2.,1.,fract(b2)),i1=floor(b1),i2=floor(b2);' +
    'float top=.016+max(.045*mix(pow(h21(vec2(i1,3.)),3.),pow(h21(vec2(i1+1.,3.)),3.),u1),.020*mix(h21(vec2(i2,8.)),h21(vec2(i2+1.,8.)),u2));' +
    'vec3 city=mix(vec3(.024,.030,.048),e*.30,.55);vec2 lc=vec2(az*150.,r.y*300.);city+=vec3(1.,.62,.30)*.20*step(.965,h21(floor(lc)))*smoothstep(.5,.1,length(fract(lc)-.5))*step(0.,r.y);' +
    'float gr=smoothstep(.0,-.10,r.y);city=mix(city,vec3(.026,.021,.020),gr);' +
    'e=mix(city,e,smoothstep(top-.005,top+.005,r.y));' +
    'e+=cur*vec3(.95,.72,.55)*.060*smoothstep(.56,.92,vn(vec2(r.x*2.2+3.,r.y*30.)))*smoothstep(.02,.10,r.y);' +       // long soft streaks of light
    'vec3 col=e*mix(vec3(1.),vec3(.80,1.,1.18),cur)*R;' +
    'float behind=smoothstep(-2.25,-2.05,P.x)*smoothstep(2.95,2.72,P.x)*smoothstep(6.55,6.75,P.y)*smoothstep(8.55,8.35,P.y);' +           // the line of a chosen floor stops at the sign
    'col+=acc*hot*cur*(1.3*edge(L.y,H)*(1.-behind)+.03);' +
    'if(mir<0.)col*=exp(-P.y*.30);' +
    'col/=1.+max(max(col.r,max(col.g,col.b))-1.1,0.)*.5;o=vec4(col,R);}';
  var V_TEX = HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec2 t;uniform mat4 VP;uniform vec3 T;uniform float mir;out vec2 U;out vec3 P;' +
    'void main(){U=t;P=p+T;gl_Position=VP*vec4(P.x,P.y*mir,P.z,1.);}';
  var F_TEX = HEAD + 'in vec2 U;in vec3 P;uniform sampler2D tex;uniform float gain,mir,fade;out vec4 o;' +
    'void main(){vec4 c=texture(tex,U);vec3 l=pow(c.rgb/max(c.a,.001),vec3(2.2))*gain;if(mir<0.)l*=exp(-P.y*.30);o=vec4(l*c.a,c.a)*fade;}';
  var V_FULL = HEAD + 'out vec2 U;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));U=p;gl_Position=vec4(p*2.-1.,DEPTH,1.);}';
  var F_BG = HEAD + 'in vec2 U;uniform vec3 cx,cy,cz;uniform vec4 lens;out vec4 o;' + SKY +
    'void main(){vec2 q=(U*2.-1.-lens.zw)/lens.xy;vec3 d=normalize(cx*q.x+cy*q.y+cz);d.y=max(d.y,0.);' +
    'vec3 c=env(d,0.);float y=d.y;vec2 g=d.xz/(y+.16)*vec2(3.3,3.9);float hf=vn(g*19.)*.5+vn(g*43.)*.3+vn(g*91.)*.2-.5;c*=1.+hf*.05*smoothstep(.03,.2,y);' +
    'o=vec4(c*.80,1.);}';
  // Damp asphalt: grain, darker patches, and the scene mirrored in it, sharp in the wet spots and blurred elsewhere
  var F_GROUND = HEAD + 'in vec3 P,L,N,C,M;uniform vec3 eye;uniform vec2 res;uniform float refl;uniform sampler2D mirror;out vec4 o;' + SKY +
    'float box(vec2 q,vec2 c,vec2 h){vec2 b=max(abs(q-c)-h,0.);return length(b);}' +
    'void main(){vec2 q=P.xz;vec3 v=normalize(eye-P);float d=length(q),px=length(fwidth(q));' +
    'float sh=1.-.85*exp(-box(q,vec2(0.,.6),vec2(5.4,4.9))*.75);' +
    'float g1=mix(.5,vn(q*46.),smoothstep(.030,.006,px)),g2=mix(.5,vn(q*17.),smoothstep(.08,.02,px)),g3=vn(q*2.3),g4=vn(q*.42+9.);' +
    'float away=smoothstep(9.,26.,d),wet=smoothstep(.44,.70,vn(q*.36+3.)*.55+vn(q*1.05+1.)*.30+g3*.15)*(1.-away);' +
    'vec3 col=vec3(.0118,.0126,.0158)*(.40+.55*g1+.40*g2+.35*g3+.30*g4)*mix(1.,.62,wet)*sh;' +
    'float seam=smoothstep(.02+px,.0,abs(fract(q.x*.145+.31+.004*vn(q*3.))-.5)/.145-.012);col*=1.-.35*seam*step(5.6,q.y);' +
    'float sp=exp(-pow(abs(q.x-.2)/6.2,3.))*exp(-max(q.y-5.2,0.)*.42)*step(4.,q.y);col+=vec3(1.,.50,.22)*.060*sp*(.55+.45*g1+.35*g2);' +
    'col+=vec3(1.,.50,.22)*.030*(exp(-max(q.x+12.6,0.)*.42)*step(-12.9,q.x)+exp(-max(q.y-1.2,0.)*.5)*step(5.3,q.x)*step(1.,q.y));' +
    'vec3 r=vec3(-v.x,v.y,-v.z);float fr=pow(1.-max(v.y,0.),4.),F=(mix(.055,.150,wet)+mix(.16,.42,wet)*fr)*mix(1.,.45,away);' +
    'vec2 nn=(vec2(vn(q*21.),vn(q*21.+37.))-.5)*mix(.020,.0035,wet);float bl=mix(3.3,1.0,wet);vec2 uv=gl_FragCoord.xy/res+nn;' +
    'vec4 R=vec4(0.);if(refl>.5){float s=mix(.030,.007,wet);R=(textureLod(mirror,uv,bl)*2.+textureLod(mirror,uv+vec2(0.,s),bl)+textureLod(mirror,uv-vec2(0.,s),bl))*.25;}' +
    'vec3 sk=env(r,3.2);col+=(R.rgb+(1.-R.a)*sk*mix(.35,.8,refl))*F*mix(sh,1.,.7);' +
    'float fog=smoothstep(26.,80.,d);vec3 h=env(normalize(vec3(-v.x,.01,-v.z)),4.)*.30;' +
    'o=vec4(mix(col,h,fog*.8),1.);}';
  // Soft contact shadows, worked out from the depth of the picture: x = light that reaches the spot, y = distance
  var DEPTHPOS = 'uniform sampler2D dep;uniform vec4 lens;float lin(float z){z=z*2.-1.;return 300./(300.5-z*299.5);}' +
    'vec3 pos(vec2 u){float z=lin(texture(dep,u).r);return vec3((u*2.-1.-lens.zw)/lens.xy*z,-z);}';
  var F_AO = HEAD + 'in vec2 U;uniform vec2 px;out vec4 o;' + DEPTHPOS +
    'void main(){float d0=texture(dep,U).r;vec3 p=pos(U);if(d0>.99999){o=vec4(1.,p.z,0.,1.);return;}' +
    'vec3 a=pos(U+vec2(px.x,0.))-p,b=p-pos(U-vec2(px.x,0.)),c=pos(U+vec2(0.,px.y))-p,e=p-pos(U-vec2(0.,px.y));' +
    'vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));' +
    'ivec2 g=ivec2(gl_FragCoord.xy)&3;float an=float((g.x*5+g.y*7+(g.x^g.y)*3)&15)/16.*6.2832,oc=0.;const float R=1.15;' +
    'for(int i=0;i<13;i++){float t=(float(i)+.6)/13.;an+=2.39996;vec2 uv=U+vec2(cos(an),sin(an))*R*t*sqrt(t)*lens.xy*.5/-p.z;' +
    'vec3 q=pos(uv)-p;float l=length(q);oc+=max(dot(q,n)/(l+.002)-.10,0.)*smoothstep(R*1.5,R*.25,l);}' +
    'o=vec4(clamp(1.-oc/13.*2.1,0.,1.),p.z,0.,1.);}';
  var F_AOBLUR = HEAD + 'in vec2 U;uniform sampler2D tex;uniform vec2 px;out vec4 o;void main(){vec2 c=texture(tex,U).xy;float s=0.,w=0.;' +
    'for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec2 t=texture(tex,U+(vec2(x,y)-1.5)*px).xy;float k=exp(-abs(t.y-c.y)*(6./(1.-c.y*.12)));s+=t.x*k;w+=k;}o=vec4(s/max(w,.001),c.y,0.,1.);}';
  var F_BRIGHT = HEAD + 'in vec2 U;uniform sampler2D tex;out vec4 o;void main(){vec3 c=min(texture(tex,U).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.75,1.7,l),1.);}';
  var F_BLUR = HEAD + 'in vec2 U;uniform sampler2D tex;uniform vec2 dir;out vec4 o;void main(){vec3 c=texture(tex,U).rgb*.227;' +
    'c+=(texture(tex,U+dir*1.385).rgb+texture(tex,U-dir*1.385).rgb)*.316;c+=(texture(tex,U+dir*3.231).rgb+texture(tex,U-dir*3.231).rgb)*.0703;o=vec4(c,1.);}';
  // Glow, then a deep blue veil where the title and the buttons are, so their text stays easy to read
  var F_FINAL = HEAD + 'in vec2 U;uniform sampler2D tex,b1,b2,ao;uniform float bloom,veil,shade;uniform vec4 stg;uniform vec2 vw;out vec4 o;' +
    'void main(){vec3 c=texture(tex,U).rgb;c*=mix(1.,texture(ao,U).x,shade*smoothstep(1.3,.35,max(c.r,max(c.g,c.b))));' +
    'c+=bloom*(texture(b1,U).rgb*.36+texture(b2,U).rgb*.50);' +
    'vec2 e=abs(vec2(U.x,1.-U.y)-stg.xy)/(stg.zw*.5);float k=smoothstep(.74,1.75,length(e*vw))*veil;' +
    'c=mix(c,min(c,vec3(.8))*.13+vec3(.0022,.0085,.0330),k);' +
    'c*=1.25;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));' +
    'o=vec4(c,1.);}';
  // Smooth edges (FXAA). When the scene is drawn with fewer pixels, this also brings it to full size and sharpens it.
  var F_AA = HEAD + 'in vec2 U;uniform sampler2D tex;uniform vec2 px;uniform float crisp;out vec4 o;const vec3 W=vec3(.299,.587,.114);' +
    'float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}' +
    'void main(){vec3 m=texture(tex,U).rgb,A=texture(tex,U+vec2(-.75,-.75)*px).rgb,B=texture(tex,U+vec2(.75,-.75)*px).rgb,C=texture(tex,U+vec2(-.75,.75)*px).rgb,D=texture(tex,U+vec2(.75,.75)*px).rgb;' +
    'float a=dot(A,W),b=dot(B,W),c=dot(C,W),d=dot(D,W),l=dot(m,W),lo=min(l,min(min(a,b),min(c,d))),hi=max(l,max(max(a,b),max(c,d)));vec3 col=m;' +
    'if(hi-lo>max(.030,hi*.09)){vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float rd=max((a+b+c+d)*.03125,.0078);dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-3.,3.)*px;' +
    'vec3 x=.5*(texture(tex,U-dir*.16667).rgb+texture(tex,U+dir*.16667).rgb),y=x*.5+.25*(texture(tex,U-dir*.5).rgb+texture(tex,U+dir*.5).rgb);float q=dot(y,W);col=(q<lo||q>hi)?x:y;}' +
    'vec3 av=(A+B+C+D)*.25;col=clamp(col+(col-av)*crisp,min(m,min(min(A,B),min(C,D)))-.02,max(m,max(max(A,B),max(C,D)))+.02);' +
    'o=vec4(col+(h(gl_FragCoord.xy)-.5)/255.*1.6,1.);}';

  /* ---------- create ---------- */
  // The building is prepared in steps. create() does them all at once. build() does a few at a time and lets the
  // screen breathe in between, so buttons keep working on a slow phone; done() gets the building, or null.
  function create(canvas, opt) {
    var g = steps(canvas, opt), s;
    do s = g.next(); while (!s.done);
    return s.value;
  }
  function build(canvas, opt, may, done, slice) {              // slice: behind a loading screen, longer steps right after one another
    var g = steps(canvas, opt);
    (function go() {
      if (!may()) { setTimeout(go, 100); return; }
      var began = performance.now(), s;
      try { do s = g.next(); while (!s.done && !s.value && performance.now() - began < (slice || 10)); }      // a step that gives true is waiting for the graphics card
      catch (e) { s = { done: true, value: null }; }                                             // the graphics memory was taken away in the middle of it
      if (s.done) done(s.value); else if (slice) setTimeout(go, s.value ? 12 : 0); else requestAnimationFrame(function () { setTimeout(go, 0); });
    })();
  }
  // opt.lite: for phones. The same building with fewer leaves on the trees, fewer pixels, no contact shadows, and 30 pictures a second while it only sways.
  function* steps(canvas, opt) {
    var gl = null, lite = !!opt.lite;
    LEAVES = lite ? .4 : 1;
    try { gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
    if (!gl) return null;

    var small = !!gl.getExtension('EXT_color_buffer_float'), hdr = small || !!gl.getExtension('EXT_color_buffer_half_float');
    var later = gl.getExtension('KHR_parallel_shader_compile');
    function program(vs, fs) {                                  // handed to the graphics card; the result is asked for afterwards
      var p = gl.createProgram();
      p.parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs.replace('SKYDEC', hdr ? 'c' : 'c*c*4.')]].map(function (s) {
        var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh); gl.attachShader(p, sh);
        return sh;
      });
      gl.linkProgram(p);
      return p;
    }
    function ready(p) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(p.parts.map(function (sh) { return gl.getShaderInfoLog(sh); }).join(' ') + gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
      return { p: p, u: u };
    }
    var pSolid, pGlass, pTex, pBg, pGround, pBright, pBlur, pFinal, pSky, pAo, pAoBlur, pAa, pDepth;
    var full = V_FULL.replace('DEPTH', '0.'), P = [[V_SOLID, F_SOLID], [V_SOLID, F_GLASS], [V_TEX, F_TEX], [V_FULL.replace('DEPTH', '1.'), F_BG], [V_SOLID, F_GROUND], [full, F_BRIGHT], [full, F_BLUR], [full, F_FINAL],
      [full, hdr ? F_SKY : F_SKY.replace('o=vec4(c,cov)', 'o=vec4(sqrt(c*.25),cov)')], [full, F_AA]].concat(lite ? [] : [[full, F_AO], [full, F_AOBLUR], [V_DEPTH, F_DEPTH]]);
    // They are translated while the shapes below are being made, and asked for when both are done. A phone gets one per picture.
    var made = [];
    for (var pi = 0; pi < P.length; pi++) { made[pi] = program(P[pi][0], P[pi][1]); yield lite; }

    function vao(data, sizes) {
      var a = gl.createVertexArray(), b = gl.createBuffer(), stride = sizes.reduce(function (x, y) { return x + y; }, 0), off = 0;
      gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.data ? data.data() : new Float32Array(data), gl.STATIC_DRAW);
      sizes.forEach(function (s, i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride * 4, off * 4); off += s; });
      gl.bindVertexArray(null);
      return { a: a, n: (data.data ? data.n : data.length) / stride };
    }
    var SZ = [3, 3, 3, 3], empty = gl.createVertexArray();

    /* ---------- floors ---------- */
    var specs = opt.floors, atlasQuads = specs.map(function () { return []; });
    var parts = [];
    for (var si = 0; si < specs.length; si++) {
      var f = si === 0 ? groundFloor() : upperFloor(((si - 1) % 4) + 1, si === specs.length - 1);
      yield;
      parts.push({ m: vao(f.m, SZ), g: f.g.n ? vao(f.g, SZ) : null, h: f.h, lit: si === 0 ? 1.5 : (specs[si].lit ? 1 : .38), litNow: 0, hot: 0, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, base: 0 });
      yield;
    }
    var rf = roof();
    parts.push({ m: vao(rf.m, SZ), g: null, h: rf.h, lit: .8, litNow: 0, hot: 0, x: 0, y: 0, z: 0, base: 0, roof: true });
    var yy = 0;
    parts.forEach(function (p) { p.base = yy; if (opt.still) p.y = yy; yy += p.h; });
    var TOTAL = yy, N = specs.length;
    // surroundings; the side buildings sink into the ground when they would stand in front of the building
    var yard = yield* site(); yield;
    var around = [[yard, 0], [wing('z', -12.9, -7, 17, 5, 'left'), -1], [wing('x', 1.2, XR + .25, 22, 6, 'right'), 1]].map(function (w) {
      return { m: vao(w[0], SZ), g: null, h: 100, lit: 1, litNow: 0, hot: 0, x: 0, y: 0, z: 0, side: w[1] };
    });

    /* ---------- pictures and signs: one texture ---------- */
    var aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    var AT = 2048, atlas = document.createElement('canvas');
    var AS = lite ? .5 : 1;                                     // phones: half the size
    atlas.width = atlas.height = AT * AS;
    var ax = atlas.getContext('2d'), atlasTex = gl.createTexture(), waiting = 0, sendT = 0;
    ax.scale(AS, AS);
    function arrived() {                                        // all pictures here, or the last one 0.4 s ago
      waiting--; clearTimeout(sendT);
      sendT = setTimeout(uploadAtlas, waiting ? 400 : 0);
    }
    function pushQuad(floor, x0, y0, x1, y1, z, r) {     // r: rectangle in the atlas
      var u0 = r[0] / AT, v0 = r[1] / AT, u1 = (r[0] + r[2]) / AT, v1 = (r[1] + r[3]) / AT;
      atlasQuads[floor].push(x0, y0, z, u0, v1, x1, y0, z, u1, v1, x1, y1, z, u1, v0, x0, y0, z, u0, v1, x1, y1, z, u1, v0, x0, y1, z, u0, v0);
    }
    var slot = 0;
    specs.forEach(function (s, i) {
      var ph = s.photos || [], n = ph.length;
      if (!n || i === 0) return;
      var w = Math.min(1.34, 8.9 / n - .12), hgt = w * 9 / 16, x = -4.8 + (8.9 - n * (w + .12)) / 2;
      ph.forEach(function (url) {
        if (slot >= 20) return;
        var r = [(slot % 4) * 512, 586 + Math.floor(slot / 4) * 288, 512, 288]; slot++;
        pushQuad(i, x, .74, x + w, .74 + hgt, ZB + .17, [r[0] + 2, r[1] + 2, r[2] - 4, r[3] - 4]);
        x += w + .12;
        var im = new Image(); waiting++;
        im.onload = function () { ax.drawImage(im, r[0], r[1], r[2], r[3]); arrived(); };
        im.onerror = arrived;
        im.src = url;
      });
    });
    function uploadAtlas() {
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    yield;
    // The sign: lit faces from the texture, with solid red and white sides behind them. It hangs on the glass of the
    // two upper floors; when a floor is opened it goes dark first, so it is never seen cut in half.
    var signs = [], signSides = null, SIGNPX = 8.6;
    (function () {
      if (N < 3) return;
      var top = parts[N - 1], x0 = -1.98, wide = 4.62, k = wide / SIGN.w, y1 = 8.22, z0 = ZG + .10, z1 = ZG + .235, m = new Mesh();
      var PAD = 30, paint = function (s) {
        ax.beginPath(); s.loops.forEach(function (l) { l.forEach(function (p, i) { if (i) ax.lineTo(p[0], p[1]); else ax.moveTo(p[0], p[1]); }); ax.closePath(); }); ax.fill('evenodd');
      };
      ax.save(); ax.translate(PAD, PAD); ax.scale(SIGNPX, SIGNPX);
      ax.shadowBlur = 34 * AS; ax.globalAlpha = .26;                 // its light on the glass
      SIGN.shapes.forEach(function (s) { ax.fillStyle = ax.shadowColor = s.colour; paint(s); });
      ax.shadowBlur = 0; ax.shadowColor = 'transparent'; ax.globalAlpha = 1;
      SIGN.shapes.forEach(function (s) {
        var side = hex(s.colour).map(function (v) { return v * .50; });
        s.loops.forEach(function (l) {
          l.forEach(function (p, i) {                    // one strip of the side for every bit of the outline
            var q = l[(i + 1) % l.length], dx = q[0] - p[0], dy = p[1] - q[1], g = Math.hypot(dx, dy); if (g < .001) return;
            var ax0 = x0 + p[0] * k, ay0 = y1 - p[1] * k - top.base, bx0 = x0 + q[0] * k, by0 = y1 - q[1] * k - top.base;
            m.quad([ax0, ay0, z1], [bx0, by0, z1], [bx0, by0, z0], [ax0, ay0, z0], [-dy / g, dx / g, 0], side, .16, 0);
          });
        });
        ax.fillStyle = s.colour; paint(s);
      });
      ax.restore();
      signSides = vao(m, SZ);
      var pad = PAD / SIGNPX, w = SIGN.w + pad * 2, h = SIGN.h + pad * 2;
      pushQuad(N - 1, x0 - pad * k, y1 - (SIGN.h + pad) * k - top.base, x0 + (SIGN.w + pad) * k, y1 + pad * k - top.base, z1 + .002, [0, 0, w * SIGNPX, h * SIGNPX]);
      signs.push(vao(atlasQuads[N - 1].splice(-30), [3, 2]));
      uploadAtlas();
    })();
    yield;
    var texVaos = atlasQuads.map(function (q) { return q.length ? vao(q, [3, 2]) : null; });

    var gm = new Mesh(); gm.quad([-90, 0, 90], [90, 0, 90], [90, 0, -90], [-90, 0, -90], [0, 1, 0], [1, 1, 1]);
    var ground = vao(gm, SZ);

    try {
      for (pi = 0; pi < P.length; pi++) {
        for (var tries = 0; later && tries < 300 && !gl.getProgramParameter(made[pi], later.COMPLETION_STATUS_KHR); tries++) yield true;
        made[pi] = ready(made[pi]); yield;
      }
    } catch (err) { if (window.console) console.warn('[3D building]', err.message); return null; }
    pSolid = made[0]; pGlass = made[1]; pTex = made[2]; pBg = made[3]; pGround = made[4]; pBright = made[5]; pBlur = made[6]; pFinal = made[7]; pSky = made[8]; pAa = made[9]; pAo = made[10]; pAoBlur = made[11]; pDepth = made[12];

    /* ---------- render targets ---------- */
    // Full quality belongs to a building that stands (nearly) still. While it moves fast, a graphics card that is not known to be
    // quick draws fewer pixels, so that the movement is smooth; and when it only sways, such a card draws every second picture, with all pixels.
    var weak = lite ? true : null;                              // null: not known yet
    var quality = lite ? .85 : 1, fast = .7, quick = false, sets = {}, uses = 0, cw = 1, ch = 1, pw = 0, ph = 0, fw = 0, fh = 0, rt = null, asp = 1, depthOk = !lite;
    var asked = {};
    function target(w, h, kind) {                        // kind: 'mips' blurred copies, 'plain' 8 bits a colour
      var t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t);
      var deep = hdr && kind !== 'plain', slim = deep && small && !kind;
      gl.texImage2D(gl.TEXTURE_2D, 0, slim ? gl.R11F_G11F_B10F : deep ? gl.RGBA16F : gl.RGBA8, w, h, 0, slim ? gl.RGB : gl.RGBA, slim ? gl.UNSIGNED_INT_10F_11F_11F_REV : deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, kind === 'mips' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      // asked once for every kind: the answer comes only after everything else the graphics card still has to do
      if (hdr && !asked[kind] && (asked[kind] = true) && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { hdr = false; gl.deleteTexture(t); gl.deleteFramebuffer(f); return target(w, h, kind); }
      return { t: t, f: f, w: w, h: h };
    }
    // the sky, painted once
    var sky = (function () {
      var big = !lite && Math.max(window.innerWidth, window.innerHeight) > 900 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
      var s = target(big ? 4096 : 2048, big ? 1024 : 512, 'mips');
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.viewport(0, 0, s.w, s.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.useProgram(pSky.p); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, s.t); gl.generateMipmap(gl.TEXTURE_2D);
      return s;
    })();
    function dropTargets(key) {
      var r = sets[key]; delete sets[key];
      [r.full, r.a4, r.b4, r.a8, r.b8, r.mirror, r.ldr, r.ao, r.ao2].forEach(function (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); });
      if (r.dep) { gl.deleteTexture(r.dep); gl.deleteFramebuffer(r.df); }
      gl.deleteRenderbuffer(r.md); gl.deleteRenderbuffer(r.rc); gl.deleteRenderbuffer(r.rd); gl.deleteFramebuffer(r.ms);
    }
    function buildTargets() {                                   // two sizes are kept, for standing still and for moving: changing between them costs nothing
      var key = pw + 'x' + ph;
      if (sets[key]) { rt = sets[key]; rt.used = ++uses; return; }
      Object.keys(sets).sort(function (a, b) { return sets[b].used - sets[a].used; }).slice(1).forEach(dropTargets);
      var q = function (n) { return [Math.max(2, Math.round(pw / n)), Math.max(2, Math.round(ph / n))]; };
      rt = sets[key] = { full: target(pw, ph), ldr: target(pw, ph, 'plain'), used: ++uses };
      var half = q(2);
      // depth of the picture, for the contact shadows: they are half the size, so it is too
      rt.dep = pAo ? gl.createTexture() : null;
      if (pAo) {
        gl.bindTexture(gl.TEXTURE_2D, rt.dep);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, half[0], half[1], 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); });
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE); });
        rt.df = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.df); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, rt.dep, 0);
        gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        if (!asked.depth && (asked.depth = true) && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) depthOk = false;
      }
      var soft = pAo ? half : [2, 2]; rt.ao = target(soft[0], soft[1], 'deep'); rt.ao2 = target(soft[0], soft[1], 'deep');
      rt.mirror = target(half[0], half[1], 'mips'); rt.md = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.mirror.f); gl.bindRenderbuffer(gl.RENDERBUFFER, rt.md); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, half[0], half[1]);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rt.md);
      var a = q(4), b = q(12);
      rt.a4 = target(a[0], a[1]); rt.b4 = target(a[0], a[1]); rt.a8 = target(b[0], b[1]); rt.b8 = target(b[0], b[1]);
      var samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), fmt = hdr ? (small ? gl.R11F_G11F_B10F : gl.RGBA16F) : gl.RGBA8;
      rt.ms = gl.createFramebuffer(); rt.rc = gl.createRenderbuffer(); rt.rd = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rt.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, pw, ph);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rt.rc);
      gl.bindRenderbuffer(gl.RENDERBUFFER, rt.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, pw, ph);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rt.rd);
    }
    function resize() {
      cw = canvas.clientWidth || 1; ch = canvas.clientHeight || 1; asp = cw / ch;
      var dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 1.75), W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(ch * dpr));
      // The canvas always has all its pixels. The scene is drawn with fewer on 4K screens and weak graphics cards, then sharpened.
      var part = Math.min(1, Math.sqrt(2.4e6 / (W * H))) * (quick ? Math.min(quality, fast) : quality), w = Math.max(2, Math.round(W * part)), h = Math.max(2, Math.round(H * part));
      if (W !== fw || H !== fh) { fw = canvas.width = W; fh = canvas.height = H; Object.keys(sets).forEach(dropTargets); pw = ph = 0; }
      if (w === pw && h === ph) return;
      pw = w; ph = h;
      buildTargets(); fresh = 2;
    }

    /* ---------- state ---------- */
    var running = false, last = 0, clock = 0, frames = 0, slow = 0, late = 0, signOn = 0, mirror = true, turn = false, fresh = 8, stood = 0, rush = 0, tried = 0, tick = 100;      // tick: the time from one picture of this screen to the next
    var drag = null;                                            // finger or mouse that is turning the building
    var listeners = {}, hot = -1, opened = -1, openT = 0, openDone = null, openDur = 1.35;
    var intro = opt.still ? 1 : 0;
    var orbit = { yaw: opt.yaw == null ? 18 : opt.yaw, dy: 0, dp: 0, back: 0 };
    var cam = { VP: null, eye: [0, 0, 1], open: 0 };
    var acc = hex(opt.accent || '#2076ee');
    var stage = { x: .5, y: .5, w: .4, h: .8 };                 // where the building stands on the canvas (0..1)

    function layout() {                                         // each floor's target position
      var gap = opt.still ? 0 : .5 * (1 - smooth(intro * 1.9 - .9));           // the storeys close up: no gaps in the finished building
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], y = p.base + gap * i, z = 0;
        p.drop = opt.still ? 0 : Math.pow(1 - smooth(intro * 1.9 - i * .15), 2) * 9;
        if (opened >= 0) {
          var k = smooth(openT * 1.25);
          if (i > opened) y += 3.3 * k;
          if (i === opened && i > 0) z = 3.6 * k;                              // the lobby stays, the building lifts off it
        }
        p.ty = y; p.tz = z;
      }
    }
    function camera() {
      var open = opened >= 0 ? smooth(openT) : 0, p = opened >= 0 ? parts[opened] : null;
      var sway = opt.still ? 0 : Math.sin(clock * .16) * 5;
      var yaw = (orbit.yaw + orbit.dy + sway * (1 - open)) * Math.PI / 180;
      // Close to the building with a wide lens, like the picture; small places on the screen get a longer lens.
      var high = 12.3, f = Math.min(high / 16.2 * .001 + 2 * stage.h * 16.4 / (high + .9), 2 * stage.w * asp * 16.0 / 12.6), dist = 20;
      if (f < 1.25) { dist = 4 + 16 * 1.25 / f; f = 1.25; }
      var cx = .1, cy = 5.9, cz = 1.0;
      var pit = Math.asin(clamp((3.9 - cy) / dist, -1, 1)) + orbit.dp * Math.PI / 180;
      if (p) {
        var od = Math.max(9.2 * f / asp, 5.6 * f) + 4.5;
        dist = lerp(dist, od, open); pit = lerp(pit, 27 * Math.PI / 180, open);
        cx = lerp(cx, 0, open); cy = lerp(cy, p.ty + .5, open); cz = lerp(cz, opened ? 3.2 : 1.6, open);
      }
      var e = [cx + Math.sin(yaw) * Math.cos(pit) * dist, Math.max(1.2, cy + Math.sin(pit) * dist), cz + Math.cos(yaw) * Math.cos(pit) * dist];
      // Near eye level the camera looks straight ahead, so upright lines stay upright, as in architecture pictures.
      var level = 1 - smooth((pit * 180 / Math.PI - 2) / 20);
      var V = lookAt(e, [cx, lerp(cy, e[1], level), cz]);
      var vy = V[1] * cx + V[5] * cy + V[9] * cz + V[13], vz = V[2] * cx + V[6] * cy + V[10] * cz + V[14];
      var sx = lerp(stage.x * 2 - 1, 0, open * open), sy = lerp(1 - stage.y * 2, -.05, open) + vy * f / vz;
      cam.VP = mul(perspective(f, asp, sx, sy, .5, 300), V);
      cam.eye = e; cam.open = open; cam.V = V; cam.lens = [f / asp, f, sx, sy];
      cam.yaw = (orbit.yaw + orbit.dy) % 360;
    }
    function project(p, raw) {
      var m = cam.VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      var x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
      return raw ? [x * .5 + .5, .5 - y * .5] : [(x * .5 + .5) * cw, (.5 - y * .5) * ch, w];
    }

    /* ---------- drawing ---------- */
    var solids = [];                                            // what drawFloors(1) has drawn
    function drawFloors(mir) {                                // solids, sky behind them, then everything see-through
      var i, p, u = pSolid.u;
      gl.useProgram(pSolid.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform3fv(u.eye, cam.eye); gl.uniform1f(u.mir, mir); gl.uniform3fv(u.acc, acc); bind(3, sky.t, u.sky);
      gl.frontFace(mir < 0 ? gl.CW : gl.CCW);
      gl.enable(gl.CULL_FACE);
      var all = parts.concat(around).filter(function (q) { return !(q.side && q.y < -5); });
      if (mir > 0) solids = all;
      if (mir > 0 && pDepth) {                                  // depth first, so that hidden walls are never painted
        var w = pDepth.u; gl.useProgram(pDepth.p); gl.uniformMatrix4fv(w.VP, false, cam.VP); gl.uniform1f(w.mir, mir); gl.colorMask(false, false, false, false);
        for (i = 0; i < all.length; i++) { p = all[i]; gl.uniform3f(w.T, p.x, p.y, p.z); gl.bindVertexArray(p.m.a); gl.drawArrays(gl.TRIANGLES, 0, p.m.n); }
        gl.colorMask(true, true, true, true); gl.useProgram(pSolid.p); gl.depthFunc(gl.LEQUAL);
      }
      for (i = 0; i < all.length; i++) {
        p = all[i];
        gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.lit, p.litNow); gl.uniform1f(u.hot, p.hot); gl.uniform1f(u.H, p.h);
        gl.bindVertexArray(p.m.a); gl.drawArrays(gl.TRIANGLES, 0, p.m.n);
      }
      gl.depthFunc(gl.LESS);
      if (signSides && signOn > .5) {
        p = parts[N - 1]; gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.lit, 1); gl.uniform1f(u.hot, 0); gl.uniform1f(u.H, 100);
        gl.bindVertexArray(signSides.a); gl.drawArrays(gl.TRIANGLES, 0, signSides.n);
      }
      gl.disable(gl.CULL_FACE);
      if (mir > 0) { drawGround(); backdrop(); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      // pictures on the back walls first, then the glass in front of them, then the signs
      drawTex(mir, false);
      u = pGlass.u; gl.useProgram(pGlass.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform3fv(u.eye, cam.eye); gl.uniform1f(u.mir, mir); gl.uniform3fv(u.acc, acc); bind(3, sky.t, u.sky);
      for (i = 0; i < parts.length; i++) {
        p = parts[i]; if (!p.g) continue;
        gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.lit, p.litNow); gl.uniform1f(u.hot, p.hot); gl.uniform1f(u.H, p.h);
        gl.bindVertexArray(p.g.a); gl.drawArrays(gl.TRIANGLES, 0, p.g.n);
      }
      drawTex(mir, true);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.frontFace(gl.CCW);
    }
    // How far away everything is, drawn once more in a small picture. (Taking it out of the big one is six times as much work for the graphics card)
    function depthPicture() {
      var u = pDepth.u, put = function (v, p) { gl.uniform3f(u.T, p.x, p.y, p.z); gl.bindVertexArray(v.a); gl.drawArrays(gl.TRIANGLES, 0, v.n); };
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.df); gl.viewport(0, 0, rt.ao.w, rt.ao.h);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
      gl.useProgram(pDepth.p); gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform1f(u.mir, 1);
      solids.forEach(function (p) { put(p.m, p); });
      gl.disable(gl.CULL_FACE); put(ground, { x: 0, y: 0, z: 0 }); gl.disable(gl.DEPTH_TEST);
    }
    function drawGround() {
      var u = pGround.u; gl.useProgram(pGround.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform3f(u.T, 0, 0, 0); gl.uniform1f(u.mir, 1); gl.uniform1f(u.refl, mirror ? 1 : 0);
      gl.uniform3fv(u.eye, cam.eye); gl.uniform2f(u.res, pw, ph); bind(3, sky.t, u.sky); bind(4, rt.mirror.t, u.mirror);
      gl.bindVertexArray(ground.a); gl.drawArrays(gl.TRIANGLES, 0, ground.n);
    }
    function backdrop() {                                       // only where nothing else was drawn
      var u = pBg.u, V = cam.V;
      gl.useProgram(pBg.p); gl.depthFunc(gl.LEQUAL); bind(3, sky.t, u.sky);
      gl.uniform3f(u.cx, V[0], V[4], V[8]); gl.uniform3f(u.cy, V[1], V[5], V[9]); gl.uniform3f(u.cz, -V[2], -V[6], -V[10]); gl.uniform4fv(u.lens, cam.lens);
      gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    }
    function drawTex(mir, sign) {
      var u = pTex.u, p; gl.useProgram(pTex.p);
      gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniform1f(u.mir, mir); gl.uniform1f(u.fade, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(u.tex, 0);
      if (sign) signs.forEach(function (v) {
        if (signOn < .01) return;
        p = parts[N - 1]; gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.gain, .20 + .86 * signOn); gl.uniform1f(u.fade, clamp(signOn * 2, 0, 1));
        gl.bindVertexArray(v.a); gl.drawArrays(gl.TRIANGLES, 0, v.n);
      });
      else texVaos.forEach(function (v, i) {
        if (!v) return;
        p = parts[i]; gl.uniform3f(u.T, p.x, p.y, p.z); gl.uniform1f(u.gain, .95 * p.litNow);
        gl.bindVertexArray(v.a); gl.drawArrays(gl.TRIANGLES, 0, v.n);
      });
    }
    function pass(prog, dst, set) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
      gl.viewport(0, 0, dst ? dst.w : fw, dst ? dst.h : fh);
      gl.useProgram(prog.p); set(prog.u);
      gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function bind(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }

    function render() {
      var shade = depthOk && quality > .6; mirror = quality > .6;
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
      // While the building only sways, or when the graphics card needs all its time for a movement, the mirror picture and the soft shadows take turns: one in every frame
      var calm = !fresh && (quick || (intro >= 1 && opened < 0 && !drag)), odd = (turn = !turn); if (intro >= 1 || quick) fresh = Math.max(0, fresh - 1);
      if (mirror && (odd || !calm)) {                           // the scene upside down, for the damp ground
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.mirror.f); gl.viewport(0, 0, rt.mirror.w, rt.mirror.h);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
        drawFloors(-1);
        gl.bindTexture(gl.TEXTURE_2D, rt.mirror.t); gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms); gl.viewport(0, 0, pw, ph);
      gl.clearColor(.004, .008, .02, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      drawFloors(1);
      gl.disable(gl.DEPTH_TEST);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.full.f);
      gl.blitFramebuffer(0, 0, pw, ph, 0, 0, pw, ph, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      if (shade && (!odd || !calm)) {
        depthPicture();
        pass(pAo, rt.ao, function (u) { bind(5, rt.dep, u.dep); gl.uniform4fv(u.lens, cam.lens); gl.uniform2f(u.px, 1 / rt.ao.w, 1 / rt.ao.h); });
        pass(pAoBlur, rt.ao2, function (u) { bind(0, rt.ao.t, u.tex); gl.uniform2f(u.px, 1 / rt.ao.w, 1 / rt.ao.h); });
      }
      pass(pBright, rt.a4, function (u) { bind(0, rt.full.t, u.tex); });
      [[rt.a4, rt.b4], [rt.a8, rt.b8]].forEach(function (pr, k) {
        if (k) pass(pBlur, pr[0], function (u) { bind(0, rt.a4.t, u.tex); gl.uniform2f(u.dir, 1 / rt.a4.w, 0); });
        for (var r = 0; r < 2; r++) {
          pass(pBlur, pr[1], function (u) { bind(0, pr[0].t, u.tex); gl.uniform2f(u.dir, (r + 1) / pr[0].w, 0); });
          pass(pBlur, pr[0], function (u) { bind(0, pr[1].t, u.tex); gl.uniform2f(u.dir, 0, (r + 1) / pr[0].h); });
        }
      });
      pass(pFinal, rt.ldr, function (u) { bind(5, rt.ao2.t, u.ao); gl.uniform1f(u.shade, shade ? .9 : 0); bind(0, rt.full.t, u.tex); bind(1, rt.a4.t, u.b1); bind(2, rt.a8.t, u.b2); gl.uniform1f(u.bloom, 1); gl.uniform1f(u.veil, opt.veil === false ? 0 : 1 - .85 * cam.open); gl.uniform4f(u.stg, stage.x, stage.y, stage.w, stage.h); gl.uniform2f(u.vw, 1, stage.w > .7 ? 1.15 : .45); });
      pass(pAa, null, function (u) { bind(0, rt.ldr.t, u.tex); gl.uniform2f(u.px, 1 / pw, 1 / ph); gl.uniform1f(u.crisp, pw < fw * .98 ? .55 : .18); });
    }

    /* ---------- loop ---------- */
    function frame(t) {
      if (!running) return;
      var going = intro < 1 || opened >= 0 || !!drag || (last - orbit.back < 400 && orbit.back > 0) || (Math.abs(orbit.dy) > 1 && t - orbit.back > 5000);
      if (quick !== (going && weak !== false)) {
        quick = !quick; resize();
        if (!quick && rush > 27 && fast > .55) { fast = .55; quick = true; resize(); quick = false; resize(); }      // that was not smooth: still fewer pixels the next time, made ready now
        frames = slow = rush = 0;
      }
      if (weak && !going && !fresh && t - last < (lite ? 30 : 25)) { requestAnimationFrame(frame); return; }
      if (stood > .15 && opened >= 0 && !fresh) { last = t; requestAnimationFrame(frame); return; }        // the opened floor stands still until its first photo is ready
      var dt = clamp((t - last) / 1000 || .016, 0, .05), real = t - last; last = t;
      clock += dt; stood = opened >= 0 && openT >= 1 ? stood + dt : 0;
      if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
      if (opened >= 0 && openT < 1) openT = Math.min(1, openT + dt / openDur);
      if (!drag && (orbit.dy || orbit.dp) && t - orbit.back > 5000) { orbit.dy *= Math.exp(-dt * 1.2); orbit.dp *= Math.exp(-dt * 1.2); }
      layout();
      signOn = opened >= 0 ? Math.max(0, signOn - dt * 4) : lerp(signOn, clamp(intro * 2.2 - 1.2, 0, 1), 1 - Math.exp(-dt * 5));
      var k = 1 - Math.exp(-dt * 7);
      parts.forEach(function (p, i) {
        p.y = opened >= 0 || p.drop <= .01 ? lerp(p.y, p.ty, opened >= 0 ? 1 - Math.exp(-dt * 12) : k) : p.ty + p.drop;
        if (p.drop > .01) p.y = p.ty + p.drop;
        p.z = lerp(p.z, p.tz, opened >= 0 ? 1 - Math.exp(-dt * 12) : k);
        var on = clamp(intro * 2.6 - 1.3 - i * .09, 0, 1), focus = i === hot || i === opened;
        p.litNow = lerp(p.litNow, on * (focus ? Math.max(p.lit, .80) * 1.15 : p.lit), k);
        p.hot = lerp(p.hot, focus && i < N ? (opened >= 0 ? .15 : 1) : 0, k);
      });
      camera();
      around.forEach(function (w) {
        w.litNow = lerp(w.litNow, clamp(intro * 2, 0, 1), k);
        if (!w.side) return;
        var a = ((cam.yaw + 540) % 360 - 180) * w.side, hide = a > 48 && a < 172;
        w.y = lerp(w.y, hide ? -5.5 : 0, 1 - Math.exp(-dt * 4));
      });
      render();
      fire('frame');
      if (opened >= 0 && openT >= 1 && openDone) { var d = openDone; openDone = null; d(); }
      late = real > 120 ? late + 1 : 0;                         // one hiccup does not count
      if (real > 5) tick = Math.min(tick + .02, real);
      if (real > 0 && (real < 120 || late > 6)) {
        if (going) { if (!stood) rush = lerp(rush || real, real, .06); }
        else {
          slow = lerp(slow || real, real, .05); frames++;
          if (weak === null) {                                  // the first moments of standing still show what this graphics card can do
            if (frames > 50) { weak = slow > Math.max(18.5, tick * 1.15); frames = slow = 0; }
          } else if (!weak) {
            if (frames > 90 && slow > Math.max(19.5, tick * 1.2)) { weak = true; frames = slow = 0; }
          } else if (frames > (lite ? 45 : 60) && slow > (lite ? 42 : 40) && quality > .55) { quality = quality > .9 ? .85 : quality > .8 ? .7 : .55; frames = slow = 0; resize(); }
          else if (!lite && frames > 300 && slow < 35 && tried < 2) { tried++; weak = null; quality = 1; frames = slow = 0; resize(); }      // perhaps the computer was only busy with something else
        }
      }
      requestAnimationFrame(frame);
    }
    function fire(n, a) { (listeners[n] || []).forEach(function (fn) { fn(a); }); }

    /* ---------- touch: drag turns the building, a tap picks a floor ---------- */
    function pick(x, y) {
      var best = -1, bd = 1e9;
      for (var i = 0; i < N; i++) {
        var p = parts[i], pts = [];
        [XL, XR].forEach(function (a) { [0, p.h].forEach(function (b) { [ZB, ZF].forEach(function (c) { pts.push(project([a + p.x, b + p.y, c + p.z])); }); }); });
        var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
        var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), mid = (Math.min.apply(0, ys) + Math.max.apply(0, ys)) / 2;
        if (x < x0 - 10 || x > x1 + 10 || y < Math.min.apply(0, ys) || y > Math.max.apply(0, ys)) continue;
        var d = Math.abs(y - mid); if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    function local(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    canvas.addEventListener('pointerdown', function (e) {
      if (opened >= 0) return;
      drag = { x: e.clientX, y: e.clientY, dy: orbit.dy, dp: orbit.dp, far: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) { if (e.pointerType === 'mouse' && opened < 0) { var q = local(e), i = pick(q[0], q[1]); canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'; fire('hover', i); } return; }
      var mx = e.clientX - drag.x, my = e.clientY - drag.y;
      drag.far = Math.max(drag.far, Math.abs(mx) + Math.abs(my));
      orbit.dy = drag.dy - mx * .32; orbit.dp = clamp(drag.dp + my * .16, -3, 50);
      if (drag.far > 10) fire('turn');
    });
    function up(e) {
      if (!drag) return;
      var tap = drag.far < 10 && e.type === 'pointerup'; drag = null; orbit.back = last;
      if (tap) { var q = local(e), i = pick(q[0], q[1]); if (i >= 0) fire('pick', i); }
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', function () { if (!drag) fire('hover', -1); });

    var api = {
      on: function (n, fn) { (listeners[n] = listeners[n] || []).push(fn); return api; },
      start: function () { if (running) return; running = true; resize(); last = performance.now(); requestAnimationFrame(frame); },
      stop: function () { running = false; },
      resize: resize,
      setStage: function (s) { stage = s; resize(); },
      highlight: function (i) { hot = i; },
      open: function (i, done) { if (opened >= 0) return; opened = i; openT = 0; openDone = done; hot = -1; intro = 1; },
      reset: function () { opened = -1; openT = 0; openDone = null; hot = -1; orbit.dy = orbit.dp = 0; fresh = 8; },
      // right-most point of a floor on the screen, for the line to its button
      anchor: function (i, side) {
        var p = parts[i], best = null;
        if (!cam.VP) return null;
        [[XL, ZC], [XR, ZS + .16], [XR, ZB], [XL, ZB]].forEach(function (c) {
          var q = project([c[0] + p.x, p.y + p.h * .5, c[1] + p.z]);
          if (!best || (side < 0 ? q[0] < best[0] : q[0] > best[0])) best = q;
        });
        return best;
      },
      ready: function () { return intro >= .55; },
      info: function () { return { quality: quality, ms: slow, hdr: hdr, size: [pw, ph], canvas: [fw, fh], shade: !!depthOk, weak: weak, moving: fast }; }
    };
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); running = false; fire('lost'); });
    return api;
  }

  window.Building3D = { create: create, build: build };
})();

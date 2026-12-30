/* Ink League: the match itself (physics, rules, bots). No drawing in here, so it also runs in Node.
   Units are about half a metre. +Y is up. Blue (team 0) attacks +Z, pink (team 1) attacks -Z. */
(function (root) {
'use strict';
var THREE = root.THREE || require('./three.min.js');
var V = THREE.Vector3, Q = THREE.Quaternion;

/* ---------- arena: a rounded box with a smaller rounded box (the goal) stuck through each end ---------- */
var A = { HX: 30, HY: 9, HZ: 42, R: 5, GX: 8, GH: 6.5, GD: 6, GR: 1.8, GIN: 7 };
var G = 13, BR = 1.5, RIDE = 0.62, DRIVE = 16, CARMAX = 27, FAST = 24, BALLMAX = 46, STEP = 1 / 120;

var h1 = { d: 0, x: 0, y: 0, z: 0 }, h2 = { d: 0, x: 0, y: 0, z: 0 };
function rbox(px, py, pz, hx, hy, hz, r, o) {
  var qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r), qz = Math.abs(pz) - (hz - r);
  var ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0), len = Math.sqrt(ax * ax + ay * ay + az * az);
  var sx = px < 0 ? 1 : -1, sy = py < 0 ? 1 : -1, sz = pz < 0 ? 1 : -1;
  if (len > 0) { o.d = len - r; o.x = sx * ax / len; o.y = sy * ay / len; o.z = sz * az / len; }
  else {
    var m = Math.max(qx, qy, qz); o.d = m - r; o.x = o.y = o.z = 0;
    if (m === qy) o.y = sy; else if (m === qx) o.x = sx; else o.z = sz;
  }
  return o;
}
/* clearance to the nearest surface, and the direction pointing away from it */
var hit = { s: 0, n: new V() };
function arena(p) {
  rbox(p.x, p.y - A.HY, p.z, A.HX, A.HY, A.HZ, A.R, h1);
  var o = h1;
  if (Math.abs(p.z) > A.HZ - A.GIN - 2) {
    var c = (A.GD - A.GIN) / 2 + A.HZ;
    rbox(p.x, p.y - A.GH / 2, p.z - (p.z < 0 ? -c : c), A.GX, A.GH / 2, (A.GD + A.GIN) / 2, A.GR, h2);
    if (h2.d < h1.d) o = h2;
  }
  hit.s = -o.d; hit.n.set(o.x, o.y, o.z);
  return hit;
}

/* ---------- ball ---------- */
var t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), q1 = new Q(), X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
function stepBall(b, dt) {
  b.v.y -= 11 * dt;
  b.v.multiplyScalar(1 - 0.035 * dt);
  if (b.v.length() > BALLMAX) b.v.setLength(BALLMAX);
  b.p.addScaledVector(b.v, dt);
  var h = arena(b.p), bump = 0;
  if (h.s < BR) {
    var n = h.n, vn = b.v.dot(n);
    b.p.addScaledVector(n, BR - h.s);
    if (vn < 0) {
      bump = -vn;
      b.v.addScaledVector(n, -vn * (vn < -1.2 ? 1.62 : 1));
      if (b.w) {
        /* surface friction trades slide for spin */
        t1.crossVectors(b.w, n).multiplyScalar(-BR).add(b.v); t1.addScaledVector(n, -t1.dot(n));
        var k = Math.min(0.28, 0.04 + bump * 0.02);
        b.v.addScaledVector(t1, -k);
        b.w.add(t2.crossVectors(n, t1).multiplyScalar(k * 1.8 / BR));
      }
    }
    b.v.multiplyScalar(1 - 0.12 * dt);
  }
  if (b.w) {
    var w = b.w.length(); if (w > 14) { b.w.setLength(14); w = 14; }
    if (w > 1e-4) b.q.premultiply(q1.setFromAxisAngle(t1.copy(b.w).divideScalar(w), w * dt)).normalize();
  }
  return bump;
}

/* ---------- cars ---------- */
function newCtl() { return { thr: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, drift: false }; }
function Car(team, slot, human) {
  this.team = team; this.slot = slot; this.human = human;      /* human: -1 for a bot, else player number */
  this.p = new V(); this.v = new V(); this.w = new V(); this.q = new Q();
  this.f = new V(0, 0, 1); this.u = new V(0, 1, 0); this.l = new V(1, 0, 0);
  this.c = newCtl(); this.goals = 0; this.touches = 0; this.demos = 0; this.saves = 0;
  this.ai = { stuck: 0, rev: 0, hold: 0, wait: 0, flick: 0, skew: 0, t: 0 };
  this.reset();
}
Car.prototype.reset = function () {
  this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.boost = 34; this.ground = true; this.jumped = false; this.dbl = false;
  this.airT = 0; this.jt = 9; this.lock = 0; this.dodge = 0; this.pj = false; this.dead = 0; this.boosting = false; this.touchCd = 0; this.steerV = 0; this.lastN = Y.clone(); this.spin = 0;
};
Car.prototype.axes = function () {
  this.f.set(0, 0, 1).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); this.l.set(1, 0, 0).applyQuaternion(this.q);
};
Car.prototype.face = function (dir) { this.q.setFromAxisAngle(Y, Math.atan2(dir.x, dir.z)); this.axes(); };
function lean(c, n, k) { /* turn the car's roof towards n */
  q1.setFromUnitVectors(c.u, n); t1.set(q1.x, q1.y, q1.z);
  var a = 2 * Math.atan2(t1.length(), q1.w);
  if (a > 1e-4) { t1.normalize(); c.q.premultiply(q1.setFromAxisAngle(t1, a * k)).normalize(); c.axes(); }
}

function Match(o) {
  this.opt = o; this.free = !!o.free; this.skill = o.skill; this.score = [0, 0]; this.clock = o.minutes * 60; this.ot = false;
  this.ball = { p: new V(), v: new V(), w: new V(), q: new Q() };
  this.cars = []; this.pads = []; this.ev = []; this.path = []; this.tick = 0; this.last = [null, null]; this.state = 'count'; this.t = 3; this.winner = -1;
  var hs = o.humans, i, t, n = o.free ? 1 : o.size;
  /* humans: list of teams, one entry per local player */
  for (t = 0; t < (o.free ? 1 : 2); t++) {
    var mine = []; for (i = 0; i < hs.length; i++) if (hs[i] === t) mine.push(i);
    for (i = 0; i < Math.max(n, mine.length); i++) this.cars.push(new Car(t, i, i < mine.length ? mine[i] : -1));
  }
  var big = [[25, 0], [-25, 0], [22, 33], [-22, 33], [22, -33], [-22, -33]];
  var small = [[0, 9], [0, 20], [0, 32], [11, 12], [-11, 12], [13, 25], [-13, 25], [24, 16], [-24, 16]];
  var self = this;
  big.forEach(function (b) { self.pads.push({ x: b[0], z: b[1], big: true, t: 0 }); });
  small.forEach(function (b) { [1, -1].forEach(function (s) { self.pads.push({ x: b[0], z: b[1] * s, big: false, t: 0 }); }); });
  this.kickoff();
}
var SPOTS = [[0, 34], [15, 26], [-15, 26]];
Match.prototype.kickoff = function () {
  var b = this.ball; b.p.set(0, BR, 0); b.v.set(0, 0, 0); b.w.set(0, 0, 0);
  var r = Math.floor(Math.random() * 3), cars = this.cars;
  cars.forEach(function (c) {
    var s = c.team ? 1 : -1, sp = SPOTS[(c.slot + r) % 3];
    c.reset(); c.p.set(sp[0] * s, RIDE, sp[1] * s); c.face(t1.set(-c.p.x, 0, -c.p.z)); c.ai.wait = Math.random() * 0.25; c.ai.stuck = c.ai.rev = 0;
  });
  this.pads.forEach(function (p) { p.t = 0; });
  this.last = [null, null]; this.state = 'count'; this.t = this.free ? 0.01 : 3; this.beep = 4;
};
Match.prototype.emit = function (k, a, b, c) { this.ev.push({ k: k, a: a, b: b, c: c }); };

Match.prototype.step = function () {
  var dt = STEP, i, j, c, cars = this.cars, b = this.ball;
  this.tick++;
  if (this.state === 'over') return;
  if (this.state === 'count') {
    this.t -= dt; var s = Math.ceil(this.t);
    if (s !== this.beep && !this.free) { this.beep = s; this.emit('count', s); }
    if (this.t <= 0) this.state = 'play';
    return;
  }
  if (this.state === 'goal') this.t -= dt;
  if (this.tick % 6 === 0) this.predict();
  for (i = 0; i < cars.length; i++) {
    c = cars[i];
    if (c.dead > 0) { c.dead -= dt; if (c.dead <= 0) this.respawn(c); continue; }
    if (c.human < 0) think(this, c, dt);
    this.stepCar(c, dt);
  }
  for (i = 0; i < cars.length; i++) for (j = i + 1; j < cars.length; j++) this.bump(cars[i], cars[j]);
  if (this.state === 'play') {
    for (i = 0; i < cars.length; i++) if (cars[i].dead <= 0) this.hitBall(cars[i], dt);
    var k = stepBall(b, dt); if (k > 3) this.emit('bounce', k);
    for (i = 0; i < this.pads.length; i++) {
      var pd = this.pads[i];
      if (pd.t > 0) { pd.t -= dt; continue; }
      var rr = pd.big ? 2.6 : 1.7;
      for (j = 0; j < cars.length; j++) {
        c = cars[j];
        if (c.dead <= 0 && c.boost < 100 && c.p.y < 2.4 && (c.p.x - pd.x) * (c.p.x - pd.x) + (c.p.z - pd.z) * (c.p.z - pd.z) < rr * rr) {
          c.boost = Math.min(100, c.boost + (pd.big ? 100 : 14)); pd.t = pd.big ? 9 : 4; this.emit('pad', c, pd); break;
        }
      }
    }
    if (Math.abs(b.p.z) > A.HZ + BR) return this.goal(b.p.z > 0 ? 0 : 1);
    if (!this.free) {
      if (this.ot) this.clock += dt;
      else if (this.clock > 0) { var was = Math.ceil(this.clock); this.clock = Math.max(0, this.clock - dt); if (Math.ceil(this.clock) < was && was <= 11 && was > 1) this.emit('tick'); }
      else if (b.p.y < BR + 0.08) { /* like the real thing, play goes on until the ball lands */
        if (this.score[0] === this.score[1]) { this.ot = true; this.emit('ot'); this.kickoff(); }
        else { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.state = 'over'; this.emit('over'); }
      }
    }
  }
};
Match.prototype.goal = function (team) {
  var c = this.last[team], b = this.ball;
  this.score[team]++; if (c) c.goals++;
  this.state = 'goal'; this.t = 1.6;
  this.emit('goal', team, c, b.v.length());
  this.cars.forEach(function (k) { /* ink blast */
    t1.subVectors(k.p, b.p); var d = t1.length(); if (d < 26) { t1.y += 3; k.v.addScaledVector(t1.normalize(), (26 - d) * 0.9); k.ground = false; k.lock = 0.3; k.w.set(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3); }
  });
};
/* called by the front end once the celebration and replay are done */
Match.prototype.afterGoal = function () {
  if (this.ot) { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.state = 'over'; this.emit('over'); }
  else if (!this.free && this.clock <= 0 && this.score[0] !== this.score[1]) { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.state = 'over'; this.emit('over'); }
  else { if (!this.free && this.clock <= 0) { this.ot = true; this.emit('ot'); } this.kickoff(); }
};
Match.prototype.respawn = function (c) {
  var s = c.team ? 1 : -1; c.reset(); c.p.set((c.slot - 1) * 9, RIDE, 38 * s * 0.9); c.face(t1.set(0, 0, -s));
};

Match.prototype.stepCar = function (c, dt) {
  var k = c.c, v = c.v, n, h, i, press = k.jump && !c.pj; c.pj = k.jump;
  c.lock -= dt; c.touchCd -= dt; c.axes();
  /* after a flip, ignore the stick until it's let go, so holding forward doesn't keep tumbling */
  if (c.flipHeld && Math.abs(k.pitch) < 0.25 && Math.abs(k.steer) < 0.25) c.flipHeld = false;
  h = arena(c.p); n = t5.copy(h.n);
  var on = c.lock <= 0 && h.s < RIDE + (c.ground ? 0.35 : 0.12) && c.u.dot(n) > 0.6 && (c.dodge <= 0 || c.dodge < 0.25);
  if (on && !c.ground && v.dot(n) < -5) this.emit('land', c, -v.dot(n));
  var was = c.ground; c.ground = on;
  var canBoost = k.boost && c.boost > 0; c.boosting = canBoost;
  if (canBoost && !this.free) c.boost = Math.max(0, c.boost - 30 * dt);
  if (this.free) c.boost = 100;

  if (on) {
    c.jumped = c.dbl = c.flipHeld = false; c.airT = 0; c.dodge = 0;
    var sp0 = v.length(), vn = v.dot(n);
    v.addScaledVector(n, -vn);
    if (was && vn < 0) { var sp1 = v.length(); if (sp1 > sp0 * 0.8 && sp1 > 0.1) v.multiplyScalar(sp0 / sp1); } /* keep speed through the curves */
    c.p.addScaledVector(n, (RIDE - h.s) * Math.min(1, 25 * dt));
    lean(c, n, 1 - Math.exp(-(was ? 22 : 10) * dt));
    var fv = v.dot(c.f), rv = v.dot(c.l), a = 0, max = DRIVE;
    if (k.thr) {
      if (fv * k.thr < -0.5) a = k.thr * 38;
      else if (Math.abs(fv) < max * Math.abs(k.thr)) a = k.thr * 20 * (1.05 - Math.abs(fv) / max);
      else a = -Math.sign(fv) * 3;
    } else if (!canBoost) a = -Math.max(-1, Math.min(1, fv)) * 6;
    if (canBoost) a = Math.max(a, 0) + 13;
    var f0 = fv; fv += a * dt;
    if (fv > CARMAX) fv = Math.max(CARMAX, f0 - 8 * dt);
    c.steerV += (k.steer - c.steerV) * Math.min(1, 14 * dt);
    var rad = 2.6 + Math.abs(fv) * 0.33, yaw = -c.steerV * fv / rad;
    if (k.drift) yaw *= 1.65;
    var grip = k.drift ? 2.2 : 13;
    var nr = rv * Math.exp(-grip * dt);
    v.set(0, 0, 0).addScaledVector(c.f, fv).addScaledVector(c.l, nr);
    /* gravity along the slope */
    t1.set(0, -G, 0); t1.addScaledVector(n, -t1.dot(n)); v.addScaledVector(t1, dt * 0.55);
    c.w.copy(n).multiplyScalar(yaw);
    c.q.premultiply(q1.setFromAxisAngle(n, yaw * dt)).normalize();
    c.spin = fv;
    if (n.y < 0.3 && v.length() < 5) { c.lock = 0.35; v.addScaledVector(n, 2.2); c.ground = false; }
    if (press) { v.addScaledVector(n, 6.8); c.jumped = true; c.jt = 0; c.lock = 0.14; c.ground = false; this.emit('jump', c); }
  } else {
    c.airT += dt; c.jt += dt; c.steerV *= 0.95;
    v.y -= G * dt;
    if (c.jumped && !c.dbl && k.jump && c.jt < 0.2) v.addScaledVector(c.u, 19 * dt);
    if (canBoost) { v.addScaledVector(c.f, 21 * dt); }
    else if (k.thr) v.addScaledVector(c.f, k.thr * 1.2 * dt);
    if (press && !c.dbl && c.airT < 1.6) {
      c.dbl = true; var m = Math.sqrt(k.pitch * k.pitch + k.steer * k.steer);
      if (m > 0.35) {
        t1.set(c.f.x, 0, c.f.z).normalize(); t2.set(-t1.z, 0, t1.x);
        t3.copy(t1).multiplyScalar(k.pitch / m).addScaledVector(t2, k.steer / m);
        v.addScaledVector(t3, 9); if (v.y < 0) v.y *= 0.4;
        c.dodge = 0.6; c.flipHeld = true; c.w.crossVectors(Y, t3).multiplyScalar(Math.PI * 2 / 0.6); this.emit('dodge', c);
      } else { v.addScaledVector(Y, 7.2); this.emit('jump', c); }
    }
    if (c.dodge > 0) { c.dodge -= dt; if (v.y < 0) v.y *= 1 - 3 * dt; if (c.dodge <= 0) c.w.multiplyScalar(0.05); }
    else {
      var kk = 1 - Math.exp(-5 * dt), wx = c.w.dot(c.l), wy = c.w.dot(c.u), wz = c.w.dot(c.f), pitchIn = c.flipHeld ? 0 : k.pitch;
      var rollIn = k.roll, yawIn = k.yaw; if (k.drift) { rollIn = k.steer; yawIn = 0; }
      if (c.flipHeld) yawIn = 0;
      wx += (pitchIn * 4 - wx) * kk; wy += (-yawIn * 3.4 - wy) * kk; wz += (rollIn * 5.5 - wz) * kk;
      c.w.copy(c.l).multiplyScalar(wx).addScaledVector(c.u, wy).addScaledVector(c.f, wz);
      if (!pitchIn && !rollIn && !canBoost || c.human < 0) { t1.crossVectors(c.u, Y); c.w.addScaledVector(t1, (c.human < 0 ? 30 : 16) * dt); if (c.u.y < -0.95) c.w.addScaledVector(c.f, 9 * dt); }
    }
    var wl = c.w.length(); if (wl > 1e-4) { c.q.premultiply(q1.setFromAxisAngle(t1.copy(c.w).divideScalar(wl), wl * dt)).normalize(); c.axes(); }
    /* roof, nose and side knocks */
    var skin = c.u.dot(n) > 0.6 ? RIDE : 0.95;
    if (h.s < 0.95 && c.lock <= 0) {
      var vv = h.s < skin ? v.dot(n) : 0;
      if (vv < 0) { v.addScaledVector(n, -vv * 1.25); v.multiplyScalar(1 - 1.5 * dt); if (vv < -5) this.emit('land', c, -vv); }
      if (h.s < 0.5) c.p.addScaledVector(n, 0.5 - h.s);
      if (c.dodge <= 0) { c.w.multiplyScalar(1 - 8 * dt); lean(c, n, 1 - Math.exp(-7 * dt)); if (c.u.dot(n) < -0.98) c.w.addScaledVector(c.f, 40 * dt); }
    }
  }
  var s = v.length(); if (s > CARMAX) v.multiplyScalar(Math.max(CARMAX, s - 30 * dt) / s);
  c.p.addScaledVector(v, dt);
  h = arena(c.p); if (h.s < 0.4) { c.p.addScaledVector(h.n, 0.4 - h.s); var q = v.dot(h.n); if (q < 0) v.addScaledVector(h.n, -q); }
};

var BOX = { x: 0.85, y: 0.5, z: 1.45 };
Match.prototype.hitBall = function (c) {
  var b = this.ball; t1.subVectors(b.p, c.p); if (t1.lengthSq() > 12) return;
  var lx = t1.dot(c.l), ly = t1.dot(c.u), lz = t1.dot(c.f);
  var cx = Math.max(-BOX.x, Math.min(BOX.x, lx)), cy = Math.max(-BOX.y, Math.min(BOX.y, ly)), cz = Math.max(-BOX.z, Math.min(BOX.z, lz));
  t2.copy(c.l).multiplyScalar(cx).addScaledVector(c.u, cy).addScaledVector(c.f, cz); /* closest point, relative to the car */
  t3.subVectors(t1, t2); var d = t3.length(); if (d >= BR) return;
  if (d < 1e-4) t3.set(0, 1, 0); else t3.divideScalar(d);
  var pen = BR - d; b.p.addScaledVector(t3, pen * 0.8); c.p.addScaledVector(t3, -pen * 0.2);
  t4.crossVectors(c.w, t2).add(c.v).sub(b.v); /* contact speed */
  var vn = t4.dot(t3); if (vn <= 0) return;
  b.v.addScaledVector(t3, vn * 0.98); c.v.addScaledVector(t3, -vn * 0.14);
  b.w.add(t2.crossVectors(t4, t3).multiplyScalar(0.12));
  if (c.touchCd <= 0) {
    c.touchCd = 0.12; var rel = t4.length();
    /* extra pop, flattened so ground shots stay hittable */
    t1.y *= 0.45; t1.addScaledVector(c.f, -0.25 * t1.dot(c.f)).normalize();
    b.v.addScaledVector(t1, rel * (rel > 20 ? 0.36 : 0.44));
    if (vn > 1.5) {
      c.touches++;
      var own = c.team ? 1 : -1, last = this.last[1 - c.team];
      if (last && b.p.z * own > 28 && Math.abs(b.p.x) < 12 && this.threat === c.team) { c.saves++; this.threat = -1; this.emit('save', c); }
      this.last[c.team] = c; this.emit('hit', c, rel);
    }
  }
};
Match.prototype.bump = function (a, b) {
  if (a.dead > 0 || b.dead > 0) return;
  t1.subVectors(b.p, a.p); var d = t1.length(); if (d > 2.5 || d < 1e-4) return;
  t1.divideScalar(d); t2.subVectors(a.v, b.v); var vn = t2.dot(t1);
  if (a.team !== b.team && this.state === 'play') {
    if (a.v.length() > FAST && a.v.dot(t1) > 18) return this.demo(a, b);
    if (b.v.length() > FAST && b.v.dot(t1) < -18) return this.demo(b, a);
  }
  var push = (2.5 - d) / 2; t1.y *= 0.3; a.p.addScaledVector(t1, -push); b.p.addScaledVector(t1, push);
  if (vn > 0) { a.v.addScaledVector(t1, -vn * 0.65); b.v.addScaledVector(t1, vn * 0.65); if (vn > 4) this.emit('bump', a, vn); }
};
Match.prototype.demo = function (a, b) { a.demos++; b.dead = 2.6; b.boosting = false; this.emit('demo', a, b); };

/* where the ball will be over the next 3 seconds, shared by all the bots */
var gh = { p: new V(), v: new V() };
Match.prototype.predict = function () {
  gh.p.copy(this.ball.p); gh.v.copy(this.ball.v); this.threat = -1;
  for (var i = 0; i < 60; i++) {
    stepBall(gh, 1 / 40); stepBall(gh, 1 / 40);
    var o = this.path[i] || (this.path[i] = { p: new V(), t: 0 }); o.p.copy(gh.p); o.t = (i + 1) / 20;
    if (this.threat < 0 && Math.abs(gh.p.z) > A.HZ + 0.5) this.threat = gh.p.z > 0 ? 1 : 0;
  }
};

/* ---------- bots ---------- */
var SKILL = [
  { thr: 0.72, boost: 0.0, err: 5.5, jump: 0.35, flick: 0.15, react: 0.5, air: 2.6 },
  { thr: 1, boost: 0.55, err: 2.2, jump: 0.8, flick: 0.6, react: 0.2, air: 4 },
  { thr: 1, boost: 1, err: 0.6, jump: 1, flick: 1, react: 0, air: 6.5 }
];
var tgt = new V(), shot = new V(), to = new V(), BP = new V();
function eta(m, c) {
  var dz = c.team ? -1 : 1, b = m.path[8] ? m.path[8].p : m.ball.p, dx = b.x - c.p.x, z = b.z - c.p.z;
  return Math.sqrt(dx * dx + z * z) + (z * dz < 0 ? 14 : 0) + (c.dead > 0 ? 99 : 0);
}
function think(m, c, dt) {
  var k = c.c, s = SKILL[m.skill], ai = c.ai, dz = c.team ? -1 : 1, b = m.ball, i;
  k.thr = k.steer = k.pitch = k.yaw = k.roll = 0; k.boost = k.drift = false; if (ai.hold <= 0) k.jump = false;
  ai.t -= dt; ai.hold -= dt; ai.flick -= dt;
  if (ai.wait > 0) { ai.wait -= dt; return; }
  if (m.state === 'goal') { k.thr = 0.3; k.steer = 0.4; return; }
  if (ai.t <= 0) { ai.t = 0.6 + Math.random() * 0.8; ai.skew = (Math.random() * 2 - 1) * s.err; ai.go = Math.random(); }
  /* closest one attacks, the rest hang back */
  var mine = eta(m, c), rank = 0;
  m.cars.forEach(function (o) { if (o !== c && o.team === c.team) { var e = eta(m, o) + (o.human >= 0 ? 3 : 0); if (e < mine || (e === mine && o.slot < c.slot)) rank++; } });
  var ownZ = -dz * A.HZ, spd = c.v.length(), wantFast = false, slow = false, attack = rank === 0, P = m.path;
  if (attack) {
    BP.copy(b.p); var pace = c.boost > 15 && s.boost > 0.5 ? 21 : 14 * s.thr + 1, T = 0;
    for (i = 0; i < P.length; i++) {
      BP.copy(P[i].p); T = P[i].t; if (BP.y > (m.skill ? 3.4 : 2.4)) continue;
      if ((Math.sqrt((BP.x - c.p.x) * (BP.x - c.p.x) + (BP.z - c.p.z) * (BP.z - c.p.z)) - 2.4) / pace <= T) break;
    }
    shot.set(BP.x * 0.12 + ai.skew, 0, dz * (A.HZ + 3)).sub(BP); shot.y = 0; shot.normalize();
    if (BP.z * dz < -22) { t4.set(BP.x, 0, BP.z - ownZ * 1.12).normalize(); shot.lerp(t4, 0.65).normalize(); }
    to.set(BP.x - c.p.x, 0, BP.z - c.p.z); var d = to.length(), dot = to.dot(shot) / (d || 1);
    if (dot > 0.8 || d < 4 && dot > 0.2) tgt.copy(BP).addScaledVector(shot, -1.1);
    else if (dot > -0.1) tgt.copy(BP).addScaledVector(shot, -Math.min(10, 1.5 + d * 0.5));
    else { tgt.copy(BP).addScaledVector(shot, -9); t4.set(shot.z, 0, -shot.x); tgt.addScaledVector(t4, (to.dot(t4) > 0 ? -1 : 1) * 6); }
    wantFast = d > 7;
  } else {
    var f = rank === 1 ? 0.55 : 0.22;
    tgt.set(b.p.x * 0.45 * (rank === 1 ? 1 : 0.3) + (c.slot - 1) * 3, 0, ownZ + (b.p.z - ownZ) * f - dz * 3);
    wantFast = (c.p.z - tgt.z) * dz > 6 || Math.abs(c.p.z - tgt.z) > 16;
    if (c.boost < 45) { /* top up on the way */
      var best = 20; m.pads.forEach(function (p) { if (p.t > 0 || (p.z - b.p.z) * dz > -4) return; var e = Math.sqrt((p.x - c.p.x) * (p.x - c.p.x) + (p.z - c.p.z) * (p.z - c.p.z)) - (p.big ? 9 : 0); if (e < best) { best = e; to.set(p.x, 0, p.z); } });
      if (best < 20) { tgt.copy(to); wantFast = false; }
    }
    slow = tgt.distanceTo(c.p) < 7;
  }
  tgt.z = Math.max(-A.HZ + 2.5, Math.min(A.HZ - 2.5, tgt.z)); tgt.x = Math.max(-A.HX + 2, Math.min(A.HX - 2, tgt.x));
  if (Math.abs(c.p.z) > A.HZ - 1 && Math.abs(tgt.x) > A.GX - 1) { tgt.x = Math.max(-5, Math.min(5, tgt.x)); tgt.z = Math.sign(c.p.z) * (A.HZ - 7); } /* out of the net first */

  to.subVectors(tgt, c.p); var dist = Math.sqrt(to.x * to.x + to.z * to.z);
  if (c.ground && c.u.y > 0.5) to.y = 0; else if (c.ground) to.y = -20; /* come down off the wall */
  var fx = to.dot(c.f), lx = to.dot(c.l), ang = Math.atan2(-lx, fx);
  if (c.ground) {
    if (ai.rev > 0) { ai.rev -= dt; k.thr = -1; k.steer = ang > 0 ? -1 : 1; return; }
    k.steer = Math.max(-1, Math.min(1, ang * 2.6)); k.thr = s.thr;
    if (Math.abs(ang) > 1.5 && spd > 5) k.drift = true;
    if (Math.abs(ang) > 0.7 && dist < 9 && spd > 9) k.thr = 0.05;
    if (slow) k.thr = Math.min(k.thr, dist < 3 ? (spd > 2 ? -0.2 : 0) : 0.45);
    if (wantFast && Math.abs(ang) < 0.3 && c.boost > 5 && ai.go < s.boost && spd < FAST + 1) k.boost = true;
    if (spd < 1.2 && !slow) { ai.stuck += dt; if (ai.stuck > 0.9) { ai.stuck = 0; ai.rev = 0.7; } } else ai.stuck = 0;
    if (attack) {
      t4.subVectors(b.p, c.p); var hd = Math.sqrt(t4.x * t4.x + t4.z * t4.z), ahead = t4.dot(c.f) / (hd || 1);
      if (ai.flick <= 0 && ahead > 0.75 && c.u.y > 0.9) {
        if (t4.y > 2 && t4.y < s.air && hd < 2.5 + spd * 0.32 && ai.go < s.jump) { k.jump = true; ai.hold = t4.y > 3 ? 0.2 : 0.09; ai.flick = 0.9; ai.want = true; }
        else if (t4.y < 1.8 && hd < 1.5 + spd * 0.2 && hd > 2.8 && spd > 8 && to.dot(shot) > 0 && ai.go < s.flick) { k.jump = true; ai.hold = 0.05; ai.flick = 1.6; ai.want = true; }
      }
      /* flip to get back up to speed when there's no boost */
      else if (ai.flick < -2 && c.boost < 5 && dist > 28 && Math.abs(ang) < 0.15 && spd > 12 && m.skill === 2) { k.jump = true; ai.hold = 0.05; ai.flick = 1.4; ai.want = true; }
    }
  } else if (ai.want && ai.hold < -0.04 && !c.dbl) {
    t4.subVectors(b.p, c.p); var dd = t4.length();
    if (dd < 4.2 || c.jt > 0.32) {
      var u = Math.sqrt(t4.x * t4.x + t4.z * t4.z) || 1, hf = Math.sqrt(c.f.x * c.f.x + c.f.z * c.f.z) || 1;
      k.pitch = (t4.x * c.f.x + t4.z * c.f.z) / u / hf; k.steer = (-t4.x * c.f.z + t4.z * c.f.x) / u / hf;
      if (dd < 9 || c.boost < 5) k.jump = true; ai.want = false; ai.hold = 0.03;
    }
  }
}

root.Sim = { Match: Match, Car: Car, A: A, BR: BR, STEP: STEP, FAST: FAST, arena: arena, RIDE: RIDE };
if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);

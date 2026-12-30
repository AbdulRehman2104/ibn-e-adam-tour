/*
 * Kiosk mode - for the touch screen at the main gate (also works with a mouse and on phones).
 * Turned on by `kiosk: { ... }` in tour-data.js. You normally do NOT need to edit this file.
 *
 *  - Home screen: a 3D model of the building; every floor is tied to its button by a line.
 *    Choosing a floor slides it out of the building, then the camera lands inside the first room.
 *  - While walking: floors and places on the left, cards about the place on the right,
 *    view compass, guided tour. On small screens a bar at the bottom opens both sides.
 *  - Goes back to the home screen by itself when nobody touches it for a while
 */
(function () {
  'use strict';

  var app = window.TourApp;
  if (!app || !app.data || !app.data.kiosk) return;

  var $ = function (id) { return document.getElementById(id); };
  var DATA = app.data, K = DATA.kiosk, viewer = app.viewer, body = document.body;
  var floors = DATA.parks;
  var IDLE_MS = (K.idleSeconds || 120) * 1000;
  var STILL = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var atHome = false, leaving = false, lastTouch = Date.now(), currentFloor = null, hintShown = false;
  var NS = 'http://www.w3.org/2000/svg';

  function floorOf(sceneId) { var info = app.sceneInfo(sceneId); return info ? info.park : null; }
  function liftLabel(f, i) { return f.lift || String(i); }
  function thumbOf(scene) {
    if (scene.thumb) return scene.thumb;
    var i = scene.image.lastIndexOf('/');
    return scene.image.slice(0, i + 1) + 'thumbs/' + scene.image.slice(i + 1);
  }
  function floorLine(f) { return f.name + (f.subtitle ? ' · ' + f.subtitle : ''); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  if (DATA.accent === 'green') body.classList.add('accent-green');

  /* ------------------------------------------------------------------
   * 1. Home screen
   * ------------------------------------------------------------------ */
  (K.title || 'Virtual Tour').split(' ').forEach(function (w, i) {       // "Ibn-e-Adam" never breaks at its hyphens
    if (i) $('kTitle').appendChild(document.createTextNode(' '));
    $('kTitle').appendChild(el('span', null, w));
  });
  $('kSub').textContent = K.subtitle || '';
  if (DATA.logo) $('kLogo').src = DATA.logo; else $('kLogo').hidden = true;

  // One button per floor, top floor first like the board in a lobby
  var rows = [];                                            // by floor index
  floors.slice().reverse().forEach(function (f) {
    var i = floors.indexOf(f), has = f.scenes && f.scenes.length;
    var b = el('button', 'k-floor' + (has ? '' : ' soon'));
    b.type = 'button';
    if (!has) b.setAttribute('aria-disabled', 'true');
    b.appendChild(el('span', 'k-floor-num', liftLabel(f, i)));
    var text = el('span', 'k-floor-text');
    text.appendChild(el('strong', null, f.name));
    if (f.subtitle) text.appendChild(el('span', 'k-floor-sub', f.subtitle));
    if (!has) text.appendChild(el('small', null, 'Coming soon'));
    else if (f.scenes.length > 1) text.appendChild(el('small', null, f.scenes.length + ' places in 360°'));
    b.appendChild(text);
    if (f.logo) {
      var plate = el('span', 'k-floor-logo'), lg = el('img');
      lg.alt = ''; lg.src = f.logo; lg.onerror = function () { plate.remove(); };
      plate.appendChild(lg); b.appendChild(plate);
    }
    if (has && !f.logo) {
      var img = el('img', 'k-floor-img');
      img.alt = ''; img.src = thumbOf(f.scenes[0]);
      img.onerror = function () { img.remove(); };
      b.appendChild(img);
    }
    b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') focusFloor(i, true); });
    b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') focusFloor(-1); });
    b.addEventListener('click', function () { chooseFloor(i); });
    $('kFloors').appendChild(b);
    rows[i] = b;
  });

  /* ---------- the 3D building ---------- */
  var css = getComputedStyle(body);
  var building = null;
  if (window.Building3D && !/[?&#]no3d\b/.test(location.search + location.hash)) {
    // a few places of the floor, spread over all of it, for the pictures on the back wall
    var some = function (list, n) { return list.length <= n ? list : Array.from({ length: n }, function (_, i) { return list[Math.round((i + .5) * list.length / n - .5)]; }); };
    building = window.Building3D.create($('kBuilding'), {
      floors: floors.map(function (f) { return { lit: f.scenes.length > 0, photos: some(f.scenes, 5).map(thumbOf) }; }),
      accent: css.getPropertyValue('--accent-3d') || '#2076ee',
      yaw: 18,
      still: STILL
    });
  }
  body.classList.toggle('k-no3d', !building);

  // Lines between the floors of the model and their buttons
  var lines = [];
  if (building) {
    floors.forEach(function (f, i) {
      var g = svg('g', { 'class': 'k-line' + (f.scenes.length ? '' : ' soon') }, $('kLines'));
      lines[i] = { g: g, path: svg('path', {}, g), dot: svg('circle', { r: 5 }, g), tag: svg('g', { 'class': 'k-tag' }, g) };
      svg('circle', { r: 17 }, lines[i].tag);
      svg('text', { 'text-anchor': 'middle', y: 6 }, lines[i].tag).textContent = liftLabel(f, i);
    });
  }
  var rowBox = [], upright = false, tagSize = 1;
  function measureHome() {
    if (!building || !atHome) return;
    var r = $('kStage').getBoundingClientRect(), w = window.innerWidth, h = window.innerHeight;
    if (r.width) building.setStage({ x: (r.left + r.width / 2) / w, y: (r.top + r.height / 2) / h, w: r.width / w, h: r.height / h });
    var first = rows[0].getBoundingClientRect();
    upright = first.left < r.right - 40;                     // buttons are below the building, not beside it
    rowBox = rows.map(function (b) { var q = b.getBoundingClientRect(); return [q.left, q.top + q.height / 2]; });
    tagSize = clamp(r.height / 520, .62, 1.3);
    $('kLines').classList.toggle('tags', upright);
  }
  function drawLines() {
    if (!atHome) return;
    lines.forEach(function (l, i) {
      var a = building.anchor(i, upright ? -1 : 1);
      if (!a || !rowBox[i]) return;
      if (upright) { l.tag.setAttribute('transform', 'translate(' + (a[0] - 28 * tagSize).toFixed(1) + ' ' + a[1].toFixed(1) + ') scale(' + tagSize + ')'); return; }
      var x = rowBox[i][0] - 2, y = rowBox[i][1], bend = Math.max(a[0] + 14, x - 46);
      l.path.setAttribute('d', 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + bend.toFixed(1) + ' ' + y.toFixed(1) + 'L' + x.toFixed(1) + ' ' + y.toFixed(1));
      l.dot.setAttribute('cx', a[0].toFixed(1)); l.dot.setAttribute('cy', a[1].toFixed(1));
    });
    $('kLines').classList.toggle('show', !leaving && building.ready());
  }

  // Highlighting a floor in the model, its line and its button together.
  // When nobody is touching the screen the floors take turns by themselves.
  var held = false, turn = floors.length;
  function focusFloor(i, hold) {
    held = !!hold;
    if (building) building.highlight(i);
    rows.forEach(function (b, n) { b.classList.toggle('hot', n === i); });
    lines.forEach(function (l, n) { l.g.classList.toggle('hot', n === i); });
  }
  setInterval(function () {
    if (!atHome || leaving || held || STILL || (building && !building.ready()) || Date.now() - lastTouch < 6000) return;
    turn = turn <= 0 ? floors.length - 1 : turn - 1;
    focusFloor(turn);
  }, 3200);

  function chooseFloor(i) {
    var f = floors[i];
    if (leaving) return;
    focusFloor(i, false);
    if (!f.scenes.length) { toast(floorLine(f) + ': 360° photos are coming soon'); return; }
    enterFloor(f);
  }
  if (building) {
    building.on('frame', drawLines);
    building.on('pick', chooseFloor);
    building.on('hover', function (i) { if (!leaving) focusFloor(i, i >= 0); });
    building.on('lost', function () { building.stop(); building = null; body.classList.add('k-no3d'); viewer.setPaused && viewer.setPaused(false); });
  }
  window.addEventListener('resize', function () { if (building) building.resize(); measureHome(); });

  $('kWatch').addEventListener('click', function () {
    var first = floors.filter(function (f) { return f.scenes.length; })[0];
    if (first && !leaving) enterFloor(first, function () { app.startAutoTour(); });
  });
  var gateFloor = floors.filter(function (f) { return f.lift === 'G' && f.scenes.length; })[0];
  if (gateFloor) $('kGate').addEventListener('click', function () { if (!leaving) enterFloor(gateFloor); });
  else $('kGate').hidden = true;

  // clock
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function tick() {
    var d = new Date(), h = d.getHours(), ap = h < 12 ? 'AM' : 'PM';
    $('kClock').innerHTML = '<b>' + (h % 12 || 12) + ':' + pad2(d.getMinutes()) + ' ' + ap + '</b><span>' + DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + '</span>';
  }
  tick(); setInterval(tick, 15000);

  // full-screen button (laptops); a kiosk started in full screen does not show it
  var fsBtn = $('kFull'), root = document.documentElement;
  var canFs = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement) || (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2); }
  function syncFs() { fsBtn.hidden = !canFs || isFull(); }
  fsBtn.addEventListener('click', function () {
    var r = root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen();
    if (r && r.catch) r.catch(function () {});
  });
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  window.addEventListener('resize', syncFs);
  syncFs();

  function showHome() {
    if (atHome) return;
    atHome = true; leaving = false;
    app.stopAutoTour();
    app.closeInfo();
    body.classList.remove('k-leaving');
    body.classList.add('k-at-home');
    layout(true);
    $('home').scrollTop = 0;
    focusFloor(-1); turn = floors.length;
    var hs = K.homeScene;
    if (hs && app.sceneInfo(hs) && app.currentScene() !== hs) app.go(hs, { cut: true });
    app.setRotate(true);
    if (building) {
      building.reset(); building.start(); measureHome();
      setTimeout(function () { if (atHome && viewer.setPaused) viewer.setPaused(true); }, 900);   // hidden behind the model
      floors.filter(function (f) { return f.scenes.length; }).slice(0, 2).forEach(function (f) { if (viewer.preload) setTimeout(function () { if (atHome) viewer.preload(f.firstScene || f.scenes[0].id); }, 2600); });
    }
  }
  function hideHome() {
    if (!atHome) return;
    atHome = false;
    if (viewer.setPaused) viewer.setPaused(false);
    body.classList.add('k-leaving');
    body.classList.remove('k-at-home');
    setTimeout(function () { body.classList.remove('k-leaving'); leaving = false; if (!atHome && building) building.stop(); }, 700);
  }

  /* ------------------------------------------------------------------
   * 2. Going to a floor
   * ------------------------------------------------------------------ */
  var flashTimer;
  function flash(f) {
    $('kFlashNum').textContent = liftLabel(f, floors.indexOf(f));
    $('kFlashName').textContent = f.name;
    $('kFlashSub').textContent = f.subtitle || '';
    var logo = $('kFlashLogo');
    if (f.logo) { logo.src = f.logo; logo.hidden = false; } else logo.hidden = true;
    var box = $('kFlash');
    box.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { box.classList.remove('show'); }, 1150);
  }

  function land(target, then) {
    if (viewer.swoopTo) viewer.swoopTo(target, STILL ? 1 : 2600);
    else if (app.currentScene() !== target) app.go(target);
    updateFloorUI(target);
    if (then) setTimeout(then, 2900);
    else if (!hintShown) { hintShown = true; setTimeout(app.showHint, 3000); }
  }

  function enterFloor(f, then) {
    if (!f.scenes.length) { toast(floorLine(f) + ': 360° photos are coming soon'); return; }
    var target = f.firstScene || f.scenes[0].id;
    if (atHome && building) {                                // the floor slides out, the camera flies in
      leaving = true;
      $('kLines').classList.remove('show');
      $('home').classList.add('opening');
      // The opened floor stays on the screen until its first photo is ready, so no other place shows through
      var wait = viewer.preload ? 2 : 1, step = function () {
        if (--wait) return;
        clearTimeout(late);
        hideHome();
        land(target, then);
        setTimeout(function () { $('home').classList.remove('opening'); }, 700);
      }, late = setTimeout(function () { if (wait > 0) { wait = 1; step(); } }, 12000);
      if (viewer.preload) viewer.preload(target, step);
      building.open(floors.indexOf(f), step);
      return;
    }
    hideHome();
    flash(f);
    setTimeout(function () { land(target, then); }, 420);
  }

  /* ---------- floors: one small slab each ---------- */
  var lift = $('kLift');
  floors.forEach(function (f) {
    var i = floors.indexOf(f), b = el('button', 'k-lift-btn' + (f.scenes.length ? '' : ' empty'));
    b.type = 'button';
    b.setAttribute('data-floor', String(i));
    b.setAttribute('aria-label', floorLine(f));
    b.appendChild(el('span', 'k-lift-num', liftLabel(f, i)));
    var s = svg('svg', { viewBox: '0 0 72 50', 'aria-hidden': 'true' }, b);
    svg('path', { 'class': 's-left', d: 'M4 21v9l32 16v-9z' }, s);
    svg('path', { 'class': 's-right', d: 'M68 21v9L36 46v-9z' }, s);
    svg('path', { 'class': 's-top', d: 'M36 5l32 16-32 16L4 21z' }, s);
    b.addEventListener('click', function () {
      if (!f.scenes.length) { toast(floorLine(f) + ': 360° photos are coming soon'); return; }
      if (f === currentFloor) return;
      app.stopAutoTour();
      enterFloor(f);
    });
    lift.appendChild(b);
  });

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ------------------------------------------------------------------
   * 3. Both sides of the screen
   * ------------------------------------------------------------------ */
  var small = null;
  function panels(places, cards) {
    body.classList.toggle('k-places-open', places);
    body.classList.toggle('k-cards-open', cards);
    sidesMoved();
  }
  function isOpen(name) { return body.classList.contains(name); }
  // Large screens show both sides. Where there is little room they wait behind their buttons.
  function layout(reset) {
    var rem = parseFloat(getComputedStyle(root).fontSize) || 16, w = window.innerWidth / rem, h = window.innerHeight / rem, s = w < 56 || h < 35;
    body.classList.toggle('k-tall', h > w);
    if (s !== small) {
      small = s; reset = true;
      body.classList.toggle('k-small', s);
      if (s) [$('kSideShow'), lift, $('kCardsShow')].forEach(function (e) { $('kDock').appendChild(e); });
      else {
        $('kSide').insertBefore(lift, $('kSide').firstChild);
        body.querySelector('.k-home').before($('kSideShow'), $('kCardsShow'));
      }
    }
    if (reset) panels(!s, !s && (w >= 73 || h > w));
  }
  window.addEventListener('resize', function () { layout(); });
  $('kSideShow').addEventListener('click', function () { panels(!small || !isOpen('k-places-open'), small ? false : isOpen('k-cards-open')); });
  $('kCardsShow').addEventListener('click', function () { panels(small ? false : isOpen('k-places-open'), !small || !isOpen('k-cards-open')); });
  $('kSideHide').addEventListener('click', function () { panels(false, isOpen('k-cards-open')); });
  $('kCardsHide').addEventListener('click', function () { app.closeInfo(); panels(isOpen('k-places-open'), false); });
  document.addEventListener('pointerdown', function (e) {      // small screens: a touch on the photo closes them again
    if (small && !atHome && !(e.target.closest && e.target.closest('.k-side, .k-cards, .k-dock'))) panels(false, !$('infoCard').hidden);
  }, true);

  /* ---------- left: the places on this floor ---------- */
  var strip = $('kRooms');
  function buildRooms(f) {
    strip.innerHTML = '';
    f.scenes.forEach(function (scene) {
      var b = el('button', 'k-room');
      b.type = 'button';
      b.setAttribute('data-id', scene.id);
      var frame = el('span', 'k-room-img'), img = el('img');
      img.alt = ''; img.src = thumbOf(scene);
      img.onerror = function () { img.style.visibility = 'hidden'; };
      frame.appendChild(img);
      b.appendChild(frame);
      var text = el('span', 'k-room-text');
      text.appendChild(el('strong', null, scene.title || scene.id));
      text.appendChild(el('small', null, 'You are here'));
      b.appendChild(text);
      b.addEventListener('click', function () {
        if (strip.dragged) return;
        app.stopAutoTour();
        if (small) panels(false, false);
        if (app.currentScene() !== scene.id) app.go(scene.id);
      });
      strip.appendChild(b);
    });
    $('kCount').textContent = f.scenes.length + (f.scenes.length === 1 ? ' place' : ' places') + ' on this floor';
    body.classList.toggle('k-one-room', f.scenes.length < 2);
  }
  (function () {                                             // dragging the list with a mouse (touch scrolls natively)
    var from = null;
    strip.addEventListener('pointerdown', function (e) { strip.dragged = false; if (e.pointerType === 'mouse') from = { y: e.clientY, s: strip.scrollTop }; });
    window.addEventListener('pointermove', function (e) {
      if (!from) return;
      if (Math.abs(e.clientY - from.y) > 6) strip.dragged = true;
      if (strip.dragged) strip.scrollTop = from.s - (e.clientY - from.y);
    });
    window.addEventListener('pointerup', function () { from = null; });
  })();

  /* ---------- right: cards about this place, standing one behind the other ---------- */
  var stack = $('kStack'), cards = [], openedFor = null, wasOpen = false;
  stack.appendChild($('infoCard'));                          // the full text of an info point opens in front of the others
  function layer(front) {
    cards.forEach(function (c, i) {
      var d = Math.abs(i - front);
      c.b.style.setProperty('--d', Math.min(d, 4));
      c.b.style.zIndex = 20 - d;
    });
  }
  function buildCards(sceneId) {
    cards.forEach(function (c) { c.b.remove(); });
    var info = app.sceneInfo(sceneId), spots = info.scene.hotspots || [];
    cards = spots.map(function (h, n) { return { h: h, n: n }; }).sort(function (a, b) { return (a.h.type === 'link') - (b.h.type === 'link') || a.n - b.n; });
    cards.forEach(function (c, i) {
      var h = c.h, link = h.type === 'link', look = app.signFor(h, sceneId), to = link && app.sceneInfo(h.to);
      var b = c.b = el('button', 'k-card' + (link ? '' : ' k-card-info'));
      b.type = 'button';
      b.style.setProperty('--i', i);
      var tile = el('span', 'k-card-icon');
      svg('path', { d: look.path }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, tile));
      b.appendChild(tile);
      var text = el('span', 'k-card-text');
      text.appendChild(el('strong', null, link ? h.label || (to ? to.scene.title : h.to) : h.title || 'Info'));
      text.appendChild(el('small', null, !link ? (h.text || '').replace(/\s*\n\s*/g, /·/.test(h.text) ? ', ' : ' · ') : !to ? '' : to.park !== info.park ? floorLine(to.park) : (h.label || to.scene.title) !== to.scene.title ? to.scene.title : 'On this floor'));
      b.appendChild(text);
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { layer(i); light(c.n, true); } });
      b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { layer(openedFor ? -1 : 0); light(c.n, false); } });
      b.addEventListener('click', function () {
        layer(i);
        if (!link) { app.openInfo(h); viewer.lookAt(clamp(h.pitch, -25, 25), h.yaw, viewer.getHfov(), 900); return; }
        app.stopAutoTour();
        if (small) panels(false, false);
        var spot = spotOf(c.n);
        if (spot && app.currentScene() === sceneId) spot.click();          // the same as touching it in the room
      });
      stack.appendChild(b);
    });
    layer(0);
    setTimeout(sidesMoved, 400);
  }
  function spotOf(n) { return document.querySelectorAll('.tv-hotspots > .tv-hotspot')[n]; }
  // Markers keep clear of the open sides: one that would slip under a side waits at its edge, one far behind it steps back.
  var covers = [];
  function box(list) {
    var b = null;
    list.forEach(function (e) { var q = e.getBoundingClientRect(); if (q.width) b = b ? [Math.min(b[0], q.left), Math.min(b[1], q.top), Math.max(b[2], q.right), Math.max(b[3], q.bottom)] : [q.left, q.top, q.right, q.bottom]; });
    return b;
  }
  function measureSides() {
    covers = [];
    if (atHome || small) { keepClear(); return; }
    var l = isOpen('k-places-open') && box([$('kSide')]), r = isOpen('k-cards-open') && box(Array.prototype.filter.call(stack.children, function (e) { return !e.hidden; }));
    if (l) covers.push({ b: l, side: -1 });
    if (r) covers.push({ b: r, side: 1 });
    var tools = box(document.querySelectorAll('.zoom-ctrl, .k-radar'));
    if (tools) covers.push({ b: tools, side: 1 });
    keepClear();
  }
  var sideTimer;
  function sidesMoved() { clearTimeout(sideTimer); sideTimer = setTimeout(measureSides, 620); }
  function keepClear() {
    var todo = [], reach = 8.5 * (parseFloat(getComputedStyle(root).fontSize) || 16);
    document.querySelectorAll('.tv-hotspots > .hs').forEach(function (s) {
      var o = s.querySelector('.hs-obj'), l = s.querySelector('.hs-label');
      if (!o || !l || s.style.visibility === 'hidden') return;
      var q = o.getBoundingClientRect(), r = o.offsetWidth / 2 + 16, x = q.left + q.width / 2 - (s.push || 0), half = l.offsetWidth / 2 + 10, top = q.top - l.offsetHeight - 26, behind = false, push = 0, nudge = 0;
      covers.forEach(function (c) {
        if (q.bottom < c.b[1] || top > c.b[3]) return;
        var edge = c.side < 0 ? c.b[2] : c.b[0], into = c.side < 0 ? edge + r - x : x + r - edge;      // how far it reaches under this side
        if (into <= 0) return;
        if (into > r + reach) behind = true;
        else if (into > Math.abs(push)) { push = -c.side * into; nudge = -c.side * Math.max(0, half - r); }
      });
      if (!push) covers.forEach(function (c) {
        if (q.bottom < c.b[1] || top > c.b[3]) return;
        var name = c.side < 0 ? c.b[2] + half - x : x + half - c.b[0];
        if (name > 0) nudge = -c.side * name;
      });
      todo.push([s, behind, push, nudge]);
    });
    todo.forEach(function (d) {
      var s = d[0];
      s.classList.toggle('behind', d[1]);
      s.push = d[2]; s.style.translate = d[2] ? d[2].toFixed(1) + 'px 0' : '';
      s.style.setProperty('--nudge', d[3].toFixed(0) + 'px');
    });
  }
  window.addEventListener('resize', sidesMoved);
  stack.addEventListener('animationend', function (e) { if (e.target.parentNode === stack) measureSides(); });      // the cards have come to rest
  viewer.on('viewchange', function () { if (!atHome && covers.length) keepClear(); });
  function light(n, on) { var s = spotOf(n); if (s) s.classList.toggle('near', on); }
  app.onInfo(function (h) {
    if (h && !openedFor) wasOpen = isOpen('k-cards-open');
    openedFor = h;
    cards.forEach(function (c) { c.b.hidden = c.h === h; });
    layer(h ? -1 : 0);
    sidesMoved();
    if (h) { panels(small ? false : isOpen('k-places-open'), true); stack.scrollTop = 0; }
    else if (!wasOpen) panels(isOpen('k-places-open'), false);
  });

  /* ------------------------------------------------------------------
   * 4. View compass: where you are looking and where the arrows are
   * ------------------------------------------------------------------ */
  var cone = $('kRadarCone'), dots = $('kRadarDots');
  function buildRadar(sceneId) {
    dots.innerHTML = '';
    (app.sceneInfo(sceneId).scene.hotspots || []).forEach(function (h) {
      var a = h.yaw * Math.PI / 180, r = h.type === 'link' ? 44 : 26;
      svg('circle', { 'class': h.type === 'link' ? 'd-link' : 'd-info', cx: (60 + Math.sin(a) * r).toFixed(1), cy: (60 - Math.cos(a) * r).toFixed(1), r: h.type === 'link' ? 6 : 3.5 }, dots);
    });
  }
  /* The blur of the glass costs a little on every picture. If this computer stays under about 28 pictures
     a second while the view turns, the controls keep their look but stop blurring. */
  var pace = { last: 0, ms: 16, n: 0 };
  function watchPace() {
    var now = performance.now(), gap = now - pace.last;
    pace.last = now;
    if (gap > 250 || document.hidden) return;                // the view stood still, or a photo was opening
    pace.ms += (gap - pace.ms) * .02;
    if (++pace.n > 150 && pace.ms > 36) { body.classList.add('k-plain'); watchPace = function () {}; }
  }
  viewer.on('viewchange', function (yaw, pitch, hfov) {
    if (atHome) return;
    watchPace();
    var h = clamp(hfov, 30, 130) / 2 * Math.PI / 180, sx = Math.sin(h) * 56, cy = Math.cos(h) * 56;
    cone.setAttribute('d', 'M60 60L' + (60 - sx).toFixed(1) + ' ' + (60 - cy).toFixed(1) + 'A56 56 0 0 1 ' + (60 + sx).toFixed(1) + ' ' + (60 - cy).toFixed(1) + 'Z');
    cone.setAttribute('transform', 'rotate(' + yaw.toFixed(1) + ' 60 60)');
  });

  /* ------------------------------------------------------------------
   * 5. Keeping everything in step with the current place
   * ------------------------------------------------------------------ */
  function updateFloorUI(sceneId) {
    var f = floorOf(sceneId);
    if (!f) return;
    if (f !== currentFloor) {
      var walkedIn = currentFloor && !atHome && !leaving && !$('kFlash').classList.contains('show') && !body.classList.contains('k-leaving');
      currentFloor = f;
      buildRooms(f);
      lift.querySelectorAll('.k-lift-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-floor') === String(floors.indexOf(f)));
      });
      if (walkedIn) flash(f);
    }
    strip.querySelectorAll('.k-room').forEach(function (b) {
      var on = b.getAttribute('data-id') === sceneId;
      b.classList.toggle('active', on);
      if (on) strip.scrollTo({ top: b.offsetTop + b.offsetHeight / 2 - strip.clientHeight / 2, behavior: STILL ? 'auto' : 'smooth' });
    });
    $('chipPark').textContent = floorLine(f);
    buildRadar(sceneId);
    buildCards(sceneId);
  }

  // Guided tour: the controls step back, a caption and a progress bar take over
  app.onTourStop(function (sceneId, ms) {
    var info = app.sceneInfo(sceneId), bar = $('kTourBar');
    $('kTourFloor').textContent = floorLine(info.park);
    $('kTourName').textContent = info.scene.title;
    bar.innerHTML = '';
    var stops = app.tourStops(), here = info.park.scenes.filter(function (s) { return s.id === sceneId || stops.indexOf(s.id) >= 0; }), at = here.indexOf(info.scene);
    here.forEach(function (s, n) {
      var i = el('i', n < at ? 'done' : n === at ? 'now' : '');
      if (n === at) i.style.setProperty('--ms', ms + 'ms');
      bar.appendChild(i);
    });
  });

  viewer.on('scenechange', function (id) { updateFloorUI(id); });
  $('kHomeBtn').addEventListener('click', showHome);

  /* ---------- touch-screen safety ---------- */
  ['contextmenu', 'gesturestart', 'dragstart', 'dblclick'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); });
  });

  /* ---------- go back to the home screen when nobody uses it ---------- */
  function touched() { lastTouch = Date.now(); }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, touched, { capture: true, passive: true });
  });
  setInterval(function () {
    if (atHome || app.isEditing()) return;
    var limit = app.isTouring() ? Math.max(IDLE_MS * 5, app.tourLength() + IDLE_MS) : IDLE_MS;       // a running guided tour may play longer
    if (Date.now() - lastTouch > limit) showHome();
  }, 1000);

  lastTouch = Date.now() - 4000;
  layout(true);
  updateFloorUI(app.currentScene());
  if (!app.isEditing()) showHome();

  // The opening animation starts when the page is really on screen
  var boot = $('boot');
  if (boot) requestAnimationFrame(function () { setTimeout(function () { boot.classList.add('done'); setTimeout(function () { boot.remove(); }, 600); }, 200); });

  window.Kiosk = { showHome: showHome, enterFloor: enterFloor, floors: floors, building: building };
})();

/*
 * Kiosk mode - for the touch screen at the main gate (also works with a mouse and on phones).
 * Turned on by `kiosk: { ... }` in tour-data.js. You normally do NOT need to edit this file.
 *
 *  - Home screen: a 3D model of the building; every floor is tied to its button by a line.
 *    Choosing a floor slides it out of the building, then the camera lands inside the first room.
 *  - While walking: 3D floor lift, picture deck of the places, view compass, guided tour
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

  /* ---------- 3D lift: a small stack of floors ---------- */
  var lift = $('kLift');
  floors.slice().reverse().forEach(function (f) {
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
   * 3. Places on this floor: a deck of pictures standing in 3D
   * ------------------------------------------------------------------ */
  var strip = $('kRooms');
  function shapeDeck() {
    var mid = strip.scrollLeft + strip.clientWidth / 2;
    Array.prototype.forEach.call(strip.children, function (b) {
      var x = (b.offsetLeft + b.offsetWidth / 2 - mid) / Math.max(1, strip.clientWidth / 2), a = Math.abs(x);
      b.style.transform = 'perspective(900px) translateZ(' + (-Math.min(1.2, a) * 130).toFixed(1) + 'px) rotateY(' + (-clamp(x * 1.7, -1, 1) * 42).toFixed(1) + 'deg)';
    });
  }
  function buildRooms(f) {
    strip.innerHTML = '';
    f.scenes.forEach(function (scene, n) {
      var b = el('button', 'k-room');
      b.type = 'button';
      b.setAttribute('data-id', scene.id);
      var img = el('img');
      img.alt = ''; img.src = thumbOf(scene);
      img.onerror = function () { img.style.visibility = 'hidden'; };
      b.appendChild(img);
      b.appendChild(el('span', null, scene.title || scene.id));
      b.addEventListener('click', function () {
        if (strip.dragged) return;
        app.stopAutoTour();
        if (app.currentScene() !== scene.id) app.go(scene.id);
      });
      strip.appendChild(b);
    });
    body.classList.toggle('k-one-room', f.scenes.length < 2);
    shapeDeck();
  }
  strip.addEventListener('scroll', shapeDeck, { passive: true });
  window.addEventListener('resize', shapeDeck);
  strip.addEventListener('wheel', function (e) { strip.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; e.preventDefault(); }, { passive: false });
  (function () {                                             // dragging the deck with a mouse (touch scrolls natively)
    var from = null;
    strip.addEventListener('pointerdown', function (e) { strip.dragged = false; if (e.pointerType === 'mouse') from = { x: e.clientX, s: strip.scrollLeft }; });
    window.addEventListener('pointermove', function (e) {
      if (!from) return;
      if (Math.abs(e.clientX - from.x) > 6) strip.dragged = true;
      if (strip.dragged) strip.scrollLeft = from.s - (e.clientX - from.x);
    });
    window.addEventListener('pointerup', function () { from = null; });
  })();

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
  viewer.on('viewchange', function (yaw, pitch, hfov) {
    if (atHome) return;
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
      if (on) strip.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - strip.clientWidth / 2, behavior: STILL ? 'auto' : 'smooth' });
    });
    $('chipPark').textContent = floorLine(f);
    buildRadar(sceneId);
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
  updateFloorUI(app.currentScene());
  if (!app.isEditing()) showHome();

  // The opening animation starts when the page is really on screen
  var boot = $('boot');
  if (boot) requestAnimationFrame(function () { setTimeout(function () { boot.classList.add('done'); setTimeout(function () { boot.remove(); }, 600); }, 200); });

  window.Kiosk = { showHome: showHome, enterFloor: enterFloor, floors: floors, building: building };
})();

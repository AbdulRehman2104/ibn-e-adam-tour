/*
 * Saylani IT — Virtual Tour app logic.
 * You normally do NOT need to edit this file. Edit tour-data.js instead.
 * Uses the built-in 360° viewer in assets/js/viewer.js.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ROTATE_SPEED = -2;            // degrees per second (negative = turn right)
  var TOUR_STOP_MS = 9000;          // auto tour: time spent in each room
  var WIDE = window.matchMedia('(min-width: 1100px)');
  var startInEdit = params.has('edit');

  function fatal(msg) { var el = $('fatal'); el.textContent = msg; el.hidden = false; }

  var Engine = window.TourViewer || window.pannellum;
  if (!Engine) { fatal('The 360° viewer (assets/js/viewer.js) could not be loaded. Check that the file was uploaded.'); return; }
  var DATA = window.TOUR_DATA;
  if (!DATA || !Array.isArray(DATA.parks) || !DATA.parks.length) {
    fatal('tour-data.js is missing or has a typo (for example a missing comma or bracket). Press F12 → Console to see the line.');
    return;
  }

  /* ------------------------------------------------------------------
   * 1. Index scenes and check the data for mistakes
   * ------------------------------------------------------------------ */
  var sceneIndex = {};   // id -> { scene, park, order }
  var problems = [];

  DATA.parks.forEach(function (park) {
    park.scenes = park.scenes || [];
    park.scenes.forEach(function (scene, i) {
      if (!scene.id) { problems.push('A scene in "' + park.name + '" has no id.'); return; }
      if (sceneIndex[scene.id]) problems.push('Duplicate scene id "' + scene.id + '".');
      if (!scene.image) problems.push('Scene "' + scene.id + '" has no image.');
      if (scene.type && scene.type !== 'photo' && scene.type !== '360') problems.push('Scene "' + scene.id + '": type must be "photo" or left out (360° photo).');
      sceneIndex[scene.id] = { scene: scene, park: park, order: i };
    });
  });
  DATA.parks.forEach(function (park) {
    if (!park.scenes.length) { if (!DATA.kiosk) problems.push('Park "' + park.name + '" has no rooms yet.'); return; }
    if (!park.firstScene || !sceneIndex[park.firstScene]) {
      if (park.firstScene) problems.push('Park "' + park.name + '": firstScene "' + park.firstScene + '" does not exist — using the first room instead.');
      park.firstScene = park.scenes[0].id;
    }
    park.scenes.forEach(function (scene) {
      if (scene.map && !park.floorPlan) problems.push('Room "' + scene.id + '" has a map position but park "' + park.name + '" has no floorPlan.');
      (scene.hotspots || []).forEach(function (h, n) {
        var where = 'Room "' + scene.id + '", hotspot #' + (n + 1) + ': ';
        if (typeof h.yaw !== 'number' || typeof h.pitch !== 'number') problems.push(where + 'yaw and pitch must be numbers.');
        if (h.type === 'link' && !sceneIndex[h.to]) problems.push(where + 'goes to "' + h.to + '", which does not exist.');
        if (h.type !== 'link' && h.type !== 'info') problems.push(where + 'type must be "link" or "info".');
      });
    });
  });

  var parksWithScenes = DATA.parks.filter(function (p) { return p.scenes.length; });
  var KIOSK = !!DATA.kiosk;                    // touch-screen kiosk mode (see assets/js/kiosk.js)
  if (KIOSK) document.body.classList.add('kiosk');
  if (!parksWithScenes.length) { fatal('No rooms found in tour-data.js.'); return; }

  function thumbFor(scene) {
    if (scene.thumb) return scene.thumb;
    var i = scene.image.lastIndexOf('/');
    return scene.image.slice(0, i + 1) + 'thumbs/' + scene.image.slice(i + 1);
  }
  function normYaw(y) { return ((y + 180) % 360 + 360) % 360 - 180; }
  function round1(n) { return Math.round(n * 10) / 10; }

  /* ------------------------------------------------------------------
   * 2. Hotspots
   * ------------------------------------------------------------------ */
  // Floor marker (laid flat on the floor by the viewer) and the upright info pin
  var PUCK = '<span class="hs-puck" aria-hidden="true"><svg viewBox="0 0 120 120">' +
    '<circle class="p-wave" cx="60" cy="60" r="40"/><circle class="p-disc" cx="60" cy="60" r="38"/><circle class="p-ring" cx="60" cy="60" r="45"/>' +
    '<path class="p-arrow" d="M41 62l19-19 19 19M41 80l19-19 19 19"/></svg></span>';
  // Upright button for a link on a wall, for example a lift door (mount: "wall")
  var DOOR = '<span class="hs-door" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 10l4-4 4 4M8 14l4 4 4-4"/></svg></span>';
  var PIN = '<span class="hs-pin" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 11v6M12 7.2v.1"/></svg></span>';

  function buildHotspot(div, args) {
    div.innerHTML = args.kind === 'link' ? (args.wall ? DOOR : PUCK) : PIN;
    var label = document.createElement('span');
    label.className = 'hs-label';
    label.textContent = args.label;
    div.appendChild(label);
    div.setAttribute('role', 'button');
    div.setAttribute('tabindex', '0');
    div.setAttribute('aria-label', args.kind === 'link' ? 'Go to ' + args.label : 'Info: ' + args.label);
    div.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); div.click(); }
    });
  }

  function toViewerHotspot(h) {
    if (h.type === 'link') {
      var target = sceneIndex[h.to], wall = h.mount === 'wall';
      var hs = {
        // A floor arrow very close to the camera would hide behind the pictures at the bottom:
        // show it a little further along the same line on the floor.
        type: 'scene', sceneId: h.to, pitch: wall || startInEdit ? h.pitch : Math.max(h.pitch, -26), yaw: h.yaw,
        cssClass: 'hs hs-link' + (wall ? ' hs-wall' : ''), createTooltipFunc: buildHotspot,
        createTooltipArgs: { kind: 'link', wall: wall, label: h.label || (target ? target.scene.title : h.to) }
      };
      if (typeof h.targetYaw === 'number') hs.targetYaw = h.targetYaw;
      if (typeof h.targetPitch === 'number') hs.targetPitch = h.targetPitch;
      return hs;
    }
    return {
      type: 'info', pitch: h.pitch, yaw: h.yaw,
      cssClass: 'hs hs-info', createTooltipFunc: buildHotspot,
      createTooltipArgs: { kind: 'info', label: h.title || 'Info' },
      clickHandlerFunc: function () { openInfo(h); }
    };
  }

  /* ------------------------------------------------------------------
   * 3. Viewer
   * ------------------------------------------------------------------ */
  var viewerScenes = {};
  Object.keys(sceneIndex).forEach(function (id) {
    var s = sceneIndex[id].scene, start = s.start || {}, isPhoto = s.type === 'photo';
    viewerScenes[id] = {
      type: isPhoto ? 'photo' : 'equirectangular',
      photoHfov: typeof s.fov === 'number' ? s.fov : 82,
      panorama: s.image,
      outdoor: !!s.outdoor,
      limit: s.limit && s.limit.length === 2 ? s.limit : null,   // [left, right]: turn only this far
      closest: s.closest || 0,                                  // zoom in only this far (a photo with little detail)
      yaw: typeof start.yaw === 'number' ? start.yaw : 0,
      pitch: typeof start.pitch === 'number' ? start.pitch : 0,
      hfov: typeof start.hfov === 'number' ? start.hfov : (isPhoto ? undefined : 100),
      hotSpots: (s.hotspots || []).filter(function (h) {
        return (h.type === 'link' && sceneIndex[h.to]) || h.type === 'info';
      }).map(toViewerHotspot)
    };
  });

  function initialSceneId() {
    var fromHash = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (fromHash && sceneIndex[fromHash]) return fromHash;
    if (KIOSK && DATA.kiosk.homeScene && sceneIndex[DATA.kiosk.homeScene]) return DATA.kiosk.homeScene;
    var wanted = params.get('park') || DATA.defaultPark;
    var park = parksWithScenes.filter(function (p) { return p.id === wanted; })[0] || parksWithScenes[0];
    return park.firstScene;
  }

  var rotating = !startInEdit && !REDUCED_MOTION;
  var firstId = initialSceneId();

  var viewer = Engine.viewer('panorama', {
    default: {
      firstScene: firstId,
      sceneFadeDuration: 700,
      minHfov: 40,
      maxHfov: 120,
      autoRotate: rotating ? ROTATE_SPEED : 0,
      autoRotateInactivityDelay: KIOSK ? 15000 : 6000,
      nadirPatch: DATA.nadirPatch || 0
    },
    scenes: viewerScenes
  });

  /* ------------------------------------------------------------------
   * 4. Brand, park tabs, room list, scene bar
   * ------------------------------------------------------------------ */
  var currentId = firstId;

  if (DATA.brandName) $('brandName').textContent = DATA.brandName;
  if (DATA.logo) {
    $('brandLogo').src = DATA.logo;
    $('brandLogo').alt = DATA.brandName || '';
    $('brandLogo').hidden = false;
    $('brandName').classList.add('with-logo');
  }

  function renderParkTabs() {
    var wrap = $('parkTabs');
    wrap.innerHTML = '';
    var activePark = sceneIndex[currentId].park;
    parksWithScenes.forEach(function (park) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'park-tab' + (park === activePark ? ' active' : '');
      b.setAttribute('aria-pressed', park === activePark ? 'true' : 'false');
      var name = document.createElement('span'); name.className = 'park-name'; name.textContent = park.name;
      var city = document.createElement('span'); city.className = 'park-city';
      city.textContent = (park.city || '') + ' · ' + park.scenes.length + (park.scenes.length === 1 ? ' room' : ' rooms');
      b.appendChild(name); b.appendChild(city);
      b.addEventListener('click', function () {
        stopAutoTour();
        if (park !== sceneIndex[currentId].park) go(park.firstScene);
      });
      wrap.appendChild(b);
    });
  }

  function renderRoomList() {
    var list = $('roomList');
    list.innerHTML = '';
    var park = sceneIndex[currentId].park;
    park.scenes.forEach(function (scene, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'room' + (scene.id === currentId ? ' active' : '');
      if (scene.id === currentId) b.setAttribute('aria-current', 'true');
      var thumb = document.createElement('span');
      thumb.className = 'room-thumb';
      thumb.setAttribute('data-n', String(i + 1));
      var img = document.createElement('img');
      img.loading = 'lazy'; img.alt = ''; img.src = thumbFor(scene);
      img.onerror = function () { img.remove(); thumb.classList.add('no-img'); };
      thumb.appendChild(img);
      var title = document.createElement('span');
      title.className = 'room-title';
      title.textContent = scene.title || scene.id;
      b.appendChild(thumb); b.appendChild(title);
      b.addEventListener('click', function () {
        stopAutoTour();
        go(scene.id);
        if (!WIDE.matches) closeDrawer();
      });
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  var lastPark = null;
  function updateUI(id) {
    currentId = id;
    var entry = sceneIndex[id];
    $('chipPark').textContent = entry.park.name;
    $('chipScene').textContent = entry.scene.title || id;
    var multi = entry.park.scenes.length > 1;
    $('prevBtn').disabled = !multi;
    $('nextBtn').disabled = !multi;
    document.title = (entry.scene.title ? entry.scene.title + ' · ' : '') + (DATA.title || 'Virtual Tour');
    try { history.replaceState(null, '', location.pathname + location.search + '#' + encodeURIComponent(id)); } catch (e) { /* sandboxed */ }
    renderParkTabs();
    renderRoomList();
    closeInfo();
    if (entry.park !== lastPark) { lastPark = entry.park; buildMap(); }
    updateMapPins();
    if (editOn) updateEditPanel();
  }

  function go(id, opts) {
    if (!sceneIndex[id] || id === currentId) return;
    if (opts && opts.cut) viewer.loadScene(id);             // no movement (used behind the home screen)
    else if (viewer.travelTo) viewer.travelTo(id);          // walk next door, or fly over to a room further away
    else viewer.loadScene(id);
  }

  function neighbour(dir) {
    var entry = sceneIndex[currentId], scenes = entry.park.scenes;
    return scenes[(entry.order + dir + scenes.length) % scenes.length];
  }

  viewer.on('scenechange', function (id) {
    if (sceneIndex[id]) updateUI(id);
    if (viewer.setPlanet) $('planetBtn').hidden = viewer.isLimited(id);      // no all-round view of a photo with a hidden part
  });
  viewer.on('load', function () {
    if (rotating) viewer.startAutoRotate(touring ? ROTATE_SPEED * 2.5 : ROTATE_SPEED); else viewer.stopAutoRotate();
  });
  viewer.on('error', function (msg) { if (editOn) toast(String(msg)); });
  viewer.on('viewchange', function (yaw) { updateCone(yaw); });
  viewer.on('interact', function () { stopAutoTour(); hideHint(); });

  window.addEventListener('hashchange', function () {
    var id = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (sceneIndex[id] && id !== currentId) go(id);
  });

  $('prevBtn').addEventListener('click', function () { stopAutoTour(); go(neighbour(-1).id, { walk: true }); });
  $('nextBtn').addEventListener('click', function () { stopAutoTour(); go(neighbour(1).id, { walk: true }); });

  /* ------------------------------------------------------------------
   * 5. Drawer
   * ------------------------------------------------------------------ */
  function openDrawer() {
    document.body.classList.add('drawer-open');
    $('menuBtn').setAttribute('aria-expanded', 'true');
    $('scrim').hidden = WIDE.matches;
  }
  function closeDrawer() {
    document.body.classList.remove('drawer-open');
    $('menuBtn').setAttribute('aria-expanded', 'false');
    $('scrim').hidden = true;
  }
  $('menuBtn').addEventListener('click', function () {
    if (document.body.classList.contains('drawer-open')) closeDrawer(); else openDrawer();
  });
  $('closeDrawer').addEventListener('click', closeDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  if (WIDE.matches && !startInEdit && !KIOSK) openDrawer();

  /* ------------------------------------------------------------------
   * 6. Info card
   * ------------------------------------------------------------------ */
  function openInfo(h) {
    stopAutoTour();
    $('infoTitle').textContent = h.title || '';
    $('infoText').textContent = h.text || '';
    var img = $('infoImg');
    if (h.image) { img.src = h.image; img.alt = h.title || ''; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
    var link = $('infoLink');
    if (h.url && !KIOSK) { link.href = h.url; link.hidden = false; } else { link.hidden = true; link.removeAttribute('href'); }
    $('infoCard').hidden = false;
  }
  function closeInfo() { $('infoCard').hidden = true; }
  $('infoClose').addEventListener('click', closeInfo);

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('infoCard').hidden) closeInfo();
    else if ($('map').classList.contains('expanded')) setMapExpanded(false);
    else if (document.body.classList.contains('drawer-open') && !WIDE.matches) closeDrawer();
  });

  /* ------------------------------------------------------------------
   * 7. Toolbar: auto-rotate, auto tour, zoom, share, fullscreen
   * ------------------------------------------------------------------ */
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  function setRotate(on) {
    rotating = on;
    $('rotateBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) viewer.startAutoRotate(touring ? ROTATE_SPEED * 2.5 : ROTATE_SPEED); else viewer.stopAutoRotate();
  }
  $('rotateBtn').setAttribute('aria-pressed', rotating ? 'true' : 'false');
  $('rotateBtn').addEventListener('click', function () { stopAutoTour(); setRotate(!rotating); });

  // Auto tour: visits the places listed in kiosk.tour (or every room of every park) on its own
  var allIds = [];
  DATA.parks.forEach(function (p) { p.scenes.forEach(function (s) { allIds.push(s.id); }); });
  var stops = ((KIOSK && DATA.kiosk.tour) || []).filter(function (id) { return sceneIndex[id]; });
  if (stops.length < 2) stops = null;
  function nextStop() {
    if (!stops) return null;
    var n = stops.indexOf(currentId), i = allIds.indexOf(currentId);
    if (n >= 0) return stops[(n + 1) % stops.length];
    for (var k = 1; k <= allIds.length; k++) { var id = allIds[(i + k) % allIds.length]; if (stops.indexOf(id) >= 0) return id; }
    return stops[0];
  }
  var touring = false, tourTimer = null, tourListeners = [];
  function setTourButton() {
    document.body.classList.toggle('touring', touring);
    $('tourBtn').setAttribute('aria-pressed', touring ? 'true' : 'false');
    $('tourBtn').title = touring ? 'Stop auto tour' : 'Start auto tour';
    $('tourBtn').setAttribute('aria-label', $('tourBtn').title);
  }
  function startAutoTour() {
    if (touring) return;
    touring = true;
    setTourButton();
    setRotate(true);
    tourListeners.forEach(function (fn) { fn(currentId, TOUR_STOP_MS); });
    tourTimer = setTimeout(tourStep, TOUR_STOP_MS);
  }
  function tourStep() {
    if (!touring) return;
    var entry = sceneIndex[currentId];
    var nextId = nextStop();
    if (nextId) { /* listed tour */ }
    else if (entry.order + 1 < entry.park.scenes.length) nextId = entry.park.scenes[entry.order + 1].id;
    else {
      var pi = parksWithScenes.indexOf(entry.park);
      nextId = parksWithScenes[(pi + 1) % parksWithScenes.length].firstScene;
    }
    if (nextId !== currentId) go(nextId);
    tourListeners.forEach(function (fn) { fn(nextId, TOUR_STOP_MS); });
    tourTimer = setTimeout(tourStep, TOUR_STOP_MS);
  }
  function stopAutoTour() {
    if (!touring) return;
    touring = false;
    clearTimeout(tourTimer);
    setTourButton();
    if (rotating) viewer.startAutoRotate(ROTATE_SPEED);
  }
  $('tourBtn').addEventListener('click', function () { if (touring) stopAutoTour(); else startAutoTour(); });
  setTourButton();

  $('zoomIn').addEventListener('click', function () { stopAutoTour(); viewer.setHfov(viewer.getHfov() - 15, 300); });
  $('zoomOut').addEventListener('click', function () { stopAutoTour(); viewer.setHfov(viewer.getHfov() + 15, 300); });

  // Little-planet view
  if (viewer.canPlanet && viewer.canPlanet()) {
    $('planetBtn').hidden = false;
    $('planetBtn').addEventListener('click', function () { stopAutoTour(); viewer.setPlanet(!viewer.isPlanet()); });
    viewer.on('planet', function (on) {
      $('planetBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
      document.body.classList.toggle('planet', on);
    });
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      toast(ok ? okMsg : 'Copy was blocked — select the text in the box and copy it.');
    }
    try {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
      else fallback();
    } catch (err) { fallback(); }
  }

  $('shareBtn').addEventListener('click', function () {
    copyText(location.href.split('#')[0] + '#' + encodeURIComponent(currentId), 'Link to this room copied');
  });

  var app = $('app');
  if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) $('fullscreenBtn').hidden = true;
  $('fullscreenBtn').addEventListener('click', function () {
    try {
      var inFs = document.fullscreenElement || document.webkitFullscreenElement;
      var r = inFs ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
                   : (app.requestFullscreen || app.webkitRequestFullscreen).call(app);
      if (r && r.catch) r.catch(function () { toast('Fullscreen is not allowed here.'); });
    } catch (err) { toast('Fullscreen is not allowed here.'); }
  });

  // first-visit hint
  var hintTimer;
  function hideHint() { $('hint').classList.remove('show'); }
  if (KIOSK) $('hint').textContent = 'Touch and drag to look around · tap the arrows to walk';
  if (!startInEdit && !KIOSK) {
    setTimeout(function () { $('hint').classList.add('show'); }, 900);
    hintTimer = setTimeout(hideHint, 6500);
  }

  /* ------------------------------------------------------------------
   * 8. Floor plan map (2D / 3D)
   * ------------------------------------------------------------------ */
  var mapEl = $('map'), mapPins = $('mapPins'), mapCone = null, rz = -25;

  function currentPlanPark() { var p = sceneIndex[currentId].park; return p.floorPlan ? p : null; }

  function buildMap() {
    var park = currentPlanPark();
    $('mapBtn').hidden = !park;
    if (!park) { mapEl.hidden = true; setMapExpanded(false); return; }
    mapEl.hidden = false;
    $('mapTitle').textContent = park.name;
    $('mapImg').src = park.floorPlan;
    mapPins.innerHTML = '';
    mapCone = document.createElement('div');
    mapCone.className = 'map-cone';
    mapCone.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 50 L22 6 A52 52 0 0 1 78 6 Z"/></svg>';
    mapPins.appendChild(mapCone);
    park.scenes.forEach(function (scene) {
      if (!scene.map) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'map-pin';
      b.style.left = scene.map.x + '%';
      b.style.top = scene.map.y + '%';
      b.setAttribute('data-id', scene.id);
      b.setAttribute('aria-label', 'Go to ' + (scene.title || scene.id));
      b.innerHTML = '<span class="pin-dot"></span><span class="pin-label"></span>';
      b.querySelector('.pin-label').textContent = scene.title || scene.id;
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        stopAutoTour();
        go(scene.id);
        if (!WIDE.matches) setMapExpanded(false);
      });
      mapPins.appendChild(b);
    });
  }

  function updateMapPins() {
    mapPins.querySelectorAll('.map-pin').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-id') === currentId);
    });
    var sc = sceneIndex[currentId].scene;
    if (mapCone) {
      mapCone.hidden = !sc.map;
      if (sc.map) { mapCone.style.left = sc.map.x + '%'; mapCone.style.top = sc.map.y + '%'; }
    }
    updateCone(viewer.getYaw());
  }

  function updateCone(yaw) {
    if (!mapCone || mapCone.hidden) return;
    var sc = sceneIndex[currentId] && sceneIndex[currentId].scene;
    if (!sc || !sc.map) return;
    mapCone.style.transform = 'translate(-50%, -50%) rotate(' + ((sc.map.heading || 0) + yaw).toFixed(1) + 'deg)';
  }

  function setMapExpanded(on) {
    mapEl.classList.toggle('expanded', on);
    $('mapScrim').hidden = !on;
    $('mapBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('mapSizeBtn').setAttribute('aria-label', on ? 'Make map smaller' : 'Enlarge map');
  }
  function setMap3D(on) {
    mapEl.classList.toggle('is-3d', on);
    $('map3dBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('map3dBtn').textContent = on ? '2D' : '3D';
  }
  $('mapBtn').addEventListener('click', function () {
    stopAutoTour();
    setMapExpanded(!mapEl.classList.contains('expanded'));
  });
  $('mapSizeBtn').addEventListener('click', function () { setMapExpanded(!mapEl.classList.contains('expanded')); });
  $('map3dBtn').addEventListener('click', function () {
    var on = !mapEl.classList.contains('is-3d');
    setMap3D(on);
    if (on && !mapEl.classList.contains('expanded')) setMapExpanded(true);
  });
  $('mapScrim').addEventListener('click', function () { setMapExpanded(false); });

  // drag to turn the 3D map
  (function () {
    var vp = $('mapViewport'), start = null;
    vp.style.setProperty('--rz', rz + 'deg');
    vp.addEventListener('pointerdown', function (e) {
      if (!mapEl.classList.contains('is-3d')) return;
      start = { x: e.clientX, rz: rz };
      try { vp.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    vp.addEventListener('pointermove', function (e) {
      if (!start) return;
      rz = start.rz + (e.clientX - start.x) * 0.4;
      vp.style.setProperty('--rz', rz.toFixed(1) + 'deg');
    });
    function end() { start = null; }
    vp.addEventListener('pointerup', end);
    vp.addEventListener('pointercancel', end);
  })();

  /* ------------------------------------------------------------------
   * 9. Edit mode — pick hotspot and map positions by clicking
   * ------------------------------------------------------------------ */
  var editOn = false, editReady = false;
  var picked = null, mapPicked = null, tempMarkerScene = null;

  function updateEditPanel() {
    $('editScene').textContent = currentId;
    var sel = $('editTarget'), keep = sel.value;
    sel.innerHTML = '';
    parksWithScenes.forEach(function (park) {
      var group = document.createElement('optgroup');
      group.label = park.name;
      park.scenes.forEach(function (s) {
        if (s.id === currentId) return;
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = (s.title || s.id) + '  (' + s.id + ')';
        group.appendChild(o);
      });
      if (group.children.length) sel.appendChild(group);
    });
    var found = false;
    for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === keep) found = true;
    if (found) sel.value = keep;
    else if (sel.options.length) {
      var n = neighbour(1);
      sel.value = n && n.id !== currentId ? n.id : sel.options[0].value;
    }
    removeTempMarker();
    picked = null;
    $('editYaw').textContent = '–';
    $('editPitch').textContent = '–';
  }

  function removeTempMarker() {
    if (tempMarkerScene) {
      try { viewer.removeHotSpot('__edit_marker', tempMarkerScene); } catch (err) { /* ignore */ }
      tempMarkerScene = null;
    }
  }

  function snippet(kind) {
    if (kind === 'start') {
      return 'start: { yaw: ' + round1(normYaw(viewer.getYaw())) + ', pitch: ' + round1(viewer.getPitch()) +
             ', hfov: ' + Math.round(viewer.getHfov()) + ' },';
    }
    if (kind === 'map') {
      if (!mapPicked) return null;
      return 'map: { x: ' + mapPicked.x + ', y: ' + mapPicked.y + ', heading: ' + Math.round(normYaw(-viewer.getYaw())) + ' },';
    }
    if (!picked) return null;
    if (kind === 'link') {
      var to = $('editTarget').value;
      var label = sceneIndex[to] ? sceneIndex[to].scene.title : to;
      return '{ type: "link", to: "' + to + '", yaw: ' + picked.yaw + ', pitch: ' + picked.pitch +
             ', label: "' + String(label).replace(/"/g, '\\"') + '" },';
    }
    return '{ type: "info", yaw: ' + picked.yaw + ', pitch: ' + picked.pitch +
           ', title: "Title here", text: "Description here" },';
  }

  function prepareEdit() {
    editReady = true;
    var checks = $('problemList');
    function addProblem(text) {
      var okLine = checks.querySelector('.ok');
      if (okLine) okLine.remove();
      var li = document.createElement('li');
      li.textContent = text;
      checks.appendChild(li);
      $('checkCount').textContent = '(' + checks.querySelectorAll('li').length + ' to fix)';
      $('editChecks').open = true;
    }
    var ok = document.createElement('li');
    ok.className = 'ok';
    ok.textContent = 'No problems found in tour-data.js.';
    checks.appendChild(ok);
    problems.forEach(addProblem);
    Object.keys(sceneIndex).forEach(function (id) {       // check that every photo exists
      var s = sceneIndex[id].scene;
      if (!s.image || /\.js(\?.*)?$/i.test(s.image)) return;   // packed photos are checked when opened
      var probe = new Image();
      probe.onerror = function () { addProblem('Photo not found for "' + id + '": ' + s.image); };
      probe.src = s.image;
    });

    var pano = $('panorama'), down = null;
    pano.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; }, true);
    pano.addEventListener('pointerup', function (e) {
      if (!editOn || !down) return;
      var moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);
      down = null;
      if (moved > 6) return;                                  // a drag, not a click
      if (e.target.closest && e.target.closest('.hs')) return;
      var c = viewer.mouseEventToCoords(e);                   // [pitch, yaw]
      picked = { pitch: round1(c[0]), yaw: round1(normYaw(c[1])) };
      $('editYaw').textContent = picked.yaw;
      $('editPitch').textContent = picked.pitch;
      removeTempMarker();
      viewer.addHotSpot({ id: '__edit_marker', pitch: picked.pitch, yaw: picked.yaw, cssClass: 'hs-temp' }, currentId);
      tempMarkerScene = currentId;
      $('editOutput').value = snippet('link');
    }, true);

    $('mapImg').addEventListener('click', function (e) {
      if (!editOn) return;
      if (mapEl.classList.contains('is-3d')) { toast('Switch the map to 2D to pick a position.'); return; }
      var r = e.currentTarget.getBoundingClientRect();
      mapPicked = { x: round1((e.clientX - r.left) / r.width * 100), y: round1((e.clientY - r.top) / r.height * 100) };
      var mark = $('mapMark');
      mark.style.left = mapPicked.x + '%'; mark.style.top = mapPicked.y + '%'; mark.hidden = false;
      $('editOutput').value = snippet('map');
    });

    $('editTarget').addEventListener('change', function () { if (picked) $('editOutput').value = snippet('link'); });
    document.querySelectorAll('[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-copy');
        var text = snippet(kind);
        if (!text) { toast(kind === 'map' ? 'First click this room\'s spot on the 2D map.' : 'First click a spot in the photo.'); return; }
        $('editOutput').value = text;
        copyText(text, 'Copied — paste it into tour-data.js');
      });
    });
    $('editClose').addEventListener('click', function () { setEdit(false); });
  }

  function setEdit(on) {
    if (on && !editReady) prepareEdit();
    editOn = on;
    document.body.classList.toggle('editing', on);
    $('editPanel').hidden = !on;
    if (on) {
      stopAutoTour();
      setRotate(false);
      hideHint();
      updateEditPanel();
    } else {
      removeTempMarker();
      $('mapMark').hidden = true;
    }
  }

  /* ------------------------------------------------------------------
   * 10. Start
   * ------------------------------------------------------------------ */
  updateUI(firstId);
  if (startInEdit) setEdit(true);
  if (problems.length && window.console) console.warn('[Virtual tour] Problems in tour-data.js:\n- ' + problems.join('\n- '));

  window.TourApp = {
    viewer: viewer,
    go: go,
    setEdit: setEdit,
    isEditing: function () { return editOn; },
    startAutoTour: startAutoTour,
    stopAutoTour: stopAutoTour,
    isTouring: function () { return touring; },
    tourStops: function () { return stops || allIds; },
    tourLength: function () { return (stops || allIds).length * (TOUR_STOP_MS + 2500); },
    onTourStop: function (fn) { tourListeners.push(fn); },
    setRotate: setRotate,
    closeInfo: closeInfo,
    showHint: function () { $('hint').classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(hideHint, 5000); },
    data: DATA,
    sceneInfo: function (id) { return sceneIndex[id]; },
    parks: function () { return parksWithScenes; },
    currentScene: function () { return currentId; }
  };
})();

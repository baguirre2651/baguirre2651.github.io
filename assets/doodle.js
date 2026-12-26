/* The closing doodle. The painter (doodles-inspo/painter) draws its scenes
   into home.html; this file only steps through them.

   Each scene group says which beats it plays (data-beats="hi gn"). A beat
   lasts 5 seconds while the drawing is on screen, then the next one comes,
   in the order the painter stacked them. The drawing opens on hi or gn by
   the visitor's own clock. Tapping the sun, the moon or an empty part of a
   scene moves on straight away; tapping me at home changes my outfit, and
   in a scene of my own it moves on too. Motion holds while keyboard focus is
   inside, and for visitors who ask for less motion it only moves when
   tapped. */
(function () {
  var doodle = document.querySelector('.doodle');
  var svg = doodle && doodle.querySelector('.doodle__svg');
  if (!svg) return;

  var beats = [];
  Array.prototype.forEach.call(svg.querySelectorAll('.dd-scene'), function (scene) {
    (scene.getAttribute('data-beats') || '').split(/\s+/).forEach(function (name) {
      if (name) beats.push({ name: name, scene: scene });
    });
  });
  if (!beats.length) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var current = -1;

  // Later scenes are drawn with data-href so the page doesn't load them up
  // front; each is fetched a beat before it plays.
  function wake(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-href]'), function (img) {
      var worn = img.closest('[data-outfit]');
      if (worn && worn !== root && !worn.classList.contains('is-on')) return;  // outfits he isn't wearing load in wear()
      img.setAttribute('href', img.getAttribute('data-href'));
      img.removeAttribute('data-href');
    });
  }

  // Calls done once every image the scene is using has arrived (or failed),
  // or after 12 seconds. Until then a scene holds on its first frames
  // (is-loading): on a phone's connection its boil would blink with holes.
  function whenLoaded(scene, done) {
    wake(scene);
    var urls = {}, left = 1, finished = false;
    function finish() { if (!finished) { finished = true; done(); } }
    function one() { left -= 1; if (!left) finish(); }
    Array.prototype.forEach.call(scene.querySelectorAll('image[href]'), function (img) {
      var url = img.getAttribute('href');
      if (urls[url]) return;
      urls[url] = true;
      left += 1;
      var probe = new Image();
      probe.onload = probe.onerror = one;
      probe.src = url;
    });
    setTimeout(finish, 12000);
    one();
  }
  function settle(scene) {
    if (scene.settled) return;
    scene.classList.add('is-loading');
    whenLoaded(scene, function () { scene.settled = true; scene.classList.remove('is-loading'); });
  }

  // ---- outfits: the home scene holds one group per outfit
  var outfits = [];
  Array.prototype.forEach.call(svg.querySelectorAll('.dd-outfit'), function (el) {
    var name = el.getAttribute('data-outfit');
    if (outfits.indexOf(name) < 0) outfits.push(name);
  });
  var outfit = 0;
  // Putting an outfit on restarts its 4-frame boil; set it back in step with
  // the face under it, or the sunglasses and the eyes drift apart (WebKit).
  function inStep(root) {
    if (!root || !root.getAnimations) return;
    var boils = root.getAnimations({ subtree: true }).filter(function (a) { return a.animationName === 'dd-boil'; });
    var t = null;
    boils.forEach(function (a) { if (t === null && a.startTime !== null) t = a.startTime; });
    if (t !== null) boils.forEach(function (a) { a.startTime = t; });
  }
  function wear(i) {
    if (!outfits.length) return;
    outfit = (i + outfits.length) % outfits.length;
    var name = outfits[outfit];
    Array.prototype.forEach.call(svg.querySelectorAll('[data-outfit]'), function (el) {
      var on = el.getAttribute('data-outfit') === name;
      el.classList.toggle('is-on', on);
      if (on) wake(el);
    });
    var next = outfits[(outfit + 1) % outfits.length];  // the next outfit loads ahead of the tap
    Array.prototype.forEach.call(svg.querySelectorAll('[data-outfit="' + next + '"]'), wake);
    inStep(svg.querySelector('.dd-outfit') && svg.querySelector('.dd-outfit').closest('.dd-scene'));
  }

  // ---- the wave: out, four swings, home. It turns about the shoulder the
  // painter wrote into the drawing (data-pivot).
  var sineOut = 'cubic-bezier(0.39, 0.575, 0.565, 1)';
  var sineInOut = 'cubic-bezier(0.37, 0, 0.63, 1)';
  var WAVE = [[0, 0, sineOut], [0.2, -14, sineInOut], [0.44, 7, sineInOut], [0.68, -14, sineInOut],
              [0.92, 7, sineInOut], [1.16, -14, sineOut], [1.41, 0]];
  function wave(root, beat) {
    if (calm || !svg.animate) return;
    Array.prototype.forEach.call(root.querySelectorAll('.dd-arm'), function (arm) {
      var on = (arm.getAttribute('data-wave-on') || '').split(/\s+/);
      if (beat && on.indexOf(beat) < 0) return;
      if (arm.waving) return;
      var pivot = (arm.getAttribute('data-pivot') || '0 0').split(' ');
      arm.style.transformBox = 'view-box';
      arm.style.transformOrigin = pivot[0] + 'px ' + pivot[1] + 'px';
      arm.waving = arm.animate(WAVE.map(function (k) {
        return { offset: k[0] / 1.41, transform: 'rotate(' + k[1] + 'deg)', easing: k[2] || 'linear' };
      }), { duration: 1410 });
      arm.waving.onfinish = arm.waving.oncancel = function () { arm.waving = null; };
    });
  }
  function waveSoon(beat) { setTimeout(function () { wave(svg, beat); }, 500); }

  // ---- beats
  var labelled = svg.querySelectorAll('.dd-toggle, .dd-next');
  function show(i) {
    var prev = beats[current];
    var next = beats[i];
    current = i;
    if (prev && i === 0) wear(outfit + 1);  // each time round, a new outfit
    doodle.setAttribute('data-beat', next.name);
    settle(next.scene);
    if (prev && prev.scene !== next.scene) {
      var old = prev.scene;
      old.classList.add('is-leaving');  // stays put under the new scene while it fades in
      old.classList.remove('is-on');
      svg.appendChild(next.scene);  // the incoming scene on top; re-inserting it restarts its motion
      next.scene.classList.remove('is-live');
      next.scene.getBoundingClientRect();
      next.scene.classList.add('is-on', 'is-live');
      setTimeout(function () {
        if (!old.classList.contains('is-on')) old.classList.remove('is-leaving', 'is-live');
      }, 800);
    } else {
      next.scene.classList.add('is-on', 'is-live');
    }
    if (prev) waveSoon(next.name);
    Array.prototype.forEach.call(labelled, function (el) { el.setAttribute('aria-label', 'Next scene'); });
  }

  var timer = null, onScreen = false, held = false, frozen = false;
  function schedule() {
    clearTimeout(timer);
    var from = current, next = (current + 1) % beats.length;
    if (onScreen) settle(beats[next].scene);  // the next scene loads while this one plays, or before a tap
    if (!calm && !frozen && onScreen && !held && !document.hidden) {
      timer = setTimeout(function go() {
        if (current !== from) return;
        if (!beats[next].scene.settled) { timer = setTimeout(go, 200); return; }  // still arriving: stay here a little longer
        show(next);
        schedule();
      }, 5000);
    }
  }
  function advance() { show((current + 1) % beats.length); schedule(); }

  var hour = new Date().getHours();
  var night = hour < 6 || hour >= 19;
  var start = 0;
  beats.forEach(function (b, i) { if (night && b.name === 'gn') start = i; });
  wear(0);
  show(start);

  if ('IntersectionObserver' in window) {
    var waved = false;
    new IntersectionObserver(function (entries) {
      var was = onScreen;
      onScreen = entries[0].isIntersecting;
      if (onScreen && !waved) { waved = true; setTimeout(function () { wave(svg, beats[current].name); }, 300); }
      if (onScreen !== was) schedule();  // a re-report with nothing changed mustn't restart the beat
    }, { threshold: 0.4 }).observe(doodle);
  }
  document.addEventListener('visibilitychange', schedule);
  var card = doodle.querySelector('.doodle__card') || doodle;
  // Only keyboard focus holds it: a tap focuses the sun too, and must not stop the beats.
  var byPointer = false;
  card.addEventListener('pointerdown', function () { byPointer = true; }, true);
  document.addEventListener('keydown', function () { byPointer = false; }, true);
  card.addEventListener('focusin', function () {
    if (!byPointer && !held) { held = true; schedule(); }
  });
  card.addEventListener('focusout', function (e) {
    if (held && !card.contains(e.relatedTarget)) { held = false; schedule(); }
  });

  // After Enter, focus moves to the new scene's own button, so the next Enter works.
  function refocus() {
    var scene = beats[current].scene;
    var side = beats[current].name === 'gn' ? '.dd-night' : '.dd-day';
    var el = scene.querySelector(side + ' .dd-toggle') || scene.querySelector('.dd-toggle, .dd-next');
    if (el && el.focus) el.focus();
  }
  function onActivate(el, fn) {
    el.addEventListener('click', fn);
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); refocus(); }
    });
  }
  Array.prototype.forEach.call(labelled, function (el) { onActivate(el, advance); });
  Array.prototype.forEach.call(svg.querySelectorAll('.dd-me'), function (me) {
    var dressable = !!me.closest('.dd-scene').querySelector('.dd-outfit');
    me.addEventListener('mouseenter', function () { wave(me); });
    me.addEventListener('click', function () {
      if (dressable) { wear(outfit + 1); wave(me); } else advance();  // his outfit is the scene's own there
    });
  });

  // For the painter's preview tool and the page tests.
  window.doodleScenes = {
    beats: beats.map(function (b) { return b.name; }),
    show: function (name) {
      beats.forEach(function (b, i) { if (b.name === name) show(i); });
      schedule();
    },
    wear: function (name) { wear(outfits.indexOf(name)); },
    outfits: outfits,
    freeze: function (on) { frozen = on !== false; schedule(); }
  };
})();

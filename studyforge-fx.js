/* STUDYFORGE FX — Theme-reactive ambient light rays, cursor spotlight illumination,
   3D tilt flashcards, scroll-triggered slide choreography, and telemetry CountUp.
   Zero external dependencies; honors prefers-reduced-motion. */
(function () {
  "use strict";

  var REDUCED = false;
  try {
    REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) { REDUCED = false; }

  /* ---------- 1. Ambient Canvas Light Rays & Atmospheric Grid ---------- */
  function initAmbientCanvas() {
    var canvas = document.getElementById("sfAmbientCanvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var w = 0, h = 0, dpr = 1, raf = null, running = true;
    var pointer = { x: 0.65, y: 0.15, tx: 0.65, ty: 0.15 };
    var palette = { accent: "#ff6b1a", accent2: "#ffb26b", isLight: false };

    function readThemePalette() {
      var cs = getComputedStyle(document.documentElement);
      var a1 = cs.getPropertyValue("--accent").trim() || "#ff6b1a";
      var a2 = cs.getPropertyValue("--accent2").trim() || "#ffb26b";
      var theme = document.documentElement.dataset.theme || "midnight";
      palette.accent = a1;
      palette.accent2 = a2;
      palette.isLight = theme === "light" || theme === "vintage";
    }

    function hexToRgb(hex) {
      var m = String(hex).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
      if (!m) return [255, 107, 26];
      var s = m[1];
      if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
      var n = parseInt(s, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = Math.min(window.innerHeight, 980);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    var particles = [];
    for (var i = 0; i < 28; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 0.00018,
        vy: -0.0001 - Math.random() * 0.00022,
        a: 0.14 + Math.random() * 0.35
      });
    }

    function draw(time) {
      if (!running) return;
      var t = (time || 0) * 0.001;
      pointer.x += (pointer.tx - pointer.x) * 0.045;
      pointer.y += (pointer.ty - pointer.y) * 0.045;

      ctx.clearRect(0, 0, w, h);

      var rgb1 = hexToRgb(palette.accent);
      var rgb2 = hexToRgb(palette.accent2);
      var alphaBase = palette.isLight ? 0.08 : 0.14;

      /* Volumetric top light-ray fan (ReactBits LightRays inspired) */
      var originX = w * (0.52 + (pointer.x - 0.5) * 0.18);
      var originY = -h * 0.12;
      var rayCount = 7;

      ctx.save();
      ctx.globalCompositeOperation = palette.isLight ? "multiply" : "screen";
      for (var r = 0; r < rayCount; r++) {
        var norm = (r / (rayCount - 1)) - 0.5;
        var sway = Math.sin(t * 0.42 + r * 1.15) * 0.06;
        var angle = Math.PI * 0.5 + norm * 0.78 + sway;
        var spread = 0.09 + (r % 2) * 0.05;
        var len = Math.max(w, h) * 1.18;

        var x1 = originX + Math.cos(angle - spread) * len;
        var y1 = originY + Math.sin(angle - spread) * len;
        var x2 = originX + Math.cos(angle + spread) * len;
        var y2 = originY + Math.sin(angle + spread) * len;

        var grad = ctx.createLinearGradient(originX, originY, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
        var c = r % 2 === 0 ? rgb1 : rgb2;
        var fade = alphaBase * (0.55 + 0.45 * Math.sin(t * 0.7 + r));
        grad.addColorStop(0, "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (fade * 1.25).toFixed(3) + ")");
        grad.addColorStop(0.45, "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (fade * 0.42).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(" + c[0] + "," + c[1] + "," + c[2] + ",0)");

        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }

      /* Subtle floating embers / dust motes */
      if (!REDUCED) {
        for (var p = 0; p < particles.length; p++) {
          var pt = particles[p];
          pt.x += pt.vx;
          pt.y += pt.vy;
          if (pt.y < -0.05) { pt.y = 1.05; pt.x = Math.random(); }
          if (pt.x < 0) pt.x = 1;
          if (pt.x > 1) pt.x = 0;
          ctx.beginPath();
          ctx.arc(pt.x * w, pt.y * h, pt.r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(" + rgb2[0] + "," + rgb2[1] + "," + rgb2[2] + "," + (pt.a * (palette.isLight ? 0.35 : 0.7)).toFixed(3) + ")";
          ctx.fill();
        }
      }
      ctx.restore();

      if (!REDUCED) raf = requestAnimationFrame(draw);
    }

    readThemePalette();
    resize();
    draw(0);

    window.addEventListener("resize", function () {
      resize();
      if (REDUCED) draw(0);
    }, { passive: true });

    window.addEventListener("pointermove", function (e) {
      pointer.tx = e.clientX / Math.max(1, window.innerWidth);
      pointer.ty = e.clientY / Math.max(1, window.innerHeight);
    }, { passive: true });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        running = false;
        if (raf) cancelAnimationFrame(raf);
      } else {
        running = true;
        if (!REDUCED) raf = requestAnimationFrame(draw);
      }
    });

    var themeSel = document.getElementById("themeSelect");
    if (themeSel) {
      themeSel.addEventListener("change", function () {
        setTimeout(function () {
          readThemePalette();
          if (REDUCED) draw(0);
        }, 20);
      });
    }
  }

  /* ---------- 2. Cursor-Tracked Spotlight Cards ---------- */
  function initSpotlights() {
    if (REDUCED) return;
    var activeCard = null;
    var pending = false;
    var lastX = 0, lastY = 0;

    function update() {
      pending = false;
      if (!activeCard) return;
      var rect = activeCard.getBoundingClientRect();
      activeCard.style.setProperty("--mx", (lastX - rect.left).toFixed(1) + "px");
      activeCard.style.setProperty("--my", (lastY - rect.top).toFixed(1) + "px");
    }

    document.addEventListener("pointermove", function (e) {
      var card = e.target && e.target.closest ? e.target.closest(".sf-spotlight") : null;
      if (activeCard && activeCard !== card) {
        activeCard.classList.remove("is-lit");
      }
      activeCard = card;
      if (!card) return;
      card.classList.add("is-lit");
      lastX = e.clientX;
      lastY = e.clientY;
      if (!pending) {
        pending = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
  }

  /* ---------- 3. 3D Specular Tilt on Flashcards ---------- */
  function bindCardTilt(wrapId, innerId, btnId) {
    var wrap = document.getElementById(wrapId);
    var inner = document.getElementById(innerId);
    var btn = document.getElementById(btnId);
    if (!wrap || !inner || !btn) return;

    wrap.addEventListener("pointermove", function (e) {
      if (btn.classList.contains("flipped") || wrap.classList.contains("is-liquid") || wrap.classList.contains("is-grabbing")) {
        wrap.style.setProperty("--tilt-x", "0deg");
        wrap.style.setProperty("--tilt-y", "0deg");
        return;
      }
      var r = wrap.getBoundingClientRect();
      var px = (e.clientX - r.left) / Math.max(1, r.width);
      var py = (e.clientY - r.top) / Math.max(1, r.height);
      var rx = ((0.5 - py) * 9).toFixed(2) + "deg";
      var ry = ((px - 0.5) * 11).toFixed(2) + "deg";
      wrap.style.setProperty("--tilt-x", rx);
      wrap.style.setProperty("--tilt-y", ry);
      wrap.style.setProperty("--fx-x", (px * 100).toFixed(1) + "%");
      wrap.style.setProperty("--fx-y", (py * 100).toFixed(1) + "%");
    }, { passive: true });

    wrap.addEventListener("pointerleave", function () {
      wrap.style.setProperty("--tilt-x", "0deg");
      wrap.style.setProperty("--tilt-y", "0deg");
    });
  }

  function initFlashTilt() {
    if (REDUCED) return;
    bindCardTilt("flashWrap", "flashInner", "flashCard");
    bindCardTilt("fsFlashWrap", "fsFlashInner", "fsFlashCard");
  }

  /* ---------- 4. ReactBits Spring Magnet Physics (Magnet-JS-CSS port) ---------- */
  var magnetRegistry = new Set();
  var magnetField = { pointer: null, owner: null };
  var magnetAttached = false;

  function magnetSmoothstep(e0, e1, v) {
    var t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function magnetReach(rect, pointer) {
    var dx = pointer.x - (rect.left + rect.width / 2);
    var dy = pointer.y - (rect.top + rect.height / 2);
    var outside = Math.hypot(Math.max(0, Math.abs(dx) - rect.width / 2), Math.max(0, Math.abs(dy) - rect.height / 2));
    return { dx: dx, dy: dy, outside: outside };
  }

  function arbitrateMagnets() {
    var winner = null, nearest = Infinity, closest = Infinity;
    magnetRegistry.forEach(function (entry) {
      if (!document.body.contains(entry.wrapper)) {
        entry.destroy();
        return;
      }
      var s = entry.settings;
      var near = null;
      if (magnetField.pointer && !s.disabled && !REDUCED) {
        near = magnetReach(entry.wrapper.getBoundingClientRect(), magnetField.pointer);
        if (near.outside > s.padding) near = null;
      }
      if (!s.exclusive) {
        if (near || entry.active) entry.wake();
        return;
      }
      if (!near) return;
      var center = Math.hypot(near.dx, near.dy);
      if (near.outside < nearest || (near.outside === nearest && center < closest)) {
        winner = entry;
        nearest = near.outside;
        closest = center;
      }
    });
    var prev = magnetField.owner;
    magnetField.owner = winner;
    if (prev && prev !== winner) prev.wake();
    if (winner) winner.wake();
  }

  function ensureMagnetGlobalListeners() {
    if (magnetAttached) return;
    magnetAttached = true;
    var onMove = function (e) {
      if (e.pointerType === "touch") return;
      magnetField.pointer = { x: e.clientX, y: e.clientY };
      arbitrateMagnets();
    };
    var onLeave = function () {
      magnetField.pointer = null;
      arbitrateMagnets();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", arbitrateMagnets, { passive: true, capture: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
  }

  function mountMagnet(wrapper) {
    if (!wrapper || wrapper._sfMagnetEntry) return;
    var inner = wrapper.querySelector(".sf-magnet-inner");
    if (!inner) return;
    ensureMagnetGlobalListeners();

    var settings = {
      padding: Math.max(0, parseFloat(wrapper.dataset.magnetPadding) || 90),
      disabled: wrapper.dataset.magnetDisabled === "true",
      strength: Math.max(0.1, parseFloat(wrapper.dataset.magnetStrength) || 2),
      maxOffset: wrapper.dataset.magnetMax ? parseFloat(wrapper.dataset.magnetMax) : 24,
      exclusive: wrapper.dataset.magnetExclusive !== "false",
      tilt: parseFloat(wrapper.dataset.magnetTilt) || 5,
      scale: parseFloat(wrapper.dataset.magnetScale) || 1.03,
      stiffness: 170,
      damping: 16,
      mass: 1
    };

    var cur = { x: 0, y: 0, tiltX: 0, tiltY: 0, scale: 1 };
    var vel = { x: 0, y: 0, tiltX: 0, tiltY: 0, scale: 0 };
    var active = false, raf = 0, last = 0;

    function solve(target, dt) {
      var resting = true;
      ["x", "y", "tiltX", "tiltY", "scale"].forEach(function (k) {
        var force = settings.stiffness * (target[k] - cur[k]) - settings.damping * vel[k];
        vel[k] += (force / settings.mass) * dt;
        cur[k] += vel[k] * dt;
        var eps = k === "scale" ? 0.001 : 0.05;
        if (Math.abs(target[k] - cur[k]) > eps || Math.abs(vel[k]) > eps) resting = false;
      });
      return resting;
    }

    function measure() {
      var target = { x: 0, y: 0, tiltX: 0, tiltY: 0, scale: 1 };
      if (settings.disabled || REDUCED || !magnetField.pointer) return { target: target, engaged: false };
      if (settings.exclusive && magnetField.owner !== entry) return { target: target, engaged: false };
      var rect = wrapper.getBoundingClientRect();
      var r = magnetReach(rect, magnetField.pointer);
      if (r.outside > settings.padding) return { target: target, engaged: false };
      var pull = settings.padding > 0 ? 1 - magnetSmoothstep(settings.padding * 0.5, settings.padding, r.outside) : 1;
      var x = (r.dx / settings.strength) * pull;
      var y = (r.dy / settings.strength) * pull;
      if (settings.maxOffset != null) {
        var len = Math.hypot(x, y);
        if (len > settings.maxOffset) {
          x *= settings.maxOffset / len;
          y *= settings.maxOffset / len;
        }
      }
      var nx = Math.max(-1, Math.min(1, r.dx / Math.max(rect.width / 2, 1)));
      var ny = Math.max(-1, Math.min(1, r.dy / Math.max(rect.height / 2, 1)));
      target.x = x;
      target.y = y;
      target.tiltX = -ny * settings.tilt * pull;
      target.tiltY = nx * settings.tilt * pull;
      target.scale = 1 + (settings.scale - 1) * pull;
      return { target: target, engaged: true };
    }

    function apply() {
      var turned = Math.abs(cur.tiltX) > 0.01 || Math.abs(cur.tiltY) > 0.01;
      inner.style.transform =
        "translate3d(" + cur.x.toFixed(2) + "px," + cur.y.toFixed(2) + "px,0)" +
        (turned ? " perspective(800px) rotateX(" + cur.tiltX.toFixed(2) + "deg) rotateY(" + cur.tiltY.toFixed(2) + "deg)" : "") +
        (Math.abs(cur.scale - 1) > 0.0005 ? " scale(" + cur.scale.toFixed(4) + ")" : "");
    }

    function frame(now) {
      raf = 0;
      var dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      var res = measure();
      if (res.engaged !== active) {
        active = res.engaged;
        entry.active = res.engaged;
        if (res.engaged) wrapper.setAttribute("data-magnet-active", "");
        else wrapper.removeAttribute("data-magnet-active");
      }
      var steps = Math.ceil(dt / (1 / 120));
      var resting = true;
      for (var i = 0; i < steps; i++) resting = solve(res.target, dt / steps);
      if (resting) {
        cur.x = res.target.x; cur.y = res.target.y; cur.tiltX = res.target.tiltX; cur.tiltY = res.target.tiltY; cur.scale = res.target.scale;
        vel.x = vel.y = vel.tiltX = vel.tiltY = vel.scale = 0;
      }
      apply();
      if (!resting) raf = requestAnimationFrame(frame);
      else last = 0;
    }

    function wake() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function destroy() {
      if (raf) cancelAnimationFrame(raf);
      magnetRegistry.delete(entry);
      if (magnetField.owner === entry) magnetField.owner = null;
      delete wrapper._sfMagnetEntry;
    }

    var entry = { wrapper: wrapper, settings: settings, wake: wake, destroy: destroy, active: false };
    wrapper._sfMagnetEntry = entry;
    magnetRegistry.add(entry);
  }

  function refreshMagnets(root) {
    var scope = root || document;
    scope.querySelectorAll("[data-magnet]").forEach(mountMagnet);
  }

  function initMagnets() {
    refreshMagnets(document);
  }

  /* ---------- 5. Slide-Synchronized Scroll Reveals & Stage Dock ---------- */
  function initScrollChoreography() {
    var reveals = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
    if (REDUCED || !("IntersectionObserver" in window)) {
      reveals.forEach(function (el) { el.classList.add("is-in"); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
      reveals.forEach(function (el) { io.observe(el); });
    }

    /* Track active workspace section for the slide rail */
    var navLinks = Array.prototype.slice.call(document.querySelectorAll(".sf-stage-rail a[data-section]"));
    if (!navLinks.length || !("IntersectionObserver" in window)) return;
    var sections = navLinks.map(function (a) { return document.getElementById(a.dataset.section); }).filter(Boolean);
    var visible = {};

    function pickActive() {
      var bestId = null;
      for (var i = 0; i < sections.length; i++) {
        if (visible[sections[i].id]) { bestId = sections[i].id; break; }
      }
      if (!bestId) return;
      navLinks.forEach(function (a) {
        a.classList.toggle("active", a.dataset.section === bestId);
      });
    }

    var sio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      pickActive();
    }, { threshold: 0.18, rootMargin: "-15% 0px -45% 0px" });
    sections.forEach(function (s) { sio.observe(s); });
  }

  /* ---------- 6. Subtle Numeric CountUp on Telemetry Changes ---------- */
  function initCountUps() {
    if (REDUCED || !("MutationObserver" in window)) return;
    ["statDocs", "statDue"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var lastVal = parseInt(el.textContent, 10) || 0;
      var obs = new MutationObserver(function () {
        var next = parseInt(el.textContent, 10);
        if (isNaN(next) || next === lastVal) return;
        var start = lastVal;
        lastVal = next;
        var t0 = performance.now();
        var dur = 420;
        obs.disconnect();
        (function step(now) {
          var p = Math.min(1, (now - t0) / dur);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = String(Math.round(start + (next - start) * eased));
          if (p < 1) requestAnimationFrame(step);
          else obs.observe(el, { childList: true, characterData: true, subtree: true });
        })(t0);
      });
      obs.observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

  function boot() {
    initAmbientCanvas();
    initSpotlights();
    initFlashTilt();
    initMagnets();
    initScrollChoreography();
    initCountUps();
  }

  window.StudyForgeFX = { refreshMagnets: refreshMagnets };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

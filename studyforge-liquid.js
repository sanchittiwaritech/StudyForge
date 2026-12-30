/* STUDYFORGE LIQUID — ReactBits <LiquidDrag /> WebGL2 shader & drag/spring controller
   adapted for StudyForge Flashcards (click-to-flip at rest; refractive liquid meniscus,
   chromatic RGB dispersion, and travelling edge shine when opening or sliding cards). */
(function () {
  "use strict";

  var REDUCED = false;
  try {
    REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) { REDUCED = false; }

  var VERTEX = [
    "#version 300 es",
    "out vec2 uv;",
    "void main() {",
    "  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);",
    "  uv = vec2(p.x, 1.0 - p.y);",
    "  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FRAGMENT = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 uv;",
    "out vec4 fragColor;",
    "uniform sampler2D cardA, cardB;",
    "uniform vec3 bgA, bgB;",
    "uniform vec3 effects;",
    "uniform float aspect, progress, velocity, pointerY;",
    "",
    "float bell(float x) { return exp(-x * x); }",
    "",
    "vec3 layer(sampler2D tex, vec2 q, float split, vec3 base) {",
    "  vec2 dx = dFdx(q), dy = dFdy(q);",
    "  vec4 c = (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) ? vec4(0.0) : textureGrad(tex, q, dx, dy);",
    "  if (split < 0.00005) return c.rgb + base * (1.0 - c.a);",
    "  vec2 qr = q - vec2(split, 0.0);",
    "  vec2 qb = q + vec2(split, 0.0);",
    "  vec4 r = (qr.x < 0.0 || qr.x > 1.0 || qr.y < 0.0 || qr.y > 1.0) ? vec4(0.0) : textureGrad(tex, qr, dx, dy);",
    "  vec4 b = (qb.x < 0.0 || qb.x > 1.0 || qb.y < 0.0 || qb.y > 1.0) ? vec4(0.0) : textureGrad(tex, qb, dx, dy);",
    "  return vec3(r.r, c.g, b.b) + base * (1.0 - vec3(r.a, c.a, b.a));",
    "}",
    "",
    "vec3 slideCard(vec2 p, float offset, vec3 bg, sampler2D cardTex, float split) {",
    "  vec2 light = (p - vec2(0.5 - offset * 0.2, 0.30)) * vec2(aspect, 1.0);",
    "  vec3 base = bg + 0.042 * exp(-2.55 * dot(light, light));",
    "  vec2 q = p - 0.5;",
    "  q.x += offset * 0.16;",
    "  q.y += 0.032 * offset * q.x;",
    "  q += 0.5;",
    "  return layer(cardTex, q, split, base);",
    "}",
    "",
    "void main() {",
    "  float amount = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));",
    "  float speed = clamp(velocity, -3.0, 3.0);",
    "  float y = uv.y - pointerY;",
    "  float bow = bell(y * 3.45);",
    "  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;",
    "  float edge = 1.125 - 1.25 * progress + amount * (curl + 0.035 * speed - 0.185 * tanh(speed * 0.62) * bow);",
    "  float d = uv.x - edge;",
    "  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.16 * bow;",
    "  float x = d / w;",
    "  float lens = bell(x * (14.0 + 2.0 * bow));",
    "  float band = bell(x * 6.2);",
    "  vec2 p = uv;",
    "  p.x += (x * 1.22 * lens - 0.004 * sin(x * 48.0) * band + 0.012 * speed * band) * amount * effects.x;",
    "  p.y += (y * 0.023 * lens + 0.013 * sin(uv.y * 7.5 + x * 21.0) * band) * amount * effects.x;",
    "  float split = (0.006 * lens + 0.0018 * band) * effects.y * amount;",
    "  float mixEdge = smoothstep(-0.014, 0.014, d);",
    "  vec3 color = vec3(0.0);",
    "  if (mixEdge < 1.0) color = slideCard(p, progress, bgA, cardA, split);",
    "  if (mixEdge > 0.0) {",
    "    vec3 other = slideCard(p, progress - 1.0, bgB, cardB, split);",
    "    color = mixEdge == 1.0 ? other : mix(color, other, mixEdge);",
    "  }",
    "  float ridge = x + 0.023 * cos(uv.y * 6.28) + 0.008 + 0.008 * sin(uv.y * 14.0);",
    "  float glint = smoothstep(-1.25, 1.25, speed);",
    "  float gleam = 0.19 * bell(ridge * 63.0) + 0.095 * bell(ridge * 34.0);",
    "  gleam += mix(0.23, 0.035, glint) * bell((ridge + 0.083) * 90.0);",
    "  gleam += mix(0.052, 0.223, glint) * bell((ridge - 0.134) * 92.0);",
    "  gleam += 0.075 * bell((ridge - 0.207) * 52.0) + 0.061 * bell((ridge + 0.174) * 44.0);",
    "  color += amount * effects.z * (gleam * (1.0 - color * 0.62) + 0.13 * band * (0.53 - color));",
    "  fragColor = vec4(color, 1.0);",
    "}"
  ].join("\n");

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function makeProgram(gl) {
    var program = gl.createProgram();
    var shaders = [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT]
    ];
    for (var i = 0; i < shaders.length; i++) {
      var shader = gl.createShader(shaders[i][0]);
      gl.shaderSource(shader, shaders[i][1]);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        return null;
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    return program;
  }

  function cssRgbNorm(colorStr, swatch) {
    swatch.clearRect(0, 0, 1, 1);
    swatch.fillStyle = "#101218";
    swatch.fillStyle = colorStr || "#101218";
    swatch.fillRect(0, 0, 1, 1);
    var d = swatch.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    if (!words.length) return ["—"];
    var lines = [], cur = "";
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + " " + words[i] : words[i];
      if (ctx.measureText(test).width <= maxW || !cur) {
        cur = test;
      } else {
        lines.push(cur);
        cur = words[i];
        if (lines.length >= maxLines - 1) {
          var rest = [cur].concat(words.slice(i + 1)).join(" ");
          while (rest.length > 3 && ctx.measureText(rest + "…").width > maxW) rest = rest.slice(0, -1);
          lines.push(rest + (i + 1 < words.length ? "…" : ""));
          return lines;
        }
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function createFlashLiquidController(wrapEl, cardBtnEl, opts) {
    var wrap = wrapEl || document.getElementById("flashWrap");
    var cardBtn = cardBtnEl || document.getElementById("flashCard");
    if (!wrap || !cardBtn) return null;
    var cfg = opts || {};
    var fontScale = cfg.fontScale || 1;
    var borderRadius = cfg.borderRadius || 16;
    var bgVar = cfg.bgVar || "--panel";
    var blurShadow = cfg.blurShadow || false;

    var canvas = document.createElement("canvas");
    canvas.className = "sf-liquid-canvas";
    canvas.setAttribute("aria-hidden", "true");
    wrap.appendChild(canvas);

    var gl = null;
    try { gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false }); } catch (e) { gl = null; }
    var program = gl ? makeProgram(gl) : null;
    if (!gl || !program) return { active: false };

    var uniforms = {};
    ["aspect", "progress", "velocity", "pointerY", "bgA", "bgB", "effects"].forEach(function (k) {
      uniforms[k] = gl.getUniformLocation(program, k);
    });
    gl.uniform1i(gl.getUniformLocation(program, "cardA"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "cardB"), 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    var buf = document.createElement("canvas");
    var bctx = buf.getContext("2d");
    var swatch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    swatch.canvas.width = swatch.canvas.height = 1;

    var texA = gl.createTexture();
    var texB = gl.createTexture();
    var bgColor = [0.06, 0.07, 0.09];

    function readTheme() {
      var cs = getComputedStyle(document.documentElement);
      return {
        panel: cs.getPropertyValue("--panel").trim() || "#101218",
        panel2: cs.getPropertyValue("--panel2").trim() || "#171a23",
        warm: cs.getPropertyValue("--warm").trim() || "#221308",
        successBg: cs.getPropertyValue("--success-bg").trim() || "#0a2219",
        accent: cs.getPropertyValue("--accent").trim() || "#ff6b1a",
        accent2: cs.getPropertyValue("--accent2").trim() || "#ffb26b",
        green: cs.getPropertyValue("--green").trim() || "#34d399",
        text: cs.getPropertyValue("--text").trim() || "#f3f4f6",
        muted: cs.getPropertyValue("--muted").trim() || "#8b95a7",
        sans: cs.getPropertyValue("--font-sans").trim() || "system-ui, sans-serif",
        mono: cs.getPropertyValue("--font-mono").trim() || "monospace"
      };
    }

    function paintSnapshotToTexture(snap, texture, w, h, dpr) {
      var t = readTheme();
      var csRoot = getComputedStyle(document.documentElement);
      var bgHex = csRoot.getPropertyValue(bgVar).trim() || t.panel;
      bgColor = cssRgbNorm(bgHex, swatch);
      buf.width = w;
      buf.height = h;
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var cw = w / dpr;
      var ch = h / dpr;
      bctx.clearRect(0, 0, cw, ch);

      var pad = 1.5;
      var rad = borderRadius;
      roundRectPath(bctx, pad, pad, cw - pad * 2, ch - pad * 2, rad);

      var grad = bctx.createLinearGradient(0, 0, cw * 0.45, ch);
      if (snap && snap.isSplash) {
        grad.addColorStop(0, t.panel2);
        grad.addColorStop(1, t.panel);
      } else if (snap && snap.isBack) {
        grad.addColorStop(0, t.successBg);
        grad.addColorStop(1, t.panel2);
      } else {
        grad.addColorStop(0, t.warm);
        grad.addColorStop(1, t.panel2);
      }
      bctx.fillStyle = grad;
      bctx.fill();

      bctx.lineWidth = fontScale > 1.1 ? 1.6 : 1.25;
      bctx.strokeStyle = (snap && snap.isBack) ? t.green : t.accent;
      bctx.stroke();

      if (snap && snap.isSplash) {
        bctx.fillStyle = t.accent2;
        bctx.font = "700 " + Math.round(13 * fontScale) + "px " + t.mono;
        bctx.textAlign = "center";
        bctx.textBaseline = "middle";
        bctx.fillText("STUDYFORGE · FLASHCARDS STUDIO", cw / 2, ch / 2);
      } else {
        var effScale = cw < 440 && fontScale > 1.15 ? 1.1 : fontScale;
        var tagText = (snap && snap.tag ? snap.tag : "Tap card to flip").toUpperCase();
        var bodyText = (snap && snap.body) || "—";
        var fontSize = ((snap && snap.isBack) ? 15.5 : 17.5) * effScale;
        if (bodyText.length > 130) fontSize = Math.max(13.5 * effScale, fontSize - 2.2 * effScale);
        var lineHeight = fontSize * 1.44;
        var padX = Math.round(56 * effScale);
        bctx.font = "700 " + fontSize + "px " + t.sans;
        var lines = wrapLines(bctx, bodyText, Math.max(140, cw - padX), 6);
        var tagGap = Math.round(24 * effScale);
        var totalH = tagGap + lines.length * lineHeight;
        var startY = (ch - totalH) / 2;

        bctx.fillStyle = t.accent2;
        bctx.font = "700 " + (11.5 * Math.min(1.25, effScale)).toFixed(1) + "px " + t.mono;
        bctx.textAlign = "center";
        bctx.textBaseline = "top";
        bctx.fillText(tagText, cw / 2, startY);

        bctx.fillStyle = t.text;
        bctx.font = ((snap && snap.isBack) ? "600 " : "700 ") + fontSize.toFixed(1) + "px " + t.sans;
        for (var i = 0; i < lines.length; i++) {
          bctx.fillText(lines[i], cw / 2, startY + tagGap + i * lineHeight);
        }
      }
      void blurShadow;

      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }

    var state = {
      cardsProvider: null,
      onCommitIndex: null,
      frame: 0,
      last: 0,
      position: 0,
      target: 0,
      velocity: 0,
      pointerY: 0.5,
      drag: null,
      tween: null,
      slotA: -999,
      slotB: -999,
      baseIdx: 0,
      snapA: null,
      snapB: null,
      suppressClickUntil: 0,
      w: 0,
      h: 0,
      dpr: 1,
      mode: "idle", // idle | drag | tween
      slotMode: "pair" // pair | carousel
    };

    function measureSize() {
      var cw = wrap.clientWidth || 480;
      var ch = wrap.clientHeight || 215;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(2, Math.round(cw * dpr));
      var h = Math.max(2, Math.round(ch * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      state.w = w; state.h = h; state.dpr = dpr;
    }

    function setVisualActive(on) {
      wrap.classList.toggle("is-liquid", !!on);
    }

    function drawFrame() {
      if (!state.w || !state.h) measureSize();
      var base = Math.floor(state.position);
      var progress = state.position - base;

      if (state.slotMode === "carousel" && state.cardsProvider) {
        var info = state.cardsProvider();
        var count = info.count;
        if (count >= 2) {
          var idxA = ((state.baseIdx + base) % count + count) % count;
          var idxB = ((state.baseIdx + base + 1) % count + count) % count;
          if (state.slotA !== idxA) {
            state.slotA = idxA;
            var useBackA = idxA === state.baseIdx && info.isFlipped;
            paintSnapshotToTexture(info.getSnap(idxA, useBackA), texA, state.w, state.h, state.dpr);
          }
          if (state.slotB !== idxB) {
            state.slotB = idxB;
            var useBackB = idxB === state.baseIdx && info.isFlipped;
            paintSnapshotToTexture(info.getSnap(idxB, useBackB), texB, state.w, state.h, state.dpr);
          }
        }
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.uniform3fv(uniforms.bgA, bgColor);
      gl.uniform3fv(uniforms.bgB, bgColor);
      gl.uniform3f(uniforms.effects, 1.05, 1.1, 1.05);
      gl.uniform1f(uniforms.aspect, canvas.width / Math.max(1, canvas.height));
      gl.uniform1f(uniforms.progress, clamp(progress, 0, 1));
      gl.uniform1f(uniforms.velocity, state.velocity);
      gl.uniform1f(uniforms.pointerY, state.pointerY);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function tick(now) {
      state.frame = 0;
      var dt = state.last ? clamp((now - state.last) / 1000, 0.001, 0.05) : 0.016;
      state.last = now;
      var before = state.position;

      if (state.drag) {
        var offset = state.position - state.target;
        var decay = Math.exp(-20 * dt);
        var travel = (state.velocity + 20 * offset) * dt;
        state.position = state.target + (offset + travel) * decay;
        state.velocity = (state.velocity - 20 * travel) * decay;
        if (Math.abs(state.target - state.position) < 0.0001 && Math.abs(state.velocity) < 0.001) {
          state.position = state.target;
          state.velocity = 0;
        }
      } else if (state.tween) {
        var t = state.tween.length <= 0 ? 1 : clamp((now - state.tween.start) / state.tween.length, 0, 1);
        var ease = t * t * (3 - 2 * t);
        if (state.tween.momentum !== null) {
          var slope = 1 - state.tween.momentum;
          ease = (1 - (1 + 7 * t * slope) * Math.exp(-7 * t)) / (1 - (1 + 7 * slope) * Math.exp(-7));
        }
        state.position = state.tween.from + (state.tween.to - state.tween.from) * ease;
        state.velocity += ((state.position - before) / dt - state.velocity) * (1 - Math.exp(-dt / 0.035));
        if (t >= 1) {
          var doneCb = state.tween.onDone;
          state.position = state.tween.to;
          state.target = state.tween.to;
          state.tween = null;
          state.velocity = 0;
          state.mode = "idle";
          setVisualActive(false);
          if (doneCb) doneCb();
          return;
        }
      }

      drawFrame();

      if (state.tween || (state.drag && (state.position !== state.target || Math.abs(state.velocity) > 0.001))) {
        refresh();
      }
    }

    function refresh() {
      if (!state.frame) state.frame = requestAnimationFrame(tick);
    }

    function transitionPair(leftSnap, rightSnap, fromPos, toPos, durationMs, onDone) {
      if (REDUCED) { if (onDone) onDone(); return; }
      measureSize();
      state.drag = null;
      state.mode = "tween";
      state.slotMode = "pair";
      state.slotA = -999; state.slotB = -999;
      paintSnapshotToTexture(leftSnap, texA, state.w, state.h, state.dpr);
      paintSnapshotToTexture(rightSnap, texB, state.w, state.h, state.dpr);
      state.position = fromPos;
      state.target = toPos;
      state.velocity = 0;
      state.last = performance.now();
      state.tween = {
        from: fromPos,
        to: toPos,
        start: state.last,
        length: durationMs || 760,
        momentum: null,
        onDone: onDone
      };
      setVisualActive(true);
      drawFrame();
      refresh();
    }

    function down(e) {
      if (REDUCED || !e.isPrimary || e.button !== 0 || !state.cardsProvider) return;
      var info = state.cardsProvider();
      if (!info || info.count < 2) return;
      var bounds = wrap.getBoundingClientRect();
      state.drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        origin: 0,
        time: e.timeStamp,
        speed: 0,
        bounds: bounds,
        engaged: false
      };
      state.baseIdx = info.index;
      state.slotA = -999;
      state.slotB = -999;
      state.pointerY = clamp((e.clientY - bounds.top) / Math.max(1, bounds.height), 0, 1);
    }

    function move(e) {
      if (!state.drag || state.drag.id !== e.pointerId) return;
      var dxPx = e.clientX - state.drag.x;
      var dyPx = e.clientY - state.drag.y;
      if (!state.drag.engaged) {
        if (Math.hypot(dxPx, dyPx) < 6) return;
        if (Math.abs(dyPx) > Math.abs(dxPx) * 1.35) {
          state.drag = null;
          return;
        }
        state.drag.engaged = true;
        state.tween = null;
        state.mode = "drag";
        state.slotMode = "carousel";
        state.position = 0;
        state.target = 0;
        state.velocity = 0;
        state.last = performance.now();
        measureSize();
        try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        wrap.classList.add("is-grabbing");
        setVisualActive(true);
      }

      var delta = (-dxPx * 1.08) / Math.max(120, state.drag.bounds.width);
      var next = clamp(delta, -0.999, 0.999);
      var speed = ((next - state.target) * 1000) / Math.max(8, e.timeStamp - state.drag.time);
      state.drag.speed = 0.4 * state.drag.speed + 0.6 * speed;
      state.drag.time = e.timeStamp;
      state.pointerY = clamp((e.clientY - state.drag.bounds.top) / Math.max(1, state.drag.bounds.height), 0, 1);
      state.target = next;
      drawFrame();
      refresh();
    }

    function up(e) {
      if (!state.drag || state.drag.id !== e.pointerId) return;
      var dragInfo = state.drag;
      state.drag = null;
      wrap.classList.remove("is-grabbing");
      if (!dragInfo.engaged) return;

      state.suppressClickUntil = performance.now() + 260;
      var delta = state.target;
      var flick = e.timeStamp - dragInfo.time < 120 && Math.abs(dragInfo.speed) > 0.55 && Math.abs(delta) > 0.025;
      var advance = e.type === "pointerup" && (Math.abs(delta) > 0.14 || flick);
      var to = advance ? (delta > 0 ? 1 : -1) : 0;
      var info = state.cardsProvider ? state.cardsProvider() : null;
      var count = info ? info.count : 0;
      var newIdx = count ? (((state.baseIdx + to) % count) + count) % count : 0;

      if (to !== 0 && state.onCommitIndex) {
        state.onCommitIndex(newIdx);
      }

      var lead = state.target - state.position;
      var dist = Math.min(1, Math.abs(to - state.position));
      state.target = to;
      state.mode = "tween";
      state.last = performance.now();
      state.tween = {
        from: state.position,
        to: to,
        start: state.last,
        length: Math.abs(to - state.position) < 0.001 ? 0 : 720 * Math.max(0.35, Math.sqrt(dist)),
        momentum: dist > 0 ? clamp((1.38 * lead) / (to - state.position), 0, 1) : null,
        onDone: null
      };
      refresh();
    }

    wrap.addEventListener("pointerdown", down);
    wrap.addEventListener("pointermove", move);
    wrap.addEventListener("pointerup", up);
    wrap.addEventListener("pointercancel", up);
    wrap.addEventListener("lostpointercapture", up);

    return {
      active: true,
      bindProvider: function (cardsProvider, onCommitIndex) {
        state.cardsProvider = cardsProvider;
        state.onCommitIndex = onCommitIndex;
        var info = cardsProvider();
        wrap.classList.toggle("is-draggable", !!(info && info.count > 1 && !REDUCED));
      },
      refreshDraggable: function () {
        if (!state.cardsProvider) return;
        var info = state.cardsProvider();
        wrap.classList.toggle("is-draggable", !!(info && info.count > 1 && !REDUCED));
      },
      slideBetween: function (fromSnap, toSnap, dir) {
        // dir >= 0 moves left-to-right forward (from=0 -> to=1); dir < 0 retreats (from=1 -> to=0)
        if (dir >= 0) transitionPair(fromSnap, toSnap, 0.001, 0.999, 760);
        else transitionPair(toSnap, fromSnap, 0.999, 0.001, 760);
      },
      openReveal: function (targetSnap) {
        transitionPair({ isSplash: true }, targetSnap, 0.001, 0.999, 820);
      },
      shouldIgnoreClick: function () {
        return performance.now() < state.suppressClickUntil;
      }
    };
  }

  function boot() {
    window.StudyForgeLiquidCreate = createFlashLiquidController;
    window.StudyForgeLiquid = createFlashLiquidController(
      document.getElementById("flashWrap"),
      document.getElementById("flashCard"),
      { fontScale: 1, borderRadius: 16, bgVar: "--panel" }
    );
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

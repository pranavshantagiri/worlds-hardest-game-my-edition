/* Custom cursor. -pranav shantagiri */
/* Cursor — a plain circle that stretches along its direction of travel and twists to face where it's going.
   It inverts what's under it (a little lens), swells over buttons/links, squashes on click, becomes a caret over
   text inputs, and shrinks to a dot over the 3D head (whose reticle takes over).
   Off on touch devices and with reduced motion. Hidden in eras that have their own period cursor. */
(function () {
  "use strict";
  var EVO = window.EVO = window.EVO || {};
  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  if (EVO.touch || EVO.reduced || mq("(pointer: coarse)") || mq("(prefers-reduced-motion: reduce)") || !mq("(hover: hover)")) return;
  if (document.querySelector(".evo-cursor")) return;   // a page that already has its own copy
  var st = document.createElement("style");
  st.textContent = '.evo-cursor { position: fixed; left: -15px; top: -15px; width: 30px; height: 30px; border-radius: 50%; z-index: 2147483647; pointer-events: none; background: rgba(255, 255, 255, .02); border: 1.5px solid rgba(255, 255, 255, .9); -webkit-backdrop-filter: invert(1) hue-rotate(180deg); backdrop-filter: invert(1) hue-rotate(180deg); opacity: 0; transition: opacity .2s, border-radius .2s; will-change: transform; } .evo-cursor.is-on { opacity: 1; } .evo-cursor[data-mode="text"] { border-radius: 3px; background: var(--red, #fc0040); border-color: var(--red, #fc0040); -webkit-backdrop-filter: none; backdrop-filter: none; } .evo-cursor[data-mode="hover"] { border-color: var(--red, #fc0040); } .evo-cursor[data-mode="aim"] { background: var(--red, #fc0040); border-color: var(--red, #fc0040); -webkit-backdrop-filter: none; backdrop-filter: none; } html.evo-cursor-sys-off, html.evo-cursor-sys-off * { cursor: none !important; }';
  (document.head || document.documentElement).appendChild(st);

  var el, x = -100, y = -100, tx = -100, ty = -100, vx = 0, vy = 0, ang = 0, size = 17, tSize = 17;
  var w = 1, h = 1, tw = 1, th = 1, press = 1, tPress = 1, stretch = 0;
  var shown = false, mode = "", last = 0, acc = 0, raf = 0;
  var BASE = 30; // element px; everything else is scale

  // Fixed-step spring. Higher frequency than the old per-frame version, with enough
  // damping to settle quickly: elastic, but not a rubber band.
  var SPRING = { k: 190, c: 21, m: 1 };
  var FIXED = 1 / 120, MAX_STEPS = 4;

  function approach(cur, target, rate, dt) {
    return cur + (target - cur) * (1 - Math.exp(-rate * dt));
  }
  function springStep(dt) {
    var ax = ((tx - x) * SPRING.k - vx * SPRING.c) / SPRING.m;
    var ay = ((ty - y) * SPRING.k - vy * SPRING.c) / SPRING.m;
    vx += ax * dt; vy += ay * dt;
    x += vx * dt; y += vy * dt;
  }
  function still() {
    vx = 0; vy = 0; acc = 0; last = 0;
  }
  function wake() {
    if (shown && !raf) raf = requestAnimationFrame(loop);
  }

  function init() {
    el = document.createElement("div");
    el.className = "evo-cursor";
    el.setAttribute("aria-hidden", "true");
    (document.querySelector(".evo") || document.body).appendChild(el);
    document.documentElement.classList.add("has-evo-cursor");
    // perf: the system pointer is hidden by one class on <html> that only flips when it has to
    // (the 60s/90s eras bring their own period cursors). Keying those rules on data-era made every
    // era change restyle every element on the page.
    var root = document.documentElement, hid = null;
    function syncHide() {
      var e = root.getAttribute("data-era"), on = e !== "terminal" && e !== "desktop";
      if (on !== hid) { hid = on; root.classList.toggle("evo-cursor-sys-off", on); }
    }
    syncHide();
    if (window.MutationObserver) new MutationObserver(syncHide).observe(root, { attributes: true, attributeFilter: ["data-era"] });

    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || (e.target && e.target.tagName === "IFRAME")) return;
      tx = e.clientX; ty = e.clientY;
      if (!shown) { x = tx; y = ty; still(); shown = true; el.classList.add("is-on"); }
      setMode(e.target);
      // perf: move the ring now, in the event, instead of a frame later (stretch and twist still ease in the loop)
      x = tx; y = ty; place();
      wake();
    }, { passive: true });
    document.addEventListener("pointerleave", function () { shown = false; still(); el.classList.remove("is-on"); });
    // an embedded frame (the Skydreams game) has its own cursor and the page gets no pointer events inside it,
    // so the ring steps aside instead of freezing at the frame's edge; it comes back on the next move out here
    document.addEventListener("pointerover", function (e) { if (e.target && e.target.tagName === "IFRAME") { shown = false; still(); el.classList.remove("is-on"); } }, true);
    window.addEventListener("blur", function () { shown = false; still(); el.classList.remove("is-on"); });
    window.addEventListener("pointerdown", function () { tPress = 0.72; wake(); });
    window.addEventListener("pointerup", function () { tPress = 1; wake(); });
  }

  function setMode(t) {
    // the green reticle is hero-only; this ring stays negative-xray here
    var m = "";
    if (!t || !t.closest) m = "";
    else if (t.closest("input[type=text], input:not([type]), textarea, [contenteditable=true]")) m = "text";
    else if (t.closest("a, button, label, select, .hero-chip, [data-cursor=hover], .hx-logo")) m = "hover";
    else if (t.closest(".hx-head") || (t.closest(".evo-hero") && document.querySelector(".hx-head.is-aiming"))) m = "aim";
    if (m === mode) return;
    mode = m;
    el.dataset.mode = m;
    tSize = m === "hover" ? 28 : m === "aim" ? 6 : 17;
    tw = m === "text" ? 0.12 : 1; th = m === "text" ? 1.3 : 1;
    wake();
  }

  var lr = 0, lsx = 17 / 30, lsy = 17 / 30;
  function place() {
    if (el) el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) rotate(" + lr.toFixed(3) + "rad) scale(" + lsx.toFixed(3) + "," + lsy.toFixed(3) + ")";
  }
  function loop(now) {
    if (!shown) { last = 0; raf = 0; return; }
    if (!last) last = now;
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    // no spring: the ring sits exactly on the pointer. Velocity is still measured (and smoothed)
    // so the ring keeps its stretch and twist in the direction of travel.
    var nvx = dt > 0 ? (tx - x) / dt : 0, nvy = dt > 0 ? (ty - y) / dt : 0;
    vx = approach(vx, nvx, 22, dt); vy = approach(vy, nvy, 22, dt);
    x = tx; y = ty;

    var speed = Math.sqrt(vx * vx + vy * vy);
    if (speed > 15) { // px/sec; ~0.25px/frame at 60fps, same threshold as before
      var target = Math.atan2(vy, vx), d = target - ang;
      d = Math.atan2(Math.sin(d), Math.cos(d)); // shortest way round
      ang += d * (1 - Math.exp(-15 * dt));
    }
    size = approach(size, tSize, 13, dt);
    w = approach(w, tw, 17, dt); h = approach(h, th, 17, dt);
    press = approach(press, tPress, 26, dt);

    var norm = Math.min(speed / 1900, 1);
    var targetStretch = mode === "text" ? 0 : 0.4 * norm * (2 - norm);
    stretch = approach(stretch, targetStretch, 18, dt);

    var k = (size / BASE) * press;
    var sx = k * w * (1 + stretch), sy = k * h * (1 - stretch * 0.32);
    lr = mode === "text" ? 0 : ang; lsx = sx; lsy = sy;
    place();
    var settled =
      Math.abs(tx - x) < 0.1 && Math.abs(ty - y) < 0.1 &&
      Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5 &&
      Math.abs(size - tSize) < 0.02 && Math.abs(w - tw) < 0.01 && Math.abs(h - th) < 0.01 &&
      Math.abs(press - tPress) < 0.01 && Math.abs(stretch - targetStretch) < 0.005;
    raf = settled ? 0 : requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

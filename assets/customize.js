/* LEMON B2B — drag-&-drop customize mode.
   Reorder / hide / show page sections, cards, nav items, category chips and
   admin widgets; cycle an icon's library variant (outline/filled/duotone).
   Pointer (mouse + touch via the drag handle) and keyboard (arrows/Home/End).
   Persistence is localStorage ONLY: this is a static page with no server, so
   the layout is saved on this device/browser and survives reloads here —
   it does not sync to other devices or change the page for other visitors.
   Icons: one approved icon per function from assets/lemon-icons/ (real SVG). */
(function () {
  "use strict";
  var KEY = "lemon-b2b.customize.v1";
  var SPRITE = "./assets/lemon-icons/sprite.svg";
  var VARIANTS = ["outline", "filled", "duotone"];
  var VARIANT_AR = { outline: "الخطية", filled: "الممتلئة", duotone: "ثنائية اللون" };

  if (window.LemonIcons && LemonIcons.injectSprite) {
    LemonIcons.injectSprite(SPRITE).catch(function () { /* external <use> still works over http(s) */ });
  }

  var live = document.getElementById("dnd-live");
  var bar = document.getElementById("customize-bar");
  var tray = document.getElementById("dnd-tray");
  var trayItems = document.getElementById("dnd-tray-items");
  var toggles = [document.getElementById("customize-toggle"),
                 document.getElementById("customize-toggle-admin")].filter(Boolean);
  var customizing = false;

  function icon(name, size) {
    return '<svg class="lemon-icon lemon-icon--' + (size || 20) + '" data-icon="' + name +
      '" aria-hidden="true"><use href="' + SPRITE + "#lemon-" + name + '-outline"/></svg>';
  }
  function announce(msg) {
    if (!live) return;
    live.textContent = "";
    setTimeout(function () { live.textContent = msg; }, 30);
  }
  function num(n) { return n.toLocaleString("ar-EG"); }
  function itemsOf(container) {
    return Array.prototype.filter.call(container.children, function (el) {
      return el.hasAttribute && el.hasAttribute("data-dnd-id");
    });
  }
  function groups() {
    return Array.prototype.slice.call(document.querySelectorAll("[data-dnd-group]"));
  }
  function labelOf(item) { return item.getAttribute("data-dnd-label") || item.textContent.trim().slice(0, 40); }

  /* ---------- original layout snapshot (for restore) ---------- */
  var original = {};   // group -> [ids]
  groups().forEach(function (g) {
    original[g.getAttribute("data-dnd-group")] = itemsOf(g).map(function (el) {
      return el.getAttribute("data-dnd-id");
    });
  });

  /* ---------- state ---------- */
  var state = { order: {}, hidden: [], icons: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") {
      state.order = saved.order || {};
      state.hidden = Array.isArray(saved.hidden) ? saved.hidden : [];
      state.icons = saved.icons || {};
    }
  } catch (e) { /* private mode / corrupt value: start from defaults */ }

  function save() {
    state.order = {};
    groups().forEach(function (g) {
      state.order[g.getAttribute("data-dnd-group")] = itemsOf(g).map(function (el) {
        return el.getAttribute("data-dnd-id");
      });
    });
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }

  function applyOrder(order) {
    groups().forEach(function (g) {
      var ids = order[g.getAttribute("data-dnd-group")];
      if (!ids) return;
      var byId = {};
      itemsOf(g).forEach(function (el) { byId[el.getAttribute("data-dnd-id")] = el; });
      ids.forEach(function (id) { if (byId[id]) g.appendChild(byId[id]); });
      /* items added since the save keep their place at the end */
      itemsOf(g).forEach(function (el) {
        if (ids.indexOf(el.getAttribute("data-dnd-id")) === -1) g.appendChild(el);
      });
    });
  }

  /* icons belonging directly to an item (not to a nested draggable item) */
  function scopedIcons(item, name) {
    return Array.prototype.filter.call(
      item.querySelectorAll('svg.lemon-icon[data-icon="' + name + '"]'),
      function (svg) { return svg.closest("[data-dnd-id]") === item; });
  }
  function setVariant(svg, variant) {
    var use = svg.querySelector("use");
    if (use) use.setAttribute("href", SPRITE + "#lemon-" + svg.getAttribute("data-icon") + "-" + variant);
    svg.setAttribute("data-variant", variant);
  }
  function applyIcons() {
    Object.keys(state.icons).forEach(function (key) {
      var cut = key.lastIndexOf(":");
      var item = document.querySelector('[data-dnd-id="' + key.slice(0, cut) + '"]');
      if (!item) return;
      scopedIcons(item, key.slice(cut + 1)).forEach(function (svg) { setVariant(svg, state.icons[key]); });
    });
  }

  /* ---------- per-item tools (drag handle + eye) ---------- */
  function makeTools(item) {
    var tools = document.createElement("span");
    var inline = item.classList.contains("dnd-wrap") || item.tagName === "LI";
    tools.className = "dnd-tools" + (inline ? "" : " dnd-tools--overlay");
    tools.innerHTML =
      '<button type="button" class="dnd-handle" aria-label="اسحب لترتيب «' + labelOf(item) +
        '» — أو ركّز هنا واستخدم الأسهم">' + icon("drag-handle") + "</button>" +
      '<button type="button" class="dnd-eye" aria-pressed="false" aria-label="إخفاء «' +
        labelOf(item) + '»">' + icon("eye") + "</button>";
    if (item.tagName === "DETAILS") {
      var summary = item.querySelector("summary");
      if (summary) summary.appendChild(tools); else item.insertBefore(tools, item.firstChild);
    } else {
      item.insertBefore(tools, item.firstChild);
    }
    return tools;
  }
  document.querySelectorAll("[data-dnd-id]").forEach(makeTools);

  function refreshEye(item) {
    var hidden = state.hidden.indexOf(item.getAttribute("data-dnd-id")) !== -1;
    item.classList.toggle("dnd-hidden", hidden);
    var eye = item.querySelector(":scope > .dnd-tools .dnd-eye, :scope > summary > .dnd-tools .dnd-eye");
    if (eye) {
      eye.setAttribute("aria-pressed", hidden ? "true" : "false");
      eye.setAttribute("aria-label", (hidden ? "إظهار «" : "إخفاء «") + labelOf(item) + "»");
      eye.innerHTML = icon(hidden ? "eye-off" : "eye");
    }
  }
  function renderTray() {
    trayItems.textContent = "";
    state.hidden.forEach(function (id) {
      var item = document.querySelector('[data-dnd-id="' + id + '"]');
      if (!item) return;
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tray-chip";
      chip.innerHTML = icon("eye", 16) + "<span></span>";
      chip.querySelector("span").textContent = labelOf(item);
      chip.addEventListener("click", function () { setHidden(item, false); });
      trayItems.appendChild(chip);
    });
    tray.hidden = trayItems.children.length === 0;
  }
  function setHidden(item, hidden) {
    var id = item.getAttribute("data-dnd-id");
    state.hidden = state.hidden.filter(function (x) { return x !== id; });
    if (hidden) state.hidden.push(id);
    refreshEye(item);
    renderTray();
    save();
    announce((hidden ? "تم إخفاء «" : "تم إظهار «") + labelOf(item) + "»");
  }

  /* apply saved layout before first paint of the tools */
  applyOrder(state.order);
  applyIcons();
  document.querySelectorAll("[data-dnd-id]").forEach(refreshEye);
  renderTray();

  /* ---------- customize mode on/off ---------- */
  function setCustomizing(on) {
    customizing = on;
    document.body.classList.toggle("customizing", on);
    bar.hidden = !on;
    toggles.forEach(function (t) { t.setAttribute("aria-pressed", on ? "true" : "false"); });
    announce(on ? "وضع التخصيص شغّال: اسحب من مقبض النقط لترتيب العناصر"
                : "تم إغلاق وضع التخصيص، والترتيب محفوظ على هذا الجهاز");
  }
  toggles.forEach(function (t) {
    t.addEventListener("click", function () { setCustomizing(!customizing); });
  });
  document.getElementById("dnd-done").addEventListener("click", function () { setCustomizing(false); });
  document.getElementById("dnd-restore").addEventListener("click", function () {
    state = { order: {}, hidden: [], icons: {} };
    try { localStorage.removeItem(KEY); } catch (e) {}
    applyOrder(original);
    document.querySelectorAll("svg.lemon-icon[data-icon]").forEach(function (svg) {
      setVariant(svg, "outline");
    });
    document.querySelectorAll("[data-dnd-id]").forEach(refreshEye);
    renderTray();
    announce("تمت استعادة الترتيب الأصلي وإظهار كل العناصر");
  });

  /* in customize mode links inside draggable items don't navigate,
     and clicking an icon cycles its library variant */
  document.addEventListener("click", function (e) {
    if (!customizing) return;
    var eye = e.target.closest(".dnd-eye");
    if (eye) {
      e.preventDefault(); e.stopPropagation();
      var eyeItem = eye.closest("[data-dnd-id]");
      setHidden(eyeItem, state.hidden.indexOf(eyeItem.getAttribute("data-dnd-id")) === -1);
      return;
    }
    if (e.target.closest(".dnd-tools")) { e.preventDefault(); e.stopPropagation(); return; }
    var svg = e.target.closest("svg.lemon-icon[data-icon]");
    var item = svg && svg.closest("[data-dnd-id]");
    if (svg && item) {
      e.preventDefault(); e.stopPropagation();
      var name = svg.getAttribute("data-icon");
      var current = svg.getAttribute("data-variant") || "outline";
      var next = VARIANTS[(VARIANTS.indexOf(current) + 1) % VARIANTS.length];
      scopedIcons(item, name).forEach(function (s) { setVariant(s, next); });
      state.icons[item.getAttribute("data-dnd-id") + ":" + name] = next;
      save();
      announce("أيقونة «" + labelOf(item) + "» بقت " + VARIANT_AR[next]);
      return;
    }
    var link = e.target.closest("a");
    if (link && link.closest("[data-dnd-id]")) e.preventDefault();
  }, true);

  /* ---------- keyboard reordering on the handle ---------- */
  function moveItem(item, delta) {
    var container = item.parentElement;
    var siblings = itemsOf(container);
    var i = siblings.indexOf(item);
    var j = delta === "home" ? 0 : delta === "end" ? siblings.length - 1 : i + delta;
    j = Math.max(0, Math.min(siblings.length - 1, j));
    if (j === i) { announce("«" + labelOf(item) + "» في مكانه بالفعل"); return; }
    if (j > i) container.insertBefore(item, siblings[j].nextSibling);
    else container.insertBefore(item, siblings[j]);
    save();
    announce("«" + labelOf(item) + "» بقى رقم " + num(j + 1) + " من " + num(siblings.length));
    var handle = item.querySelector(".dnd-handle");
    if (handle) handle.focus();
  }
  document.addEventListener("keydown", function (e) {
    if (!customizing || !e.target.classList || !e.target.classList.contains("dnd-handle")) return;
    var item = e.target.closest("[data-dnd-id]");
    /* RTL: ArrowLeft moves later (next), ArrowRight moves earlier (previous) */
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); moveItem(item, 1); }
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); moveItem(item, -1); }
    else if (e.key === "Home") { e.preventDefault(); moveItem(item, "home"); }
    else if (e.key === "End") { e.preventDefault(); moveItem(item, "end"); }
  });

  /* ---------- pointer drag (mouse + touch + pen) ---------- */
  var drag = null;
  function clearDropMarks(container) {
    itemsOf(container).forEach(function (el) {
      el.classList.remove("dnd-drop-before", "dnd-drop-after");
    });
  }
  function autoScroll() {
    if (!drag || !drag.active) return;
    var y = drag.y, vh = window.innerHeight;
    if (y < 80) window.scrollBy(0, -14);
    else if (y > vh - 80) window.scrollBy(0, 14);
    var c = drag.container;
    if (c.scrollWidth > c.clientWidth) {
      var r = c.getBoundingClientRect();
      if (drag.x < r.left + 50) c.scrollLeft -= 12;
      else if (drag.x > r.right - 50) c.scrollLeft += 12;
    }
    drag.raf = requestAnimationFrame(autoScroll);
  }
  function dragMove(e) {
    if (!drag) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 7) return;
      drag.active = true;
      drag.item.classList.add("dnd-dragging");
      document.body.classList.add("dnd-active");
      drag.raf = requestAnimationFrame(autoScroll);
    }
    var siblings = itemsOf(drag.container).filter(function (el) { return el !== drag.item; });
    if (!siblings.length) return;
    var axis = drag.container.getAttribute("data-dnd-axis") || "y";
    var target = null, best = Infinity;
    siblings.forEach(function (el) {
      var r = el.getBoundingClientRect();
      var d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      if (d < best) { best = d; target = el; }
    });
    var r = target.getBoundingClientRect();
    var after;
    if (axis === "y") after = e.clientY > r.top + r.height / 2;
    else if (e.clientY < r.top - 8) after = false;
    else if (e.clientY > r.bottom + 8) after = true;
    else after = e.clientX < r.left + r.width / 2;   /* RTL row: left half = later */
    clearDropMarks(drag.container);
    target.classList.add(after ? "dnd-drop-after" : "dnd-drop-before");
    if (after) { if (target.nextSibling !== drag.item) drag.container.insertBefore(drag.item, target.nextSibling); }
    else if (target !== drag.item.nextSibling) drag.container.insertBefore(drag.item, target);
  }
  function dragEnd(cancelled) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.raf) cancelAnimationFrame(d.raf);
    d.item.classList.remove("dnd-dragging");
    document.body.classList.remove("dnd-active");
    clearDropMarks(d.container);
    if (!d.active) return;
    if (cancelled) {
      var byId = {};
      itemsOf(d.container).forEach(function (el) { byId[el.getAttribute("data-dnd-id")] = el; });
      d.originalIds.forEach(function (id) { if (byId[id]) d.container.appendChild(byId[id]); });
      announce("تم إلغاء السحب ورجع «" + labelOf(d.item) + "» لمكانه");
      return;
    }
    save();
    var siblings = itemsOf(d.container);
    announce("تم نقل «" + labelOf(d.item) + "» وبقى رقم " +
      num(siblings.indexOf(d.item) + 1) + " من " + num(siblings.length) + " — اتحفظ على الجهاز");
  }
  document.addEventListener("pointerdown", function (e) {
    if (!customizing) return;
    var handle = e.target.closest(".dnd-handle");
    if (!handle || (e.pointerType === "mouse" && e.button !== 0)) return;
    var item = handle.closest("[data-dnd-id]");
    e.preventDefault();
    drag = {
      item: item, container: item.parentElement, handle: handle,
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      active: false, raf: null,
      originalIds: itemsOf(item.parentElement).map(function (el) {
        return el.getAttribute("data-dnd-id");
      })
    };
    try { handle.setPointerCapture(e.pointerId); } catch (err) {}
  });
  document.addEventListener("pointermove", dragMove);
  document.addEventListener("pointerup", function () { dragEnd(false); });
  document.addEventListener("pointercancel", function () { dragEnd(true); });
  document.addEventListener("keydown", function (e) {
    if (drag && drag.active && e.key === "Escape") dragEnd(true);
  });

  /* small handle for QC / future panels */
  window.LemonB2BCustomize = {
    storageKey: KEY,
    isCustomizing: function () { return customizing; },
    setCustomizing: setCustomizing,
    getState: function () { return JSON.parse(JSON.stringify(state)); }
  };
})();

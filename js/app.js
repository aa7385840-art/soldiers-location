(function () {
  const $ = id => document.getElementById(id);
  const outlets = window.OUTLETS_SEED || [];
  const cfg = window.APP_CONFIG || {};
  let watchId = null;
  let sharing = false;
  let seenAlerts = new Set(JSON.parse(localStorage.getItem("seenAlerts") || "[]"));

  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.remove("hidden");
    setTimeout(() => t.classList.add("hidden"), 3500);
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function outletById(id) { return outlets.find(o => String(o.id) === String(id)); }
  function distMeters(a, b) {
    const R = 6371000, rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function soldierStatus(s) {
    const loc = Store.state.locations[s.id];
    const staleMs = (cfg.staleMinutes || 5) * 60000;
    if (!loc || !loc.sharing || Date.now() - loc.at > staleMs) return "off";
    const o = outletById(s.outletId);
    if (!o) return "far";
    return distMeters(loc, o) <= (cfg.inPlaceRadiusMeters || 300) ? "inplace" : "far";
  }
  const statusLabel = { inplace: "في مكانه", far: "بعيد", off: "قافل اللوكيشين" };
  const statusClass = { inplace: "ok", far: "warn", off: "off" };

  // ---------- Tabs ----------
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
      tab.classList.add("active");
      $(tab.dataset.view).classList.add("active");
      if (tab.dataset.view === "adminView") drawMap();
    });
  });

  // ---------- Outlet search pickers ----------
  function normAr(t) {
    return String(t || "").replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[إأآا]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim().toLowerCase();
  }
  const pickers = {};
  function makePicker(key, searchId, resultsId, hiddenId, selectedId) {
    const search = $(searchId), results = $(resultsId), hidden = $(hiddenId), selected = $(selectedId);
    function setPicked(id) {
      const o = outletById(id);
      hidden.value = o ? o.id : "";
      selected.classList.toggle("hidden", !o);
      selected.textContent = o ? "✅ المنفذ المختار: " + o.name : "";
      if (o) search.value = o.name;
      results.innerHTML = "";
    }
    function show() {
      const q = normAr(search.value);
      if (!q) { results.innerHTML = '<p class="hint">اكتب أول حروف من اسم المنفذ وهيظهر لك.</p>'; return; }
      const list = outlets.filter(o => normAr(o.name).includes(q)).slice(0, 30);
      results.innerHTML = list.length
        ? list.map(o => `<button type="button" data-pick="${o.id}">${esc(o.name)}</button>`).join("")
        : '<p class="hint">لا يوجد منفذ بالاسم ده، جرّب كلمة تانية.</p>';
      results.querySelectorAll("[data-pick]").forEach(b => b.addEventListener("click", () => setPicked(b.dataset.pick)));
    }
    search.addEventListener("input", () => { hidden.value = ""; selected.classList.add("hidden"); show(); });
    search.addEventListener("focus", show);
    pickers[key] = { setPicked };
  }
  makePicker("reg", "regOutletSearch", "regOutletResults", "regOutlet", "regOutletSelected");
  makePicker("my", "myOutletSearch", "myOutletResults", "myOutletPick", "myOutletSelected");
  makePicker("s", "sOutletSearch", "sOutletResults", "sOutlet", "sOutletSelected");
  $("outletCount").textContent = outlets.length;

  function renderOutlets(filter) {
    const q = (filter || "").trim();
    const list = outlets.filter(o => !q || o.name.includes(q));
    $("outletList").innerHTML = list.slice(0, 250).map(o =>
      `<div class="row"><span>${esc(o.name)} <span class="hint">(${esc(o.status || "شغال")})</span></span>
       <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${o.lat},${o.lng}">الموقع على الخريطة</a></div>`
    ).join("") || '<p class="hint">لا توجد نتائج.</p>';
  }
  renderOutlets("");
  $("outletSearch").addEventListener("input", e => renderOutlets(e.target.value));

  // ---------- Soldier ----------
  function currentSoldier() {
    const me = Store.state.me;
    if (!me) return null;
    const found = Store.state.soldiers.find(s => s.id === me.id);
    if (found && found.deleted) return null;
    return found || me;
  }
  function activeSoldiers() { return Store.state.soldiers.filter(s => !s.deleted); }
  function renderSoldierHome() {
    const me = currentSoldier();
    $("registerCard").classList.toggle("hidden", !!me);
    $("soldierHome").classList.toggle("hidden", !me);
    if (!me) return;
    $("myName").textContent = me.name;
    $("myRank").textContent = me.rank || "جندي";
    const o = outletById(me.outletId);
    $("myOutlet").textContent = o ? "المنفذ: " + o.name : "لم يُحدد منفذ بعد";
    pickers.my.setPicked(me.outletId || "");
    renderMyAlerts();
    updateLocWarning();
  }
  $("registerBtn").addEventListener("click", () => {
    const name = $("regName").value.trim();
    const phone = $("regPhone").value.trim();
    if (name.split(/\s+/).length < 3) return toast("اكتب الاسم الثلاثي كامل");
    if (!/^01\d{9}$/.test(phone.replace(/\s/g, ""))) return toast("اكتب رقم تليفون صحيح 11 رقم يبدأ بـ01");
    if (!$("regOutlet").value) return toast("ابحث عن منفذك واضغط عليه عشان تضيف نفسك فيه");
    let s = Store.state.soldiers.find(x => x.phone === phone);
    if (!s) s = { id: Store.uid() };
    Object.assign(s, { name, phone, rank: $("regRank").value.trim() || "جندي", outletId: $("regOutlet").value || s.outletId || "" });
    Store.upsertSoldier(s);
    Store.setMe(s);
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    localStorage.setItem("appRole", "soldier"); applyRole();
    toast("تم التسجيل، أهلًا " + name);
    renderSoldierHome(); renderAdmin();
  });
  $("logoutBtn").addEventListener("click", () => { stopSharing(); Store.setMe(null); renderSoldierHome(); });
  const ops = $("openPhoneSettings");
  if (ops) ops.addEventListener("click", () => { const st = $("settingsSteps"); if (st) st.hidden = false; toast("اضغط مطولًا على أيقونة التطبيق ثم معلومات التطبيق"); });
  document.querySelectorAll(".setting-row").forEach(row => row.addEventListener("click", async () => {
    const kind = row.dataset.settings;
    if (kind === "notif" && "Notification" in window) {
      const r = await Notification.requestPermission();
      if (r === "granted") return toast("تم تفعيل الإشعارات ✅");
    }
    const urls = {
      battery: "intent://#Intent;action=android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS;end",
      data: "intent://#Intent;action=android.settings.DATA_USAGE_SETTINGS;end",
      app: "intent://#Intent;action=android.settings.SETTINGS;end",
      notif: "intent://#Intent;action=android.settings.APP_NOTIFICATION_SETTINGS;end"
    };
    location.href = urls[kind] || urls.app;
  }));
  let wakeLock = null;
  if ($("wakeLockBtn")) $("wakeLockBtn").addEventListener("click", async () => {
    try {
      if (wakeLock) { await wakeLock.release(); wakeLock = null; $("wakeLockBtn").textContent = "💡 خلي الشاشة صاحية أثناء الخدمة"; toast("تم إيقاف إبقاء الشاشة صاحية"); return; }
      wakeLock = await navigator.wakeLock.request("screen");
      $("wakeLockBtn").textContent = "💡 الشاشة صاحية — اضغط للإيقاف";
      toast("الشاشة هتفضل صاحية طول ما البرنامج مفتوح");
    } catch (e) { toast("المتصفح لا يدعم إبقاء الشاشة صاحية"); }
  });
  if ($("notifBtn")) $("notifBtn").addEventListener("click", async () => {
    if (!("Notification" in window)) return toast("المتصفح لا يدعم الإشعارات");
    const r = await Notification.requestPermission();
    toast(r === "granted" ? "تم تفعيل الإشعارات ✅" : "الإشعارات مرفوضة — فعّلها من إعدادات التطبيق");
  });
  if (navigator.getBattery) navigator.getBattery().then(b => {
    const show = () => { $("batteryInfo").textContent = "البطارية: " + Math.round(b.level * 100) + "%" + (b.charging ? " (بيشحن)" : ""); };
    show(); b.addEventListener("levelchange", show); b.addEventListener("chargingchange", show);
  }).catch(() => {});
  $("saveMyOutletBtn").addEventListener("click", () => {
    const me = currentSoldier();
    if (!me) return;
    if (!$("myOutletPick").value) return toast("ابحث عن المنفذ واضغط عليه الأول");
    me.outletId = $("myOutletPick").value;
    Store.upsertSoldier(me); Store.setMe(me);
    toast("تمت إضافتك في منفذ " + (outletById(me.outletId) || {}).name + " ✅");
    renderSoldierHome(); renderAdmin();
  });

  function stopSharing() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null; sharing = false;
    const me = currentSoldier();
    if (me) {
      const loc = Store.state.locations[me.id] || {};
      Store.setLocation(me.id, Object.assign({}, loc, { sharing: false, at: Date.now() }));
    }
    $("shareBtn").textContent = "📍 شارك موقعي";
    $("locStatus").textContent = "الموقع: غير مشارك";
    if (typeof updateLocWarning === "function") updateLocWarning();
  }
  function updateLocWarning() {
    const me = currentSoldier();
    $("locWarning").classList.toggle("hidden", !me || sharing);
  }
  function startSharing() {
    const me = currentSoldier();
    if (!me || sharing) return;
    if (!("geolocation" in navigator)) return toast("المتصفح لا يدعم تحديد الموقع");
    sharing = true;
    localStorage.setItem("sharingOn", "1");
    updateLocWarning();
    $("shareBtn").textContent = "⏹ إيقاف مشاركة الموقع";
    $("locStatus").textContent = "الموقع: جارٍ التحديد...";
    watchId = navigator.geolocation.watchPosition(pos => {
      const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy), sharing: true, at: Date.now(), name: me.name };
      Store.setLocation(me.id, loc);
      const o = outletById(me.outletId);
      let extra = "";
      if (o) extra = " — المسافة من منفذك " + Math.round(distMeters(loc, o)) + " متر";
      $("locStatus").textContent = "الموقع: مشارك الآن" + extra;
      renderAdmin();
    }, err => {
      sharing = false;
      updateLocWarning();
      notify("⚠️ اللوكيشين مقفول", "خلي اللوكيشين مفتوح على طول عشان موقعك يوصل للأدمن ويستمر تحديثه.");
      $("shareBtn").textContent = "📍 شارك موقعي";
      $("locStatus").textContent = "الموقع: تعذر التحديد — فعّل إذن الموقع والـGPS";
      toast("فعّل إذن الموقع من إعدادات المتصفح");
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  }
  $("shareBtn").addEventListener("click", () => {
    if (sharing) { localStorage.setItem("sharingOn", "0"); stopSharing(); updateLocWarning(); toast("تم إيقاف مشاركة الموقع"); renderAdmin(); return; }
    startSharing();
  });
  $("locWarningBtn").addEventListener("click", startSharing);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && localStorage.getItem("sharingOn") === "1") startSharing();
  });
  setInterval(() => {
    const me = currentSoldier();
    if (!me || sharing) return;
    updateLocWarning();
    const last = Number(localStorage.getItem("lastLocRemind") || 0);
    if (Date.now() - last > 10 * 60000) {
      localStorage.setItem("lastLocRemind", String(Date.now()));
      notify("⚠️ اللوكيشين مقفول", "خلي اللوكيشين مفتوح على طول عشان موقعك يوصل للأدمن ويستمر تحديثه حتى وانت مش بتستخدم البرنامج.");
    }
  }, 60000);

  $("checkinBtn").addEventListener("click", () => {
    const me = currentSoldier();
    if (!me) return;
    const finish = loc => {
      const o = outletById(me.outletId);
      let outletName = o ? o.name : "";
      if (!o && loc) {
        let best = null, bd = 1e12;
        outlets.forEach(x => { const d = distMeters(loc, x); if (d < bd) { bd = d; best = x; } });
        if (best && bd < 2000) outletName = best.name;
      }
      Store.addCheckin({ soldierId: me.id, name: me.name, rank: me.rank || "جندي", outletId: me.outletId || "", outletName, lat: loc ? loc.lat : null, lng: loc ? loc.lng : null, at: Date.now() });
      $("checkinStatus").textContent = "تم تسجيل حضورك" + (outletName ? " في منفذ " + outletName : "") + " الساعة " + new Date().toLocaleTimeString("ar-EG");
      toast("تم تسجيل الحضور ✅");
      renderAdmin();
    };
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        p => finish({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => finish(Store.state.locations[me.id] || null),
        { enableHighAccuracy: true, timeout: 10000 });
    } else finish(null);
  });

  // ---------- Alerts (soldier side) ----------
  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = 880; g.gain.value = 0.15;
      o.start(); o.stop(ctx.currentTime + 0.4);
    } catch (e) {}
  }
  function notify(title, body) {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    beep();
    if ("Notification" in window && Notification.permission === "granted") {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body, icon: "icons/icon-192.png", dir: "rtl", lang: "ar" })).catch(() => new Notification(title, { body }));
      } else new Notification(title, { body });
    }
    toast(title + ": " + body);
  }
  function myAlerts() {
    const me = currentSoldier();
    if (!me) return [];
    return Store.state.alerts.filter(a => a.target === "all" || a.target === me.id);
  }
  function renderMyAlerts() {
    const list = myAlerts();
    $("myAlerts").innerHTML = list.length ? list.map(a =>
      `<div class="alert-item"><b>🔔 تنبيه</b><p>${esc(a.text)}</p><span class="hint">${new Date(a.at).toLocaleString("ar-EG")}</span></div>`
    ).join("") : '<p class="hint">لا توجد تنبيهات.</p>';
    list.forEach(a => {
      if (!seenAlerts.has(a.id)) {
        seenAlerts.add(a.id);
        localStorage.setItem("seenAlerts", JSON.stringify([...seenAlerts].slice(-100)));
        if (Date.now() - a.at < 10 * 60000) notify("تنبيه من الأدمن", a.text);
      }
    });
  }

  // ---------- Admin ----------
  let adminIn = sessionStorage.getItem("adminIn") === "1";
  let currentAdminId = sessionStorage.getItem("adminId") || "main";
  async function hashPass(t) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("mostaqbal:" + t));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  function mainAdmin() { return Store.state.admins.find(a => a.id === "main"); }
  function renderAdminGate() {
    document.querySelectorAll(".tab").forEach(t =>
      t.classList.toggle("hidden", t.dataset.view === "outletsView" && !adminIn));
    $("adminLogin").classList.toggle("hidden", adminIn);
    $("adminPanel").classList.toggle("hidden", !adminIn);
    if (adminIn) renderAdmin();
  }
  $("adminLoginBtn").addEventListener("click", async () => {
    const pass = $("adminPass").value;
    const h = await hashPass(pass);
    const main = mainAdmin();
    let okId = null;
    if (main && main.passHash) { if (h === main.passHash) okId = "main"; }
    else if (pass === (cfg.adminPassword || "")) okId = "main";
    if (!okId) {
      const a = Store.state.admins.find(x => x.id !== "main" && x.passHash === h);
      if (a) okId = a.id;
    }
    if (okId) {
      adminIn = true; currentAdminId = okId;
      sessionStorage.setItem("adminIn", "1"); sessionStorage.setItem("adminId", okId);
      localStorage.setItem("appRole", "admin"); applyRole(); renderAdminGate();
      toast("أهلًا بيك في لوحة الأدمن");
    } else toast("كلمة المرور غير صحيحة");
  });
  $("addAdminBtn").addEventListener("click", async () => {
    const name = $("newAdminName").value.trim(), pass = $("newAdminPass").value;
    if (!name) return toast("اكتب اسم الأدمن");
    if (pass.length < 6) return toast("كلمة المرور 6 حروف أو أرقام على الأقل");
    Store.upsertAdmin({ id: Store.uid(), name, passHash: await hashPass(pass), at: Date.now() });
    $("newAdminName").value = ""; $("newAdminPass").value = "";
    toast("تمت إضافة الأدمن " + name + " ✅"); renderAdmin();
  });
  $("changePassBtn").addEventListener("click", async () => {
    const cur = $("curAdminPass").value, n1 = $("newMyPass").value, n2 = $("newMyPass2").value;
    if (n1.length < 6) return toast("كلمة المرور الجديدة 6 على الأقل");
    if (n1 !== n2) return toast("كلمة المرور الجديدة وتأكيدها مش زي بعض");
    const curHash = await hashPass(cur);
    if (currentAdminId === "main") {
      const main = mainAdmin();
      const ok = main && main.passHash ? curHash === main.passHash : cur === (cfg.adminPassword || "");
      if (!ok) return toast("كلمة المرور الحالية غير صحيحة");
      Store.upsertAdmin({ id: "main", name: (main && main.name) || "الأدمن الرئيسي", passHash: await hashPass(n1), at: Date.now() });
    } else {
      const me = Store.state.admins.find(a => a.id === currentAdminId);
      if (!me || curHash !== me.passHash) return toast("كلمة المرور الحالية غير صحيحة");
      me.passHash = await hashPass(n1); Store.upsertAdmin(me);
    }
    $("curAdminPass").value = ""; $("newMyPass").value = ""; $("newMyPass2").value = "";
    toast("تم تغيير كلمة المرور ✅");
  });
  $("adminLogoutBtn").addEventListener("click", () => { adminIn = false; sessionStorage.removeItem("adminIn"); sessionStorage.removeItem("adminId"); renderAdminGate(); });

  function renderAdmin() {
    if (!adminIn) return;
    const soldiers = activeSoldiers();
    const counts = { inplace: 0, far: 0, off: 0 };
    soldiers.forEach(s => counts[soldierStatus(s)]++);
    $("countInplace").textContent = counts.inplace;
    $("countFar").textContent = counts.far;
    $("countOff").textContent = counts.off;

    $("alertTarget").innerHTML = '<option value="all">كل الجنود</option>' +
      soldiers.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join("");

    const q = normAr(($("soldierSearch").value || ""));
    const shown = Store.state.soldiers.filter(s => !q ||
      normAr(s.name).includes(q) || (s.phone || "").includes(q) ||
      normAr((outletById(s.outletId) || {}).name || "").includes(q));
    $("soldierList").innerHTML = shown.length ? shown.map(s => {
      const st = soldierStatus(s);
      const loc = Store.state.locations[s.id];
      const o = outletById(s.outletId);
      const mapLink = loc && loc.lat ? ` <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${loc.lat},${loc.lng}">موقعه</a>` : "";
      if (s.deleted) return `<div class="row"><span><b>${esc(s.name)}</b> — ${esc(s.rank || "جندي")} <span class="hint">(محذوف)</span><br>
        <span class="hint">${esc(s.phone || "")} · ${o ? esc(o.name) : "بدون منفذ"}</span></span>
        <span><button class="btn small" data-restore="${s.id}">♻️ استرجاع</button>
        <button class="btn danger" data-purge="${s.id}">حذف نهائي</button></span></div>`;
      return `<div class="row"><span><span class="dot ${statusClass[st]}"></span><b>${esc(s.name)}</b> — ${esc(s.rank || "جندي")}<br>
        <span class="hint">${esc(s.phone || "")} · ${o ? esc(o.name) : "بدون منفذ"} · ${statusLabel[st]}${loc && loc.at ? " · آخر تحديث " + new Date(loc.at).toLocaleTimeString("ar-EG") : ""}</span>${mapLink}</span>
        <span>${st === "off" ? `<button class="btn small" data-loc-alert="${s.id}">🔔 تنبيه فتح اللوكيشين</button>` : ""}
        <button class="btn small" data-edit="${s.id}">تعديل</button>
        <button class="btn danger" data-del="${s.id}">حذف</button></span></div>`;
    }).join("") : '<p class="hint">لا توجد نتائج. أضف جنديًا من النموذج تحت أو استورد من Excel.</p>';
    document.querySelectorAll("[data-restore]").forEach(b => b.addEventListener("click", () => {
      Store.restoreSoldier(b.dataset.restore); renderAdmin(); toast("تم استرجاع الجندي ✅");
    }));
    document.querySelectorAll("[data-purge]").forEach(b => b.addEventListener("click", () => {
      const s = Store.state.soldiers.find(x => x.id === b.dataset.purge);
      if (s && confirm("حذف نهائي للجندي " + s.name + "؟ مش هتقدر تسترجعه بعد كده.")) { Store.purgeSoldier(s.id); renderAdmin(); toast("تم الحذف النهائي"); }
    }));
    const admins = [{ id: "main", name: (mainAdmin() || {}).name || "الأدمن الرئيسي" }]
      .concat(Store.state.admins.filter(a => a.id !== "main"));
    $("adminList").innerHTML = admins.map(a =>
      `<div class="row"><span>🛡️ <b>${esc(a.name)}</b>${a.id === currentAdminId ? ' <span class="hint">(أنت)</span>' : ""}</span>
       ${a.id !== "main" && a.id !== currentAdminId ? `<button class="btn danger" data-del-admin="${a.id}">حذف الأدمن</button>` : ""}</div>`).join("");
    document.querySelectorAll("[data-del-admin]").forEach(b => b.addEventListener("click", () => {
      const a = Store.state.admins.find(x => x.id === b.dataset.delAdmin);
      if (a && confirm("حذف الأدمن " + a.name + "؟")) { Store.deleteAdmin(a.id); renderAdmin(); toast("تم حذف الأدمن"); }
    }));

    document.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
      const s = soldiers.find(x => x.id === b.dataset.edit);
      if (!s) return;
      $("editId").value = s.id; $("sSerial").value = s.serial || "";
      $("sName").value = s.name; $("sPhone").value = s.phone || "";
      $("sRank").value = s.rank || "جندي"; pickers.s.setPicked(s.outletId || "");
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    }));
    document.querySelectorAll("[data-loc-alert]").forEach(b => b.addEventListener("click", () => {
      Store.addAlert({ text: "⚠️ اللوكيشين مقفول. خلي اللوكيشين مفتوح على طول عشان موقعك يوصل ويستمر تحديثه حتى وانت مش بتستخدم البرنامج.", target: b.dataset.locAlert, at: Date.now() });
      toast("تم إرسال تنبيه فتح اللوكيشين 🔔");
    }));
    document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
      const s = soldiers.find(x => x.id === b.dataset.del);
      if (s && confirm("حذف الجندي " + s.name + "؟ تقدر تسترجعه بعدين بالبحث عنه.")) { Store.deleteSoldier(s.id); renderAdmin(); toast("تم حذف الجندي — تقدر تسترجعه بالبحث عنه"); }
    }));

    const checks = Store.state.checkins.slice(0, 30);
    $("checkinList").innerHTML = checks.length ? checks.map(c =>
      `<div class="row"><span><b>${esc(c.name)}</b> — ${esc(c.rank || "جندي")}<br><span class="hint">${esc(c.outletName || "منفذ غير محدد")} · ${new Date(c.at).toLocaleString("ar-EG")}</span></span></div>`
    ).join("") : '<p class="hint">لا توجد تسجيلات بعد.</p>';

    drawMap();
  }

  $("soldierSearch").addEventListener("input", () => renderAdmin());
  document.querySelectorAll(".stat").forEach(b => b.addEventListener("click", () => {
    const st = b.dataset.status;
    const names = activeSoldiers().filter(s => soldierStatus(s) === st);
    const box = $("statusNames");
    box.classList.remove("hidden");
    box.innerHTML = `<h3>${statusLabel[st]} (${names.length})</h3>` +
      (names.length ? names.map(s => `<div class="row"><span>${esc(s.name)} — ${esc(s.rank || "جندي")}</span><span class="hint">${esc((outletById(s.outletId) || {}).name || "")}</span></div>`).join("") : '<p class="hint">لا أحد.</p>');
  }));

  $("saveSoldierBtn").addEventListener("click", () => {
    const name = $("sName").value.trim(), phone = $("sPhone").value.trim();
    if (!name || !phone) return toast("اكتب الاسم ورقم التليفون");
    Store.upsertSoldier({
      id: $("editId").value || undefined,
      serial: $("sSerial").value.trim(), name, phone,
      rank: $("sRank").value.trim() || "جندي", outletId: $("sOutlet").value
    });
    $("editId").value = ""; $("sSerial").value = ""; $("sName").value = ""; $("sPhone").value = "";
    pickers.s.setPicked(""); $("sOutletSearch").value = "";
    toast("تم حفظ الجندي"); renderAdmin();
  });
  $("clearSoldierBtn").addEventListener("click", () => {
    $("editId").value = ""; $("sSerial").value = ""; $("sName").value = ""; $("sPhone").value = ""; $("sRank").value = "جندي";
    pickers.s.setPicked(""); $("sOutletSearch").value = "";
  });

  $("sendAlertBtn").addEventListener("click", () => {
    const text = $("alertText").value.trim();
    if (!text) return toast("اكتب نص التنبيه");
    Store.addAlert({ text, target: $("alertTarget").value, at: Date.now() });
    $("alertText").value = "";
    toast("تم إرسال التنبيه 🔔");
    renderMyAlerts();
  });

  // ---------- Excel / CSV import ----------
  function importRows(rows) {
    let added = 0, updated = 0;
    rows.forEach(r => {
      const vals = Object.values(r).map(v => String(v == null ? "" : v).trim());
      const name = r["الاسم"] || r["الاسم الثلاثي"] || r["name"] || vals[1] || "";
      const phone = String(r["رقم التليفون"] || r["التليفون"] || r["phone"] || vals[2] || "").replace(/\s/g, "");
      if (!name || !phone) return;
      const serial = r["مسلسل"] || r["serial"] || vals[0] || "";
      const rank = r["الدرجة"] || r["rank"] || vals[3] || "جندي";
      const existing = Store.state.soldiers.find(x => x.phone === phone);
      Store.upsertSoldier(Object.assign({}, existing || {}, {
        id: existing ? existing.id : undefined,
        serial: String(serial), name: String(name), phone, rank: String(rank) || "جندي",
        outletId: existing ? existing.outletId : ""
      }));
      existing ? updated++ : added++;
    });
    $("importStatus").textContent = `تم الاستيراد: ${added} جديد، ${updated} محدّث.`;
    toast("تم استيراد الجنود ✅");
    renderAdmin();
  }
  $("excelFile").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    if (/\.csv$/i.test(file.name)) {
      file.text().then(text => {
        const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
        const head = lines[0].split(",").map(h => h.trim());
        const rows = lines.slice(1).map(line => {
          const cells = line.split(",");
          const obj = {}; head.forEach((h, i) => obj[h] = (cells[i] || "").trim());
          return obj;
        });
        importRows(rows);
      });
      return;
    }
    const loadXlsx = () => new Promise((res, rej) => {
      if (window.XLSX) return res();
      const s = document.createElement("script");
      s.src = "https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js";
      s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
    loadXlsx().then(() => file.arrayBuffer()).then(buf => {
      const wb = XLSX.read(buf);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      importRows(rows);
    }).catch(() => toast("تعذر قراءة ملف Excel — جرّب CSV أو تأكد من الإنترنت"));
  });

  $("exportBtn").addEventListener("click", () => {
    const rows = [["مسلسل", "الاسم", "رقم التليفون", "الدرجة", "المنفذ", "الحالة"]];
    activeSoldiers().forEach(s => rows.push([s.serial || "", s.name, s.phone, s.rank || "جندي", (outletById(s.outletId) || {}).name || "", statusLabel[soldierStatus(s)]]));
    const csv = "\uFEFF" + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "الجنود.csv"; a.click();
    URL.revokeObjectURL(a.href);
  });

  // ---------- Canvas map ----------
  function drawMap() {
    const cv = $("map");
    if (!cv || !adminIn) return;
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height, pad = 30;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0c1d33"; ctx.fillRect(0, 0, W, H);
    const pts = outlets.concat(Object.values(Store.state.locations).filter(l => l.lat));
    if (!pts.length) return;
    let minLat = 1e9, maxLat = -1e9, minLng = 1e9, maxLng = -1e9;
    pts.forEach(p => { minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat); minLng = Math.min(minLng, p.lng); maxLng = Math.max(maxLng, p.lng); });
    const X = lng => pad + (lng - minLng) / (maxLng - minLng || 1) * (W - 2 * pad);
    const Y = lat => H - pad - (lat - minLat) / (maxLat - minLat || 1) * (H - 2 * pad);
    ctx.strokeStyle = "#1d3557";
    for (let i = 1; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(pad + i * (W - 2 * pad) / 6, pad); ctx.lineTo(pad + i * (W - 2 * pad) / 6, H - pad); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, pad + i * (H - 2 * pad) / 6); ctx.lineTo(W - pad, pad + i * (H - 2 * pad) / 6); ctx.stroke();
    }
    ctx.fillStyle = "#c9a227";
    outlets.forEach(o => { ctx.beginPath(); ctx.arc(X(o.lng), Y(o.lat), 3, 0, 7); ctx.fill(); });
    activeSoldiers().forEach(s => {
      const loc = Store.state.locations[s.id];
      if (!loc || !loc.lat) return;
      const st = soldierStatus(s);
      ctx.fillStyle = st === "inplace" ? "#2ecc71" : st === "far" ? "#e07b24" : "#95a5b8";
      ctx.beginPath(); ctx.arc(X(loc.lng), Y(loc.lat), 8, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 15px Tahoma"; ctx.textAlign = "center";
      ctx.fillText(s.name.split(" ")[0], X(loc.lng), Y(loc.lat) - 14);
    });
  }

  // ---------- Separate interfaces: soldier / admin ----------
  function applyRole() {
    let role = localStorage.getItem("appRole");
    if (!role && adminIn) role = "admin";
    if (!role && currentSoldier()) role = "soldier";
    $("roleGate").classList.add("hidden");
    $("mainTabs").classList.remove("hidden");
    document.querySelectorAll(".tab").forEach(t =>
      t.classList.toggle("hidden", t.dataset.view === "outletsView" && !adminIn));
    const home = role === "admin" ? "adminView" : "soldierView";
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === home));
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === home));
    if (role === "admin") { renderAdminGate(); drawMap(); }
  }
  $("chooseSoldierBtn").addEventListener("click", () => { localStorage.setItem("appRole", "soldier"); applyRole(); });
  $("chooseAdminBtn").addEventListener("click", () => { localStorage.setItem("appRole", "admin"); applyRole(); });
  if ($("switchRoleBtn")) $("switchRoleBtn").addEventListener("click", () => { localStorage.removeItem("appRole"); applyRole(); });

  // ---------- PWA install ----------
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); deferredPrompt = e;
    $("installBanner").classList.remove("hidden");
  });
  if (!window.matchMedia("(display-mode: standalone)").matches) {
    setTimeout(() => { if (!deferredPrompt) $("installBanner").classList.remove("hidden"); }, 1500);
  }
  $("installBtn").addEventListener("click", async () => {
    if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $("installBanner").classList.add("hidden"); }
    else {
      const hint = $("installHint");
      hint.classList.remove("hidden");
      hint.textContent = "أندرويد: قائمة المتصفح ⋮ ثم «تثبيت التطبيق». آيفون: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».";
    }
  });
  $("installClose").addEventListener("click", () => $("installBanner").classList.add("hidden"));
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

  // ---------- Init ----------
  Store.onChange(() => { renderMyAlerts(); if (adminIn) renderAdmin(); });
  renderSoldierHome();
  renderAdminGate();
  applyRole();
  if (currentSoldier() && localStorage.getItem("sharingOn") === "1") startSharing();
  updateLocWarning();
  Store.initFirebase().then(ok => {
    $("syncBadge").textContent = ok ? "مزامنة Firebase" : "محلي";
    renderSoldierHome(); renderAdmin();
  });
  setInterval(() => { if (adminIn) renderAdmin(); }, 30000);
})();

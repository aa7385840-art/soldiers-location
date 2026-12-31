// طبقة البيانات: localStorage دائمًا + مزامنة Firestore لو الإعدادات موجودة
(function () {
  const KEY = "mostaqbal-soldiers-v1";
  let state = load();
  let db = null;
  const listeners = [];

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const st = JSON.parse(raw); st.admins = st.admins || []; return st; }
    } catch (e) {}
    return { soldiers: [], locations: {}, checkins: [], alerts: [], admins: [], me: null };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    listeners.forEach(fn => { try { fn(state); } catch (e) {} });
  }
  function onChange(fn) { listeners.push(fn); }

  // ---- Firestore sync (اختياري) ----
  function firebaseReady() {
    const f = (window.APP_CONFIG || {}).firebase || {};
    return !!(f.apiKey && f.projectId);
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  async function initFirebase() {
    if (!firebaseReady()) return false;
    try {
      await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
      await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js");
      firebase.initializeApp(window.APP_CONFIG.firebase);
      db = firebase.firestore();
      ["soldiers", "checkins", "alerts", "admins"].forEach(col => {
        db.collection(col).onSnapshot(snap => {
          state[col] = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
          save();
        }, err => console.warn(col, err));
      });
      db.collection("locations").onSnapshot(snap => {
        const locs = {};
        snap.docs.forEach(d => { locs[d.id] = d.data(); });
        state.locations = locs;
        save();
      }, err => console.warn("locations", err));
      return true;
    } catch (e) {
      console.warn("Firebase init failed, local mode", e);
      db = null;
      return false;
    }
  }
  function push(col, id, data) {
    if (!db) return;
    db.collection(col).doc(String(id)).set(data, { merge: true }).catch(e => console.warn(e));
  }
  function remove(col, id) {
    if (!db) return;
    db.collection(col).doc(String(id)).delete().catch(e => console.warn(e));
  }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  window.Store = {
    get state() { return state; },
    onChange, save, uid, initFirebase,
    get synced() { return !!db; },

    upsertSoldier(s) {
      if (!s.id) s.id = uid();
      const i = state.soldiers.findIndex(x => x.id === s.id);
      if (i >= 0) state.soldiers[i] = s; else state.soldiers.push(s);
      save(); push("soldiers", s.id, s);
      return s;
    },
    deleteSoldier(id) {
      const s = state.soldiers.find(x => x.id === id);
      if (s) { s.deleted = true; s.deletedAt = Date.now(); push("soldiers", id, s); }
      delete state.locations[id];
      save(); remove("locations", id);
    },
    restoreSoldier(id) {
      const s = state.soldiers.find(x => x.id === id);
      if (s) { s.deleted = false; delete s.deletedAt; push("soldiers", id, s); }
      save();
    },
    purgeSoldier(id) {
      state.soldiers = state.soldiers.filter(x => x.id !== id);
      delete state.locations[id];
      save(); remove("soldiers", id); remove("locations", id);
    },
    upsertAdmin(a) {
      if (!a.id) a.id = uid();
      const i = state.admins.findIndex(x => x.id === a.id);
      if (i >= 0) state.admins[i] = a; else state.admins.push(a);
      save(); push("admins", a.id, a);
      return a;
    },
    deleteAdmin(id) {
      state.admins = state.admins.filter(x => x.id !== id);
      save(); remove("admins", id);
    },
    setLocation(soldierId, loc) {
      state.locations[soldierId] = loc;
      save(); push("locations", soldierId, loc);
    },
    addCheckin(c) {
      c.id = uid();
      state.checkins.unshift(c);
      state.checkins = state.checkins.slice(0, 200);
      save(); push("checkins", c.id, c);
      return c;
    },
    addAlert(a) {
      a.id = uid();
      state.alerts.unshift(a);
      state.alerts = state.alerts.slice(0, 100);
      save(); push("alerts", a.id, a);
      return a;
    },
    setMe(me) { state.me = me; save(); }
  };
})();

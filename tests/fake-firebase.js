// Fake Firebase compat SDK for browser tests. DB lives in localStorage (shared across tabs),
// the signed-in user in sessionStorage (per tab). Every read/write is checked with the real rules file.
(function () {
  const RE = window.RulesEval;
  const xhr = new XMLHttpRequest();
  xhr.open('GET', '/egg-hatchery/database.rules.json', false);
  xhr.send();
  const RULES = JSON.parse(xhr.responseText.replace(/auth\.token\.email\.toLowerCase\(\) == '[^']*'/, "auth.token.email.toLowerCase() == '" + (localStorage.getItem('fake_owner') || 'owner@gmail.com') + "'")).rules;
  const DBKEY = 'fake_rtdb';
  const loadDB = () => JSON.parse(localStorage.getItem(DBKEY) || 'null');
  const saveDB = v => localStorage.setItem(DBKEY, JSON.stringify(v));
  window.__fakeLog = [];

  // ---------- auth ----------
  let currentUser = JSON.parse(sessionStorage.getItem('fake_user') || 'null');
  const authListeners = [];
  const authToken = () => currentUser ? { uid: currentUser.uid, token: { email: currentUser.email, email_verified: currentUser.emailVerified !== false } } : null;
  function setUser(u) {
    currentUser = u;
    if (u) sessionStorage.setItem('fake_user', JSON.stringify(u)); else sessionStorage.removeItem('fake_user');
    authListeners.forEach(cb => setTimeout(() => cb(currentUser), 0));
    notifyAll();
  }
  function GoogleAuthProvider() { this.setCustomParameters = () => {}; }
  GoogleAuthProvider.credential = idToken => ({ providerId: 'google.com', idToken });
  const authObj = {
    get currentUser() { return currentUser ? { ...currentUser, getIdToken: () => Promise.resolve('fake-id-token-' + currentUser.uid) } : null; },
    onAuthStateChanged(cb) { authListeners.push(cb); setTimeout(() => cb(currentUser), 0); return () => {}; },
    signInWithPopup() {
      const u = JSON.parse(sessionStorage.getItem('fake_next_user') || 'null');
      if (!u) return Promise.reject({ code: 'auth/popup-closed-by-user' });
      setUser(u); return Promise.resolve({ user: u });
    },
    signInWithRedirect() { return this.signInWithPopup(); },
    signInWithCredential(cred) {
      // the fake Google button hands over the user as a JSON "id token"
      let u; try { u = JSON.parse(cred.idToken); } catch (e) { return Promise.reject({ code: 'auth/invalid-credential' }); }
      setUser(u); return Promise.resolve({ user: u });
    },
    getRedirectResult() { return Promise.resolve({ user: null }); },
    signOut() { setUser(null); return Promise.resolve(); },
    setPersistence() { return Promise.resolve(); }
  };

  // ---------- database ----------
  let pushCounter = 0;
  const pushKey = () => '-' + Date.now().toString(36).padStart(9, '0') + (pushCounter++).toString(36).padStart(4, '0') + Math.random().toString(36).slice(2, 6);
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  class Snapshot {
    constructor(key, value, orderedKeys) { this.key = key; this._v = value === undefined ? null : value; this._keys = orderedKeys; }
    val() { return RE.clone(this._v); }
    exists() { return this._v !== null; }
    child(p) { return new Snapshot(p.split('/').pop(), RE.getAt(this._v, RE.split(p))); }
    forEach(cb) {
      if (!isObj(this._v)) return false;
      const keys = this._keys || Object.keys(this._v).sort();
      for (const k of keys) { if (cb(new Snapshot(k, this._v[k])) === true) return true; }
      return false;
    }
  }

  const listeners = new Set();
  function computeQuery(segs, q) {
    let v = RE.getAt(loadDB(), segs);
    let keys = isObj(v) ? Object.keys(v).sort() : null;
    if (q && isObj(v)) {
      if (q.orderByChild && q.equalTo !== undefined) keys = keys.filter(k => isObj(v[k]) && v[k][q.orderByChild] === q.equalTo);
      if (q.limitToLast) keys = keys.slice(-q.limitToLast);
      const o = {}; keys.forEach(k => { o[k] = v[k]; }); v = keys.length ? o : null;
    }
    return { v, keys };
  }
  function evalListener(L) {
    if (L.segs[0] === '.info') { const c = !window.__fakeOffline; if (L.last !== c) { L.last = c; L.cb(new Snapshot('connected', c)); } return; }
    if (!RE.canRead(RULES, loadDB(), L.segs.join('/'), authToken(), Date.now())) {
      if (!L.denied) { L.denied = true; L.err && L.err({ code: 'PERMISSION_DENIED', message: 'permission_denied' }); }
      return;
    }
    L.denied = false;
    const { v, keys } = computeQuery(L.segs, L.q);
    const s = JSON.stringify(v);
    if (s !== L.last) { L.last = s; L.cb(new Snapshot(L.segs[L.segs.length - 1] || null, v, keys)); }
  }
  function notifyAll() { listeners.forEach(evalListener); }
  window.addEventListener('storage', e => { if (e.key === DBKEY) notifyAll(); });
  window.__fakeNotify = notifyAll;

  function write(updates) {
    if (window.__fakeOffline) return new Promise(() => {}); // never resolves (like a queued offline write)
    const now = Date.now();
    const r = RE.checkWrite(RULES, loadDB(), updates, authToken(), now);
    if (!r.ok) {
      window.__fakeLog.push('DENIED ' + r.reason + ' ' + JSON.stringify(Object.keys(updates)));
      return Promise.reject({ code: 'PERMISSION_DENIED', message: r.reason });
    }
    saveDB(r.newRoot);
    notifyAll();
    return Promise.resolve();
  }

  class Ref {
    constructor(segs, q) { this._s = segs; this._q = q || null; this.key = segs.length ? segs[segs.length - 1] : null; }
    child(p) { return new Ref([...this._s, ...RE.split(p)]); }
    push(v) {
      const r = this.child(pushKey());
      if (v !== undefined) { const p = r.set(v); r.then = p.then.bind(p); r.catch = p.catch.bind(p); }
      return r;
    }
    set(v) { return write({ [this._s.join('/')]: v === undefined ? null : v }); }
    update(obj) {
      const u = {}; Object.entries(obj).forEach(([k, v]) => { u[[...this._s, ...RE.split(k)].join('/')] = v === undefined ? null : v; });
      return write(u);
    }
    remove() { return this.set(null); }
    orderByChild(c) { return new Ref(this._s, { ...this._q, orderByChild: c }); }
    orderByKey() { return new Ref(this._s, { ...this._q }); }
    equalTo(v) { return new Ref(this._s, { ...this._q, equalTo: v }); }
    limitToLast(n) { return new Ref(this._s, { ...this._q, limitToLast: n }); }
    on(ev, cb, err) {
      const L = { segs: this._s, q: this._q, cb, err, last: undefined, ref: this };
      listeners.add(L);
      setTimeout(() => evalListener(L), 0);
      return cb;
    }
    off(ev, cb) { listeners.forEach(L => { if (L.cb === cb && L.segs.join('/') === this._s.join('/')) listeners.delete(L); }); }
    once() {
      if (window.__fakeOffline) return new Promise(() => {});
      if (!RE.canRead(RULES, loadDB(), this._s.join('/'), authToken(), Date.now())) return Promise.reject({ code: 'PERMISSION_DENIED', message: 'permission_denied' });
      const { v, keys } = computeQuery(this._s, this._q);
      return Promise.resolve(new Snapshot(this.key, v, keys));
    }
    async transaction(fn) {
      const snap = await this.once();
      const nv = fn(snap.val());
      if (nv === undefined) return { committed: false, snapshot: snap };
      await this.set(nv);
      return { committed: true, snapshot: new Snapshot(this.key, RE.getAt(loadDB(), this._s)) };
    }
  }

  const dbObj = { ref: p => new Ref(RE.split(p || '')) };
  window.firebase = {
    initializeApp() { return {}; },
    auth: Object.assign(() => authObj, { GoogleAuthProvider, Auth: { Persistence: { LOCAL: 'local' } } }),
    database: Object.assign(() => dbObj, { ServerValue: { TIMESTAMP: { '.sv': 'timestamp' } } })
  };
})();

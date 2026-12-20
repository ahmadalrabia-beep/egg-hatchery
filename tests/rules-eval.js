// Minimal Firebase Realtime Database rules evaluator (for testing only).
// Supports the expression subset used in database.rules.json.
(function (global) {
  if (!String.prototype.matches) {
    Object.defineProperty(String.prototype, 'matches', { value: function (re) { return re.test(String(this)); } });
  }
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const split = p => String(p || '').split('/').filter(Boolean);

  function getAt(tree, segs) {
    let cur = tree;
    for (const s of segs) { if (!isObj(cur) || !(s in cur)) return null; cur = cur[s]; }
    return cur === undefined ? null : cur;
  }
  function prune(v) {
    if (!isObj(v)) return v;
    for (const k of Object.keys(v)) { v[k] = prune(v[k]); if (v[k] === null || (isObj(v[k]) && !Object.keys(v[k]).length)) delete v[k]; }
    return Object.keys(v).length ? v : null;
  }
  function setAt(tree, segs, value) {
    if (!segs.length) return prune(clone(value));
    const root = isObj(tree) ? tree : {};
    let cur = root;
    segs.slice(0, -1).forEach(s => { if (!isObj(cur[s])) cur[s] = {}; cur = cur[s]; });
    cur[segs[segs.length - 1]] = clone(value);
    return prune(root);
  }

  class Snap {
    constructor(tree, segs) { this._t = tree; this._s = segs; }
    val() { return clone(getAt(this._t, this._s)); }
    exists() { return getAt(this._t, this._s) !== null; }
    child(p) { return new Snap(this._t, [...this._s, ...split(p)]); }
    hasChildren(keys) { const v = getAt(this._t, this._s); return isObj(v) && keys.every(k => v[k] !== undefined && v[k] !== null); }
    hasChild(k) { return this.child(k).exists(); }
    isString() { return typeof getAt(this._t, this._s) === 'string'; }
    isNumber() { return typeof getAt(this._t, this._s) === 'number'; }
    isBoolean() { return typeof getAt(this._t, this._s) === 'boolean'; }
    parent() { return new Snap(this._t, this._s.slice(0, -1)); }
  }

  const cache = new Map();
  function evalExpr(expr, ctx) {
    if (expr === true || expr === false) return expr;
    const names = ['auth', 'root', 'data', 'newData', 'now', ...Object.keys(ctx.vars)];
    const key = names.join(',') + '|' + expr;
    let fn = cache.get(key);
    if (!fn) {
      const js = String(expr).replace(/\.replace\(/g, '.replaceAll(');
      fn = new Function(...names, `"use strict"; return (${js});`);
      cache.set(key, fn);
    }
    try { return fn(ctx.auth, ctx.root, ctx.data, ctx.newData, ctx.now, ...Object.values(ctx.vars)) === true; }
    catch (e) { return false; }
  }

  // Walks the rule tree along segs; returns [{node, vars}] for each depth 0..segs.length
  function ruleChain(rules, segs) {
    const out = [];
    let node = rules, vars = {};
    out.push({ node, vars: { ...vars } });
    for (const s of segs) {
      if (!node) { out.push({ node: null, vars: { ...vars } }); continue; }
      if (isObj(node[s]) || typeof node[s] === 'boolean') node = node[s];
      else {
        const w = Object.keys(node).find(k => k.startsWith('$'));
        if (w) { vars = { ...vars, [w]: s }; node = node[w]; } else node = null;
      }
      out.push({ node: isObj(node) ? node : null, vars: { ...vars } });
    }
    return out;
  }

  function canRead(rules, root, path, auth, now) {
    const segs = split(path);
    const chain = ruleChain(rules, segs);
    for (let i = 0; i < chain.length; i++) {
      const { node, vars } = chain[i];
      if (node && '.read' in node && evalExpr(node['.read'], { auth, root: new Snap(root, []), data: new Snap(root, segs.slice(0, i)), newData: null, now, vars })) return true;
    }
    return false;
  }

  function resolveTS(v, now) {
    if (isObj(v)) { if (v['.sv'] === 'timestamp') return now; const o = {}; for (const k of Object.keys(v)) o[k] = resolveTS(v[k], now); return o; }
    return v;
  }

  // updates: { 'path': value, ... } applied atomically. Returns { ok, newRoot, reason }
  function checkWrite(rules, root, updates, auth, now) {
    let newRoot = clone(root);
    const entries = Object.entries(updates).map(([p, v]) => [split(p), resolveTS(v, now)]);
    entries.forEach(([segs, v]) => { newRoot = setAt(newRoot, segs, v); });
    const R = new Snap(root, []);
    for (const [segs, v] of entries) {
      const chain = ruleChain(rules, segs);
      let granted = false;
      for (let i = 0; i < chain.length && !granted; i++) {
        const { node, vars } = chain[i];
        if (node && '.write' in node && evalExpr(node['.write'], { auth, root: R, data: new Snap(root, segs.slice(0, i)), newData: new Snap(newRoot, segs.slice(0, i)), now, vars })) granted = true;
      }
      if (!granted) return { ok: false, reason: 'write denied at /' + segs.join('/') };
      // validate ancestors (and the node itself)
      for (let i = 0; i < chain.length; i++) {
        const { node, vars } = chain[i];
        const nd = new Snap(newRoot, segs.slice(0, i));
        if (node && '.validate' in node && nd.exists() && !evalExpr(node['.validate'], { auth, root: R, data: new Snap(root, segs.slice(0, i)), newData: nd, now, vars }))
          return { ok: false, reason: 'validate failed at /' + segs.slice(0, i).join('/') };
      }
      // validate descendants present in the new value
      const walk = (val, sub) => {
        if (!isObj(val)) return null;
        for (const k of Object.keys(val)) {
          const p = [...segs, ...sub, k];
          const c = ruleChain(rules, p);
          const { node, vars } = c[c.length - 1];
          const nd = new Snap(newRoot, p);
          if (node && '.validate' in node && nd.exists() && !evalExpr(node['.validate'], { auth, root: R, data: new Snap(root, p), newData: nd, now, vars }))
            return 'validate failed at /' + p.join('/');
          const r = walk(val[k], [...sub, k]);
          if (r) return r;
        }
        return null;
      };
      const bad = walk(v, []);
      if (bad) return { ok: false, reason: bad };
    }
    return { ok: true, newRoot };
  }

  const api = { checkWrite, canRead, getAt, setAt, split, clone, resolveTS };
  if (typeof module !== 'undefined') module.exports = api; else global.RulesEval = api;
})(typeof window !== 'undefined' ? window : globalThis);

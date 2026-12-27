/* ══════════════════════════════════════════════════════════════
   Permisos · Spacio AM Contratos
   El administrador principal (jovalle@spacioam.com) es el único
   que puede otorgar o quitar permisos. Sin permisos, un usuario
   con sesión solo ve sus propios documentos.
   Valen los de la hoja PERMISOS (en cualquier dispositivo). Lo que
   queda en este navegador es solo lo que falta guardar allá.
   ══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var OWNER = "jovalle@spacioam.com";
  var KEY = "spacio_perms_v1";
  var CAPS = [
    ["generar", "Generar documentos", "Crear contratos y enviarlos a firma"],
    ["firmar", "Firmar por Spacio AM", "Estampar la firma de la empresa"],
    ["admin", "Administrar el registro", "Cancelar, anular, eliminar y ver la base de datos"],
  ];

  function norm(e) { return String(e || "").trim().toLowerCase(); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }

  function isOwner(email) { return norm(email) === OWNER; }

  var yo = null;     /* lo que el servidor dice de quien tiene la sesión */
  var hoja = null;   /* los de todos (solo le llegan al administrador principal) */
  var fallo = false;
  function avisar() { try { window.dispatchEvent(new Event("sa-perms")); } catch (e) {} }
  function delServidor(r) { yo = r && r.correo ? r : null; avisar(); }
  function igual(a, b) { a = a || {}; b = b || {}; return CAPS.every(function (c) { return !!a[c[0]] === !!b[c[0]]; }); }
  function cargar() {
    var S = window.SpacioSync;
    if (!yo || !isOwner(yo.correo) || !S || !S.permisosRemotos) return Promise.resolve();
    return S.permisosRemotos().then(function (r) {
      if (!r || !r.ok || !r.permisos) return;
      hoja = r.permisos;
      var m = load();
      Object.keys(m).forEach(function (e) { if (igual(m[e], hoja[e])) delete m[e]; });
      save(m); avisar();
    }).catch(function () {});
  }
  /* Lo que está solo en este navegador. Se guarda para todos con el botón del panel. */
  function pendientes() { return hoja ? Object.keys(load()).sort() : []; }
  function guardar(e) {
    var S = window.SpacioSync, p = load()[e];
    if (!p || !S || !S.guardarPermiso) return Promise.resolve(false);
    return S.guardarPermiso(e, p).catch(function () { return null; }).then(function (r) {
      var ok = !!(r && r.ok), m = load();
      if (ok) { hoja = hoja || {}; if (igual(p, {})) delete hoja[e]; else hoja[e] = p; if (igual(m[e], p)) { delete m[e]; save(m); } }
      fallo = !ok; avisar();
      return ok;
    });
  }
  function guardarPendientes() {
    return Object.keys(load()).reduce(function (a, e) { return a.then(function (n) { return guardar(e).then(function (ok) { return n + (ok ? 0 : 1); }); }); }, Promise.resolve(0));
  }

  function of(email) {
    if (isOwner(email)) return { generar: true, firmar: true, admin: true };
    var e = norm(email), m = yo && yo.correo === e ? yo : load()[e] || (hoja && hoja[e]);
    return { generar: !!(m && m.generar), firmar: !!(m && m.firmar), admin: !!(m && m.admin) };
  }
  function can(email, cap) { return !!of(email)[cap]; }
  /* Alguien con cualquier permiso ve el panel completo. */
  function isStaff(email) { var p = of(email); return !!(yo && yo.ver && yo.correo === norm(email)) || p.generar || p.firmar || p.admin; }

  function list() {
    var m = Object.assign({}, hoja || {}, load());
    return Object.keys(m).filter(function (e) { return !isOwner(e) && !igual(m[e], {}); }).sort().map(function (e) { return { email: e, perms: of(e) }; });
  }
  function set(email, perms) {
    var m = load();
    var e = norm(email);
    if (!e || isOwner(e)) return;
    m[e] = { generar: !!perms.generar, firmar: !!perms.firmar, admin: !!perms.admin };
    save(m);
    guardar(e);
  }
  function remove(email) { set(email, {}); }

  window.SpacioPerms = { OWNER: OWNER, CAPS: CAPS, isOwner: isOwner, of: of, can: can, isStaff: isStaff, list: list, set: set, remove: remove, norm: norm,
    delServidor: delServidor, cargar: cargar, pendientes: pendientes, guardarPendientes: guardarPendientes, huboFallo: function () { return fallo; } };
})();

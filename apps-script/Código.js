/**
 * ════════════════════════════════════════════════════════════════
 * SPACIO AM · CONTRATOS — Backend (Code.gs)
 * Cuenta: jforce15@gmail.com  ·  envía como hola@spacioam.com
 * Nada sensible está escrito aquí: todo vive en las Propiedades
 * del script. Ejecuta instalar() una vez y quedan sembradas.
 * ════════════════════════════════════════════════════════════════
 */

/* ─── Propiedades del script ─────────────────────────────────────
   Se leen de PropertiesService. Para verlas o cambiarlas:
   Configuración del proyecto (⚙) → Propiedades del script.
   Claves usadas:
     TOKEN       clave compartida con el web app. SOLO en las Propiedades:
                 nunca en el código (repo público; hay un check).
     SHEET_ID    id de la hoja de cálculo
     FOLDER_ID   id de la carpeta de Drive
     FROM_EMAIL  alias desde el que se envía
     FROM_NAME   nombre visible del remitente
     OWNER       administrador principal
─────────────────────────────────────────────────────────────────── */

var PROPS_DEFAULT = {
  SHEET_ID:   '1r__zfIAFLr6mxcuAN6HwQF1OmLTG-lce-jv_naGRDVU',
  FOLDER_ID:  '1GzxF5El3YaT0UVZLMBeRIfwXgzZxyqSa',
  FROM_EMAIL: 'hola@spacioam.com',
  FROM_NAME:  'Spacio AM',
  OWNER:      'jovalle@spacioam.com',
  /* Hoja de la EPI App (Config → props): de ahí sale la lista de propiedades. */
  EPI_SHEET_ID: '1-SfKC-evkK24qfOrrvIrcDs6ckGAmRzSLS_IYB8cYZg'
};

function P_(clave) {
  var v = PropertiesService.getScriptProperties().getProperty(clave);
  return v == null || v === '' ? PROPS_DEFAULT[clave] : v;
}

var HOJAS = {
  CONTRATOS:  ['Folio','Fecha de envío','Categoría','Documento','Firmantes','Correos',
               'Por Spacio AM','Estado','Firmas completas','Fecha de firma','Certificado',
               'Archivo en Drive','Carpeta','Notas'],
  FIRMAS:     ['Folio','Parte','Nombre','Correo','Estado','Fecha y hora','Método',
               'Origen','Huella del documento','Firma guardada'],
  DOCUMENTOS: ['id','folio','actualizado','estado','json'],
  PERMISOS:   ['Correo','Generar','Firmar','Administrar','Actualizado'],
  FIRMAS_GUARDADAS: ['Correo','Nombre','Actualizado','Imagen (dataURL)'],
  PROGRAMADOS: ['id','docId','Folio','Para','Sale (Guatemala)','Sale UTC','Estado','Enviado','Error','payload']
};

/* ─── Instalación ─────────────────────────────────────────────── */

/**
 * Ejecuta esto UNA VEZ desde el editor (botón ▷ con instalar seleccionado).
 * Siembra las propiedades, crea las hojas y pide los permisos.
 */
function instalar() {
  var sp = PropertiesService.getScriptProperties();
  Object.keys(PROPS_DEFAULT).forEach(function (k) {
    if (!sp.getProperty(k)) sp.setProperty(k, PROPS_DEFAULT[k]);
  });

  Object.keys(HOJAS).forEach(function (n) { hoja_(n); });
  DriveApp.getFolderById(P_('FOLDER_ID'));           // fuerza el permiso de Drive

  asegurarActivador_();

  var hp = hoja_('PERMISOS');
  if (!buscarFila_(hp, 1, P_('OWNER'))) {
    agregarFila_(hp, [P_('OWNER'), 'Sí', 'Sí', 'Sí', new Date()]);
  }

  var alias = GmailApp.getAliases();
  var msg = 'Listo. Hojas creadas y propiedades sembradas.\n' +
            'Alias disponibles: ' + (alias.length ? alias.join(', ') : '(ninguno)') + '\n';
  msg += alias.indexOf(P_('FROM_EMAIL')) >= 0
    ? 'El alias ' + P_('FROM_EMAIL') + ' está listo: los correos saldrán desde ahí.'
    : 'OJO: ' + P_('FROM_EMAIL') + ' no aparece como alias de esta cuenta. ' +
      'Agrégalo en Gmail → Configuración → Cuentas → "Enviar como" y vuelve a ejecutar instalar().';
  Logger.log(msg);
  return msg;
}

/** Comprueba que todo esté en su lugar. Ejecútalo cuando algo falle. */
function diagnostico() {
  var out = [];
  try { out.push('Hoja: ' + ss_().getName()); }
  catch (e) { out.push('Hoja: ERROR — ' + e); }
  try { out.push('Carpeta: ' + DriveApp.getFolderById(P_('FOLDER_ID')).getName()); }
  catch (e) { out.push('Carpeta: ERROR — ' + e); }
  out.push('Alias: ' + GmailApp.getAliases().join(', '));
  out.push('Remitente configurado: ' + P_('FROM_NAME') + ' <' + P_('FROM_EMAIL') + '>');
  out.push('Cuota de correos hoy: ' + MailApp.getRemainingDailyQuota());
  out.push('Token cargado: ' + (P_('TOKEN') ? 'sí' : 'NO'));
  var r = out.join('\n');
  Logger.log(r);
  return r;
}

/** Manda un correo de prueba a la dirección que le pases. */
function pruebaCorreo() {
  var destino = P_('OWNER');
  enviarCorreo_({
    to: destino,
    asunto: 'Prueba · Contratos Spacio AM',
    html: '<div style="font-family:Helvetica,Arial,sans-serif;padding:24px;color:#3E3F3F">' +
          '<p>El backend de Contratos está conectado.</p></div>',
    texto: 'El backend de Contratos está conectado.'
  });
  return 'Correo de prueba enviado a ' + destino;
}

/* ─── Utilidades ─────────────────────────────────────────────── */

function ss_() { return SpreadsheetApp.openById(P_('SHEET_ID')); }

/* Lo que se guarda en la hoja entra como texto tal cual, nunca como fórmula (igual que en Hola). Toda fila se escribe con
   agregarFila_ o ponerFilas_ y una celda suelta con setValue(celda_(x)). Lo cuida .github/hoja-segura.js. */
function textoHoja_(v) { var t = String(v == null ? '' : v); return /^[\s]*[=+\-@']/.test(t) ? "'" + t : t; }
/* Texto que siempre lleva su «'» delante, empiece como empiece: la hoja se lo queda y al leer sale tal cual. */
function comoTexto_(v) { v = String(v == null ? '' : v); return v ? { texto: v } : ''; }
function celda_(v) {
  if (typeof v === 'string') return textoHoja_(v);
  if (v && typeof v === 'object' && typeof v.texto === 'string') return "'" + v.texto;
  return v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Date]' ? textoHoja_(JSON.stringify(v)) : v;
}
function agregarFila_(sh, fila) { sh.appendRow(fila.map(celda_)); }
function ponerFilas_(rango, filas) { return rango.setValues(filas.map(function (f) { return f.map(celda_); })); }

function hoja_(nombre) {
  var libro = ss_();
  var h = libro.getSheetByName(nombre);
  if (!h) {
    h = libro.insertSheet(nombre);
    agregarFila_(h, HOJAS[nombre]);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, HOJAS[nombre].length).setFontWeight('bold');
    formatoHoja_(h, nombre);
  }
  return h;
}

/** Formato legible: encabezado beige, filas con aire, columnas anchas. */
function formatoHoja_(h, nombre) {
  var n = HOJAS[nombre].length;
  h.getRange(1, 1, 1, n)
    .setBackground('#F5F3F0').setFontColor('#3E3F3F')
    .setFontFamily('Montserrat').setFontSize(9)
    .setVerticalAlignment('middle').setWrap(true);
  h.setRowHeight(1, 42);
  h.getRange(1, 1, h.getMaxRows(), n).setFontFamily('Montserrat').setFontSize(10);
  for (var c = 1; c <= n; c++) h.setColumnWidth(c, c === 1 ? 120 : 170);
  if (nombre === 'DOCUMENTOS') h.setColumnWidth(5, 90);   // el JSON no debe dominar
  h.getRange(1, 1, h.getMaxRows(), n).setVerticalAlignment('top');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonp_(cb, obj) {
  return ContentService.createTextOutput(cb + '(' + JSON.stringify(obj) + ')')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function buscarFila_(h, col, valor) {
  if (h.getLastRow() < 2) return 0;
  var vals = h.getRange(2, col, h.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === String(valor)) return i + 2;
  }
  return 0;
}

/* ─── Router ─────────────────────────────────────────────────── */

function doPost(e) {
  var p = {};
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
    var __tras = trasladoEntregar_(p); if (__tras) return __tras;   // traslado a Workspace: solo a alma@ (apps-script/traslado.js)
    var __diag = accesosDiag_(p) || cupoDiag_(p) || loginSecretoDiag_(p); if (__diag) return __diag;   // fase 1b: resumen de accesos (robot)
    var __ses = sesionDe_(p); registrarAcceso_(p.action, __ses ? true : esRobot_(p) ? 'r' : false);
    /* Siempre con sesión comprobada, la llave del robot o el enlace de quien firma (firmaExterna_); «ping» y «enlace» son
       públicas. No depende de SESION_EXIGIR. */
    if (!__ses && ['ping', 'enlace'].indexOf(p.action) < 0 && !esRobot_(p) && !firmaExterna_(p)) { registrarAcceso_('⛔ ' + p.action, false); return json_({ ok: false, error: 'session' }); }
  /* Enlaces cortos (#488 T4, enlaces.js): «enlace» es pública (la usa 404.html) y «acortar» pide sesión o la
     llave del robot (el Hub). Las dos antes del candado del script. */
  if (p.action === 'enlace') return json_(abrirEnlace_(p.codigo));
  if (p.action === 'acortar') return json_(acortarEnlace_(p, __ses));
  /* El «token» que mandan las páginas ya no cuenta: decide la sesión, la llave del robot o el enlace de quien firma (arriba). */

  var lock = LockService.getScriptLock();
  try {
    if (__ses && !permitido_(p, __ses)) { registrarAcceso_('⛔ permiso ' + p.action, true); return json_({ ok: false, error: 'sin_permiso' }); }
    lock.waitLock(20000);
    switch (p.action) {
      case 'ping':            return json_({ ok: true, alive: true });
      case 'upsertContrato':  return json_(upsertContrato_(p));
      case 'guardarDoc':      return json_(guardarDoc_(p, __ses));
      case 'crearDoc':        return json_(paraQuien_(crearDoc_(p, __ses), p, __ses));
      case 'cambiarDoc':      return json_(paraQuien_(cambiarDoc_(p), p, __ses));
      case 'firmar':          return json_(paraQuien_(firmarDoc_(p), p, __ses));
      case 'listarDocs':      return json_(listarPara_(p, __ses));
      case 'getDoc':          return json_(paraQuien_({ ok: true, doc: getDoc_(p.id) }, p, __ses));
      case 'borrarDoc':       return json_(borrarDoc_(p.id));
      case 'enviarCorreo':    return json_(enviarCorreo_(p));
      case 'archivarPDF':     return json_(archivarPDF_(p));
      case 'permisos':        return json_(permisos_(p, __ses));
      case 'firmaGuardada':   return json_(firmaGuardada_(p, __ses));
      case 'programarCorreo': return json_(programarCorreo_(p));
      case 'cancelarProgramado': return json_(cancelarProgramado_(p.docId));
      case 'propiedades':     return json_(propiedades_());
      default:                return json_({ ok: false, error: 'accion_desconocida: ' + p.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (err2) {}
  }
}

/* ─── Quién ve y quién cambia cada documento ─────────────────── *
   Con sesión, según el papel (capacidades_):
   · ver todos: el administrador principal de los contratos y quien tenga un permiso en la hoja PERMISOS (el secundario de
     Grow va sin contratos, como dice el catálogo del login);
   · crear, cambiar, enviar y archivar: el principal o quien tenga un permiso. Firmar por Spacio AM y borrar piden el suyo;
   · los administradores de Epi: solo los adelantos, que nacen allá. El principal de Mi lee los que llevan una propiedad (los sincroniza);
   · los demás: los documentos que crearon o que llevan su correo, firmar, y pedir su propio adelanto.
   La llave del robot (el Hub) ve todo. Quien firma sin cuenta sigue en firmaExterna_. */
function capacidades_(ses) {
  if (ses && ses.caps_) return ses.caps_;
  var apps = (ses && ses.apps) || {}, todo = esPrincipal_(ses), f = (!todo && ses && leerPermisos_()[correoDe_(ses)]) || {};
  var c = { generar: todo || !!f.generar, firmar: todo || !!f.firmar, admin: todo || !!f.admin };
  c.editar = c.generar || c.firmar || c.admin;
  c.ver = c.editar;
  c.epi = apps.epi === 'admin_principal' || apps.epi === 'admin_secundario';
  c.mi = apps.mi === 'admin_principal';
  if (ses) ses.caps_ = c;   // una sola lectura de la hoja por pedido
  return c;
}
function correosDoc_(d) { return (d.firmantes || []).map(function (f) { return String((f && f.email) || '').trim().toLowerCase(); }).filter(Boolean); }
function esAdelanto_(d) { return !!d && d.tipo === 'emp_adelanto'; }
function alcanza_(d, c, correo) {
  return c.ver || (c.epi && esAdelanto_(d)) || (c.mi && (String(d.tipo || '').indexOf('cohosting') === 0 || !!(d.propiedad || d.propiedadId || (d.data && (d.data.propiedadNombre || d.data.propiedadId))))) ||
    correosDoc_(d).concat([d.creadoPor, d.firmanteEmail, d.contraparteEmail].map(function (x) { return String(x || '').trim().toLowerCase(); })).indexOf(correo) >= 0;
}
function listarPara_(p, ses) {
  var docs = listarDocs_();
  if (!ses) return { ok: true, docs: docs };   // aquí solo llega sin sesión la llave del robot
  var c = capacidades_(ses), correo = correoDe_(ses);
  return { ok: true, parcial: !c.ver, yo: { correo: correo, ver: c.ver, generar: c.generar, firmar: c.firmar, admin: c.admin },
    docs: c.ver ? docs : docs.filter(function (d) { return alcanza_(d, c, correo); }) };
}
/* La respuesta con un documento: completo para quien lo alcanza; a los demás, lo que usa la pantalla de firma. */
function paraQuien_(r, p, ses) {
  if (!r || !r.doc || (!ses && esRobot_(p)) || (ses && alcanza_(r.doc, capacidades_(ses), correoDe_(ses)))) return r;
  r.doc = recortar_(r.doc);
  return r;
}
var CAMPOS_FIRMA_ = ['id', 'folio', 'tipo', 'tipoLabel', 'categoria', 'nombre', 'soloFirmante', 'soloSpacio', 'firmantes', 'firmanteNombre',
  'firmanteEmail', 'contraparteNombre', 'contraparteEmail', 'proyectoNombre', 'propiedad', 'origen', 'data', 'custom', 'edits', 'creado', 'enviado',
  'visto', 'estado', 'motivo', 'firmaSpacio', 'firmaFirmante', 'certificado', 'firmasCompactas'];
function recortar_(d) {
  if (!d) return d;
  var out = {};
  CAMPOS_FIRMA_.forEach(function (k) { if (d[k] !== undefined) out[k] = d[k]; });
  return out;
}
/* ¿Trae una firma de Spacio AM que la hoja no tiene? */
function firmaSpacioNueva_(d, ant) { return !!(d && d.firmaSpacio) && !(ant && ant.firmaSpacio && ant.firmaSpacio.ts === d.firmaSpacio.ts); }
function permitido_(p, ses) {
  var a = String(p.action || '');
  if (['upsertContrato', 'guardarDoc', 'crearDoc', 'cambiarDoc', 'firmar', 'borrarDoc', 'enviarCorreo', 'archivarPDF', 'programarCorreo', 'cancelarProgramado'].indexOf(a) < 0) return true;   // las lecturas, permisos y la firma guardada se limitan solas
  var c = capacidades_(ses);
  if (a === 'borrarDoc') return c.admin;
  if (a === 'firmar' && p.parte === 'spacio') return c.firmar || c.admin;
  var d = p.doc || {}, ant = (a === 'guardarDoc' || a === 'crearDoc') && d.id ? getDoc_(String(d.id)) : null;
  if (c.editar) return c.firmar || c.admin || !firmaSpacioNueva_(d, ant);
  if (firmaExterna_(p)) return true;
  if ((a === 'crearDoc' || a === 'guardarDoc') && !ant) return adelantoNuevo_(d, c, correoDe_(ses));
  if (!c.epi) return false;
  if (a === 'guardarDoc') return esAdelanto_(ant) && ant.estado !== 'firmado' && esAdelanto_(d) && !firmaSpacioNueva_(d, ant);
  if (a === 'cambiarDoc') { var x = getDoc_(String(p.id || '')); return esAdelanto_(x) && x.estado !== 'firmado'; }
  if (a === 'upsertContrato') { var folio = String((p.contrato || [])[0] || ''); return !!folio && adelantoQue_(function (d) { return String(d.folio) === folio; }); }
  if (a === 'enviarCorreo') {
    var to = correos_(p.to), bcc = correos_(p.bcc);
    return to.length > 0 && adelantoQue_(function (d) {
      var son = correosDoc_(d), contra = String(d.contraparteEmail || '').trim().toLowerCase();
      return clave_(son) === clave_(to) && bcc.every(function (m) { return m === contra || son.indexOf(m) >= 0; });
    });
  }
  return false;
}
/* Un adelanto nuevo, sin firmas y con un folio libre: el propio, o el de cualquiera si lo hace un administrador de Epi. */
function adelantoNuevo_(d, c, correo) {
  var fs = d.firmantes || [], quien = correosDoc_(d), dueno = String(P_('OWNER') || '').trim().toLowerCase(), contra = String(d.contraparteEmail || '').trim().toLowerCase();
  if (!esAdelanto_(d) || !ID_DOC_.test(String(d.id || '')) || !d.folio || fs.length !== 1 || quien.length !== 1 || fs[0].firma || d.firmaSpacio || d.firmaFirmante || d.certificado) return false;
  if (String(d.firmanteEmail || '').trim().toLowerCase() !== quien[0] || (contra && contra !== dueno) || (!c.epi && quien[0] !== correo)) return false;
  if (buscarFila_(hoja_('DOCUMENTOS'), 2, d.folio) || buscarFila_(hoja_('CONTRATOS'), 1, d.folio)) return false;
  if (c.epi) return true;
  var k = CacheService.getScriptCache();
  k.put('firmaExt_' + d.folio, '1', 900);
  k.put('firmaCopia_' + clave_(quien), JSON.stringify(quien.concat([contra])), 1800);
  return true;
}
/* ¿Hay un adelanto que cumpla? Lo pregunta un administrador de Epi al anotar la fila o mandar el correo. */
function adelantoQue_(cumple) { return listarDocs_().some(function (d) { return esAdelanto_(d) && cumple(d); }); }

/* ─── Fase 1c · firmante de afuera (enlace ?firmar=<id>) ─────────
   Quien firma no tiene cuenta ni sesión. Sin ella solo pasa:
   · getDoc de ese documento, con lo que usa la pantalla de firma (el id del enlace es la llave; recortar_);
   · guardarDoc si lo ÚNICO nuevo es su firma (firmaNueva_);
   · justo después de firmar: upsertContrato de ese folio y la copia firmada a sus firmantes. */
var ID_DOC_ = /^d[0-9a-z]{6,}$/;
function firmaExterna_(p) {
  var a = String((p && p.action) || ''), c = CacheService.getScriptCache();
  if (a === 'getDoc') return ID_DOC_.test(String(p.id || ''));
  if (a === 'guardarDoc') {
    var b = p.doc || {}, ant = b.id ? getDoc_(String(b.id)) : null;
    if (!firmaNueva_(ant, b)) return false;
    /* Se guarda lo de la hoja más esa firma; el estado, el certificado y el historial los pone el servidor. */
    var nuevo = JSON.parse(JSON.stringify(ant));
    for (var n = 0; n < b.firmantes.length; n++) {
      if (ant.firmantes[n].firma || !b.firmantes[n].firma) continue;
      if (!aplicarFirma_(nuevo, { firmanteId: ant.firmantes[n].id, firma: b.firmantes[n].firma }).ok) return false;
    }
    p.doc = b = nuevo;
    c.put('firmaExt_' + b.folio, '1', 900);   // upsertContrato de este folio, los próximos 15 min
    if (b.estado === 'firmado') {
      var dest = (b.firmantes || []).map(function (f) { return String(f.email || '').trim().toLowerCase(); }).filter(Boolean);
      c.put('firmaCopia_' + clave_(dest), JSON.stringify(dest.concat([String(b.contraparteEmail || '').trim().toLowerCase()])), 1800);
    }
    return true;
  }
  /* firmar: solo la firma de un firmante de la otra parte (nunca la de Spacio AM). */
  if (a === 'firmar') {
    if (p.parte === 'spacio' || !ID_DOC_.test(String(p.id || ''))) return false;
    var dd = getDoc_(String(p.id));
    if (!dd) return false;
    var prueba = aplicarFirma_(JSON.parse(JSON.stringify(dd)), p);
    if (!prueba.ok) return false;
    c.put('firmaExt_' + dd.folio, '1', 900);
    if (prueba.doc.estado === 'firmado') {
      var dest2 = (prueba.doc.firmantes || []).map(function (f) { return String(f.email || '').trim().toLowerCase(); }).filter(Boolean);
      c.put('firmaCopia_' + clave_(dest2), JSON.stringify(dest2.concat([String(prueba.doc.contraparteEmail || '').trim().toLowerCase()])), 1800);
    }
    return true;
  }
  if (a === 'upsertContrato') return !!c.get('firmaExt_' + String((p.contrato || [])[0] || ''));
  if (a === 'enviarCorreo') {
    var to = correos_(p.to), k = 'firmaCopia_' + clave_(to), ok = c.get(k);
    if (!to.length || !ok) return false;
    var permit = JSON.parse(ok), bcc = correos_(p.bcc);
    if (!bcc.every(function (x) { return permit.indexOf(x) >= 0; })) return false;
    c.remove(k);   // una sola copia por firma
    return true;
  }
  return false;
}
function correos_(s) { return String(s || '').split(/[,;\s]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean); }
function clave_(lista) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, lista.slice().sort().join(','))).slice(0, 32); }
/* b es a + firmas nuevas: mismos firmantes, ninguna firma existente cambia, al menos una nueva, la de Spacio AM igual y el
   resto idéntico. Se compara lo que recibe quien firma: vale la página que se abrió con el documento completo y la de ahora. */
function firmaNueva_(a, b) {
  if (!a || !b || a.id !== b.id) return false;
  var fa = a.firmantes || [], fb = b.firmantes || [], nuevas = 0;
  if (fa.length !== fb.length) return false;
  for (var i = 0; i < fa.length; i++) {
    if (fa[i].id !== fb[i].id || fa[i].email !== fb[i].email) return false;
    if (fa[i].firma) { if (canon_(fa[i].firma) !== canon_(fb[i].firma)) return false; }
    else if (fb[i].firma) nuevas++;
  }
  if (!nuevas || canon_(a.firmaSpacio) !== canon_(b.firmaSpacio)) return false;
  var resto = function (d) {
    var x = JSON.parse(JSON.stringify(recortar_(d)));
    (x.firmantes || []).forEach(function (f) { delete f.firma; });
    ['firmaFirmante', 'estado', 'certificado', 'visto'].forEach(function (k) { delete x[k]; });
    return canon_(x);
  };
  return resto(a) === resto(b);
}
function canon_(v) {
  if (v === undefined || v === null) return 'null';
  if (Array.isArray(v)) return '[' + v.map(canon_).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; })
    .map(function (k) { return JSON.stringify(k) + ':' + canon_(v[k]); }).join(',') + '}';
  return JSON.stringify(v);
}

/** GET (con JSONP si se pide): solo «ping» y el documento de un enlace de firma, con su id. Lo demás va por doPost, con sesión. */
function doGet(e) {
  var q = (e && e.parameter) || {};
  var cb = q.callback;
  var salida;
  try {
    if (q.action === 'getDoc')       salida = ID_DOC_.test(String(q.id || '')) ? { ok: true, doc: recortar_(getDoc_(q.id)) } : { ok: false, error: 'no_encontrado' };
    else if (!q.action || q.action === 'ping') salida = { ok: true, alive: true };
    else                                  salida = { ok: false, error: 'session' };
  } catch (err) {
    salida = { ok: false, error: String(err) };
  }
  return cb ? jsonp_(cb, salida) : json_(salida);
}

/* ─── CONTRATOS + FIRMAS ─────────────────────────────────────── */

function upsertContrato_(p) {
  var fila = p.contrato || [];
  var folio = fila[0];
  if (!folio) return { ok: false, error: 'sin_folio' };
  /* Una fila de FIRMAS de otro folio no entra, la mande quien la mande. */
  if (!(p.firmas || []).every(function (f) { return Array.isArray(f) && String(f[0]) === String(folio); })) return { ok: false, error: 'folio_distinto' };

  var hc = hoja_('CONTRATOS');
  var r = buscarFila_(hc, 1, folio);
  if (r) ponerFilas_(hc.getRange(r, 1, 1, fila.length), [fila]);
  else   agregarFila_(hc, fila);

  var hf = hoja_('FIRMAS');
  if (hf.getLastRow() > 1) {
    var vals = hf.getRange(2, 1, hf.getLastRow() - 1, 1).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      if (String(vals[i][0]) === String(folio)) hf.deleteRow(i + 2);
    }
  }
  (p.firmas || []).forEach(function (f) { agregarFila_(hf, f); });

  return { ok: true, folio: folio };
}

/* ─── Registro compartido de documentos ──────────────────────── *
 * Una celda de Google Sheets admite 50,000 caracteres. Un contrato
 * con las dos firmas incrustadas (dos PNG en base64) pasa de 78,000,
 * así que el registro NO cabe en una sola celda: setValues lanzaba
 * excepción y la firma nunca se guardaba. Por eso el registro se
 * reparte en trozos de 45,000 caracteres a lo ancho de la fila
 * (columnas 5, 6, 7…) y se vuelve a unir al leer. Las filas viejas
 * escritas en una sola celda se siguen leyendo igual.
 * Cada trozo se escribe con comoTexto_: la hoja lo guarda como texto, sin
 * cambiarle nada, y se lee igual que siempre (también con el código de antes).
 * unirTrozos_ lee además un registro cuyos trozos empiecen con «~».
 */

var REG_COL = 5;        /* primera columna del registro */
var REG_TROZO = 45000;  /* margen sobre el límite de 50,000 */
var REG_MAX = 12;       /* hasta 12 trozos ≈ 540,000 caracteres */

function trozos_(txt) {
  var out = [];
  for (var i = 0; i < txt.length; i += REG_TROZO) out.push(txt.substring(i, i + REG_TROZO));
  return out.length ? out : [''];
}
function unirTrozos_(celdas) {
  if (String(celdas[0]).charAt(0) !== '~') return celdas.join('');
  return celdas.map(function (c) { return String(c).replace(/^~/, ''); }).join('');
}

function leerRegistro_(h, r) {
  var ancho = h.getMaxColumns() - REG_COL + 1;
  if (ancho < 1) return '';
  return unirTrozos_(h.getRange(r, REG_COL, 1, ancho).getValues()[0]);
}

/* El servidor manda y nunca pierde datos por lo que el cliente NO mandó:
   · un campo que no llega se conserva (p. ej. el DPI dentro de data);
   · dentro de data se conservan las llaves que no llegan;
   · una firma que ya está en la hoja no se borra porque el cliente no la trae.
   Así un teléfono con una copia incompleta no puede borrar nada al guardar. */
function fusionar_(viejo, nuevo) {
  if (!viejo) return nuevo;
  var out = {}, k;
  for (k in viejo) out[k] = viejo[k];
  for (k in nuevo) {
    if (nuevo[k] === undefined) continue;
    if (k === 'data' && viejo.data && typeof viejo.data === 'object' && nuevo.data && typeof nuevo.data === 'object') {
      var dt = {}, j;
      for (j in viejo.data) dt[j] = viejo.data[j];
      for (j in nuevo.data) if (nuevo.data[j] !== undefined) dt[j] = nuevo.data[j];
      out.data = dt;
    } else out[k] = nuevo[k];
  }
  var porId = {};
  (viejo.firmantes || []).forEach(function (f) { if (f && f.id) porId[f.id] = f; });
  out.firmantes = (out.firmantes || []).map(function (f) {
    var v = f && porId[f.id];
    return v && v.firma && !f.firma ? Object.assign({}, f, { firma: v.firma }) : f;
  });
  /* El historial solo crece, y quién lo creó no cambia. */
  if ((out.historial || []).length < (viejo.historial || []).length) out.historial = viejo.historial;
  if (viejo.creadoPor) out.creadoPor = viejo.creadoPor; else delete out.creadoPor;
  if (viejo.firmaSpacio && !out.firmaSpacio) out.firmaSpacio = viejo.firmaSpacio;
  if (viejo.firmaFirmante && !out.firmaFirmante) out.firmaFirmante = viejo.firmaFirmante;
  return out;
}

function guardarDoc_(p, ses) {
  var entrante = p.doc;
  if (!entrante || !entrante.id) return { ok: false, error: 'sin_doc' };
  var ya = getDoc_(String(entrante.id)), d = ya ? fusionar_(ya, entrante) : conCreador_(entrante, ses);
  return escribirDoc_(d);
}

/* Escribe el documento tal cual (ya fusionado o leído de la hoja). */
function escribirDoc_(d) {
  var txt = JSON.stringify(d);
  var partes = trozos_(txt);
  if (partes.length > REG_MAX) return { ok: false, error: 'registro_demasiado_grande', chars: txt.length };

  var h = hoja_('DOCUMENTOS');
  var necesarias = REG_COL - 1 + partes.length;
  if (h.getMaxColumns() < necesarias) h.insertColumnsAfter(h.getMaxColumns(), necesarias - h.getMaxColumns());

  var r = buscarFila_(h, 1, d.id);
  if (!r) { agregarFila_(h, [d.id]); r = h.getLastRow(); }

  /* La fila se escribe completa y se limpian los trozos que sobran de
     una versión anterior más larga. */
  var ancho = h.getMaxColumns();
  var fila = new Array(ancho);
  fila[0] = d.id; fila[1] = d.folio || ''; fila[2] = new Date(); fila[3] = d.estado || '';
  for (var i = 0; i < ancho - (REG_COL - 1); i++) fila[REG_COL - 1 + i] = comoTexto_(partes[i]);
  ponerFilas_(h.getRange(r, 1, 1, ancho), [fila]);
  SpreadsheetApp.flush();

  /* Confirmación real: se relee la fila y se compara. Un ok de este
     endpoint significa que el registro quedó guardado, no que la
     petición llegó. */
  var guardado = leerRegistro_(h, r);
  if (guardado !== txt) return { ok: false, error: 'no_verificado', esperado: txt.length, guardado: guardado.length };
  return { ok: true, id: d.id, chars: txt.length, trozos: partes.length };
}

/* ─── Acciones que cambian solo su parte ─────────────────────── *
 * El teléfono ya no manda el documento completo para cada acción: manda lo
 * que cambia y el servidor lo aplica sobre la fila de la hoja. Cada una
 * devuelve el documento como quedó, para que el teléfono lo muestre.     */

/* Quién lo creó sale de la sesión, nunca de lo que manda la página. */
function conCreador_(d, ses) { delete d.creadoPor; if (ses && ses.email) d.creadoPor = correoDe_(ses); return d; }

/* crearDoc: el documento nuevo. Si el id ya existe (reintento), no lo pisa. */
function crearDoc_(p, ses) {
  var d = p.doc;
  if (!d || !d.id || !d.folio) return { ok: false, error: 'sin_doc' };
  var ya = getDoc_(String(d.id));
  if (ya) return { ok: true, doc: ya, ya: true };
  var r = escribirDoc_(conCreador_(d, ses));
  return r.ok ? { ok: true, doc: d } : r;
}

/* cambiarDoc: solo estos campos y notas nuevas al historial. Nunca toca
   data, firmantes ni firmas. */
var CAMPOS_CAMBIABLES = ['nombre', 'propiedad', 'propiedadId', 'estado', 'motivo', 'enviado', 'visto',
  'programado', 'correoFirma', 'mensaje', 'archivado', 'firmasCompactas'];
function cambiarDoc_(p) {
  var d = getDoc_(String(p.id || ''));
  if (!d) return { ok: false, error: 'no_encontrado' };
  var cambios = p.cambios || {};
  CAMPOS_CAMBIABLES.forEach(function (k) {
    if (!Object.prototype.hasOwnProperty.call(cambios, k)) return;
    if (cambios[k] === null) delete d[k]; else d[k] = cambios[k];
  });
  (p.historial || []).forEach(function (h) {
    if (!h || !h.texto) return;
    d.historial = (d.historial || []).concat([{ texto: String(h.texto).slice(0, 500), ts: String(h.ts || new Date().toISOString()) }]);
  });
  var r = escribirDoc_(d);
  return r.ok ? { ok: true, doc: d } : r;
}

/* firmar: agrega SOLO la firma al documento de la hoja y calcula el estado
   (parcial o firmado, con su certificado). Si esa firma ya estaba, no hace
   nada y responde ok: así la bandeja de salida puede reintentar sin miedo. */
function firmarDoc_(p) {
  var d = getDoc_(String(p.id || ''));
  if (!d) return { ok: false, error: 'no_encontrado' };
  var r = aplicarFirma_(d, p);
  if (!r.ok || r.ya) return r;
  var w = escribirDoc_(r.doc);
  return w.ok ? { ok: true, doc: r.doc } : w;
}

/* Mismas reglas que docs-store.js (signFirmante · signSpacio · cerrar). */
var SOLO_FIRMANTE_ = { emp_adelanto: 1 };
var SOLO_SPACIO_ = { carta: 1 };
function soloFirmante_(d) { return d.soloFirmante != null ? !!d.soloFirmante : !!SOLO_FIRMANTE_[d.tipo]; }
function soloSpacio_(d) { return d.soloSpacio != null ? !!d.soloSpacio : !!SOLO_SPACIO_[d.tipo]; }
function hashDoc_(str) {
  var h = 0x811c9dc5;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
  var x = h.toString(16).toUpperCase();
  while (x.length < 8) x = '0' + x;
  return x;
}
function cerrarDoc_(d, ts) {
  d.estado = 'firmado';
  var f0 = (d.firmantes || [])[0];
  d.certificado = 'SAM-FE-' + String(d.folio).replace('SAM-', '') + '-' +
    hashDoc_(d.folio + d.firmanteEmail + (f0 && f0.firma ? f0.firma.ts : '')).slice(0, 4);
  d.historial = (d.historial || []).concat([{ ts: ts, texto: soloSpacio_(d) ? 'Carta firmada por Spacio AM'
    : soloFirmante_(d) ? 'Copia firmada enviada al firmante' : 'Copia firmada enviada a ambas partes' }]);
}
function aplicarFirma_(d, p) {
  if (d.estado === 'cancelado' || d.estado === 'anulado') return { ok: false, error: 'cerrado' };
  var fi = p.firma || {};
  var img = String(fi.img || '');
  if (!/^data:image\//.test(img) || img.length > 400000) return { ok: false, error: 'firma_invalida' };
  var ahora = new Date(), ts = ahora.toISOString(), t = new Date(fi.ts || '');
  if (!isNaN(t.getTime()) && t.getTime() <= ahora.getTime() + 300000) ts = t.toISOString();
  var metodo = ['drawn', 'uploaded', 'typed'].indexOf(fi.metodo) >= 0 ? fi.metodo : 'drawn';
  var faltan = function () { return (d.firmantes || []).filter(function (f) { return !f.firma; }).length; };
  if (p.parte === 'spacio') {
    if (d.firmaSpacio) return { ok: true, doc: d, ya: true };
    d.firmaSpacio = { nombre: d.contraparteNombre, correo: d.contraparteEmail, img: img, metodo: metodo, ts: ts, ip: 'registrada al firmar' };
    d.historial = (d.historial || []).concat([{ ts: ts, texto: 'Firmado por ' + d.contraparteNombre + ' (Spacio AM)' }]);
    if (faltan() > 0) d.estado = 'parcial'; else cerrarDoc_(d, ts);
    return { ok: true, doc: d };
  }
  var f = (d.firmantes || []).filter(function (x) { return x.id === p.firmanteId; })[0];
  if (!f) return { ok: false, error: 'sin_firmante' };
  if (f.firma) return { ok: true, doc: d, ya: true };
  f.firma = { img: img, metodo: metodo, ts: ts, ip: String(fi.ip || 'registrada al firmar').slice(0, 80) };
  var f0 = d.firmantes[0];
  d.firmaFirmante = f0 && f0.firma ? Object.assign({ nombre: f0.nombre, correo: f0.email }, f0.firma) : null;
  if (!d.visto) d.visto = ts;
  d.historial = (d.historial || []).concat([{ ts: ts, texto: 'Firmado por ' + (f.nombre || d.firmanteNombre) }]);
  if (faltan() === 0 && (soloFirmante_(d) || d.firmaSpacio)) cerrarDoc_(d, ts); else d.estado = 'parcial';
  return { ok: true, doc: d };
}

function listarDocs_() {
  var h = hoja_('DOCUMENTOS');
  if (h.getLastRow() < 2) return [];
  var filas = h.getRange(2, REG_COL, h.getLastRow() - 1, h.getMaxColumns() - REG_COL + 1).getValues();
  return filas
    .map(function (r) { try { return JSON.parse(unirTrozos_(r)); } catch (e) { return null; } })
    .filter(function (d) { return d; });
}

function getDoc_(id) {
  var h = hoja_('DOCUMENTOS');
  var r = buscarFila_(h, 1, id);
  if (!r) return null;
  try { return JSON.parse(leerRegistro_(h, r)); } catch (e) { return null; }
}

function borrarDoc_(id) {
  var h = hoja_('DOCUMENTOS');
  var r = buscarFila_(h, 1, id);
  if (r) h.deleteRow(r);
  return { ok: true, borrado: !!r };
}

/* ─── Correos ────────────────────────────────────────────────── */

function enviarCorreo_(p) {
  if (!p.to || !p.html) return { ok: false, error: 'faltan_datos' };
  /* Enlaces cortos (#488 T4, enlaces.js): el de firmar (y cualquier otro de docs.spacioam.com o Drive) sale como
     docs.spacioam.com/<código>, en el botón y en el texto. También los programados, que pasan por aquí. */
  var html = acortarEnHtml_(p.html, 'correo'), texto = acortarEnTexto_(p.texto || '', 'correo');

  var alias = P_('FROM_EMAIL');
  var opciones = {
    name: P_('FROM_NAME'),
    replyTo: alias,
    htmlBody: html
  };
  /* Solo se puede usar "from" si el alias está verificado en la cuenta. */
  if (GmailApp.getAliases().indexOf(alias) >= 0) opciones.from = alias;
  if (p.bcc) opciones.bcc = p.bcc;
  if (p.pdfBase64 && p.pdfNombre) {
    opciones.attachments = [
      Utilities.newBlob(Utilities.base64Decode(p.pdfBase64), 'application/pdf', p.pdfNombre)
    ];
  }

  GmailApp.sendEmail(p.to, p.asunto || 'Spacio AM', texto, opciones);
  return { ok: true, to: p.to, from: opciones.from || Session.getActiveUser().getEmail() };
}

/* ─── Archivo en Drive ───────────────────────────────────────── */

function carpetaRuta_(rutas) {
  var carpeta = DriveApp.getFolderById(P_('FOLDER_ID'));
  (rutas || []).forEach(function (nombre) {
    if (!nombre) return;
    var it = carpeta.getFoldersByName(nombre);
    carpeta = it.hasNext() ? it.next() : carpeta.createFolder(nombre);
  });
  return carpeta;
}

function archivarPDF_(p) {
  if (!p.pdfBase64 || !p.archivo) return { ok: false, error: 'faltan_datos' };
  /* p.carpeta llega como ['Contratos firmados','2026','08 Agosto','Empleados'];
     el primer nivel ES la carpeta raíz, así que se omite. */
  var ruta = (p.carpeta || []).slice(1);
  var carpeta = carpetaRuta_(ruta);
  var blob = Utilities.newBlob(Utilities.base64Decode(p.pdfBase64), 'application/pdf', p.archivo);
  var previos = carpeta.getFilesByName(p.archivo);
  while (previos.hasNext()) previos.next().setTrashed(true);
  var file = carpeta.createFile(blob);
  return { ok: true, url: file.getUrl(), id: file.getId(), carpeta: carpeta.getName() };
}

/* ─── Permisos ───────────────────────────────────────────────── */

/* El administrador principal de los contratos: el dueño de la hoja (OWNER) o el de Grow, la app que los lleva en el login.
   El rol en otra app no cuenta. */
function esPrincipal_(ses) {
  if (!ses) return false;
  return correoDe_(ses) === String(P_('OWNER') || '').trim().toLowerCase() || (ses.apps || {}).grow === 'admin_principal';
}
function correoDe_(ses) { return String((ses && ses.email) || '-').trim().toLowerCase(); }

/* Guardar y leer los de todos: solo el administrador principal, igual que en la pantalla de Setup. Los demás leen los suyos. */
function permisos_(p, ses) {
  if (p.modo === 'guardar' && !esPrincipal_(ses)) return { ok: false, error: 'solo_administrador' };
  var h = hoja_('PERMISOS');
  var owner = String(P_('OWNER')).toLowerCase();

  if (p.modo === 'guardar') {
    var correo = String(p.correo || '').trim().toLowerCase();
    if (!correo) return { ok: false, error: 'sin_correo' };
    if (correo === owner) return { ok: false, error: 'owner_fijo' };
    var r = buscarFila_(h, 1, correo);
    if (!p.generar && !p.firmar && !p.admin) {
      if (r) h.deleteRow(r);
      return { ok: true, quitado: correo };
    }
    var fila = [correo, p.generar ? 'Sí' : 'No', p.firmar ? 'Sí' : 'No', p.admin ? 'Sí' : 'No', new Date()];
    if (r) ponerFilas_(h.getRange(r, 1, 1, fila.length), [fila]);
    else   agregarFila_(h, fila);
    return { ok: true, correo: correo };
  }

  var todos = leerPermisos_();
  if (esPrincipal_(ses)) return { ok: true, permisos: todos };
  var mio = {}, yo = correoDe_(ses);
  if (ses && todos[yo]) mio[yo] = todos[yo];
  return { ok: true, permisos: mio };
}
function leerPermisos_() {
  var h = hoja_('PERMISOS'), owner = String(P_('OWNER')).toLowerCase(), out = {};
  if (h.getLastRow() > 1) {
    h.getRange(2, 1, h.getLastRow() - 1, 4).getValues().forEach(function (r) {
      if (!r[0]) return;
      out[String(r[0]).toLowerCase()] = {
        generar: r[1] === 'Sí' || r[1] === true,
        firmar:  r[2] === 'Sí' || r[2] === true,
        admin:   r[3] === 'Sí' || r[3] === true
      };
    });
  }
  out[owner] = { generar: true, firmar: true, admin: true };
  return out;
}

/* ─── Firmas guardadas por usuario ───────────────────────────── */

/* Cada quien lee, guarda y borra solo la suya: el correo sale de la sesión. */
function firmaGuardada_(p, ses) {
  if (!ses || !ses.email) return { ok: false, error: 'session' };
  var correo = correoDe_(ses), pedido = String(p.correo || '').trim().toLowerCase();
  if (pedido && pedido !== correo) return { ok: false, error: 'solo_la_tuya' };
  var h = hoja_('FIRMAS_GUARDADAS');

  if (p.modo === 'guardar') {
    if (!p.img) return { ok: false, error: 'faltan_datos' };
    if (!/^data:image\//.test(String(p.img))) return { ok: false, error: 'firma_invalida' };
    var r = buscarFila_(h, 1, correo);
    var fila = [correo, p.nombre || '', new Date(), p.img];
    if (r) ponerFilas_(h.getRange(r, 1, 1, fila.length), [fila]);
    else   agregarFila_(h, fila);
    return { ok: true, correo: correo };
  }
  if (p.modo === 'borrar') {
    var rb = buscarFila_(h, 1, correo);
    if (rb) h.deleteRow(rb);
    return { ok: true, borrado: !!rb };
  }
  var rl = buscarFila_(h, 1, correo);
  if (!rl) return { ok: true, firma: null };
  var v = h.getRange(rl, 1, 1, 4).getValues()[0];
  return { ok: true, firma: { email: v[0], nombre: v[1], img: v[3] } };
}


/* ─── Envíos programados ─────────────────────────────────────── *
 * El web app arma cada correo (asunto + HTML) y lo deja aquí con su hora
 * en UTC. El activador enviarProgramados corre cada 5 minutos, manda los
 * que ya tocan y actualiza el documento en DOCUMENTOS y CONTRATOS.
 * Guatemala es UTC−6 sin horario de verano: 7:00 GT = 13:00 UTC.
 */

var PROG_COL = 10;   /* primera columna del payload (se reparte en trozos) */

function asegurarActivador_() {
  var existe = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'enviarProgramados'; });
  if (!existe) ScriptApp.newTrigger('enviarProgramados').timeBased().everyMinutes(5).create();
}

function programarCorreo_(p) {
  if (!p.docId || !p.sendAt || !(p.envios || []).length) return { ok: false, error: 'faltan_datos' };
  var cuando = new Date(p.sendAt);
  if (isNaN(cuando.getTime())) return { ok: false, error: 'fecha_invalida' };
  try { asegurarActivador_(); } catch (e) { return { ok: false, error: 'sin_activador: ' + e }; }

  /* Reprogramar reemplaza, no duplica. Lo nuevo entra como «preparando» (el activador no lo toca), se relee, pasa a
     «pendiente» y solo entonces se cancela lo anterior. Si algo falla en el camino, se cancela lo nuevo y lo anterior sigue. */
  var h = hoja_('PROGRAMADOS'), ids = [], primera = h.getLastRow() + 1;
  try {
    p.envios.forEach(function (env, i) {
      var txt = JSON.stringify(env), partes = trozos_(txt);
      var necesarias = PROG_COL - 1 + partes.length;
      if (h.getMaxColumns() < necesarias) h.insertColumnsAfter(h.getMaxColumns(), necesarias - h.getMaxColumns());
      var id = p.docId + '_' + Date.now() + '_' + i;
      ids.push(id);
      agregarFila_(h, [id, p.docId, p.folio || '', env.to, p.etiqueta || '', cuando.toISOString(), 'preparando', '', ''].concat(partes.map(comoTexto_)));
      SpreadsheetApp.flush();
      if (unirTrozos_(h.getRange(h.getLastRow(), PROG_COL, 1, partes.length).getValues()[0]) !== txt) throw new Error('no_verificado');
    });
    ponerFilas_(h.getRange(primera, 7, ids.length, 1), ids.map(function () { return ['pendiente']; }));
    cambiarProgramados_(function (f, fila) { return fila < primera && String(f[1]) === String(p.docId) && f[6] === 'pendiente'; });
    SpreadsheetApp.flush();
  } catch (e) {
    try { cambiarProgramados_(function (f, fila) { return fila >= primera; }); SpreadsheetApp.flush(); } catch (e2) { console.error('programarCorreo_: ' + e2); }
    return { ok: false, error: String((e && e.message) || e) };
  }
  return { ok: true, ids: ids, sale: cuando.toISOString() };
}

/* Pasa a «cancelado» las filas de PROGRAMADOS que cumplan. Devuelve cuántas. */
function cambiarProgramados_(cumple) {
  var h = hoja_('PROGRAMADOS'), n = 0;
  if (h.getLastRow() < 2) return 0;
  h.getRange(2, 1, h.getLastRow() - 1, 7).getValues().forEach(function (f, i) {
    if (cumple(f, i + 2)) { h.getRange(i + 2, 7).setValue('cancelado'); n++; }
  });
  return n;
}
function cancelarProgramado_(docId) {
  return { ok: true, cancelados: cambiarProgramados_(function (f) { return String(f[1]) === String(docId) && f[6] === 'pendiente'; }) };
}

/** Lo corre el activador cada 5 minutos. */
/* Traslado a Workspace (Hub-Spacioam docs/specs/traslado-workspace.md): mientras el proyecto viejo (cuenta Gmail) siga vivo
   como respaldo, los dos tienen el activador de los programados y leen la misma hoja. Los envía solo el de alma@: el viejo
   no manda nada (así nadie recibe un correo dos veces). Para volver atrás, se quita esta línea. */
var DOCS_PROYECTO_VIEJO_ = '1jfOCJpPLwxCR1NZKC3om3LZeenFZO8MONBPFkiPH8KDK-fxykla8y-4w';

function enviarProgramados() {
  if (ScriptApp.getScriptId() === DOCS_PROYECTO_VIEJO_) return;   // el viejo es solo respaldo: no envía
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    var h = hoja_('PROGRAMADOS');
    if (h.getLastRow() < 2) return;
    var ancho = h.getMaxColumns();
    var filas = h.getRange(2, 1, h.getLastRow() - 1, ancho).getValues();
    var ahora = new Date();
    var porDoc = {};
    filas.forEach(function (f, i) {
      if (f[6] !== 'pendiente' || new Date(f[5]) > ahora) return;
      var r = i + 2, docId = String(f[1]);
      var doc = getDoc_(docId);
      if (doc && (doc.estado === 'cancelado' || doc.estado === 'anulado')) { h.getRange(r, 7).setValue('cancelado'); return; }
      var res;
      try { res = enviarCorreo_(JSON.parse(unirTrozos_(f.slice(PROG_COL - 1)))); }
      catch (e) { res = { ok: false, error: String(e) }; }
      ponerFilas_(h.getRange(r, 7, 1, 3), [[res.ok ? 'enviado' : 'error', res.ok ? new Date() : '', res.ok ? '' : res.error]]);
      (porDoc[docId] = porDoc[docId] || { ok: [], mal: [], err: '' });
      if (res.ok) porDoc[docId].ok.push(f[3]); else { porDoc[docId].mal.push(f[3]); porDoc[docId].err = res.error; }
    });
    Object.keys(porDoc).forEach(function (docId) { marcarEnviado_(docId, porDoc[docId]); });
  } finally { lock.releaseLock(); }
}

/* El documento pasa de "programado" a "enviado" en las dos hojas. */
function marcarEnviado_(docId, r) {
  var d = getDoc_(docId);
  if (!d) return;
  var ts = new Date().toISOString();
  if (d.estado === 'programado') d.estado = 'enviado';
  d.enviado = ts;
  d.programado = d.programado || {};
  d.programado.salio = ts;
  d.correoFirma = { ts: ts, enviados: r.ok, fallidos: r.mal, error: r.err || '' };
  d.historial = (d.historial || []).concat([{ ts: ts, texto: r.mal.length
    ? 'Envío programado: el correo NO salió para ' + r.mal.join(', ') + '. Usa Reenviar.'
    : 'Envío programado: correo de firma enviado a ' + r.ok.join(', ') + '.' }]);
  escribirDoc_(d);

  var hc = hoja_('CONTRATOS');
  var fila = buscarFila_(hc, 1, d.folio);
  if (fila) {
    hc.getRange(fila, 2).setValue(Utilities.formatDate(new Date(), 'America/Guatemala', 'd MMM yyyy, HH:mm'));
    hc.getRange(fila, 8).setValue('Enviado a firma');
  }
}

/* ─── Propiedades de EPI ─────────────────────────────────────── *
 * Se leen de la hoja de la EPI App (Config → fila "props"), la misma lista
 * que EPI sincroniza con Hospitable. Caché de 6 horas.
 */
function propiedades_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('props_epi');
  if (hit) return { ok: true, propiedades: JSON.parse(hit), cache: true };
  var h = SpreadsheetApp.openById(P_('EPI_SHEET_ID')).getSheetByName('Config');
  if (!h) return { ok: false, error: 'sin_config_epi' };
  var vals = h.getDataRange().getValues(), props = [];
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) !== 'props') continue;
    try { props = JSON.parse(String(vals[i][1] || '[]')); } catch (e) { props = []; }
    break;
  }
  var out = (props || []).filter(function (p) { return p && p.name; }).map(function (p) {
    return { id: String(p.id || p.hospId || p.name), name: String(p.name), address: String(p.address || '') };
  }).sort(function (a, b) { return a.name.localeCompare(b.name, 'es'); });
  try { cache.put('props_epi', JSON.stringify(out), 21600); } catch (e) {}
  return { ok: true, propiedades: out };
}

// Unir = publicar: lo que se une a main en apps-script/ llega solo a alma@ (Traslado a Workspace, 18-nov-2026).

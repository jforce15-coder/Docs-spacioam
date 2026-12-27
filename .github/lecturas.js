/* Quién llega a cada acción del Apps Script de Docs, con dobles y sin red:
   1. por GET solo «ping» y el documento de un enlace de firma, con su id;
   2. por POST todo pide sesión comprobada (o la llave del robot), esté como esté SESION_EXIGIR;
   3. quien firma con su enlace, sin cuenta, abre, firma y recibe su copia; la página que ya estaba abierta también.
   node .github/lecturas.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const bytes = b => Array.from(b).map(x => (x > 127 ? x - 256 : x)), hash = t => crypto.createHash('sha256').update(t).digest();
let hojas, props, cache, correos, tocadas;
const entra = v => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v === undefined ? '' : v);   // como Sheets: el «'» inicial solo dice «es texto»
const hoja = n => { const filas = hojas[n]; return { filas, getLastRow: () => filas.length, getMaxRows: () => 100, getMaxColumns: () => 20, getLastColumn: () => 20, setFrozenRows() {}, setRowHeight() {}, setColumnWidth() {}, insertColumnsAfter() {},
  appendRow: r => { filas.push(r.map(entra)); }, deleteRow: i => { filas.splice(i - 1, 1); },
  getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }),
  getRange: (f, c, nf = 1, nc = 1) => { const g = { getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => ((filas[f - 1 + i] || [])[c - 1 + j] ?? ''))), setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { (filas[f - 1 + i] = filas[f - 1 + i] || [])[c - 1 + j] = entra(x); })); return g; }, setValue: v => { filas[f - 1][c - 1] = v; return g; } };
    for (const k of ['setFontWeight', 'setBackground', 'setFontColor', 'setFontFamily', 'setFontSize', 'setVerticalAlignment', 'setWrap', 'setNumberFormat']) g[k] = () => g; return g; } }; };
const libro = { getName: () => 'x', getSheetByName: n => { tocadas++; return hojas[n] ? hoja(n) : null; }, insertSheet: n => { hojas[n] = []; return hoja(n); } };
const ctx = { console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Error, isNaN, Logger: { log() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
  CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
  LockService: { getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json', JAVASCRIPT: 'js' }, createTextOutput: t => ({ texto: t, setMimeType() { return this; } }) },
  Utilities: { DigestAlgorithm: {}, Charset: {}, computeDigest: (a, t) => bytes(hash(t)), base64EncodeWebSafe: b => Buffer.from(b.map(x => x & 255)).toString('base64url'), formatDate: () => 'hoy' },
  SpreadsheetApp: { flush() {}, openById: () => libro }, DriveApp: {}, ScriptApp: { getScriptId: () => 'x', getProjectTriggers: () => [{ getHandlerFunction: () => 'enviarProgramados' }] },
  GmailApp: { getAliases: () => [], sendEmail: to => { correos.push(to); } }, MailApp: {}, Session: { getActiveUser: () => ({ getEmail: () => 'x' }) } };
vm.createContext(ctx);
for (const f of fs.readdirSync(DIR).filter(f => /\.js$/.test(f))) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
const ROBOT = 'robot-de-prueba'; ctx.SES_ROBOT_HASH_ = hash(ROBOT).toString('hex');
/* El login: solo conoce la sesión «buena.x». */
ctx.uf_ = (u, o) => { const s = JSON.parse(o.payload).session; return { getContentText: () => JSON.stringify(s === 'buena.x' ? { ok: true, profile: { email: 'jefa@prueba.test', apps: { grow: 'admin_principal' } } } : { ok: false, error: 'session' }) }; };
const ID = 'dabc123xyz', IMG = 'data:image/png;base64,AAAA';
const DOC = () => ({ id: ID, folio: 'SAM-1', tipo: 'servicios', estado: 'enviado', firmanteEmail: 'ana@prueba.test', contraparteNombre: 'Jefa', contraparteEmail: 'jefa@prueba.test', data: { a: 1 }, historial: [],
  firmaSpacio: { ts: '2026-01-01T00:00:00.000Z', img: IMG }, firmantes: [{ id: 'f1', nombre: 'Ana', email: 'ana@prueba.test', firma: null }] });
const nuevo = exigir => { props = { TOKEN: 't' }; if (exigir != null) props.SESION_EXIGIR = exigir; cache = {}; correos = []; tocadas = 0;
  hojas = { DOCUMENTOS: [['id'], [ID, 'SAM-1', '', 'enviado', JSON.stringify(DOC())]], CONTRATOS: [['Folio']], FIRMAS: [['Folio']], PERMISOS: [['Correo'], ['jefa@prueba.test', 'Sí', 'Sí', 'Sí']], FIRMAS_GUARDADAS: [['Correo'], ['jefa@prueba.test', 'Jefa', '', IMG]], PROGRAMADOS: [['id']], ENLACES: [['codigo']] }; };
const get = q => { const t = ctx.doGet({ parameter: Object.assign({ token: 't' }, q) }).texto; return JSON.parse(q.callback ? t.slice(q.callback.length + 1, -1) : t); };
const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: 't' }, b)) } }).texto);

for (const exigir of [null, '0', '1']) {
  const m = ' (SESION_EXIGIR ' + (exigir || 'vacía') + ')';
  nuevo(exigir);
  ok(['listarDocs', 'permisos', 'firmaGuardada', 'propiedades', 'otra'].every(a => { const r = get({ action: a, correo: 'jefa@prueba.test', callback: 'cb' }); return r.error === 'session' && Object.keys(r).join() === 'ok,error'; }) && !tocadas, 'GET: lo demás no se contesta ni abre la hoja' + m);
  ok(get({ action: 'ping' }).alive && get({}).alive && get({ action: 'ping', token: '' }).alive, 'GET: ping, como siempre' + m);
  ok(get({ action: 'getDoc', id: ID }).doc.id === ID && get({ action: 'getDoc', id: ID, callback: 'cb' }).doc.id === ID && get({ action: 'getDoc', id: 'dnoexiste99' }).doc === null, 'GET: el documento de un enlace, con su id' + m);
  tocadas = 0; ok(['', 'id', 'Dabc123', 'dabc', ID + ' ', '*'].every(id => get({ action: 'getDoc', id }).error === 'no_encontrado') && !tocadas, 'GET: un id con otra forma no se busca' + m);
  const TODO = ['listarDocs', 'permisos', 'firmaGuardada', 'propiedades', 'borrarDoc', 'crearDoc', 'cambiarDoc', 'guardarDoc', 'upsertContrato', 'enviarCorreo', 'archivarPDF', 'programarCorreo', 'cancelarProgramado', 'otra'];
  for (const [s, q] of [[undefined, 'sin sesión'], ['mala.x', 'con una sesión que el login no reconoce']]) { nuevo(exigir); const antes = JSON.stringify(hojas);
    ok(TODO.every(a => post({ action: a, session: s, id: ID, docId: ID, to: 'x@prueba.test', html: 'x', contrato: ['SAM-1'], doc: DOC(), modo: 'leer' }).error === 'session') && JSON.stringify(hojas) === antes && !correos.length, 'POST ' + q + ': nada, y la hoja no cambia' + m); }
  nuevo(exigir); ok(post({ action: 'listarDocs', session: 'buena.x' }).docs.length === 1 && post({ action: 'permisos', modo: 'leer', session: 'buena.x' }).permisos && post({ action: 'firmaGuardada', modo: 'leer', correo: 'jefa@prueba.test', session: 'buena.x' }).firma, 'POST con sesión: el panel recibe sus documentos, permisos y firma' + m);
  ok(post({ action: 'listarDocs', token: '', session: 'buena.x' }).docs.length === 1 && post({ action: 'getDoc', id: ID, token: '' }).doc.id === ID && get({ action: 'getDoc', id: ID, token: '' }).doc.id === ID, 'el token de la página ya no hace falta: ni con sesión ni con el enlace' + m);
  ok(post({ action: 'listarDocs', robot: ROBOT }).docs.length === 1 && post({ action: 'listarDocs', robot: 'otra' }).error === 'session' && post({ action: 'ping' }).alive, 'POST: la llave del robot y ping, como siempre' + m);

  /* Quien firma, sin cuenta. */
  nuevo(exigir); const d = post({ action: 'getDoc', id: ID }).doc, f = post({ action: 'firmar', id: ID, firmanteId: 'f1', firma: { img: IMG, metodo: 'drawn' } });
  ok(d.id === ID && f.ok && f.doc.estado === 'firmado' && post({ action: 'upsertContrato', contrato: ['SAM-1'], firmas: [] }).ok && post({ action: 'enviarCorreo', to: 'ana@prueba.test', bcc: 'jefa@prueba.test', html: 'x' }).ok && correos.join() === 'ana@prueba.test', 'quien firma con su enlace: abre, firma y recibe su copia' + m);
  ok(post({ action: 'enviarCorreo', to: 'ana@prueba.test', html: 'x' }).error === 'session' && post({ action: 'firmar', id: ID, parte: 'spacio', firma: { img: IMG } }).error === 'session', 'y nada más que eso' + m);
  ok(post({ action: 'firmar', id: ID, firmanteId: 'f1', firma: { img: IMG } }).ya && post({ action: 'enviarCorreo', to: 'ana@prueba.test', html: 'x' }).error === 'session' && correos.length === 1, 'repetir la firma contesta igual y no manda otra copia' + m);
  nuevo(exigir); const v = DOC(); v.firmantes[0].firma = { img: IMG, ts: 'x' }; v.estado = 'firmado'; ok(post({ action: 'guardarDoc', doc: v }).ok, 'la página de firma que ya estaba abierta (guardarDoc) también firma' + m);
}
process.exit(fallo);

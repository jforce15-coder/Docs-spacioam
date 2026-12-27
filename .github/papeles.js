/* Qué ve y qué cambia cada papel en Docs, con dobles y sin red: doPost completo, y perms.js y docs-store.js del navegador.
   node .github/papeles.js [carpeta del repo] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const RAIZ = process.argv[2] || path.join(__dirname, '..'), DIR = path.join(RAIZ, 'apps-script');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const J = JSON.stringify, igual = (a, b, m) => ok(J(a) === J(b), m + (J(a) === J(b) ? '' : ' → ' + J(a).slice(0, 300)));
const caso = (m, f) => { try { f(); } catch (e) { ok(false, m + ' → ' + e); } };
let hojas, props, cache, correos, rompe;
const entra = v => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v === undefined ? '' : v);
const hoja = n => { const filas = hojas[n]; return { getLastRow: () => filas.length, getMaxRows: () => 100, getMaxColumns: () => 16, setFrozenRows() {}, setRowHeight() {}, setColumnWidth() {}, insertColumnsAfter() {},
  appendRow: r => { if (rompe && rompe(n, r)) throw new Error('la hoja no contesta'); filas.push(r.map(entra)); }, deleteRow: i => { filas.splice(i - 1, 1); }, getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }),
  getRange: (f, c, nf = 1, nc = 1) => { const g = { getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => ((filas[f - 1 + i] || [])[c - 1 + j] ?? ''))),
    setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { (filas[f - 1 + i] = filas[f - 1 + i] || [])[c - 1 + j] = entra(x); })); return g; }, setValue: v => { filas[f - 1][c - 1] = entra(v); return g; } };
    for (const k of ['setFontWeight', 'setBackground', 'setFontColor', 'setFontFamily', 'setFontSize', 'setVerticalAlignment', 'setWrap', 'setNumberFormat']) g[k] = () => g; return g; } }; };
const archivo = { getUrl: () => 'u', getId: () => 'i' }, nada = { hasNext: () => false }, carpeta = { getFoldersByName: () => nada, getFilesByName: () => nada, createFolder: () => carpeta, createFile: () => archivo, getName: () => 'c' };
const ctx = { console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Error, isNaN, Logger: { log() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
  CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
  LockService: { getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
  ContentService: { MimeType: {}, createTextOutput: t => ({ texto: t, setMimeType() { return this; } }) },
  Utilities: { DigestAlgorithm: {}, Charset: {}, computeDigest: (a, t) => Array.from(crypto.createHash('sha256').update(t).digest()).map(x => (x > 127 ? x - 256 : x)), base64EncodeWebSafe: b => Buffer.from(b.map(x => x & 255)).toString('base64url'), base64Decode: () => [], newBlob: () => ({}), formatDate: () => 'hoy' },
  SpreadsheetApp: { flush() {}, openById: () => ({ getSheetByName: n => (hojas[n] ? hoja(n) : null), insertSheet: n => { hojas[n] = []; return hoja(n); } }) }, DriveApp: { getFolderById: () => carpeta },
  ScriptApp: { getScriptId: () => 'x', getProjectTriggers: () => [{ getHandlerFunction: () => 'enviarProgramados' }] },
  GmailApp: { getAliases: () => [], sendEmail: to => { correos.push(to); } }, MailApp: {}, Session: { getActiveUser: () => ({ getEmail: () => 'x' }) } };
vm.createContext(ctx);
for (const f of fs.readdirSync(DIR).filter(f => /\.js$/.test(f))) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
const ROBOT = 'robot-de-prueba'; ctx.SES_ROBOT_HASH_ = crypto.createHash('sha256').update(ROBOT).digest('hex');

const T = '@prueba.test', P = (n, apps) => ({ email: n + T, apps });
const GENTE = { duena: P('duena', {}), principal: P('principal', { grow: 'admin_principal' }), secundario: P('secundario', { grow: 'admin_secundario' }), genera: P('genera', {}), firma: P('firma', {}), registro: P('registro', {}),
  epi: P('epi', { epi: 'admin_secundario' }), mi: P('mi', { mi: 'admin_principal' }), hola: P('hola', { hola: 'admin_principal' }), socio: P('socio', { mi: 'socio' }), tecnico: P('tecnico', { epi: 'tecnico_limpieza' }), dueno: P('dueno', { grow: 'dueno' }) };
ctx.uf_ = (u, o) => { const p = GENTE[JSON.parse(o.payload).session.slice(0, -2)]; return { getContentText: () => J(p ? { ok: true, profile: p } : { ok: false }) }; };
const IMG = 'data:image/png;base64,AAAA', FIR = { img: IMG, metodo: 'drawn' };
const DOC = (id, folio, tipo, quien, mas) => Object.assign({ id, folio, tipo, estado: 'enviado', firmanteEmail: quien + T, firmanteNombre: quien, contraparteNombre: 'Duena', contraparteEmail: 'duena' + T, propiedad: '', proyectoId: 'p1', propiedadId: '', correoFirma: { enviados: [] }, programado: null, mensaje: 'nota',
  data: { dpi: '0000' }, historial: [{ texto: 'interno', ts: '1' }, { texto: 'otro', ts: '2' }], firmaSpacio: null, firmantes: [{ id: 'f1', nombre: quien, email: quien + T, firma: null }] }, mas);
const nuevo = () => { props = { TOKEN: 't', OWNER: 'duena' + T }; cache = {}; correos = []; rompe = null;
  const D = [DOC('dservic01', 'S1', 'servicios', 'ana'), DOC('dcohost01', 'C1', 'cohosting', 'socio', { propiedad: 'Casa' }), DOC('dadelan01', 'A1', 'emp_adelanto', 'tecnico'), DOC('dcreado01', 'S2', 'servicios', 'luis', { creadoPor: 'dueno' + T })];
  hojas = { DOCUMENTOS: [['id']].concat(D.map(d => [d.id, d.folio, '', d.estado, J(d)])), CONTRATOS: [['Folio'], ['S1'], ['C1'], ['A1'], ['S2']], FIRMAS: [['Folio']], FIRMAS_GUARDADAS: [['Correo']], PROGRAMADOS: [['id']],
    PERMISOS: [['Correo'], ['genera' + T, 'Sí', 'No', 'No'], ['firma' + T, 'No', 'Sí', 'No'], ['registro' + T, 'No', 'No', 'Sí']] }; };
const post = (q, b) => JSON.parse(ctx.doPost({ postData: { contents: J(Object.assign({ token: 't' }, q === 'robot' ? { robot: ROBOT } : q ? { session: q + '.x' } : {}, b)) } }).texto);
const get = q => JSON.parse(ctx.doGet({ parameter: Object.assign({ token: 't' }, q) }).texto);

/* 1 · la lista */
const TODOS = ['S1', 'C1', 'A1', 'S2'], VE = { duena: TODOS, principal: TODOS, secundario: TODOS, genera: TODOS, firma: TODOS, registro: TODOS, epi: ['A1'], mi: ['C1'], hola: [], socio: ['C1'], tecnico: ['A1'], dueno: ['S2'] };
for (const q of Object.keys(VE)) caso(q, () => { nuevo(); const r = post(q, { action: 'listarDocs' }); igual([(r.docs || []).map(d => d.folio), r.parcial], [VE[q], VE[q] !== TODOS], 'lista de «' + q + '»: ' + (VE[q].join(' ') || 'nada')); });
caso('robot', () => { nuevo(); ok(post('robot', { action: 'listarDocs' }).docs.length === 4, 'la llave del robot, como siempre'); });
caso('permisos', () => { nuevo(); igual([Object.keys(post('duena', { action: 'permisos', modo: 'leer' }).permisos).length, Object.keys(post('genera', { action: 'permisos', modo: 'leer' }).permisos), post('socio', { action: 'permisos', modo: 'leer' }).permisos], [4, ['genera' + T], {}], 'permisos: el principal lee los de todos y los demás los suyos'); });

/* 2 · lo que cambia algo */
const ACC = { borrar: { action: 'borrarDoc', id: 'dservic01' }, cambiar: { action: 'cambiarDoc', id: 'dservic01', cambios: { nombre: 'X' } }, guardar: { action: 'guardarDoc', doc: { id: 'dservic01', nombre: 'X' } }, crear: { action: 'crearDoc', doc: DOC('dnuevo001', 'N1', 'servicios', 'ana') },
  correo: { action: 'enviarCorreo', to: 'ana' + T, html: 'h' }, archivar: { action: 'archivarPDF', pdfBase64: 'AA', archivo: 'a.pdf' }, programar: { action: 'programarCorreo', docId: 'dservic01', sendAt: '2099-01-01T00:00:00Z', envios: [{ to: 'ana' + T, html: 'h' }] }, cancelar: { action: 'cancelarProgramado', docId: 'dservic01' },
  fila: { action: 'upsertContrato', contrato: ['S1'] }, contrafirma: { action: 'firmar', id: 'dservic01', parte: 'spacio', firma: FIR }, contrafirmaDoc: { action: 'guardarDoc', doc: { id: 'dservic01', firmaSpacio: { ts: 'x', img: IMG } } } };
const EDITA = ['cambiar', 'guardar', 'crear', 'correo', 'archivar', 'programar', 'cancelar', 'fila'], FIRMAN = ['contrafirma', 'contrafirmaDoc'], PUEDE = { duena: Object.keys(ACC), principal: Object.keys(ACC), registro: Object.keys(ACC), genera: EDITA, firma: EDITA.concat(FIRMAN) };
for (const q of Object.keys(GENTE)) caso(q, () => { const si = Object.keys(ACC).filter(a => { nuevo(); const antes = J([hojas, correos]), r = post(q, ACC[a]); if (!r.ok && (r.error !== 'sin_permiso' || J([hojas, correos]) !== antes)) ok(false, q + ' · ' + a + ' → ' + J(r)); return r.ok; });
  igual(si.slice().sort(), (PUEDE[q] || []).slice().sort(), '«' + q + '» puede: ' + ((PUEDE[q] || []).join(' ') || 'nada de esto')); });

/* 3 · los adelantos de Epi */
const ADE = (quien, mas) => DOC('dadenue01', 'E9', 'emp_adelanto', quien, mas), sube = (q, d) => post(q, { action: 'crearDoc', doc: d });
caso('adelanto propio', () => { nuevo(); igual([sube('tecnico', ADE('tecnico')).ok, post('tecnico', { action: 'upsertContrato', contrato: ['E9'], firmas: [['E9', 'Firmante 1']] }).ok, post('tecnico', { action: 'enviarCorreo', to: 'tecnico' + T, bcc: 'duena' + T, html: 'h' }).ok, post('tecnico', { action: 'firmar', id: 'dadenue01', firmanteId: 'f1', firma: FIR }).ok], [true, true, true, true], 'el técnico pide su adelanto: el documento, su fila, el correo y su firma');
  ok(post('tecnico', { action: 'listarDocs' }).docs.length === 2, 'y lo ve en su lista'); });
caso('adelanto raro', () => { const malos = [ADE('ana'), ADE('tecnico', { firmaSpacio: { ts: 'x' } }), ADE('tecnico', { contraparteEmail: 'ana' + T }), ADE('tecnico', { folio: 'S1' }), ADE('tecnico', { tipo: 'servicios' }), ADE('tecnico', { firmantes: [{ id: 'f1', email: 'tecnico' + T, firma: FIR }] })];
  ok(malos.every(d => { nuevo(); return sube('tecnico', d).error === 'sin_permiso' && hojas.DOCUMENTOS.length === 5; }), 'a nombre de otra persona, ya firmado o con el folio de otro, no'); });
caso('admin de Epi', () => { nuevo(); igual([sube('epi', ADE('ana')).ok, post('epi', { action: 'upsertContrato', contrato: ['E9'] }).ok, post('epi', { action: 'enviarCorreo', to: 'ana' + T, bcc: 'duena' + T, html: 'h' }).ok, post('epi', { action: 'cambiarDoc', id: 'dadelan01', cambios: { estado: 'cancelado' } }).ok, post('epi', { action: 'enviarCorreo', to: 'tecnico' + T, html: 'h' }).ok, post('epi', { action: 'enviarCorreo', to: 'luis' + T, html: 'h' }).error], [true, true, true, true, true, 'sin_permiso'], 'el administrador de Epi crea, recuerda y cancela adelantos, y solo eso'); });
caso('quién lo creó', () => { nuevo(); post('genera', { action: 'crearDoc', doc: DOC('dnuevo001', 'N1', 'servicios', 'ana', { creadoPor: 'socio' + T }) }); hojas.PERMISOS.splice(1, 1);
  igual(post('genera', { action: 'listarDocs' }).docs.map(d => d.folio), ['N1'], 'quien creó un documento lo sigue viendo aunque ya no tenga permiso; el dato sale de su sesión');
  igual(post('socio', { action: 'crearDoc', doc: { id: 'dservic01', folio: 'x' } }).error, 'sin_permiso', 'volver a crear uno que existe no lo muestra'); });

/* 4 · quien firma con su enlace */
const SOBRA = ['correoFirma', 'programado', 'proyectoId', 'propiedadId', 'historial', 'mensaje', 'creadoPor', 'epiAdelantoId'], limpio = d => !!d && SOBRA.every(k => !(k in d)) && d.data.dpi === '0000' && d.firmantes.length === 1;
caso('recorte', () => { nuevo(); ok(limpio(get({ action: 'getDoc', id: 'dcreado01' }).doc) && limpio(post('', { action: 'getDoc', id: 'dcreado01' }).doc) && limpio(post('socio', { action: 'getDoc', id: 'dcreado01' }).doc), 'el enlace trae lo que usa la pantalla de firma, también con la sesión de otra persona');
  ok(post('genera', { action: 'getDoc', id: 'dcreado01' }).doc.historial.length === 2 && post('dueno', { action: 'getDoc', id: 'dcreado01' }).doc.historial && post('robot', { action: 'getDoc', id: 'dcreado01' }).doc.historial, 'el panel, quien lo creó y el robot lo reciben completo');
  ok(limpio(post('', { action: 'firmar', id: 'dcreado01', firmanteId: 'f1', firma: FIR }).doc), 'y la respuesta al firmar, igual'); });
const guardado = id => JSON.parse(hojas.DOCUMENTOS.find(f => f[0] === id).slice(4).join(''));
for (const [m, abre] of [['la página de ahora', () => get({ action: 'getDoc', id: 'dservic01' }).doc], ['la página que se abrió con el documento completo', () => DOC('dservic01', 'S1', 'servicios', 'ana')]]) caso(m, () => { nuevo(); const d = abre(); d.visto = 'ahora'; d.firmantes[0].firma = FIR; d.estado = 'firmado'; d.certificado = 'inventado'; d.historial = (d.historial || []).concat([{ texto: 'x' }]);
  const r = post('', { action: 'guardarDoc', doc: d }), g = guardado('dservic01');
  igual([r.ok, g.estado, g.certificado || null, g.mensaje, g.proyectoId, g.data.dpi, g.historial.map(h => h.texto), !!g.firmantes[0].firma.img], [true, 'parcial', null, 'nota', 'p1', '0000', ['interno', 'otro', 'Firmado por ana'], true], m + ' firma con guardarDoc sin perder nada; el estado lo pone el servidor'); });
caso('otra cosa', () => { nuevo(); const d = get({ action: 'getDoc', id: 'dservic01' }).doc; d.firmantes[0].firma = FIR; d.data.dpi = '1'; igual(post('', { action: 'guardarDoc', doc: d }).error, 'session', 'si además cambia el contrato, no se guarda'); });
caso('filas', () => { nuevo(); hojas.FIRMAS.push(['S2', 'Firmante 1']); post('', { action: 'firmar', id: 'dservic01', firmanteId: 'f1', firma: FIR }); const fila = (contrato, ...firmas) => post('', { action: 'upsertContrato', contrato: [contrato], firmas });
  igual([fila('S1', ['S1', 'a'], ['S2', 'b']).error, fila('S1', 'S1').error, fila('S2', ['S2', 'b']).error, hojas.FIRMAS.length], ['folio_distinto', 'folio_distinto', 'session', 2], 'al firmar, cada fila de FIRMAS lleva el folio de ese documento');
  igual([fila('S1', ['S1', 'a'], ['S1', 'b']).ok, hojas.FIRMAS.map(f => f[0])], [true, ['Folio', 'S2', 'S1', 'S1']], 'y las suyas entran'); });

/* 5 · los envíos programados */
const prog = (to, n = 1) => post('principal', { action: 'programarCorreo', docId: 'dservic01', sendAt: '2020-01-01T00:00:00Z', envios: Array(n).fill({ to: to + T, html: 'h' }) }), est = () => hojas.PROGRAMADOS.slice(1).map(f => f[3].split('@')[0] + ' ' + f[6]);
caso('reprogramar', () => { nuevo(); prog('uno'); ok(prog('dos', 2).ok, 'reprogramar responde que sí'); igual(est(), ['uno cancelado', 'dos pendiente', 'dos pendiente'], 'y reemplaza lo anterior'); ctx.enviarProgramados(); igual(correos, ['dos' + T, 'dos' + T], 'sale solo lo nuevo'); });
caso('si falla', () => { nuevo(); prog('uno'); let n = 0; rompe = h => h === 'PROGRAMADOS' && ++n === 2; const r = prog('dos', 2); rompe = null;
  igual([r.ok, est()], [false, ['uno pendiente', 'dos cancelado']], 'si la hoja falla a medias, lo nuevo se cancela y lo anterior sigue en pie'); ctx.enviarProgramados(); igual(correos, ['uno' + T], 'y sale lo anterior, una vez'); });

/* 6 · el navegador */
const lee = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
ok((lee('admin.jsx').match(/programado\.error \? "No se programó: usa Enviar ahora"/g) || []).length === 2, 'la lista y el detalle dicen «No se programó» en vez de la fecha');
const navegador = (ls, extra) => { const w = Object.assign({ crypto: crypto.webcrypto, dispatchEvent() {} }, extra), c = vm.createContext({ window: w, Event: class {}, console, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; }, key: i => Object.keys(ls)[i], get length() { return Object.keys(ls).length; } }, setTimeout, Promise, Date, Math, JSON, Uint8Array });
  for (const f of ['perms.js', 'docs-store.js']) vm.runInContext(lee(f), c); return w; };
(async () => {
  let w = navegador({}); const ids = Array.from({ length: 300 }, () => w.Docs.nuevo({ tipo: 'servicios', firmantes: [] }).id);
  ok(ids.every(i => /^d[0-9a-z]{24}$/.test(i)) && new Set(ids).size === 300 && !/Math\.random/.test(lee('docs-store.js')), 'el id de un documento nuevo lleva 16 caracteres del azar seguro del navegador');
  const LS = { spacio_perms_v1: J({ ['ana' + T]: { generar: true }, ['genera' + T]: { generar: true } }) }; let falla = true; const guardados = [];
  w = navegador(LS, { SpacioSync: { permisosRemotos: async () => ({ ok: true, permisos: { ['genera' + T]: { generar: true, firmar: false, admin: false } } }), guardarPermiso: async (e, p) => { if (falla) return { ok: false }; guardados.push(e); return { ok: true }; } } });
  const S = w.SpacioPerms; try {
    S.delServidor({ correo: S.OWNER, ver: true, generar: true, firmar: true, admin: true }); await S.cargar();
    igual([S.pendientes(), S.list().map(x => x.email)], [['ana' + T], ['ana' + T, 'genera' + T]], 'el principal ve qué permisos solo están en su navegador');
    igual([await S.guardarPendientes(), S.pendientes().length], [1, 1], 'si no se guardan, siguen pendientes'); falla = false;
    igual([await S.guardarPendientes(), S.pendientes(), guardados, S.of('ana' + T).generar], [0, [], ['ana' + T], true], 'al guardarlos valen para todos'); S.remove('ana' + T); await new Promise(r => setTimeout(r, 5)); igual([guardados.length, S.list().length], [2, 1], 'quitar uno también llega a la hoja');
    S.delServidor({ correo: 'sec' + T, ver: true, generar: false, firmar: false, admin: false }); ok(S.isStaff('sec' + T) && !S.of('sec' + T).generar && !S.isStaff('otra' + T), 'y cada persona usa los que dice el servidor');
  } catch (e) { ok(false, 'permisos en el navegador → ' + e); }
  process.exit(fallo);
})();

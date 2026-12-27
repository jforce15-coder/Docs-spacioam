/* Lo que Docs guarda en su hoja, con dobles y sin red (misma idea que hoja-segura.js de Hola):
   1. nadie escribe filas con las funciones de Google directo: solo agregarFila_ y ponerFilas_ (Código.js);
   2. todo entra como texto y se lee igual que se escribió, también un documento de varios trozos;
   3. lo de antes se lee igual, y el código de antes lee y vuelve a guardar lo nuevo sin perder nada;
   4. los permisos los guarda el administrador principal y la firma guardada es de cada quien.
   node .github/hoja-segura.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const J = JSON.stringify, igual = (a, b, m) => ok(J(a) === J(b), m + (J(a) === J(b) ? '' : ' → ' + J(a).slice(0, 300)));
const caso = (m, f) => { try { f(); } catch (e) { ok(false, m + ' → ' + e); } };

/* 1 · la regla */
const malas = [];
fs.readdirSync(DIR).filter(f => /\.js$/.test(f)).forEach(f => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').forEach((l, i) => {
  if (/^function (agregarFila_|ponerFilas_)\(/.test(l)) return;
  if (/\.\s*appendRow\s*\(|\.\s*setValues\s*\(|\.\s*setFormula/.test(l) || /\.setValue\s*\((?!\s*(celda_\(|'[^']*'\s*\)|Utilities\.formatDate\())/.test(l)) malas.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 90));
}));
ok(!malas.length, 'nadie escribe en la hoja directo. Usa agregarFila_(sh, fila) o ponerFilas_(rango, filas), y setValue(celda_(x)) para una celda' + malas.map(x => '\n    ' + x).join(''));

/* La hoja de mentira hace lo que hace Sheets: se come un «'» inicial, y apunta lo que tomaría como fórmula. */
let hojas, props, cache, formulas, correos;
const entra = v => { if (v && typeof v === 'object' && !(v instanceof Date)) formulas.push('objeto'); if (typeof v !== 'string') return v;
  if (v.length > 50000) throw new Error('celda de más de 50000'); if (v[0] === "'") return v.slice(1); if (/^\s*[=+@-]/.test(v)) formulas.push(v.slice(0, 40)); return v; };
const hoja = n => { const filas = hojas[n], h = { getLastRow: () => filas.length, getMaxRows: () => 100, getMaxColumns: () => 16, setFrozenRows() {}, setRowHeight() {}, setColumnWidth() {}, insertColumnsAfter() {},
  appendRow: r => { filas.push(r.map(entra)); }, deleteRow: i => { filas.splice(i - 1, 1); }, getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }),
  getRange: (f, c, nf = 1, nc = 1) => { const g = { getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => ((filas[f - 1 + i] || [])[c - 1 + j] ?? ''))),
    setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { (filas[f - 1 + i] = filas[f - 1 + i] || [])[c - 1 + j] = entra(x); })); return g; }, setValue: v => { filas[f - 1][c - 1] = entra(v); return g; } };
    for (const k of ['setFontWeight', 'setBackground', 'setFontColor', 'setFontFamily', 'setFontSize', 'setVerticalAlignment', 'setWrap', 'setNumberFormat']) g[k] = () => g; return g; } }; return h; };
const ctx = { console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Error, isNaN, Logger: { log() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
  CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
  LockService: { getUserLock: () => ({ hasLock: () => false, tryLock: () => true, releaseLock() {} }), getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
  ContentService: { MimeType: {}, createTextOutput: t => ({ texto: t, setMimeType() { return this; } }) },
  Utilities: { DigestAlgorithm: {}, Charset: {}, computeDigest: (a, t) => Array.from(crypto.createHash('sha256').update(t).digest()).map(x => (x > 127 ? x - 256 : x)), base64EncodeWebSafe: b => Buffer.from(b.map(x => x & 255)).toString('base64url'), formatDate: () => 'hoy' },
  SpreadsheetApp: { flush() {}, openById: () => ({ getSheetByName: n => (hojas[n] ? hoja(n) : null), insertSheet: n => { hojas[n] = []; return hoja(n); } }) }, DriveApp: {},
  ScriptApp: { getScriptId: () => 'x', getProjectTriggers: () => [{ getHandlerFunction: () => 'enviarProgramados' }] },
  GmailApp: { getAliases: () => [], sendEmail: (to, a, t, o) => { correos.push([to, a, o.htmlBody]); } }, MailApp: {}, Session: { getActiveUser: () => ({ getEmail: () => 'x' }) } };
/* «antes» es el código que guardaba y leía los trozos tal cual (o el de la carpeta ANTES, si se pasa: el de main). */
const cargar = (c, dir) => { vm.createContext(c); for (const f of fs.readdirSync(dir).filter(f => /\.js$/.test(f))) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), c, { filename: f }); return c; };
const antes = cargar(Object.assign({}, ctx), process.env.ANTES || DIR); cargar(ctx, DIR);
if (!process.env.ANTES) Object.assign(antes, { comoTexto_: v => v, celda_: v => v, unirTrozos_: c => c.join('') });
const GENTE = { 'duena.x': { email: 'Duena@prueba.test', apps: {} }, 'principal.x': { email: 'principal@prueba.test', apps: { grow: 'admin_principal' } }, 'ana.x': { email: 'ana@prueba.test', apps: { mi: 'socio' } }, 'sec.x': { email: 'sec@prueba.test', apps: { grow: 'admin_secundario' } }, 'otra.x': { email: 'otra@prueba.test', apps: { mi: 'admin_principal', epi: 'admin_principal', hola: 'admin_principal' } } };
ctx.uf_ = (u, o) => { const p = GENTE[JSON.parse(o.payload).session]; return { getContentText: () => J(p ? { ok: true, profile: p } : { ok: false }) }; };
const nuevo = () => { props = { TOKEN: 't', OWNER: 'duena@prueba.test' }; cache = {}; formulas = []; correos = []; hojas = { DOCUMENTOS: [['id']], CONTRATOS: [['Folio']], FIRMAS: [['Folio']], PERMISOS: [['Correo']], FIRMAS_GUARDADAS: [['Correo']], PROGRAMADOS: [['id']] }; };
const post = (quien, b) => JSON.parse(ctx.doPost({ postData: { contents: J(Object.assign({ token: 't', session: quien }, b)) } }).texto);
const MAL = '=1+1', IMG = 'data:image/png;base64,AAAA';

/* 2 · todo entra como texto */
caso('contratos y firmas', () => { nuevo(); const fila = ['+SAM-1', MAL, '-2', '@x', "'=1", ' =1', 'texto', { a: 1 }, [MAL]];
  ok(post('principal.x', { action: 'upsertContrato', contrato: fila, firmas: [['+SAM-1', MAL], ['+SAM-1', '-3']] }).ok && post('principal.x', { action: 'upsertContrato', contrato: fila, firmas: [['+SAM-1', MAL]] }).ok, 'un contrato se guarda y se actualiza');
  igual([formulas, hojas.CONTRATOS.length, hojas.CONTRATOS[1].slice(0, 7), hojas.FIRMAS.slice(1)], [[], 2, fila.slice(0, 7), [['+SAM-1', MAL]]], 'contratos y firmas: entran como texto y no cambian'); });
caso('documento', () => { nuevo(); let k = 0; const con = c => { /* el segundo trozo empieza justo con c */
    const d = { id: 'dabc12' + k++, folio: MAL, estado: '-x', firmantes: [], data: { t: '' } }, antes = J(d).indexOf('"t":"') + 5; d.data.t = 'x'.repeat(45000 - antes) + c.repeat(3) + 'y'.repeat(50000); return d; };
  for (const c of ['=', '+', '-', '@', "'", '~', ' ', '7', '{']) { const d = con(c), r = post('principal.x', { action: 'crearDoc', doc: d }), g = post('principal.x', { action: 'getDoc', id: d.id });
    ok(r.ok && J(Object.assign(g.doc, { creadoPor: undefined })) === J(d) && !formulas.length, 'un documento largo se lee igual que se escribió, con «' + c + '» donde empieza un trozo'); }
  igual(post('principal.x', { action: 'listarDocs' }).docs.length, 9, 'y la lista los trae todos'); });
caso('programados', () => { nuevo(); const e = { to: '+ana@prueba.test', asunto: MAL, html: 'h' };
  ok(post('principal.x', { action: 'programarCorreo', docId: '=d', folio: MAL, etiqueta: '-1', sendAt: '2026-01-01T00:00:00Z', envios: [e] }).ok, 'un correo se programa');
  ctx.enviarProgramados(); igual([formulas, correos, hojas.PROGRAMADOS[1][6]], [[], [[e.to, MAL, 'h']], 'enviado'], 'programados: entran como texto y salen igual'); });

/* 3 · lo de antes */
caso('lo de antes', () => { nuevo(); const uno = { id: 'dviejo01', folio: 'SAM-1', estado: 'enviado', firmantes: [], data: { a: '~x' } }, t = J(uno), en = t.indexOf('~');
  hojas.DOCUMENTOS.push(['dviejo01', 'SAM-1', '', 'enviado', t.slice(0, en), t.slice(en)], ['dviejo02', '', '', '', J({ id: 'dviejo02' })]);
  igual([post('principal.x', { action: 'getDoc', id: 'dviejo01' }).doc, post('principal.x', { action: 'listarDocs' }).docs.length], [uno, 2], 'los documentos de antes se leen igual, también con «~» donde empezaba un trozo');
  ok(post('principal.x', { action: 'cambiarDoc', id: 'dviejo01', cambios: { nombre: 'Nuevo' } }).ok && post('principal.x', { action: 'getDoc', id: 'dviejo01' }).doc.nombre === 'Nuevo', 'uno de antes se cambia y se lee completo');
  hojas.PROGRAMADOS.push(['p1', 'dviejo02', '', 'ana@prueba.test', '', '2026-01-01T00:00:00Z', 'pendiente', '', '', J({ to: 'ana@prueba.test', asunto: 'A', html: 'h' })]); ctx.enviarProgramados(); igual(correos, [['ana@prueba.test', 'A', 'h']], 'un envío programado de antes también sale'); });

caso('el código de antes', () => { nuevo(); let k = 0;
  for (const c of ['=', '+', '-', '@', "'", '~', ' ', '7', '{']) {
    const d = { id: 'dnuevo0' + k++, folio: 'SAM-1', nombre: 'A', estado: 'parcial', firmantes: [{ id: 'f1', nombre: 'Ana', email: 'ana@prueba.test', firma: { img: IMG, ts: 'x' } }], data: { dpi: '0000', t: '' } }, n = J(d).indexOf('"t":"') + 5; d.data.t = 'x'.repeat(45000 - n) + c.repeat(3) + 'y'.repeat(50000);
    ctx.escribirDoc_(JSON.parse(J(d))); igual(antes.getDoc_(d.id) && J(antes.getDoc_(d.id)) === J(d), true, 'lo nuevo se lee con el código de antes, con «' + c + '» donde empieza un trozo');
    const r = antes.guardarDoc_({ doc: { id: d.id, nombre: 'Otro nombre', firmantes: [{ id: 'f1', nombre: 'Ana', email: 'ana@prueba.test', firma: null }], data: {} } }); d.nombre = 'Otro nombre';
    igual([r.ok, J(antes.getDoc_(d.id)) === J(d), J(ctx.getDoc_(d.id)) === J(d)], [true, true, true], '…y al volver a guardarlo con él no se pierde nada'); }
  post('principal.x', { action: 'programarCorreo', docId: 'dx', sendAt: '2026-01-01T00:00:00Z', envios: [{ to: 'ana@prueba.test', asunto: MAL, html: 'h' }] }); antes.enviarProgramados(); igual(correos, [['ana@prueba.test', MAL, 'h']], 'un envío programado nuevo también sale con el código de antes');
  nuevo(); hojas.DOCUMENTOS.push(['dtilde01', '', '', '', '~{"id":"dtil', '~de01"}']); igual(ctx.getDoc_('dtilde01'), { id: 'dtilde01' }, 'un registro con «~» en cada trozo también se lee'); });
caso('relectura', () => { nuevo(); const u = ctx.comoTexto_; ctx.comoTexto_ = v => v + 'z'; const r = post('principal.x', { action: 'programarCorreo', docId: 'dx', sendAt: '2099-01-01T00:00:00Z', envios: [{ to: 'ana@prueba.test', html: 'h' }] }); ctx.comoTexto_ = u;
  igual([r.error, hojas.PROGRAMADOS[1][6]], ['no_verificado', 'cancelado'], 'un envío programado que no quedó igual en la hoja no sale, y se dice'); });

/* 4 · cada quien lo suyo */
caso('permisos', () => { nuevo(); const g = q => post(q, { action: 'permisos', modo: 'guardar', correo: '=nueva@prueba.test', generar: true });
  igual([g('ana.x').error, g('sec.x').error, g('otra.x').error, hojas.PERMISOS.length], ['solo_administrador', 'solo_administrador', 'solo_administrador', 1], 'los permisos no los guarda cualquiera, tampoco el principal de otra app');
  igual([g('duena.x').ok, g('principal.x').ok, hojas.PERMISOS.length, formulas], [true, true, 2, []], 'el administrador principal sí');
  ok(post('duena.x', { action: 'permisos', modo: 'leer' }).permisos['=nueva@prueba.test'].generar, 'y los lee'); });
caso('firma guardada', () => { nuevo(); const f = (q, b) => post(q, Object.assign({ action: 'firmaGuardada' }, b));
  igual([f('ana.x', { modo: 'guardar', correo: 'Ana@prueba.test', nombre: MAL, img: IMG }).ok, f('ana.x', { modo: 'leer', correo: 'ana@prueba.test' }).firma, f('ana.x', { modo: 'leer' }).firma.img, formulas], [true, { email: 'ana@prueba.test', nombre: MAL, img: IMG }, IMG, []], 'cada quien guarda y lee su firma');
  igual([['leer', 'guardar', 'borrar'].map(modo => f('principal.x', { modo, correo: 'ana@prueba.test', img: IMG }).error), f('principal.x', { modo: 'leer' }), hojas.FIRMAS_GUARDADAS.length], [['solo_la_tuya', 'solo_la_tuya', 'solo_la_tuya'], { ok: true, firma: null }, 2], 'y solo la suya');
  igual([f('ana.x', { modo: 'guardar', img: MAL }).error, f('ana.x', { modo: 'borrar' }).borrado, hojas.FIRMAS_GUARDADAS.length], ['firma_invalida', true, 1], 'solo se guarda una imagen, y cada quien borra la suya'); });
process.exit(fallo);

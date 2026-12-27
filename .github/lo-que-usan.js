/* Lo que otras apps usan de Docs sigue ahí. Epi carga estos mismos archivos (emails.js, docs-store.js y sheets-sync.js) desde
   docs.spacioam.com, y Epi, Grow y Mi llaman a estas acciones del servidor. Si quitas o renombras algo de aquí, primero se
   cambia la app que lo usa y después esta lista. Epi lo prueba completo en su .github/docs-adelanto.js.
   node .github/lo-que-usan.js [carpeta del repo] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = process.argv[2] || path.join(__dirname, '..');
const PAGINA = { Docs: { nuevo: 'Epi', cancel: 'Epi' }, SpacioSync: { crear: 'Epi', correo: 'Epi', getDoc: 'Epi', flush: 'Epi' }, SpacioEmails: { build: 'Epi' } };
const SERVIDOR = { crearDoc: 'Epi', cambiarDoc: 'Epi', getDoc: 'Epi', upsertContrato: 'Epi y Grow', enviarCorreo: 'Epi y Grow', listarDocs: 'Grow y Mi', guardarDoc: 'Grow', borrarDoc: 'Grow', archivarPDF: 'Grow', permisos: 'Grow', firmaGuardada: 'Grow' };
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const w = { addEventListener() {}, dispatchEvent() {} };
const c = vm.createContext({ window: w, document: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 }, setTimeout, console, Event: class {} });
for (const f of ['emails.js', 'docs-store.js', 'sheets-sync.js']) vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), c, { filename: f });
for (const o of Object.keys(PAGINA)) for (const k of Object.keys(PAGINA[o])) ok(w[o] && typeof w[o][k] === 'function', o + '.' + k + ' (lo usa ' + PAGINA[o][k] + ')');
const post = fs.readFileSync(path.join(RAIZ, 'apps-script', 'Código.js'), 'utf8').split('function doPost(')[1].split('\nfunction ')[0];
for (const a of Object.keys(SERVIDOR)) ok(new RegExp("case '" + a + "':").test(post), 'acción ' + a + ' (la usa ' + SERVIDOR[a] + ')');
process.exit(fallo);

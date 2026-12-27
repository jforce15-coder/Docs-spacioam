/* «Mi cuenta» (account.jsx), con dobles y sin red: corre la función guardar tal cual y revisa que la contraseña se cambie con la
   actual, que cada respuesta del login tenga su mensaje y que «Guardado» salga solo cuando el login aceptó.
   node .github/mi-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..')), src = fs.readFileSync(path.join(DIR, 'account.jsx'), 'utf8');
const ini = src.indexOf('  const guardar = '), GUARDAR = src.slice(ini, src.indexOf('\n  };\n', ini) + 5);
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const w = {}; vm.runInNewContext(fs.readFileSync(path.join(DIR, 'i18n.js'), 'utf8'), { window: w, localStorage: { getItem: () => null, setItem() {} }, console });
const YO = 'ana@prueba.test', NUEVO = 'nuevo@prueba.test';
async function caso({ email = YO, pass = '', passCur = '', clave = { ok: true }, correo = { ok: true }, lang = 'es' }) {
  const v = { err: '', saved: false, pedidos: [], local: 0, pass, passCur };
  const cx = vm.createContext({ console, Object, Promise, setTimeout() {}, enviando: false, setEnviando() {}, lang, T: k => w.SpacioT.t(lang, k), user: { email: YO, name: 'Ana Paz' }, email, pass, passCur, pn: 'Ana', sn: '', pa: 'Paz', sa: '', secondary: '', avatar: '', rEmail: {},
    setErr: x => { v.err = x; }, setSaved: x => { v.saved = x; }, setPass: x => { v.pass = x; }, setPassCur: x => { v.passCur = x; }, saveProfile: () => { v.local++; }, onUpdate() {}, onToast() {},
    window: { SAAuth: { setPassword: async (...a) => { v.pedidos.push('clave ' + a.join(' ')); if (clave instanceof Error) throw clave; return clave; }, setEmail: async (...a) => { v.pedidos.push('correo ' + a.join(' ')); return correo; } } } });
  vm.runInContext(GUARDAR + '\nthis.guardar = guardar;', cx); await cx.guardar(); return v;
}
(async () => {
  let v = await caso({}); ok(v.saved && !v.err && !v.pedidos.length && v.local === 1, 'sin cambiar contraseña ni correo no se llama al login');
  v = await caso({ passCur: 'la-de-hoy' }); ok(v.saved && !v.pedidos.length && !v.passCur, 'solo la actual, sin una nueva: no cambia nada y el campo se limpia');
  v = await caso({ pass: 'clave-larga', passCur: 'la-de-hoy' }); ok(v.saved && !v.err && v.pedidos.join() === 'clave ' + YO + ' la-de-hoy clave-larga' && !v.pass && !v.passCur, 'la contraseña se cambia con la actual y los dos campos quedan vacíos');
  for (const lang of ['es', 'en']) {
    v = await caso({ lang, pass: 'clave-larga' }); ok(!v.saved && !v.pedidos.length && !v.local && v.err === w.SpacioT.t(lang, 'acc_pass_cur_need') && v.err !== 'acc_pass_cur_need', lang + ': sin la actual se pide, sin gastar un intento');
    v = await caso({ lang, pass: 'corta', passCur: 'la-de-hoy' }); ok(!v.saved && !v.pedidos.length && v.err === w.SpacioT.t(lang, 'acc_pass_short') && v.err !== 'acc_pass_short', lang + ': una nueva muy corta se dice aquí, sin gastar un intento');
    for (const [e, k] of [['bad_current', 'acc_pass_bad'], ['weak', 'acc_pass_short'], ['too_many', 'acc_pass_many'], ['TypeError', 'acc_pass_fail']]) { v = await caso({ lang, email: NUEVO, pass: 'clave-larga', passCur: 'la-de-hoy', clave: { ok: false, error: e } });
      ok(!v.saved && !v.local && v.pedidos.length === 1 && v.err === w.SpacioT.t(lang, k) && v.err !== k && v.pass === 'clave-larga', lang + ': el login dice «' + e + '»: su mensaje, no se guarda nada y queda lo escrito'); }
  }
  v = await caso({ pass: 'clave-larga', passCur: 'la-de-hoy', clave: new Error('x') }); ok(!v.saved && v.err && !v.local, 'si la llamada falla, se dice');
  v = await caso({ email: NUEVO, correo: { ok: false, error: 'forbidden' } }); ok(!v.saved && /administrador/.test(v.err) && !v.local, 'el correo de acceso lo cambia un administrador');
  v = await caso({ email: NUEVO, correo: { ok: false }, pass: 'clave-larga', passCur: 'la-de-hoy' }); ok(!v.saved && /^La contraseña ya cambió\. No se pudo cambiar el correo/.test(v.err), 'contraseña aceptada y correo no: se dicen las dos cosas');
  v = await caso({ email: NUEVO }); ok(v.saved && v.pedidos.join() === 'correo ' + YO + ' ' + NUEVO, 'el correo aceptado se guarda');
  process.exit(fallo);
})();

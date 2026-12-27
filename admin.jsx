/* ══════════════════════════════════════════════════════════════
   Spacio AM — Panel de administración de contratos
   Login unificado (hoja «Control de usuarios») + shell con el
   mismo header, navegación, filtros y botones de mi.spacioam.
   ══════════════════════════════════════════════════════════════ */
const { useState: useS, useEffect: useE, useMemo: useM, useRef: useR } = React;

function Ico({ name, size = 16, stroke = "currentColor" }) {
  const ns = window.SpacioAMDesignSystem_2c08fe;
  if (!ns || !ns.Icon) return null;
  return React.createElement(ns.Icon, { name, size, stroke });
}

/* ─── Login ───────────────────────────────────────────────── */
const LOGIN_T = {
  es: {
    eyebrow: "Portal de contratos", welcome: "Bienvenido de vuelta.",
    sub: "Accede para dar seguimiento a tus documentos.",
    user: "Correo electrónico", user_ph: "tu@spacioam.com",
    pass: "Contraseña", pass_ph: "tu contraseña", newpass: "Nueva contraseña",
    forgot: "¿Olvidaste tu contraseña?",
    enter: "Entrar", create: "Crear contraseña",
    err: "Usuario o contraseña incorrectos.",
    first: "Es tu primer ingreso. Crea una contraseña (mínimo 6 caracteres).",
    quote: "Hay espacios donde despertar se siente como un sueño.",
    aside: "Spacio AM · Contratos",
    help: "Guatemala · ¿Necesitas ayuda? hola@spacioam.com",
  },
  en: {
    eyebrow: "Contracts portal", welcome: "Welcome back.",
    sub: "Sign in to follow up on your documents.",
    user: "Email", user_ph: "you@spacioam.com",
    pass: "Password", pass_ph: "your password", newpass: "New password",
    forgot: "Forgot your password?",
    enter: "Sign in", create: "Create password",
    err: "Incorrect user or password.",
    /* La frase de marca no se traduce: es el claim de Spacio AM. */
    first: "This is your first sign-in. Create a password (6 characters minimum).",
    quote: "Hay espacios donde despertar se siente como un sueño.",
    aside: "Spacio AM · Contracts",
    help: "Guatemala · Need help? hola@spacioam.com",
  },
};

/* Sesión vencida: se borra lo de la persona sin esperar a la red. La bandeja
   de salida y la copia vieja con firmas sin migrar se quedan. */
function limpiarSinPerder() {
  try {
    const legadoQueda = !!(window.Docs.legado && window.Docs.legado());
    window.Docs.limpiarAlSalir({ conservarLegado: legadoQueda });
  } catch (e) {}
}

function AdminLogin({ onLogin, lang, setLang }) {
  const L = LOGIN_T[lang === "en" ? "en" : "es"];
  const [correo, setCorreo] = useS("");
  const [pass, setPass] = useS("");
  const [show, setShow] = useS(false);
  const [err, setErr] = useS(false);
  const [busy, setBusy] = useS(false);
  const [needPass, setNeedPass] = useS(null);
  /* El no se ve antes de leerlo (hub ds/movimiento.md, regla 4): el campo malo se sacude y queda en rojo hasta que vuelvas
     a escribir; el texto del error va debajo. Una falla de red no sacude: el campo no está mal. */
  const rCorreo = useR(null), rPass = useR(null);
  const sacudir = (...rs) => { if (window.SAMov) rs.forEach((r) => window.SAMov.sacudir(r.current)); };

  const enter = (perfil) => onLogin(perfil);
  /* Sesión única desde el Hub: si hay sesión firmada (hub.spacioam.com/js/sa-sesion.js) y es válida, entra directo. */
  const [sso, setSso] = useS(() => !!(window.SASesion && window.SASesion.leer()));
  React.useEffect(() => {
    if (!sso) return;
    // Entrada instantánea con el perfil de la sesión; la firma se comprueba en segundo plano.
    const r = window.SASesion.perfilRapido && window.SASesion.perfilRapido();
    if (r && r.email) {
      enter(perfilDe(r, String(r.email).toLowerCase()));
      window.SASesion.confirmar("", () => { try { localStorage.removeItem("spacio_admin_sesion_v1"); localStorage.removeItem("sa_session"); sessionStorage.removeItem("spacio_admin_user"); } catch (e) {} limpiarSinPerder(); location.reload(); });
      return;
    }
    let vivo = true;
    window.SASesion.verificar().then((p) => {
      if (!vivo) return;
      if (p && p.email) enter(perfilDe(p, String(p.email).toLowerCase()));
      else setSso(false);
    });
    return () => { vivo = false; };
  }, []);
  const perfilDe = (p, fallback) => ({
    name: (p && p.name) || fallback.split("@")[0].replace(/[._]/g, " ").toUpperCase(),
    email: (p && p.email) || fallback,
    rol: (window.SAAuth && p && window.SAAuth.roleFor(p, "contratos")) || "Administración",
    avatar: p && p.photo,
  });

  const submit = (e) => {
    e.preventDefault();
    setErr(false);
    const c = correo.trim().toLowerCase();
    if (!c || pass.length < 4) { setErr(true); sacudir(...(!c ? [rCorreo] : []), ...(pass.length < 4 ? [rPass] : [])); return; }
    setBusy(true);
    /* Antes, si el login fallaba (contraseña incorrecta, usuario inexistente o sin conexión) se entraba igual
       con un perfil local: cualquier correo con cualquier contraseña abría el panel. Ahora un fallo es un error. */
    const falla = (red) => { setErr(true); setBusy(false); if (red !== true) sacudir(rCorreo, rPass); };
    if (!window.SAAuth) { falla(true); return; }
    window.SAAuth.login(c, pass).then((r) => {
      if (r && r.ok && r.profile) { setBusy(false); enter(perfilDe(r.profile, c)); }
      else if (r && r.error === "needs_password" && r.profile) { setNeedPass(r.profile); setPass(""); setBusy(false); }
      else falla();
    }).catch(() => falla(true));
  };

  const createPass = (e) => {
    e.preventDefault();
    if (!pass || pass.length < 6) { setErr(true); sacudir(rPass); return; }
    setBusy(true);
    window.SAAuth.setInitialPassword(correo.trim().toLowerCase(), pass).then((r) => {
      if (r && r.ok) enter(perfilDe(r.profile, correo.trim().toLowerCase()));
      else { setErr(true); setBusy(false); }
    }).catch(() => { setErr(true); setBusy(false); });
  };

  if (sso) return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "var(--sans, Montserrat, sans-serif)", fontSize: 11, letterSpacing: "0.28em", textTransform: "uppercase", color: "var(--fg-muted, #938B8A)" }}>Spacio AM</div>
  );
  return (
    <div className="sa-login">
      <aside className="sa-login-aside">
        <img className="sa-login-brush" src="assets/brushstroke.svg" alt="" aria-hidden="true" />
        <div style={{ position: "relative", zIndex: 2 }}>
          <img className="sa-login-stamp" src="assets/brand/logo-stamp.png" alt="Spacio AM" />
        </div>
        <div style={{ position: "relative", zIndex: 2, maxWidth: 460 }}>
          <Star size={20} color="#E9826A" />
          <p className="sa-login-quote">“{L.quote}”</p>
          <div style={{ width: 38, height: 1, background: "var(--ink)", margin: "26px 0 14px" }} />
          <div className="sa-eyebrow">{L.aside}</div>
        </div>
        <div className="sa-login-help">{L.help}</div>
      </aside>

      <main className="sa-login-main">
        <div className="sa-login-lang">
          <PanelSeg size="sm" value={lang === "en" ? "en" : "es"} onChange={setLang}
            options={[{ value: "es", label: "ES" }, { value: "en", label: "EN" }]} />
        </div>

        <form className="sa-login-form" onSubmit={needPass ? createPass : submit}>
          <div className="sa-login-mark"><img src="assets/brand/logo-wordmark.png" alt="Spacio AM" /></div>
          <div>
            <div className="sa-eyebrow">{L.eyebrow}</div>
            <h1 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: 38, letterSpacing: "-0.01em", lineHeight: 1.08, color: "var(--ink)", margin: "14px 0 0" }}>
              {L.welcome}
            </h1>
            <p className="sa-login-sub">{L.sub}</p>
          </div>

          {needPass && <div className="sa-login-note">{L.first}</div>}

          <label className="sa-field">
            <span>{L.user}</span>
            <input ref={rCorreo} value={correo} onChange={(e) => { setCorreo(e.target.value); setErr(false); }}
              placeholder={L.user_ph} autoCapitalize="none" autoCorrect="off" autoFocus />
          </label>
          <label className="sa-field">
            <span>{needPass ? L.newpass : L.pass}</span>
            <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <input ref={rPass} value={pass} type={show ? "text" : "password"} placeholder={L.pass_ph}
                onChange={(e) => { setPass(e.target.value); setErr(false); }} style={{ paddingRight: 46 }} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={L.pass}
                style={{ position: "absolute", right: 12, background: "transparent", border: "none", cursor: "pointer", color: "var(--fg-muted)", display: "flex", padding: 4 }}>
                <Ico name={show ? "eyeOff" : "eye"} size={18} />
              </button>
            </div>
          </label>

          {err && <div className="sa-login-err"><Ico name="info" size={15} /> {L.err}</div>}

          <div className="sa-login-forgot">{L.forgot}</div>

          <button className="sa-login-cta" type="submit" disabled={busy}>
            {busy ? <span className="sa-spin" /> : <><Ico name="lock" size={15} stroke="var(--alabaster)" />{needPass ? L.create : L.enter}</>}
          </button>
        </form>
      </main>
    </div>
  );
}

/* ─── Top bar ─────────────────────────────────────────────── */
function AdminTopBar({ user, lang, setLang, notiTotal, onNotiOpen, onAccount, onSetup, onLogout }) {
  const [menu, setMenu] = useS(false);
  const ref = useR(null);
  const T = (k) => window.SpacioT.t(lang, k);
  useE(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setMenu(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const initials = (user.name || "SA").split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <header className="sa-topbar">
      <div className="sa-topbar-inner">
        <div className="sa-brand-group">
          <a className="sa-brand" href="#" onClick={(e) => e.preventDefault()} aria-label="Spacio AM">
            <img className="sa-brand-logo" src="assets/brand/logo-header.png" alt="Spacio AM" />
          </a>
          {notiTotal > 0 && (
            <>
              <span aria-hidden="true" className="sa-brand-divider" />
              <NotiBell total={notiTotal} onOpen={onNotiOpen} />
            </>
          )}
        </div>
        <div className="sa-topbar-right">
          <div ref={ref} style={{ position: "relative" }}>
            <button className="sa-avatar" onClick={() => setMenu((m) => !m)} aria-label={T("nav_account")}
              style={user.avatar ? { padding: 0, overflow: "hidden" } : undefined}>
              {user.avatar
                ? <img src={user.avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                : initials}
            </button>
            {menu && (
              <div className="sa-menu">
                <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--warm-grey)" }}>
                  <div style={{ fontFamily: "var(--serif)", fontSize: 18, color: "var(--ink)", lineHeight: 1.1 }}>{user.name}</div>
                  <div style={{ fontSize: 11, letterSpacing: ".06em", color: "var(--fg-muted)", marginTop: 3 }}>{user.email}</div>
                </div>
                <button className="sa-menu-item" onClick={() => { setMenu(false); onAccount(); }}>
                  <Ico name="user" size={16} stroke="var(--fg-muted)" /> {T("nav_account")}
                </button>
                <button className="sa-menu-item" onClick={() => { setMenu(false); onSetup(); }}>
                  <Ico name="grid" size={16} stroke="var(--fg-muted)" /> {T("nav_setup")}
                </button>
                <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--warm-grey)", borderBottom: "1px solid var(--warm-grey)" }}>
                  <span style={{ fontSize: 10.5, letterSpacing: ".2em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{T("language_label")}</span>
                  <div className="sa-seg">
                    <button className={lang === "es" ? "on" : ""} onClick={() => setLang("es")}>ES</button>
                    <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>EN</button>
                  </div>
                </div>
                <button className="sa-menu-item" onClick={onLogout}>
                  <Ico name="logout" size={16} stroke="var(--fg-muted)" /> {T("logout")}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ─── Listado de documentos ───────────────────────────────── */
function DocsTable({ docs, onOpen, onDuplicar, lang, cargando }) {
  const F = window.Docs;
  const T = (k) => window.SpacioT.t(lang, k);
  /* Rápido de sentir (hub ds/velocidad.md, regla 2): mientras llega la hoja, las filas en gris;
     «no hay documentos» solo cuando ya se sabe. */
  if (!docs.length && cargando) return <div className="sa-esq" aria-label="Cargando documentos"><i className="c" /><i className="c" /><i className="c" /><i className="c" /></div>;
  if (!docs.length) return <div className="sa-table-wrap"><div className="sa-empty">{T("empty_docs")}</div></div>;
  return (
    <div className="sa-table-wrap">
      <div className="sa-table-scroll">
        <table className="sa-table">
          <thead>
            <tr>
              <th>{T("th_folio")}</th><th>{T("th_doc")}</th><th>{T("th_signer")}</th><th>{T("th_sent")}</th><th>{T("th_signs")}</th><th>{T("th_state")}</th>{onDuplicar && <th aria-label="Acciones"></th>}
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => {
              const est = F.ESTADOS[d.estado] || F.ESTADOS.borrador;
              const fs = d.firmantes || [];
              const solo = F.soloFirmante(d);
              const total = fs.length + (solo ? 0 : 1);
              const firmas = fs.filter((f) => f.firma).length + (!solo && d.firmaSpacio ? 1 : 0);
              return (
                <tr key={d.id} onClick={() => onOpen(d)}>
                  <td className="sa-folio">{d.folio}</td>
                  <td>
                    <span className="sa-td-doc">{F.titulo(d)}</span>
                    <span className="sa-td-meta">{window.SpacioT.categoria(lang, d.categoria)}{d.propiedad ? " · " + d.propiedad : ""}</span>
                  </td>
                  <td>
                    <span>{fs.map((f) => f.nombre).join(" · ") || d.firmanteNombre}</span>
                    <span className="sa-td-meta">{fs.map((f) => f.email).join(" · ") || d.firmanteEmail}</span>
                  </td>
                  <td className="sa-num">{F.fmtDate(d.enviado)}<span className="sa-td-meta">{F.relative(d.enviado)}</span></td>
                  <td className="sa-num">{firmas} de {total}</td>
                  <td>
                    <span className={"sa-badge " + est.cls}><i />{window.SpacioT.estado(lang, d.estado)}</span>
                    {d.correoFirma && (d.correoFirma.fallidos || []).length ? <span className="sa-td-meta sa-sin-correo">Correo no entregado</span> : null}
                    {d.estado === "programado" && d.programado ? <span className="sa-td-meta">{d.programado.error ? "No se programó: usa Enviar ahora" : "Sale " + window.SpacioSync.GT.etiqueta(d.programado.sendAt)}</span> : null}
                  </td>
                  {onDuplicar && (
                    <td className="sa-td-act">
                      <button className="sa-btn ghost sm sa-tip" data-tip="Abre el generador con los datos de este documento."
                        onClick={(e) => { e.stopPropagation(); onDuplicar(d); }}>Duplicar</button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Detalle del documento ───────────────────────────────── */
function DocDetail({ doc, onClose, onChange, onSign, onToast, onDuplicar, lang, perms, staff, user }) {
  const T = (k) => window.SpacioT.t(lang, k);
  /* Gestionar el registro (reenviar, cancelar, anular, eliminar) exige
     el permiso "admin"; el firmante solo lee y descarga su copia. */
  const gestion = !!(perms && perms.admin);
  /* Quien firma por Spacio AM: el administrador principal o quien tenga
     el permiso de firmar. La contrafirma ya no es automática. */
  const puedeFirmarSpacio = !!(perms && (perms.admin || perms.firmar));
  const [firmaSpacio, setFirmaSpacio] = useS(false);
  const F = window.Docs;
  const [busy, setBusy] = useS("");
  /* Enlace corto de firma (Hub #488 T4): se pide al abrir el documento, así «Copiar enlace» copia
     docs.spacioam.com/<código> en el mismo toque (Safari no deja copiar después de esperar). Si no llega, el largo. */
  const [corto, setCorto] = useS({ id: "", url: "" });
  useE(() => {
    if (!doc || !staff || !window.SpacioSync) return;
    let vivo = true;
    window.SpacioSync.post({ action: "acortar", url: signLink(doc) }, 15000)
      .then((r) => { if (vivo && r && r.ok && r.corto) setCorto({ id: doc.id, url: r.corto }); });
    return () => { vivo = false; };
  }, [doc && doc.id, staff]);
  if (!doc) return null;
  const est = F.ESTADOS[doc.estado] || F.ESTADOS.borrador;
  const cerrado = doc.estado === "cancelado" || doc.estado === "anulado";
  /* El servidor manda: cada acción espera su confirmación. Si no llega,
     nada cambia y se dice. */
  const S = window.SpacioSync;
  const act = async (promesa, msg) => {
    setBusy("Guardando…");
    let r; try { r = await promesa; } catch (e) { r = { ok: false, error: String(e) }; }
    setBusy("");
    if (r && r.ok) { onChange(r.doc); if (msg) onToast(msg); }
    else onToast("No se guardó (" + S.motivo(r) + "). Intenta de nuevo.");
    return r;
  };
  /* Reenviar/Reactivar tiene que volver a mandar el correo de firma, no solo
     anotarlo en el historial. Mismo enlace, misma plantilla. */
  /* El envío quedó guardado pero el correo no salió: se avisa arriba del
     detalle, no enterrado en el historial. */
  const sinCorreo = doc.correoFirma && (doc.correoFirma.fallidos || []).length ? doc.correoFirma.fallidos : null;
  /* Los documentos de firma única (adelanto, goce de vacaciones) no llevan
     contrafirma de Spacio AM: ni se pide ni se cuenta. */
  const soloFirma = F.soloFirmante(doc);
  /* Programado → sale ya: se cancela en el servidor y se manda como un envío normal. */
  const enviarAhora = async () => {
    const S = window.SpacioSync;
    setBusy("Enviando…");
    try { await S.cancelarProgramado(doc.id); } catch (e) {}
    const envios = [];
    for (const f of (doc.firmantes || [])) {
      let r;
      try { r = await S.correo("solicitudFirma", doc, { to: f.email, nombre: f.nombre, mensaje: doc.mensaje || "" }); } catch (e) { r = { ok: false, error: String(e) }; }
      envios.push({ email: f.email, ok: !!(r && r.ok), error: (r && r.error) || "" });
    }
    const enviados = envios.filter((x) => x.ok).map((x) => x.email), fallidos = envios.filter((x) => !x.ok).map((x) => x.email);
    const ts = new Date().toISOString();
    const r = await F.cambiar(doc.id, (dd) => {
      dd.estado = "enviado"; dd.enviado = ts;
      dd.programado = Object.assign({}, dd.programado, { adelantado: ts });
      dd.correoFirma = { ts: ts, enviados: enviados, fallidos: fallidos, error: (envios.find((x) => !x.ok) || {}).error || "" };
      return F.log(dd, fallidos.length ? "El correo de firma NO salió para " + fallidos.join(", ") + ". Usa Reenviar." : "Envío adelantado: correo de firma enviado a " + enviados.join(", ") + ".");
    });
    if (r && r.ok) onChange(r.doc);
    setBusy("");
    onToast(fallidos.length ? "El correo NO salió para " + fallidos.join(", ") + "." : "Correo de firma enviado a " + enviados.join(", ") + ".");
  };
  const cancelarProgramado = async () => {
    if (!confirm("¿Cancelar el envío programado? El documento queda en el registro como cancelado.")) return;
    setBusy("Cancelando…");
    let r; try { r = await window.SpacioSync.cancelarProgramado(doc.id); } catch (e) { r = { ok: false }; }
    const c = await F.cancel(doc.id, "Envío programado cancelado antes de salir");
    if (c && c.ok) onChange(c.doc);
    setBusy("");
    onToast(!(c && c.ok) ? "No se guardó la cancelación (" + S.motivo(c) + "). Intenta de nuevo."
      : r && r.ok ? "Envío programado cancelado." : "Cancelado en el registro, pero el servidor no confirmó el correo programado. Revisa la hoja PROGRAMADOS.");
  };
  const reenviar = async () => {
    setBusy("Enviando…");
    const r = await F.resend(doc.id);
    if (!(r && r.ok)) { setBusy(""); onToast("No se reenvió (" + S.motivo(r) + "). Intenta de nuevo."); return; }
    const d = r.doc;
    onChange(d);
    let c; try { c = await S.correo("solicitudFirma", d); } catch (e) { c = { ok: false, error: String(e) }; }
    const to = (d.firmantes || []).map((f) => f.email);
    const r2 = await F.cambiar(d.id, (dd) => {
      dd.correoFirma = { ts: new Date().toISOString(), enviados: c && c.ok ? to : [], fallidos: c && c.ok ? [] : to, error: (c && (c.error || c.reason)) || "" };
      return dd;
    });
    if (r2 && r2.ok) onChange(r2.doc);
    setBusy("");
    onToast(c && c.ok ? "Correo reenviado a " + (to.join(", ") || d.firmanteEmail) + "."
                      : "Se anotó el reenvío, pero el correo no salió: revisa el Web App en Setup.");
  };

  return (
    <div className="sa-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sa-modal">
        <div className="sa-modal-head">
          <div>
            <div className="sa-eyebrow">{doc.folio} · {window.SpacioT.categoria(lang, doc.categoria)}</div>
            <window.TituloEditable doc={doc} puede={gestion || !!(perms && perms.generar)}
              onGuardar={(n) => act(F.rename(doc.id, n), "Nombre actualizado.")} />
            <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className={"sa-badge " + est.cls}><i />{window.SpacioT.estado(lang, doc.estado)}</span>
              {!cerrado && !doc.firmaSpacio && !soloFirma && <span className="sa-badge pendiente"><i />Falta la firma de Spacio AM</span>}
            </div>
          </div>
          <button className="sa-x" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <div className="sa-modal-body">
          {doc.estado === "programado" && (
            <window.AvisoProgramado doc={doc} gestion={gestion} busy={busy} onEnviarAhora={enviarAhora} onCancelar={cancelarProgramado} />
          )}
          {sinCorreo && (
            <div className="sa-aviso-correo">
              <b>El correo de firma no salió</b>
              <span>Este documento quedó guardado en el registro, pero el correo no llegó a {sinCorreo.join(", ")}. Usa <b>Reenviar</b> para mandarlo de nuevo con el mismo enlace.</span>
            </div>
          )}
          <div className="sa-rows">
            {(doc.firmantes || []).map((f, i) => (
              <div className="sa-row" key={f.id}>
                <span className="sa-row-k">Firmante {(doc.firmantes || []).length > 1 ? i + 1 : ""}</span>
                <span className="sa-row-v">{f.nombre}<br />{f.email}<br />
                  <span style={{ fontSize: 11, color: "var(--fg-muted)" }}>{f.firma ? "Firmado " + F.fmtDateTime(f.firma.ts) : "Pendiente de firma"}</span>
                </span>
              </div>
            ))}
            {!soloFirma && <div className="sa-row"><span className="sa-row-k">Por Spacio AM</span><span className="sa-row-v">{doc.contraparteNombre}<br />{doc.contraparteEmail}</span></div>}
            <div className="sa-row"><span className="sa-row-k">{doc.estado === "programado" ? "Sale" : "Enviado"}</span><span className="sa-row-v">{doc.estado === "programado" ? (doc.programado && doc.programado.error ? "No se programó: usa Enviar ahora" : window.SpacioSync.GT.etiqueta(doc.enviado) + " (Guatemala)") : F.fmtDateTime(doc.enviado)}</span></div>
            {(doc.categoria === "Co-hosting" || String(doc.tipo || "").indexOf("cohosting") === 0) && (
              <div className="sa-row sa-row-prop">
                <span className="sa-row-k">Propiedad</span>
                <span className="sa-row-v">
                  {gestion || (perms && perms.generar)
                    ? <window.PropiedadPicker value={doc.propiedadId}
                        onChange={(p) => act(F.setPropiedad(doc.id, p), p ? "Vinculado a " + p.name + "." : "Vínculo quitado.")} />
                    : (doc.propiedad || "Sin propiedad vinculada")}
                </span>
              </div>
            )}
            {doc.certificado && <div className="sa-row"><span className="sa-row-k">Certificado</span><span className="sa-row-v">{doc.certificado}</span></div>}
            <div className="sa-row"><span className="sa-row-k">Archivo</span><span className="sa-row-v">{window.SpacioSync.fileName(doc)}<br />
              <span style={{ fontSize: 11, color: "var(--fg-muted)" }}>{window.SpacioSync.drivePath(doc).slice(0, 4).join(" / ")}</span></span></div>
            {doc.motivo && <div className="sa-row"><span className="sa-row-k">Motivo</span><span className="sa-row-v">{doc.motivo}</span></div>}
          </div>

          <div>
            <div className="sa-eyebrow" style={{ marginBottom: 14 }}>Historial</div>
            <div className="sa-timeline">
              {(doc.historial || []).map((h, i) => (
                <div className="sa-tl" key={i}>
                  <div className={"sa-tl-dot" + (i < (doc.historial.length - 1) ? " done" : "")} />
                  <div><div className="sa-tl-t">{h.texto}</div><div className="sa-tl-d">{F.fmtDateTime(h.ts)}</div></div>
                </div>
              ))}
            </div>
          </div>

          <div className="sa-actions">
            <button className="sa-btn accent" onClick={() => onSign(doc, true)}>Ver documento</button>
            {puedeFirmarSpacio && !doc.firmaSpacio && !cerrado && !soloFirma && (
              <button className="sa-btn accent sa-tip" data-tip="Firma este documento por parte de Spacio AM. Puedes hacerlo antes o después de la otra parte." onClick={() => setFirmaSpacio(true)}>
                Firmar por Spacio AM
              </button>
            )}
            {staff && !cerrado && doc.estado !== "firmado" && (
              <button className="sa-btn ghost" onClick={() => {
                navigator.clipboard.writeText(corto.id === doc.id && corto.url ? corto.url : signLink(doc)).then(
                  () => onToast("Enlace de firma copiado."), () => onToast("No se pudo copiar el enlace."));
              }}>Copiar enlace</button>
            )}
            {onDuplicar && (
              <button className="sa-btn ghost sa-tip" data-tip="Abre el generador con los datos de este documento." onClick={() => onDuplicar(doc)}>Duplicar</button>
            )}
            {doc.estado === "firmado" && (
              <button className="sa-btn dark" disabled={!!busy} onClick={() => downloadSignedPdf(doc, setBusy)}>
                {busy || "Copia firmada"}
              </button>
            )}
            {gestion && !cerrado && doc.estado !== "firmado" && doc.estado !== "programado" && (
              <button className="sa-btn ghost sa-tip" data-tip="Vuelve a enviar el correo con el mismo enlace de firma." disabled={!!busy} onClick={reenviar}>{busy || "Reenviar"}</button>
            )}
            {gestion && cerrado && (
              <button className="sa-btn ghost sa-tip" data-tip="Reabre el envío cancelado y manda de nuevo el correo de firma." disabled={!!busy} onClick={reenviar}>{busy || "Reactivar"}</button>
            )}
            {gestion && doc.estado !== "firmado" && doc.estado !== "programado" && !cerrado && (
              <button className="sa-btn danger sa-tip" data-tip="Invalida el enlace de firma. El documento queda en el registro y puedes reactivarlo y reenviarlo." onClick={() => {
                const m = prompt("Motivo de la cancelación (opcional):", "");
                if (m === null) return;
                if (doc.programado && window.SpacioSync) window.SpacioSync.cancelarProgramado(doc.id);
                act(F.cancel(doc.id, m), "Envío cancelado.");
              }}>Cancelar</button>
            )}
            {gestion && doc.estado !== "anulado" && (
              <button className="sa-btn danger sa-tip" data-tip="Deja el documento sin efecto de forma permanente. No se puede reactivar, pero queda en el registro como evidencia." onClick={() => {
                const m = prompt("Motivo para anular el documento (opcional):", "");
                if (m === null) return;
                act(F.voidDoc(doc.id, m), "Documento anulado.");
              }}>Anular</button>
            )}
            {gestion && (
              <button className="sa-btn danger sa-tip" data-tip="Borra la fila del registro: no queda rastro del documento. Úsalo solo para pruebas o capturas erróneas." onClick={() => {
                if (!confirm("¿Eliminar este documento del registro? No se puede deshacer.")) return;
                setBusy("Eliminando…");
                S.borrar(doc).then((r) => {
                  setBusy("");
                  if (r && r.ok) { F.remove(doc.id); onChange(null); onToast("Documento eliminado."); }
                  else onToast("No se eliminó (" + S.motivo(r) + "). Intenta de nuevo.");
                });
              }}>Eliminar</button>
            )}
          </div>
        </div>
      </div>
      {firmaSpacio && (
        <SpacioSignModal doc={doc} onClose={() => setFirmaSpacio(false)}
          onDone={(d) => { setFirmaSpacio(false); onChange(d); onToast(d.estado === "firmado" ? "Documento firmado por ambas partes." : "Firmado por Spacio AM. Falta la otra parte."); }} />
      )}
    </div>
  );
}

/* ─── Pestaña: documentos ─────────────────────────────────── */
/* Aviso: firmas registradas en un navegador que la hoja no confirmó.
   Antes esto era invisible y el panel mostraba el documento pendiente
   aunque la firma ya existiera. */
function SyncPendiente() {
  const S = window.SpacioSync;
  const [n, setN] = useS(() => (S && S.pendientes ? S.pendientes() : 0));
  const [busy, setBusy] = useS(false);
  useE(() => {
    if (!S || !S.pendientes) return;
    const t = setInterval(() => setN(S.pendientes()), 4000);
    return () => clearInterval(t);
  }, []);
  if (!n) return null;
  const reintentar = () => {
    setBusy(true);
    S.flush().then((r) => { setN(r ? r.pendientes : S.pendientes()); setBusy(false); });
  };
  return (
    <div className="sa-sync-pend">
      <span>
        {n === 1 ? "1 firma registrada en este dispositivo" : n + " firmas registradas en este dispositivo"} sin confirmar en el registro compartido.
      </span>
      <button className="sa-btn ghost" onClick={reintentar} disabled={busy}>{busy ? "Reintentando…" : "Reintentar"}</button>
    </div>
  );
}

/* Quién ve qué: a quien recibe una lista parcial se le dice, y al administrador principal, si hay permisos que solo
   están en este navegador (los de antes, o uno que no se pudo guardar), se le ofrece guardarlos para todos. */
function AvisoPermisos({ user, onToast }) {
  const P = window.SpacioPerms;
  const S = window.SpacioSync;
  const [busy, setBusy] = useS(false);
  if (!P.isOwner(user && user.email)) {
    return S.esParcial && S.esParcial() ? (
      <div className="sa-note" style={{ marginBottom: 18 }}>
        <span>Ves una parte de la lista: los documentos que creaste, los que llevan tu correo y los de tu trabajo en Epi o Mi. Si necesitas ver los demás, pídele el permiso al administrador principal.</span>
      </div>
    ) : null;
  }
  const faltan = P.pendientes ? P.pendientes() : [];
  if (!faltan.length) return null;
  const guardar = async () => {
    setBusy(true);
    const mal = await P.guardarPendientes();
    setBusy(false);
    onToast(mal ? "No se guardaron " + mal + " permisos. Intenta de nuevo." : "Permisos guardados. Ya valen en cualquier dispositivo.");
  };
  return (
    <div className="sa-note" style={{ marginBottom: 18, flexWrap: "wrap", alignItems: "center" }}>
      <span style={{ flex: 1, minWidth: 220 }}>Hay permisos que solo están en este navegador, así que todavía no valen: {faltan.join(", ")}. Revísalos en Setup y guárdalos.</span>
      <button className="sa-btn dark sm" disabled={busy} onClick={guardar}>{busy ? "Guardando…" : "Guardar para todos"}</button>
    </div>
  );
}

function DocsPanel({ onSign, onToast, onNuevo, onDuplicar, refreshKey, lang, user, perms, staff, cargando }) {
  const F = window.Docs;
  const T = (k) => window.SpacioT.t(lang, k);
  const P = window.SpacioPerms;
  const [q, setQ] = useS("");
  const [estado, setEstado] = useS("todos");
  const [cat, setCat] = useS("todas");
  const [sel, setSel] = useS(null);
  const [tick, setTick] = useS(0);
  /* La foto solo sirve para ver la lista: para abrir o duplicar se pide el
     documento completo al servidor (nada se decide con la foto). */
  const [abriendo, setAbriendo] = useS(null);
  const abrir = (d, fn) => {
    if (!d._foto) { fn(F.getCompleto(d.id) || d); return; }
    setAbriendo(d.id);
    window.SpacioSync.getDoc(d.id).then((r) => {
      setAbriendo(null);
      if (r && r.ok) fn(r.doc);
      else onToast("No se pudo abrir el documento (" + window.SpacioSync.motivo(r) + ").");
    });
  };
  const copia = F.esCopia && F.esCopia();
  useE(() => { const f = () => setTick((t) => t + 1); window.addEventListener("sa-perms", f); return () => window.removeEventListener("sa-perms", f); }, []);
  const docs = useM(() => {
    const todos = F.all();
    if (staff) return todos;
    const mio = P.norm(user && user.email);
    return todos.filter((d) =>
      P.norm(d.creadoPor) === mio ||
      P.norm(d.firmanteEmail) === mio ||
      (d.firmantes || []).some((f) => P.norm(f.email) === mio) ||
      P.norm(d.contraparteEmail) === mio);
  }, [tick, refreshKey, staff]);

  const filtered = docs.filter((d) => {
    if (estado !== "todos" && d.estado !== estado) return false;
    if (cat !== "todas" && d.categoria !== cat) return false;
    if (q.trim()) {
      const s = (d.firmanteNombre + " " + d.firmanteEmail + " " + d.folio + " " + d.tipoLabel + " " + (d.nombre || "") + " " + (d.propiedad || "")).toLowerCase();
      if (s.indexOf(q.trim().toLowerCase()) < 0) return false;
    }
    return true;
  });
  const kpis = [
    [T("kpi_docs"), docs.length],
    [T("kpi_pending"), docs.filter((d) => d.estado === "enviado" || d.estado === "visto" || d.estado === "parcial").length],
    [T("kpi_signed"), docs.filter((d) => d.estado === "firmado").length],
    [T("kpi_void"), docs.filter((d) => d.estado === "cancelado" || d.estado === "anulado").length],
  ];

  return (
    <div className="sa-wrap">
      <div className="sa-pagehead">
        <div>
          <div className="sa-eyebrow">{staff ? T("admin") : "Mis documentos"}</div>
          <h1 className="sa-h1">{T("docs_title")}</h1>
          <p className="sa-sub">{staff ? T("docs_sub") : "Los documentos asociados a tu correo, con su estado y tu copia firmada cuando esté lista."}</p>
          {(copia || abriendo) && docs.length > 0 && <p className="sa-sub" style={{ marginTop: 6 }}>{abriendo ? "Abriendo…" : "actualizando…"}</p>}
        </div>
        {perms && perms.generar && <button className="sa-btn dark" onClick={onNuevo}>{T("new_doc")}</button>}
      </div>

      <div className="sa-kpis">
        {kpis.map((k) => (
          <div className="sa-kpi" key={k[0]}><div className="sa-kpi-lbl">{k[0]}</div><div className="sa-kpi-val">{k[1]}</div></div>
        ))}
      </div>

      <SyncPendiente />
      <AvisoPermisos user={user} onToast={onToast} />

      <div className="sa-filter-bar">
        <span className="sa-admin-badge">{T("filters")}</span>
        <div className="sa-search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("search_ph")} />
        </div>
        <div className="sa-select">
          <select value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="todos">{T("all_states")}</option>
            {Object.keys(F.ESTADOS).map((k) => <option key={k} value={k}>{window.SpacioT.estado(lang, k)}</option>)}
          </select>
        </div>
        <div className="sa-select">
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="todas">{T("all_cats")}</option>
            <option value="Servicios">{T("cat_servicios")}</option>
            <option value="Co-hosting">{T("cat_cohosting")}</option>
            <option value="Empleados">{T("cat_empleados")}</option>
            <option value="Cartas">{T("cat_cartas")}</option>
          </select>
        </div>
      </div>

      <DocsTable docs={filtered} onOpen={(d) => abrir(d, setSel)} onDuplicar={onDuplicar ? (d) => abrir(d, onDuplicar) : null} lang={lang} cargando={cargando && !q.trim() && estado === "todos" && cat === "todas"} />

      {sel && (
        <DocDetail doc={F.getCompleto(sel.id) || sel} lang={lang} perms={perms} staff={staff} user={user} onClose={() => setSel(null)} onSign={onSign} onToast={onToast}
          onDuplicar={onDuplicar ? (d) => { setSel(null); onDuplicar(d); } : null}
          onChange={(d) => { setSel(d); setTick((t) => t + 1); }} />
      )}
    </div>
  );
}

/* ─── Pestaña: correos ────────────────────────────────────── */
function MailPanel({ lang }) {
  const T = (k) => window.SpacioT.t(lang, k);
  const M = window.SpacioEmails;
  const F = window.Docs;
  const [sel, setSel] = useS("solicitudFirma");
  const doc = F.all().filter((x) => !x._foto)[0] || null;
  const d = doc ? {
    nombre: doc.firmanteNombre, correo: doc.firmanteEmail, documento: doc.tipoLabel, folio: doc.folio,
    contraparte: doc.contraparteNombre, certificado: doc.certificado || "SAM-FE-000128-A1F4",
    fechaFirmante: doc.firmaFirmante ? F.fmtDateTime(doc.firmaFirmante.ts) : "pendiente",
    fechaSpacio: doc.firmaSpacio ? F.fmtDateTime(doc.firmaSpacio.ts) : "pendiente",
    enviado: F.relative(doc.enviado), fecha: F.fmtDateTime(doc.enviado),
  } : {};
  const base = location.href.replace(/[^/]*$/, "");
  const built = M.build(sel, d, { base: base });
  const meta = M.META.filter((m) => m.id === sel)[0];

  return (
    <div className="sa-wrap">
      <div className="sa-pagehead">
        <div>
          <div className="sa-eyebrow">{T("preview")}</div>
          <h1 className="sa-h1">{T("mail_title")}</h1>
          <p className="sa-sub">{doc ? T("mail_sub_doc") : T("mail_sub_demo")}</p>
        </div>
      </div>
      <div className="sa-preview-grid">
        <div className="sa-preview-list">
          {M.META.map((m) => (
            <button key={m.id} className={"sa-preview-item" + (m.id === sel ? " on" : "")} onClick={() => setSel(m.id)}>
              <b>{m.label}</b><span>{m.recipient}</span>
            </button>
          ))}
        </div>
        <div>
          <div className="sa-mail-meta">
            <span className="sa-chip">{T("mail_from")} <b>{M.FROM_NAME} &lt;{M.FROM_EMAIL}&gt;</b></span>
            <span className="sa-chip">{T("mail_to")} <b>{meta.recipient}</b></span>
            <span className="sa-chip">{T("mail_trigger")} <b>{meta.trigger}</b></span>
            <span className="sa-chip">{T("mail_goal")} <b>{meta.goal}</b></span>
          </div>
          <div className="sa-mail-frame">
            <iframe title={meta.label} srcDoc={built.html} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Pestaña: vista previa del proceso de firma ──────────── */
function SignPreviewPanel({ onSign, lang }) {
  const T = (k) => window.SpacioT.t(lang, k);
  const F = window.Docs;
  const [paso, setPaso] = useS(1);
  const completos = F.all().filter((d) => !d._foto);
  const pendiente = completos.filter((d) => d.estado === "enviado" || d.estado === "visto" || d.estado === "parcial")[0];
  const real = pendiente || completos[0];
  /* La vista previa trabaja siempre sobre una copia en memoria (nada se
     guarda). Solo cuando el documento real ya está firmado, el paso 3
     muestra el real para que el certificado y la descarga sean veraces. */
  const usarReal = !!real && real.estado === "firmado" && paso === 3;
  const doc = !real ? null : (usarReal ? real : (real.estado === "firmado" ? Object.assign({}, real, {
    estado: "enviado", certificado: null, firmaSpacio: null,
    firmantes: (real.firmantes || []).map((f) => Object.assign({}, f, { firma: null })),
  }) : real));
  return (
    <div className="sa-wrap">
      <div className="sa-pagehead">
        <div>
          <div className="sa-eyebrow">{T("preview")}</div>
          <h1 className="sa-h1">{T("sign_title")}</h1>
          <p className="sa-sub">{T("sign_sub")}</p>
        </div>
        {real && <button className="sa-btn dark" onClick={() => onSign(real)}>{T("sign_full")}</button>}
      </div>
      {doc ? (
        <div className="sa-card" style={{ overflow: "hidden" }}>
          <SignExperience key={doc.id + "-" + (usarReal ? "real" : "demo")} doc={doc} stepOverride={paso}
            onStepChange={setPaso} preview onUpdate={() => {}} />
        </div>
      ) : (
        <div className="sa-table-wrap"><div className="sa-empty">{T("sign_empty")}</div></div>
      )}
    </div>
  );
}

/* ─── Pestaña: base de datos y archivo ───────────────────── */
function DBPanel({ onToast, lang }) {
  const T = (k) => window.SpacioT.t(lang, k);
  const S = window.SpacioSync;
  const F = window.Docs;
  const docs = F.all().filter((d) => !d._foto);
  const [hoja, setHoja] = useS(0);
  const [ep, setEp] = useS(S.endpoint());
  const H = S.HOJAS[hoja];
  const t = S.tabla(H, docs);

  return (
    <div className="sa-wrap">
      <div className="sa-pagehead">
        <div>
          <div className="sa-eyebrow">{T("registry")}</div>
          <h1 className="sa-h1">{T("db_title")}</h1>
          <p className="sa-sub">{T("db_sub")}</p>
        </div>
        <div className="sa-actions">
          <a className="sa-btn ghost" href={S.SHEET_URL} target="_blank" rel="noreferrer">{T("db_open_sheet")}</a>
          <a className="sa-btn ghost" href={S.FOLDER_URL} target="_blank" rel="noreferrer">{T("db_open_folder")}</a>
        </div>
      </div>

      <div className="sign-tabs" style={{ marginBottom: 18 }}>
        {S.HOJAS.map((h, i) => (
          <button key={h.nombre} className={hoja === i ? "on" : ""} onClick={() => setHoja(i)}>{h.nombre}</button>
        ))}
      </div>

      <div className="sa-card" style={{ padding: "20px 22px", marginBottom: 18 }}>
        <div className="sa-eyebrow" style={{ marginBottom: 12 }}>{T("db_cols")} {H.nombre}</div>
        <p style={{ fontSize: 12.5, letterSpacing: ".03em", color: "var(--fg-muted)", margin: "0 0 16px" }}>{H.nota}</p>
        <div className="db-cols">
          {H.cols.map((c) => (
            <div className="db-col" key={c[0]}>
              <b>{c[0]}</b>
              <span className="db-ej">{c[1] || "—"}</span>
              <span className="db-desc">{c[2]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="sa-pagehead" style={{ marginBottom: 12 }}>
        <div className="sa-eyebrow">{T("db_rows")} · {t.body.length}</div>
        <div className="sa-actions">
          <button className="sa-btn ghost sm" onClick={() => {
            navigator.clipboard.writeText(S.toTSV(H, docs)).then(() => onToast("Filas copiadas: pégalas en la hoja."), () => onToast("No se pudo copiar."));
          }}>{T("db_copy")}</button>
          <button className="sa-btn ghost sm" onClick={() => { S.download(H, docs); onToast("CSV descargado."); }}>{T("db_csv")}</button>
        </div>
      </div>

      <div className="sa-table-wrap">
        <div className="sa-table-scroll">
          <table className="sa-table">
            <thead><tr>{t.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {t.body.length ? t.body.map((r, i) => (
                <tr key={i} style={{ cursor: "default" }}>{r.map((v, j) => <td key={j}>{v || "—"}</td>)}</tr>
              )) : <tr><td colSpan={t.head.length}><div className="sa-empty">{T("db_empty")}</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="sa-card" style={{ padding: "20px 22px", marginTop: 18 }}>
        <div className="sa-eyebrow" style={{ marginBottom: 12 }}>{T("db_auto")}</div>
        <p style={{ fontSize: 12.5, lineHeight: 1.7, letterSpacing: ".03em", color: "var(--fg-muted)", margin: "0 0 16px" }}>{T("db_auto_note")}</p>
        <label className="sa-field">
          <span>{T("db_url")}</span>
          <input value={ep} placeholder="https://script.google.com/macros/s/…/exec" onChange={(e) => setEp(e.target.value)} />
        </label>
        <div className="sa-actions" style={{ marginTop: 14 }}>
          <button className="sa-btn dark sm" onClick={() => { S.setEndpoint(ep.trim()); onToast(ep.trim() ? "Endpoint guardado." : "Endpoint borrado."); }}>{T("save")}</button>
          <span className="sa-chip">{T("db_state")} <b>{S.endpoint() ? T("connected") : T("not_connected")}</b></span>
        </div>
      </div>
    </div>
  );
}

/* Enlace personal de firma (funciona sin usuario). */
function signLink(doc) {
  return location.origin + location.pathname + "?firmar=" + doc.id;
}

/* ─── Shell ───────────────────────────────────────────────── */
const SESION_KEY = "spacio_admin_sesion_v1";
const SESION_DIAS = 180;

/* ─── Menú compartido de Spacio AM (botón «roca») ─────────────
   Es el mismo menú del Hub, Epi y The Gentle Stoic Parent: se carga desde
   hub.spacioam.com/js/sa-nav.js, así cada mejora (y la navegación con el
   anillo) llega sola. Solo se carga para el equipo con sesión iniciada:
   nunca en el login ni en el enlace público de firma (?firmar=) que abren
   los clientes. Después de sa-nav.js se carga alma-voz.js (Alma por voz al
   deslizar el botón hacia el centro); si falla, el menú funciona igual.
   Si sa-nav.js no carga, se queda la barra de pestañas propia de Docs. */
const SANAV_HUB = "https://hub.spacioam.com/js/";
let sanavCarga = null;
function cargarMenuCompartido() {
  if (window.SANav) return Promise.resolve(true);
  if (!sanavCarga) {
    const ld = (src) => new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = src; s.async = false; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
    sanavCarga = ld(SANAV_HUB + "sa-nav.js")
      .then(() => ld(SANAV_HUB + "alma-voz.js").catch(() => {}))
      .then(() => !!window.SANav)
      .catch(() => { sanavCarga = null; return false; });
  }
  return sanavCarga;
}
/* Con sesión guardada (y fuera del enlace de firma) se adelanta la descarga
   mientras React arranca. */
(function () {
  try {
    if (new URLSearchParams(location.search).get("firmar")) return;
    if (localStorage.getItem(SESION_KEY) || sessionStorage.getItem("spacio_admin_user")) cargarMenuCompartido();
  } catch (e) {}
})();

/* Monta el menú con las pantallas de Docs: «Documentos» va al botón central
   y el resto a la barra. Se actualiza en cada render (pantalla actual,
   idioma, permisos) y se esconde al desmontarse (cerrar sesión, firmar). */
const SANAV_ICONOS = { nuevo: "edit", correos: "chat", firma: "check", cuenta: "user" };
function MenuCompartido({ tab, tabs, lang, onNavigate, onFallo }) {
  const T = (k) => window.SpacioT.t(lang, k);
  const navRef = useR(onNavigate); navRef.current = onNavigate;
  const montado = useR(false);
  useE(() => {
    const N = window.SANav;
    if (!N) return;
    const items = tabs.filter((t) => t.id !== "docs")
      .map((t) => ({ k: t.id, l: t.label, icon: SANAV_ICONOS[t.id] || "doc" }))
      .concat([{ k: "cuenta", l: T("nav_account"), icon: "user" }]);
    const c = {
      app: "docs", home: { k: "docs", l: T("nav_docs") }, items, current: tab, hidden: false,
      apps: null,                        /* apps permitidas: las lee de la sesión compartida */
      alma: window.SAAlmaVoz || null,    /* deslizar el botón hacia el centro: Alma por voz (alma-voz.js) */
      onNavigate: (k) => navRef.current(k),
    };
    try {
      if (!montado.current) { montado.current = true; N.mount(c); } else N.update(c);
    } catch (e) { onFallo && onFallo(); }
  });
  useE(() => () => { try { if (window.SANav) window.SANav.hide(true); } catch (e) {} }, []);
  return null;
}

function AdminApp() {
  /* La sesión vive en localStorage (no en sessionStorage): sobrevive a
     cerrar la pestaña o el navegador. Dura 180 días y se renueva en cada
     visita, así que mientras entres de vez en cuando no vuelve a pedir login.
     Solo se borra con "Cerrar sesión". */
  const [user, setUser] = useS(() => {
    try {
      const raw = localStorage.getItem(SESION_KEY) || sessionStorage.getItem("spacio_admin_user");
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (v && v.user) return v.exp && v.exp < Date.now() ? null : v.user;
      return v; // formato anterior (sessionStorage): el usuario directo
    } catch (e) { return null; }
  });
  const [tab, setTab] = useS("docs");
  /* Documento que se abre en el generador como base (Duplicar). */
  const [baseGen, setBaseGen] = useS(null);
  const [signing, setSigning] = useS(null);
  const [toast, setToast] = useS("");
  const [refreshKey, setRefreshKey] = useS(0);
  const [publicKey, setPublicKey] = useS(0);
  const [sincronizado, setSincronizado] = useS(false);
  const firmarId = (function () { try { return new URLSearchParams(location.search).get("firmar"); } catch (e) { return null; } })();
  const [lang, setLang] = useS(() => { try { return localStorage.getItem("spacio_contratos_lang") || "es"; } catch (e) { return "es"; } });
  const [notiOpen, setNotiOpen] = useS(false);
  const [notiDismiss, setNotiDismiss] = useS(() => { try { return JSON.parse(localStorage.getItem("sam:contratosNotiDismiss") || "{}"); } catch (e) { return {}; } });
  const [notiSnooze, setNotiSnooze] = useS(() => { try { return JSON.parse(localStorage.getItem("sam:contratosNotiSnooze") || "{}"); } catch (e) { return {}; } });
  const T = (k) => window.SpacioT.t(lang, k);
  /* Menú compartido listo (sa-nav.js cargado). Mientras no, la barra de pestañas propia. */
  const [menuOk, setMenuOk] = useS(false);

  useE(() => { try { localStorage.setItem("spacio_contratos_lang", lang); } catch (e) {} }, [lang]);

  useE(() => {
    if (firmarId || !user || menuOk) return;
    let vivo = true;
    cargarMenuCompartido().then((ok) => { if (vivo && ok) setMenuOk(true); });
    return () => { vivo = false; };
  }, [user]);

  /* Registro compartido: al abrir se traen de la hoja los documentos
     generados en las dos apps (Grow y Docs), y se vuelve a traer cada vez
     que la pestaña recupera el foco. Sin esto, el panel solo veía lo que
     este navegador había creado. */
  /* Enlace de firma: solo se trae ESE documento, con límite de tiempo y
     reintento visible. Nunca se descarga el registro completo en el
     teléfono del firmante. */
  const [cargaFirma, setCargaFirma] = useS({ estado: "cargando", intento: 0 });
  useE(() => {
    if (!firmarId) return;
    const S = window.SpacioSync;
    if (!S || !S.endpoint()) { setSincronizado(true); return; }
    let vivo = true;
    setCargaFirma((c) => Object.assign({}, c, { estado: "cargando", lento: false }));
    const lento = setTimeout(() => { if (vivo) setCargaFirma((c) => Object.assign({}, c, { lento: true })); }, 8000);
    S.getDoc(firmarId).then((r) => {
      if (!vivo) return;
      clearTimeout(lento);
      if (r.ok) { setCargaFirma((c) => Object.assign({}, c, { estado: "listo" })); setSincronizado(true); setPublicKey((k) => k + 1); return; }
      if (r.noExiste) { setCargaFirma((c) => Object.assign({}, c, { estado: "listo" })); setSincronizado(true); return; }
      /* No hubo respuesta: se dice, con opción de reintentar. Si ya hay copia
         local, se usa. */
      if (window.Docs.getCompleto(firmarId)) { setCargaFirma((c) => Object.assign({}, c, { estado: "listo" })); setSincronizado(true); return; }
      setCargaFirma((c) => Object.assign({}, c, { estado: "error", error: r.error }));
    });
    /* La firma que quedó en la bandeja de salida de este teléfono se sube
       en segundo plano, sin bloquear la pantalla. */
    S.flush().then(() => {
      /* La copia vieja de este teléfono (contratos completos) se migra y se
         borra. En el teléfono del firmante suele ser solo su documento. */
      const L = window.Docs.legado && window.Docs.legado();
      if (L && L.length <= 5) return S.migrarLegado();
    }).catch(() => {});
    return () => { vivo = false; clearTimeout(lento); };
  }, [firmarId, cargaFirma.intento]);

  useE(() => {
    if (firmarId) return;
    const S = window.SpacioSync;
    if (!S || !S.endpoint()) { setSincronizado(true); return; }
    let vivo = true;
    const traer = () => S.flush().then(() => S.pull())
      .then(() => { if (!vivo) return; setSincronizado(true); setRefreshKey((k) => k + 1); setPublicKey((k) => k + 1); aligerar(); })
      .catch(() => { if (vivo) setSincronizado(true); });
    /* Documentos firmados antes de la compactación: se aligeran una sola
       vez, uno por uno, y se vuelven a escribir con verificación. La próxima
       vez que alguien abra su enlace ya llega el documento liviano. */
    let aligerando = false;
    const aligerar = async () => {
      if (aligerando || !window.docTieneFirmasPesadas || (S.esParcial && S.esParcial())) return;
      aligerando = true;
      const pesados = (window.Docs.all() || []).filter((d) => !d.demo && window.docTieneFirmasPesadas(d));
      for (const d of pesados) {
        if (!vivo) break;
        try {
          const liv = await window.compactDocSignatures(d);
          /* Éxito = el documento se redujo, no un umbral absoluto. Se guarda
             con la marca en ambos casos para no reprocesarlo cada vez. */
          const guardado = window.Docs.upsert(liv) || liv;
          if (JSON.stringify(liv).length < JSON.stringify(d).length) await S.push("actualizar", guardado);
        } catch (err) {}
      }
      aligerando = false;
    };
    traer();
    const alVolver = () => { if (document.visibilityState === "visible") traer(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { vivo = false; document.removeEventListener("visibilitychange", alVolver); };
  }, []);
  const persistNoti = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const dismissNoti = (n) => setNotiDismiss((p) => { const u = Object.assign({}, p, { [n.id]: 1 }); persistNoti("sam:contratosNotiDismiss", u); return u; });
  const snoozeNoti = (n) => setNotiSnooze((p) => { const u = Object.assign({}, p, { [n.id]: Date.now() + 86400000 }); persistNoti("sam:contratosNotiSnooze", u); return u; });

  /* La foto de la lista es por persona: se lee al instante con su correo. */
  if (user && !firmarId && window.Docs.setUsuario) window.Docs.setUsuario(user.email);
  /* Cerrar sesión: lo pendiente intenta subir; si queda algo, se avisa y se
     queda en el teléfono (solo las firmas, sin contratos) hasta que suba. */
  const [saliendo, setSaliendo] = useS(false);
  const cerrarSesion = async () => {
    const S = window.SpacioSync;
    setSaliendo(true);
    let r = { pendientes: 0 };
    try { r = await S.salir(); } catch (e) { limpiarSinPerder(); }
    setSaliendo(false);
    if (r && (r.pendientes || r.legado)) {
      const n = r.pendientes || 0;
      window.alert((n === 1 ? "Hay 1 firma de este teléfono que todavía no llega" : n > 1 ? "Hay " + n + " firmas de este teléfono que todavía no llegan" : "Hay firmas de antes en este teléfono que todavía no se confirman") +
        " al registro. Se quedan guardadas aquí hasta que suban solas, la próxima vez que abras Docs con internet.");
    }
    setUser(null);
  };

  useE(() => {
    try {
      if (user) localStorage.setItem(SESION_KEY, JSON.stringify({ user: user, exp: Date.now() + SESION_DIAS * 86400000 }));
      else localStorage.removeItem(SESION_KEY);
      sessionStorage.removeItem("spacio_admin_user");
    } catch (e) {}
  }, [user]);

  /* Ruta pública: cualquiera con el enlace puede leer y firmar, sin usuario. */
  if (firmarId) {
    const d = window.Docs.getCompleto(firmarId);
    /* El documento puede venir de la otra app: se espera a la hoja antes
       de dar el enlace por vencido. */
    if (!d && cargaFirma.estado === "error") {
      return (
        <div className="sign-page">
          <div className="sign-top"><LogoPrimary width={92} /></div>
          <div className="sign-done">
            <div className="sa-eyebrow">Enlace de firma</div>
            <h1 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: 34, lineHeight: 1.1, margin: 0, color: "var(--ink)" }}>
              No pudimos abrir tu documento.
            </h1>
            <p style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--fg-muted)", margin: 0 }}>
              La conexión tardó demasiado. Revisa tu señal e intenta de nuevo; tu enlace sigue siendo válido.
            </p>
            <button className="sa-btn dark" onClick={() => setCargaFirma((c) => ({ estado: "cargando", intento: c.intento + 1 }))}>Intentar de nuevo</button>
          </div>
        </div>
      );
    }
    if (!d && !sincronizado) {
      return (
        <div className="sign-page">
          <div className="sign-top"><LogoPrimary width={92} /></div>
          <div className="sign-done">
            <div className="sa-eyebrow">Enlace de firma</div>
            <h1 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: 34, lineHeight: 1.1, margin: 0, color: "var(--ink)" }}>
              Abriendo tu documento…
            </h1>
            <p style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--fg-muted)", margin: 0 }}>
              {cargaFirma.lento
                ? "Está tardando más de lo normal. Seguimos intentando."
                : "Un momento, lo estamos trayendo del registro de Spacio AM."}
            </p>
            <div className="sa-esq" aria-label="Cargando el documento" style={{ width: "100%", maxWidth: 620, textAlign: "left", marginTop: 8 }}><i className="t" /><i /><i /><i className="corta" /><i className="g" /><i /><i className="corta" /></div>
          </div>
        </div>
      );
    }
    if (!d) {
      return (
        <div className="sign-page">
          <div className="sign-top"><LogoPrimary width={92} /></div>
          <div className="sign-done">
            <div className="sa-eyebrow">Enlace de firma</div>
            <h1 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: 34, lineHeight: 1.1, margin: 0, color: "var(--ink)" }}>
              Este enlace ya no está disponible.
            </h1>
            <p style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--fg-muted)", margin: 0 }}>
              Puede que el documento se haya cancelado o que el enlace esté incompleto. Escríbenos a hola@spacioam.com y te enviamos uno nuevo.
            </p>
          </div>
        </div>
      );
    }
    if (d.estado === "cancelado" || d.estado === "anulado") {
      return (
        <div className="sign-page">
          <div className="sign-top"><LogoPrimary width={92} /></div>
          <div className="sign-done">
            <div className="sa-eyebrow">{d.folio}</div>
            <h1 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: 34, lineHeight: 1.1, margin: 0, color: "var(--ink)" }}>
              Este documento ya no requiere tu firma.
            </h1>
            <p style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--fg-muted)", margin: 0 }}>
              El envío fue {d.estado === "cancelado" ? "cancelado" : "anulado"}. Si esperabas firmarlo, escríbenos a hola@spacioam.com.
            </p>
          </div>
        </div>
      );
    }
    return (
      <SignExperience key={d.id + publicKey} doc={d} onUpdate={() => setPublicKey((k) => k + 1)}
        volverAlPanel={user ? () => { location.href = location.pathname; } : null} />
    );
  }

  if (!user) return <AdminLogin onLogin={setUser} lang={lang} setLang={setLang} />;

  if (signing) {
    return (
      <SignExperience doc={signing.doc} readOnly={signing.readOnly}
        onUpdate={(d) => { setSigning({ doc: d, readOnly: signing.readOnly }); setRefreshKey((k) => k + 1); }}
        onExit={() => { setSigning(null); setRefreshKey((k) => k + 1); }} />
    );
  }

  const P = window.SpacioPerms;
  const perms = P.of(user.email);
  const staff = P.isStaff(user.email);
  const tabs = staff
    ? [
        { id: "docs", label: T("nav_docs") },
        ...(perms.generar ? [{ id: "nuevo", label: T("nav_new") }] : []),
        { id: "correos", label: T("nav_mail") },
        { id: "firma", label: T("nav_sign") },
      ]
    : [{ id: "docs", label: T("nav_docs") }];
  const notiAll = window.SpacioNotis.build({
    abrirDoc: () => { setTab("docs"); window.scrollTo({ top: 0, behavior: "smooth" }); },
    abrirDB: () => { setTab("db"); window.scrollTo({ top: 0, behavior: "smooth" }); },
  });
  const notis = notiAll.filter((n) => !notiDismiss[n.id] && !(notiSnooze[n.id] && notiSnooze[n.id] > Date.now()));

  const tabActual = tabs.some((t) => t.id === tab) || ["cuenta", "setup", "db"].indexOf(tab) >= 0 ? tab : "docs";
  const irA = (k) => { setTab(k); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <div style={menuOk ? { paddingBottom: 96 } : undefined}>
      {menuOk && <MenuCompartido tab={tabActual} tabs={tabs} lang={lang} onNavigate={irA} onFallo={() => setMenuOk(false)} />}
      <AdminTopBar user={user} lang={lang} setLang={setLang} notiTotal={notis.length}
        onNotiOpen={() => setNotiOpen(true)} onAccount={() => setTab("cuenta")} onSetup={() => setTab("setup")}
        onLogout={() => { if (!saliendo) cerrarSesion(); }} />
      <NotiCenter open={notiOpen} onClose={() => setNotiOpen(false)} notis={notis} onDismiss={dismissNoti} onSnooze={snoozeNoti} />
      <NotiPush notis={notis} storeKey="sam:contratosNotiSeen" onOpen={() => setNotiOpen(true)} />
      {/* Barra propia de Docs: respaldo si el menú compartido no cargó. */}
      {!menuOk && (
        <div className="sa-tabs-bar">
          <div className="sa-tabs-inner">
            {tabs.map((t) => (
              <button key={t.id} className={"sa-tab" + (tabActual === t.id ? " active" : "")} onClick={() => irA(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tabActual === "docs" && (
        <DocsPanel refreshKey={refreshKey} lang={lang} user={user} perms={perms} staff={staff} cargando={!sincronizado}
          onNuevo={() => { setBaseGen(null); setTab("nuevo"); }} onToast={setToast}
          onDuplicar={perms && perms.generar ? (d) => { setBaseGen({ doc: d, key: d.id + ":" + Date.now() }); setTab("nuevo"); } : null} onSign={(d, ro) => setSigning({ doc: d, readOnly: !!ro })} />
      )}
      {tabActual === "nuevo" && (
        <Generator base={baseGen} onSent={(doc, res) => {
          setBaseGen(null);
          setRefreshKey((k) => k + 1); setTab("docs");
          setToast(res && res.carta
            ? "Carta firmada por Spacio AM · " + doc.folio + ". El PDF se descargó."
            : res && res.programado
            ? (res.ok ? doc.folio + " · envío programado para el " + res.etiqueta + "." : doc.folio + " quedó guardado, pero no se pudo programar el envío. Ábrelo y usa Enviar ahora.")
            : res && res.ok === false
            ? doc.folio + " quedó guardado, pero el correo NO salió para " + (res.fallidos || []).join(", ") + ". Ábrelo y usa Reenviar."
            : "Contrato enviado a " + ((res && res.enviados) || []).join(", ") + " · " + doc.folio);
        }} />
      )}
      {tabActual === "correos" && <MailPanel key={refreshKey} lang={lang} />}
      {tabActual === "firma" && <SignPreviewPanel key={refreshKey} lang={lang} onSign={(d) => setSigning({ doc: d })} />}
      {tabActual === "db" && <DBPanel key={refreshKey} lang={lang} onToast={setToast} />}
      {tabActual === "cuenta" && (
        <AccountPanel key={refreshKey} user={user} lang={lang} onToast={setToast}
          onUpdate={(u) => { setUser(u); setRefreshKey((k) => k + 1); }} />
      )}
      {tabActual === "setup" && <SetupPanel user={user} key={refreshKey} lang={lang} onToast={setToast} onGoDB={() => setTab("db")} />}

      <Toast message={toast} onDone={() => setToast("")} />
    </div>
  );
}

const adminRoot = ReactDOM.createRoot(document.getElementById("root"));
adminRoot.render(<AdminApp />);

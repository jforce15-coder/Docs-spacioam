/* ────────────────────────────────────────────────────────
   SPACIO AM Contract Generator — App
   ──────────────────────────────────────────────────────── */

const { useState, useEffect, useRef, useCallback } = React;

/* Defaults — SPACIO AM contratante data (fixed) ─────────── */
const SPACIO_DEFAULTS = {
  contratanteNombre: "JUAN FRANCISCO OVALLE LANUZA",
  contratanteEdad: "37",
  contratanteEstado: "Casado",
  contratanteDPI: "1791 74304 0101",
  // Acta notarial / Registro Mercantil de Spacio AM (co-hosting)
  actaFecha: "30 de marzo de 2023",
  actaNotario: "Irving Giovanni Tejada Escobar",
  regNumero: "697958",
  regFolio: "663",
  regLibro: "816",
};

/* Co-hosting field defaults (per-contract, not persisted across) */
const COHOSTING_DEFAULTS = {
  // Dueño persona individual
  duenoNombre: "",
  duenoEdad: "",
  duenoEstado: "",
  duenoNacionalidad: "guatemalteco(a)",
  duenoProfesion: "",
  duenoDomicilio: "",
  duenoDPI: "",
  // Representante legal (persona jurídica)
  repNombre: "",
  repEdad: "",
  repEstado: "",
  repNacionalidad: "guatemalteco(a)",
  repDomicilio: "",
  repDPI: "",
  entidadNombre: "",
  // Propiedad
  propDireccion: "",
  propApto: "",
  propPiso: "",
  propEdificio: "",
  // Presupuesto mensual de insumos (corto plazo)
  presupuestoInsumos: "1,050.00",
};

/* Empleados (RR. HH.) field defaults */
const EMPLEADO_DEFAULTS = {
  empNombre: "",
  empDPI: "",
  empEdad: "",
  empEstado: "Soltero(a)",
  empNacionalidad: "guatemalteco(a)",
  empProfesion: "Bachiller",
  empDomicilio: "",
  empCargo: "",
  empCargoAnterior: "",
  empSalario: "",
  empSalarioAnterior: "",
  empLugarTrabajo: "Km 77, RN-14, San Lorenzo El Cubo",
  vacPeriodoInicio: "",
  vacPeriodoFin: "",
  empRol: "Happiness Hero",
  adelMonto: "",
  adelFechaDeposito: "",
  adelCuotas: "",
  adelPeriodicidad: "Quincenal",
  adelCuotaMonto: "",
};

/* Local-storage key */
const LS_KEY = "spacio_am_contracts_v1";

/* Today's date in YYYY-MM-DD */
function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

/* ─── DPI image → OCR via Tesseract ───────────────────── */
async function runOCR(file) {
  // Lazy-load Tesseract
  if (!window.Tesseract) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  const url = URL.createObjectURL(file);
  try {
    const { data } = await window.Tesseract.recognize(url, "spa", {
      // logger: m => console.log(m),
    });
    return data.text || "";
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ─── Lectura del texto del DPI (en el teléfono, sin IA) ──
   window.claude solo existe dentro de claude.ai: en docs.spacioam.com no
   está, así que el nombre nunca se llenaba. Ahora el nombre y el CUI se
   sacan del texto del OCR aquí mismo:
   · Frente: la línea que sigue a «Nombre» y a «Apellido».
   · Reverso: la zona de lectura mecánica (APELLIDOS<<NOMBRES).
   Si window.claude existe (vista previa en claude.ai), se usa solo para
   completar lo que falte. */
const _LETRAS = /^[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ .'-]{1,60}$/;
function _limpiaNombre(t) {
  return String(t || "").toUpperCase().replace(/[^A-ZÁÉÍÓÚÑÜ .'-]/g, " ").replace(/\s+/g, " ").trim();
}
function _cuiDe(text) {
  const m = String(text || "").match(/(\d{4})\s*[- ]?\s*(\d{5})\s*[- ]?\s*(\d{4})/);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : "";
}
function _nombreZonaMecanica(lineas) {
  for (const l of lineas) {
    const z = l.replace(/\s+/g, "").toUpperCase();
    // APELLIDO<APELLIDO<<NOMBRE<NOMBRE<<<< (sin dígitos; «K» suele ser un «<» mal leído al final)
    const m = z.match(/^([A-ZÑ]+(?:<[A-ZÑ]+)*)<<([A-ZÑ]+(?:<[A-ZÑ]+)*)[<K]*$/);
    if (m && !/^(ID|I<)[A-Z]{3}\d/.test(z)) {
      const apellidos = m[1].replace(/</g, " ").trim();
      const nombres = m[2].replace(/</g, " ").replace(/(\sK+)+$/, "").trim();
      if (apellidos && nombres) return `${nombres} ${apellidos}`;
    }
  }
  return "";
}
function _trasEtiqueta(lineas, re) {
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const m = l.match(re);
    if (!m) continue;
    // «NOMBRES: MARIA» en la misma línea
    const resto = _limpiaNombre(l.slice(m.index + m[0].length).replace(/^[^:]*:/, ""));
    if (l.includes(":") && _LETRAS.test(resto)) return resto;
    // o en la línea siguiente
    for (let j = i + 1; j < Math.min(i + 3, lineas.length); j++) {
      const s = lineas[j].trim();
      if (!s) continue;
      if (/[a-z]/.test(s) || /\d/.test(s)) break; // otra etiqueta o una fecha: no es el nombre
      const n = _limpiaNombre(s);
      if (_LETRAS.test(n)) return n;
      break;
    }
  }
  return "";
}
function leerDPI(text) {
  const lineas = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let nombre = _nombreZonaMecanica(lineas);
  if (!nombre) {
    const n = _trasEtiqueta(lineas, /^\s*nombres?\b/i);
    const a = _trasEtiqueta(lineas, /^\s*apellidos?\b/i);
    nombre = [n, a].filter(Boolean).join(" ");
  }
  return { nombre_completo: nombre, cui: _cuiDe(text) };
}

/* Solo en claude.ai (vista previa): completa lo que la lectura local no encontró. */
async function extractWithClaude(ocrText) {
  if (!(window.claude && typeof window.claude.complete === "function")) return { nombre_completo: "", cui: "" };
  const prompt = `Extrae los siguientes datos de este texto OCR de un Documento Personal de Identificación (DPI) de Guatemala. Devuelve SOLO un JSON válido sin explicaciones ni markdown:

{
  "nombre_completo": "NOMBRE APELLIDO APELLIDO (todo en mayúsculas)",
  "cui": "XXXX XXXXX XXXX (formato 4-5-4 con espacios)"
}

Si no logras extraer algún dato, déjalo como "". El CUI/DPI son 13 dígitos. El nombre completo combina nombres y apellidos.

Texto OCR:
"""
${ocrText.slice(0, 4000)}
"""

JSON:`;

  try {
    const result = await window.claude.complete(prompt);
    const match = result.match(/\{[\s\S]*\}/);
    if (!match) return { nombre_completo: "", cui: "" };
    return JSON.parse(match[0]);
  } catch (e) {
    console.warn("Claude extraction failed:", e);
    return { nombre_completo: "", cui: "" };
  }
}

/* ─── Toast ───────────────────────────────────────────── */
function Toast({ message, onDone }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [message]);
  if (!message) return null;
  return <div className="toast">{message}</div>;
}

/* ─── DPI Upload Drop Zone ────────────────────────────── */
function DPIDrop({ onFile, fileUrl, onRemove }) {
  const inputRef = useRef();
  const [drag, setDrag] = useState(false);

  if (fileUrl) {
    return (
      <div className="preview-id">
        <img src={fileUrl} alt="DPI" />
        <button className="remove" onClick={onRemove} title="Quitar">×</button>
      </div>
    );
  }

  return (
    <div
      className={`drop ${drag ? "dragging" : ""}`}
      onClick={() => inputRef.current.click()}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files[0];
        if (f && f.type.startsWith("image/")) onFile(f);
      }}
    >
      <div className="drop-icon" aria-hidden="true"><PIcon name="camera" size={30} stroke="var(--ink)" /></div>
      <div className="drop-title">Subir foto del DPI</div>
      <div className="drop-hint"><span className="drop-pc">Arrastra una imagen aquí, o haz clic.</span><span className="drop-tactil">Toca para tomar o elegir la foto.</span><br/>Se llenan solos el nombre y el número.</div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files[0];
          if (f) onFile(f);
        }}
      />
    </div>
  );
}

/* ─── Main App ────────────────────────────────────────── */
const TIPO_OPCIONES = [
  { value: "limpieza", label: "Limpieza", sub: "Servicios" },
  { value: "mantenimiento", label: "Mantenimiento", sub: "Servicios" },
  { value: "arquitectura", label: "Arquitectura", sub: "Servicios" },
  { value: "cohosting_individual", label: "Co-hosting individual", sub: "Co-hosting" },
  { value: "cohosting_juridica", label: "Co-hosting jurídica", sub: "Co-hosting" },
  { value: "emp_promocion", label: "Carta de promoción", sub: "Empleados" },
  { value: "emp_contratacion", label: "Contrato laboral", sub: "Empleados" },
  { value: "emp_aumento", label: "Aumento de salario", sub: "Empleados" },
  { value: "emp_goce", label: "Constancia de vacaciones", sub: "Empleados" },
  { value: "emp_bono_estrella", label: "Bono Estrella", sub: "Empleados" },
  { value: "emp_adelanto", label: "Adelanto de pago", sub: "Empleados" },
  { value: "carta", label: "Carta", sub: "Cartas · firma solo Spacio AM" },
];

function SectionsEditor({ edits }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    const h = () => setState(window.__saSections || null);
    window.addEventListener("sa-sections", h);
    h();
    const t = setTimeout(h, 400);
    return () => { window.removeEventListener("sa-sections", h); clearTimeout(t); };
  }, []);
  if (!state || !state.secciones || !state.secciones.length) return null;
  const editadas = state.secciones.filter((s) => edits && edits[s.key] != null).length;
  return (
    <details className="section">
      <summary>
        Secciones del documento
        {editadas > 0 && <span className="sum-count">{editadas}</span>}
      </summary>
      <div className="sec-list">
        {state.secciones.map((s) => (
          <button key={s.key} type="button" className="sec-btn" onClick={() => state.abrir(s.key, s.title)}>
            <span className="sec-t">{s.title}</span>
            {edits && edits[s.key] != null && <span className="sec-dot" title="Editada" />}
          </button>
        ))}
      </div>
      <div className="footnote" style={{ marginTop: 10 }}>
        <span className="solo-pc">También puedes editar cualquier sección directamente en el documento: pasa el cursor y toca el lápiz.</span>
        <span className="solo-tactil">Toca una sección de esta lista para cambiar su texto.</span>
      </div>
    </details>
  );
}

/* ─── Arquitectura: proyecto, fases y alcance ───────────
   Las fases son una lista: nombre, qué incluye, monto (IVA incluido)
   y si ya está pagada. El total se suma solo en el contrato. */
function ArqDetalles({ data, set }) {
  const fases = window.arqFases ? window.arqFases(data) : (data.arqFases || []);
  const total = window.arqTotal ? window.arqTotal(data) : null;
  const setFase = (i, k, v) => set("arqFases", fases.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  const quitar = (i) => set("arqFases", fases.filter((f, j) => j !== i));
  const agregar = () => set("arqFases", fases.concat([{ nombre: "", incluye: "", monto: "", estado: "por_pagar" }]));
  return (
    <>
      <div className="field">
        <label>Ciudad donde se firma</label>
        <input value={data.arqCiudad} placeholder="Guatemala" onChange={(e) => set("arqCiudad", e.target.value)} />
      </div>
      <div className="field">
        <label>Nombre del proyecto</label>
        <input value={data.arqProyecto} placeholder="Nombre del proyecto" onChange={(e) => set("arqProyecto", e.target.value)} />
      </div>
      <div className="field">
        <label>Ubicación</label>
        <input value={data.arqUbicacion} placeholder="Municipio, departamento" onChange={(e) => set("arqUbicacion", e.target.value)} />
      </div>
      <div className="field">
        <label>Qué comprende el proyecto</label>
        <input value={data.arqDescripcion} placeholder="cabañas, área social y área de eventos" onChange={(e) => set("arqDescripcion", e.target.value)} />
      </div>
      <div className="field">
        <label>Referencia de la cotización del arquitecto</label>
        <input value={data.arqCotizacion} placeholder="No. 000 del 1 de enero de 2027" onChange={(e) => set("arqCotizacion", e.target.value)} />
      </div>

      <div className="arq-fases">
        <div className="arq-fases-h">Fases</div>
        {fases.map((f, i) => (
          <div className="arq-fase" key={i}>
            <div className="arq-fase-top">
              <span className="arq-fase-n">Fase {i + 1}</span>
              {fases.length > 1 && (
                <button type="button" className="arq-fase-x" onClick={() => quitar(i)} aria-label={"Quitar fase " + (i + 1)}>Quitar</button>
              )}
            </div>
            <div className="field">
              <label>Nombre</label>
              <input value={f.nombre || ""} placeholder="Anteproyecto" onChange={(e) => setFase(i, "nombre", e.target.value)} />
            </div>
            <div className="field">
              <label>Qué incluye</label>
              <textarea rows={2} value={f.incluye || ""} placeholder="Plantas, fachadas, secciones y volumetría"
                onChange={(e) => setFase(i, "incluye", e.target.value)} />
            </div>
            <div className="field">
              <label>Monto (Q, IVA incl.)</label>
              <input value={f.monto || ""} inputMode="decimal" placeholder="15,000.00" onChange={(e) => setFase(i, "monto", e.target.value)} />
            </div>
            <div className="field">
              <label>Estado</label>
              <PanelSeg size="sm" value={f.estado === "pagada" ? "pagada" : "por_pagar"} onChange={(v) => setFase(i, "estado", v)}
                options={[{ value: "por_pagar", label: "Por pagar" }, { value: "pagada", label: "Pagada" }]} />
            </div>
          </div>
        ))}
        <button type="button" className="add-clause" style={{ marginTop: 10 }} onClick={agregar}>+ Agregar fase</button>
        <div className="arq-total">
          Total {total == null ? "— (falta algún monto)" : "Q" + total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · IVA incluido
        </div>
      </div>

      <div className="field">
        <label>Rondas de cambios incluidas por fase</label>
        <input value={data.arqRondas} inputMode="numeric" placeholder="3" onChange={(e) => set("arqRondas", e.target.value.replace(/[^0-9]/g, ""))} />
      </div>
      <div className="field">
        <label>Fuera del alcance (se cotiza aparte)</label>
        <textarea rows={4} value={data.arqFueraAlcance} onChange={(e) => set("arqFueraAlcance", e.target.value)} />
        <div className="footnote">Se lee como una lista corrida en la cláusula segunda. Sepáralo con punto y coma.</div>
      </div>
    </>
  );
}

function Generator({ onSent, base }) {
  const [tipo, setTipo] = useState("limpieza");
  /* Punto de partida: desde cero o sobre un documento existente.
     baseDoc = el documento del que se copiaron los datos (solo referencia:
     el original no se toca; al enviar se crea un folio nuevo). */
  const [origen, setOrigen] = useState(base && base.doc ? "existente" : "cero");
  const [baseDoc, setBaseDoc] = useState(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [datosOpen, setDatosOpen] = useState(false);
  const [cartaOpen, setCartaOpen] = useState(false);
  const chPlazo = tipo.endsWith("_lt") ? "largo" : "corto";
  const setPlazo = (p) => {
    const ind = tipo.indexOf("cohosting_individual") === 0;
    setTipo((ind ? "cohosting_individual" : "cohosting_juridica") + (p === "largo" ? "_lt" : ""));
  }; // "limpieza" | "mantenimiento" | "personalizado"
  const [dpiFile, setDpiFile] = useState(null);
  const [dpiUrl, setDpiUrl] = useState(null);
  const [ocrStatus, setOcrStatus] = useState("");
  const [toast, setToast] = useState("");

  // Personalizado contract state (persisted)
  const [custom, setCustom] = useState(() => {
    const saved = localStorage.getItem("spacio_custom_v1");
    return saved ? JSON.parse(saved) : CUSTOM_DEFAULT;
  });
  useEffect(() => {
    localStorage.setItem("spacio_custom_v1", JSON.stringify(custom));
  }, [custom]);

  const [data, setData] = useState(() => {
    const saved = localStorage.getItem(LS_KEY);
    const restored = saved ? JSON.parse(saved) : {};
    return {
      ...SPACIO_DEFAULTS,
      ...COHOSTING_DEFAULTS,
      ...EMPLEADO_DEFAULTS,
      ...(window.CARTA_DEFAULTS || {}),
      ...(window.ARQ_DEFAULTS || {}),
      empFechaInicio: todayISO(),
      empFechaEfectiva: todayISO(),
      prestadorNombre: "",
      prestadorDPI: "",
      pagoMonto: tipo === "limpieza" ? "75.00" : "100.00",
      fecha: todayISO(),
      fechaInicio: todayISO(),
      ...restored,
    };
  });

  const isCohosting = tipo.startsWith("cohosting");
  const isJuridica = tipo.indexOf("cohosting_juridica") === 0;
  const isIndividual = tipo.indexOf("cohosting_individual") === 0;
  const isServicios = tipo === "limpieza" || tipo === "mantenimiento" || tipo === "personalizado";
  const isEmpleado = tipo.startsWith("emp_");
  const isCarta = tipo === "carta";
  const isArq = tipo === "arquitectura";

  const canGenerate = isArq
    ? !!(data.arqNombre && (data.arqDPI || data.arqNIT))
    : isCarta
    ? !!(String(data.cartaTitulo || "").trim() && String(data.cartaCuerpo || "").trim() && String(data.cartaFirmaNombre || "").trim())
    : isEmpleado
    ? !!data.empNombre
    : isServicios
    ? !!(data.prestadorNombre && data.prestadorDPI)
    : isJuridica
    ? !!(data.repNombre && data.repDPI && data.entidadNombre)
    : !!(data.duenoNombre && data.duenoDPI);
  /* Si «Enviar para firma» queda gris, se dice qué falta (antes el botón solo se apagaba sin explicar). */
  const _req = isArq
    ? [["arqNombre", "nombre del arquitecto"], ["arqDPI|arqNIT", "DPI o NIT"]]
    : isCarta
    ? [["cartaTitulo", "título de la carta"], ["cartaCuerpo", "cuerpo"], ["cartaFirmaNombre", "nombre de quien firma"]]
    : isEmpleado
    ? [["empNombre", "nombre completo"]]
    : isServicios
    ? [["prestadorNombre", "nombre completo"], ["prestadorDPI", "número de DPI"]]
    : isJuridica
    ? [["repNombre", "nombre del representante"], ["repDPI", "DPI del representante"], ["entidadNombre", "nombre de la entidad"]]
    : [["duenoNombre", "nombre completo"], ["duenoDPI", "número de DPI"]];
  /* «a|b» = basta con uno de los dos (arquitectura: DPI o NIT). Antes arquitectura caía en los campos del dueño. */
  const paraEnviar = _req.filter(([k]) => !k.split("|").some((c) => String(data[c] || "").trim())).map(([, l]) => l);

  /* Ningún campo del contrato queda vacío sin avisar: se leen los datos que
     la hoja muestra en color (⟦…⟧ → .blk-ph) y se avisan junto al botón. */
  const [faltan, setFaltan] = useState([]);
  useEffect(() => {
    const el = document.getElementById("contract-doc");
    if (!el) return;
    const leer = () => {
      const l = [...new Set([...el.querySelectorAll(".blk-ph")].map((x) => x.textContent.trim()).filter(Boolean))];
      setFaltan((prev) => (prev.join("|") === l.join("|") ? prev : l));
    };
    leer();
    const mo = new MutationObserver(leer);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, []);

  // Update default pago when tipo changes (only if user hasn't customized)
  useEffect(() => {
    setData((d) => {
      const isDefault = d.pagoMonto === "75.00" || d.pagoMonto === "100.00";
      if (!isDefault) return d;
      return { ...d, pagoMonto: tipo === "limpieza" ? "75.00" : "100.00" };
    });
  }, [tipo]);

  // Save key fields to LS (not prestador data — that resets each contract)
  useEffect(() => {
    const persist = {
      contratanteNombre: data.contratanteNombre,
      contratanteEdad: data.contratanteEdad,
      contratanteEstado: data.contratanteEstado,
      contratanteDPI: data.contratanteDPI,
      actaFecha: data.actaFecha,
      actaNotario: data.actaNotario,
      regNumero: data.regNumero,
      regFolio: data.regFolio,
      regLibro: data.regLibro,
    };
    localStorage.setItem(LS_KEY, JSON.stringify(persist));
  }, [data.contratanteNombre, data.contratanteEdad, data.contratanteEstado, data.contratanteDPI,
      data.actaFecha, data.actaNotario, data.regNumero, data.regFolio, data.regLibro]);

  const set = (k, v) => setData((d) => ({ ...d, [k]: v }));

  const datosEnBlanco = (t) => {
    let restored = {};
    try { restored = JSON.parse(localStorage.getItem(LS_KEY) || "{}"); } catch (e) {}
    return {
      ...SPACIO_DEFAULTS, ...COHOSTING_DEFAULTS, ...EMPLEADO_DEFAULTS, ...(window.CARTA_DEFAULTS || {}),
      ...(window.ARQ_DEFAULTS || {}),
      empFechaInicio: todayISO(), empFechaEfectiva: todayISO(),
      prestadorNombre: "", prestadorDPI: "",
      pagoMonto: t === "limpieza" ? "75.00" : "100.00",
      fecha: todayISO(), fechaInicio: todayISO(),
      ...restored,
    };
  };
  /* Carga un documento existente como base: tipo, datos, cláusulas
     editadas y contrato personalizado. La fecha del documento pasa a hoy;
     todo lo demás queda igual para que solo se ajuste lo que cambia. */
  const cargarBase = (doc) => {
    if (!doc) return;
    const t = doc.tipo || "limpieza";
    setTipo(t);
    setData({ ...datosEnBlanco(t), ...(doc.data || {}), fecha: todayISO(),
      propiedadId: doc.propiedadId || (doc.data || {}).propiedadId || "",
      propiedadNombre: doc.propiedad || (doc.data || {}).propiedadNombre || "" });
    if (doc.custom) setCustom(doc.custom);
    setClauseEdits((m) => ({ ...m, [t]: { ...(doc.edits || {}) } }));
    setDpiFile(null); setDpiUrl(null);
    setBaseDoc(doc); setOrigen("existente");
    setToast("Datos de " + doc.folio + " cargados. Ajusta lo que cambie y envía.");
  };
  const empezarDeCero = () => {
    setOrigen("cero"); setBaseDoc(null);
    setData(datosEnBlanco(tipo));
    setClauseEdits((m) => { const n = { ...m }; delete n[tipo]; return n; });
  };
  /* Duplicar desde Documentos: llega un doc nuevo cada vez (base.key). */
  useEffect(() => { if (base && base.doc) cargarBase(base.doc); }, [base && base.key]);

  const opcionesBase = (window.Docs ? window.Docs.all() : [])
    .filter((d) => !d.demo && d.data)
    .sort((x, y) => String(y.enviado || "").localeCompare(String(x.enviado || "")))
    .map((d) => ({
      /* Etiqueta = folio + firmante (lo que distingue un documento de otro);
         sub corto (la fecha) para que no empuje la etiqueta fuera del control. */
      value: d.id,
      label: d.folio + " · " + (((d.firmantes || [])[0] || {}).nombre || d.firmanteNombre || (d.tipoLabel || "Documento")),
      sub: d.enviado ? window.Docs.fmtDate(d.enviado) : "",
    }));

  /* Per-clause edits, keyed by contract type → { [clauseKey]: rawText } */
  const [clauseEdits, setClauseEdits] = useState(() => {
    const saved = localStorage.getItem("spacio_clause_edits_v1");
    return saved ? JSON.parse(saved) : {};
  });
  useEffect(() => {
    localStorage.setItem("spacio_clause_edits_v1", JSON.stringify(clauseEdits));
  }, [clauseEdits]);
  const editsForTipo = clauseEdits[tipo] || {};
  const setClauseEdit = (key, value) =>
    setClauseEdits((m) => ({ ...m, [tipo]: { ...(m[tipo] || {}), [key]: value } }));
  const resetClauseEdit = (key) =>
    setClauseEdits((m) => {
      const t = { ...(m[tipo] || {}) };
      delete t[key];
      return { ...m, [tipo]: t };
    });

  /* Handle DPI upload → OCR → extract */
  const handleDPIFile = async (file) => {
    setDpiFile(file);
    setDpiUrl(URL.createObjectURL(file));
    setOcrStatus("ocr");

    try {
      const text = await runOCR(file);
      setOcrStatus("extract");
      // Primero la lectura local (funciona siempre); la IA solo completa lo que falte.
      let extracted = leerDPI(text);
      if (!extracted.nombre_completo || !extracted.cui) {
        const ia = await extractWithClaude(text);
        extracted = {
          nombre_completo: extracted.nombre_completo || ia.nombre_completo || "",
          cui: extracted.cui || ia.cui || "",
        };
      }
      setOcrStatus("");
      const nameField = isArq ? "arqNombre" : isEmpleado ? "empNombre" : isCohosting ? (isJuridica ? "repNombre" : "duenoNombre") : "prestadorNombre";
      const dpiField  = isArq ? "arqDPI" : isEmpleado ? "empDPI" : isCohosting ? (isJuridica ? "repDPI" : "duenoDPI") : "prestadorDPI";
      setData((d) => ({
        ...d,
        [nameField]: extracted.nombre_completo || d[nameField],
        [dpiField]: extracted.cui || d[dpiField],
      }));
      // Ningún campo queda vacío sin avisar: se dice cuál faltó.
      if (extracted.nombre_completo && extracted.cui) {
        setToast("Nombre y DPI leídos. Revísalos antes de generar.");
      } else if (extracted.cui) {
        setToast("Se leyó el DPI, pero no el nombre. Escríbelo a mano.");
      } else if (extracted.nombre_completo) {
        setToast("Se leyó el nombre, pero no el número de DPI. Escríbelo a mano.");
      } else {
        setToast("No se pudieron leer datos. Ingrésalos manualmente.");
      }
    } catch (e) {
      console.error(e);
      setOcrStatus("");
      setToast("Error al procesar el DPI. Ingresa los datos manualmente.");
    }
  };

  const removeDPI = () => {
    if (dpiUrl) URL.revokeObjectURL(dpiUrl);
    setDpiFile(null);
    setDpiUrl(null);
  };

  /* ============================================================
     Generate PDF — high resolution
     Strategy:
       • Hide letterhead <img>s & break markers, then html2canvas
         the content area at 3× (sharper text).
       • For each PDF page, embed the original letterhead JPG
         (full source resolution preserved by jsPDF) and overlay
         the matching slice of the content canvas at:
           page 1 → destY 340 (clears cover logo), height 628
           page N→ destY 240 (clears cont monogram), height 728
     ============================================================ */
  const [generating, setGenerating] = useState(false);
  const generatePDF = async () => {
    setGenerating(true);
    const root = document.getElementById("contract-doc");
    const viewer = root ? root.closest(".doc-viewer-inner") : null;
    const prevTransform = viewer ? viewer.style.transform : null;
    try {
      if (!root) throw new Error("No se encontró el documento");
      root.classList.add("printing");
      if (viewer) viewer.style.transform = "none";

      // Let fonts + membrete images settle before capture
      await new Promise((r) => requestAnimationFrame(r));
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await new Promise((r) => setTimeout(r, 150));

      const PAGE_W = 816, PAGE_H = 1056;
      const { jsPDF } = window.jspdf;
      const sheets = [...root.querySelectorAll(".sheet")];

      if (sheets.length) {
        // ── Paginated sheets: one html2canvas per page (no slicing) ──
        const pdf = new jsPDF({
          unit: "px", format: [PAGE_W, PAGE_H], orientation: "portrait",
          hotfixes: ["px_scaling"], compress: true,
        });
        for (let i = 0; i < sheets.length; i++) {
          const canvas = await window.html2canvas(sheets[i], {
            scale: 2,
            useCORS: true,
            backgroundColor: "#E8E4DC",
            width: PAGE_W,
            height: PAGE_H,
            windowWidth: PAGE_W,
          });
          const img = canvas.toDataURL("image/jpeg", 0.95);
          if (i > 0) pdf.addPage([PAGE_W, PAGE_H], "portrait");
          pdf.addImage(img, "JPEG", 0, 0, PAGE_W, PAGE_H, undefined, "FAST");
        }
        pdf.save(buildFilename("pdf"));
        setToast("PDF descargado.");
        return;
      }

      // ── Fallback for the editable "Personalizado" contract ──
      const bodyEl = root.querySelector(".page-body");
      if (!bodyEl) throw new Error("No se encontró el área de contenido");
      const letterheads = root.querySelectorAll(".page-letterhead");
      const breaks = root.querySelectorAll(".page-break");
      letterheads.forEach((n) => (n.style.visibility = "hidden"));
      breaks.forEach((n) => (n.style.visibility = "hidden"));
      await new Promise((r) => requestAnimationFrame(r));

      const SCALE = 2;
      const contentCanvas = await window.html2canvas(bodyEl, {
        scale: SCALE, useCORS: true, backgroundColor: null,
        letterRendering: true, windowWidth: bodyEl.offsetWidth,
      });
      letterheads.forEach((n) => (n.style.visibility = ""));
      breaks.forEach((n) => (n.style.visibility = ""));

      const CONTENT_X = 256, CONTENT_WIDTH = 488, COVER_TOP = 340, CONT_TOP = 240;
      const BOTTOM_RESERVE = 150;
      const FIRST_CAP = PAGE_H - BOTTOM_RESERVE;
      const NEXT_CAP = PAGE_H - CONT_TOP - BOTTOM_RESERVE;
      const totalH = bodyEl.offsetHeight;

      const loadImg = (src) => new Promise((res, rej) => {
        const im = new Image(); im.crossOrigin = "anonymous";
        im.onload = () => res(im); im.onerror = rej; im.src = src;
      });
      const cover = await loadImg("assets/letterhead-cover.jpeg");
      const imgURL = (im) => {
        const c = document.createElement("canvas");
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext("2d").drawImage(im, 0, 0);
        return c.toDataURL("image/jpeg", 0.92);
      };
      const coverURL = imgURL(cover);
      const slice = (y, h) => {
        const sub = document.createElement("canvas");
        sub.width = Math.round(CONTENT_WIDTH * SCALE);
        sub.height = Math.round(h * SCALE);
        sub.getContext("2d").drawImage(contentCanvas, 0, Math.round(y * SCALE),
          contentCanvas.width, Math.round(h * SCALE), 0, 0, sub.width, sub.height);
        return sub.toDataURL("image/png");
      };
      const pdf = new jsPDF({ unit: "px", format: [PAGE_W, PAGE_H], orientation: "portrait", hotfixes: ["px_scaling"], compress: true });
      let y = 0, idx = 0;
      while (y < totalH - 5) {
        const cap = idx === 0 ? FIRST_CAP : NEXT_CAP;
        const destY = idx === 0 ? 0 : CONT_TOP;
        const h = Math.min(cap, totalH - y);
        if (idx > 0) pdf.addPage([PAGE_W, PAGE_H], "portrait");
        pdf.addImage(coverURL, "JPEG", 0, 0, PAGE_W, PAGE_H, undefined, "FAST");
        pdf.addImage(slice(y, h), "PNG", CONTENT_X, destY, CONTENT_WIDTH, h, undefined, "FAST");
        y += h; idx++;
        if (idx > 30) break;
      }
      pdf.save(buildFilename("pdf"));
      setToast("PDF descargado.");
    } catch (e) {
      console.error(e);
      setToast("Error al generar el PDF: " + (e?.message || "desconocido"));
    } finally {
      if (viewer && prevTransform !== null) viewer.style.transform = prevTransform;
      if (root) root.classList.remove("printing");
      setGenerating(false);
    }
  };

  const buildFilename = (ext = "pdf") => {
    if (isCarta) return `${(data.cartaTitulo || "Carta").trim()}.${ext}`;
    const tipoLabel = tipo === "limpieza" ? "Limpieza"
      : tipo === "mantenimiento" ? "Mantenimiento"
      : tipo === "arquitectura" ? "Arquitectura"
      : tipo === "cohosting_individual" ? "Co-hosting Individual"
      : tipo === "cohosting_individual_lt" ? "Co-hosting Individual LP"
      : tipo === "cohosting_juridica" ? "Co-hosting Jurídica"
      : tipo === "cohosting_juridica_lt" ? "Co-hosting Jurídica LP"
      : tipo === "emp_promocion" ? "Carta de Promoción"
      : tipo === "emp_contratacion" ? "Contrato Laboral"
      : tipo === "emp_aumento" ? "Carta de Aumento"
      : tipo === "emp_goce" ? "Constancia de Vacaciones"
      : tipo === "emp_bono_estrella" ? "Bono Estrella"
      : tipo === "emp_adelanto" ? "Adelanto de Pago"
      : "Personalizado";
    const sourceName = isArq
      ? data.arqNombre
      : isEmpleado
      ? data.empNombre
      : isCohosting
      ? (isJuridica ? (data.entidadNombre || data.repNombre) : data.duenoNombre)
      : data.prestadorNombre;
    const name = (sourceName || "Sin Nombre")
      .split(/\s+/).slice(0, 3).join(" ");
    return `Contrato ${tipoLabel} - ${name}.${ext}`;
  };

  /* ── Generate .docx (importable to Google Docs) ── */
  const [generatingDocx, setGeneratingDocx] = useState(false);
  const generateDocx = async () => {
    setGeneratingDocx(true);
    try {
      const blob = await window.generateDocxBlob(tipo, data, custom, editsForTipo);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = buildFilename("docx");
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setToast("Documento descargado. Súbelo a Google Drive y ábrelo con Google Docs.");
    } catch (e) {
      console.error(e);
      setToast("Error al generar el .docx.");
    } finally {
      setGeneratingDocx(false);
    }
  };

  return (
    <div className="app sa-shell-app">
      <aside className="panel">
        <div className="brand">
          <LogoPrimary width={110} />
          <div className="brand-eyebrow">Generador de contratos</div>
          <hr className="brand-line" />
        </div>

        {/* ─── Punto de partida ─── */}
        <div className="section">
          <div className="section-label">Punto de partida</div>
          <PanelSeg size="sm" value={origen}
            onChange={(v) => { if (v === "cero") empezarDeCero(); else setOrigen("existente"); }}
            options={[{ value: "cero", label: "Desde cero" }, { value: "existente", label: "Usar uno existente" }]} />
          {origen === "existente" && (
            <div style={{ marginTop: 14 }}>
              {opcionesBase.length ? (
                <PanelSelect
                  block
                  icon="file"
                  value={baseDoc ? baseDoc.id : ""}
                  placeholder="Busca por folio, tipo o nombre"
                  onChange={(id) => cargarBase(window.Docs.get(id))}
                  options={opcionesBase}
                  searchable
                />
              ) : (
                <div className="footnote">Todavía no hay documentos en el registro para usar como base.</div>
              )}
              {baseDoc && (
                <div className="footnote">Basado en <b>{baseDoc.folio}</b>. El original no cambia: al enviar se crea un folio nuevo.</div>
              )}
            </div>
          )}
        </div>

        {/* ─── Tipo ─── */}
        <div className="section">
          <div className="section-label"><span className="num">01</span> Tipo de contrato</div>
          <PanelSelect
            block
            icon="file"
            value={tipo.replace("_lt", "")}
            onChange={(v) => setTipo(v.indexOf("cohosting") === 0 && chPlazo === "largo" ? v + "_lt" : v)}
            options={TIPO_OPCIONES}
            searchable={false}
          />
          {isCohosting && (
            <div className="plazo-row">
              <span className="plazo-lbl">Plazo</span>
              <PanelSeg size="sm" value={chPlazo} onChange={setPlazo}
                options={[{ value: "corto", label: "Corto plazo" }, { value: "largo", label: "Largo plazo" }]} />
            </div>
          )}
          {isCohosting && (
            <div className="field" style={{ marginTop: 16 }}>
              <label>Propiedad (EPI)</label>
              <window.PropiedadPicker value={data.propiedadId}
                onChange={(p) => setData((d) => ({ ...d, propiedadId: p ? p.id : "", propiedadNombre: p ? p.name : "" }))} />
              <div className="footnote">Opcional. También puedes vincularla después desde Documentos.</div>
            </div>
          )}
        </div>

        {/* ─── DPI Upload ─── */}
        {!isCarta && <div className="section">
          <div className="section-label"><span className="num">02</span> Documento de identidad</div>
          <DPIDrop fileUrl={dpiUrl} onFile={handleDPIFile} onRemove={removeDPI} />
          {ocrStatus && (
            <div className="extract-status">
              <div className="spinner"></div>
              <span>
                {ocrStatus === "ocr" ? "Leyendo imagen…" : "Buscando nombre y DPI…"}
              </span>
            </div>
          )}
        </div>}

        {/* ─── Carta ─── */}
        {isCarta && (
        <>
        <div className="section">
          <div className="section-label"><span className="num">02</span> Carta</div>
          <div className="field">
            <label>Título de la carta</label>
            <input value={data.cartaTitulo} maxLength={120} placeholder="Carta de recomendación" onChange={(e) => set("cartaTitulo", e.target.value)} />
            <div className="footnote">Va arriba de la carta y es su nombre en Documentos y en el PDF.</div>
          </div>
          <div className="field">
            <label>Fecha</label>
            <input type="date" value={data.fecha} onChange={(e) => set("fecha", e.target.value)} />
          </div>
          <div className="field">
            <label>A la atención de</label>
            <textarea rows={2} value={data.cartaAtencion} placeholder={"Administración\nNombre del edificio o empresa"} onChange={(e) => set("cartaAtencion", e.target.value)} />
            <div className="footnote">Una línea por renglón.</div>
          </div>
          <div className="field">
            <label>Saludo</label>
            <input value={data.cartaSaludo} placeholder="Estimados señores:" onChange={(e) => set("cartaSaludo", e.target.value)} />
          </div>
          <div className="field">
            <label>Cuerpo</label>
            <textarea rows={10} value={data.cartaCuerpo} onChange={(e) => set("cartaCuerpo", e.target.value)} />
            <div className="footnote">Deja una línea en blanco entre párrafos. Usa **texto** para negritas.</div>
          </div>
          <div className="field">
            <label>Despedida</label>
            <input value={data.cartaDespedida} placeholder="Atentamente," onChange={(e) => set("cartaDespedida", e.target.value)} />
          </div>
        </div>
        <details className="section">
          <summary><span className="num">03</span> Firma de Spacio AM</summary>
          <div className="field"><label>Nombre</label>
            <input value={data.cartaFirmaNombre} onChange={(e) => set("cartaFirmaNombre", e.target.value)} /></div>
          <div className="field"><label>Cargo</label>
            <input value={data.cartaFirmaCargo} onChange={(e) => set("cartaFirmaCargo", e.target.value)} /></div>
          <div className="field-row">
            <div className="field"><label>Teléfono</label>
              <input value={data.cartaFirmaTel} onChange={(e) => set("cartaFirmaTel", e.target.value)} /></div>
            <div className="field"><label>Correo</label>
              <input value={data.cartaFirmaCorreo} type="email" autoCapitalize="none" onChange={(e) => set("cartaFirmaCorreo", e.target.value)} /></div>
          </div>
          <div className="footnote">La carta la firma solo Spacio AM. Deja teléfono o correo vacíos para no mostrarlos.</div>
        </details>
        </>
        )}

        {/* ─── Prestador form (servicios) ─── */}
        {isServicios && (
        <div className="section">
          <div className="section-label"><span className="num">03</span> Datos del prestador</div>
          <div className="field">
            <label>Nombre completo</label>
            <input
              value={data.prestadorNombre}
              placeholder="NOMBRES Y APELLIDOS"
              onChange={(e) => set("prestadorNombre", e.target.value.toUpperCase())}
            />
          </div>
          <div className="field">
            <label>Número de DPI / CUI</label>
            <input
              value={data.prestadorDPI}
              placeholder="0000 00000 0000"
              onChange={(e) => set("prestadorDPI", e.target.value)}
            />
          </div>
        </div>
        )}

        {/* ─── Datos del arquitecto (arquitectura) ─── */}
        {isArq && (
        <div className="section">
          <div className="section-label"><span className="num">03</span> Datos del arquitecto</div>
          <div className="field">
            <label>Nombre completo</label>
            <input value={data.arqNombre} placeholder="NOMBRE DEL ARQUITECTO"
              onChange={(e) => set("arqNombre", e.target.value.toUpperCase())} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>DPI / CUI</label>
              <input value={data.arqDPI} placeholder="0000 00000 0101" onChange={(e) => set("arqDPI", e.target.value)} />
            </div>
            <div className="field">
              <label>NIT</label>
              <input value={data.arqNIT} placeholder="opcional" onChange={(e) => set("arqNIT", e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Número de colegiado</label>
            <input value={data.arqColegiado} placeholder="0000" onChange={(e) => set("arqColegiado", e.target.value)} />
          </div>
          <div className="field">
            <label>Dirección</label>
            <input value={data.arqDireccion} placeholder="Zona 10, Ciudad de Guatemala" onChange={(e) => set("arqDireccion", e.target.value)} />
          </div>
          <div className="field">
            <label>Correo</label>
            <input value={data.arqCorreo} type="email" autoCapitalize="none" placeholder="arquitecto@correo.com"
              onChange={(e) => set("arqCorreo", e.target.value.trim())} />
          </div>
          <div className="field">
            <label>Nombre comercial o firma (opcional)</label>
            <input value={data.arqFirma} placeholder="Estudio de arquitectura" onChange={(e) => set("arqFirma", e.target.value)} />
            <div className="footnote">Si lo dejas vacío no aparece. Firma el arquitecto como persona individual.</div>
          </div>
        </div>
        )}

        {/* ─── Dueño persona individual ─── */}
        {isIndividual && (
        <div className="section">
          <div className="section-label"><span className="num">03</span> Datos del dueño</div>
          <div className="field">
            <label>Nombre completo</label>
            <input
              value={data.duenoNombre}
              placeholder="NOMBRE DEL DUEÑO"
              onChange={(e) => set("duenoNombre", e.target.value.toUpperCase())}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Edad</label>
              <input value={data.duenoEdad} placeholder="38"
                onChange={(e) => set("duenoEdad", e.target.value)} />
            </div>
            <div className="field">
              <label>Estado civil</label>
              <input value={data.duenoEstado} placeholder="Casado(a)"
                onChange={(e) => set("duenoEstado", e.target.value)} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Nacionalidad</label>
              <input value={data.duenoNacionalidad} placeholder="guatemalteco(a)"
                onChange={(e) => set("duenoNacionalidad", e.target.value)} />
            </div>
            <div className="field">
              <label>Profesión u oficio</label>
              <input value={data.duenoProfesion} placeholder="comerciante"
                onChange={(e) => set("duenoProfesion", e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Domicilio</label>
            <input value={data.duenoDomicilio} placeholder="de este domicilio"
              onChange={(e) => set("duenoDomicilio", e.target.value)} />
          </div>
          <div className="field">
            <label>Número de DPI / CUI</label>
            <input value={data.duenoDPI} placeholder="0000 00000 0000"
              onChange={(e) => set("duenoDPI", e.target.value)} />
          </div>
        </div>
        )}

        {/* ─── Representante legal + sociedad (jurídica) ─── */}
        {isJuridica && (
        <>
        <div className="section">
          <div className="section-label"><span className="num">03</span> Representante legal</div>
          <div className="field">
            <label>Nombre completo</label>
            <input
              value={data.repNombre}
              placeholder="NOMBRE DEL REPRESENTANTE"
              onChange={(e) => set("repNombre", e.target.value.toUpperCase())}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Edad</label>
              <input value={data.repEdad} placeholder="38"
                onChange={(e) => set("repEdad", e.target.value)} />
            </div>
            <div className="field">
              <label>Estado civil</label>
              <input value={data.repEstado} placeholder="Casado(a)"
                onChange={(e) => set("repEstado", e.target.value)} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Nacionalidad</label>
              <input value={data.repNacionalidad} placeholder="guatemalteco(a)"
                onChange={(e) => set("repNacionalidad", e.target.value)} />
            </div>
            <div className="field">
              <label>Domicilio</label>
              <input value={data.repDomicilio} placeholder="Guatemala"
                onChange={(e) => set("repDomicilio", e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Número de DPI / CUI</label>
            <input value={data.repDPI} placeholder="0000 00000 0000"
              onChange={(e) => set("repDPI", e.target.value)} />
          </div>
        </div>
        <div className="section">
          <div className="section-label"><span className="num">04</span> Sociedad o entidad</div>
          <div className="field">
            <label>Nombre de la entidad</label>
            <input value={data.entidadNombre} placeholder="NOMBRE DE LA EMPRESA, SOCIEDAD ANÓNIMA"
              onChange={(e) => set("entidadNombre", e.target.value.toUpperCase())} />
          </div>
        </div>
        </>
        )}

        {/* ─── Datos del empleado ─── */}
        {isEmpleado && (
        <div className="section">
          <div className="section-label"><span className="num">03</span> Datos del empleado</div>
          <div className="field">
            <label>Nombre completo</label>
            <input value={data.empNombre} placeholder="NOMBRES Y APELLIDOS"
              onChange={(e) => set("empNombre", e.target.value.toUpperCase())} />
          </div>
          <div className="field">
            <label>Número de DPI / CUI</label>
            <input value={data.empDPI} placeholder="0000 00000 0000"
              onChange={(e) => set("empDPI", e.target.value)} />
          </div>
          {(tipo === "emp_contratacion" || tipo === "emp_goce") && (
            <div className="field-row">
              <div className="field"><label>Edad</label>
                <input value={data.empEdad} placeholder="24" onChange={(e) => set("empEdad", e.target.value)} /></div>
              <div className="field"><label>Estado civil</label>
                <input value={data.empEstado} placeholder="Soltero(a)" onChange={(e) => set("empEstado", e.target.value)} /></div>
            </div>
          )}
          {tipo === "emp_contratacion" && (
            <>
              <div className="field-row">
                <div className="field"><label>Nacionalidad</label>
                  <input value={data.empNacionalidad} onChange={(e) => set("empNacionalidad", e.target.value)} /></div>
                <div className="field"><label>Profesión u oficio</label>
                  <input value={data.empProfesion} placeholder="Bachiller" onChange={(e) => set("empProfesion", e.target.value)} /></div>
              </div>
              <div className="field"><label>Domicilio</label>
                <input value={data.empDomicilio} placeholder="Jocotenango, Sacatepéquez" onChange={(e) => set("empDomicilio", e.target.value)} /></div>
            </>
          )}
        </div>
        )}

        {/* ─── Información de la propiedad (co-hosting) ─── */}
        {isCohosting && (
        <div className="section">
          <div className="section-label">
            <span className="num">{isJuridica ? "05" : "04"}</span> Información de la propiedad
          </div>
          <div className="field">
            <label>Dirección</label>
            <input value={data.propDireccion} placeholder="2ª Avenida 7-11, Zona 10, Ciudad de Guatemala"
              onChange={(e) => set("propDireccion", e.target.value)} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>No. de apartamento</label>
              <input value={data.propApto} placeholder="905"
                onChange={(e) => set("propApto", e.target.value)} />
            </div>
            <div className="field">
              <label>Nivel / piso</label>
              <input value={data.propPiso} placeholder="9"
                onChange={(e) => set("propPiso", e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Nombre del edificio</label>
            <input value={data.propEdificio} placeholder="Brunelo"
              onChange={(e) => set("propEdificio", e.target.value)} />
          </div>
        </div>
        )}

        {/* ─── Contract details ─── */}
        {!isCarta && <div className="section">
          <div className="section-label">
            <span className="num">{(isServicios || isEmpleado || isArq) ? "04" : isJuridica ? "06" : "05"}</span> Detalles del contrato
          </div>
          {isServicios ? (
            <div className="field-row">
              <div className="field">
                <label>Fecha del contrato</label>
                <input
                  type="date"
                  value={data.fecha}
                  onChange={(e) => set("fecha", e.target.value)}
                />
              </div>
              <div className="field">
                <label>Pago (Q)</label>
                <input
                  value={data.pagoMonto}
                  onChange={(e) => set("pagoMonto", e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="field">
              <label>Fecha del contrato</label>
              <input
                type="date"
                value={data.fecha}
                onChange={(e) => set("fecha", e.target.value)}
              />
            </div>
          )}
          {tipo === "mantenimiento" && (
            <div className="field">
              <label>Fecha de inicio del servicio</label>
              <input
                type="date"
                value={data.fechaInicio}
                onChange={(e) => set("fechaInicio", e.target.value)}
              />
            </div>
          )}
          {isArq && <ArqDetalles data={data} set={set} />}
          {isCohosting && !tipo.endsWith("_lt") && (
            <div className="field">
              <label>Presupuesto mensual de insumos (Q)</label>
              <input
                value={data.presupuestoInsumos}
                placeholder="1,050.00"
                onChange={(e) => set("presupuestoInsumos", e.target.value)}
              />
            </div>
          )}
          {tipo === "personalizado" && (
            <button
              type="button"
              className="add-clause"
              style={{ marginTop: 6 }}
              onClick={() => {
                if (confirm("¿Restablecer la plantilla del contrato personalizado? Se perderán los cambios.")) {
                  setCustom({ ...CUSTOM_DEFAULT, intro: buildDefaultIntro(data) });
                  setToast("Plantilla restablecida.");
                }
              }}
            >
              ↺ Restablecer plantilla
            </button>
          )}
          {tipo === "emp_contratacion" && (
            <>
              <div className="field"><label>Cargo</label>
                <input value={data.empCargo} placeholder="Happiness Hero" onChange={(e) => set("empCargo", e.target.value)} /></div>
              <div className="field"><label>Salario mensual (Q)</label>
                <input value={data.empSalario} placeholder="3,124.42" onChange={(e) => set("empSalario", e.target.value)} /></div>
              <div className="field"><label>Fecha de inicio de la relación laboral</label>
                <input type="date" value={data.empFechaInicio} onChange={(e) => set("empFechaInicio", e.target.value)} /></div>
              <div className="field"><label>Lugar de prestación de servicios</label>
                <input value={data.empLugarTrabajo} onChange={(e) => set("empLugarTrabajo", e.target.value)} /></div>
            </>
          )}
          {tipo === "emp_promocion" && (
            <>
              <div className="field"><label>Cargo anterior</label>
                <input value={data.empCargoAnterior} placeholder="Anfitrión" onChange={(e) => set("empCargoAnterior", e.target.value)} /></div>
              <div className="field"><label>Nuevo cargo</label>
                <input value={data.empCargo} placeholder="Happiness Hero" onChange={(e) => set("empCargo", e.target.value)} /></div>
              <div className="field"><label>Nuevo salario mensual (Q)</label>
                <input value={data.empSalario} placeholder="5,000.00" onChange={(e) => set("empSalario", e.target.value)} /></div>
              <div className="field"><label>Fecha efectiva</label>
                <input type="date" value={data.empFechaEfectiva} onChange={(e) => set("empFechaEfectiva", e.target.value)} /></div>
            </>
          )}
          {tipo === "emp_aumento" && (
            <>
              <div className="field"><label>Cargo</label>
                <input value={data.empCargo} placeholder="Happiness Hero" onChange={(e) => set("empCargo", e.target.value)} /></div>
              <div className="field-row">
                <div className="field"><label>Salario anterior (Q)</label>
                  <input value={data.empSalarioAnterior} placeholder="3,124.42" onChange={(e) => set("empSalarioAnterior", e.target.value)} /></div>
                <div className="field"><label>Nuevo salario (Q)</label>
                  <input value={data.empSalario} placeholder="4,000.00" onChange={(e) => set("empSalario", e.target.value)} /></div>
              </div>
              <div className="field"><label>Fecha efectiva</label>
                <input type="date" value={data.empFechaEfectiva} onChange={(e) => set("empFechaEfectiva", e.target.value)} /></div>
            </>
          )}
          {tipo === "emp_goce" && (
            <>
              <div className="field"><label>Cargo</label>
                <input value={data.empCargo} placeholder="Happiness Hero" onChange={(e) => set("empCargo", e.target.value)} /></div>
              <div className="field"><label>Fecha de ingreso</label>
                <input type="date" value={data.empFechaInicio} onChange={(e) => set("empFechaInicio", e.target.value)} /></div>
              <div className="field-row">
                <div className="field"><label>Período laboral — inicio</label>
                  <input type="date" value={data.vacPeriodoInicio} onChange={(e) => set("vacPeriodoInicio", e.target.value)} /></div>
                <div className="field"><label>Período laboral — fin</label>
                  <input type="date" value={data.vacPeriodoFin} onChange={(e) => set("vacPeriodoFin", e.target.value)} /></div>
              </div>
            </>
          )}
          {tipo === "emp_bono_estrella" && (
            <div className="field"><label>Rol / puesto evaluado</label>
              <input value={data.empRol} placeholder="Happiness Hero" onChange={(e) => set("empRol", e.target.value)} /></div>
          )}
          {tipo === "emp_adelanto" && (
            <>
              <div className="field-row">
                <div className="field"><label>Monto total solicitado (Q)</label>
                  <input value={data.adelMonto} placeholder="7,691.50" onChange={(e) => set("adelMonto", e.target.value)} /></div>
                <div className="field"><label>Fecha del depósito</label>
                  <input type="date" value={data.adelFechaDeposito} onChange={(e) => set("adelFechaDeposito", e.target.value)} /></div>
              </div>
              <div className="field-row">
                <div className="field"><label>Número de cuotas</label>
                  <input value={data.adelCuotas} placeholder="21" onChange={(e) => set("adelCuotas", e.target.value)} /></div>
                <div className="field"><label>Periodicidad</label>
                  <PanelSeg size="sm" value={data.adelPeriodicidad} onChange={(v) => set("adelPeriodicidad", v)}
                    options={[{ value: "Quincenal", label: "Quincenal" }, { value: "Mensual", label: "Mensual" }]} /></div>
              </div>
              <div className="field">
                <label>Monto por cuota (Q)</label>
                <input value={data.adelCuotaMonto} placeholder="se calcula solo" onChange={(e) => set("adelCuotaMonto", e.target.value)} />
                <div className="footnote">Si lo dejas vacío se calcula dividiendo el monto total entre el número de cuotas.</div>
              </div>
            </>
          )}
        </div>}

        {/* ─── Secciones editables ─── */}
        <SectionsEditor edits={editsForTipo} />

        {/* ─── Spacio AM (rarely changes) ─── */}
        {!isCarta && <details className="section" style={{ marginTop: 22 }}>
          <summary>
            <span className="num">{(isServicios || isEmpleado || isArq) ? "05" : isJuridica ? "07" : "06"}</span> Datos de Spacio AM
          </summary>
          <div className="field">
            <label>Nombre del representante</label>
            <input
              value={data.contratanteNombre}
              onChange={(e) => set("contratanteNombre", e.target.value.toUpperCase())}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Edad</label>
              <input
                value={data.contratanteEdad}
                onChange={(e) => set("contratanteEdad", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Estado civil</label>
              <input
                value={data.contratanteEstado}
                onChange={(e) => set("contratanteEstado", e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label>DPI / CUI</label>
            <input
              value={data.contratanteDPI}
              onChange={(e) => set("contratanteDPI", e.target.value)}
            />
          </div>
          {(isCohosting || isEmpleado || isServicios || isArq) && (
            <>
              <div className="field">
                <label>Fecha del acta notarial</label>
                <input
                  value={data.actaFecha}
                  onChange={(e) => set("actaFecha", e.target.value)}
                />
              </div>
              <div className="field">
                <label>Notario</label>
                <input
                  value={data.actaNotario}
                  onChange={(e) => set("actaNotario", e.target.value)}
                />
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Reg. número</label>
                  <input
                    value={data.regNumero}
                    onChange={(e) => set("regNumero", e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Folio</label>
                  <input
                    value={data.regFolio}
                    onChange={(e) => set("regFolio", e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Libro</label>
                  <input
                    value={data.regLibro}
                    onChange={(e) => set("regLibro", e.target.value)}
                  />
                </div>
              </div>
            </>
          )}
        </details>}

        {/* ─── Enviar / generar ─── */}
        {!canGenerate && paraEnviar.length > 0 && (
          <div className="faltan-aviso" role="status">
            Para enviar, llena: {paraEnviar.length > 1 ? paraEnviar.slice(0, -1).join(", ") + " y " + paraEnviar[paraEnviar.length - 1] : paraEnviar[0]}.
          </div>
        )}
        {canGenerate && faltan.length > 0 && (
          <div className="faltan-aviso" role="status">
            {faltan.length === 1 ? "Falta 1 dato" : `Faltan ${faltan.length} datos`} en el contrato:{" "}
            {faltan.slice(0, 4).join(", ").toLowerCase()}{faltan.length > 4 ? " y más" : ""}.
            {" "}Se ven en color en la hoja.
          </div>
        )}
        <button
          className="btn-primary"
          disabled={generating || generatingDocx || !canGenerate}
          onClick={() => (isCarta ? setCartaOpen(true) : setSendOpen(true))}
        >
          <Star size={11} color="currentColor" />
          {isCarta ? "Firmar carta" : "Enviar para firma"}
        </button>
        <button
          className="btn-secondary"
          disabled={generating || generatingDocx || !canGenerate}
          onClick={generatePDF}
        >
          {generating ? "Generando…" : "PDF"}
        </button>
        <button
          className="btn-secondary"
          disabled={generating || generatingDocx || !canGenerate}
          onClick={generateDocx}
          title="Descarga un .docx que puedes subir a Google Drive y abrir con Google Docs para editar libremente."
        >
          {generatingDocx ? "Generando…" : "Google Docs (.docx)"}
        </button>

        {!isCarta && <button
          className="btn-secondary"
          disabled={generating || generatingDocx}
          onClick={() => setDatosOpen(true)}
          title="Envía un correo pidiendo los datos que faltan para redactar el documento."
        >
          Pedir datos
        </button>}

        {isCarta ? (
        <div className="footnote">
          La carta la firma solo Spacio AM: al firmar queda registrada en Documentos
          y se descarga el PDF, listo para entregar. Puedes editar el texto
          directamente sobre la hoja.
        </div>
        ) : (
        <div className="footnote">
          La opción principal envía el contrato por correo para revisión y firma
          electrónica; el PDF y el .docx quedan disponibles para uso interno.
          El contrato se previsualiza a la derecha (abajo en el teléfono).{" "}
          <span className="solo-pc">Puedes editar cualquier texto directamente sobre el documento antes de generarlo.
          Las áreas con tinte ámbar son editables.</span>
          <span className="solo-tactil">Para cambiar el texto de una cláusula, ábrela en «Secciones del documento».</span>{" "}
          El PDF se descarga con la fecha del día.
        </div>
        )}
      </aside>

      {/* ─── Viewer ─── */}
      <main className="viewer">
        <DocViewer>
          <div id="contract-doc">
            <ContractDoc
              tipo={tipo}
              data={data}
              custom={custom}
              setCustom={setCustom}
              edits={editsForTipo}
              onEdit={setClauseEdit}
              onReset={resetClauseEdit}
            />
          </div>
        </DocViewer>
      </main>

      <SendModal
        open={sendOpen}
        tipo={tipo}
        data={data}
        custom={custom}
        edits={editsForTipo}
        sugerido={isArq ? data.arqNombre : isEmpleado ? data.empNombre : isCohosting ? (isJuridica ? data.repNombre : data.duenoNombre) : data.prestadorNombre}
        onClose={() => setSendOpen(false)}
        onSent={(doc, res) => { setSendOpen(false); if (onSent) onSent(doc, res); else setToast(res && res.programado ? (res.ok ? "Envío programado para el " + res.etiqueta + "." : "No se pudo programar el envío. Ábrelo en Documentos y usa Enviar ahora.") : res && res.ok === false ? "El correo NO salió para " + (res.fallidos || []).join(", ") + ". Ábrelo en Documentos y usa Reenviar." : "Correo de firma enviado a " + ((res && res.enviados) || []).join(", ")); }}
      />

      {window.CartaSignModal && (
        <window.CartaSignModal open={cartaOpen} data={data} edits={editsForTipo}
          onClose={() => setCartaOpen(false)}
          onDone={(doc, res) => { setCartaOpen(false); if (onSent) onSent(doc, res); else setToast("Carta firmada por Spacio AM · " + doc.folio + ". El PDF se descargó."); }} />
      )}

      <DataRequestModal
        open={datosOpen}
        tipo={tipo}
        sugerido={isArq ? data.arqNombre : isEmpleado ? data.empNombre : isCohosting ? (isJuridica ? data.repNombre : data.duenoNombre) : data.prestadorNombre}
        onClose={() => setDatosOpen(false)}
        onSent={(correo) => { setDatosOpen(false); setToast("Solicitud de datos enviada a " + correo + "."); }}
      />

      <Toast message={toast} onDone={() => setToast("")} />
    </div>
  );
}

/* ─── Scales the document so it fits the viewer area ─── */
function DocViewer({ children }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);

  React.useLayoutEffect(() => {
    const update = () => {
      if (!outer.current || !inner.current) return;
      const parent = outer.current.parentElement;
      if (!parent) return;
      /* Ronda de Docs (31-dic-2026): en el teléfono se restaban 96 px fijos aunque el visor solo tiene 12 px de
         cada lado, y el contrato salía al 34 % en un iPhone SE. Ahí se usa todo el ancho útil; en la computadora, igual. */
      const cs = getComputedStyle(parent);
      const util = parent.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
      const avail = window.matchMedia("(max-width: 860px)").matches ? util : parent.clientWidth - 96;
      if (avail <= 0) return;
      const s = Math.min(1, avail / 816);
      setScale(s);
      setHeight(inner.current.scrollHeight * s);
    };
    update();
    const ro = new ResizeObserver(update);
    if (outer.current?.parentElement) ro.observe(outer.current.parentElement);
    if (inner.current) ro.observe(inner.current);
    window.addEventListener("resize", update);
    // run once more after fonts/layout settle
    const t = setTimeout(update, 300);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      clearTimeout(t);
    };
  }, [children]);

  return (
    <div ref={outer} style={{ width: 816 * scale, height, position: "relative" }}>
      <div
        ref={inner}
        className="doc-viewer-inner"
        style={{
          width: 816,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          position: "absolute",
          top: 0, left: 0,
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}
      >
        {children}
      </div>
    </div>
  );
}

Object.assign(window, { Generator, Toast, DocViewer });

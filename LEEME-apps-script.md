# LEEME — Backend de Contratos Spacio AM

Instrucciones para instalar `apps-script-contratos.txt` como Web App de Google Apps Script.
Cuenta que lo aloja: **jforce15@gmail.com** (con permiso para enviar como `hola@spacioam.com`).

---

## 1 · Crear el proyecto

1. Entra a **https://script.google.com** con `jforce15@gmail.com`.
2. **Nuevo proyecto** → renómbralo `Contratos Spacio AM`.
3. Borra todo el contenido de `Code.gs` y pega el código completo de
   `apps-script-contratos.txt`.
4. Guarda (⌘S / Ctrl+S).

> El código **no** lleva datos sensibles escritos: el token, los ids de la hoja y de la
> carpeta viven en las **Propiedades del script**. El paso siguiente las siembra.

---

## 2 · Sembrar las propiedades y autorizar

1. En la barra de funciones del editor elige **`instalar`** y pulsa **▷ Ejecutar**.
2. Google pedirá autorización: **Revisar permisos → elegir la cuenta →
   Avanzado → Ir a Contratos Spacio AM (no seguro) → Permitir**.
   (Ese aviso es normal: el script es tuyo y no está publicado en el Marketplace.)
3. Al terminar, mira el **Registro de ejecución**. Debe decir que las hojas se crearon
   y que el alias `hola@spacioam.com` está disponible.

Eso crea en la hoja de cálculo cinco pestañas con formato legible:

| Pestaña | Qué guarda |
|---|---|
| `CONTRATOS` | Una fila por documento: folio, fechas, firmantes, estado, certificado, ruta en Drive |
| `FIRMAS` | Una fila por firmante: parte, nombre, correo, método, huella del documento |
| `DOCUMENTOS` | El documento completo en JSON — es lo que hace que el enlace de firma funcione en cualquier dispositivo. Va en trozos guardados como texto, así la hoja no les cambia nada |
| `PERMISOS` | Quién puede generar, firmar y administrar |
| `FIRMAS_GUARDADAS` | La firma que cada usuario decidió guardar para futuros contratos |

### Ver o cambiar las propiedades

**Configuración del proyecto** (el engranaje ⚙ de la izquierda) → **Propiedades del script**:

| Clave | Valor |
|---|---|
| `TOKEN` | *(secreto: se pone solo aquí, nunca en el código ni en GitHub)* |
| `SHEET_ID` | `1r__zfIAFLr6mxcuAN6HwQF1OmLTG-lce-jv_naGRDVU` |
| `FOLDER_ID` | `1GzxF5El3YaT0UVZLMBeRIfwXgzZxyqSa` |
| `FROM_EMAIL` | `hola@spacioam.com` |
| `FROM_NAME` | `Spacio AM` |
| `OWNER` | `jovalle@spacioam.com` |

Cambiar el token o mover la carpeta se hace **aquí**, no en el código.

---

## 3 · Confirmar el alias del remitente

Para que los correos salgan como **Spacio AM \<hola@spacioam.com\>** y no como
`jforce15@gmail.com`, el alias debe estar verificado en esa cuenta:

Gmail (jforce15@gmail.com) → **Configuración → Ver todos los ajustes → Cuentas e importación
→ "Enviar como"** → debe aparecer `hola@spacioam.com`.

Si no aparece, agrégalo ahí (Google manda un correo de confirmación) y vuelve a ejecutar
`instalar()`. El script detecta el alias solo: si está, lo usa; si no, envía desde la cuenta
base con *responder a* `hola@spacioam.com`, sin fallar.

---

## 4 · Publicar el Web App

1. Arriba a la derecha: **Implementar → Nueva implementación**.
2. Tipo (engranaje ⚙ junto a "Seleccionar tipo") → **Aplicación web**.
3. Configura:
   - **Descripción:** `v1`
   - **Ejecutar como:** *Yo (jforce15@gmail.com)*
   - **Quién tiene acceso:** **Cualquier persona**
4. **Implementar** → copia la **URL del web app** (termina en `/exec`).

> "Cualquier persona" es indispensable: el firmante abre el enlace del correo sin
> iniciar sesión en Google. La seguridad la da la sesión de cada persona, que el script comprueba en cada acción.

### Cada vez que edites el código

**Implementar → Administrar implementaciones → ✏️ (lápiz) → Versión: Nueva versión → Implementar.**
Así la URL **no cambia**. Si en cambio creas una implementación nueva, la URL cambia y hay
que volver a pegarla en el app.

---

## 5 · Conectar el web app

En **docs.spacioam.com** → menú de perfil → **Setup → Base de datos y archivo**:

1. Pega la URL `/exec` en **URL del Web App**.
2. Guarda. El estado debe decir **Conectada**.

*(Ya tienes una URL pegada y en estado "Conectada". Si la vuelves a implementar como
versión nueva, no hace falta tocar nada.)*

---

## 6 · Probar que funciona

En el editor de Apps Script, ejecuta estas funciones y mira el registro:

| Función | Qué comprueba |
|---|---|
| `diagnostico()` | Acceso a la hoja y a la carpeta, alias disponibles, cuota de correos, token cargado |
| `pruebaCorreo()` | Manda un correo real al administrador principal |

Después, desde el web app:

1. Genera un contrato de prueba y envíalo a firma → debe aparecer una fila en `CONTRATOS`.
2. Abre el enlace `?firmar=…` **en otro dispositivo** → el documento debe cargar
   (eso confirma que `DOCUMENTOS` está funcionando).
3. Firma → el PDF con certificado debe llegar a Drive, en
   `Contratos firmados / 2026 / 08 Agosto / <categoría>`.

---

## 7 · Qué hace cada acción

El web app envía `POST` con el cuerpo en JSON. Las páginas todavía mandan `token`, pero ya no cuenta.

| Acción | Para qué |
|---|---|
| `ping` | Comprobar que el endpoint responde |
| `upsertContrato` | Escribe/actualiza la fila del documento en `CONTRATOS` y sus filas en `FIRMAS` (busca por folio: no duplica). Si el documento está en `DOCUMENTOS`, el servidor arma las filas desde él (`filasDoc_`) |
| `guardarDoc` | Guarda el documento completo en `DOCUMENTOS`. **Conserva lo que no llega**: un campo, una llave de `data` (p. ej. el DPI) o una firma que falte en lo que manda el cliente no se borra. El folio, el tipo, los firmantes, las firmas y el certificado salen siempre de la hoja; si trae una firma nueva, entra una sola y con el permiso de ponerla |
| `crearDoc` | Crea el documento nuevo. Si el id ya existe (reintento), no lo pisa. Nace sin firmas de la otra parte |
| `cambiarDoc` | Cambia solo campos sueltos (nombre, estado, motivo, propiedad, envío, correo de firma) y agrega notas al historial. Nunca toca `data` ni las firmas, y no da por firmado un documento. Para cambiar el correo de quien firma, se cancela y se crea otro |
| `firmar` | Agrega solo una firma (de un firmante o de Spacio AM) y calcula el estado y el certificado. Si esa firma ya estaba, responde ok sin cambiar nada. Sin sesión solo vale para la firma de un firmante de afuera |
| `listarDocs` | Devuelve los documentos que le tocan a quien entró: `parcial: true` si no son todos, y `yo` con sus permisos |
| `getDoc` | Devuelve un documento por id — lo usa el enlace `?firmar=` |
| `borrarDoc` | Elimina un documento del registro (permiso «Administrar el registro») |
| `enviarCorreo` | Manda el correo HTML (con PDF adjunto opcional) |
| `archivarPDF` | Sube el PDF firmado a Drive, creando año / mes / categoría |
| `permisos` | El administrador principal lee y guarda los de todos; los demás leen los suyos |
| `firmaGuardada` | Lee, guarda o borra la firma reutilizable de quien entró (cada quien la suya) |

Todas piden además la sesión de quien entró (`js/sa-sesion.js` la agrega sola) o la llave del robot. Sin ella solo pasan
`ping`, `enlace` y lo que necesita quien firma con su enlace: `getDoc`, `firmar` y la copia de su documento (`firmaExterna_`).

Con sesión, cada quien ve y cambia según su papel (`capacidades_` y `permitido_` en `Código.js`); si no le toca, responde
`sin_permiso`. Lo cuida `.github/papeles.js`.

Los adelantos de Epi nacen con folio `SAM-E…`, un solo firmante y estado «enviado». Cada persona puede pedir 10 al día y un
administrador de Epi crear 60 (`ADELANTOS_DIA_`); al pasar, responde `tope_dia`.

De los envíos programados de un documento sale solo el grupo más nuevo. Una fila que lleva más de 15 minutos «preparando» pasa a
«error».

El `GET` solo responde `ping` y `getDoc` con el id del enlace. Lo cuida `.github/lecturas.js`.

---

## 8 · Pendiente en el web app

El backend queda completo, pero el app **todavía no lo llama** para todo. Hoy escribe en
`CONTRATOS`/`FIRMAS` y guarda el resto en el navegador. Falta conectar:

- `guardarDoc` al enviar y al firmar cada documento.
- `getDoc` cuando la URL trae `?firmar=` y el documento no está en el navegador local
  — **esto es lo que hace que el enlace del correo funcione para cualquier persona.**
- `enviarCorreo` en lugar de solo previsualizar.
- `archivarPDF` al completarse las firmas.
- `permisos` y `firmaGuardada` en lugar de `localStorage`.

Dime cuando tengas la URL implementada y lo conecto todo.

---

## 9 · Seguridad y límites

- El **token** ya no protege nada: deciden la sesión de cada persona, la llave del robot y el enlace de
  quien firma. Las páginas lo siguen mandando hasta que se quite de todas.
- *Ejecutar como: yo* hace que los correos salgan de tu cuenta y que el script acceda a la
  hoja y a la carpeta sin que el firmante inicie sesión.
- **Cuota de Gmail:** 500 correos/día en cuentas gratuitas (`@gmail.com`), 1,500 en
  Workspace. `diagnostico()` te dice cuántos quedan hoy.
- Apps Script tolera ~6 min por ejecución; los PDF se suben en base64, así que conviene
  mantenerlos por debajo de ~10 MB.

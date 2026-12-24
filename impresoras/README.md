# Panel de impresoras Bambu Lab (P1S y A1)

Puente local que se conecta por **MQTT/TLS (puerto 8883)** a cada impresora y muestra un panel web.

## Qué incluye
- **En vivo:** estado, pieza, progreso, capa, tiempo restante, temperaturas (con gráfico de 10 min), ventiladores, Wi-Fi, AMS (color, material, % de cada bobina y cuál se usa) y avisos de error.
- **Detalle de la impresión:** etapa actual (calentando, nivelando, cambiando filamento, pausada por falta de filamento, etc.), hora estimada de fin, origen del trabajo (nube o red local), tarjeta SD, timelapse, boquilla instalada (diámetro y tipo), versión de firmware de la impresora y del AMS, humedad del AMS y tiempo de secado.
- **Avisos de la impresora (HMS):** cada aviso se muestra con su código (dos enlaces a la wiki de Bambu, porque según el código la página está en una u otra sección). No hay una tabla propia de textos.
- **Controles:** luces, pausar, reanudar, cancelar y velocidad (cancelar y pausar piden confirmación).
- **Avisos:** sonido y notificación (botón "Sonido") y una pestaña **Avisos** con el historial de notificaciones, que se registran aunque el panel esté cerrado (`data/eventos.json`). Los avisos HMS de la impresora son discretos (quedan en la lista y se ven en pantalla, pero sin sonido ni notificación del navegador). Se genera un aviso cuando una impresión termina, falla o se pausa, cuando salta un error, se pierde la conexión o queda poco filamento (botón "Avisos").
- **Historial con filtros:** por período (hoy, 7 o 30 días, este mes, fechas a elección), impresora, resultado y búsqueda por pieza o material. Los totales y la descarga a Excel respetan los filtros. Cada impresión se guarda con pieza, impresora, duración, resultado y material. Se guarda en `data/historial.json` mientras el puente está encendido.
- **Filamento:** del AMS y también del carrete externo (A1 sin AMS). Sin AMS, la impresora solo informa el filamento si lo cargaste en su pantalla o en Bambu Studio.
- **Vista 3D del trabajo** (botón "Ver modelo 3D"): baja el archivo `.3mf` de la impresora por FTPS (puerto 990, mismo código de acceso) y muestra la imagen de la placa y el modelo para girar con el mouse o el dedo. Sirve cuando el trabajo se mandó desde Bambu Studio o la nube; si se imprime desde la tarjeta SD o el archivo ya no está en la impresora, avisa que no lo encontró. Un `.stl` suelto no se puede mostrar: la impresora solo recibe el `.3mf` ya procesado.
- **Cámara en vivo** (botón "Ver cámara" en cada tarjeta).

## Configurar las impresoras desde el panel
La pestaña **Configuración** permite agregar, editar, quitar y **probar la conexión** de cada impresora sin tocar archivos. Los cambios se aplican al instante, sin reiniciar. Guarda `config.json` (con una copia en `config.json.bak`, que también está en `.gitignore` porque contiene los códigos). Los códigos de acceso nunca se muestran en el panel: al editar, dejar el campo vacío conserva el actual. Requiere estar en la computadora del puente o tener un `"pin"` en `config.json`. El puerto y el PIN siguen cambiándose en `config.json` (hace falta reiniciar).

## Requisitos en cada impresora
1. Misma red Wi-Fi que la computadora. Anotar **IP**, **número de serie** y **código de acceso** (pantalla → Configuración → WLAN).
2. **Modo LAN** activado y, en firmwares nuevos, **modo desarrollador** (sin eso pueden rechazar comandos o la conexión).

## Uso en la notebook
- **Windows:** doble clic en `iniciar-windows.bat`. **Mac:** `iniciar.command`. **Linux:** `./iniciar.sh`.
- La primera vez instala lo necesario y pregunta IP, serial y código (se repite con `node configurar.js`). Hace falta [Node.js](https://nodejs.org) 18+.

## Instalarlo como app
El panel se puede instalar como una app, con su ícono (un cubo) y ventana propia:
- **Computadora (Chrome o Edge):** abrí `http://localhost:3000` en la computadora del puente y tocá **"Instalar app"** (arriba a la derecha) o el ícono de instalar de la barra de direcciones.
- **Celular o computadora usando la dirección de red** (`http://192.168...`): los navegadores solo ofrecen la instalación completa en `localhost` o en https. Desde ahí, menú del navegador → **"Agregar a pantalla de inicio"**: crea un acceso directo con el ícono que abre el panel.
- **iPhone/iPad:** Compartir → **Agregar a pantalla de inicio**.
La app abre el panel del puente, así que el puente tiene que estar encendido (ver abajo cómo hacer que arranque solo). No guarda datos en el dispositivo.

## Que arranque solo al prender la computadora
Así el historial no se pierde por olvidarte de abrirlo (corre sin ventana; el registro queda en `data/puente.log`).
- **Windows:** doble clic en `instalar-inicio-windows.bat` (se quita con `desinstalar-inicio-windows.bat`, que además lo detiene).
- **Mac:** `./instalar-inicio-mac.command` (quitar: `./instalar-inicio-mac.command quitar`).
- **Linux:** `./instalar-inicio-linux.sh` (quitar: `./instalar-inicio-linux.sh quitar`).
Antes hay que haber configurado las impresoras una vez (con `iniciar-windows.bat`/`iniciar.sh`). Si el puente ya está corriendo, un segundo arranque avisa que el puerto está ocupado.

## Uso en el teléfono
- Con el puente corriendo en la notebook, abrir en el teléfono (misma Wi-Fi) la dirección "Desde el teléfono" que muestra al iniciar.
- Todo en Android: Termux → `pkg install nodejs git` → `cd impresoras` → `./iniciar.sh`.

## Si la vista 3D no encuentra el archivo
Corré `node diagnostico-ftp.js` en la carpeta `impresoras`: dice si la conexión FTPS funciona y qué archivos hay en cada impresora.

## Silenciar un aviso que la impresora no muestra
Lo más simple: en el panel, botón **silenciar** junto al código (en la tarjeta o en la pestaña Avisos). Se guarda en `data/ignorados.json` y se puede revertir con "volver a avisar". Si preferís editar el archivo:
Algunos códigos HMS son registros internos que la pantalla de la impresora no muestra. Para que el panel no los cuente ni avise, agregá en `config.json` (junto a `"puerto"`):
```json
"ignorar_hms": ["0500_0500_0001_0031"],
```
y reiniciá el puente.

## Seguridad
- `config.json` tiene los códigos de acceso y `data/` el historial: ambos están en `.gitignore` (el repo es público). Nunca los subas.
- Ver el estado no requiere clave, pero **los controles** sí: sin `"pin"` en `config.json` solo funcionan desde la computadora del puente; con `"pin"` funcionan desde cualquier equipo que lo sepa.
- Para que nadie más en tu Wi-Fi vea el panel: `"escuchar": "127.0.0.1"`.

## Estructura
```
server.js          arranque
src/config.js      lectura y validación de config.json
src/impresora.js   conexión MQTT, estado, temperaturas y comandos
src/flota.js       conjunto de impresoras en marcha (alta/baja en vivo)
src/probar.js      prueba de conexión desde la configuración
src/historial.js   registro de impresiones + CSV
src/modelo3d.js    vista 3D (FTPS + lectura del .3mf)
src/eventos.js     avisos guardados
src/camara.js      video de la cámara (puerto 6000)
src/servidor.js    HTTP: panel, API y permisos
public/            panel (index.html, app.css, app.js, visor3d.js) y app instalable (manifest.json, sw.js, íconos)
public/vendor/     three.js (licencia MIT, incluido para funcionar sin internet)
configurar.js      asistente de configuración
```

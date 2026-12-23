# Panel de impresoras Bambu Lab (P1S y A1)

Puente local que se conecta por **MQTT/TLS (puerto 8883)** a cada impresora y muestra un panel web.

## Qué incluye
- **En vivo:** estado, pieza, progreso, capa, tiempo restante, temperaturas (con gráfico de 10 min), ventiladores, Wi-Fi, AMS (color, material, % de cada bobina y cuál se usa) y avisos de error.
- **Controles:** luces, pausar, reanudar, cancelar y velocidad (cancelar y pausar piden confirmación).
- **Avisos:** sonido y notificación cuando una impresión termina, falla o se pausa, cuando salta un error, se pierde la conexión o queda poco filamento (botón "Avisos").
- **Historial:** cada impresión (pieza, impresora, duración, resultado, material) con totales por impresora y descarga a Excel. Se guarda en `data/historial.json` mientras el puente está encendido.
- **Cámara en vivo** (botón "Ver cámara" en cada tarjeta).

## Requisitos en cada impresora
1. Misma red Wi-Fi que la computadora. Anotar **IP**, **número de serie** y **código de acceso** (pantalla → Configuración → WLAN).
2. **Modo LAN** activado y, en firmwares nuevos, **modo desarrollador** (sin eso pueden rechazar comandos o la conexión).

## Uso en la notebook
- **Windows:** doble clic en `iniciar-windows.bat`. **Mac:** `iniciar.command`. **Linux:** `./iniciar.sh`.
- La primera vez instala lo necesario y pregunta IP, serial y código (se repite con `node configurar.js`). Hace falta [Node.js](https://nodejs.org) 18+.

## Uso en el teléfono
- Con el puente corriendo en la notebook, abrir en el teléfono (misma Wi-Fi) la dirección "Desde el teléfono" que muestra al iniciar.
- Todo en Android: Termux → `pkg install nodejs git` → `cd impresoras` → `./iniciar.sh`.

## Seguridad
- `config.json` tiene los códigos de acceso y `data/` el historial: ambos están en `.gitignore` (el repo es público). Nunca los subas.
- Ver el estado no requiere clave, pero **los controles** sí: sin `"pin"` en `config.json` solo funcionan desde la computadora del puente; con `"pin"` funcionan desde cualquier equipo que lo sepa.
- Para que nadie más en tu Wi-Fi vea el panel: `"escuchar": "127.0.0.1"`.

## Estructura
```
server.js          arranque
src/config.js      lectura y validación de config.json
src/impresora.js   conexión MQTT, estado, temperaturas y comandos
src/historial.js   registro de impresiones + CSV
src/camara.js      video de la cámara (puerto 6000)
src/servidor.js    HTTP: panel, API y permisos
public/            panel (index.html, app.css, app.js)
configurar.js      asistente de configuración
```

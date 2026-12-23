# Panel de impresoras Bambu Lab (P1S y A1)

Puente local que se conecta por **MQTT/TLS (puerto 8883)** a cada impresora y muestra su estado en una página web
(progreso, temperaturas, capas, tiempo restante, ventiladores, AMS, avisos). Solo lectura.

## Requisitos en cada impresora
1. Conectada a tu red Wi-Fi. En la pantalla: Configuración → Red → anotar la **IP** y el **código de acceso**.
2. **Modo LAN** activado (o "Desarrollador/LAN only" según firmware) para que acepte MQTT local.
3. El **número de serie** (en la pantalla o en Bambu Studio / Handy).

## Uso en la notebook
- **Windows:** doble clic en `iniciar-windows.bat`.
- **Mac:** doble clic en `iniciar.command`. **Linux:** `./iniciar.sh`.

La primera vez instala lo necesario y pregunta IP, serial y código de cada impresora (se puede volver a correr con `node configurar.js`). Hace falta [Node.js](https://nodejs.org) 18 o más.

## Uso en el teléfono
- **Lo más simple:** dejá el puente corriendo en la notebook y, desde el teléfono en la misma Wi-Fi, abrí la dirección "Desde el teléfono" que muestra al iniciar (ej. `http://192.168.0.20:3000`). Después podés "Agregar a pantalla de inicio".
- **Todo en el teléfono (Android):** instalar Termux (desde F-Droid), y ahí:
  `pkg install nodejs git`, bajar este repo, `cd impresoras`, `./iniciar.sh`, y abrir `http://localhost:3000` en el navegador.

`config.json` tiene los códigos de acceso: está en `.gitignore` (el repo es público), nunca lo subas. El panel no muestra esos códigos,
pero cualquiera en tu Wi-Fi con la dirección puede ver el estado; para evitarlo poné `"escuchar": "127.0.0.1"`.

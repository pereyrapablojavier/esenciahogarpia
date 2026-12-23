# Panel de impresoras Bambu Lab (P1S y A1)

Puente local que se conecta por **MQTT/TLS (puerto 8883)** a cada impresora y muestra su estado en una página web
(progreso, temperaturas, capas, tiempo restante, ventiladores, AMS, avisos). Solo lectura.

## Requisitos en cada impresora
1. Conectada a tu red Wi-Fi. En la pantalla: Configuración → Red → anotar la **IP** y el **código de acceso**.
2. **Modo LAN** activado (o "Desarrollador/LAN only" según firmware) para que acepte MQTT local.
3. El **número de serie** (en la pantalla o en Bambu Studio / Handy).

## Uso
```bash
cd impresoras
npm install
cp config.example.json config.json   # completar IP, serial y código de cada impresora
npm start
```
Abrir http://127.0.0.1:3000. Para verlo desde el celular en la misma red, poner `"escuchar": "0.0.0.0"` en `config.json`.

`config.json` tiene los códigos de acceso: está en `.gitignore` (el repo es público), **nunca lo subas**.
El puente tiene que correr en una máquina dentro de tu red (PC, Raspberry); no puede estar en GitHub Pages.

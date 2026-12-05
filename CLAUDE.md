# PIA — Esencia Hogar (app de gestión)

Web app para dos usuarios (el dueño y su socia) de un emprendimiento que vende piezas 3D, cerámica y aromas. Gestiona stock (filamentos, insumos, productos terminados), productos con receta y costo, combos, pedidos y precios por canal de venta. Idioma de la app y del usuario: español (Argentina).

## Arquitectura
- Un solo archivo: `index.html` (HTML + CSS + JS vanilla). `prototipo.html` es un prototipo viejo con datos de ejemplo, no se usa.
- Publicado en GitHub Pages desde `main` (repo público `pereyrapablojavier/esenciahogarpia`). Cada push a `main` se publica solo.
- Datos en Supabase, proyecto `omsqeklrbstoirljrhjb` (región us-west-2). Cliente `supabase-js` v2 por CDN. La clave publicable está en el código a propósito (es pública); la seguridad la da RLS.
- Login con email + contraseña. Todas las tablas tienen RLS con `is_allowed()`, que solo deja pasar los emails de la tabla `allowed_users`. El rol `authenticated` necesita GRANT explícito en cada tabla o función nueva.

## Modelo de datos (schema public)
- `config` (fila id=1: costo_hora, margen_objetivo, packaging), `canales` (comisión % y cargo fijo), `filamentos`, `insumos`.
- `productos`: nombre + `variante` (las variantes son filas distintas con el mismo nombre), `linea` (3D, Cerámica, Aromas, Combo), `stock`, `activo` (archivar = `activo=false`, no se borra), `tags text[]` compartidos por toda la familia de variantes, `es_combo`.
- `producto_filamentos`, `producto_insumos` (receta), `precios` (producto × canal), `combo_componentes` (combo → producto, cantidad).
- `pedidos` (guardan comisión, fijo y packaging del momento) y `pedido_items` (guardan precio_unit, costo_unit y `de_stock`). Así cambiar precios o costos después no altera el historial.

## Lógica en la base (funciones Postgres, security invoker)
- `crear_pedido`, `editar_pedido`, `cancelar_pedido`: descuentan/devuelven stock de forma atómica. Todo pedido nuevo nace Pendiente (descuenta el stock que haya; lo que falta queda en `faltan`, "a producir"). Los estados son Pendiente → Preparando → Listo para enviar → Enviado → Entregado (+ Cancelado), y se avanzan a mano. Editar un pedido conserva su estado, salvo que falte stock: ahí vuelve a Pendiente. Cancelar devuelve stock solo si el estado era Pendiente, Preparando o Listo para enviar.
- `tomar_stock`, `devolver_stock`, `costo_producto`: un combo no tiene stock propio; su disponibilidad es el mínimo entre sus componentes (stock / cantidad), y vender un combo descuenta de cada componente. No hay combos anidados.
- `guardar_producto` (9 argumentos) y `guardar_combo`. Queda una versión vieja de `guardar_producto` con 8 argumentos sin uso (se puede borrar con confirmación del dueño).
- Cambios de esquema: usar migraciones y funciones con `create or replace` (evitar DROP, pide confirmación). Probar lógica de pedidos en un bloque DO que termina en `raise exception` para que haga rollback.

## Cliente (index.html)
- Estado global `S`; `act(fn)` ejecuta, recarga con `load()` y vuelve a pintar con `render()`; `ok(promise)` lanza error si Supabase devuelve error.
- Funciones útiles: `nom(p)`, `activos()`, `costo(p)` (incluye combos), `stockEff(p)`, `neto`, `gananciaPedido` (resta el packaging del pedido), `openModal/closeModal`, `toast`.
- Los buscadores redibujan solo la lista (`drawProds`, `drawArch`, `drawStock`, `drawPed`, `drawPrecios`) para no perder el foco al escribir.
- Los selectores de producto, filamento e insumo son `picker(items,cur,attrs)`: un `<select>` oculto + un `<input>` de búsqueda por fila. **Al leer una fila del DOM (recetas, combos) usar `input[type=number]`, nunca `input` a secas**: tomaba el buscador y los gramos/cantidades se leían siempre como 0/1 (así se perdían recetas y cantidades de combos). Un filamento se muestra siempre con `nomFil(f)` (marca · material · color).
- Página **Ventas** (`vVentas`, tablero aparte de Pedidos). Cada producto vendido es una fila (`ventasFilas`) para poder filtrar por línea; ganancia de la fila = cantidad × (precio × (1 − comisión) − cargo fijo − costo) − la parte del packaging del pedido proporcional a su venta. Grupos por estado: Pendientes = Pendiente · En curso = Preparando, Listo para enviar y Enviado · Realizadas = Entregado · los Cancelados no suman. Filtros: período (fecha del pedido, no hay fecha de entrega), canal y línea; las tarjetas de grupo filtran el detalle. La evolución es por día si lo filtrado abarca hasta 45 días y por mes si abarca más.
- Imágenes: cada producto/variante tiene `productos.imagen_url` (link, no se copia el archivo; las fotos vienen de la Tienda Nube, servidor `dcdn-us.mitiendanube.com`). Se edita en el modal de producto y de combo (campo `#p9`/`#c9`, validado con `urlOk`: solo http(s) sin espacios ni comillas) y se muestra como "Ver foto ↗" en la tarjeta (`linkFoto`). Se guarda con un `update` aparte tras `guardar_producto`/`guardar_combo`. Una variante nueva arranca sin imagen.
- Derechos de autor: el titular es "Esencia Hogar PIA" (todos los derechos reservados, © 2026). Está en el archivo `LICENSE`, en un comentario al inicio de `index.html`, en los `<meta name="author|copyright">`, en el pie `.legal` (constante `LEGAL`, se agrega al final de cada pantalla en `render()`) y en la pantalla de ingreso. No poner datos personales del dueño (nombre real, mail) en estos textos sin que lo pida.
- Links del panel ("Mis links", menú lateral y barra del celular): Instagram, Tienda Nube y TikTok. **Mercado Libre está visible pero deshabilitado ("pronto", atenuado, al tocarlo avisa que falta el link)** hasta que exista la cuenta: para activarlo, pegar la dirección completa en `URL_MERCADO_LIBRE` (junto a `linkFoto`, en `index.html`) y subir `APP_VERSION`; solo se activa si empieza con http(s). La barra del celular está probada con 4 íconos entre 320 y 820 px.
- Menú lateral (`aside`): `.brand` (logo) + `.menu` (secciones `nav` y `.links`, es lo que se desplaza si la pantalla es baja) + `.foot` (correo, Instalar app, **Salir** y versión, siempre fijo abajo). En el celular `.menu` es `display:contents` y el menú pasa a ser la barra inferior. Hay un bloque `@media` de pantallas bajas al **final** del CSS (el orden importa). Al agregar links o secciones al menú, comprobar que Salir siga visible con 600–700 px de alto.
- Estética de la marca: colores #6e6043 / #9b9a9a / crema, tipografías Niramit y Rubik.

## Probar y publicar
- Revisar sintaxis del script: extraer el contenido de `<script>` y correr `node --check`.
- Pruebas rápidas con un DOM simulado en Node (stubs de `supabase`, `document`, `window`) que cargan el script y llaman `render()`.
- Publicar: `git add`, `git commit`, `git push origin main`. Después de un deploy, recargar con Ctrl+F5.
- **Subir `APP_VERSION`** (constante al principio del script de `index.html`) en cada publicación: se muestra como "Versión ..." en el menú y en el login, y los navegadores con una copia vieja guardada muestran el aviso "Hay una versión nueva" al comparar con la publicada. Para saber qué copia ve el usuario, pedirle que lea esa etiqueta.
- App instalable (PWA): `manifest.json`, `sw.js` (service worker mínimo que NO cachea nada, a propósito, para no servir versiones viejas), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` y `apple-touch-icon.png`. **El `id` del manifiesto es `/esenciahogarpia/` y no debe ser relativo (`"./"` es un error):** el navegador resuelve el `id` contra el *origen* (`pereyrapablojavier.github.io`), no contra la carpeta, así que `"./"` le daba a PIA la misma identidad que cualquier otra app instalable de esa cuenta de GitHub Pages y la instalación podía reemplazarla. El botón "Instalar app" (clase `.inst`, menú lateral y barra superior del celular) usa `beforeinstallprompt` en Chrome/Edge y una guía de pasos en Safari (iPhone/Mac); se oculta si ya está instalada. Los íconos son la "P" crema sobre marrón (se regeneran con Pillow).
- Los archivos de la app van en la raíz del repo (`index.html`, `logo.png`, los de la PWA). El estado "Listo para enviar" está entre Preparando y Enviado; `pedidos.descripcion` es texto libre.

## Pendiente / ideas
- Las comisiones de los canales (Mercado Libre 14% + $1500, Tienda Nube 3,5%, Instagram 0) son valores de ejemplo: el dueño debe poner las reales en Precios.
- Posible: respaldo/exportación a Excel, packaging distinto por producto.

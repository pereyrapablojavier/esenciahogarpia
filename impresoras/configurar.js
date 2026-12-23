// Asistente: pregunta los datos de cada impresora y arma config.json
'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q, d) => new Promise((r) => rl.question(d ? `${q} [${d}]: ` : `${q}: `, (a) => r(a.trim() || d || '')));
(async () => {
  console.log('\nConfiguración de impresoras Bambu Lab (IP, serial y código están en la pantalla de cada impresora).\n');
  const impresoras = [];
  for (const [nombre, modelo] of [['P1S', 'P1S'], ['A1', 'A1']]) {
    if ((await ask(`¿Configurar la ${nombre}? (s/n)`, 's')).toLowerCase() !== 's') continue;
    const ip = await ask(`  IP de la ${nombre}`);
    const serial = await ask(`  Número de serie de la ${nombre}`);
    const codigo = await ask(`  Código de acceso de la ${nombre}`);
    impresoras.push({ nombre, modelo, ip, serial, codigo });
  }
  const pin = await ask('PIN para controlar las impresoras desde el celular (Enter = solo desde esta computadora)');
  rl.close();
  if (!impresoras.length) { console.log('Nada para guardar.'); return; }
  fs.writeFileSync(path.join(__dirname, 'config.json'), JSON.stringify({ puerto: 3000, escuchar: '0.0.0.0', ...(pin ? { pin } : {}), impresoras }, null, 2));
  console.log('\nListo: config.json guardado.');
})();

// Visor 3D del trabajo en curso (three.js incluido en /vendor, no necesita internet).
import * as THREE from 'three';
import { OrbitControls } from '/vendor/OrbitControls.js';

const COLORES = [0x6e6043, 0x8a7a55, 0x4f6d5a, 0x7a5a4a, 0x5a6a80];

function aFloat32(b64) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Float32Array(u8.buffer);
}

export function abrirVisor(contenedor, datos) {
  const ancho = () => Math.max(200, contenedor.clientWidth), alto = () => Math.round(ancho() * 0.75);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(ancho(), alto());
  renderer.domElement.style.cssText = 'width:100%;border-radius:8px;display:block;background:#efe9db;touch-action:none';
  contenedor.appendChild(renderer.domElement);

  const escena = new THREE.Scene();
  escena.background = new THREE.Color(0xefe9db);
  escena.add(new THREE.HemisphereLight(0xffffff, 0x998f7a, 1.1));
  const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(1, -1.2, 2); escena.add(sol);

  const [min, max] = datos.bbox;
  const centro = new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  const tam = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 10);

  // cama de 256 mm (P1S y A1) como referencia
  const cama = new THREE.GridHelper(256, 16, 0x9b9a9a, 0xcfc8b6);
  cama.rotation.x = Math.PI / 2; cama.position.set(128, 128, 0); escena.add(cama);

  datos.objetos.forEach((o, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(aFloat32(o.pos), 3));
    g.computeVertexNormals();
    escena.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: COLORES[i % COLORES.length], roughness: 0.7, metalness: 0.05 })));
  });

  const cam = new THREE.PerspectiveCamera(40, ancho() / alto(), 1, 5000);
  cam.up.set(0, 0, 1);                                   // el 3MF tiene Z hacia arriba
  cam.position.set(centro.x + tam * 1.2, centro.y - tam * 1.6, centro.z + tam * 1.1);
  const ctl = new OrbitControls(cam, renderer.domElement);
  ctl.target.copy(centro); ctl.update();

  let vivo = true;
  const dibujar = () => { if (vivo) renderer.render(escena, cam); };
  ctl.addEventListener('change', dibujar);
  const redim = () => { renderer.setSize(ancho(), alto()); cam.aspect = ancho() / alto(); cam.updateProjectionMatrix(); dibujar(); };
  window.addEventListener('resize', redim);
  dibujar();

  return {
    cerrar() {
      vivo = false; window.removeEventListener('resize', redim); ctl.dispose();
      escena.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}

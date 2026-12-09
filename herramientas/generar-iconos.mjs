// Genera los íconos PNG de la PWA (HU-17) sin paquetes de terceros: solo
// node:zlib y node:fs. Ejecutar desde la raíz del repositorio:
//   node herramientas/generar-iconos.mjs
//
// Diseño: la "ventana de lectura" de Cuadre (fondo blanco con filete grueso
// abajo) con un signo "=" dentro: las cuentas cuadran. Fondo verde de la
// paleta. Todo el dibujo queda dentro de la zona segura de los íconos
// adaptables de Android (círculo de radio 40 %), así sirve también como
// ícono "maskable".

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const VERDE = [0x0b, 0x6b, 0x4e];
const BLANCO = [0xff, 0xff, 0xff];
const TINTA = [0x16, 0x23, 0x3a];

/** Figuras en unidades de 0 a 1, de abajo hacia arriba en el orden de pintado. */
const FIGURAS = [
  // Ventana de lectura: esquinas de arriba redondeadas.
  { color: BLANCO, x0: 0.22, y0: 0.31, x1: 0.78, y1: 0.66, radio: 0.04 },
  // Filete grueso de la ventana.
  { color: TINTA, x0: 0.22, y0: 0.62, x1: 0.78, y1: 0.69, radio: 0 },
  // Signo "=".
  { color: TINTA, x0: 0.41, y0: 0.385, x1: 0.59, y1: 0.445, radio: 0.008 },
  { color: TINTA, x0: 0.41, y0: 0.495, x1: 0.59, y1: 0.555, radio: 0.008 },
];

function dentro({ x0, y0, x1, y1, radio }, x, y) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  if (radio === 0) return true;
  const cx = Math.min(Math.max(x, x0 + radio), x1 - radio);
  const cy = Math.min(Math.max(y, y0 + radio), y1 - radio);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radio ** 2;
}

/** Pinta con 4 × 4 muestras por píxel para suavizar los bordes. */
function pintar(tamano) {
  const muestras = 4;
  const pixeles = Buffer.alloc(tamano * tamano * 3);
  for (let py = 0; py < tamano; py += 1) {
    for (let px = 0; px < tamano; px += 1) {
      const suma = [0, 0, 0];
      for (let sy = 0; sy < muestras; sy += 1) {
        for (let sx = 0; sx < muestras; sx += 1) {
          const x = (px + (sx + 0.5) / muestras) / tamano;
          const y = (py + (sy + 0.5) / muestras) / tamano;
          let color = VERDE;
          for (const figura of FIGURAS) if (dentro(figura, x, y)) color = figura.color;
          for (let c = 0; c < 3; c += 1) suma[c] += color[c];
        }
      }
      const i = (py * tamano + px) * 3;
      for (let c = 0; c < 3; c += 1) pixeles[i + c] = Math.round(suma[c] / (muestras * muestras));
    }
  }
  return pixeles;
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloque(tipo, datos) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const tipoYDatos = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(tipoYDatos));
  return Buffer.concat([largo, tipoYDatos, crc]);
}

/** PNG de color verdadero (RGB, 8 bits) según la especificación PNG del W3C. */
function png(tamano) {
  const pixeles = pintar(tamano);
  const filas = Buffer.alloc(tamano * (tamano * 3 + 1));
  for (let y = 0; y < tamano; y += 1) {
    filas[y * (tamano * 3 + 1)] = 0; // Sin filtro.
    pixeles.copy(filas, y * (tamano * 3 + 1) + 1, y * tamano * 3, (y + 1) * tamano * 3);
  }
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(tamano, 0);
  cabecera.writeUInt32BE(tamano, 4);
  cabecera.writeUInt8(8, 8); // Bits por canal.
  cabecera.writeUInt8(2, 9); // RGB.
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque("IHDR", cabecera),
    bloque("IDAT", deflateSync(filas, { level: 9 })),
    bloque("IEND", Buffer.alloc(0)),
  ]);
}

for (const tamano of [192, 512]) {
  const ruta = `icons/icono-${tamano}.png`;
  writeFileSync(ruta, png(tamano));
  console.log(`Generado ${ruta}`);
}

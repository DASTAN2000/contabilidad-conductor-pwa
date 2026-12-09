// Revisa la PWA (HU-17; ADR-004): que el service worker precachee todos los
// archivos de la aplicación y que el manifiesto esté completo. Si se agrega un
// archivo a js/, css/ o icons/ y se olvida en sw.js, esta prueba falla: sin
// él, la aplicación no abriría sin conexión.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const leer = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");

function archivosDe(carpeta) {
  return readdirSync(join(RAIZ, carpeta)).flatMap((nombre) => {
    const ruta = `${carpeta}/${nombre}`;
    return statSync(join(RAIZ, ruta)).isDirectory() ? archivosDe(ruta) : [ruta];
  });
}

function archivosDelServiceWorker() {
  const lista = leer("sw.js").match(/const ARCHIVOS = \[([\s\S]*?)\];/);
  assert.ok(lista, "sw.js debe declarar const ARCHIVOS = [...]");
  return [...lista[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

test("sw.js precachea todos los archivos de la aplicación y solo los que existen", () => {
  const precache = archivosDelServiceWorker();
  const esperados = ["./", "index.html", "manifest.webmanifest", ...archivosDe("css"), ...archivosDe("icons"), ...archivosDe("js")];
  assert.deepEqual([...precache].sort(), [...esperados].sort());
  assert.equal(new Set(precache).size, precache.length, "sin repetidos");
});

test("sw.js tiene una versión en el nombre de la caché (ADR-004)", () => {
  assert.match(leer("sw.js"), /const VERSION = "\d+\.\d+\.\d+";/);
  assert.match(leer("sw.js"), /const CACHE = `cuadre-\$\{VERSION\}`;/);
});

test("el manifiesto permite instalar Cuadre con su ícono (HU-17, criterio 1)", () => {
  const manifiesto = JSON.parse(leer("manifest.webmanifest"));
  assert.equal(manifiesto.name, "Cuadre");
  assert.equal(manifiesto.display, "standalone");
  assert.equal(manifiesto.start_url, "./");
  const tamanos = manifiesto.icons.map((icono) => icono.sizes);
  assert.ok(tamanos.includes("192x192") && tamanos.includes("512x512"), "íconos de 192 y 512");
  assert.ok(manifiesto.icons.some((icono) => icono.purpose === "maskable"), "ícono adaptable");
  for (const icono of manifiesto.icons) {
    assert.ok(existsSync(join(RAIZ, icono.src)), icono.src);
    const png = readFileSync(join(RAIZ, icono.src));
    const [ancho, alto] = icono.sizes.split("x").map(Number);
    assert.equal(png.readUInt32BE(16), ancho, `${icono.src} ancho`);
    assert.equal(png.readUInt32BE(20), alto, `${icono.src} alto`);
  }
  assert.match(leer("index.html"), /<link rel="manifest" href="manifest.webmanifest">/);
});

// Service worker de Cuadre (ADR-004; HU-17). Precachea todos los archivos de
// la aplicación al instalarse y los sirve desde la caché, así funciona sin
// conexión. Nunca toca IndexedDB: actualizar la aplicación no borra datos.
//
// Al publicar una versión nueva hay que cambiar VERSION. El navegador nota
// que sw.js cambió, instala el nuevo y este borra las cachés anteriores.
// La prueba tests/pwa.test.js revisa que ARCHIVOS tenga todos los archivos.

const VERSION = "0.1.0";
const CACHE = `cuadre-${VERSION}`;

const ARCHIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "icons/icono-192.png",
  "icons/icono-512.png",
  "js/app.js",
  "js/datos/almacenamiento.js",
  "js/datos/base.js",
  "js/datos/repositorio.js",
  "js/dominio/carreras.js",
  "js/dominio/configuracion.js",
  "js/dominio/fechas.js",
  "js/dominio/gastos.js",
  "js/dominio/monto.js",
  "js/dominio/respaldo.js",
  "js/dominio/resumen.js",
  "js/dominio/turnos.js",
  "js/ui/actualizacion.js",
  "js/ui/aviso-respaldo.js",
  "js/ui/aviso-turno.js",
  "js/ui/campo-con-miles.js",
  "js/ui/campos.js",
  "js/ui/datos.js",
  "js/ui/dom.js",
  "js/ui/enrutador.js",
  "js/ui/gastos.js",
  "js/ui/historial.js",
  "js/ui/inicio.js",
  "js/ui/pantallas.js",
  "js/ui/registro-carrera.js",
  "js/ui/repositorio.js",
  "js/ui/rutas.js",
  "js/ui/textos.js",
  "js/ui/turno.js",
  "js/ui/turnos.js",
];

// En el equipo del desarrollador se pide primero a la red, para ver los
// cambios sin cambiar la versión; la caché queda para probar sin conexión.
const DESARROLLO = ["localhost", "127.0.0.1"].includes(self.location.hostname);

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      // "reload" evita que la caché HTTP del navegador entregue archivos viejos.
      .then((cache) => cache.addAll(ARCHIVOS.map((ruta) => new Request(ruta, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((nombre) => nombre.startsWith("cuadre-") && nombre !== CACHE).map((nombre) => caches.delete(nombre))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  evento.respondWith(DESARROLLO ? redPrimero(request) : cachePrimero(request));
});

/** La aplicación es una sola página: toda navegación responde con index.html. */
function claveDeCache(request) {
  return request.mode === "navigate" ? "index.html" : request;
}

async function cachePrimero(request) {
  const guardada = await caches.match(claveDeCache(request), { cacheName: CACHE, ignoreSearch: true });
  return guardada ?? fetch(request);
}

async function redPrimero(request) {
  try {
    return await fetch(request, { cache: "no-store" });
  } catch {
    const guardada = await caches.match(claveDeCache(request), { cacheName: CACHE, ignoreSearch: true });
    if (guardada) return guardada;
    throw new Error(`Sin conexión y sin copia de ${request.url}`);
  }
}

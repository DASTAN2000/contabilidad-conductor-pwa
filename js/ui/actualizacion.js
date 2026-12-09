// Instalación sin conexión y actualizaciones (HU-17; ADR-004).
//
// Cuando hay una versión nueva, el service worker la descarga en segundo
// plano y toma el control. La página abierta sigue con la versión anterior
// hasta recargar; en vez de recargar sola (y perder lo que se esté
// escribiendo), muestra un aviso con un botón para cargarla.

import { el } from "./dom.js";

export function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  // La primera instalación también cambia el controlador; eso no es una versión nueva.
  const habiaVersionAnterior = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (habiaVersionAnterior) mostrarAvisoDeVersionNueva();
  });
  navigator.serviceWorker.register("sw.js").catch((error) => {
    // Sin service worker la aplicación funciona igual, pero no sin conexión.
    console.error("No se pudo registrar el service worker", error);
  });
}

function mostrarAvisoDeVersionNueva() {
  if (document.querySelector(".version-nueva")) return;
  const cargar = el("button", { clase: "boton boton-principal", texto: "Cargar", atributos: { type: "button" } });
  cargar.addEventListener("click", () => location.reload());
  const aviso = el(
    "div",
    { clase: "version-nueva", atributos: { role: "status" } },
    el("p", { texto: "Hay una versión nueva de Cuadre. Tus datos no cambian." }),
    cargar,
  );
  document.querySelector(".navegacion")?.before(aviso);
}

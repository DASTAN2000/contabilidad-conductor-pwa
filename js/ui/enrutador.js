// Enrutador de Cuadre: muestra la pantalla que corresponde al hash de la URL.
// Los textos se insertan siempre con textContent (ADR-005).

import { RUTAS, debeEmpezarEnInicio, resolverRuta } from "./rutas.js";
import { pantallas, pantallaNoEncontrada } from "./pantallas.js";

/**
 * Construye la navegación y muestra la pantalla de la URL actual.
 * @param {{ contenedor: HTMLElement, navegacion: HTMLElement }} elementos
 */
export function iniciarEnrutador({ contenedor, navegacion }) {
  construirNavegacion(navegacion);
  const tipoDeNavegacion = performance.getEntriesByType?.("navigation")[0]?.type;
  if (debeEmpezarEnInicio(location.hash, tipoDeNavegacion)) {
    // Sin crear otra entrada en el historial.
    history.replaceState(null, "", `${location.pathname}${location.search}`);
  }
  let control = null;
  const mostrar = () => {
    // La pantalla anterior suelta sus temporizadores y su modo de registro.
    control?.abort();
    control = new AbortController();
    document.body.classList.remove("registrando");
    mostrarRuta(contenedor, navegacion, control.signal);
  };
  window.addEventListener("hashchange", mostrar);
  mostrar();
}

function construirNavegacion(navegacion) {
  const items = RUTAS.map((ruta) => {
    const li = document.createElement("li");
    const enlace = document.createElement("a");
    enlace.href = ruta.hash;
    enlace.dataset.ruta = ruta.id;
    enlace.textContent = ruta.titulo;
    li.append(enlace);
    return li;
  });
  navegacion.replaceChildren(...items);
}

function mostrarRuta(contenedor, navegacion, senal) {
  const ruta = resolverRuta(location.hash);
  const pantalla = ruta ? pantallas[ruta.id] : pantallaNoEncontrada;

  contenedor.replaceChildren(pantalla.crear({ senal }));
  document.title = ruta ? `${ruta.titulo} · Cuadre` : "Cuadre";

  for (const enlace of navegacion.querySelectorAll("a[data-ruta]")) {
    if (ruta && enlace.dataset.ruta === ruta.id) {
      enlace.setAttribute("aria-current", "page");
    } else {
      enlace.removeAttribute("aria-current");
    }
  }

  // Lleva el foco al título para que los lectores de pantalla anuncien el cambio.
  const titulo = contenedor.querySelector("h1");
  if (titulo) {
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

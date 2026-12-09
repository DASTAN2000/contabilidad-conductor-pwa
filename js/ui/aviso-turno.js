// Aviso de turno abierto olvidado (RN-33; HU-02, criterio 9). Lo muestran
// Inicio y Turno. El sistema nunca cierra el turno solo: el aviso solo
// ofrece abrir el cierre con la hora de la última carrera como fin.

import { formatoHora } from "../dominio/fechas.js";
import { el } from "./dom.js";
import { frase } from "./textos.js";

// Estado en memoria mientras la app está abierta.
let cierreSolicitado = null;
const turnosDescartados = new Set();

/** Inicio pide abrir el cierre en la pantalla Turno con la hora sugerida. */
export function solicitarCierre(instanteSugerido) {
  cierreSolicitado = { instanteSugerido };
}

/** Turno toma la solicitud una sola vez. */
export function tomarCierreSolicitado() {
  const solicitud = cierreSolicitado;
  cierreSolicitado = null;
  return solicitud;
}

/**
 * Crea el aviso, o null si no hay que mostrarlo.
 * @param {object} turno
 * @param {{ ultimaActividad: string, finSugerido: string|null } | null} aviso De avisoDeTurnoAbierto.
 * @param {(instanteSugerido: string|null) => void} alCerrar
 */
export function crearAvisoDeTurnoAbierto(turno, aviso, alCerrar) {
  if (!aviso || turnosDescartados.has(turno.id)) return null;

  const texto = aviso.finSugerido
    ? `Tu turno sigue abierto. La última carrera fue a las ${formatoHora(aviso.finSugerido)}`
    : `Tu turno sigue abierto desde las ${formatoHora(turno.inicio)} y no tiene carreras`;
  const cerrar = el("button", { clase: "boton boton-principal", texto: "Cerrar el turno", atributos: { type: "button" } });
  const seguir = el("button", { clase: "boton boton-secundario", texto: "Sigo trabajando", atributos: { type: "button" } });
  const contenedor = el(
    "div",
    { clase: "aviso-turno", atributos: { role: "region", "aria-label": "Turno abierto" } },
    el("p", { texto: frase(texto) }),
    el("div", { clase: "acciones" }, seguir, cerrar),
  );

  cerrar.addEventListener("click", () => alCerrar(aviso.finSugerido));
  // "Sigo trabajando" lo oculta hasta que se vuelva a abrir la app.
  seguir.addEventListener("click", () => {
    turnosDescartados.add(turno.id);
    contenedor.remove();
  });
  return contenedor;
}

// Piezas de formulario y de cifras que comparten las pantallas (Inicio,
// Turno, Gastos y Turnos). Todo el texto entra con textContent (ADR-005).

import { conectarCampoConMiles } from "./campo-con-miles.js";
import { el } from "./dom.js";

/** Una fila "concepto: valor" de una lista de cifras. */
export function cifra(concepto, valor, clase) {
  return el("div", clase ? { clase } : {}, el("dt", { texto: concepto }), el("dd", { texto: valor }));
}

/**
 * Campo de lectura (monto o km) con su etiqueta.
 * @param {{ id: string, nombre: string, signo?: string, unidad?: string, pequeno?: boolean, ayuda?: string }} opciones
 */
export function campoDeLectura({ id, nombre, signo, unidad, pequeno, ayuda }) {
  const campo = el("input", {
    clase: "lectura-campo",
    atributos: {
      id,
      type: "text",
      inputmode: "numeric",
      pattern: "[0-9.]*",
      autocomplete: "off",
      enterkeyhint: "next",
      maxlength: "11",
      placeholder: "0",
      ...(ayuda ? { "aria-describedby": `${id}-ayuda` } : {}),
    },
  });
  const etiqueta = el(
    "label",
    { clase: pequeno ? "lectura lectura-pequena" : "lectura", atributos: { for: id } },
    el("span", { clase: "lectura-nombre", texto: nombre }),
    el(
      "span",
      { clase: "lectura-ventana" },
      signo ? el("span", { clase: "lectura-signo", texto: signo, atributos: { "aria-hidden": "true" } }) : null,
      campo,
      unidad ? el("span", { clase: "lectura-unidad", texto: unidad, atributos: { "aria-hidden": "true" } }) : null,
    ),
  );
  const nota = ayuda ? el("p", { clase: "nota", texto: ayuda, atributos: { id: `${id}-ayuda` } }) : null;
  return { campo, bloque: el("div", { clase: "bloque-lectura" }, etiqueta, nota), formato: conectarCampoConMiles(campo) };
}

/**
 * Grupo de opciones de un solo toque (plataforma, medio de pago, categoría).
 * Cada botón lleva data-valor y aria-pressed.
 * @param {string} leyenda
 * @param {string} grupo
 * @param {Record<string, string>} opciones valor → nombre visible
 */
export function grupoDeOpciones(leyenda, grupo, opciones) {
  const botones = Object.entries(opciones).map(([valor, nombre]) =>
    el("button", { clase: "opcion", texto: nombre, atributos: { type: "button", "data-valor": valor, "aria-pressed": "false" } }),
  );
  const contenedor = el("div", { clase: "opciones", atributos: { "data-grupo": grupo } }, ...botones);
  return el("fieldset", { clase: "grupo" }, el("legend", { texto: leyenda }), contenedor);
}

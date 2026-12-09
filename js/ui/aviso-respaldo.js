// Recordatorio de respaldo (HU-15, criterio 4): aparece en Inicio si pasaron
// 7 días desde el último respaldo. "Ahora no" lo oculta hasta que se vuelva
// a abrir la aplicación.

import { diasSinRespaldo } from "../dominio/respaldo.js";
import { el } from "./dom.js";

let descartado = false;

/**
 * @param {{ configuracion: object, turnos: object[] }} datos
 * @returns {HTMLElement|null}
 */
export function crearRecordatorioDeRespaldo({ configuracion, turnos }) {
  if (descartado) return null;
  const primerRegistro = turnos.reduce((primero, turno) => (!primero || turno.creadoEn < primero ? turno.creadoEn : primero), null);
  const dias = diasSinRespaldo({ ultimoRespaldo: configuracion.ultimoRespaldo, primerRegistro, ahora: new Date() });
  if (dias === null) return null;

  const texto = configuracion.ultimoRespaldo
    ? `Han pasado ${dias} días desde tu último respaldo.`
    : `Llevas ${dias} días registrando y todavía no has hecho un respaldo.`;
  const ahoraNo = el("button", { clase: "boton boton-secundario", texto: "Ahora no", atributos: { type: "button" } });
  const respaldar = el("a", { clase: "boton boton-principal", texto: "Respaldar", atributos: { href: "#/datos" } });
  const contenedor = el(
    "div",
    { clase: "aviso-turno", atributos: { role: "region", "aria-label": "Recordatorio de respaldo" } },
    el("p", { texto: `${texto} Si pierdes el celular, pierdes lo que no esté respaldado.` }),
    el("div", { clase: "acciones" }, ahoraNo, respaldar),
  );
  ahoraNo.addEventListener("click", () => {
    descartado = true;
    contenedor.remove();
  });
  return contenedor;
}

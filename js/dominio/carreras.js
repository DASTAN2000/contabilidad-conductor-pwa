// Reglas de las carreras y de la comisión (documento 02, RN-05 a RN-08,
// RN-10, RN-11, RN-15). Funciones puras (ADR-001). Trabajan con los campos
// del almacén "carreras" del documento 04.

import { esEnteroEnRango, formatoCOP, MAXIMO_DIGITOS } from "./monto.js";
import { esInstanteValido } from "./fechas.js";
import { ESTADOS_TURNO } from "./turnos.js";

export const PLATAFORMAS = Object.freeze({ uber: "Uber", didi: "Didi" });

export const MEDIOS_DE_PAGO = Object.freeze({
  tarjeta: "Tarjeta",
  efectivo: "Efectivo",
  nequi: "Nequi",
});

/** RN-10, D-03: 20 % por defecto para ambas plataformas. */
export const PORCENTAJE_COMISION_POR_DEFECTO = 20;

/** RN-07: selección de la primera carrera (documento 04, configuración). */
export const SELECCION_POR_DEFECTO = Object.freeze({ plataforma: "uber", medioDePago: "tarjeta" });

const MONTO_MAXIMO = 10 ** MAXIMO_DIGITOS - 1;

/**
 * RN-07: plataforma y medio de pago preseleccionados con los de la última
 * carrera. Si lo guardado no es válido, se usa la selección por defecto.
 * @param {{ plataforma?: string, medioDePago?: string } | null} ultimaSeleccion
 */
export function seleccionInicial(ultimaSeleccion) {
  const plataforma = ultimaSeleccion?.plataforma;
  const medioDePago = ultimaSeleccion?.medioDePago;
  return {
    plataforma: Object.hasOwn(PLATAFORMAS, plataforma ?? "") ? plataforma : SELECCION_POR_DEFECTO.plataforma,
    medioDePago: Object.hasOwn(MEDIOS_DE_PAGO, medioDePago ?? "") ? medioDePago : SELECCION_POR_DEFECTO.medioDePago,
  };
}

/**
 * Revisa las reglas de una carrera (RN-06 y documento 04).
 * @param {object} carrera
 * @returns {string[]} Errores; vacío si la carrera es válida.
 */
export function erroresDeCarrera(carrera) {
  const errores = [];
  if (typeof carrera.turnoId !== "string" || carrera.turnoId === "") {
    errores.push("La carrera debe pertenecer a un turno.");
  }
  if (!esInstanteValido(carrera.registradaEn)) {
    errores.push("La hora de registro no es válida.");
  }
  if (!Object.hasOwn(PLATAFORMAS, carrera.plataforma ?? "")) {
    errores.push("Elige la plataforma: Uber o Didi.");
  }
  if (!Object.hasOwn(MEDIOS_DE_PAGO, carrera.medioDePago ?? "")) {
    errores.push("Elige el medio de pago: tarjeta, efectivo o Nequi.");
  }
  if (!esEnteroEnRango(carrera.montoAnotado, 1, MONTO_MAXIMO)) {
    errores.push("El monto debe ser un número entero mayor que 0.");
  }
  if (!esEnteroEnRango(carrera.porcentajeComision, 0, 100)) {
    errores.push("El porcentaje de comisión debe estar entre 0 y 100.");
  }
  return errores;
}

/**
 * Valida una carrera nueva y la arma con los campos del documento 04.
 * RN-05: una carrera nueva solo se registra dentro de un turno abierto.
 * El porcentaje de comisión se copia de la configuración y queda congelado
 * en la carrera (documento 04, principio 2).
 * @param {{ turno: object|null, montoAnotado: number, plataforma: string, medioDePago: string, porcentajeComision: number, registradaEn: string }} datos
 * @returns {{ valido: true, carrera: object } | { valido: false, error: string }}
 */
export function validarNuevaCarrera({ turno, montoAnotado, plataforma, medioDePago, porcentajeComision, registradaEn }) {
  if (!turno || turno.estado !== ESTADOS_TURNO.abierto) {
    return { valido: false, error: "No hay un turno abierto. Inicia un turno para registrar carreras." };
  }
  const carrera = {
    turnoId: turno.id,
    fechaNegocio: turno.fechaNegocio,
    registradaEn,
    plataforma,
    medioDePago,
    montoAnotado,
    porcentajeComision,
  };
  const errores = erroresDeCarrera(carrera);
  if (errores.length > 0) return { valido: false, error: errores[0] };
  return { valido: true, carrera };
}

/**
 * RN-11: comisión estimada de una carrera en efectivo o Nequi = monto anotado
 * × porcentaje congelado en la carrera, redondeada al peso. Con tarjeta es 0
 * porque el monto anotado ya viene sin comisión (RN-08).
 * @param {{ montoAnotado: number, medioDePago: string, porcentajeComision: number }} carrera
 */
export function comisionEstimada(carrera) {
  if (carrera.medioDePago === "tarjeta") return 0;
  return Math.round((carrera.montoAnotado * carrera.porcentajeComision) / 100);
}

/**
 * Totales de un grupo de carreras (glosario: total trabajado e ingreso neto;
 * HU-06, criterio 3: por plataforma y por medio de pago).
 * @param {Array<object>} carreras
 */
export function totalesDeCarreras(carreras) {
  const porPlataforma = {};
  for (const id of Object.keys(PLATAFORMAS)) porPlataforma[id] = { cantidad: 0, total: 0 };
  const porMedioDePago = {};
  for (const id of Object.keys(MEDIOS_DE_PAGO)) porMedioDePago[id] = { cantidad: 0, total: 0 };

  let totalTrabajado = 0;
  let comisionesEstimadas = 0;
  for (const carrera of carreras) {
    totalTrabajado += carrera.montoAnotado;
    comisionesEstimadas += comisionEstimada(carrera);
    porPlataforma[carrera.plataforma].cantidad += 1;
    porPlataforma[carrera.plataforma].total += carrera.montoAnotado;
    porMedioDePago[carrera.medioDePago].cantidad += 1;
    porMedioDePago[carrera.medioDePago].total += carrera.montoAnotado;
  }

  return {
    cantidad: carreras.length,
    totalTrabajado,
    comisionesEstimadas,
    ingresoNeto: totalTrabajado - comisionesEstimadas,
    porPlataforma,
    porMedioDePago,
  };
}

/**
 * Saldo estimado de una plataforma a partir de sus carreras (RN-12 con saldo
 * de partida 0, RN-13): suma de carreras con tarjeta − comisiones estimadas.
 * En el incremento 2 se agregan el saldo de partida conciliado, los depósitos
 * y las consignaciones.
 * @param {Array<object>} carreras
 * @param {string} plataforma
 */
export function saldoEstimado(carreras, plataforma) {
  let saldo = 0;
  for (const carrera of carreras) {
    if (carrera.plataforma !== plataforma) continue;
    saldo += carrera.medioDePago === "tarjeta" ? carrera.montoAnotado : -comisionEstimada(carrera);
  }
  return saldo;
}

/**
 * RN-15: el saldo en lenguaje directo. El sistema nunca dice "a favor" solo.
 * @param {string} plataforma
 * @param {number} saldo
 */
export function textoDeSaldo(plataforma, saldo) {
  const nombre = PLATAFORMAS[plataforma];
  if (saldo > 0) return `${nombre} te debe ${formatoCOP(saldo)}`;
  if (saldo < 0) return `Debes consignar ${formatoCOP(-saldo)} a ${nombre}`;
  return `${nombre}: sin saldo pendiente`;
}

/** HU-06, criterio 1: carreras de la más reciente a la más antigua. */
export function ordenarCarrerasRecientes(carreras) {
  return [...carreras].sort((a, b) => Date.parse(b.registradaEn) - Date.parse(a.registradaEn));
}

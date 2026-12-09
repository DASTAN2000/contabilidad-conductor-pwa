// Configuración del conductor (documento 04, sección 3.7). Funciones puras
// (ADR-001): valores por defecto y saneamiento de lo que esté guardado.

import { esEnteroEnRango, LIMITE_VERIFICACION_POR_DEFECTO, MONTO_MAXIMO } from "./monto.js";
import { esInstanteValido } from "./fechas.js";
import { PLATAFORMAS, PORCENTAJE_COMISION_POR_DEFECTO, seleccionInicial } from "./carreras.js";
import { apartadosSugeridos } from "./gastos.js";

/** RN-17: martes (0 = domingo). */
export const DIA_CORTE_POR_DEFECTO = 2;

/** RN-24: lunes (0 = domingo). */
export const INICIO_SEMANA_POR_DEFECTO = 1;

/** Configuración inicial (documento 04, sección 3.7). Devuelve un objeto nuevo. */
export function configuracionPorDefecto() {
  const porcentajeComision = {};
  const diaCorte = {};
  for (const plataforma of Object.keys(PLATAFORMAS)) {
    porcentajeComision[plataforma] = PORCENTAJE_COMISION_POR_DEFECTO;
    diaCorte[plataforma] = DIA_CORTE_POR_DEFECTO;
  }
  return {
    porcentajeComision,
    diaCorte,
    inicioSemana: INICIO_SEMANA_POR_DEFECTO,
    limiteVerificacion: LIMITE_VERIFICACION_POR_DEFECTO,
    ultimoRespaldo: null,
    ultimaSeleccion: seleccionInicial(null),
    ultimosApartados: apartadosSugeridos(null),
  };
}

function porPlataforma(guardado, minimo, maximo, porDefecto) {
  const resultado = {};
  for (const plataforma of Object.keys(PLATAFORMAS)) {
    const valor = guardado?.[plataforma];
    resultado[plataforma] = esEnteroEnRango(valor, minimo, maximo) ? valor : porDefecto[plataforma];
  }
  return resultado;
}

/**
 * Toma la configuración guardada y devuelve una completa y válida: cada campo
 * que falte o no cumpla su regla se reemplaza por su valor por defecto. Así,
 * un dato dañado nunca llega a los cálculos (RNF-11).
 * @param {object|null|undefined} guardada
 */
export function normalizarConfiguracion(guardada) {
  const porDefecto = configuracionPorDefecto();
  const c = guardada ?? {};
  return {
    porcentajeComision: porPlataforma(c.porcentajeComision, 0, 100, porDefecto.porcentajeComision),
    diaCorte: porPlataforma(c.diaCorte, 0, 6, porDefecto.diaCorte),
    inicioSemana: esEnteroEnRango(c.inicioSemana, 0, 6) ? c.inicioSemana : porDefecto.inicioSemana,
    limiteVerificacion: esEnteroEnRango(c.limiteVerificacion, 1, MONTO_MAXIMO)
      ? c.limiteVerificacion
      : porDefecto.limiteVerificacion,
    ultimoRespaldo: esInstanteValido(c.ultimoRespaldo) ? c.ultimoRespaldo : null,
    ultimaSeleccion: seleccionInicial(c.ultimaSeleccion),
    ultimosApartados: apartadosSugeridos(c.ultimosApartados),
  };
}

// Utilidad y resumen de un turno (documento 02, RN-22; HU-02, criterio 5).
// Funciones puras (ADR-001): se calculan cada vez a partir de los hechos
// guardados (documento 04, principio 1).

import { totalesDeCarreras } from "./carreras.js";
import { esGastoDeFondo, esGastoOperativo } from "./gastos.js";
import { horasDelTurno, kmRecorrido } from "./turnos.js";

function sumarMontos(registros) {
  return registros.reduce((suma, registro) => suma + registro.monto, 0);
}

/**
 * RN-22: utilidad del turno = ingreso neto − gastos operativos asociados al
 * turno − apartados del turno. Los gastos de fondo no la afectan: se pagan
 * con el dinero apartado (D-02).
 * @param {{ ingresoNeto: number, gastosOperativos: number, apartados: number }} montos
 */
export function utilidadDelTurno({ ingresoNeto, gastosOperativos, apartados }) {
  return ingresoNeto - gastosOperativos - apartados;
}

/**
 * HU-02, criterio 5: resumen de un turno con sus carreras, gastos, apartados,
 * utilidad, horas y km. Recibe las listas completas y toma solo los registros
 * de este turno. Horas y km son null mientras el turno siga abierto.
 * @param {object} turno
 * @param {{ carreras: object[], gastos: object[], apartados: object[] }} registros
 */
export function resumenDelTurno(turno, { carreras, gastos, apartados }) {
  const delTurno = (registro) => registro.turnoId === turno.id;
  const carrerasDelTurno = carreras.filter(delTurno);
  const gastosDelTurno = gastos.filter(delTurno);
  const apartadosDelTurno = apartados.filter(delTurno);

  const totales = totalesDeCarreras(carrerasDelTurno);
  const gastosOperativos = sumarMontos(gastosDelTurno.filter(esGastoOperativo));
  const gastosDeFondo = sumarMontos(gastosDelTurno.filter(esGastoDeFondo));
  const apartadosPorCategoria = { mantenimiento: 0, parqueadero: 0 };
  for (const apartado of apartadosDelTurno) {
    if (Object.hasOwn(apartadosPorCategoria, apartado.categoria)) apartadosPorCategoria[apartado.categoria] += apartado.monto;
  }
  const totalApartados = apartadosPorCategoria.mantenimiento + apartadosPorCategoria.parqueadero;

  return {
    cantidadCarreras: totales.cantidad,
    totalTrabajado: totales.totalTrabajado,
    comisionesEstimadas: totales.comisionesEstimadas,
    ingresoNeto: totales.ingresoNeto,
    gastosOperativos,
    gastosDeFondo,
    apartados: { ...apartadosPorCategoria, total: totalApartados },
    utilidad: utilidadDelTurno({ ingresoNeto: totales.ingresoNeto, gastosOperativos, apartados: totalApartados }),
    horas: horasDelTurno(turno),
    km: kmRecorrido(turno),
  };
}

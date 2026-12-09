import { test } from "node:test";
import assert from "node:assert/strict";
import { utilidadDelTurno, resumenDelTurno } from "../../js/dominio/resumen.js";

// Datos ficticios: el ejemplo de la sección 4 del documento 02, 20 % de comisión.
// Turno de 8:00 a. m. a 6:00 p. m. en Colombia, con 150 km.
const turnoCerrado = {
  id: "t-1",
  estado: "cerrado",
  inicio: "2026-12-07T13:00:00.000Z",
  fin: "2026-12-07T23:00:00.000Z",
  fechaNegocio: "2026-12-07",
  kmInicial: 1000,
  kmFinal: 1150,
  kmFueraDeTurno: 0,
};
function carrera(plataforma, medioDePago, montoAnotado, turnoId = "t-1") {
  return { turnoId, fechaNegocio: "2026-12-07", registradaEn: "2026-12-07T15:00:00.000Z", plataforma, medioDePago, montoAnotado, porcentajeComision: 20 };
}
const registros = {
  carreras: [
    carrera("uber", "tarjeta", 60000),
    carrera("uber", "efectivo", 40000),
    carrera("didi", "tarjeta", 30000),
    carrera("didi", "nequi", 20000),
    carrera("uber", "tarjeta", 99000, "t-otro"),
  ],
  gastos: [
    { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "gasolina", monto: 30000 },
    { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "lavado", monto: 15000 },
    { turnoId: null, fechaNegocio: "2026-12-07", categoria: "parqueadero", monto: 6000 },
    { turnoId: "t-otro", fechaNegocio: "2026-12-06", categoria: "gasolina", monto: 25000 },
  ],
  apartados: [
    { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "parqueadero", monto: 10000 },
    { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "mantenimiento", monto: 30000 },
    { turnoId: "t-otro", fechaNegocio: "2026-12-06", categoria: "mantenimiento", monto: 30000 },
  ],
};

test("utilidadDelTurno reproduce el ejemplo del documento 02 (RN-22)", () => {
  // 138.000 − 30.000 − 10.000 − 30.000
  assert.equal(utilidadDelTurno({ ingresoNeto: 138000, gastosOperativos: 30000, apartados: 40000 }), 68000);
});

test("resumenDelTurno toma solo los registros del turno (HU-02, criterio 5)", () => {
  assert.deepEqual(resumenDelTurno(turnoCerrado, registros), {
    cantidadCarreras: 4,
    totalTrabajado: 150000,
    comisionesEstimadas: 12000,
    ingresoNeto: 138000,
    gastosOperativos: 30000,
    gastosDeFondo: 15000,
    apartados: { mantenimiento: 30000, parqueadero: 10000, total: 40000 },
    // El lavado es gasto de fondo: sale del dinero apartado, no de la utilidad (D-02).
    utilidad: 68000,
    horas: 10,
    km: 150,
  });
});

test("resumenDelTurno de un turno abierto y sin registros", () => {
  const abierto = { ...turnoCerrado, id: "t-2", estado: "abierto", fin: undefined, kmFinal: undefined };
  const resumen = resumenDelTurno(abierto, registros);
  assert.equal(resumen.cantidadCarreras, 0);
  assert.equal(resumen.utilidad, 0);
  assert.equal(resumen.horas, null);
  assert.equal(resumen.km, null);
});

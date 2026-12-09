import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seleccionInicial,
  validarNuevaCarrera,
  erroresDeCarrera,
  comisionEstimada,
  totalesDeCarreras,
  saldoEstimado,
  textoDeSaldo,
  ordenarCarrerasRecientes,
} from "../../js/dominio/carreras.js";

// Datos ficticios: el ejemplo de la sección 4 del documento 02, 20 % de comisión.
function carrera(plataforma, medioDePago, montoAnotado, registradaEn = "2026-12-08T03:00:00.000Z") {
  return { turnoId: "t-1", fechaNegocio: "2026-12-07", registradaEn, plataforma, medioDePago, montoAnotado, porcentajeComision: 20 };
}
const carrerasDelEjemplo = [
  carrera("uber", "tarjeta", 60000),
  carrera("uber", "efectivo", 40000),
  carrera("didi", "tarjeta", 30000),
  carrera("didi", "nequi", 20000),
];
const turnoAbierto = { id: "t-1", estado: "abierto", fechaNegocio: "2026-12-07" };

test("seleccionInicial repite la última selección válida (RN-07)", () => {
  assert.deepEqual(seleccionInicial({ plataforma: "didi", medioDePago: "nequi" }), { plataforma: "didi", medioDePago: "nequi" });
  assert.deepEqual(seleccionInicial(null), { plataforma: "uber", medioDePago: "tarjeta" });
  assert.deepEqual(seleccionInicial({ plataforma: "taxi", medioDePago: "efectivo" }), { plataforma: "uber", medioDePago: "efectivo" });
  assert.deepEqual(seleccionInicial({ plataforma: "toString", medioDePago: "__proto__" }), { plataforma: "uber", medioDePago: "tarjeta" });
});

test("validarNuevaCarrera arma la carrera con los datos del turno y congela el porcentaje", () => {
  const r = validarNuevaCarrera({
    turno: turnoAbierto,
    montoAnotado: 15000,
    plataforma: "uber",
    medioDePago: "efectivo",
    porcentajeComision: 20,
    registradaEn: "2026-12-08T03:10:00.000Z",
  });
  assert.equal(r.valido, true);
  assert.deepEqual(r.carrera, {
    turnoId: "t-1",
    fechaNegocio: "2026-12-07",
    registradaEn: "2026-12-08T03:10:00.000Z",
    plataforma: "uber",
    medioDePago: "efectivo",
    montoAnotado: 15000,
    porcentajeComision: 20,
  });
});

test("validarNuevaCarrera exige un turno abierto (RN-05, HU-04 criterio 7)", () => {
  const datos = { montoAnotado: 15000, plataforma: "uber", medioDePago: "tarjeta", porcentajeComision: 20, registradaEn: "2026-12-08T03:10:00.000Z" };
  assert.equal(validarNuevaCarrera({ ...datos, turno: null }).valido, false);
  assert.equal(validarNuevaCarrera({ ...datos, turno: { ...turnoAbierto, estado: "cerrado" } }).valido, false);
});

test("erroresDeCarrera rechaza monto, plataforma, medio o porcentaje no válidos (RN-06, HU-04 criterio 6)", () => {
  const base = carrera("uber", "tarjeta", 15000);
  assert.deepEqual(erroresDeCarrera(base), []);
  for (const cambio of [
    { montoAnotado: 0 },
    { montoAnotado: 1.5 },
    { montoAnotado: "15000" },
    { plataforma: "taxi" },
    { medioDePago: "daviplata" },
    { porcentajeComision: 101 },
    { turnoId: "" },
    { registradaEn: "ayer" },
  ]) {
    assert.equal(erroresDeCarrera({ ...base, ...cambio }).length, 1, JSON.stringify(cambio));
  }
});

test("comisionEstimada usa el porcentaje congelado en la carrera (RN-11)", () => {
  assert.equal(comisionEstimada(carrerasDelEjemplo[0]), 0);
  assert.equal(comisionEstimada(carrerasDelEjemplo[1]), 8000);
  assert.equal(comisionEstimada(carrerasDelEjemplo[3]), 4000);
  assert.equal(comisionEstimada({ medioDePago: "efectivo", montoAnotado: 7777, porcentajeComision: 20 }), 1555);
  assert.equal(comisionEstimada({ medioDePago: "nequi", montoAnotado: 10000, porcentajeComision: 15 }), 1500);
});

test("totalesDeCarreras reproduce el ejemplo del documento 02", () => {
  const t = totalesDeCarreras(carrerasDelEjemplo);
  assert.equal(t.cantidad, 4);
  assert.equal(t.totalTrabajado, 150000);
  assert.equal(t.comisionesEstimadas, 12000);
  assert.equal(t.ingresoNeto, 138000);
  assert.deepEqual(t.porPlataforma, { uber: { cantidad: 2, total: 100000 }, didi: { cantidad: 2, total: 50000 } });
  assert.deepEqual(t.porMedioDePago, {
    tarjeta: { cantidad: 2, total: 90000 },
    efectivo: { cantidad: 1, total: 40000 },
    nequi: { cantidad: 1, total: 20000 },
  });
  assert.equal(totalesDeCarreras([]).ingresoNeto, 0);
});

test("saldoEstimado y textoDeSaldo reproducen el ejemplo del documento 02 (RN-12, RN-15)", () => {
  assert.equal(saldoEstimado(carrerasDelEjemplo, "uber"), 52000);
  assert.equal(saldoEstimado(carrerasDelEjemplo, "didi"), 26000);
  assert.equal(textoDeSaldo("uber", 52000), "Uber te debe $ 52.000");
  assert.equal(textoDeSaldo("didi", -4000), "Debes consignar $ 4.000 a Didi");
  assert.equal(textoDeSaldo("uber", 0), "Uber: sin saldo pendiente");
});

test("ordenarCarrerasRecientes ordena de la más reciente a la más antigua sin cambiar la lista (HU-06)", () => {
  const a = carrera("uber", "tarjeta", 1000, "2026-12-08T03:00:00.000Z");
  const b = carrera("uber", "tarjeta", 2000, "2026-12-08T04:00:00.000Z");
  const lista = [a, b];
  assert.deepEqual(ordenarCarrerasRecientes(lista), [b, a]);
  assert.deepEqual(lista, [a, b]);
});

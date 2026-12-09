import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tipoDeGasto,
  esGastoDeFondo,
  asociacionInicialDeGasto,
  erroresDeGasto,
  validarNuevoGasto,
  apartadosSugeridos,
  validarApartadosDelCierre,
  fondoDelCarro,
  advertenciaDeFondo,
  ordenarGastosRecientes,
} from "../../js/dominio/gastos.js";

// Datos ficticios: el ejemplo de la sección 4 del documento 02.
const turno = { id: "t-1", estado: "abierto", fechaNegocio: "2026-12-07" };
function gasto(categoria, monto, turnoId = "t-1") {
  return { turnoId, fechaNegocio: "2026-12-07", categoria, monto };
}
function apartado(categoria, monto) {
  return { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria, monto };
}
const gastosDelEjemplo = [gasto("gasolina", 30000), gasto("parqueadero", 6000, null), gasto("lavado", 15000, null)];
const apartadosDelEjemplo = [apartado("parqueadero", 10000), apartado("mantenimiento", 30000)];

test("tipoDeGasto deriva el tipo de la categoría (RN-19)", () => {
  assert.equal(tipoDeGasto("gasolina"), "operativo");
  assert.equal(tipoDeGasto("parqueadero"), "fondo");
  assert.equal(tipoDeGasto("lavado"), "fondo");
  assert.equal(tipoDeGasto("mantenimiento"), "fondo");
  assert.equal(tipoDeGasto("peaje"), null);
  assert.equal(tipoDeGasto("toString"), null);
  assert.equal(esGastoDeFondo(gasto("gasolina", 1)), false);
});

test("asociacionInicialDeGasto usa el turno abierto o la fecha actual (HU-07, criterios 2 y 3)", () => {
  const cerrado = { id: "t-0", estado: "cerrado", fechaNegocio: "2026-12-06" };
  assert.deepEqual(asociacionInicialDeGasto([cerrado, turno], "2026-12-08T15:00:00.000Z"), { turnoId: "t-1", fechaNegocio: "2026-12-07" });
  // 2026-12-09 02:00 UTC es todavía el 8 de diciembre en Colombia.
  assert.deepEqual(asociacionInicialDeGasto([cerrado], "2026-12-09T02:00:00.000Z"), { turnoId: null, fechaNegocio: "2026-12-08" });
});

test("validarNuevoGasto arma el gasto y limpia la nota (RN-18)", () => {
  const resultado = validarNuevoGasto({ turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "mantenimiento", monto: 80000, nota: "  cambio de aceite " });
  assert.deepEqual(resultado, {
    valido: true,
    gasto: { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "mantenimiento", monto: 80000, nota: "cambio de aceite" },
  });
  const sinNota = validarNuevoGasto({ fechaNegocio: "2026-12-07", categoria: "lavado", monto: 15000, nota: "   " });
  assert.deepEqual(sinNota.gasto, { turnoId: null, fechaNegocio: "2026-12-07", categoria: "lavado", monto: 15000 });
});

test("validarNuevoGasto rechaza datos inválidos (RN-18)", () => {
  const base = { turnoId: null, fechaNegocio: "2026-12-07", categoria: "gasolina", monto: 30000 };
  assert.equal(validarNuevoGasto({ ...base, monto: 0 }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, monto: 1.5 }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, monto: 1_000_000_000 }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, categoria: "peaje" }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, fechaNegocio: "2026-02-30" }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, turnoId: "" }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, nota: "a".repeat(101) }).valido, false);
  assert.equal(validarNuevoGasto({ ...base, nota: "a".repeat(100) }).valido, true);
  assert.deepEqual(erroresDeGasto({ ...base, nota: 5 }), ["La nota puede tener hasta 100 caracteres."]);
});

test("apartadosSugeridos repite los últimos valores válidos (RN-20)", () => {
  assert.deepEqual(apartadosSugeridos({ mantenimiento: 30000, parqueadero: 10000 }), { mantenimiento: 30000, parqueadero: 10000 });
  assert.deepEqual(apartadosSugeridos(null), { mantenimiento: 0, parqueadero: 0 });
  assert.deepEqual(apartadosSugeridos({ mantenimiento: -5, parqueadero: "10000" }), { mantenimiento: 0, parqueadero: 0 });
});

test("validarApartadosDelCierre registra los dos apartados, aunque sean 0 (RN-20)", () => {
  const resultado = validarApartadosDelCierre(turno, { mantenimiento: 30000, parqueadero: 0 });
  assert.deepEqual(resultado, {
    valido: true,
    apartados: [
      { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "mantenimiento", monto: 30000 },
      { turnoId: "t-1", fechaNegocio: "2026-12-07", categoria: "parqueadero", monto: 0 },
    ],
  });
  assert.equal(validarApartadosDelCierre(turno, { mantenimiento: -1, parqueadero: 0 }).valido, false);
  assert.equal(validarApartadosDelCierre(turno, { mantenimiento: 30000 }).valido, false);
});

test("fondoDelCarro reproduce el ejemplo del documento 02 (RN-21)", () => {
  // 10.000 + 30.000 − 6.000 − 15.000; la gasolina no cuenta.
  assert.equal(fondoDelCarro(apartadosDelEjemplo, gastosDelEjemplo), 19000);
  assert.equal(fondoDelCarro([], []), 0);
});

test("fondoDelCarro se acumula entre semanas y puede quedar negativo (RN-21)", () => {
  const otraSemana = { turnoId: "t-9", fechaNegocio: "2027-01-15", categoria: "mantenimiento", monto: 40000 };
  const cambioDeAceite = { turnoId: null, fechaNegocio: "2027-01-20", categoria: "mantenimiento", monto: 63000 };
  assert.equal(fondoDelCarro([...apartadosDelEjemplo, otraSemana], [...gastosDelEjemplo, cambioDeAceite]), -4000);
});

test("advertenciaDeFondo solo avisa cuando el fondo es negativo (HU-07, criterio 5)", () => {
  assert.equal(advertenciaDeFondo(19000), null);
  assert.equal(advertenciaDeFondo(0), null);
  assert.equal(advertenciaDeFondo(-4000), "El fondo del carro quedó en -$ 4.000: gastaste más de lo que has apartado.");
});

test("ordenarGastosRecientes ordena por fecha y luego por registro, sin cambiar la lista", () => {
  const gastos = [
    { id: "a", fechaNegocio: "2026-12-07", creadoEn: "2026-12-07T15:00:00.000Z" },
    { id: "b", fechaNegocio: "2026-12-08", creadoEn: "2026-12-08T13:00:00.000Z" },
    { id: "c", fechaNegocio: "2026-12-07", creadoEn: "2026-12-07T20:00:00.000Z" },
  ];
  assert.deepEqual(ordenarGastosRecientes(gastos).map((g) => g.id), ["b", "c", "a"]);
  assert.deepEqual(gastos.map((g) => g.id), ["a", "b", "c"]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fechaNegocio,
  horaLocal,
  instanteDesdeFechaYHora,
  duracionHoras,
  esInstanteValido,
  esFechaNegocioValida,
  instanteDesdeHoraReciente,
  formatoDuracion,
  formatoFecha,
} from "../../js/dominio/fechas.js";

test("fechaNegocio usa la hora de Colombia (UTC−5)", () => {
  // 2026-12-08 03:00 UTC = 2026-12-07 10:00 p. m. en Colombia.
  assert.equal(fechaNegocio("2026-12-08T03:00:00.000Z"), "2026-12-07");
  // 2026-12-08 05:00 UTC = 2026-12-08 00:00 en Colombia.
  assert.equal(fechaNegocio("2026-12-08T05:00:00.000Z"), "2026-12-08");
});

test("un turno que cruza la medianoche pertenece a la fecha de su inicio (RN-03)", () => {
  const inicio = instanteDesdeFechaYHora("2026-12-07", "23:30");
  assert.equal(fechaNegocio(inicio), "2026-12-07");
});

test("instanteDesdeFechaYHora convierte la hora de Colombia a UTC", () => {
  assert.equal(instanteDesdeFechaYHora("2026-12-07", "22:15"), "2026-12-08T03:15:00.000Z");
  assert.throws(() => instanteDesdeFechaYHora("2026-02-30", "10:00"), RangeError);
  assert.throws(() => instanteDesdeFechaYHora("2026-12-07", "24:00"), RangeError);
});

test("horaLocal devuelve HH:MM en Colombia", () => {
  assert.equal(horaLocal("2026-12-08T03:15:00.000Z"), "22:15");
  assert.equal(horaLocal("2026-12-08T05:05:00.000Z"), "00:05");
});

test("duracionHoras calcula horas con decimales", () => {
  assert.equal(duracionHoras("2026-12-08T01:00:00.000Z", "2026-12-08T07:30:00.000Z"), 6.5);
});

test("validación de instantes y fechas de negocio", () => {
  assert.equal(esInstanteValido("2026-12-08T03:00:00.000Z"), true);
  assert.equal(esInstanteValido("ayer"), false);
  assert.equal(esInstanteValido(123), false);
  assert.equal(esFechaNegocioValida("2026-12-08"), true);
  assert.equal(esFechaNegocioValida("2026-13-01"), false);
  assert.equal(esFechaNegocioValida("2026-2-1"), false);
});

test("instanteDesdeHoraReciente usa hoy o, si la hora no ha llegado, ayer (HU-01, criterio 5)", () => {
  // 8:30 a. m. del 8 de diciembre en Colombia.
  const ahora = "2026-12-08T13:30:00.000Z";
  assert.equal(instanteDesdeHoraReciente("06:15", ahora), "2026-12-08T11:15:00.000Z");
  assert.equal(instanteDesdeHoraReciente("08:30", ahora), "2026-12-08T13:30:00.000Z");
  // 11:00 p. m. todavía no llega hoy: es del 7 de diciembre.
  assert.equal(instanteDesdeHoraReciente("23:00", ahora), "2026-12-08T04:00:00.000Z");
  assert.throws(() => instanteDesdeHoraReciente("25:00", ahora), RangeError);
});

test("formatoDuracion muestra horas y minutos (HU-02, criterio 5)", () => {
  assert.equal(formatoDuracion(10.5), "10 h 30 min");
  assert.equal(formatoDuracion(8), "8 h");
  assert.equal(formatoDuracion(0.25), "15 min");
  assert.equal(formatoDuracion(7.999), "8 h");
  assert.equal(formatoDuracion(-1), "0 min");
});

test("formatoFecha muestra el día de la semana y agrega el año solo si es otro", () => {
  assert.equal(formatoFecha("2026-12-07"), "lunes 7 de diciembre");
  assert.equal(formatoFecha("2027-01-03"), "domingo 3 de enero");
  assert.equal(formatoFecha("2026-12-07", { referencia: "2026-12-09" }), "lunes 7 de diciembre");
  assert.equal(formatoFecha("2026-12-31", { referencia: "2027-01-02" }), "jueves 31 de diciembre de 2026");
  assert.throws(() => formatoFecha("2026-02-30"), RangeError);
});

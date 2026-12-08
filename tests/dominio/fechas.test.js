import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fechaNegocio,
  horaLocal,
  instanteDesdeFechaYHora,
  duracionHoras,
  esInstanteValido,
  esFechaNegocioValida,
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

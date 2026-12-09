// Pruebas de js/ui/rutas.js. Ejecutar desde la raíz del repositorio:
//   node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { RUTAS, debeEmpezarEnInicio, resolverRuta } from "../../js/ui/rutas.js";

test("las rutas tienen id y hash únicos", () => {
  assert.equal(new Set(RUTAS.map((r) => r.id)).size, RUTAS.length);
  assert.equal(new Set(RUTAS.map((r) => r.hash)).size, RUTAS.length);
});

test("resolverRuta lleva a Inicio cuando no hay hash", () => {
  for (const hash of ["", "#", "#/", "  ", null, undefined]) {
    assert.equal(resolverRuta(hash)?.id, "inicio", `hash ${JSON.stringify(hash)}`);
  }
});

test("resolverRuta encuentra cada pantalla, con o sin barra final", () => {
  assert.equal(resolverRuta("#/turno").id, "turno");
  assert.equal(resolverRuta("#/gastos/").id, "gastos");
  assert.equal(resolverRuta("#/turnos").id, "turnos");
  assert.equal(resolverRuta("#/datos").id, "datos");
});

test("resolverRuta devuelve null para rutas desconocidas", () => {
  for (const hash of ["#/no-existe", "#turno", "#/TURNO", "#/turno/123"]) {
    assert.equal(resolverRuta(hash), null, `hash ${JSON.stringify(hash)}`);
  }
});

test("debeEmpezarEnInicio: abrir de nuevo empieza en Inicio; recargar respeta la ruta", () => {
  assert.equal(debeEmpezarEnInicio("#/datos", "navigate"), true);
  assert.equal(debeEmpezarEnInicio("#/no-existe", "navigate"), true);
  assert.equal(debeEmpezarEnInicio("#/datos", undefined), true);
  assert.equal(debeEmpezarEnInicio("", "navigate"), false);
  assert.equal(debeEmpezarEnInicio("#/", "navigate"), false);
  assert.equal(debeEmpezarEnInicio("#/datos", "reload"), false);
  assert.equal(debeEmpezarEnInicio("#/turnos", "back_forward"), false);
});

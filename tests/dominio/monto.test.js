import { test } from "node:test";
import assert from "node:assert/strict";
import {
  interpretarMonto,
  formatearMontoEscrito,
  posicionTrasDigitos,
  requiereVerificacion,
  formatoCOP,
  esEnteroEnRango,
} from "../../js/dominio/monto.js";

test("interpretarMonto acepta enteros positivos con o sin puntos de miles (RN-06)", () => {
  assert.deepEqual(interpretarMonto("15000"), { valido: true, monto: 15000 });
  assert.deepEqual(interpretarMonto("15.000"), { valido: true, monto: 15000 });
  assert.deepEqual(interpretarMonto(" 1.500.000 "), { valido: true, monto: 1500000 });
});

test("interpretarMonto rechaza vacío, 0, texto, decimales y más de 9 dígitos (RN-06, RNF-11)", () => {
  for (const texto of ["", "  ", "0", "000", "abc", "12,5", "-5000", "1234567890", null, undefined]) {
    assert.equal(interpretarMonto(texto).valido, false, `debería rechazar ${JSON.stringify(texto)}`);
  }
});

test("formatearMontoEscrito pone el punto de miles y deja solo dígitos", () => {
  const casos = [
    ["", ""],
    ["4000", "4.000"],
    ["40000", "40.000"],
    ["1500000", "1.500.000"],
    ["40.0000", "400.000"],
    ["4a0-0,0 0", "40.000"],
    ["05000", "5.000"],
    ["000", "0"],
    ["1234567890", "123.456.789"],
  ];
  for (const [entrada, esperado] of casos) {
    assert.equal(formatearMontoEscrito(entrada), esperado, `entrada ${JSON.stringify(entrada)}`);
  }
});

test("el monto formateado se guarda como entero", () => {
  assert.deepEqual(interpretarMonto(formatearMontoEscrito("40000")), { valido: true, monto: 40000 });
});

test("posicionTrasDigitos salta los puntos", () => {
  assert.equal(posicionTrasDigitos("40.000", 0), 0);
  assert.equal(posicionTrasDigitos("40.000", 3), 4);
  assert.equal(posicionTrasDigitos("40.000", 9), 6);
});

test("requiereVerificacion pide confirmar solo por encima del límite (RN-09)", () => {
  assert.equal(requiereVerificacion(200000), false);
  assert.equal(requiereVerificacion(200001), true);
  assert.equal(requiereVerificacion(150000, 100000), true);
});

test("formatoCOP usa punto de miles, sin decimales, y signo para negativos", () => {
  assert.equal(formatoCOP(0), "$ 0");
  assert.equal(formatoCOP(52000), "$ 52.000");
  assert.equal(formatoCOP(1500000), "$ 1.500.000");
  assert.equal(formatoCOP(-4000), "-$ 4.000");
});

test("esEnteroEnRango valida tipo y rango", () => {
  assert.equal(esEnteroEnRango(5, 0), true);
  assert.equal(esEnteroEnRango(0, 1), false);
  assert.equal(esEnteroEnRango(1.5, 0), false);
  assert.equal(esEnteroEnRango("5", 0), false);
  assert.equal(esEnteroEnRango(101, 0, 100), false);
});

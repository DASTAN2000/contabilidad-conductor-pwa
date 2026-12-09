import { test } from "node:test";
import assert from "node:assert/strict";
import {
  turnoAbierto,
  ultimoTurnoCerrado,
  kmInicialSugerido,
  kmFueraDeTurno,
  validarInicioTurno,
  validarCierreTurno,
  erroresDeTurno,
  kmRecorrido,
  horasDelTurno,
  turnosConKmFueraDeTurnoNuevo,
  interpretarKm,
  formatoKm,
  requiereVerificacionDeKm,
  avisoDeTurnoAbierto,
  cambiosDelTurno,
} from "../../js/dominio/turnos.js";

// Datos ficticios.
const turnoCerrado = {
  estado: "cerrado",
  inicio: "2026-12-06T23:00:00.000Z",
  fin: "2026-12-07T05:00:00.000Z",
  fechaNegocio: "2026-12-06",
  kmInicial: 10000,
  kmFinal: 10150,
  kmFueraDeTurno: 0,
};
const turnoCerradoMasAntiguo = { ...turnoCerrado, inicio: "2026-12-05T23:00:00.000Z", kmFinal: 9900 };

test("turnoAbierto encuentra el turno abierto o devuelve null (RN-05)", () => {
  assert.equal(turnoAbierto([turnoCerrado]), null);
  const abierto = { ...turnoCerrado, estado: "abierto" };
  assert.equal(turnoAbierto([turnoCerrado, abierto]), abierto);
});

test("el km inicial se sugiere con el km final del último turno cerrado (RN-04)", () => {
  assert.equal(ultimoTurnoCerrado([turnoCerradoMasAntiguo, turnoCerrado]), turnoCerrado);
  assert.equal(kmInicialSugerido(turnoCerrado), 10150);
  assert.equal(kmInicialSugerido(null), null);
});

test("km fuera de turno: solo cuenta si el km inicial es mayor (RN-04)", () => {
  assert.equal(kmFueraDeTurno(10170, turnoCerrado), 20);
  assert.equal(kmFueraDeTurno(10150, turnoCerrado), 0);
  assert.equal(kmFueraDeTurno(10100, turnoCerrado), 0);
  assert.equal(kmFueraDeTurno(500, null), 0);
});

test("validarInicioTurno crea un turno abierto con su fecha de negocio (HU-01)", () => {
  const r = validarInicioTurno({ inicio: "2026-12-08T03:30:00.000Z", kmInicial: 10170, turnos: [turnoCerrado] });
  assert.equal(r.valido, true);
  assert.deepEqual(r.advertencias, []);
  assert.deepEqual(r.turno, {
    estado: "abierto",
    inicio: "2026-12-08T03:30:00.000Z",
    fechaNegocio: "2026-12-07",
    kmInicial: 10170,
    kmFueraDeTurno: 20,
  });
});

test("validarInicioTurno no permite dos turnos abiertos (RN-05, HU-01 criterio 4)", () => {
  const abierto = { ...turnoCerrado, estado: "abierto" };
  const r = validarInicioTurno({ inicio: "2026-12-08T03:30:00.000Z", kmInicial: 10170, turnos: [abierto] });
  assert.equal(r.valido, false);
});

test("validarInicioTurno rechaza km o inicio no válidos y advierte si el km baja", () => {
  const base = { inicio: "2026-12-08T03:30:00.000Z", turnos: [turnoCerrado] };
  for (const kmInicial of [-1, 1.5, "100", 10_000_000]) {
    assert.equal(validarInicioTurno({ ...base, kmInicial }).valido, false, `km ${kmInicial}`);
  }
  assert.equal(validarInicioTurno({ ...base, inicio: "ayer", kmInicial: 10170 }).valido, false);
  const menor = validarInicioTurno({ ...base, kmInicial: 10100 });
  assert.equal(menor.valido, true);
  assert.equal(menor.advertencias.length, 1);
  assert.equal(menor.turno.kmFueraDeTurno, 0);
});

test("validarCierreTurno cierra el turno y rechaza fin o km no válidos (RN-01, HU-02 criterio 2)", () => {
  const abierto = { estado: "abierto", inicio: "2026-12-08T03:30:00.000Z", fechaNegocio: "2026-12-07", kmInicial: 10170, kmFueraDeTurno: 20 };
  const ok = validarCierreTurno(abierto, { fin: "2026-12-08T09:00:00.000Z", kmFinal: 10300 });
  assert.equal(ok.valido, true);
  assert.equal(ok.turno.estado, "cerrado");
  assert.equal(kmRecorrido(ok.turno), 130);
  assert.equal(horasDelTurno(ok.turno), 5.5);

  const kmMenor = validarCierreTurno(abierto, { fin: "2026-12-08T09:00:00.000Z", kmFinal: 10100 });
  assert.equal(kmMenor.valido, false);
  assert.match(kmMenor.error, /km final no puede ser menor/);

  const finAntes = validarCierreTurno(abierto, { fin: "2026-12-08T03:00:00.000Z", kmFinal: 10300 });
  assert.equal(finAntes.valido, false);
  assert.match(finAntes.error, /posterior/);

  assert.equal(validarCierreTurno(turnoCerrado, { fin: turnoCerrado.fin, kmFinal: 10200 }).valido, false);

  // Compara instantes, no textos: el mismo momento escrito con desfase de Colombia.
  const finConDesfase = validarCierreTurno(abierto, { fin: "2026-12-07T22:00:00-05:00", kmFinal: 10300 });
  assert.equal(finConDesfase.valido, false, "22:00 en Colombia es antes del inicio (22:30)");
});

test("erroresDeTurno acepta un turno cerrado válido y el km igual al inicial", () => {
  assert.deepEqual(erroresDeTurno(turnoCerrado), []);
  assert.deepEqual(erroresDeTurno({ ...turnoCerrado, kmFinal: turnoCerrado.kmInicial }), []);
});

test("kmRecorrido y horasDelTurno son null en un turno abierto", () => {
  const abierto = { ...turnoCerrado, estado: "abierto" };
  assert.equal(kmRecorrido(abierto), null);
  assert.equal(horasDelTurno(abierto), null);
});

test("turnosConKmFueraDeTurnoNuevo recalcula después de corregir o eliminar (RN-04, RN-29)", () => {
  const primero = { id: "a", estado: "cerrado", inicio: "2026-12-01T13:00:00.000Z", kmInicial: 1000, kmFinal: 1150, kmFueraDeTurno: 0 };
  const segundo = { id: "b", estado: "cerrado", inicio: "2026-12-02T13:00:00.000Z", kmInicial: 1160, kmFinal: 1300, kmFueraDeTurno: 10 };
  const tercero = { id: "c", estado: "abierto", inicio: "2026-12-03T13:00:00.000Z", kmInicial: 1320, kmFueraDeTurno: 20 };
  // Sin cambios: nada que guardar.
  assert.deepEqual(turnosConKmFueraDeTurnoNuevo([tercero, primero, segundo]), []);
  // Se corrige el km final del primero: cambia el segundo.
  assert.deepEqual(turnosConKmFueraDeTurnoNuevo([{ ...primero, kmFinal: 1140 }, segundo, tercero]), [{ ...segundo, kmFueraDeTurno: 20 }]);
  // Se elimina el segundo: el tercero se compara con el primero.
  assert.deepEqual(turnosConKmFueraDeTurnoNuevo([primero, tercero]), [{ ...tercero, kmFueraDeTurno: 170 }]);
});

test("interpretarKm acepta dígitos con punto de miles, incluido 0 (RNF-11)", () => {
  assert.deepEqual(interpretarKm("45.320"), { valido: true, km: 45320 });
  assert.deepEqual(interpretarKm("0"), { valido: true, km: 0 });
  assert.equal(interpretarKm("").valido, false);
  assert.equal(interpretarKm("12a").valido, false);
  assert.equal(interpretarKm("-5").valido, false);
  assert.equal(interpretarKm("10.000.000").valido, false);
  assert.equal(formatoKm(45320), "45.320 km");
});

test("los mensajes muestran el km con punto de miles (RNF-06)", () => {
  const turno = { estado: "cerrado", inicio: "2026-12-07T13:00:00.000Z", fin: "2026-12-07T23:00:00.000Z", kmInicial: 1000, kmFinal: 900 };
  assert.deepEqual(erroresDeTurno(turno), ["El km final no puede ser menor que el km inicial (1.000 km)."]);
});

test("requiereVerificacionDeKm pide confirmar más de 1.000 km recorridos (RN-32)", () => {
  assert.equal(requiereVerificacionDeKm(45000, 46000), false);
  assert.equal(requiereVerificacionDeKm(45000, 46001), true);
  // Error típico: un dígito de más en el km final.
  assert.equal(requiereVerificacionDeKm(45320, 453500), true);
});

test("avisoDeTurnoAbierto avisa tras más de 5 horas sin carreras y nunca cierra (RN-33)", () => {
  const turno = { id: "t-1", estado: "abierto", inicio: "2026-12-08T11:00:00.000Z" };
  const carreras = [
    { turnoId: "t-1", registradaEn: "2026-12-08T20:00:00.000Z" },
    { turnoId: "t-1", registradaEn: "2026-12-08T23:10:00.000Z" },
    { turnoId: "t-otro", registradaEn: "2026-12-09T10:00:00.000Z" },
  ];
  assert.equal(avisoDeTurnoAbierto(turno, carreras, "2026-12-09T04:10:00.000Z"), null);
  assert.deepEqual(avisoDeTurnoAbierto(turno, carreras, "2026-12-09T04:11:00.000Z"), {
    ultimaActividad: "2026-12-08T23:10:00.000Z",
    finSugerido: "2026-12-08T23:10:00.000Z",
  });
  // Sin carreras se cuenta desde el inicio y no hay fin sugerido (RN-01).
  assert.deepEqual(avisoDeTurnoAbierto(turno, [], "2026-12-08T17:00:00.000Z"), {
    ultimaActividad: "2026-12-08T11:00:00.000Z",
    finSugerido: null,
  });
  assert.equal(avisoDeTurnoAbierto(null, carreras, "2026-12-09T12:00:00.000Z"), null);
  assert.equal(avisoDeTurnoAbierto({ ...turno, estado: "cerrado" }, carreras, "2026-12-10T12:00:00.000Z"), null);
});

test("cambiosDelTurno devuelve solo lo que cambió (HU-03)", () => {
  const turno = { inicio: "2026-12-07T13:00:00.000Z", fin: "2026-12-07T23:00:00.000Z", kmInicial: 45000, kmFinal: 45150 };
  assert.deepEqual(cambiosDelTurno(turno, { ...turno }), {});
  // El mismo instante escrito de otra forma no es un cambio.
  assert.deepEqual(cambiosDelTurno(turno, { ...turno, inicio: "2026-12-07T08:00:00-05:00" }), {});
  assert.deepEqual(cambiosDelTurno(turno, { ...turno, kmFinal: 45200, fin: "2026-12-07T23:30:00.000Z" }), {
    fin: "2026-12-07T23:30:00.000Z",
    kmFinal: 45200,
  });
});

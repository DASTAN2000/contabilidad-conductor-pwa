// Pantalla del turno abierto: carreras del turno con sus totales (HU-06) y
// cierre del turno con su resumen (HU-02). Los resultados se calculan con
// js/dominio cada vez (documento 04, principio 1).

import { MEDIOS_DE_PAGO, PLATAFORMAS, ordenarCarrerasRecientes, totalesDeCarreras } from "../dominio/carreras.js";
import { formatoDuracion, formatoHora, horaLocal, instanteDesdeHoraReciente } from "../dominio/fechas.js";
import { apartadosSugeridos, validarApartadosDelCierre } from "../dominio/gastos.js";
import { formatoCOP, interpretarMonto, soloDigitos } from "../dominio/monto.js";
import { resumenDelTurno } from "../dominio/resumen.js";
import { avisoDeTurnoAbierto, formatoKm, interpretarKm, requiereVerificacionDeKm, validarCierreTurno } from "../dominio/turnos.js";
import { crearAvisoDeTurnoAbierto, tomarCierreSolicitado } from "./aviso-turno.js";
import { campoDeLectura, cifra } from "./campos.js";
import { el, reemplazar } from "./dom.js";
import { crearEntradaDeHistorial } from "./historial.js";
import { MEDIO_EN_FRASE, crearRegistroDeCarrera } from "./registro-carrera.js";
import { obtenerRepositorio } from "./repositorio.js";
import { frase, textoDeCantidad } from "./textos.js";

const SEGUNDOS_CONFIRMACION = 6;

export const pantallaTurno = {
  /** @param {{ senal: AbortSignal }} contexto */
  crear({ senal }) {
    const titulo = el("h1", { texto: "Turno" });
    const confirmacion = el("p", { clase: "confirmacion", atributos: { role: "status", "aria-live": "polite" } });
    confirmacion.hidden = true;
    const cuerpo = el("div", { clase: "turno-cuerpo" }, el("p", { clase: "nota", texto: "Cargando…" }));
    const seccion = el("section", { clase: "pantalla turno" }, titulo, confirmacion, cuerpo);

    let datos = null;
    let temporizador = null;
    let carreraParaFoco = null;
    senal.addEventListener("abort", () => clearTimeout(temporizador));

    const registro = crearRegistroDeCarrera({
      senal,
      alGuardar(carrera, accion) {
        carreraParaFoco = accion === "eliminada" ? null : carrera.id;
        cargar().then(() => {
          const detalle = `${formatoCOP(carrera.montoAnotado)} en ${PLATAFORMAS[carrera.plataforma]} ${MEDIO_EN_FRASE[carrera.medioDePago]}`;
          confirmar(accion === "eliminada" ? `Carrera eliminada: ${detalle}.` : `Carrera corregida: ${detalle}.`);
        });
      },
      alCerrar() {
        enfocarCarrera();
      },
    });
    seccion.append(registro.elemento);

    function confirmar(texto) {
      confirmacion.textContent = texto;
      confirmacion.hidden = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        confirmacion.hidden = true;
      }, SEGUNDOS_CONFIRMACION * 1000);
    }

    function enfocarCarrera() {
      const boton = carreraParaFoco && seccion.querySelector(`[data-carrera="${CSS.escape(carreraParaFoco)}"]`);
      boton?.focus({ preventScroll: false });
    }

    async function cargar() {
      try {
        const repositorio = await obtenerRepositorio();
        const turno = await repositorio.obtenerTurnoAbierto();
        const [carreras, configuracion] = await Promise.all([
          turno ? repositorio.carrerasDelTurno(turno.id) : [],
          repositorio.leerConfiguracion(),
        ]);
        datos = { turno, carreras, configuracion };
        if (senal.aborted) return;
        // RN-33: si Inicio pidió cerrar desde el aviso, se abre el cierre.
        const solicitud = tomarCierreSolicitado();
        if (turno && solicitud) pintarCierre({ instanteSugerido: solicitud.instanteSugerido });
        else if (turno) pintarTurno();
        else pintarSinTurno();
        enfocarCarrera();
      } catch (error) {
        console.error(error);
        reemplazar(cuerpo,
          el("p", { clase: "aviso", texto: "No se pudieron leer los datos guardados en este celular. Cierra Cuadre y vuelve a abrirlo." }),
        );
      }
    }

    // "Atrás" durante el cierre vuelve al paso anterior: de la revisión al
    // formulario y del formulario a la vista del turno.
    let borradorEnRevision = null;
    const entradaCierre = crearEntradaDeHistorial({
      senal,
      alVolver() {
        if (borradorEnRevision) pintarCierre(borradorEnRevision);
        else pintarTurno();
      },
    });

    function pintarSinTurno() {
      entradaCierre.cerrar();
      titulo.textContent = "Sin turno abierto";
      reemplazar(cuerpo,
        el("p", { clase: "subtitulo", texto: "Inicia un turno en Inicio para registrar carreras." }),
        el("a", { clase: "enlace", texto: "Ir a Inicio", atributos: { href: "#/" } }),
      );
    }

    // --- Carreras del turno (HU-06) ---

    function pintarTurno() {
      entradaCierre.cerrar();
      borradorEnRevision = null;
      const { turno, carreras } = datos;
      const totales = totalesDeCarreras(carreras);
      titulo.textContent = "Turno abierto";

      // Criterio 3: totales por plataforma y por medio de pago.
      const porPlataforma = Object.entries(PLATAFORMAS).map(([id, nombre]) =>
        cifra(`${nombre}, ${textoDeCantidad(totales.porPlataforma[id].cantidad)}`, formatoCOP(totales.porPlataforma[id].total)),
      );
      const porMedio = Object.entries(MEDIOS_DE_PAGO).map(([id, nombre]) =>
        cifra(`${nombre}, ${textoDeCantidad(totales.porMedioDePago[id].cantidad)}`, formatoCOP(totales.porMedioDePago[id].total)),
      );

      // Criterio 1: de la más reciente a la más antigua, con monto, plataforma,
      // medio de pago y hora. Criterio 2: tocar una carrera abre su corrección.
      const items = ordenarCarrerasRecientes(carreras).map((carrera) => {
        const boton = el(
          "button",
          { clase: "carrera", atributos: { type: "button", "data-carrera": carrera.id } },
          el("span", { clase: "carrera-monto", texto: formatoCOP(carrera.montoAnotado) }),
          el("span", { clase: "carrera-hora", texto: formatoHora(carrera.registradaEn) }),
          el("span", { clase: "carrera-detalle", texto: `${PLATAFORMAS[carrera.plataforma]} ${MEDIO_EN_FRASE[carrera.medioDePago]}` }),
        );
        boton.addEventListener("click", () => {
          carreraParaFoco = carrera.id;
          confirmacion.hidden = true;
          registro.corregir(carrera, { limiteVerificacion: datos.configuracion.limiteVerificacion });
        });
        return el("li", {}, boton);
      });

      const cerrar = el("button", { clase: "boton boton-principal boton-grande", texto: "Cerrar turno", atributos: { type: "button" } });
      // El cierre se abre dentro del toque para que el teclado numérico salga solo.
      cerrar.addEventListener("click", () => pintarCierre());

      const aviso = crearAvisoDeTurnoAbierto(turno, avisoDeTurnoAbierto(turno, carreras, new Date()), (instanteSugerido) =>
        pintarCierre({ instanteSugerido }),
      );

      reemplazar(cuerpo,
        aviso,
        el("p", { clase: "subtitulo", texto: `Desde las ${formatoHora(turno.inicio)}, con ${formatoKm(turno.kmInicial)}` }),
        el(
          "dl",
          { clase: "cifras" },
          cifra("Carreras", String(totales.cantidad)),
          cifra("Total trabajado", formatoCOP(totales.totalTrabajado)),
          cifra("Comisión estimada", formatoCOP(totales.comisionesEstimadas)),
          cifra("Ingreso neto", formatoCOP(totales.ingresoNeto), "cifra-destacada"),
        ),
        el("h2", { texto: "Carreras" }),
        items.length > 0
          ? el("p", { clase: "nota", texto: "Toca una carrera para corregirla o eliminarla." })
          : el("p", { clase: "nota", texto: "Todavía no hay carreras en este turno. Regístralas desde Inicio." }),
        items.length > 0 ? el("ol", { clase: "lista-carreras" }, ...items) : null,
        el("h2", { texto: "Por plataforma" }),
        el("dl", { clase: "cifras cifras-compactas" }, ...porPlataforma),
        el("h2", { texto: "Por medio de pago" }),
        el("dl", { clase: "cifras cifras-compactas" }, ...porMedio),
        cerrar,
      );
    }

    // --- Cierre del turno (HU-02), en dos pasos: formulario y revisión ---

    /**
     * Formulario de cierre. Recibe el borrador cuando se vuelve desde la
     * revisión con "Corregir" (criterio 7) o la hora de fin sugerida por el
     * aviso de turno abierto (RN-33).
     * @param {{ km?: string, gasolina?: string, mantenimiento?: string, parqueadero?: string, hora?: string, instanteSugerido?: string|null }} [borrador]
     */
    function pintarCierre(borrador = {}) {
      borradorEnRevision = null;
      entradaCierre.abrir();
      const { turno, configuracion } = datos;
      titulo.textContent = "Cerrar turno";
      confirmacion.hidden = true;

      const km = campoDeLectura({ id: "km-final", nombre: "Km final", unidad: "km", ayuda: `Km inicial: ${formatoKm(turno.kmInicial)}.` });
      const gasolina = campoDeLectura({ id: "gasolina", nombre: "Gasolina", signo: "$", ayuda: "Déjalo vacío si no tanqueaste en este turno." });
      // Criterio 4: los últimos apartados, editables, pueden quedar en 0.
      const sugeridos = apartadosSugeridos(configuracion.ultimosApartados);
      const mantenimiento = campoDeLectura({ id: "apartado-mantenimiento", nombre: "Mantenimiento", signo: "$", pequeno: true });
      const parqueadero = campoDeLectura({ id: "apartado-parqueadero", nombre: "Parqueadero", signo: "$", pequeno: true });
      km.formato.poner(borrador.km ?? "");
      gasolina.formato.poner(borrador.gasolina ?? "");
      mantenimiento.formato.poner(borrador.mantenimiento ?? sugeridos.mantenimiento);
      parqueadero.formato.poner(borrador.parqueadero ?? sugeridos.parqueadero);

      // Criterio 1: la hora actual como fin, editable. Con el aviso de turno
      // abierto (RN-33), la hora de la última carrera.
      const instanteSugerido = borrador.instanteSugerido ?? null;
      const horaMostrada = instanteSugerido ? horaLocal(instanteSugerido) : horaLocal(new Date());
      const campoHora = el("input", {
        clase: "campo-hora",
        atributos: { id: "hora-fin", type: "time", value: borrador.hora ?? horaMostrada },
      });
      const aviso = el("p", { clase: "aviso", atributos: { role: "alert" } });
      const cancelar = el("button", { clase: "boton boton-secundario", texto: "Cancelar", atributos: { type: "button" } });
      const guardar = el("button", { clase: "boton boton-principal", texto: "Revisar cierre", atributos: { type: "submit" } });
      let kmPorConfirmar = null; // RN-32: km final alto que espera un segundo toque.
      // Los avisos del km van debajo de su campo: al final del formulario el
      // teclado los tapaba (hallazgo de la prueba en Android).
      const avisoKm = el("div", { clase: "aviso-campo", atributos: { id: "km-final-aviso", role: "alert" } });
      avisoKm.hidden = true;
      km.campo.setAttribute("aria-describedby", `${km.campo.getAttribute("aria-describedby")} km-final-aviso`);

      const formulario = el(
        "form",
        { clase: "cierre", atributos: { novalidate: "", "aria-label": "Cerrar turno" } },
        km.bloque,
        avisoKm,
        gasolina.bloque,
        el(
          "fieldset",
          { clase: "apartados" },
          el("legend", { texto: "Apartados" }),
          el("p", { clase: "nota", texto: "Lo que separas para el carro. Aparece el último valor; puedes cambiarlo o dejarlo en 0." }),
          el("div", { clase: "apartados-campos" }, mantenimiento.bloque, parqueadero.bloque),
        ),
        el("div", { clase: "campo-en-linea" }, el("label", { texto: "Hora de fin", atributos: { for: "hora-fin" } }), campoHora),
        el("p", { clase: "nota", texto: "Si la dejas vacía, se usa la hora actual." }),
        aviso,
        el("div", { clase: "acciones" }, cancelar, guardar),
      );

      function avisar(texto) {
        aviso.textContent = texto;
        guardar.textContent = kmPorConfirmar === null ? "Revisar cierre" : `Sí, el km final es ${formatoKm(kmPorConfirmar)}`;
      }

      /** Aviso debajo del km final; con RN-32 trae su propio botón para confirmar. */
      function avisarKm(texto) {
        const hijos = [el("p", { clase: "aviso", texto })];
        if (kmPorConfirmar !== null) {
          const confirmarKm = el("button", {
            clase: "boton boton-secundario",
            texto: `Sí, el km final es ${formatoKm(kmPorConfirmar)}`,
            atributos: { type: "button" },
          });
          confirmarKm.addEventListener("click", () => formulario.requestSubmit());
          hijos.push(confirmarKm);
        }
        avisoKm.replaceChildren(...hijos);
        avisoKm.hidden = texto === "";
        guardar.textContent = kmPorConfirmar === null ? "Revisar cierre" : `Sí, el km final es ${formatoKm(kmPorConfirmar)}`;
        if (texto !== "") {
          window.scrollTo(0, 0);
          km.campo.focus({ preventScroll: true });
        }
      }

      for (const campo of [km.campo, gasolina.campo, mantenimiento.campo, parqueadero.campo, campoHora]) {
        campo.addEventListener("input", () => {
          kmPorConfirmar = null;
          avisar("");
          avisarKm("");
        });
      }
      cancelar.addEventListener("click", () => {
        pintarTurno();
        seccion.querySelector("h1")?.focus({ preventScroll: true });
      });

      formulario.addEventListener("submit", (evento) => {
        evento.preventDefault();

        const kmFinal = interpretarKm(km.campo.value);
        if (!kmFinal.valido) {
          avisarKm(kmFinal.error);
          return;
        }
        // Criterio 3: la gasolina es opcional.
        const gastos = [];
        if (soloDigitos(gasolina.campo.value) !== "") {
          const monto = interpretarMonto(gasolina.campo.value);
          if (!monto.valido) {
            avisar(`Gasolina: ${monto.error}`);
            gasolina.campo.focus();
            return;
          }
          gastos.push({ categoria: "gasolina", monto: monto.monto });
        }
        const apartados = {
          mantenimiento: Number(soloDigitos(mantenimiento.campo.value) || "0"),
          parqueadero: Number(soloDigitos(parqueadero.campo.value) || "0"),
        };

        // HU-01, criterio 6 (también para el fin): vacía es la hora actual.
        const ahora = new Date();
        let finCierre;
        try {
          if (campoHora.value === "") finCierre = ahora.toISOString();
          else if (campoHora.value === horaMostrada) finCierre = instanteSugerido ?? ahora.toISOString();
          else finCierre = instanteDesdeHoraReciente(campoHora.value, ahora);
        } catch {
          avisar("Escribe una hora de fin válida o déjala vacía.");
          campoHora.focus();
          return;
        }

        // Criterio 2 y RN-01: se valida antes de la revisión.
        const cierre = validarCierreTurno(turno, { fin: finCierre, kmFinal: kmFinal.km });
        if (!cierre.valido) {
          if (kmFinal.km < turno.kmInicial) avisarKm(cierre.error);
          else avisar(cierre.error);
          return;
        }
        const apartadosValidos = validarApartadosDelCierre(turno, apartados);
        if (!apartadosValidos.valido) {
          avisar(apartadosValidos.error);
          return;
        }

        // Criterio 8 y RN-32: un km recorrido alto se confirma con un segundo toque.
        if (requiereVerificacionDeKm(turno.kmInicial, kmFinal.km) && kmPorConfirmar !== kmFinal.km) {
          kmPorConfirmar = kmFinal.km;
          avisarKm(`Serían ${formatoKm(kmFinal.km - turno.kmInicial)} recorridos en este turno. Revisa el km final.`);
          return;
        }

        pintarRevision({
          borrador: {
            km: km.campo.value,
            gasolina: gasolina.campo.value,
            mantenimiento: mantenimiento.campo.value,
            parqueadero: parqueadero.campo.value,
            hora: campoHora.value,
            instanteSugerido,
          },
          turnoCerrado: cierre.turno,
          gastos,
          apartados,
        });
      });

      reemplazar(cuerpo,
        el("p", { clase: "subtitulo", texto: `Desde las ${formatoHora(turno.inicio)}, ${textoDeCantidad(datos.carreras.length)}` }),
        formulario,
      );
      window.scrollTo(0, 0);
      km.campo.focus({ preventScroll: true });
    }

    /**
     * Criterio 7: revisión antes de cerrar. Nada se guarda hasta "Confirmar cierre".
     * El cálculo es el mismo del resumen final (RN-22), sobre datos todavía sin guardar.
     */
    function pintarRevision({ borrador, turnoCerrado, gastos, apartados }) {
      borradorEnRevision = borrador;
      titulo.textContent = "Revisa el cierre";
      const gastosDelBorrador = gastos.map((gasto) => ({ ...gasto, turnoId: turnoCerrado.id }));
      const apartadosDelBorrador = Object.entries(apartados).map(([categoria, monto]) => ({ turnoId: turnoCerrado.id, categoria, monto }));
      const resumen = resumenDelTurno(turnoCerrado, { carreras: datos.carreras, gastos: gastosDelBorrador, apartados: apartadosDelBorrador });

      const corregir = el("button", { clase: "boton boton-secundario", texto: "Corregir", atributos: { type: "button" } });
      const confirmar = el("button", { clase: "boton boton-principal", texto: "Confirmar cierre", atributos: { type: "button" } });
      const aviso = el("p", { clase: "aviso", atributos: { role: "alert" } });

      corregir.addEventListener("click", () => pintarCierre(borrador));
      confirmar.addEventListener("click", async () => {
        if (confirmar.disabled) return;
        confirmar.disabled = true;
        corregir.disabled = true;
        try {
          const repositorio = await obtenerRepositorio();
          await repositorio.cerrarTurno(turnoCerrado.id, { fin: turnoCerrado.fin, kmFinal: turnoCerrado.kmFinal, gastos, apartados });
          await pintarResumen(turnoCerrado.id);
        } catch (error) {
          confirmar.disabled = false;
          corregir.disabled = false;
          aviso.textContent = error?.message ?? "No se pudo cerrar el turno. Intenta de nuevo.";
        }
      });

      reemplazar(cuerpo,
        el("p", { clase: "subtitulo", texto: frase(`De ${formatoHora(turnoCerrado.inicio)} a ${formatoHora(turnoCerrado.fin)}`) }),
        el("p", { clase: "nota", texto: "Todavía no se ha guardado. Revisa las cifras y confirma." }),
        el(
          "dl",
          { clase: "cifras" },
          cifra("Km recorridos", formatoKm(resumen.km)),
          cifra("Tiempo", formatoDuracion(resumen.horas)),
          cifra("Gasolina", formatoCOP(resumen.gastosOperativos)),
          cifra("Apartados", formatoCOP(resumen.apartados.total)),
          cifra("Utilidad del turno", formatoCOP(resumen.utilidad), resumen.utilidad < 0 ? "cifra-destacada cifra-negativa" : "cifra-destacada"),
        ),
        aviso,
        el("div", { clase: "acciones" }, corregir, confirmar),
      );
      window.scrollTo(0, 0);
      titulo.focus({ preventScroll: true });
    }

    // Criterio 5: resumen del turno cerrado.
    async function pintarResumen(turnoId) {
      borradorEnRevision = null;
      entradaCierre.cerrar();
      const repositorio = await obtenerRepositorio();
      const [turno, carreras, gastos, apartados] = await Promise.all([
        repositorio.obtenerTurno(turnoId),
        repositorio.carrerasDelTurno(turnoId),
        repositorio.gastosDelTurno(turnoId),
        repositorio.apartadosDelTurno(turnoId),
      ]);
      if (senal.aborted) return;
      const resumen = resumenDelTurno(turno, { carreras, gastos, apartados });

      titulo.textContent = "Turno cerrado";
      reemplazar(cuerpo,
        el("p", {
          clase: "subtitulo",
          texto: frase(`De ${formatoHora(turno.inicio)} a ${formatoHora(turno.fin)}`),
        }),
        el(
          "dl",
          { clase: "cifras" },
          cifra("Carreras", String(resumen.cantidadCarreras)),
          cifra("Total trabajado", formatoCOP(resumen.totalTrabajado)),
          cifra("Ingreso neto", formatoCOP(resumen.ingresoNeto)),
          cifra("Gasolina", formatoCOP(resumen.gastosOperativos)),
          cifra("Apartados", formatoCOP(resumen.apartados.total)),
          cifra("Utilidad del turno", formatoCOP(resumen.utilidad), resumen.utilidad < 0 ? "cifra-destacada cifra-negativa" : "cifra-destacada"),
          cifra("Tiempo", formatoDuracion(resumen.horas)),
          cifra("Km recorridos", formatoKm(resumen.km)),
        ),
        el("p", { clase: "nota", texto: "Utilidad = ingreso neto − gasolina − apartados." }),
        el("a", { clase: "enlace", texto: "Volver a Inicio", atributos: { href: "#/" } }),
      );
      titulo.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }

    cargar();
    return seccion;
  },
};

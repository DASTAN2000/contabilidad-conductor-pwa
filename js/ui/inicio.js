// Pantalla de inicio: saldo estimado de cada plataforma, iniciar turno (HU-01)
// y registrar carrera (HU-04). Los datos se leen del repositorio y los
// resultados se calculan con js/dominio cada vez (documento 04, principio 1).

import { PLATAFORMAS, saldoEstimado, textoDeSaldo, totalesDeCarreras } from "../dominio/carreras.js";
import { formatoHora, horaLocal, instanteDesdeHoraReciente } from "../dominio/fechas.js";
import { formatoCOP } from "../dominio/monto.js";
import { avisoDeTurnoAbierto, formatoKm, interpretarKm, kmInicialSugerido, ultimoTurnoCerrado } from "../dominio/turnos.js";
import { crearRecordatorioDeRespaldo } from "./aviso-respaldo.js";
import { crearAvisoDeTurnoAbierto, solicitarCierre } from "./aviso-turno.js";
import { conectarCampoConMiles } from "./campo-con-miles.js";
import { el, reemplazar } from "./dom.js";
import { MEDIO_EN_FRASE, crearRegistroDeCarrera } from "./registro-carrera.js";
import { obtenerRepositorio } from "./repositorio.js";
import { frase, textoDeCantidad } from "./textos.js";

const SEGUNDOS_CONFIRMACION = 6;

export const pantallaInicio = {
  /** @param {{ senal: AbortSignal }} contexto */
  crear({ senal }) {
    const titulo = el("h1", { texto: "Inicio" });
    const cuerpo = el("div", { clase: "inicio-cuerpo" }, el("p", { clase: "nota", texto: "Cargando…" }));
    const textoConfirmacion = el("p", { clase: "confirmacion-texto" });
    const confirmacion = el("div", { clase: "confirmacion", atributos: { role: "status", "aria-live": "polite" } }, textoConfirmacion);
    confirmacion.hidden = true;
    const saldos = el("section", { clase: "saldos", atributos: { "aria-labelledby": "titulo-saldos" } });
    const recordatorio = el("div", { clase: "recordatorio" });
    const seccion = el("section", { clase: "pantalla inicio" }, titulo, confirmacion, recordatorio, cuerpo, saldos);

    let datos = null;
    let temporizador = null;
    let seleccionAlAbrir = null; // Para que "Deshacer" la restaure.
    senal.addEventListener("abort", () => clearTimeout(temporizador));

    const registro = crearRegistroDeCarrera({
      senal,
      alGuardar(carrera) {
        cargar().then(() => {
          const saldo = textoDeSaldo(carrera.plataforma, saldoEstimado(datos.carreras, carrera.plataforma));
          // HU-04, criterio 9: "Deshacer" mientras se muestra la confirmación.
          const seleccionAnterior = seleccionAlAbrir;
          confirmar(`Carrera guardada: ${detalleDeCarrera(carrera)}. ${saldo}.`, { deshacer: () => deshacer(carrera, seleccionAnterior) });
          seccion.querySelector("[data-accion='registrar']")?.focus({ preventScroll: true });
        });
      },
      alCerrar() {
        seccion.querySelector("[data-accion='registrar']")?.focus({ preventScroll: true });
      },
    });
    seccion.append(registro.elemento);

    function detalleDeCarrera(carrera) {
      return `${formatoCOP(carrera.montoAnotado)} en ${PLATAFORMAS[carrera.plataforma]} ${MEDIO_EN_FRASE[carrera.medioDePago]}`;
    }

    /**
     * Muestra una confirmación breve. Con "deshacer", agrega el botón, que
     * desaparece junto con la confirmación.
     */
    function confirmar(texto, { deshacer: alDeshacer } = {}) {
      textoConfirmacion.textContent = texto;
      confirmacion.querySelector(".boton-deshacer")?.remove();
      if (alDeshacer) {
        const boton = el("button", { clase: "boton boton-secundario boton-deshacer", texto: "Deshacer", atributos: { type: "button" } });
        boton.addEventListener("click", () => {
          boton.disabled = true;
          alDeshacer();
        });
        confirmacion.append(boton);
      }
      confirmacion.hidden = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        confirmacion.hidden = true;
        confirmacion.querySelector(".boton-deshacer")?.remove();
      }, SEGUNDOS_CONFIRMACION * 1000);
    }

    // HU-04, criterio 9: deshacer elimina la carrera recién guardada sin
    // pedir otra confirmación; el saldo se recalcula al volver a cargar.
    // También restaura la plataforma y el medio de pago de antes, porque casi
    // siempre se deshace por haber elegido mal.
    async function deshacer(carrera, seleccionAnterior) {
      try {
        const repositorio = await obtenerRepositorio();
        await repositorio.deshacerCarrera(carrera.id, seleccionAnterior);
        await cargar();
        confirmar(`Carrera deshecha: ${detalleDeCarrera(carrera)}.`);
      } catch (error) {
        confirmar(error?.message ?? "No se pudo deshacer la carrera.");
      }
      seccion.querySelector("[data-accion='registrar']")?.focus({ preventScroll: true });
    }

    async function cargar() {
      try {
        const repositorio = await obtenerRepositorio();
        const [turnoAbierto, turnos, carreras, configuracion] = await Promise.all([
          repositorio.obtenerTurnoAbierto(),
          repositorio.listarTurnos(),
          repositorio.listarCarreras(),
          repositorio.leerConfiguracion(),
        ]);
        datos = { turnoAbierto, turnos, carreras, configuracion };
        if (senal.aborted) return;
        pintar();
      } catch (error) {
        console.error(error);
        titulo.textContent = "Inicio";
        reemplazar(cuerpo,
          el("p", { clase: "aviso", texto: "No se pudieron leer los datos guardados en este celular. Cierra Cuadre y vuelve a abrirlo." }),
        );
      }
    }

    function pintar() {
      // HU-15, criterio 4: recordatorio de respaldo.
      reemplazar(recordatorio, crearRecordatorioDeRespaldo(datos));
      pintarSaldos();
      if (datos.turnoAbierto) pintarTurnoAbierto();
      else pintarInicioDeTurno();
    }

    function pintarSaldos() {
      // HU-08, criterio 4: lo estimado se distingue de un saldo real.
      const items = Object.keys(PLATAFORMAS).map((plataforma) => {
        const saldo = saldoEstimado(datos.carreras, plataforma);
        const clase = saldo > 0 ? "saldo saldo-a-recibir" : saldo < 0 ? "saldo saldo-a-pagar" : "saldo";
        return el("li", { clase, texto: textoDeSaldo(plataforma, saldo) });
      });
      reemplazar(saldos,
        el("h2", { texto: "Saldo estimado", atributos: { id: "titulo-saldos" } }),
        el("ul", { clase: "lista-saldos" }, ...items),
        el("p", { clase: "nota", texto: "Calculado con la comisión estimada. El saldo real puede variar." }),
      );
    }

    // --- Turno abierto: registrar carrera (HU-04) ---

    function pintarTurnoAbierto() {
      const turno = datos.turnoAbierto;
      const totales = totalesDeCarreras(datos.carreras.filter((c) => c.turnoId === turno.id));
      titulo.textContent = "Turno abierto";

      const registrar = el("button", {
        clase: "boton boton-principal boton-grande",
        texto: "Registrar carrera",
        atributos: { type: "button", "data-accion": "registrar" },
      });
      registrar.addEventListener("click", () => {
        confirmacion.hidden = true;
        seleccionAlAbrir = { ...datos.configuracion.ultimaSeleccion };
        registro.abrir({
          seleccion: datos.configuracion.ultimaSeleccion,
          limiteVerificacion: datos.configuracion.limiteVerificacion,
        });
      });

      // RN-33: aviso si el turno parece olvidado. Nunca se cierra solo.
      const aviso = crearAvisoDeTurnoAbierto(turno, avisoDeTurnoAbierto(turno, datos.carreras, new Date()), (instanteSugerido) => {
        solicitarCierre(instanteSugerido);
        location.hash = "#/turno";
      });

      reemplazar(cuerpo,
        aviso,
        el("p", { clase: "subtitulo", texto: `Desde las ${formatoHora(turno.inicio)}, con ${formatoKm(turno.kmInicial)}` }),
        registrar,
        el(
          "dl",
          { clase: "cifras" },
          el("div", {}, el("dt", { texto: "En este turno" }), el("dd", { texto: textoDeCantidad(totales.cantidad) })),
          el("div", {}, el("dt", { texto: "Total trabajado" }), el("dd", { texto: formatoCOP(totales.totalTrabajado) })),
        ),
        el("a", { clase: "enlace", texto: "Ver las carreras del turno", atributos: { href: "#/turno" } }),
      );
    }

    // --- Sin turno: iniciar turno (HU-01; HU-04, criterio 7) ---

    function pintarInicioDeTurno() {
      titulo.textContent = "Sin turno abierto";
      const anterior = ultimoTurnoCerrado(datos.turnos);
      const sugerido = kmInicialSugerido(anterior);

      const campoKm = el("input", {
        clase: "lectura-campo",
        atributos: {
          id: "km-inicial",
          type: "text",
          inputmode: "numeric",
          pattern: "[0-9.]*",
          autocomplete: "off",
          enterkeyhint: "done",
          maxlength: "9",
          placeholder: "0",
          "aria-describedby": "ayuda-km aviso-turno",
        },
      });
      const horaMostrada = horaLocal(new Date());
      const campoHora = el("input", { clase: "campo-hora", atributos: { id: "hora-inicio", type: "time", value: horaMostrada } });
      const aviso = el("p", { clase: "aviso", atributos: { id: "aviso-turno", role: "alert" } });
      const iniciar = el("button", { clase: "boton boton-principal boton-grande", texto: "Iniciar turno", atributos: { type: "submit" } });

      const formato = conectarCampoConMiles(campoKm, () => {
        aviso.textContent = "";
      });
      // Criterio 2: el km final del turno anterior, editable.
      if (sugerido !== null) formato.poner(sugerido);

      const formulario = el(
        "form",
        { clase: "iniciar-turno", atributos: { novalidate: "", "aria-label": "Iniciar turno" } },
        el("p", { clase: "subtitulo", texto: "Inicia un turno para registrar carreras." }),
        el("label", { clase: "lectura", atributos: { for: "km-inicial" } },
          el("span", { clase: "lectura-nombre", texto: "Km inicial" }),
          el("span", { clase: "lectura-ventana" }, campoKm, el("span", { clase: "lectura-unidad", texto: "km", atributos: { "aria-hidden": "true" } })),
        ),
        el("p", {
          clase: "nota",
          texto: sugerido === null ? "El km que marca el carro al empezar." : `Sugerido: el km final del turno anterior (${formatoKm(sugerido)}).`,
          atributos: { id: "ayuda-km" },
        }),
        el("div", { clase: "campo-en-linea" }, el("label", { texto: "Hora de inicio", atributos: { for: "hora-inicio" } }), campoHora),
        el("p", { clase: "nota", texto: "Si la dejas vacía, se usa la hora actual." }),
        aviso,
        iniciar,
      );

      formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        if (iniciar.disabled) return;
        const km = interpretarKm(campoKm.value);
        if (!km.valido) {
          aviso.textContent = km.error;
          campoKm.focus();
          return;
        }
        const ahora = new Date();
        let inicio;
        try {
          // Criterio 1: la hora actual; criterio 5: la hora corregida.
          // Criterio 6: si la hora queda vacía, se usa la hora actual.
          const usarAhora = campoHora.value === "" || campoHora.value === horaMostrada;
          inicio = usarAhora ? ahora.toISOString() : instanteDesdeHoraReciente(campoHora.value, ahora);
        } catch {
          aviso.textContent = "Escribe una hora de inicio válida.";
          campoHora.focus();
          return;
        }

        iniciar.disabled = true;
        try {
          const repositorio = await obtenerRepositorio();
          const { turno, advertencias } = await repositorio.iniciarTurno({ inicio, kmInicial: km.km });
          await cargar();
          // Criterio 3: el km fuera de turno queda registrado y se le muestra.
          const partes = [frase(`Turno iniciado a las ${formatoHora(turno.inicio)}`)];
          if (turno.kmFueraDeTurno > 0) partes.push(`${formatoKm(turno.kmFueraDeTurno)} fuera de turno desde el turno anterior.`);
          partes.push(...advertencias);
          confirmar(partes.join(" "));
          seccion.querySelector("[data-accion='registrar']")?.focus({ preventScroll: true });
        } catch (error) {
          // Criterio 4: si ya había un turno abierto (por ejemplo, en otra
          // pestaña), se recarga la pantalla y queda a la vista ese turno.
          iniciar.disabled = false;
          aviso.textContent = error?.message ?? "No se pudo iniciar el turno. Intenta de nuevo.";
          if (/turno abierto/i.test(aviso.textContent)) {
            await cargar();
            confirmar(error.message);
          }
        }
      });

      reemplazar(cuerpo, formulario);
    }

    cargar();
    return seccion;
  },
};

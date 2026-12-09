// Pantalla del turno abierto: carreras del turno con sus totales (HU-06) y
// cierre del turno con su resumen (HU-02). Los resultados se calculan con
// js/dominio cada vez (documento 04, principio 1).

import { MEDIOS_DE_PAGO, PLATAFORMAS, ordenarCarrerasRecientes, totalesDeCarreras } from "../dominio/carreras.js";
import { formatoDuracion, formatoHora, horaLocal, instanteDesdeHoraReciente } from "../dominio/fechas.js";
import { apartadosSugeridos } from "../dominio/gastos.js";
import { formatoCOP, interpretarMonto, soloDigitos } from "../dominio/monto.js";
import { resumenDelTurno } from "../dominio/resumen.js";
import { formatoKm, interpretarKm } from "../dominio/turnos.js";
import { conectarCampoConMiles } from "./campo-con-miles.js";
import { el } from "./dom.js";
import { MEDIO_EN_FRASE, crearRegistroDeCarrera } from "./registro-carrera.js";
import { obtenerRepositorio } from "./repositorio.js";
import { frase, textoDeCantidad } from "./textos.js";

const SEGUNDOS_CONFIRMACION = 6;

/** Una fila "concepto: valor" de una lista de cifras. */
function cifra(concepto, valor, clase) {
  return el("div", clase ? { clase } : {}, el("dt", { texto: concepto }), el("dd", { texto: valor }));
}

/**
 * Campo de lectura (monto o km) con su etiqueta.
 * @param {{ id: string, nombre: string, signo?: string, unidad?: string, pequeno?: boolean, ayuda?: string }} opciones
 */
function campoDeLectura({ id, nombre, signo, unidad, pequeno, ayuda }) {
  const campo = el("input", {
    clase: "lectura-campo",
    atributos: {
      id,
      type: "text",
      inputmode: "numeric",
      pattern: "[0-9.]*",
      autocomplete: "off",
      enterkeyhint: "next",
      maxlength: "11",
      placeholder: "0",
      ...(ayuda ? { "aria-describedby": `${id}-ayuda` } : {}),
    },
  });
  const etiqueta = el(
    "label",
    { clase: pequeno ? "lectura lectura-pequena" : "lectura", atributos: { for: id } },
    el("span", { clase: "lectura-nombre", texto: nombre }),
    el(
      "span",
      { clase: "lectura-ventana" },
      signo ? el("span", { clase: "lectura-signo", texto: signo, atributos: { "aria-hidden": "true" } }) : null,
      campo,
      unidad ? el("span", { clase: "lectura-unidad", texto: unidad, atributos: { "aria-hidden": "true" } }) : null,
    ),
  );
  const nota = ayuda ? el("p", { clase: "nota", texto: ayuda, atributos: { id: `${id}-ayuda` } }) : null;
  return { campo, bloque: el("div", { clase: "bloque-lectura" }, etiqueta, nota), formato: conectarCampoConMiles(campo) };
}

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
        if (turno) pintarTurno();
        else pintarSinTurno();
        enfocarCarrera();
      } catch (error) {
        console.error(error);
        cuerpo.replaceChildren(
          el("p", { clase: "aviso", texto: "No se pudieron leer los datos guardados en este celular. Cierra Cuadre y vuelve a abrirlo." }),
        );
      }
    }

    function pintarSinTurno() {
      titulo.textContent = "Sin turno abierto";
      cuerpo.replaceChildren(
        el("p", { clase: "subtitulo", texto: "Inicia un turno en Inicio para registrar carreras." }),
        el("a", { clase: "enlace", texto: "Ir a Inicio", atributos: { href: "#/" } }),
      );
    }

    // --- Carreras del turno (HU-06) ---

    function pintarTurno() {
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
      cerrar.addEventListener("click", pintarCierre);

      cuerpo.replaceChildren(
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

    // --- Cierre del turno (HU-02) ---

    function pintarCierre() {
      const { turno, configuracion } = datos;
      titulo.textContent = "Cerrar turno";
      confirmacion.hidden = true;

      const km = campoDeLectura({ id: "km-final", nombre: "Km final", unidad: "km", ayuda: `Km inicial: ${formatoKm(turno.kmInicial)}.` });
      const gasolina = campoDeLectura({ id: "gasolina", nombre: "Gasolina", signo: "$", ayuda: "Déjalo vacío si no tanqueaste en este turno." });
      // Criterio 4: los últimos apartados, editables, pueden quedar en 0.
      const sugeridos = apartadosSugeridos(configuracion.ultimosApartados);
      const mantenimiento = campoDeLectura({ id: "apartado-mantenimiento", nombre: "Mantenimiento", signo: "$", pequeno: true });
      const parqueadero = campoDeLectura({ id: "apartado-parqueadero", nombre: "Parqueadero", signo: "$", pequeno: true });
      mantenimiento.formato.poner(sugeridos.mantenimiento);
      parqueadero.formato.poner(sugeridos.parqueadero);

      // Criterio 1: la hora actual como fin, editable.
      const horaMostrada = horaLocal(new Date());
      const campoHora = el("input", { clase: "campo-hora", atributos: { id: "hora-fin", type: "time", value: horaMostrada, required: "" } });
      const aviso = el("p", { clase: "aviso", atributos: { role: "alert" } });
      const cancelar = el("button", { clase: "boton boton-secundario", texto: "Cancelar", atributos: { type: "button" } });
      const guardar = el("button", { clase: "boton boton-principal", texto: "Cerrar turno", atributos: { type: "submit" } });

      const formulario = el(
        "form",
        { clase: "cierre", atributos: { novalidate: "", "aria-label": "Cerrar turno" } },
        km.bloque,
        gasolina.bloque,
        el(
          "fieldset",
          { clase: "apartados" },
          el("legend", { texto: "Apartados" }),
          el("p", { clase: "nota", texto: "Lo que separas para el carro. Aparece el último valor; puedes cambiarlo o dejarlo en 0." }),
          el("div", { clase: "apartados-campos" }, mantenimiento.bloque, parqueadero.bloque),
        ),
        el("div", { clase: "campo-en-linea" }, el("label", { texto: "Hora de fin", atributos: { for: "hora-fin" } }), campoHora),
        aviso,
        el("div", { clase: "acciones" }, cancelar, guardar),
      );

      for (const campo of [km.campo, gasolina.campo, mantenimiento.campo, parqueadero.campo]) {
        campo.addEventListener("input", () => {
          aviso.textContent = "";
        });
      }
      cancelar.addEventListener("click", () => {
        pintarTurno();
        seccion.querySelector("h1")?.focus({ preventScroll: true });
      });

      formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        if (guardar.disabled) return;

        const kmFinal = interpretarKm(km.campo.value);
        if (!kmFinal.valido) {
          aviso.textContent = kmFinal.error;
          km.campo.focus();
          return;
        }
        // Criterio 3: la gasolina es opcional.
        const gastos = [];
        if (soloDigitos(gasolina.campo.value) !== "") {
          const monto = interpretarMonto(gasolina.campo.value);
          if (!monto.valido) {
            aviso.textContent = `Gasolina: ${monto.error}`;
            gasolina.campo.focus();
            return;
          }
          gastos.push({ categoria: "gasolina", monto: monto.monto });
        }
        const apartados = {
          mantenimiento: Number(soloDigitos(mantenimiento.campo.value) || "0"),
          parqueadero: Number(soloDigitos(parqueadero.campo.value) || "0"),
        };
        const ahora = new Date();
        let fin;
        try {
          fin = campoHora.value === horaMostrada ? ahora.toISOString() : instanteDesdeHoraReciente(campoHora.value, ahora);
        } catch {
          aviso.textContent = "Escribe una hora de fin válida.";
          campoHora.focus();
          return;
        }

        guardar.disabled = true;
        try {
          const repositorio = await obtenerRepositorio();
          // Criterio 2: el repositorio rechaza un km final menor y explica por qué.
          await repositorio.cerrarTurno(turno.id, { fin, kmFinal: kmFinal.km, gastos, apartados });
          await pintarResumen(turno.id);
        } catch (error) {
          guardar.disabled = false;
          aviso.textContent = error?.message ?? "No se pudo cerrar el turno. Intenta de nuevo.";
        }
      });

      cuerpo.replaceChildren(
        el("p", { clase: "subtitulo", texto: `Desde las ${formatoHora(turno.inicio)}, ${textoDeCantidad(datos.carreras.length)}` }),
        formulario,
      );
      window.scrollTo(0, 0);
      km.campo.focus({ preventScroll: true });
    }

    // Criterio 5: resumen del turno cerrado.
    async function pintarResumen(turnoId) {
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
      cuerpo.replaceChildren(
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
          cifra("Horas", formatoDuracion(resumen.horas)),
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

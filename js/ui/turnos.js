// Pantalla Turnos (HU-03): historial de turnos cerrados. Tocar uno abre su
// corrección (horas, km y apartados) y permite eliminarlo con sus carreras
// (RN-29). Como se guardan hechos y no resultados, al corregir se recalculan
// solos los saldos, el fondo del carro y los resúmenes.

import { fechaNegocio, formatoDuracion, formatoFecha, formatoHora, horaLocal, instanteDesdeFechaYHora } from "../dominio/fechas.js";
import { formatoCOP, soloDigitos } from "../dominio/monto.js";
import { resumenDelTurno } from "../dominio/resumen.js";
import { ESTADOS_TURNO, cambiosDelTurno, formatoKm, interpretarKm, requiereVerificacionDeKm } from "../dominio/turnos.js";
import { campoDeLectura, cifra } from "./campos.js";
import { el, reemplazar } from "./dom.js";
import { crearEntradaDeHistorial } from "./historial.js";
import { obtenerRepositorio } from "./repositorio.js";
import { frase, textoDeCantidad } from "./textos.js";

const SEGUNDOS_CONFIRMACION = 6;

/** "Sus 2 gastos" para el aviso de eliminar. */
function textoDeGastos(cantidad) {
  return cantidad === 1 ? "Su gasto se conserva, sin turno" : `Sus ${cantidad} gastos se conservan, sin turno`;
}

/** Fecha (AAAA-MM-DD) y hora (HH:MM) de Colombia de un instante, para los campos. */
function fechaYHora(instante) {
  return { fecha: fechaNegocio(instante), hora: horaLocal(instante) };
}

export const pantallaTurnos = {
  /** @param {{ senal: AbortSignal }} contexto */
  crear({ senal }) {
    const titulo = el("h1", { texto: "Turnos" });
    const confirmacion = el("p", { clase: "confirmacion", atributos: { role: "status", "aria-live": "polite" } });
    confirmacion.hidden = true;
    const cuerpo = el("div", { clase: "turnos-cuerpo" }, el("p", { clase: "nota", texto: "Cargando…" }));
    const seccion = el("section", { clase: "pantalla turnos" }, titulo, confirmacion, cuerpo);

    let datos = null;
    let temporizador = null;
    let turnoParaFoco = null;
    senal.addEventListener("abort", () => clearTimeout(temporizador));

    const entrada = crearEntradaDeHistorial({ senal, alVolver: () => pintarLista() });

    function confirmar(texto) {
      confirmacion.textContent = texto;
      confirmacion.hidden = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        confirmacion.hidden = true;
      }, SEGUNDOS_CONFIRMACION * 1000);
    }

    async function cargar() {
      try {
        const repositorio = await obtenerRepositorio();
        const [turnos, carreras, gastos, apartados] = await Promise.all([
          repositorio.listarTurnos(),
          repositorio.listarCarreras(),
          repositorio.listarGastos(),
          repositorio.listarApartados(),
        ]);
        datos = { turnos, carreras, gastos, apartados };
        return !senal.aborted;
      } catch (error) {
        console.error(error);
        reemplazar(
          cuerpo,
          el("p", { clase: "aviso", texto: "No se pudieron leer los datos guardados en este celular. Cierra Cuadre y vuelve a abrirlo." }),
        );
        return false;
      }
    }

    function resumen(turno) {
      return resumenDelTurno(turno, datos);
    }

    // --- Lista de turnos cerrados ---

    function pintarLista() {
      entrada.cerrar();
      titulo.textContent = "Turnos";
      const cerrados = datos.turnos.filter((turno) => turno.estado === ESTADOS_TURNO.cerrado);
      const hoy = fechaNegocio(new Date());

      if (cerrados.length === 0) {
        reemplazar(cuerpo, el("p", { clase: "nota", texto: "Todavía no hay turnos cerrados. Cuando cierres uno, aparece aquí." }));
        return;
      }

      // listarTurnos ya viene del más reciente al más antiguo.
      const items = cerrados.map((turno) => {
        const cifras = resumen(turno);
        const fecha = formatoFecha(turno.fechaNegocio, { referencia: hoy });
        const detalle = `De ${formatoHora(turno.inicio)} a ${formatoHora(turno.fin)}, ${formatoKm(cifras.km)}, ${textoDeCantidad(cifras.cantidadCarreras)}`;
        const boton = el(
          "button",
          {
            clase: "carrera turno-fila",
            atributos: {
              type: "button",
              "data-id": turno.id,
              "aria-label": `Turno del ${fecha}. Utilidad ${formatoCOP(cifras.utilidad)}. ${frase(detalle)} Tocar para corregir.`,
            },
          },
          el("span", { clase: "turno-fecha", texto: fecha }),
          el("span", { clase: cifras.utilidad < 0 ? "carrera-monto cifra-en-deuda" : "carrera-monto", texto: formatoCOP(cifras.utilidad) }),
          el("span", { clase: "carrera-detalle", texto: detalle }),
        );
        boton.addEventListener("click", () => pintarCorreccion(turno));
        return el("li", {}, boton);
      });

      reemplazar(
        cuerpo,
        el("p", { clase: "nota", texto: "La cifra de cada turno es su utilidad. Toca un turno para corregirlo o eliminarlo." }),
        el("ul", { clase: "lista-carreras" }, ...items),
      );

      if (turnoParaFoco) {
        cuerpo.querySelector(`[data-id="${CSS.escape(turnoParaFoco)}"]`)?.focus({ preventScroll: true });
        turnoParaFoco = null;
      }
    }

    // --- Corrección de un turno cerrado (HU-03) ---

    /** Fecha y hora en una sola fila, con una etiqueta para ambas. */
    function campoFechaYHora(id, nombre, instante) {
      const { fecha, hora } = fechaYHora(instante);
      const campoFecha = el("input", { clase: "campo-hora", atributos: { id: `${id}-fecha`, type: "date", value: fecha } });
      const campoHora = el("input", {
        clase: "campo-hora",
        atributos: { id: `${id}-hora`, type: "time", value: hora, "aria-label": `Hora de ${nombre.toLowerCase()}` },
      });
      const bloque = el(
        "div",
        { clase: "fecha-y-hora" },
        el("label", { texto: nombre, atributos: { for: `${id}-fecha` } }),
        el("div", { clase: "fecha-y-hora-campos" }, campoFecha, campoHora),
      );
      return { bloque, campoFecha, campoHora };
    }

    /** Instante de un campo de fecha y hora; sin cambios, conserva el original con sus segundos. */
    function instanteDelCampo({ campoFecha, campoHora }, original) {
      const mostrado = fechaYHora(original);
      if (campoFecha.value === mostrado.fecha && campoHora.value === mostrado.hora) return original;
      return instanteDesdeFechaYHora(campoFecha.value, campoHora.value);
    }

    function pintarCorreccion(turno) {
      entrada.abrir();
      confirmacion.hidden = true;
      titulo.textContent = "Corregir turno";
      const cifras = resumen(turno);
      const fecha = formatoFecha(turno.fechaNegocio, { referencia: fechaNegocio(new Date()) });
      const gastosDelTurno = datos.gastos.filter((gasto) => gasto.turnoId === turno.id).length;

      const inicio = campoFechaYHora("inicio", "Inicio", turno.inicio);
      const fin = campoFechaYHora("fin", "Fin", turno.fin);
      const kmInicial = campoDeLectura({ id: "km-inicial", nombre: "Km inicial", unidad: "km", pequeno: true });
      const kmFinal = campoDeLectura({ id: "km-final", nombre: "Km final", unidad: "km", pequeno: true });
      kmInicial.formato.poner(turno.kmInicial);
      kmFinal.formato.poner(turno.kmFinal);
      const mantenimiento = campoDeLectura({ id: "apartado-mantenimiento", nombre: "Mantenimiento", signo: "$", pequeno: true });
      const parqueadero = campoDeLectura({ id: "apartado-parqueadero", nombre: "Parqueadero", signo: "$", pequeno: true });
      mantenimiento.formato.poner(cifras.apartados.mantenimiento);
      parqueadero.formato.poner(cifras.apartados.parqueadero);

      // Avisos arriba, debajo de los km, donde el teclado no los tapa.
      const aviso = el("div", { clase: "aviso-campo", atributos: { role: "alert" } });
      aviso.hidden = true;
      const cancelar = el("button", { clase: "boton boton-secundario", texto: "Cancelar", atributos: { type: "button" } });
      const guardar = el("button", { clase: "boton boton-principal", texto: "Guardar cambios", atributos: { type: "submit" } });
      const eliminar = el("button", { clase: "boton boton-peligro", texto: "Eliminar turno", atributos: { type: "button" } });
      const estado = { kmPorConfirmar: null, carrerasPorEliminar: null, guardando: false };

      const formulario = el(
        "form",
        { clase: "correccion-turno", atributos: { novalidate: "", "aria-label": `Corregir el turno del ${fecha}` } },
        inicio.bloque,
        fin.bloque,
        el("div", { clase: "apartados-campos" }, kmInicial.bloque, kmFinal.bloque),
        aviso,
        el(
          "fieldset",
          { clase: "apartados" },
          el("legend", { texto: "Apartados" }),
          el("div", { clase: "apartados-campos" }, mantenimiento.bloque, parqueadero.bloque),
        ),
        el("p", { clase: "nota", texto: "La gasolina y los demás gastos se corrigen en Gastos." }),
        el("div", { clase: "acciones" }, cancelar, guardar),
        eliminar,
      );

      function avisar(texto, confirmarCon = null) {
        const hijos = texto ? [el("p", { clase: "aviso", texto })] : [];
        if (texto && confirmarCon) {
          const boton = el("button", { clase: "boton boton-secundario", texto: confirmarCon.texto, atributos: { type: "button" } });
          boton.addEventListener("click", confirmarCon.accion);
          hijos.push(boton);
        }
        aviso.replaceChildren(...hijos);
        aviso.hidden = hijos.length === 0;
        guardar.textContent = estado.kmPorConfirmar === null ? "Guardar cambios" : "Sí, guardar";
        eliminar.textContent =
          estado.carrerasPorEliminar === null
            ? "Eliminar turno"
            : `Sí, eliminar el turno y ${estado.carrerasPorEliminar === 1 ? "su carrera" : `sus ${estado.carrerasPorEliminar} carreras`}`;
        if (texto) aviso.scrollIntoView({ block: "nearest" });
      }

      // HU-03, criterio 3: cualquier otro cambio o "Cancelar" anula la eliminación.
      function reiniciar() {
        estado.kmPorConfirmar = null;
        estado.carrerasPorEliminar = null;
        avisar("");
      }
      for (const campo of formulario.querySelectorAll("input")) campo.addEventListener("input", reiniciar);
      cancelar.addEventListener("click", () => pintarLista());

      async function ejecutar(trabajo) {
        if (estado.guardando) return;
        estado.guardando = true;
        for (const boton of [guardar, eliminar, cancelar]) boton.disabled = true;
        try {
          await trabajo(await obtenerRepositorio());
        } catch (error) {
          estado.kmPorConfirmar = null;
          estado.carrerasPorEliminar = null;
          avisar(error?.message ?? "No se pudo guardar. Intenta de nuevo.");
        } finally {
          estado.guardando = false;
          for (const boton of [guardar, eliminar, cancelar]) boton.disabled = false;
        }
      }

      formulario.addEventListener("submit", (evento) => {
        evento.preventDefault();
        estado.carrerasPorEliminar = null;

        let instanteInicio;
        let instanteFin;
        try {
          instanteInicio = instanteDelCampo(inicio, turno.inicio);
          instanteFin = instanteDelCampo(fin, turno.fin);
        } catch {
          avisar("Escribe la fecha y la hora de inicio y de fin.");
          return;
        }
        const kmI = interpretarKm(kmInicial.campo.value);
        const kmF = interpretarKm(kmFinal.campo.value);
        if (!kmI.valido || !kmF.valido) {
          avisar(`${kmI.valido ? "Km final" : "Km inicial"}: ${(kmI.valido ? kmF : kmI).error}`);
          return;
        }
        const apartados = {
          mantenimiento: Number(soloDigitos(mantenimiento.campo.value) || "0"),
          parqueadero: Number(soloDigitos(parqueadero.campo.value) || "0"),
        };

        // Si no cambió nada, no se guarda ni se dice "corregido".
        const cambios = cambiosDelTurno(turno, { inicio: instanteInicio, fin: instanteFin, kmInicial: kmI.km, kmFinal: kmF.km });
        const apartadosCambiaron =
          apartados.mantenimiento !== cifras.apartados.mantenimiento || apartados.parqueadero !== cifras.apartados.parqueadero;
        if (Object.keys(cambios).length === 0 && !apartadosCambiaron) {
          avisar("No cambiaste nada: el turno queda como estaba.");
          return;
        }

        // RN-32: un km recorrido alto se confirma, igual que al cerrar.
        if (requiereVerificacionDeKm(kmI.km, kmF.km) && estado.kmPorConfirmar !== kmF.km) {
          estado.kmPorConfirmar = kmF.km;
          avisar(`Serían ${formatoKm(kmF.km - kmI.km)} recorridos en este turno. Revisa los km.`, {
            texto: `Sí, son ${formatoKm(kmF.km - kmI.km)}`,
            accion: () => formulario.requestSubmit(),
          });
          return;
        }

        ejecutar(async (repositorio) => {
          const corregido = await repositorio.corregirTurnoCerrado(turno.id, cambios, apartados);
          if (!(await cargar())) return;
          turnoParaFoco = corregido.id;
          pintarLista();
          confirmar(`Turno del ${formatoFecha(corregido.fechaNegocio)} corregido. Los saldos y el fondo del carro ya están al día.`);
        });
      });

      // HU-03, criterio 2: antes de confirmar se dice cuántas carreras se eliminan.
      eliminar.addEventListener("click", () => {
        if (estado.carrerasPorEliminar === null) {
          ejecutar(async (repositorio) => {
            const cantidad = await repositorio.contarCarrerasDelTurno(turno.id);
            estado.kmPorConfirmar = null;
            estado.carrerasPorEliminar = cantidad;
            const partes = [
              cantidad === 0
                ? "Se eliminará el turno; no tiene carreras"
                : `Se eliminarán el turno y ${cantidad === 1 ? "su carrera" : `sus ${cantidad} carreras`}`,
            ];
            if (gastosDelTurno > 0) partes.push(textoDeGastos(gastosDelTurno));
            avisar(`${partes.map(frase).join(" ")} Toca otra vez para confirmar. No se puede deshacer.`);
          });
          return;
        }
        const cantidad = estado.carrerasPorEliminar;
        ejecutar(async (repositorio) => {
          await repositorio.eliminarTurno(turno.id);
          if (!(await cargar())) return;
          pintarLista();
          confirmar(`Turno del ${fecha} eliminado${cantidad > 0 ? `, con ${textoDeCantidad(cantidad)}` : ""}.`);
          titulo.focus({ preventScroll: true });
        });
      });

      reemplazar(
        cuerpo,
        el("p", { clase: "subtitulo", texto: `Turno del ${fecha}` }),
        el(
          "dl",
          { clase: "cifras cifras-compactas" },
          cifra("Ingreso neto", formatoCOP(cifras.ingresoNeto)),
          cifra("Gasolina", formatoCOP(cifras.gastosOperativos)),
          cifra("Tiempo", formatoDuracion(cifras.horas)),
          cifra("Utilidad del turno", formatoCOP(cifras.utilidad), cifras.utilidad < 0 ? "cifra-destacada cifra-negativa" : "cifra-destacada"),
        ),
        formulario,
      );
      window.scrollTo(0, 0);
      titulo.focus({ preventScroll: true });
    }

    cargar().then((listo) => {
      if (listo) pintarLista();
    });
    return seccion;
  },
};

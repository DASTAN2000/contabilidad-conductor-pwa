// Pantallas de Cuadre: cada una en su propio archivo dentro de js/ui/.

import { pantallaDatos } from "./datos.js";
import { pantallaGastos } from "./gastos.js";
import { pantallaInicio } from "./inicio.js";
import { pantallaTurno } from "./turno.js";
import { pantallaTurnos } from "./turnos.js";

export const pantallas = Object.freeze({
  inicio: pantallaInicio,
  turno: pantallaTurno,
  gastos: pantallaGastos,
  turnos: pantallaTurnos,
  datos: pantallaDatos,
});

export const pantallaNoEncontrada = {
  crear() {
    const seccion = document.createElement("section");
    const h1 = document.createElement("h1");
    h1.textContent = "Pantalla no encontrada";
    const p = document.createElement("p");
    p.className = "nota";
    const enlace = document.createElement("a");
    enlace.href = "#/";
    enlace.textContent = "Volver al inicio";
    p.append(enlace);
    seccion.append(h1, p);
    return seccion;
  },
};

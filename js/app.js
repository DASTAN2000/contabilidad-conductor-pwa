// Punto de entrada de Cuadre (ADR-001).
// Capas: js/dominio (reglas puras), js/datos (IndexedDB) y js/ui (pantallas).

import { iniciarEnrutador } from "./ui/enrutador.js";

iniciarEnrutador({
  contenedor: document.getElementById("contenido"),
  navegacion: document.getElementById("navegacion-lista"),
});

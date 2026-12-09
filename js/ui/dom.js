// Ayudas para construir la interfaz sin innerHTML (ADR-005): el texto entra
// siempre con textContent, así nunca se ejecuta como código (RNF-11).

/**
 * Crea un elemento.
 * @param {string} etiqueta
 * @param {{ clase?: string, texto?: string, atributos?: Record<string, string> }} [opciones]
 * @param {...(Node|string|null|false)} hijos Los textos se agregan como texto.
 * @returns {HTMLElement}
 */
export function el(etiqueta, { clase, texto, atributos } = {}, ...hijos) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  for (const [nombre, valor] of Object.entries(atributos ?? {})) elemento.setAttribute(nombre, valor);
  for (const hijo of hijos) {
    if (hijo === null || hijo === false || hijo === undefined) continue;
    elemento.append(hijo);
  }
  return elemento;
}

/**
 * Reemplaza el contenido de un elemento. A diferencia de replaceChildren,
 * descarta null y false, así un hijo opcional no aparece como texto "null".
 * @param {HTMLElement} contenedor
 * @param {...(Node|string|null|false|undefined)} hijos
 */
export function reemplazar(contenedor, ...hijos) {
  contenedor.replaceChildren(...hijos.filter((hijo) => hijo !== null && hijo !== false && hijo !== undefined));
}

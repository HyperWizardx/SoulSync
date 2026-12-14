// Redondea los números de un trazo SVG a `digits` decimales sin unir números vecinos
// (en SVG "1.5.25" son dos números: 1.5 y .25). Con 1 decimal en una cuadrícula de 512,
// el mayor desvío de los íconos usados es 0,8 unidades: 0,1 px en un ícono de 64 px.
import assert from "node:assert/strict";

export function roundSvgPath(path, digits) {
  return path.replace(/\d*\.\d+(?![eE\d])/g, (m, offset, s) => {
    let r = String(+(+m).toFixed(digits)).replace(/^0\./, ".");
    if (/\d/.test(r[0]) && /[\d.]/.test(s[offset - 1] ?? "")) r = " " + r;
    if (!r.includes(".") && s[offset + m.length] === ".") r += " ";
    return r;
  });
}

assert.equal(roundSvgPath("M140.488 19.31c-58.16.002-1.996.5", 1), "M140.5 19.3c-58.2 0-2 .5");

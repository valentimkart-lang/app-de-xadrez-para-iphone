import { expect, test } from "vitest";
import { contraste, corValida, hexParaHsv, hsvParaHex, legivelSobre } from "../src/ui/cores.ts";

test("cores conhecidas", () => {
  expect(hsvParaHex([0, 100, 100])).toBe("#ff0000"); expect(hsvParaHex([120, 100, 100])).toBe("#00ff00"); expect(hsvParaHex([240, 100, 50])).toBe("#000080"); expect(hsvParaHex([200, 0, 100])).toBe("#ffffff");
  expect(contraste("#000000", "#ffffff")).toBeCloseTo(21);
});
test("ida e volta não muda a cor", () => {
  for (let i = 0; i < 0xffffff; i += 40_503) { const hex = "#" + i.toString(16).padStart(6, "0"); expect(hsvParaHex(hexParaHsv(hex))).toBe(hex); }
});
test("coordenadas legíveis sobre qualquer casa", () => {
  for (const f of ["#000000", "#ffffff", "#5f8c94", "#e9dcc0", "#808080", "#0000ff", "#ffff00"]) for (const p of ["#e9dcc0", "#5f8c94", f]) expect(contraste(legivelSobre(f, p), f)).toBeGreaterThanOrEqual(3);
});
test("cor inválida é recusada", () => { expect(corValida("#12345")).toBe(false); expect(corValida("red;")).toBe(false); expect(corValida("#5F8c94")).toBe(true); });

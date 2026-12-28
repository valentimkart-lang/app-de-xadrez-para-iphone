/** Contas de cor do seletor e do tabuleiro. HSV: matiz 0 a 360, saturação e brilho 0 a 100. */
export type Hsv = [h: number, s: number, v: number];
const canais = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const paraHex = (c: number[]) => "#" + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("");

export const corValida = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
export function hsvParaHex([h, s, v]: Hsv): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return (v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return paraHex([f(5), f(3), f(1)]);
}
export function hexParaHsv(hex: string): Hsv {
  const [r, g, b] = canais(hex).map((x) => x / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? (d / v) * 100 : 0, v * 100];
}
export function luminancia(hex: string): number {
  const [r, g, b] = canais(hex).map((x) => { const c = x / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Parte da cor preferida e a escurece ou clareia até dar para ler sobre o fundo. */
export function legivelSobre(fundo: string, preferida: string, minimo = 3): string {
  const alvo = luminancia(fundo) > 0.18 ? 0 : 255, c = canais(preferida);
  for (let i = 0; i <= 10; i++) {
    const cor = paraHex(c.map((x) => x + (alvo - x) * (i / 10)));
    if (contraste(cor, fundo) >= minimo) return cor;
  }
  return alvo ? "#ffffff" : "#000000";
}

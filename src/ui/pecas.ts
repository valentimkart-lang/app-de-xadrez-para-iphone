import { signal } from "@preact/signals";
import { config } from "./estado.ts";

/** Conjuntos de imagens em public/pecas/<id>.json: um data URL por peça ("wk", "bp"...). O "roque" é desenhado aqui embaixo. */
export const CONJUNTOS = [
  { grupo: "Do app", itens: [["roque", "Roque"]] },
  { grupo: "Clássicos", itens: [["contorno-suave", "Contorno suave"], ["sombra-mesa", "Sombra de mesa"], ["esmalte", "Esmalte acetinado"], ["chanfro", "Chanfro geométrico"], ["coroa", "Coroa exagerada"], ["acento", "Acento cromático"], ["marfim-grafite", "Marfim e grafite"], ["vetor", "Vetor compacto"], ["caligrafico", "Traço caligráfico"], ["placa", "Placa de jogo"]] },
  { grupo: "Minimalistas", itens: [["linha-unica", "Linha única"], ["silhueta", "Silhueta sólida"], ["geometrico", "Geométrico puro"], ["icone", "Ícone vetorial"], ["nordico", "Escandinavo"], ["papel", "Papel cortado"], ["duotone", "Duotone"], ["contorno", "Contorno duplo"], ["totem", "Totem modular"], ["estencil", "Estêncil"]] },
  { grupo: "Temáticos", itens: [["pixel", "Pixel art"], ["bauhaus", "Bauhaus"], ["medieval", "Fantasia medieval"], ["steampunk", "Steampunk"], ["neon", "Neon"], ["madeira", "Madeira"], ["cristal", "Cristal"], ["cartoon", "Cartoon"], ["gotico", "Gótico"], ["egipcio", "Egípcio"]] },
] as { grupo: string; itens: [id: string, nome: string][] }[];

const carregados = signal<Record<string, Record<string, string>>>({});
export const conjuntoPronto = (id: string) => id === "roque" || id in carregados.value;
export async function carregarConjunto(id: string): Promise<void> {
  if (conjuntoPronto(id)) return;
  if (!CONJUNTOS.some((g) => g.itens.some((i) => i[0] === id))) throw new Error(`conjunto desconhecido: ${id}`);
  const r = await fetch(`./pecas/${id}.json`);
  if (!r.ok) throw new Error(`peças ${id}: ${r.status}`);
  const dados = await r.json();
  carregados.value = { ...carregados.value, [id]: dados };
}

/** Peças desenhadas para o Roque: silhuetas de recorte, base comum e um único traço de detalhe. */
const BASE = `<rect x="21" y="79" width="58" height="12" rx="6"/>`;
const FORMAS: Record<string, { corpo: string; detalhe: string }> = {
  p: {
    corpo: `<path d="M36 81C38 68 44 62 44 51h12c0 11 6 17 8 30z"/><rect x="34" y="46" width="32" height="8" rx="4"/><circle cx="50" cy="32" r="15"/>`,
    detalhe: ``,
  },
  r: {
    corpo: `<path d="M27 16h12v9h6v-9h10v9h6v-9h12v21l-8 8v23l7 13H28l7-13V45l-8-8z"/>`,
    detalhe: `<path d="M36 45h28M36 67h28"/>`,
  },
  n: {
    corpo: `<path d="M31 81c-1-17 15-22 16-35-6 5-11 5-16 9-6 5-15-1-13-9 2-10 12-15 16-25l1-13 11 8c21 1 33 17 33 40 0 10-2 18-4 25z"/>`,
    detalhe: `<path d="M57 27c9 6 13 16 12 30"/><circle cx="39" cy="33" r="2.4" class="olho"/>`,
  },
  b: {
    corpo: `<path d="M37 81l5-20c-9-5-12-15-8-25 3-8 9-13 16-19 7 6 13 11 16 19 4 10 1 20-8 25l5 20z"/><circle cx="50" cy="13" r="6"/>`,
    detalhe: `<path d="M53 30l7 13M41 62h18"/>`,
  },
  q: {
    corpo: `<path d="M18 30l16 20 4-29 12 25 12-25 4 29 16-20-9 51H27z"/><circle cx="17" cy="27" r="5.5"/><circle cx="38" cy="17" r="5.5"/><circle cx="62" cy="17" r="5.5"/><circle cx="83" cy="27" r="5.5"/>`,
    detalhe: `<path d="M30 68h40"/>`,
  },
  k: {
    corpo: `<path d="M46 32V24h-8v-8h8V8h8v8h8v8h-8v8z"/><path d="M33 81c0-14-11-22-11-34 0-15 20-19 28-5 8-14 28-10 28 5 0 12-11 20-11 34z"/>`,
    detalhe: `<path d="M50 43v23M34 68h32"/>`,
  },
};
const COR = {
  w: { massa: "#fff7e6", borda: "#1f2f3b", traco: "#1f2f3b" },
  b: { massa: "#26394a", borda: "#0c151c", traco: "#9cc3c9" },
};

export function svgPeca(tipo: string, cor: "w" | "b"): string {
  const f = FORMAS[tipo], c = COR[cor];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g fill="${c.massa}" stroke="${c.borda}" stroke-width="4" stroke-linejoin="round">${f.corpo}${BASE}</g>` +
    `<g fill="none" stroke="${c.traco}" stroke-width="3.6" stroke-linecap="round">${f.detalhe.replace('class="olho"', `fill="${c.traco}" stroke="none"`)}</g></svg>`;
}

const cache = new Map<string, string>();
export function urlPeca(tipo: string, cor: "w" | "b", conjunto = config.value.pecas): string {
  const k = cor + tipo, imagem = carregados.value[conjunto]?.[k];
  if (imagem) return imagem;
  if (!cache.has(k)) cache.set(k, `data:image/svg+xml,${encodeURIComponent(svgPeca(tipo, cor))}`);
  return cache.get(k)!;
}

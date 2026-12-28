import { useMemo, useRef, useState } from "preact/hooks";
import type { Cor } from "../nucleo/tipos.ts";
import type { Categoria } from "../revisao/tipos.ts";
import { urlPeca } from "./pecas.ts";
import { SELO } from "./categorias.ts";

interface Item { id: number; tipo: string; cor: Cor; casa: string }
export interface Seta { de: string; para: string; cor: string }

interface Props {
  fen: string;
  orientacao: Cor;
  ultimo?: [string, string] | null;
  xeque?: string | null;
  /** o que o toque numa peça desta cor faz agora */
  papel?: (cor: Cor) => "lance" | "prelance" | null;
  destinos?: (casa: string, papel: "lance" | "prelance") => string[];
  ehPromocao?: (de: string, para: string) => boolean;
  aoJogar?: (uci: string) => void;
  prelance?: [string, string] | null;
  aoPrelance?: (p: [string, string] | null) => void;
  marcarLegais?: boolean;
  setas?: Seta[];
  selo?: { casa: string; categoria: Categoria } | null;
  dica?: string | null;
  /** casas que o comentário de uma aula destaca */
  casas?: string[];
  /** modo mesa: as peças de cima ficam viradas para quem está do outro lado */
  mesa?: boolean;
}

const COLUNAS = "abcdefgh";
function lerFen(fen: string): Omit<Item, "id">[] {
  const r: Omit<Item, "id">[] = [];
  fen.split(" ")[0].split("/").forEach((linha, i) => {
    let x = 0;
    for (const ch of linha) {
      if (/\d/.test(ch)) { x += Number(ch); continue; }
      r.push({ tipo: ch.toLowerCase(), cor: ch === ch.toLowerCase() ? "b" : "w", casa: COLUNAS[x++] + (8 - i) });
    }
  });
  return r;
}

let proximo = 1;
/** Casa as peças antigas com as novas para que cada uma deslize da casa certa. */
function conciliar(antes: Item[], fen: string, ultimo?: [string, string] | null): { itens: Item[]; sairam: Item[] } {
  const livres = new Set(antes), novas = lerFen(fen), r: Item[] = [], falta: Omit<Item, "id">[] = [];
  for (const n of novas) {
    const mesma = antes.find((a) => a.casa === n.casa && a.tipo === n.tipo && a.cor === n.cor);
    if (mesma && livres.delete(mesma)) r.push(mesma); else falta.push(n);
  }
  const dist = (a: string, b: string) => Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a.charCodeAt(1) - b.charCodeAt(1));
  for (const n of falta) {
    let v: Item | undefined;
    if (ultimo && n.casa === ultimo[1]) v = [...livres].find((a) => a.casa === ultimo[0] && a.cor === n.cor);
    v ??= [...livres].filter((a) => a.cor === n.cor && a.tipo === n.tipo).sort((a, b) => dist(a.casa, n.casa) - dist(b.casa, n.casa))[0];
    if (v) livres.delete(v);
    r.push({ ...n, id: v?.id ?? proximo++ });
  }
  return { itens: r.sort((a, b) => a.id - b.id), sairam: [...livres] };
}

export function Tabuleiro(p: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const anteriores = useRef<Item[]>([]);
  const semAnimar = useRef<string | null>(null);
  const arrasto = useRef<{ casa: string; x: number; y: number; moveu: boolean; jaEstava: boolean; el: HTMLElement; volta: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  // O iOS manda um "click" logo depois do toque que abriu a escolha; só vale um toque começado nela.
  const tocouEscolha = useRef(false);
  const [promo, setPromo] = useState<{ de: string; para: string; cor: Cor } | null>(null);

  const { itens, capturadas } = useMemo(() => {
    const { itens, sairam } = conciliar(anteriores.current, p.fen, p.ultimo);
    anteriores.current = itens;
    // A capturada espera a outra chegar. Arrastando, a peça já está lá; trocando de posição inteira, não há o que esperar.
    return { itens, capturadas: sairam.length === 1 && !semAnimar.current ? sairam : [] };
  }, [p.fen]);
  const fenDoSel = useRef(p.fen);
  if (fenDoSel.current !== p.fen) {
    fenDoSel.current = p.fen;
    // O lance do adversário não pode apagar a peça que você está segurando para o próximo lance.
    if (sel && !itens.some((i) => i.casa === sel && p.papel?.(i.cor))) setSel(null);
    if (promo) setPromo(null);
  }

  const virado = p.orientacao === "b";
  const pos = (casa: string): [number, number] => {
    const x = casa.charCodeAt(0) - 97, y = 8 - Number(casa[1]);
    return virado ? [7 - x, 7 - y] : [x, y];
  };
  const em = (casa: string) => itens.find((i) => i.casa === casa);
  const papelDe = (casa: string) => { const i = em(casa); return i ? p.papel?.(i.cor) ?? null : null; };
  const alvos = sel && papelDe(sel) ? p.destinos?.(sel, papelDe(sel)!) ?? [] : [];

  const casaDoEvento = (e: PointerEvent): string | null => {
    const r = raiz.current!.getBoundingClientRect();
    let x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    if (virado) { x = 7 - x; y = 7 - y; }
    return COLUNAS[x] + (8 - y);
  };

  const concluir = (de: string, para: string, arrastado: boolean) => {
    const papel = papelDe(de), cor = em(de)!.cor;
    setSel(null);
    if (papel === "prelance") return p.aoPrelance?.([de, para]);
    if (arrastado) semAnimar.current = para;
    if (p.ehPromocao?.(de, para)) { tocouEscolha.current = false; return setPromo({ de, para, cor }); }
    p.aoJogar?.(de + para);
  };

  const soltarPeca = () => {
    const a = arrasto.current; arrasto.current = null; setSobre(null);
    if (a) { a.el.style.transform = a.volta; a.el.classList.remove("arrastando"); }
    return a;
  };

  const baixar = (e: PointerEvent) => {
    if (!e.isPrimary || promo) return;
    const casa = casaDoEvento(e); if (!casa) return;
    if (p.prelance) p.aoPrelance?.(null);
    if (sel && sel !== casa && alvos.includes(casa)) return concluir(sel, casa, false);
    if (!papelDe(casa)) return setSel(null);
    raiz.current!.setPointerCapture(e.pointerId);
    const el = raiz.current!.querySelector<HTMLElement>(`[data-peca="${casa}"]`);
    if (el) arrasto.current = { casa, x: e.clientX, y: e.clientY, moveu: false, jaEstava: sel === casa, el, volta: el.style.transform };
    setSel(casa);
  };
  const mover = (e: PointerEvent) => {
    const a = arrasto.current; if (!a || !e.isPrimary) return;
    if (!a.moveu && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 5) return;
    const r = raiz.current!.getBoundingClientRect(), t = r.width / 8;
    a.moveu = true; a.el.classList.add("arrastando");
    // No toque a peça sobe um pouco para o dedo não escondê-la.
    const sobe = e.pointerType === "touch" ? t * 0.55 : 0;
    a.el.style.transform = `translate(${e.clientX - r.left - t / 2}px, ${e.clientY - r.top - t / 2 - sobe}px) scale(${sobe ? 1.7 : 1.1})${a.volta.includes("rotate") ? " rotate(180deg)" : ""}`;
    const c = casaDoEvento(e); if (c !== sobre) setSobre(c);
  };
  const subir = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    const a = soltarPeca(); if (!a) return;
    const casa = casaDoEvento(e);
    if (a.moveu) { if (casa && casa !== a.casa && alvos.includes(casa)) concluir(a.casa, casa, true); else if (casa !== a.casa) setSel(null); }
    else if (a.jaEstava) setSel(null);
  };

  const estilo = (casa: string) => { const [x, y] = pos(casa); return `transform:translate(${x * 100}%,${y * 100}%)`; };
  const marca = (casa: string, classe: string) => <i key={classe + casa} class={`marca ${classe}`} data-clara={(casa.charCodeAt(0) + Number(casa[1])) % 2 === 1} style={estilo(casa)} />;
  const naoAnimar = semAnimar.current;
  if (naoAnimar) queueMicrotask(() => { semAnimar.current = null; });

  return (
    <div class={`tabuleiro${p.mesa ? " mesa" : ""}`} ref={raiz} onPointerDown={baixar} onPointerMove={mover} onPointerUp={subir}
      onPointerCancel={() => { soltarPeca(); setSel(null); }} role="img" aria-label="Tabuleiro de xadrez" data-fen={p.fen}>
      <div class="coordenadas">
        {[...Array(8)].map((_, i) => <span class="lin" key={i} style={`top:${i * 12.5}%`} data-clara={i % 2 === 0}>{virado ? i + 1 : 8 - i}</span>)}
        {[...Array(8)].map((_, i) => <span class="col" key={i} style={`left:${i * 12.5}%`} data-clara={i % 2 === 1}>{COLUNAS[virado ? 7 - i : i]}</span>)}
      </div>
      {p.ultimo?.map((c) => marca(c, "ultimo"))}
      {p.selo && <i class="marca" style={`${estilo(p.selo.casa)};background:${SELO[p.selo.categoria].cor}8c`} />}
      {p.prelance?.map((c) => marca(c, "prelance"))}
      {p.casas?.map((c) => marca(c, "alvo"))}
      {p.dica && marca(p.dica, "dica")}
      {sel && marca(sel, "sel")}
      {p.xeque && marca(p.xeque, "xeque")}
      {sobre && alvos.includes(sobre) && marca(sobre, "sobre")}
      {capturadas.map((i) => <img key={`${i.id}-${p.fen}`} class="capturada" src={urlPeca(i.tipo, i.cor)} alt="" draggable={false} style={estilo(i.casa) + (p.mesa && i.cor !== p.orientacao ? " rotate(180deg)" : "")} />)}
      {itens.map((i) => (
        <img key={i.id} data-peca={i.casa} data-cor={i.cor} class={`peca${i.casa === naoAnimar ? " parada" : ""}${i.casa === p.ultimo?.[1] ? " andou" : ""}${p.mesa && i.cor !== p.orientacao ? " virada" : ""}`}
          src={urlPeca(i.tipo, i.cor)} alt="" draggable={false} style={estilo(i.casa) + (p.mesa && i.cor !== p.orientacao ? " rotate(180deg)" : "")} />
      ))}
      {p.marcarLegais !== false && alvos.map((c) => marca(c, em(c) ? "captura" : "legal"))}
      {!!p.setas?.length && (
        <svg class="setas" viewBox="0 0 8 8">
          {p.setas.map((s) => {
            const [x1, y1] = pos(s.de), [x2, y2] = pos(s.para), d = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / d, uy = (y2 - y1) / d;
            const fx = x2 + 0.5 - ux * 0.12, fy = y2 + 0.5 - uy * 0.12, bx = fx - ux * 0.36, by = fy - uy * 0.36;
            return <g key={s.de + s.para} fill={s.cor} opacity=".85">
              <line x1={x1 + 0.5 + ux * 0.3} y1={y1 + 0.5 + uy * 0.3} x2={bx} y2={by} stroke={s.cor} stroke-width=".17" stroke-linecap="round" />
              <polygon points={`${fx},${fy} ${bx - uy * 0.24},${by + ux * 0.24} ${bx + uy * 0.24},${by - ux * 0.24}`} />
            </g>;
          })}
        </svg>
      )}
      {p.selo && <span class="selo" style={`left:min(${(pos(p.selo.casa)[0] + 1) * 12.5}%, 100% - 14px);top:max(${pos(p.selo.casa)[1] * 12.5}%, 14px);background:${SELO[p.selo.categoria].cor}`}>{SELO[p.selo.categoria].sinal}</span>}
      {promo && (
        <div class="promocao" onPointerDown={(e) => { e.stopPropagation(); tocouEscolha.current = true; if (e.target === e.currentTarget) setPromo(null); }}>
          <div class={`opcoes${pos(promo.para)[0] === 0 ? " esq" : pos(promo.para)[0] === 7 ? " dir" : ""}`} style={`left:${pos(promo.para)[0] * 12.5}%;${pos(promo.para)[1] === 0 ? "top:0" : "bottom:0;flex-direction:column-reverse"}`}>
            {["q", "n", "r", "b"].map((t) => (
              <button key={t} aria-label={`Promover a ${{ q: "dama", n: "cavalo", r: "torre", b: "bispo" }[t]}`}
                onClick={(e) => { if (!tocouEscolha.current && e.detail) return; const { de, para } = promo; setPromo(null); p.aoJogar?.(de + para + t); }}>
                <img src={urlPeca(t, promo.cor)} alt="" draggable={false} class={p.mesa && promo.cor !== p.orientacao ? "virada" : ""} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

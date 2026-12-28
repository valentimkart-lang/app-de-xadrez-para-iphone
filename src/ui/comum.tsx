import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { capturadas, exportarPgn, FEN_INICIAL } from "../nucleo/partida.ts";
import { sanPt } from "../nucleo/notacao.ts";
import { formatar } from "../nucleo/relogio.ts";
import type { Cor, EstadoPartida, Ritmo } from "../nucleo/tipos.ts";
import type { Categoria } from "../revisao/tipos.ts";
import { SELO } from "./categorias.ts";
import { avisar } from "./estado.ts";
import { Icone } from "./icones.tsx";
import { urlPeca } from "./pecas.ts";

export function Topo({ titulo, voltar, children }: { titulo: string; voltar?: () => void; children?: ComponentChildren }) {
  return (
    <header class="topo">
      {voltar ? <button class="so-icone" aria-label="Voltar" onClick={voltar}><Icone n="voltar" t={26} /></button> : <span class="so-icone" />}
      <h1>{titulo}</h1>
      <div class="topo-dir">{children ?? <span class="so-icone" />}</div>
    </header>
  );
}

export function Folha({ aoFechar, children, titulo }: { aoFechar?: () => void; children: ComponentChildren; titulo?: string }) {
  return (
    <div class="veu" onClick={(e) => { if (e.target === e.currentTarget) aoFechar?.(); }}>
      <section class="folha" role="dialog" aria-label={titulo}>{titulo && <h2>{titulo}</h2>}{children}</section>
    </div>
  );
}

export function BarraJogador({ nome, rating, cor, fen, tempo, ativo, virada, extra, foto, fala }: {
  nome: string; rating?: number; cor: Cor; fen: string; tempo?: number | null; ativo?: boolean; virada?: boolean; extra?: string | null; foto?: string; fala?: string | null;
}) {
  const c = capturadas(fen), pegou = c[cor === "w" ? "b" : "w"], saldo = cor === "w" ? c.saldo : -c.saldo;
  return (
    <div class={`jogador${virada ? " virada" : ""}`}>
      {foto ? <img class="avatar foto" src={`./${foto}`} alt={nome} draggable={false} /> : <img class={`avatar ${cor}`} src={urlPeca("k", cor)} alt={cor === "w" ? "Brancas" : "Pretas"} draggable={false} />}
      <div class="quem">
        <strong>{nome}{rating ? <small> {rating}</small> : null}</strong>
        <span class="capturas">
          {extra ? <em>{extra}</em> : <>{pegou.map((t, i) => <img key={i} class={pegou[i - 1] === t ? "junta" : ""} src={urlPeca(t, cor === "w" ? "b" : "w")} alt="" draggable={false} />)}{saldo > 0 && <b>+{saldo}</b>}</>}
        </span>
        {fala && <p class="fala" role="status" key={fala}>{fala}</p>}
      </div>
      {tempo != null && <time class={`relogio${ativo ? " ativo" : ""}${tempo < 20_000 ? " pouco" : ""}`}>{formatar(tempo)}</time>}
    </div>
  );
}

/** Faixa horizontal de lances; toque num lance para ir até ele. */
export function ListaLances({ partida, atual, aoIr, categorias }: { partida: EstadoPartida; atual: number; aoIr(i: number): void; categorias?: Categoria[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = ref.current, el = d?.querySelector<HTMLElement>(".atual");
    if (d) d.scrollLeft = el ? el.offsetLeft - d.clientWidth / 2 + el.clientWidth / 2 : 0;
  }, [atual, partida.lances.length]);
  const base = partida.fenInicial === FEN_INICIAL || partida.fenInicial.split(" ")[1] === "w" ? 0 : 1;
  return (
    <div class="lances" ref={ref}>
      {!partida.lances.length && <span class="vazio">Os lances aparecem aqui</span>}
      {partida.lances.map((l, i) => {
        const k = categorias?.[i], mostra = k && !["melhor", "excelente", "bom", "livro"].includes(k);
        return <>
          {(i + base) % 2 === 0 && <span class="num">{(i + base) / 2 + 1}.</span>}
          <button key={i} class={i === atual ? "atual" : ""} style={mostra ? `color:${SELO[k].cor};filter:brightness(1.25)` : ""} onClick={() => aoIr(i)}>{sanPt(l.san)}{mostra ? SELO[k].sinal : ""}</button>
        </>;
      })}
    </div>
  );
}

const RITMOS: [string, Ritmo][] = [
  ["1+0", { base: 60_000, incremento: 0 }], ["3+2", { base: 180_000, incremento: 2000 }], ["5+0", { base: 300_000, incremento: 0 }],
  ["10+0", { base: 600_000, incremento: 0 }], ["15+10", { base: 900_000, incremento: 10_000 }], ["Sem tempo", { base: null, incremento: 0 }],
];
export function EscolherRitmo({ valor, aoMudar }: { valor: Ritmo; aoMudar(r: Ritmo): void }) {
  return <div class="opcoes-grade tres">{RITMOS.map(([n, r]) => (
    <button key={n} class={r.base === valor.base && r.incremento === valor.incremento ? "ligado" : ""} onClick={() => aoMudar(r)}>{n}</button>
  ))}</div>;
}

export const Chave = ({ ligado, aoMudar, nome, nota }: { ligado: boolean; aoMudar(v: boolean): void; nome: string; nota?: string }) => (
  <button class="chave" role="switch" aria-checked={ligado} onClick={() => aoMudar(!ligado)}><span><strong>{nome}</strong>{nota && <small>{nota}</small>}</span><i /></button>
);

export async function copiar(texto: string, ok = "Copiado") {
  try { await navigator.clipboard.writeText(texto); } catch {
    const a = document.createElement("textarea"); a.value = texto; a.style.cssText = "position:fixed;opacity:0"; document.body.append(a); a.select();
    const foi = document.execCommand("copy"); a.remove();
    if (!foi) return avisar("Não foi possível copiar");
  }
  avisar(ok);
}
/** Abre a folha de compartilhar do iOS; sem ela, baixa o arquivo. */
export async function compartilharArquivo(nome: string, conteudo: string, tipo: string) {
  const arq = new File([conteudo], nome, { type: tipo });
  if (navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(arq); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export function FolhaPgn({ partida, aoFechar }: { partida: EstadoPartida; aoFechar(): void }) {
  const pgn = exportarPgn(partida);
  return <Folha titulo="Exportar PGN" aoFechar={aoFechar}>
    <pre class="pgn">{pgn}</pre>
    <button class="botao" onClick={() => compartilharArquivo(`partida-${new Date(partida.criadaEm).toISOString().slice(0, 10)}.pgn.txt`, pgn, "text/plain")}><Icone n="enviar" />Compartilhar arquivo</button>
    <button class="botao secundario" onClick={() => copiar(pgn, "PGN copiado")}><Icone n="copiar" />Copiar</button>
    <button class="botao vazado" onClick={aoFechar}>Fechar</button>
  </Folha>;
}

import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { guardar, ler } from "../../dados/banco.ts";
import { BASE, maia, motores, stockfish } from "../../motores/navegador.ts";
import { Cancelado } from "../../motores/uci.ts";
import { deUci, motivoPorExtenso, placar } from "../../nucleo/partida.ts";
import { sanDe, sanPt } from "../../nucleo/notacao.ts";
import type { EstadoPartida } from "../../nucleo/tipos.ts";
import { analisarPartida } from "../../revisao/analisar.ts";
import { CATEGORIAS, montarRevisao, RATING_PADRAO, VERSAO_REVISAO, type Livro } from "../../revisao/classificar.ts";
import { pontosEsperados } from "../../revisao/curva.ts";
import type { AnalisePosicao, LanceRevisado, Revisao as TRevisao } from "../../revisao/tipos.ts";
import { somDoLance, tocar } from "../../som/som.ts";
import { SELO } from "../categorias.ts";
import { FolhaPgn, ListaLances, Topo } from "../comum.tsx";
import { config, ir, salvarPartida } from "../estado.ts";
import { Icone } from "../icones.tsx";
import { Tabuleiro, type Seta } from "../Tabuleiro.tsx";
import { reiDe } from "./Jogo.tsx";
import { Chess } from "chess.js";

const NOS = 130_000;
/** Análises interrompidas continuam de onde pararam enquanto o app estiver aberto. */
const parciais = new Map<string, AnalisePosicao[]>();
const RUINS = ["imprecisao", "erro", "chance", "capivarada"];
const altura = (cp: number, mate: number | null) => mate != null ? (mate > 0 || (mate === 0 && cp > 0) ? 100 : 0) : pontosEsperados(cp, 1500) * 100;
const nota = (cp: number, mate: number | null) => mate != null ? (mate === 0 ? "#" : `M${Math.abs(mate)}`) : `${cp > 0 ? "+" : cp < 0 ? "−" : ""}${(Math.abs(cp) / 100).toFixed(1).replace(".", ",")}`;

function Grafico({ r, atual, aoIr }: { r: TRevisao; atual: number; aoIr(i: number): void }) {
  const n = r.lances.length, x = (i: number) => (n < 2 ? 50 : (i / (n - 1)) * 100);
  const y = (l: LanceRevisado) => 40 - altura(l.cpBrancas, l.mateBrancas) * 0.4;
  const ir = (e: PointerEvent) => {
    if (e.type === "pointermove" && !e.buttons) return;
    const b = (e.currentTarget as Element).getBoundingClientRect();
    aoIr(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - b.left) / b.width) * (n - 1)))));
  };
  return <div class="grafico" onPointerDown={ir} onPointerMove={ir} role="img" aria-label="Gráfico da avaliação">
    <svg viewBox="0 0 100 40" preserveAspectRatio="none"><path class="area" d={`M0 40 L0 20 ${r.lances.map((l, i) => `L${x(i)} ${y(l)}`).join(" ")} L100 40Z`} /><line x1="0" x2="100" y1="20" y2="20" class="meio" />
      {atual >= 0 && <line x1={x(atual)} x2={x(atual)} y1="0" y2="40" class="cursor" />}</svg>
    {r.lances.map((l, i) => ["brilhante", "otimo", "erro", "chance", "capivarada"].includes(l.categoria) && <i key={i} style={`left:${x(i)}%;top:${(y(l) / 40) * 100}%;background:${SELO[l.categoria].cor}`} />)}
  </div>;
}

function Resumo({ p, r, aoComecar, aoIr }: { p: EstadoPartida; r: TRevisao; aoComecar(): void; aoIr(i: number): void }) {
  return <>
    <div class="rola">
      <Grafico r={r} atual={-1} aoIr={aoIr} />
      <table class="resumo"><thead><tr><th /><th>{p.jogadores.w.nome}<small>Brancas</small></th><th>{p.jogadores.b.nome}<small>Pretas</small></th></tr></thead>
        <tbody>
          <tr class="forte"><td>Precisão</td><td><b class="cb">{r.w.precisao.toFixed(1).replace(".", ",")}</b></td><td><b class="cp">{r.b.precisao.toFixed(1).replace(".", ",")}</b></td></tr>
          {CATEGORIAS.map((k) => <tr key={k}><td><span class="bola" style={`background:${SELO[k].cor}`}>{SELO[k].sinal}</span>{SELO[k].nome}</td><td>{r.w.contagem[k]}</td><td>{r.b.contagem[k]}</td></tr>)}
          <tr class="forte"><td>Rating na partida</td><td><b class="cb">{r.w.rating}</b></td><td><b class="cp">{r.b.rating}</b></td></tr>
        </tbody></table>
      {r.abertura && <p class="abertura">{r.abertura.nome} <small>{r.abertura.eco}</small></p>}
      <details class="nota"><summary>O que aqui é aproximado</summary>
        <p>As faixas de perda por lance são as divulgadas pelo chess.com. A curva que converte avaliação em pontos esperados, a precisão e o rating da partida são estimativas próprias, porque as fórmulas de lá não são públicas. A análise usa o Stockfish em versão leve, então os números não vão bater exatamente.</p>
        <p>{p.jogadores.w.rating || p.jogadores.b.rating ? "A avaliação considera o rating informado dos jogadores." : `Sem rating informado, a conta usa ${RATING_PADRAO} para os dois.`}</p></details>
    </div>
    <div class="rodape"><button class="botao grande" onClick={aoComecar}>Ver lance a lance</button></div>
  </>;
}

type Tentativa = { de: number; fen: string; situacao: "jogando" | "avaliando" | "certo" | "errado"; uci?: string };

export function Revisao({ partida: p, volta }: { partida: EstadoPartida; volta: "inicio" | "partidas" }) {
  const [r, setR] = useState<TRevisao | null>(null);
  const [feito, setFeito] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [i, setI] = useState<number | null>(null);
  const [virado, setVirado] = useState(p.humano === "b");
  const [t, setT] = useState<Tentativa | null>(null);
  const [pgn, setPgn] = useState(false);
  const [rodada, setRodada] = useState(0);
  const total = p.lances.length + 1, cancelar = useRef<AbortController | null>(null);
  const sair = () => { cancelar.current?.abort(); if (volta === "inicio") salvarPartida(null); ir({ nome: volta }); };

  useEffect(() => {
    const c = (cancelar.current = new AbortController()); setErro(null);
    maia.liberar(0); // a revisão só usa o Stockfish
    (async () => {
      const salva = await ler<TRevisao & { id: string }>("revisoes", p.id).catch(() => undefined);
      if (salva?.versao === VERSAO_REVISAO) { if (!c.signal.aborted) setR(salva); return; }
      const livro: Livro = await (await fetch(`${BASE}dados/livro.json`)).json();
      const prontas = parciais.get(p.id) ?? []; parciais.set(p.id, prontas); setFeito(prontas.length);
      const pos = await analisarPartida(p, motores.stockfish(), {
        nos: NOS, prontas, sinal: c.signal, aoProgredir: setFeito,
        // Descansa um quinto do tempo e para de vez quando o app não está na tela.
        folga: async (ms) => { await new Promise((ok) => setTimeout(ok, Math.min(120, ms * 0.25))); while (document.hidden && !c.signal.aborted) await new Promise((ok) => setTimeout(ok, 400)); },
      });
      const nova = montarRevisao(p, pos, livro); parciais.delete(p.id);
      await guardar("revisoes", { id: p.id, ...nova } as TRevisao & { id: string }).catch(() => {});
      if (!c.signal.aborted) setR(nova);
    })().catch((x) => { if (!(x instanceof Cancelado) && !c.signal.aborted) setErro((x as Error).message); });
    return () => { c.abort(); stockfish.liberar(); };
  }, [rodada]);

  const lance = r && i != null && i >= 0 ? r.lances[i] : null;
  const irPara = (n: number) => { if (!r) return; const m = Math.max(-1, Math.min(r.lances.length - 1, n)); setT(null); setI(m); if (m > (i ?? -1) && m >= 0) tocar(somDoLance(r.lances[m].san)); };
  const fen = t ? t.fen : i == null || i < 0 ? p.fenInicial : p.lances[i].fen;
  const antes = i != null && i > 0 ? p.lances[i - 1].fen : p.fenInicial;
  const chess = useMemo(() => new Chess(fen), [fen]);

  const tentar = async (uci: string) => {
    const l = r!.lances[t!.de], c = new Chess(antes), m = c.move(deUci(uci)); tocar(somDoLance(m.san));
    setT({ ...t!, fen: c.fen(), situacao: "avaliando", uci });
    let ok = uci === l.melhor || c.isCheckmate();
    if (!ok && uci !== l.uci) try {
      const rating = p.jogadores[l.cor].rating ?? RATING_PADRAO, sf = motores.stockfish();
      const melhor = (await sf.analisar({ fen: antes, nos: NOS })).linhas[0], meu = (await sf.analisar({ fen: antes, nos: NOS, somente: [uci] })).linhas[0];
      ok = pontosEsperados(melhor.cp, rating) - pontosEsperados(meu.cp, rating) <= 0.02;
    } catch { return setT(null); }
    setT((x) => x && x.uci === uci ? { ...x, situacao: ok ? "certo" : "errado" } : x);
    setTimeout(() => tocar(ok ? "acerto" : "erro"), 150);
  };

  if (!r) return <main class="tela"><Topo titulo="Revisão" voltar={sair} />
    <div class="centro">{erro ? <><h2>A análise parou</h2><p>{erro}</p><button class="botao" onClick={() => { stockfish.descartar(); setRodada((n) => n + 1); }}>Tentar de novo</button></> : <>
      <div class="roda" style={`--v:${(feito / total) * 100}`}><b>{Math.round((feito / total) * 100)}%</b></div>
      <h2>Analisando a partida</h2><p>{Math.min(feito, total - 1)} de {total - 1} lances</p><button class="botao vazado" onClick={sair}>Cancelar</button></>}</div></main>;

  if (i == null) return <main class="tela"><Topo titulo="Revisão" voltar={sair}><button class="so-icone" aria-label="Exportar PGN" onClick={() => setPgn(true)}><Icone n="enviar" /></button></Topo>
    <Resumo p={p} r={r} aoComecar={() => irPara(0)} aoIr={irPara} />{pgn && <FolhaPgn partida={p} aoFechar={() => setPgn(false)} />}</main>;

  const ruim = lance && RUINS.includes(lance.categoria), setas: Seta[] = [];
  if (lance && !t && lance.melhor && lance.melhor !== lance.uci && lance.categoria !== "livro") setas.push({ de: lance.melhor.slice(0, 2), para: lance.melhor.slice(2, 4), cor: SELO.melhor.cor });
  const s = lance && SELO[lance.categoria], ult = t ? (t.uci ? t.uci : i > 0 ? p.lances[i - 1].uci : null) : lance?.uci;
  const cp = lance?.cpBrancas ?? 0, mate = lance?.mateBrancas ?? null, final = i === r.lances.length - 1;

  return <main class="tela jogo revisao">
    <Topo titulo="Revisão" voltar={() => { setT(null); setI(null); }}><button class="so-icone" aria-label="Girar tabuleiro" onClick={() => setVirado(!virado)}><Icone n="girar" /></button></Topo>
    <div class="palco">
      <section class="tecnico" style={t ? "" : `--c:${s?.cor ?? "transparent"}`}>
        {t ? <><span class="bola grande" style={`background:${t.situacao === "certo" ? SELO.melhor.cor : t.situacao === "errado" ? SELO.erro.cor : "#53707d"}`}>{t.situacao === "certo" ? "✓" : t.situacao === "errado" ? "?" : "…"}</span>
          <div><strong>{{ jogando: "Ache um lance melhor", avaliando: "Conferindo…", certo: "Isso mesmo", errado: "Ainda não" }[t.situacao]}</strong>
            <p>{{ jogando: `${lance!.cor === "w" ? "Brancas" : "Pretas"} jogam. Você tinha jogado ${sanPt(lance!.san)}.`, avaliando: "O Stockfish está comparando com o melhor lance.", certo: t.uci === lance!.melhor ? "Era o melhor lance da posição." : "Tão bom quanto o melhor lance.", errado: "Esse lance também perde valor. Tente outro." }[t.situacao]}</p></div></>
          : lance ? <><span class="bola grande" style={`background:${s!.cor}`}>{s!.sinal}</span><div><strong>{sanPt(lance.san)} {s!.frase}</strong><p>{lance.texto ?? (final && p.resultado ? `Fim: ${placar(p.resultado)}, por ${motivoPorExtenso(p.resultado)}.` : lance.categoria === "melhor" ? "" : lance.melhor && lance.melhor !== lance.uci ? `O Stockfish prefere ${sanDe(antes, lance.melhor)}.` : "")}</p></div></>
            : <div><strong>Posição inicial</strong><p>Avance para ver os lances.</p></div>}
      </section>
      <div class={`barra-aval${virado ? " virada" : ""}`} aria-label={`Avaliação ${nota(cp, mate)}`}><i style={`width:${altura(cp, mate)}%`} /><b class={altura(cp, mate) >= 50 ? "b" : "p"}>{nota(cp, mate)}</b></div>
      <Tabuleiro fen={fen} orientacao={virado ? "b" : "w"} ultimo={ult ? [ult.slice(0, 2), ult.slice(2, 4)] : null} xeque={reiDe(fen)} setas={setas}
        selo={lance && !t ? { casa: lance.uci.slice(2, 4), categoria: lance.categoria } : null} marcarLegais={config.value.marcarLegais}
        papel={(c) => t?.situacao === "jogando" && c === chess.turn() ? "lance" : null}
        destinos={(c) => chess.moves({ square: c as "a1", verbose: true }).map((m) => m.to)} ehPromocao={(a, b) => chess.moves({ square: a as "a1", verbose: true }).some((m) => m.to === b && m.promotion)} aoJogar={tentar} />
      <Grafico r={r} atual={i} aoIr={irPara} />
    </div>
    <ListaLances partida={p} atual={i} aoIr={irPara} categorias={r.lances.map((l) => l.categoria)} />
    <nav class="acoes">
      {t ? <><button onClick={() => setT(null)}><Icone n="fechar" />Sair</button>
        <button disabled={t.situacao !== "errado"} onClick={() => setT({ de: t.de, fen: antes, situacao: "jogando" })}><Icone n="repetir" />Outra vez</button>
        <button class="destaque" onClick={() => (t.situacao === "certo" ? irPara(i + 1) : setT(null))}><Icone n={t.situacao === "certo" ? "avancar" : "lampada"} />{t.situacao === "certo" ? "Seguir" : "Ver resposta"}</button></>
        : <><button disabled={i < 0} onClick={() => irPara(i - 1)}><Icone n="voltar" />Voltar</button>
          <button disabled={!ruim} onClick={() => { setT({ de: i, fen: antes, situacao: "jogando" }); }}><Icone n="repetir" />Tentar de novo</button>
          <button class="destaque" onClick={() => (final ? setI(null) : irPara(i + 1))}><Icone n={final ? "certo" : "avancar"} />{final ? "Resumo" : "Avançar"}</button></>}
    </nav>
  </main>;
}

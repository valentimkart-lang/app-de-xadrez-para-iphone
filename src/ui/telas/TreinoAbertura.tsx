import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Chess } from "chess.js";
import { deMemoria, lerAbertura, lerTaticos } from "../../aberturas/dados.ts";
import { julgar } from "../../aberturas/erro.ts";
import { abrirRodada, daVez, estudo, falta, faltaPorExtenso, fecharRodada, MINIMO, mudar, PONTOS_LINHA, PONTOS_PUZZLE, POR_RODADA, progresso, terminarLinha, terminarPuzzle } from "../../aberturas/progresso.ts";
import type { Exercicio } from "../../aberturas/tipos.ts";
import { motores, stockfish } from "../../motores/navegador.ts";
import { sanDe } from "../../nucleo/notacao.ts";
import { deUci } from "../../nucleo/partida.ts";
import { temasPorExtenso } from "../../puzzles/puzzles.ts";
import { somDoLance, tocar } from "../../som/som.ts";
import { config, ir, perfilAtual, salvarPerfil } from "../estado.ts";
import { Topo } from "../comum.tsx";
import { Icone } from "../icones.tsx";
import { Tabuleiro, type Seta } from "../Tabuleiro.tsx";
import { BotaoSom, Falhou, NOME_LADO, useAbertura, useCarregar } from "./Aberturas.tsx";
import { reiDe } from "./Jogo.tsx";

type Fase = "adversario" | "jogando" | "conferindo" | "errou" | "jogavel" | "resolvido";

/** Um exercício, de memória ou tático. `aoRegistrar` é chamado uma vez: no primeiro erro ou dica, ou no fim, se saiu limpo. */
function Treino({ ex, titulo, contador, fimLimpo, fimSujo, proximo, aoRegistrar, aoSeguir, volta }: {
  ex: Exercicio; titulo: string; contador: ComponentChildren; fimLimpo: string; fimSujo: string; proximo: string; aoRegistrar(limpo: boolean): void; aoSeguir(): void; volta(): void;
}) {
  const tatico = !ex.comentarios, [fen, setFen] = useState(ex.fen), [n, setN] = useState(0), [ultimo, setUltimo] = useState<[string, string] | null>(null);
  const [fase, setFase] = useState<Fase>("adversario"), [texto, setTexto] = useState(""), [dica, setDica] = useState(0);
  const registrado = useRef<boolean | null>(null), timers = useRef<number[]>([]), parar = useRef(new AbortController()), chess = useMemo(() => new Chess(fen), [fen]);
  const depois = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  const registrar = (limpo: boolean) => { if (registrado.current == null) { registrado.current = limpo; aoRegistrar(limpo); } };
  const aplicar = (de: string, k: number) => { const c = new Chess(de), m = c.move(deUci(ex.lances[k])); setFen(c.fen()); setN(k + 1); setUltimo([m.from, m.to]); setDica(0); tocar(somDoLance(m.san)); return c.fen(); };
  const adversario = (de: string, k: number, ms: number) => { setFase("adversario"); depois(ms, () => { aplicar(de, k); setFase("jogando"); }); };
  useEffect(() => {
    motores.stockfish(); // já deixa o motor aberto para explicar o primeiro erro sem espera
    if (ex.fen.split(" ")[1] === ex.lado) setFase("jogando"); else adversario(ex.fen, 0, 650);
    return () => { timers.current.forEach(clearTimeout); parar.current.abort(); stockfish.liberar(); };
  }, []);

  const jogar = async (uci: string) => {
    const k = n, antes = fen, c = new Chess(fen); let m; try { m = c.move(deUci(uci)); } catch { return; }
    if (m.lan === ex.lances[k] || (tatico && c.isCheckmate())) {
      setTexto(ex.comentarios?.[k] ?? ""); setFen(c.fen()); setN(k + 1); setUltimo([m.from, m.to]); setDica(0); tocar(somDoLance(m.san));
      if (k + 1 >= ex.lances.length || c.isCheckmate()) { registrar(true); setFase("resolvido"); depois(180, () => tocar("acerto")); } else adversario(c.fen(), k + 1, tatico ? 450 : 550);
      return;
    }
    setFen(c.fen()); setUltimo([m.from, m.to]); setDica(0); setFase("conferindo"); tocar(somDoLance(m.san));
    let r: { bom: boolean; texto: string };
    if (ex.bons[k]?.includes(m.lan)) r = { bom: true, texto: "" };
    else try { r = await julgar(motores.stockfish(), antes, m.lan, ex.lances[k], tatico, parar.current.signal); }
    catch { if (parar.current.signal.aborted) return; r = tatico ? { bom: false, texto: "Não é esse lance. O motor que explica o erro não abriu neste aparelho." } : { bom: true, texto: "Não consegui conferir esse lance neste aparelho, então ele não conta como erro. O da aula é outro." }; }
    if (parar.current.signal.aborted) return;
    if (r.bom) { setTexto(r.texto || `${sanDe(antes, m.lan)} é jogável e não conta como erro. ${tatico ? "Mas há um lance que ganha mais." : "Só que a linha da aula segue por outro lance."}`); setFase("jogavel"); }
    else { setTexto(r.texto); setFase("errou"); tocar("erro"); registrar(false); }
  };
  const denovo = () => { const c = new Chess(ex.fen); let u: [string, string] | null = null; for (let i = 0; i < n; i++) { const m = c.move(deUci(ex.lances[i])); u = [m.from, m.to]; } setFen(c.fen()); setUltimo(u); setTexto(""); setFase("jogando"); };

  const certo = ex.lances[n] ?? "", setas: Seta[] = dica > 1 ? [{ de: certo.slice(0, 2), para: certo.slice(2, 4), cor: "#ff7a59" }] : [], parado = fase === "errou" || fase === "jogavel";
  const cab = { adversario: tatico && !n ? "Observe o lance do adversário" : "Isso", jogando: tatico ? "Ache o melhor lance" : "Qual é o lance da aula?", conferindo: "Conferindo o lance…", errou: "Não é esse", jogavel: "Bom lance, mas outro", resolvido: registrado.current ? fimLimpo : fimSujo }[fase];
  const corpo = fase === "jogando" && !texto ? `${NOME_LADO[ex.lado]} jogam` : fase === "resolvido" && tatico ? [temasPorExtenso(ex.temas ?? []).join(", "), `puzzle de ${ex.rating}`].filter(Boolean).join(" · ").replace(/^./, (x) => x.toUpperCase()) : fase === "conferindo" ? "" : texto;
  return <main class="tela jogo aula treino"><Topo titulo={titulo} voltar={volta}><BotaoSom /></Topo>
    <div class="faixa-linha">{contador}</div>
    <section class={`comentario ${fase}`} aria-live="polite" data-exercicio={ex.id}><p class="troca"><strong>{cab}</strong></p><p>{corpo}</p></section>
    <Tabuleiro fen={fen} orientacao={ex.lado} ultimo={ultimo} xeque={reiDe(fen)} setas={setas} dica={dica ? certo.slice(0, 2) : null} marcarLegais={config.value.marcarLegais}
      papel={(c) => (fase === "jogando" && c === ex.lado && chess.turn() === c ? "lance" : null)} destinos={(c) => chess.moves({ square: c as "a1", verbose: true }).map((m) => m.to)}
      ehPromocao={(a, b) => chess.moves({ square: a as "a1", verbose: true }).some((m) => m.to === b && m.promotion)} aoJogar={jogar} />
    <nav class="acoes largas">{fase === "resolvido" ? <button class="destaque" onClick={aoSeguir}>{proximo}<Icone n="avancar" /></button>
      : parado ? <button class="destaque" onClick={denovo}><Icone n="repetir" />{fase === "errou" ? "Tentar de novo" : "Voltar e tentar outro"}</button>
      : <button disabled={fase !== "jogando" || dica > 1} onClick={() => { registrar(false); setDica(dica + 1); }}><Icone n="lampada" />{dica ? "Mostrar o lance" : "Dica: que peça mexer"}</button>}</nav>
  </main>;
}

/** Tela entre etapas: diz o que foi feito e o que falta. */
function Resultado({ titulo, icone, numero, texto, id, lado, proxima, concluiu, children }: { titulo: string; icone: string; numero?: string; texto: string; id: string; lado: "w" | "b"; proxima?: string; concluiu: boolean; children?: ComponentChildren }) {
  useEffect(() => { tocar(concluiu ? "fim" : "acerto"); }, []);
  return <main class="tela"><Topo titulo={titulo} voltar={() => ir({ nome: "abertura", id })} /><div class="rola"><div class="vazio-grande resultado"><Icone n={concluiu ? "certo" : icone} t={52} />{numero && <output>{numero}</output>}
    <strong>{concluiu ? "Abertura concluída" : texto}</strong><p>{concluiu ? (proxima ? `${texto} Próxima liberada: ${proxima}.` : `${texto} Era a última desta trilha.`) : ""}</p>{children}
    {concluiu && proxima ? <button class="botao" onClick={() => ir({ nome: "aberturas", lado })}>Ver a trilha</button> : <button class="botao secundario" onClick={() => ir({ nome: "abertura", id })}>Voltar para a abertura</button>}</div></div></main>;
}

export function Memoria({ id }: { id: string }) {
  const d = useAbertura(id), [vez, setVez] = useState(0), [fim, setFim] = useState(false), nova = useRef(false), linha = useRef("");
  const p = () => perfilAtual.value!, volta = () => ir({ nome: "abertura", id });
  useMemo(() => { if (!d) return; const g = progresso(p(), id); linha.current = (g.fila?.length ? g.fila : d.item.linhas)[0]; if (!g.fila?.length) salvarPerfil(mudar(p(), id, d.item.linhas, { fila: d.item.linhas })).catch(() => {}); }, [d, vez]);
  if (d === null) return <Falhou volta={volta} />;
  if (!d) return <main class="tela" />;
  const { a, item, proxima } = d, g = progresso(p(), id), n = item.linhas.length;
  if (fim) return <Resultado titulo="Memória" icone="cabeca" numero={`${n - falta(g, item.linhas).memoria}/${n}`} texto="Você jogou todas as linhas de memória." id={id} lado={a.lado} proxima={proxima?.nome} concluiu={nova.current}>
    {!nova.current && !g.concluidaEm && <p>Falta {faltaPorExtenso(g, item.linhas)}.</p>}{!nova.current && falta(g, item.linhas).tatica && <button class="botao" onClick={() => ir({ nome: "tatica", id })}>Ir para os puzzles</button>}</Resultado>;
  const l = a.linhas.find((x) => x.id === linha.current) ?? a.linhas[0], ex = deMemoria(l, a.lado);
  return <Treino key={vez} ex={ex} titulo="Memória" volta={volta}
    contador={<><span><b>{l.nome}</b><small>{a.nome}</small></span><small>{g.feitas.length} de {n} feitas</small><progress max={n} value={g.feitas.length} /></>}
    fimLimpo={`Linha feita sem ajuda, +${PONTOS_LINHA}`} fimSujo="Linha completa. Ela volta no fim para você jogar sem ajuda" proximo={progresso(p(), id).fila?.length ? "Próxima linha" : "Ver resultado"}
    aoRegistrar={(limpo) => { const antes = progresso(p(), id).concluidaEm; const q = terminarLinha(p(), id, item.linhas, l.id, limpo); if (!antes && progresso(q, id).concluidaEm) nova.current = true; salvarPerfil(q).catch(() => {}); }}
    aoSeguir={() => { if (progresso(p(), id).fila?.length) setVez(vez + 1); else setFim(true); }} />;
}

export function Tatica({ id }: { id: string }) {
  const d = useAbertura(id), base = useCarregar(async () => { return lerTaticos(id, (await lerAbertura(id)).lado); });
  const [vez, setVez] = useState(0), [fim, setFim] = useState<{ acertos: number; concluiu: boolean } | null>(null), atual = useRef<Exercicio | null>(null), revisao = useRef(false);
  const p = () => perfilAtual.value!, volta = () => ir({ nome: "abertura", id });
  useMemo(() => {
    if (!d || !base || fim) return; let q = p();
    const r0 = progresso(q, id).rodada; if (!r0 || r0.ids.some((z) => !base.some((b) => b.id === z))) { q = abrirRodada(q, id, d.item.linhas, base); salvarPerfil(q).catch(() => {}); }
    const r = progresso(q, id).rodada!; revisao.current = r.n >= r.ids.length; atual.current = base.find((z) => z.id === daVez(r)) ?? null;
  }, [d, base, vez, fim]);
  const fechar = () => { const antes = progresso(p(), id), q = fecharRodada(p(), id, d!.item.linhas); setFim({ acertos: antes.rodada!.acertos, concluiu: !antes.concluidaEm && !!progresso(q, id).concluidaEm }); salvarPerfil(q).catch(() => {}); };
  // Fechou o app entre o último puzzle e o resultado: só falta mostrar.
  useEffect(() => { if (d && base && !fim && !atual.current) fechar(); }, [d, base, vez, fim]);
  if (d === null || base === null) return <Falhou volta={volta} />;
  if (!d || !base) return <main class="tela" />;
  const { a, item, proxima } = d, g = progresso(p(), id), r = g.rodada;
  if (fim) { const passou = fim.acertos >= MINIMO, f = falta(g, item.linhas);
    return <Resultado key="fim" titulo="Puzzles táticos" icone="puzzle" numero={`${fim.acertos}/${POR_RODADA}`} texto={passou ? "Você passou nos puzzles." : `Para passar, são ${MINIMO} acertos de primeira.`} id={id} lado={a.lado} proxima={proxima?.nome} concluiu={fim.concluiu}>
      {!passou && <><p>Só esta parte se repete. A próxima rodada traz outros puzzles.</p><button class="botao" onClick={() => { setFim(null); setVez(vez + 1); }}>Nova rodada</button></>}
      {passou && !fim.concluiu && !g.concluidaEm && <><p>Falta {faltaPorExtenso(g, item.linhas)}.</p>{f.memoria > 0 && <button class="botao" onClick={() => ir({ nome: "memoria", id })}>Ir para a memória</button>}</>}</Resultado>; }
  const ex = atual.current; if (!ex || !r) return <main class="tela" />;
  const n = Math.min(r.n, POR_RODADA), acabou = !daVez(r);
  return <Treino key={vez} ex={ex} titulo="Puzzles táticos" volta={volta}
    contador={<><span><b>{revisao.current ? "De novo: um que você errou" : a.nome}</b><small>{estudo(p()).pontos} pontos em aberturas</small></span><small>{r.acertos} certos de {n}</small><progress max={POR_RODADA} value={n} /></>}
    fimLimpo={revisao.current ? "Agora foi" : `De primeira, +${PONTOS_PUZZLE}`} fimSujo="Resolvido. Ele volta no fim da rodada" proximo={acabou ? "Ver resultado" : "Próximo puzzle"}
    aoRegistrar={(limpo) => { salvarPerfil(terminarPuzzle(p(), id, item.linhas, limpo)).catch(() => {}); }}
    aoSeguir={() => { if (daVez(progresso(p(), id).rodada!)) setVez(vez + 1); else { atual.current = null; fechar(); } }} />;
}

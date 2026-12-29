import { CASA } from "../../dados/casa.ts";
import { useEffect, useReducer, useRef, useState } from "preact/hooks";
import { Falador, foiMuitoBom, type Momento, momentoDoFim, momentoDoLance, semTempo } from "../../bots/falas.ts";
import { criarBot, perfilGenerico } from "../../bots/registro.ts";
import type { Bot, Contexto, PerfilBot } from "../../bots/tipos.ts";
import { guardar } from "../../dados/banco.ts";
import { maia, motores, stockfish } from "../../motores/navegador.ts";
import { deUci, motivoPorExtenso, novaPartida, Partida, ritmoPorExtenso } from "../../nucleo/partida.ts";
import { completarPrelance, destinosPrelance } from "../../nucleo/prelance.ts";
import { tempoDe } from "../../nucleo/relogio.ts";
import type { Cor, EstadoPartida } from "../../nucleo/tipos.ts";
import { outra } from "../../nucleo/tipos.ts";
import { somDoLance, tocar } from "../../som/som.ts";
import { avisar, botsProntos, config, configurar, emAndamento, ir, salvarPartida } from "../estado.ts";
import { BarraJogador, Folha, FolhaPgn, ListaLances, Topo } from "../comum.tsx";
import { Icone } from "../icones.tsx";
import { Tabuleiro } from "../Tabuleiro.tsx";
import { Chess } from "chess.js";

type Modal = "menu" | "desistir" | "empate" | "fim" | "pgn" | null;

export function reiDe(fen: string): string | null {
  const c = new Chess(fen);
  return c.isCheck() ? c.findPiece({ type: "k", color: c.turn() })[0] ?? null : null;
}

const perfilDo = (e: EstadoPartida): PerfilBot => {
  const j = e.jogadores[outra(e.humano!)];
  return botsProntos().find((b) => b.id === j.bot) ?? perfilGenerico(j.rating ?? 700);
};

const novoFalador = (e: EstadoPartida): Falador | null => {
  const b = e.modo === "bot" ? perfilDo(e) : null, chave = `${CASA}.falas.${b?.id}`;
  return b?.falas ? new Falador(b.falas, e.id, { ler: () => localStorage.getItem(chave), gravar: (s) => { try { localStorage.setItem(chave, s); } catch { /* sem espaço: só perde a memória */ } } }) : null;
};

/** Quanto o bot "pensa": mais nas posições cheias, menos com pouco tempo, nunca a ponto de cair a seta. */
function tempoDePensar(e: EstadoPartida, cor: Cor, opcoes: number, agora: number): number {
  const base = 500 + Math.random() * 900 + Math.min(opcoes, 40) * 18, r = e.relogio;
  if (!r) return base;
  const resta = tempoDe(r, cor, agora), porLance = resta / 32 + e.ritmo.incremento * 0.6;
  return Math.max(120, Math.min(base + Math.random() * Math.min(porLance * 0.5, 3000), porLance * 1.6, resta * 0.25));
}

export function Jogo() {
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);
  const ref = useRef<Partida>(null!);
  ref.current ??= new Partida(emAndamento.value!);
  const p = ref.current, e = p.estado, contraBot = e.modo === "bot";
  const [baixo, setBaixo] = useState<Cor>(e.humano ?? "w");
  const [vendo, setVendo] = useState<number | null>(null);
  const [prelance, setPrelance] = useState<[string, string] | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [estadoBot, setEstadoBot] = useState<"pronto" | "abrindo" | string>("abrindo");
  const [tentativa, setTentativa] = useState(0);
  const bot = useRef<Bot | null>(null);
  const escondidoEm = useRef<number | null>(null);
  const empateEm = useRef(-99);
  const falador = useRef<Falador | null | undefined>(undefined);
  if (falador.current === undefined) falador.current = novoFalador(e);
  const [fala, setFala] = useState<string | null>(null), [falaFinal, setFalaFinal] = useState<string | null>(null), calar = useRef(0);
  const prelanceRef = useRef(prelance); prelanceRef.current = prelance;

  const mudou = () => { salvarPartida(p.estado); redesenhar(0); };

  const falar = (q: Momento) => {
    const f = falador.current?.falar(q, Math.floor(p.estado.lances.length / 2));
    if (!f) return;
    setFala(f); clearTimeout(calar.current); calar.current = window.setTimeout(() => setFala(null), 5000);
  };
  const falarAgora = useRef(falar); falarAgora.current = falar;
  useEffect(() => () => clearTimeout(calar.current), []);

  const encerrou = () => {
    const r = p.estado.resultado; setFala(null);
    if (r && falador.current) setFalaFinal(falador.current.falar(momentoDoFim(r, outra(p.estado.humano!)), Math.floor(p.estado.lances.length / 2)));
    setPrelance(null); setModal("fim"); tocar("fim");
    guardar("partidas", p.estado).catch(() => avisar("Não foi possível salvar no histórico"));
  };

  const jogar = (uci: string): boolean => {
    const l = p.jogar(uci);
    if (!l) { if (p.acabou) { mudou(); encerrou(); } return false; }
    setVendo(null); mudou(); tocar(somDoLance(l.san));
    if (p.acabou) setTimeout(encerrou, 500);
    else if (falador.current) { const q = momentoDoLance(p.estado, outra(e.humano!)); if (q) falar(q); }
    return true;
  };

  // Partida nova ou retomada.
  useEffect(() => {
    if (!e.lances.length) { tocar("inicio"); falar("inicio"); }
    p.retomar(); mudou();
    return () => { p.pausarEm(Date.now()); salvarPartida(p.estado); maia.liberar(); stockfish.liberar(); };
  }, []);

  // Relógio na tela. O valor vem sempre dos instantes gravados, nunca da contagem de tiques.
  useEffect(() => {
    if (!e.relogio || p.acabou) return;
    let salvo = 0;
    const id = setInterval(() => {
      if (p.verificarTempo()) { mudou(); encerrou(); return; }
      if (Date.now() - salvo > 5000) { salvo = Date.now(); salvarPartida(p.estado); }
      redesenhar(0);
    }, 100);
    return () => clearInterval(id);
  }, [p.acabou]);

  useEffect(() => {
    const ver = () => {
      if (document.hidden) { escondidoEm.current = Date.now(); salvarPartida(p.estado); return; }
      const r = p.estado.relogio, fora = escondidoEm.current; escondidoEm.current = null;
      // Na vez do bot o app congelado não o deixa pensar, então esse intervalo não é cobrado dele.
      if (fora && r?.desde != null && contraBot && r.ativo !== e.humano) p.estado = { ...p.estado, relogio: { ...r, desde: r.desde + (Date.now() - Math.max(fora, r.desde)) } };
      if (p.verificarTempo()) encerrou();
      mudou();
    };
    const sair = () => salvarPartida(p.estado);
    document.addEventListener("visibilitychange", ver); addEventListener("pagehide", sair);
    return () => { document.removeEventListener("visibilitychange", ver); removeEventListener("pagehide", sair); };
  }, []);

  const contexto = (sinal?: AbortSignal): Contexto => ({
    partida: p.estado, fen: p.fen, cor: outra(e.humano!), sinal, anteriores: [p.estado.fenInicial, ...p.estado.lances.map((l) => l.fen)].slice(-8, -1),
  });

  // Vez do bot.
  const vezDoBot = contraBot && !p.acabou && p.vez !== e.humano;
  useEffect(() => {
    if (!contraBot) return;
    let vivo = true;
    bot.current = criarBot(perfilDo(e), motores);
    setEstadoBot("abrindo");
    bot.current.preparar().then(() => vivo && setEstadoBot("pronto"), (x) => vivo && setEstadoBot(x?.message ?? "erro desconhecido"));
    return () => { vivo = false; };
  }, [tentativa]);
  useEffect(() => {
    if (!vezDoBot || estadoBot !== "pronto") return;
    const c = new AbortController(), t0 = performance.now(), n = p.estado.lances.length;
    const pensar = tempoDePensar(p.estado, p.vez, p.chess.moves().length, Date.now());
    (async () => {
      try {
        const f = falador.current, rel = p.estado.relogio;
        if (f && rel && semTempo(p.estado, tempoDe(rel, p.vez, Date.now()))) falar("tempo");
        if (f?.pode("boa", Math.floor(n / 2)) && !(rel && semTempo(p.estado, tempoDe(rel, p.vez, Date.now()))) && await foiMuitoBom(p.estado, bot.current!.perfil.modelo?.elo ?? 900, motores, c.signal)) falar("boa");
        const ctx = contexto(c.signal);
        if (await bot.current!.desiste?.(ctx)) {
          await new Promise((ok) => setTimeout(ok, Math.max(0, pensar - (performance.now() - t0))));
          if (c.signal.aborted || p.estado.lances.length !== n || p.acabou) return;
          p.desistir(p.vez); mudou(); encerrou(); return;
        }
        const u = await bot.current!.escolherLance(ctx);
        await new Promise((ok) => setTimeout(ok, Math.max(0, (bot.current!.tempoDoLance?.(ctx, u) ?? pensar) - (performance.now() - t0))));
        if (c.signal.aborted || p.estado.lances.length !== n) return;
        if (!jogar(u) || p.acabou) return;
        const pre = prelanceRef.current;
        if (pre) { setPrelance(null); setTimeout(() => { if (!jogar(completarPrelance(p.chess, ...pre))) avisar("Pré-lance impossível"); }, 60); }
      } catch (x) { if (!c.signal.aborted) setEstadoBot((x as Error).message); }
    })();
    return () => c.abort();
  }, [vezDoBot, estadoBot, e.lances.length]);

  const jogarHumano = (uci: string) => {
    if (!jogar(uci) || contraBot) return;
    const pre = prelanceRef.current;
    if (pre && !p.acabou) { setPrelance(null); setTimeout(() => { if (!jogar(completarPrelance(p.chess, ...pre))) avisar("Pré-lance impossível"); }, 60); }
  };

  const proporEmpate = async () => {
    if (!contraBot) return setModal("empate");
    setModal(null);
    if (p.estado.lances.length - empateEm.current < 10) return avisar("Espere alguns lances para propor de novo");
    empateEm.current = p.estado.lances.length;
    try {
      const sim = await bot.current!.aceitaEmpate(contexto());
      if (p.acabou) return;
      if (sim) { p.empatar(); mudou(); encerrou(); } else avisar(`${e.jogadores[outra(e.humano!)].nome} recusou o empate`);
    } catch { avisar("O bot não conseguiu responder"); }
  };
  const desistir = (cor: Cor) => { p.desistir(cor); setModal(null); mudou(); encerrou(); };
  const outraPartida = () => {
    const j = p.estado.jogadores;
    const nova = novaPartida({ modo: e.modo, w: j.b, b: j.w, ritmo: e.ritmo, humano: e.humano && outra(e.humano), mesa: e.mesa, perfil: e.perfil });
    p.estado = { ...p.estado, relogio: null };
    ref.current = new Partida(nova); salvarPartida(nova); falador.current = novoFalador(nova); setFalaFinal(null); setFala(null); setTimeout(() => falarAgora.current("inicio"), 0); setModal(null); setVendo(null); setPrelance(null); setBaixo(nova.humano ?? "w"); empateEm.current = -99; tocar("inicio");
    setTentativa((n) => n + 1);
  };

  const ultimoIndice = e.lances.length - 1, indice = vendo ?? ultimoIndice, aoVivo = indice === ultimoIndice;
  const fen = indice < 0 ? e.fenInicial : e.lances[indice].fen, lance = e.lances[indice];
  const agora = Date.now(), cima = outra(baixo), perfilBot = contraBot ? perfilDo(e) : null;
  const irPara = (i: number) => setVendo(i >= ultimoIndice ? null : Math.max(-1, i));
  const barra = (cor: Cor, virada = false) => (
    <BarraJogador nome={e.jogadores[cor].nome} rating={contraBot ? e.jogadores[cor].rating : undefined} cor={cor} fen={fen} virada={virada} foto={cor !== e.humano ? perfilBot?.foto : undefined} fala={contraBot && cor !== e.humano ? fala : null}
      tempo={e.relogio && tempoDe(e.relogio, cor, agora)} ativo={!p.acabou && p.vez === cor}
      extra={contraBot && cor !== e.humano && vezDoBot && estadoBot === "abrindo" ? "Abrindo o bot…" : null} />
  );
  const r = e.resultado, titulo = !r ? "" : !r.vencedor ? "Empate" : contraBot ? (r.vencedor === e.humano ? "Você venceu" : "Você perdeu") : `${e.jogadores[r.vencedor].nome} venceu`;
  const falhou = contraBot && !p.acabou && estadoBot !== "pronto" && estadoBot !== "abrindo";

  return (
    <main class="tela jogo">
      <Topo titulo={contraBot ? "Contra o bot" : e.mesa ? "Modo mesa" : "Dois jogadores"} voltar={() => { if (p.acabou) salvarPartida(null); ir({ nome: "inicio" }); }}>
        <button class="so-icone" aria-label={config.value.som ? "Silenciar" : "Ligar o som"} onClick={() => configurar({ som: !config.value.som })}><Icone n={config.value.som ? "som" : "mudo"} /></button>
      </Topo>
      <div class="palco">
        {barra(cima, !!e.mesa)}
        <Tabuleiro fen={fen} orientacao={baixo} mesa={e.mesa} ultimo={lance ? [lance.uci.slice(0, 2), lance.uci.slice(2, 4)] : null} xeque={reiDe(fen)}
          papel={(cor) => p.acabou || !aoVivo ? null : contraBot && cor !== e.humano ? null : cor === p.vez ? "lance" : "prelance"}
          destinos={(c, papel) => papel === "lance" ? p.destinos(c) : destinosPrelance(p.chess, c, outra(p.vez))}
          ehPromocao={(a, b) => p.vez === p.chess.get(deUci(a + b).from as "a1")?.color && p.ehPromocao(a, b)}
          aoJogar={jogarHumano} prelance={aoVivo ? prelance : null} aoPrelance={setPrelance} marcarLegais={config.value.marcarLegais} />
        {barra(baixo)}
      </div>
      <ListaLances partida={e} atual={indice} aoIr={irPara} />
      <nav class="acoes">
        <button onClick={() => setModal("menu")}><Icone n="mais" />Opções</button>
        <button onClick={() => setBaixo(cima)}><Icone n="girar" />Girar</button>
        {p.acabou && <button class="destaque" onClick={() => ir({ nome: "revisao", partida: p.estado, volta: "inicio" })}><Icone n="lupa" />Revisar</button>}
        <button disabled={indice < 0} onClick={() => irPara(indice - 1)}><Icone n="voltar" />Voltar</button>
        <button disabled={aoVivo} onClick={() => irPara(indice + 1)}><Icone n="avancar" />Avançar</button>
      </nav>

      {falhou && <Folha titulo="O bot não abriu">
        <p>{navigator.onLine ? "Faltou memória ou o arquivo não carregou." : "O bot ainda não foi baixado neste aparelho e não há internet."} A partida está salva.</p><p class="miudo">{estadoBot}</p>
        <button class="botao" onClick={() => { maia.descartar(); stockfish.descartar(); setTentativa((n) => n + 1); }}>Tentar de novo</button>
        <button class="botao vazado" onClick={() => ir({ nome: "inicio" })}>Sair</button>
      </Folha>}
      {modal === "menu" && <Folha titulo={`${contraBot ? "Contra o bot" : "Dois jogadores"}, ${ritmoPorExtenso(e.ritmo).toLowerCase()}`} aoFechar={() => setModal(null)}>
        {!p.acabou && <><button class="botao secundario" disabled={e.lances.length < 2} onClick={proporEmpate}><Icone n="empate" />Propor empate</button>
          <button class="botao secundario" onClick={() => setModal("desistir")}><Icone n="bandeira" />Desistir</button>
          <button class="botao secundario" onClick={() => ir({ nome: "aparencia", volta: "jogo" })}><Icone n="tabuleiro" />Tabuleiro e peças</button></>}
        <button class="botao secundario" disabled={!e.lances.length} onClick={() => setModal("pgn")}><Icone n="enviar" />Exportar PGN</button>
        <button class="botao vazado" onClick={() => setModal(null)}>Fechar</button>
      </Folha>}
      {modal === "desistir" && <Folha titulo={contraBot ? "Desistir da partida?" : "Quem desiste?"} aoFechar={() => setModal(null)}>
        {contraBot ? <button class="botao perigo" onClick={() => desistir(e.humano!)}>Desistir</button>
          : (["w", "b"] as Cor[]).map((c) => <button key={c} class="botao perigo" onClick={() => desistir(c)}>{e.jogadores[c].nome} desiste</button>)}
        <button class="botao vazado" onClick={() => setModal(null)}>Continuar jogando</button>
      </Folha>}
      {modal === "empate" && <Folha titulo="Os dois aceitam o empate?" aoFechar={() => setModal(null)}>
        <p>{e.jogadores[p.vez].nome} propõe empate. {e.jogadores[outra(p.vez)].nome} decide.</p>
        <button class="botao" onClick={() => { p.empatar(); mudou(); encerrou(); }}>Aceitar empate</button>
        <button class="botao vazado" onClick={() => { setModal(null); avisar("Empate recusado"); }}>Recusar</button>
      </Folha>}
      {modal === "pgn" && <FolhaPgn partida={p.estado} aoFechar={() => setModal(p.acabou ? "fim" : null)} />}
      {modal === "fim" && r && <Folha titulo={titulo} aoFechar={() => setModal(null)}>
        <p class="motivo">Por {motivoPorExtenso(r)}</p>
        {falaFinal && <div class="despedida">{perfilBot?.foto && <img src={`./${perfilBot.foto}`} alt={perfilBot.nome} />}<q>{falaFinal}</q></div>}
        <button class="botao" disabled={e.lances.length < 2} onClick={() => ir({ nome: "revisao", partida: p.estado, volta: "inicio" })}><Icone n="lupa" />Revisar partida</button>
        <button class="botao secundario" onClick={outraPartida}><Icone n="repetir" />Jogar de novo com as cores trocadas</button>
        <div class="dupla"><button class="botao vazado" onClick={() => setModal("pgn")}>Exportar PGN</button><button class="botao vazado" onClick={() => setModal(null)}>Ver tabuleiro</button></div>
      </Folha>}
    </main>
  );
}

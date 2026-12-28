import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Chess } from "chess.js";
import { BASE } from "../../motores/navegador.ts";
import { deUci } from "../../nucleo/partida.ts";
import { completarPrelance, destinosPrelance } from "../../nucleo/prelance.ts";
import { outra, type Cor } from "../../nucleo/tipos.ts";
import { escolherPuzzle, lerPuzzles, registrar, temasPorExtenso, type Puzzle } from "../../puzzles/puzzles.ts";
import { somDoLance, tocar } from "../../som/som.ts";
import { config, configurar, ir, perfilAtual, salvarPerfil } from "../estado.ts";
import { Topo } from "../comum.tsx";
import { Icone } from "../icones.tsx";
import { Tabuleiro, type Seta } from "../Tabuleiro.tsx";
import { reiDe } from "./Jogo.tsx";

let base: Puzzle[] | null = null;
/** O puzzle aberto continua o mesmo ao sair e voltar da tela. */
const aberto = new Map<string, Puzzle>();
type Fase = "abrindo" | "jogando" | "errou" | "resolvido" | "solucao";

export function Puzzles() {
  const perfil = perfilAtual.value!;
  const [z, setZ] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState(""), [n, setN] = useState(0), [ultimo, setUltimo] = useState<[string, string] | null>(null);
  const [fase, setFase] = useState<Fase>("abrindo"), [delta, setDelta] = useState<number | null>(null), [dica, setDica] = useState<string | null>(null);
  const [prelance, setPrelance] = useState<[string, string] | null>(null), [erro, setErro] = useState(false);
  const contou = useRef(false), ajudou = useRef(false), timers = useRef<number[]>([]);
  const chess = useMemo(() => (fen ? new Chess(fen) : null), [fen]);
  const lado: Cor = z ? outra(z.fen.split(" ")[1] as Cor) : "w";
  const depois = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  const pre = useRef(prelance); pre.current = prelance;

  const abrir = (p: Puzzle) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    aberto.set(perfil.id, p); contou.current = false; ajudou.current = false;
    setZ(p); setFen(p.fen); setN(0); setUltimo(null); setFase("abrindo"); setDelta(null); setDica(null); setPrelance(null);
    depois(650, () => { aplicar(p, p.fen, 0); setFase("jogando"); });
  };
  const proximo = () => { aberto.delete(perfil.id); const q = perfilAtual.value!.puzzles; abrir(escolherPuzzle(base!, q.pontos, new Set(q.vistos))); };
  useEffect(() => {
    (async () => {
      if (!base) { const r = await fetch(`${BASE}dados/puzzles.txt`); if (!r.ok) throw new Error(String(r.status)); base = lerPuzzles(await r.text()); }
      const a = aberto.get(perfil.id); if (a) abrir(a); else proximo();
    })().catch(() => setErro(true));
    return () => timers.current.forEach(clearTimeout);
  }, []);

  /** Joga o lance de índice k da solução e devolve a nova posição. */
  const aplicar = (p: Puzzle, de: string, k: number, uci = p.lances[k]): string => {
    const c = new Chess(de), m = c.move(deUci(uci));
    setFen(c.fen()); setN(k + 1); setUltimo([m.from, m.to]); tocar(somDoLance(m.san)); setDica(null);
    return c.fen();
  };
  const pontuar = (r: "acerto" | "erro" | "ajuda") => {
    if (contou.current || !z) return;
    contou.current = true;
    const x = registrar(perfilAtual.value!, z, r); setDelta(x.delta); salvarPerfil(x.perfil).catch(() => {});
  };
  const jogar = (uci: string, posicao = fen, k = n) => {
    if (!z) return;
    const c = new Chess(posicao); let m;
    try { m = c.move(deUci(uci)); } catch { return; }
    if (uci === z.lances[k] || c.isCheckmate()) {
      const nova = aplicar(z, posicao, k, m.lan), acabou = k + 1 >= z.lances.length || c.isCheckmate();
      if (acabou) { pontuar(ajudou.current ? "ajuda" : "acerto"); aberto.delete(perfil.id); setFase("resolvido"); setPrelance(null); depois(180, () => tocar("acerto")); return; }
      depois(420, () => {
        const f = aplicar(z, nova, k + 1), q = pre.current;
        if (q) { setPrelance(null); depois(80, () => jogar(completarPrelance(new Chess(f), ...q), f, k + 2)); }
      });
    } else {
      setFen(c.fen()); setUltimo([m.from, m.to]); setFase("errou"); setPrelance(null); tocar(somDoLance(m.san)); depois(150, () => tocar("erro")); pontuar("erro");
      aberto.set(perfil.id, z);
    }
  };
  /** Refaz a posição em que o erro aconteceu. */
  const voltarAntes = () => { const c = new Chess(z!.fen); let u: [string, string] | null = null; for (let k = 0; k < n; k++) { const m = c.move(deUci(z!.lances[k])); u = [m.from, m.to]; } setFen(c.fen()); setUltimo(u); setFase("jogando"); return c.fen(); };
  const mostrar = () => {
    pontuar("erro"); let f = voltarAntes(); setFase("solucao"); aberto.delete(perfil.id); setPrelance(null);
    for (let k = n; k < z!.lances.length; k++) depois(500 + (k - n) * 850, () => { f = aplicar(z!, f, k); });
  };

  const pontos = perfil.puzzles, setas: Seta[] = [], minha = chess?.turn() === lado, acabou = fase === "resolvido" || fase === "solucao";
  const mensagem = erro ? "Os puzzles não carregaram" : fase === "abrindo" ? "Observe o lance do adversário" : fase === "errou" ? "Não é esse lance" : fase === "resolvido" ? (ajudou.current ? "Resolvido com dica" : "Resolvido") : fase === "solucao" ? "Solução" : `${lado === "w" ? "Brancas" : "Pretas"} jogam. Ache o melhor lance`;
  return <main class="tela jogo">
    <Topo titulo="Puzzles" voltar={() => ir({ nome: "inicio" })}><button class="so-icone" aria-label={config.value.som ? "Silenciar" : "Ligar o som"} onClick={() => configurar({ som: !config.value.som })}><Icone n={config.value.som ? "som" : "mudo"} /></button></Topo>
    <div class="palco">
      <section class="placar-puzzle"><div><small>{perfil.nome}</small><output>{pontos.pontos}</output>{delta != null && <b class={delta > 0 ? "mais" : delta < 0 ? "menos" : ""}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : "0"}</b>}</div>
        <dl><div><dt>Seguidos</dt><dd>{pontos.sequencia}</dd></div><div><dt>Resolvidos</dt><dd>{pontos.resolvidos}</dd></div></dl></section>
      <section class={`recado ${fase}`}><strong>{mensagem}</strong><span>{acabou && z ? `${temasPorExtenso(z.temas).join(", ")} · puzzle de ${z.rating}` : ""}</span></section>
      {chess ? <Tabuleiro key={z!.id} fen={fen} orientacao={lado} ultimo={ultimo} xeque={reiDe(fen)} setas={setas} dica={dica} marcarLegais={config.value.marcarLegais}
        papel={(c) => fase !== "jogando" || c !== lado ? null : minha ? "lance" : "prelance"}
        destinos={(c, papel) => papel === "lance" ? chess.moves({ square: c as "a1", verbose: true }).map((m) => m.to) : destinosPrelance(chess, c, lado)}
        ehPromocao={(a, b) => chess.moves({ square: a as "a1", verbose: true }).some((m) => m.to === b && m.promotion)} aoJogar={(u) => jogar(u)} prelance={prelance} aoPrelance={setPrelance} /> : <div class="tabuleiro" />}
    </div>
    <nav class="acoes largas">
      {erro ? <button class="destaque" onClick={() => location.reload()}><Icone n="repetir" />Tentar de novo</button>
        : acabou ? <button class="destaque" onClick={proximo}><Icone n="avancar" />Próximo puzzle</button>
        : fase === "errou" ? <><button onClick={mostrar}><Icone n="lampada" />Ver solução</button><button class="destaque" onClick={() => voltarAntes()}><Icone n="repetir" />Tentar de novo</button></>
        : <><button disabled={fase !== "jogando" || !minha} onClick={() => { ajudou.current = true; setDica(z!.lances[n].slice(0, 2)); }}><Icone n="lampada" />Dica, sem pontos</button><button disabled={fase !== "jogando" || !minha} onClick={mostrar}><Icone n="bandeira" />Ver solução</button></>}
    </nav>
  </main>;
}

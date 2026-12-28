import { useEffect, useRef, useState } from "preact/hooks";
import { Topo } from "../comum.tsx";
import { contraste, hexParaHsv, hsvParaHex, type Hsv } from "../cores.ts";
import { type Animacao, avisar, CASAS, config, configurar, ir } from "../estado.ts";
import { carregarConjunto, CONJUNTOS, conjuntoPronto, urlPeca } from "../pecas.ts";
import { Tabuleiro } from "../Tabuleiro.tsx";

/** Só as quatro fileiras de cima aparecem; o cavalo branco vai e volta para mostrar o movimento. */
const VITRINE = ["rnbqkbnr/3p4/4P3/RNBQKBNR/8/8/8/8 w - - 0 1", "rnbqkbnr/3p1N2/4P3/RNBQKB1R/8/8/8/8 w - - 0 1"];
const MOVIMENTOS: [Animacao, string][] = [["normal", "Normal"], ["rapida", "Rápido"], ["lenta", "Lento"], ["sem", "Sem animação"]];
type Casa = keyof typeof CASAS;

function Abas<T extends string>({ itens, atual, aoMudar }: { itens: [NoInfer<T>, string, string?][]; atual: T; aoMudar(t: NoInfer<T>): void }) {
  return <div class="abas" role="tablist">{itens.map(([id, nome, cor]) =>
    <button key={id} role="tab" aria-selected={id === atual} class={id === atual ? "atual" : ""} onClick={() => aoMudar(id)}>{cor && <i class="amostra" style={`background:${cor}`} />}{nome}</button>)}</div>;
}

function Barra({ nome, valor, max, faixa, cor, aoMudar }: { nome: string; valor: number; max: number; faixa: string; cor: string; aoMudar(v: number): void }) {
  return <label class="barra-cor" style={`--faixa:linear-gradient(90deg,${faixa});--cor:${cor}`}>{nome}
    <input type="range" min={0} max={max} step={1} value={Math.round(valor)} onInput={(e) => aoMudar(Number(e.currentTarget.value))} /></label>;
}

function SeletorCor({ valor, modo, aoMudar }: { valor: string; modo: "roda" | "barras"; aoMudar(hex: string): void }) {
  // O HSV fica guardado aqui: num cinza ou preto, o hexadecimal já não diz qual era o matiz.
  const [hsv, setHsv] = useState<Hsv>(() => hexParaHsv(valor)), disco = useRef<HTMLDivElement>(null), segurando = useRef(false);
  const atual: Hsv = hsvParaHex(hsv) === valor.toLowerCase() ? hsv : hexParaHsv(valor), [h, s, v] = atual;
  const mudar = (n: Hsv) => { setHsv(n); aoMudar(hsvParaHex(n)); };
  const apontar = (e: PointerEvent) => {
    const r = disco.current!.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    mudar([(Math.atan2(-y, x) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(x, y)) * 100, v]);
  };
  const a = h * Math.PI / 180, puro = hsvParaHex([h, s, 100]);
  const brilho = <Barra nome="Brilho" valor={v} max={100} faixa={`#000,${puro}`} cor={valor} aoMudar={(n) => mudar([h, s, n])} />;
  if (modo === "roda") return <>
    <div class="disco" ref={disco} aria-label="Roda de cores" role="img" style={`--sombra:${1 - v / 100}`}
      onPointerDown={(e) => { segurando.current = true; e.currentTarget.setPointerCapture(e.pointerId); apontar(e); }} onPointerMove={(e) => { if (segurando.current) apontar(e); }}
      onPointerUp={() => { segurando.current = false; }} onPointerCancel={() => { segurando.current = false; }}>
      <i style={`left:${50 + Math.cos(a) * s / 2}%;top:${50 - Math.sin(a) * s / 2}%;background:${valor}`} /></div>{brilho}</>;
  return <><Barra nome="Matiz" valor={h} max={359} faixa="red,#ff0,#0f0,#0ff,#00f,#f0f,red" cor={hsvParaHex([h, 100, 100])} aoMudar={(n) => mudar([n, s, v])} />
    <Barra nome="Saturação" valor={s} max={100} faixa={`${hsvParaHex([h, 0, v])},${hsvParaHex([h, 100, v])}`} cor={valor} aoMudar={(n) => mudar([h, n, v])} />{brilho}</>;
}

export function Aparencia({ volta }: { volta: "ajustes" | "jogo" }) {
  const c = config.value, [aba, setAba] = useState<"pecas" | "cores" | "movimento">("pecas"), [casa, setCasa] = useState<Casa>("casaEscura"), [modo, setModo] = useState<"roda" | "barras">("roda"), [lado, setLado] = useState(0);
  useEffect(() => { for (const g of CONJUNTOS) for (const [id] of g.itens) carregarConjunto(id).catch((e) => console.warn(e.message)); }, []);
  const escolher = async (id: string) => {
    try { await carregarConjunto(id); configurar({ pecas: id }); } catch { avisar("Não foi possível carregar estas peças"); }
  };
  const original = c.casaEscura === CASAS.casaEscura && c.casaClara === CASAS.casaClara;
  return <main class="tela aparencia"><Topo titulo="Tabuleiro e peças" voltar={() => ir({ nome: volta })} />
    <div class="vitrine" onClick={() => setLado(1 - lado)}><Tabuleiro fen={VITRINE[lado]} orientacao="w" /></div>
    <Abas itens={[["pecas", "Peças"], ["cores", "Cores"], ["movimento", "Movimento"]]} atual={aba} aoMudar={setAba} />
    <div class="rola" key={aba}>
      {aba === "pecas" && CONJUNTOS.map((g) => <section key={g.grupo}><h2>{g.grupo}</h2><div class="conjuntos">{g.itens.map(([id, nome]) =>
        <button key={id} class={c.pecas === id ? "ligado" : ""} aria-pressed={c.pecas === id} onClick={() => escolher(id)}>
          <span>{(["wk", "bn", "wq", "bp"] as const).map((x) => <i key={x}>{conjuntoPronto(id) && <img src={urlPeca(x[1], x[0] as "w" | "b", id)} alt="" />}</i>)}</span>{nome}</button>)}</div></section>)}
      {aba === "cores" && <>
        <Abas itens={[["casaEscura", "Casas coloridas", c.casaEscura], ["casaClara", "Casas claras", c.casaClara]]} atual={casa} aoMudar={setCasa} />
        <Abas itens={[["roda", "Roda"], ["barras", "Barras"]]} atual={modo} aoMudar={setModo} />
        <SeletorCor key={casa} valor={c[casa]} modo={modo} aoMudar={(hex) => configurar({ [casa]: hex })} />
        {contraste(c.casaEscura, c.casaClara) < 1.3 && <p class="miudo">As duas cores estão quase iguais. Vai ser difícil ver as casas.</p>}
        <button class="botao secundario" disabled={original} onClick={() => configurar(CASAS)}>Voltar às cores originais</button></>}
      {aba === "movimento" && <><h2>Como as peças se movem</h2><div class="opcoes-grade">{MOVIMENTOS.map(([id, nome]) =>
        <button key={id} class={c.animacao === id ? "ligado" : ""} aria-pressed={c.animacao === id} onClick={() => { configurar({ animacao: id }); setLado(1 - lado); }}>{nome}</button>)}</div>
        <p class="miudo" style="margin-top:12px">Toque numa opção para ver no tabuleiro acima. Esta escolha vale mesmo com Reduzir Movimento ligado no iPhone.</p></>}
    </div></main>;
}

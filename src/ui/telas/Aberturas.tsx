import { useEffect, useState } from "preact/hooks";
import { Chess } from "chess.js";
import { lerAbertura, lerIndice } from "../../aberturas/dados.ts";
import { estudo, falta, faltaPorExtenso, liberada, MINIMO, mudar, POR_RODADA, progresso, refazer } from "../../aberturas/progresso.ts";
import type { Abertura, Indice, ItemTrilha, Linha } from "../../aberturas/tipos.ts";
import { PECA, sanPt } from "../../nucleo/notacao.ts";
import { deUci, FEN_INICIAL } from "../../nucleo/partida.ts";
import type { Cor } from "../../nucleo/tipos.ts";
import { somDoLance, tocar } from "../../som/som.ts";
import { config, configurar, ir, perfilAtual, salvarPerfil } from "../estado.ts";
import { Folha, Topo } from "../comum.tsx";
import { Icone } from "../icones.tsx";
import { urlPeca } from "../pecas.ts";
import { Tabuleiro, type Seta } from "../Tabuleiro.tsx";
import { reiDe } from "./Jogo.tsx";

export const NOME_LADO: Record<Cor, string> = { w: "Brancas", b: "Pretas" };
export const BotaoSom = () => <button class="so-icone" aria-label={config.value.som ? "Silenciar" : "Ligar o som"} onClick={() => configurar({ som: !config.value.som })}><Icone n={config.value.som ? "som" : "mudo"} /></button>;
export const Falhou = ({ volta }: { volta(): void }) => <main class="tela"><Topo titulo="Aberturas" voltar={volta} /><div class="rola"><div class="vazio-grande"><p>As aulas não carregaram.</p><button class="botao" onClick={() => location.reload()}>Tentar de novo</button></div></div></main>;

/** undefined = carregando; null = falhou */
export function useCarregar<T>(f: () => Promise<T>): T | null | undefined {
  const [v, setV] = useState<T | null | undefined>(undefined);
  useEffect(() => { let vivo = true; f().then((x) => vivo && setV(x), () => vivo && setV(null)); return () => { vivo = false; }; }, []);
  return v;
}
/** Tudo o que as telas de uma abertura precisam saber sobre ela e o lugar dela na trilha. */
export const useAbertura = (id: string) => useCarregar(async () => {
  const [a, ind] = await Promise.all([lerAbertura(id), lerIndice()]), trilha = ind[a.lado], i = trilha.findIndex((x) => x.id === id);
  if (i < 0) throw new Error(`${id} fora da trilha`);
  return { a, trilha, i, item: trilha[i], proxima: trilha[i + 1] as ItemTrilha | undefined };
});

function MiniTabuleiro({ fen, lado }: { fen: string; lado: Cor }) {
  const pecas: [string, number, number][] = [];
  fen.split(" ")[0].split("/").forEach((l, y) => { let x = 0; for (const c of l) if (/\d/.test(c)) x += Number(c); else pecas.push([c, x++, y]); });
  return <span class="mini-tab" aria-hidden="true">{pecas.map(([c, x, y]) => <img key={`${x}${y}`} src={urlPeca(c.toLowerCase(), c === c.toLowerCase() ? "b" : "w")} alt="" style={`left:${(lado === "w" ? x : 7 - x) * 12.5}%;top:${(lado === "w" ? y : 7 - y) * 12.5}%`} />)}</span>;
}

let ultimoLado: Cor = "w";
export function Aberturas({ lado: pedido }: { lado?: Cor }) {
  const [lado, setLado] = useState<Cor>(pedido ?? ultimoLado), ind = useCarregar<Indice>(lerIndice), perfil = perfilAtual.value!;
  ultimoLado = lado;
  if (ind === null) return <Falhou volta={() => ir({ nome: "inicio" })} />;
  const trilha = ind?.[lado] ?? [], feitas = trilha.filter((x) => progresso(perfil, x.id).concluidaEm).length;
  return <main class="tela"><Topo titulo="Aberturas" />
    <div class="rola">
      <div class="opcoes-grade trilhas" role="tablist">{(["w", "b"] as const).map((c) => <button key={c} role="tab" aria-selected={c === lado} class={c === lado ? "ligado" : ""} onClick={() => setLado(c)}><img src={urlPeca("p", c)} alt="" />{NOME_LADO[c]}</button>)}</div>
      <p class="resumo-trilha"><span>{perfil.nome}: {feitas} de {trilha.length} concluídas</span><b>{estudo(perfil).pontos} pontos</b></p>
      <ol class="trilha">{trilha.map((x, i) => {
        const g = progresso(perfil, x.id), ok = liberada(perfil, trilha, i), f = falta(g, x.linhas), n = x.linhas.length, comecou = !!g.aula || g.vistas.length > 0;
        const antes = trilha[i - 1];
        return <li key={x.id}><button class={`cartao-ab${ok ? "" : " trancada"}${g.concluidaEm ? " feita" : ""}`} aria-disabled={!ok} onClick={() => ok && ir({ nome: "abertura", id: x.id })}>
          <MiniTabuleiro fen={x.fen} lado={lado} />
          <span><strong>{i + 1}. {x.nome}</strong>
            {ok ? <><small>{x.frase}</small><em class={g.concluidaEm ? "bom" : ""}>{g.concluidaEm ? "Concluída. Toque para rever" : comecou ? `Aula ${n - f.aula}/${n} · Memória ${n - f.memoria}/${n} · Puzzles ${f.tatica ? (g.melhor ? `${g.melhor}/${POR_RODADA}` : "a fazer") : "certo"}` : "Começar"}</em></>
              : <small>{liberada(perfil, trilha, i - 1) ? `Para liberar, falta em “${antes.nome}”: ${faltaPorExtenso(progresso(perfil, antes.id), antes.linhas)}.` : `Conclua “${antes.nome}” para liberar.`}</small>}</span>
          <i class="estado">{g.concluidaEm ? <Icone n="certo" /> : ok ? <Icone n="avancar" /> : <Icone n="cadeado" />}</i></button></li>;
      })}</ol>
    </div>
  </main>;
}

export function DetalheAbertura({ id }: { id: string }) {
  const d = useAbertura(id), perfil = perfilAtual.value!, [certeza, setCerteza] = useState(false);
  if (d === null) return <Falhou volta={() => ir({ nome: "aberturas" })} />;
  if (!d) return <main class="tela" />;
  const { a, item, trilha, i, proxima } = d, g = progresso(perfil, id), f = falta(g, item.linhas), n = item.linhas.length, semAula = f.aula > 0 && !g.concluidaEm;
  if (!liberada(perfil, trilha, i)) { ir({ nome: "aberturas", lado: a.lado }); return null; }
  const abrirLinha = (l: Linha) => { salvarPerfil(mudar(perfil, id, item.linhas, { aula: { linha: l.id, passo: l.desvio || 1 } })).catch(() => {}); ir({ nome: "aula", id }); };
  const etapas = [
    { nome: "aula" as const, icone: "livro", titulo: "Aula", texto: f.aula ? (g.aula ? "Continuar de onde parou" : "A ideia, a linha principal e as variações") : "Ver de novo", conta: `${n - f.aula}/${n}`, feita: !f.aula, trava: false },
    { nome: "memoria" as const, icone: "cabeca", titulo: "Memória", texto: semAula ? "Abre quando você terminar a aula" : f.memoria ? "Jogue cada linha sem dica" : "Treinar de novo", conta: `${n - f.memoria}/${n}`, feita: !f.memoria, trava: semAula },
    { nome: "tatica" as const, icone: "puzzle", titulo: "Puzzles táticos", texto: semAula ? "Abre quando você terminar a aula" : g.rodada ? `Rodada aberta: ${g.rodada.n} de ${POR_RODADA}` : f.tatica ? `Acerte ${MINIMO} de ${POR_RODADA} de primeira` : "Jogar outra rodada", conta: g.melhor ? `${g.melhor}/${POR_RODADA}` : "", feita: !f.tatica, trava: semAula },
  ];
  return <main class="tela"><Topo titulo={a.nome} voltar={() => ir({ nome: "aberturas", lado: a.lado })} />
    <div class="rola">
      <section class="capa-ab"><MiniTabuleiro fen={a.fen} lado={a.lado} /><div><strong>{item.frase}</strong><small>Você joga de {NOME_LADO[a.lado].toLowerCase()}</small><small class="lances-ab">{a.lances.replace(/\.(?=\S)/g, ". ")}</small></div></section>
      {g.concluidaEm && <p class="faixa-feita"><Icone n="certo" t={20} />Abertura concluída{proxima ? `. Próxima liberada: ${proxima.nome}` : ""}</p>}
      {etapas.map((e) => <button key={e.nome} class="linha etapa" disabled={e.trava} onClick={() => ir({ nome: e.nome, id })}><i class={e.feita ? "bom" : ""}><Icone n={e.trava ? "cadeado" : e.icone} /></i><span><strong>{e.titulo}</strong><small>{e.texto}</small></span><em class={e.feita ? "bom" : ""}>{e.conta}{e.feita && " ✓"}</em></button>)}
      <h2>Linhas da aula</h2>
      {a.linhas.map((l) => { const vista = g.vistas.includes(l.id); return <button key={l.id} class="linha" onClick={() => abrirLinha(l)}><span><strong>{l.nome}</strong><small>{legenda(l)}</small></span><em class={vista ? "bom" : ""}>{vista ? "Vista" : ""}</em></button>; })}
      <p class="miudo">As porcentagens da aula vêm de partidas rápidas do Lichess, de agosto a novembro de 2026, entre jogadores de até 1500 pontos lá. Isso equivale a mais ou menos 1200 no chess.com.</p>
      {g.concluidaEm && <button class="botao vazado" onClick={() => setCerteza(true)}><Icone n="repetir" t={20} />Refazer do começo</button>}
    </div>
    {certeza && <Folha titulo={`Refazer “${a.nome}”?`} aoFechar={() => setCerteza(false)}><p>Aula, memória e puzzles voltam ao começo. A abertura continua concluída, e o que você liberou continua liberado.</p>
      <button class="botao" onClick={() => { salvarPerfil(refazer(perfil, id, item.linhas)).catch(() => {}); setCerteza(false); }}>Refazer</button><button class="botao vazado" onClick={() => setCerteza(false)}>Cancelar</button></Folha>}
  </main>;
}
export const legenda = (l: Linha) => l.tipo === "principal" ? "Linha principal" : `${l.tipo === "erro" ? "Deslize" : "Resposta"}${l.freq && l.freq.pct >= 3 ? " comum" : ""} do adversário`;

/** "3. Bc4" e "3... Bc5" */
export const numerado = (k: number, san: string) => `${Math.floor(k / 2) + 1}.${k % 2 ? ".. " : " "}${sanPt(san)}`;
/** O lance sem abreviação, para quem ainda não lê notação. */
function porExtenso(fen: string, uci: string): string {
  const m = new Chess(fen).move(deUci(uci)), p = PECA[m.piece].nome, nome = p[0].toUpperCase() + p.slice(1);
  if (m.san.startsWith("O-O")) return `Roque: rei para ${m.to}, torre para ${m.to[0] === "g" ? "f" : "d"}${m.to[1]}`;
  return `${nome} de ${m.from} ${m.captured ? "captura em" : "para"} ${m.to}${m.san.includes("#") ? ", xeque-mate" : m.san.includes("+") ? ", xeque" : ""}`;
}
const posicoes = new Map<string, string[]>();
function fens(a: Abertura, l: Linha): string[] {
  const k = `${a.id}/${l.id}`, g = posicoes.get(k); if (g) return g;
  const c = new Chess(), r = [FEN_INICIAL]; for (const x of l.lances) { c.move(deUci(x.u)); r.push(c.fen()); } posicoes.set(k, r); return r;
}

const Palavras = () => <details class="cartao-simples"><summary>Palavras que aparecem na aula</summary><dl class="palavras">
  <div><dt>Letras dos lances</dt><dd>C é cavalo, B bispo, T torre, D dama e R rei. Sem letra, é peão. O “x” quer dizer captura, e o “+”, xeque.</dd></div>
  <div><dt>Centro</dt><dd>As casas d4, e4, d5 e e5. Peças no centro alcançam mais casas.</dd></div>
  <div><dt>Desenvolver</dt><dd>Tirar uma peça da casa inicial e colocá-la em jogo.</dd></div>
  <div><dt>Rocar</dt><dd>Mover rei e torre no mesmo lance: o rei fica protegido e a torre entra no jogo. O-O é o roque curto, e O-O-O, o longo.</dd></div>
  <div><dt>Peça presa</dt><dd>A que não pode sair porque há outra mais valiosa atrás dela, na mira do adversário.</dd></div>
  <div><dt>Recapturar</dt><dd>Capturar a peça que acabou de capturar uma sua.</dd></div>
</dl></details>;

export function Aula({ id }: { id: string }) {
  const d = useAbertura(id), g = progresso(perfilAtual.value!, id);
  if (d === null) return <Falhou volta={() => ir({ nome: "abertura", id })} />;
  if (!d) return <main class="tela" />;
  const { a, item } = d, gravar = (m: Parameters<typeof mudar>[3]) => salvarPerfil(mudar(perfilAtual.value!, id, item.linhas, m)).catch(() => {}), sair = () => ir({ nome: "abertura", id });
  const li = g.aula ? Math.max(0, a.linhas.findIndex((l) => l.id === g.aula!.linha)) : -1;
  if (li < 0) return <main class="tela"><Topo titulo={a.nome} voltar={sair} />
    <div class="rola resumo-ab"><section class="capa-ab"><MiniTabuleiro fen={a.fen} lado={a.lado} /><div><strong>A ideia</strong><p>{a.resumo.ideia}</p></div></section>
      <section><h2><img src={urlPeca("k", "w")} alt="" />Plano das brancas</h2><p>{a.resumo.brancas}</p></section>
      <section><h2><img src={urlPeca("k", "b")} alt="" />Plano das pretas</h2><p>{a.resumo.pretas}</p></section>
      <section><h2>Combina com você?</h2><p>{a.resumo.combina}</p></section><Palavras /></div>
    <div class="rodape"><button class="botao grande" onClick={() => { tocar("lance"); gravar({ aula: { linha: a.linhas[0].id, passo: 1 } }); }}>Ver a linha principal</button></div></main>;

  const l = a.linhas[li], passo = Math.min(Math.max(g.aula!.passo, l.desvio || 1), l.lances.length), fs = fens(a, l), fen = fs[passo], x = l.lances[passo - 1], desvio = li > 0 && passo === l.desvio, fim = passo === l.lances.length;
  const origem = l.de ? a.linhas.find((o) => o.id === l.de)! : null, doOutro = desvio ? origem!.lances[l.desvio] : null, novo = l.lances[l.desvio];
  const vai = (linha: Linha, p: number) => { const chegou = p === linha.lances.length && !g.vistas.includes(linha.id); gravar({ aula: { linha: linha.id, passo: p }, ...(chegou && { vistas: [...g.vistas, linha.id] }) }); };
  const avancar = () => {
    if (!fim) { tocar(somDoLance(l.lances[passo].s)); return vai(l, passo + 1); }
    const prox = a.linhas[li + 1]; if (prox) return vai(prox, prox.desvio);
    gravar({ aula: null }); sair();
  };
  const voltar = () => { if (passo > (l.desvio || 1)) return vai(l, passo - 1); if (li === 0) return gravar({ aula: null }); vai(a.linhas[li - 1], a.linhas[li - 1].lances.length); };
  const setas: Seta[] = desvio ? [{ de: doOutro!.u.slice(0, 2), para: doOutro!.u.slice(2, 4), cor: "#8fa3ab" }, { de: novo.u.slice(0, 2), para: novo.u.slice(2, 4), cor: "#ff7a59" }] : (x.setas ?? []).map(([de, para]) => ({ de, para, cor: "#ff7a59" }));
  return <main class="tela jogo aula"><Topo titulo={a.nome} voltar={sair}><BotaoSom /></Topo>
    <div class="faixa-linha"><span><b>{l.nome}</b><small>{legenda(l)}</small></span><small>Linha {li + 1} de {a.linhas.length}</small><progress max={l.lances.length - l.desvio} value={passo - l.desvio} /></div>
    <section class="comentario" aria-live="polite">{desvio ? <>
      <p class="troca"><strong>{numerado(l.desvio, novo.s)}</strong><small>em vez de {numerado(l.desvio, doOutro!.s)}{l.freq && ` · ${l.freq.pct < 1 ? "menos de 1" : l.freq.pct}% das partidas`}</small></p>
      <p>{l.muda}</p></>
      : <><p class="troca"><strong>{numerado(passo - 1, x.s)}</strong><small>{porExtenso(fs[passo - 1], x.u)}</small></p><p>{x.c}</p></>}</section>
    <Tabuleiro key={l.id} fen={fen} orientacao={a.lado} ultimo={x ? [x.u.slice(0, 2), x.u.slice(2, 4)] : null} xeque={reiDe(fen)} setas={setas} casas={desvio ? [] : x.casas} />
    <nav class="acoes largas"><button onClick={voltar}><Icone n="voltar" />Voltar</button>
      <button class="destaque" onClick={avancar}>{!fim ? "Avançar" : a.linhas[li + 1] ? "Próxima linha" : "Terminar a aula"}<Icone n={!fim || a.linhas[li + 1] ? "avancar" : "certo"} /></button></nav>
  </main>;
}

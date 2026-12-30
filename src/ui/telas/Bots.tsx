import { useEffect, useState } from "preact/hooks";
import { secoes } from "../../bots/categorias.ts";
import { placar, type Quem, ultimoAdversario } from "../../bots/historico.ts";
import { perfilGenerico } from "../../bots/registro.ts";
import type { PerfilBot } from "../../bots/tipos.ts";
import { listar } from "../../dados/banco.ts";
import { novaPartida } from "../../nucleo/partida.ts";
import type { Cor, EstadoPartida } from "../../nucleo/tipos.ts";
import { EscolherRitmo, Topo } from "../comum.tsx";
import { config, configurar, emAndamento, ir, perfilAtual, perfis, todosOsBots } from "../estado.ts";
import { Icone } from "../icones.tsx";
import { urlPeca } from "../pecas.ts";
import { useComecar } from "./Preparar.tsx";

const Rosto = ({ b }: { b: PerfilBot }) => b.foto ? <img class="rosto" src={`./${b.foto}`} alt="" draggable={false} /> : <img class="rosto peca-bot" src={urlPeca(b.tipo === "generico" && b.niveis ? "n" : "k", "w")} alt="" draggable={false} />;
const Etiqueta = ({ b }: { b: PerfilBot }) => { const t = b.etiqueta ?? (b.status === "em treino" ? "Em treino" : null); return t ? <span class="etiqueta">{t}</span> : null; };
const ratingDe = (b: PerfilBot) => b.niveis ? `${b.niveis[0]} a ${b.niveis[1]}` : String(b.rating);
const nivel = (r: number) => r < 500 ? "Aprendendo as regras" : r < 800 ? "Iniciante" : r < 1200 ? "Casual" : r < 1600 ? "Jogador de clube" : r < 2000 ? "Clube forte" : r < 2300 ? "Especialista" : "Mestre";
const eu = (): Quem => ({ id: perfilAtual.value!.id, nome: perfilAtual.value!.nome, unico: perfis.value.length === 1 });

function usePartidas() {
  const [ps, setPs] = useState<EstadoPartida[] | null>(null);
  useEffect(() => { listar<EstadoPartida>("partidas").then(setPs, () => setPs([])); }, []);
  return ps;
}
/** `nivelBot` só conta para o bot em que se escolhe o rating. */
function contra(b: PerfilBot, nivelBot: number): EstadoPartida {
  const c = config.value, humano: Cor = c.cor === "sorteio" ? (Math.random() < 0.5 ? "w" : "b") : c.cor, x = b.niveis ? perfilGenerico(nivelBot) : b;
  const voce = { nome: perfilAtual.value?.nome ?? "Você", rating: perfilAtual.value?.rating }, ele = { nome: x.nome, rating: x.rating, bot: x.id };
  return novaPartida({ modo: "bot", w: humano === "w" ? voce : ele, b: humano === "w" ? ele : voce, ritmo: c.ritmo, humano, perfil: perfilAtual.value?.id });
}

export function NovoBot() {
  const ps = usePartidas(), bots = todosOsBots(), { comecar, folha } = useComecar(), aberta = emAndamento.value;
  const ultimo = ps && ultimoAdversario(aberta ? [...ps, aberta] : ps, eu(), (id) => bots.some((b) => b.id === id)), u = ultimo && bots.find((b) => b.id === ultimo.id)!;
  const nivelU = ultimo?.rating ?? config.value.nivelBot, abrir = (b: PerfilBot) => ir({ nome: "bot", id: b.id });
  // Espera o histórico para o atalho não empurrar a lista debaixo do dedo.
  return <main class="tela lista-bots"><Topo titulo="Contra o bot" voltar={() => ir({ nome: "inicio" })} />
    {ps && <div class="rola">
      {u && <section class="ultimo-bot" aria-label="Último adversário"><button onClick={() => { if (u.niveis) configurar({ nivelBot: nivelU }); abrir(u); }}><Rosto b={u} /><span><small>Último adversário</small><strong>{u.nome} <em>{u.niveis ? nivelU : u.rating}</em></strong></span></button>
        <button class="botao curto" onClick={() => comecar(contra(u, nivelU))}>Jogar de novo</button></section>}
      {secoes(bots).map((s) => <section class="secao-bots" key={s.id} aria-label={s.titulo}><h2>{s.titulo}</h2><p>{s.descricao}</p>
        <div class="grade-bots">{s.bots.map((b) => <button key={b.id} class="cartao-bot" onClick={() => abrir(b)}><Rosto b={b} /><strong>{b.nome}</strong><small>{ratingDe(b)}</small><Etiqueta b={b} /></button>)}</div></section>)}
    </div>}{folha}</main>;
}

/** O que ainda falta escolher para um bot em treino sem descrição. */
const falta = (b: PerfilBot) => { const v = ["descrição", ...(b.falas ? [] : ["falas"]), ...(b.foto ? [] : ["foto"])], t = v.length > 1 ? `${v.slice(0, -1).join(", ")} e ${v.at(-1)}` : v[0]; return `${t[0].toUpperCase()}${t.slice(1)} ainda a definir.`; };

const texto = (b: PerfilBot) => b.descricao ?? (b.status === "em treino" ? falta(b) : b.origem === "app" ? null : "Bot importado");

export function EscolhaDoBot({ id }: { id: string }) {
  const c = config.value, ps = usePartidas(), { comecar, folha } = useComecar(), b = todosOsBots().find((x) => x.id === id)!, r = ps && placar(ps, id, eu()), jogou = r && r.vitorias + r.empates + r.derrotas;
  const [min, max] = b.niveis ?? [0, 0], mudar = (n: number) => configurar({ nivelBot: Math.min(max, Math.max(min, n)) });
  return <main class="tela"><Topo titulo={b.nome} voltar={() => ir({ nome: "novo-bot" })} />
    <div class="rola">
      <div class="capa-bot"><Rosto b={b} /><div><strong>{b.nome} {!b.niveis && <em>{b.rating}</em>}</strong>{texto(b) && <p>{texto(b)}</p>}<Etiqueta b={b} /></div></div>
      {b.niveis && <section class="nivel"><output>{c.nivelBot}</output><span>{nivel(c.nivelBot)}</span>
        <div class="ajuste"><button aria-label="Mais fácil" onClick={() => mudar(c.nivelBot - 50)}>−</button>
          <input type="range" aria-label="Rating do bot" min={min} max={max} step={50} value={c.nivelBot} onInput={(e) => mudar(Number(e.currentTarget.value))} />
          <button aria-label="Mais difícil" onClick={() => mudar(c.nivelBot + 50)}>+</button></div>
        <small>Escala aproximada do chess.com</small></section>}
      <h2>Seu histórico contra ele</h2>
      {r && (jogou ? <div class="placar"><span><b class="bom">{r.vitorias}</b>{r.vitorias === 1 ? "vitória" : "vitórias"}</span><span><b>{r.empates}</b>{r.empates === 1 ? "empate" : "empates"}</span><span><b class="ruim">{r.derrotas}</b>{r.derrotas === 1 ? "derrota" : "derrotas"}</span></div> : <p class="miudo">Vocês ainda não terminaram nenhuma partida.</p>)}
      <h2>Tempo</h2><EscolherRitmo valor={c.ritmo} aoMudar={(ritmo) => configurar({ ritmo })} />
      <h2>Suas peças</h2><div class="opcoes-grade tres cores">
        {(["w", "sorteio", "b"] as const).map((x) => <button key={x} class={c.cor === x ? "ligado" : ""} onClick={() => configurar({ cor: x })}>
          <span>{x !== "b" && <img src={urlPeca("k", "w")} alt="" />}{x !== "w" && <img src={urlPeca("k", "b")} alt="" />}</span>{x === "w" ? "Brancas" : x === "b" ? "Pretas" : "Sorteio"}</button>)}</div>
      {b.versoes && <button class="botao secundario" onClick={() => ir({ nome: "perfil-bot", id })}><Icone n="repetir" />Versões e atualização</button>}
    </div>
    <div class="rodape"><button class="botao grande" onClick={() => comecar(contra(b, c.nivelBot))}>Jogar</button></div>{folha}</main>;
}

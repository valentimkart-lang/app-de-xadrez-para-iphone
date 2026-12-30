import { useEffect, useRef, useState } from "preact/hooks";
import { Chess } from "chess.js";
import type { Medida } from "../../bots/pessoal/aprender.ts";
import { analisarNovas, aprendizadoDe, atualizarBot, LOTE, type Resultado, usarVersao, type VersaoLocal, versoesLocais } from "../../bots/pessoal/noAparelho.ts";
import { type Achadas, aberturaDe, buscarNovas, enderecoDoArquivo, lerArquivo, NaoEhEle, resultadoDe, separarNovas } from "../../bots/pessoal/novas.ts";
import { corDe, type PartidaCrua } from "../../bots/pessoal/partidas.ts";
import type { VersaoBot } from "../../bots/tipos.ts";
import { maia, motores, stockfish } from "../../motores/navegador.ts";
import { CASA } from "../../dados/casa.ts";
import { sanPt } from "../../nucleo/notacao.ts";
import { Topo } from "../comum.tsx";
import { avisar, botsProntos, ir, versoesEmUso } from "../estado.ts";

type Passo = { nome: "parado" } | { nome: "buscando" } | { nome: "lista"; a: Achadas } | { nome: "analisando"; feitos: number; total: number } | { nome: "provando" } | { nome: "pronto"; r: Resultado; xs: PartidaCrua[]; resta: number } | { nome: "erro"; texto: string; arquivo: boolean };
/** Cada bot lembra o próprio usuário. Antes só existia um, o do Valentim. */
const chaveNome = (id: string) => id === "valentim" ? `${CASA}.chesscom` : `${CASA}.chesscom.${id}`;
const quando = (t: number) => new Date(t * 1000).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const n1 = (x: number) => x.toFixed(1).replace(".", ","), pc = (x: number) => `${n1(100 * x)}%`, plural = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
const ritmoDe = (x: PartidaCrua) => { const [b, i = "0"] = x.time_control.split("+"); return `${{ bullet: "Bullet", blitz: "Blitz" }[x.time_class] ?? "Rapid"} ${Number(b) / 60}+${i}`; };

function lanceEscrito(fen: string, uci: string) { const c = new Chess(fen), m = c.move(uci), [, vez, , , , n] = fen.split(" "); return `${n}${vez === "w" ? "." : "..."} ${sanPt(m.san)}`; }

function Tabela({ nome, antes, depois, trocou }: { nome: string; antes: Medida; depois: Medida; trocou: boolean }) {
  const l: [string, string, string, string][] = [
    ["Lances iguais", "", pc(antes.igual), pc(depois.igual)], ["Chance perdida por lance", pc(antes.perda[0]), pc(antes.perda[1]), pc(depois.perda[1])],
    ["Erros graves", pc(antes.graves[0]), pc(antes.graves[1]), pc(depois.graves[1])], ["Tempo por lance", `${n1(antes.tempo[0])} s`, `${n1(antes.tempo[1])} s`, `${n1(depois.tempo[1])} s`], ["Erro ao prever o tempo", "", `${n1(antes.erroTempo)} s`, `${n1(depois.erroTempo)} s`]];
  return <table class="resumo comparar"><thead><tr><th /><th>{nome}</th><th>Bot antes</th><th>{trocou ? "Bot agora" : "Bot testado"}</th></tr></thead><tbody>{l.map((x) => <tr key={x[0]}>{x.map((v, i) => <td key={i}>{v || (i ? "–" : "")}</td>)}</tr>)}</tbody></table>;
}

export function PerfilDoBot({ id }: { id: string }) {
  const b = botsProntos().find((x) => x.id === id)!, emUso = versoesEmUso.value[id]?.versao ?? b.versoes![0].id;
  const [locais, setLocais] = useState<VersaoLocal[]>([]), [passo, setPasso] = useState<Passo>({ nome: "parado" }), [usuario, setUsuario] = useState(() => { try { return localStorage.getItem(chaveNome(id)) ?? ""; } catch { return ""; } });
  const [link, setLink] = useState(""), corta = useRef<AbortController | null>(null), arquivo = useRef<HTMLInputElement>(null);
  useEffect(() => { versoesLocais(b).then(setLocais, () => {}); return () => { corta.current?.abort(); }; }, []);
  const trocar = async (v: VersaoBot | VersaoLocal) => {
    try { const u = await usarVersao(b, v), { [id]: _, ...resto } = versoesEmUso.value; versoesEmUso.value = u ? { ...resto, [id]: u } : resto; avisar(`${v.nome} em uso`); } catch (e) { avisar((e as Error).message); }
  };
  const errou = (e: unknown, deArquivo = false) => { if (e instanceof NaoEhEle) return setPasso({ nome: "erro", arquivo: true, texto: `${e.message} Confira se o usuário é o de ${b.nome}${deArquivo ? " e escolha também o arquivo do mês anterior" : ""}.` }); setPasso({ nome: "erro", texto: (e as Error).message, arquivo: true }); };
  const nome = usuario.trim();
  const buscar = async () => {
    setPasso({ nome: "buscando" });
    try { const { visto } = await aprendizadoDe(b); setLink(enderecoDoArquivo(nome, Math.floor(Date.now() / 1000))); const a = await buscarNovas(nome, visto, undefined, b.ritmos); try { localStorage.setItem(chaveNome(id), nome); } catch { /* só não lembra o nome */ } setPasso({ nome: "lista", a }); } catch (e) { errou(e); }
  };
  const abrirArquivos = async (fs: File[]) => {
    if (!fs.length) return; setPasso({ nome: "buscando" });
    try { const { visto } = await aprendizadoDe(b), xs = (await Promise.all(fs.map(async (f) => lerArquivo(await f.text())))).flat(); setPasso({ nome: "lista", a: separarNovas(xs, nome, visto, b.ritmos) }); } catch (e) { errou(e, true); }
  };
  const analisar = async (todas: PartidaCrua[]) => {
    const xs = todas.slice(0, LOTE), c = (corta.current = new AbortController()); let trava: { release(): Promise<void> } | undefined;
    setPasso({ nome: "analisando", feitos: 0, total: 1 });
    try {
      trava = await (navigator as { wakeLock?: { request(t: string): Promise<typeof trava> } }).wakeLock?.request("screen").catch(() => undefined);
      const prontas = await analisarNovas(b, xs, nome, motores, (feitos, total) => setPasso({ nome: "analisando", feitos, total }), c.signal);
      setPasso({ nome: "provando" }); const r = await atualizarBot(b, xs, prontas);
      const v = await versoesLocais(b); setLocais(v); if (r.muda !== "nada") versoesEmUso.value = { ...versoesEmUso.value, [id]: { id: `uso:${id}`, versao: v[0].id, jogador: r.jogador } };
      setPasso({ nome: "pronto", r, xs, resta: todas.length - xs.length });
    } catch (e) { if (c.signal.aborted) setPasso({ nome: "parado" }); else setPasso({ nome: "erro", texto: `A análise parou: ${(e as Error).message}. O que já foi analisado está guardado.`, arquivo: false }); }
    finally { trava?.release().catch(() => {}); maia.liberar(); stockfish.liberar(); }
  };
  const ocupado = passo.nome === "analisando" || passo.nome === "provando", f = b.modelo!.feitoCom, ritmos = (b.ritmos ?? ["rapid"]).map((r) => (Number(r) ? `de ${Number(r) / 60} minutos` : r)).join(" e ");
  const rival = (xs: PartidaCrua[], url: string) => { const x = xs.find((y) => y.url === url)!; return corDe(x, nome) === "w" ? x.black.username : x.white.username; };
  return <main class="tela perfil-bot"><Topo titulo={b.nome} voltar={() => ir({ nome: "bot", id })} />
    <div class="rola">
      <div class="capa-bot">{b.foto && <img src={`./${b.foto}`} alt={b.nome} />}<div><strong>{b.nome} <em>{b.rating}</em></strong>{b.descricao && <p>{b.descricao}</p>}{f && <small>Lances aprendidos em {f.partidas} partidas {ritmos}</small>}</div></div>

      <h2>Atualizar com partidas novas</h2>
      {passo.nome === "parado" || passo.nome === "erro" || passo.nome === "buscando" ? <>
        {passo.nome === "erro" && <p class="nota-bot ruim" role="alert">{passo.texto}</p>}
        <p class="miudo">O app busca as partidas {ritmos} que {b.nome} jogou depois da última que o bot conhece, analisa e só troca o bot se o resultado for melhor. Vale só neste iPhone.</p>
        <label class="campo"><input value={usuario} placeholder={`Usuário de ${b.nome} no chess.com`} aria-label="Usuário no chess.com" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck={false} enterKeyHint="done" onInput={(e) => setUsuario(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
        <button class="botao" disabled={!nome || passo.nome === "buscando"} onClick={buscar}>{passo.nome === "buscando" ? "Buscando partidas…" : "Atualizar com partidas novas"}</button>
        {passo.nome === "erro" && passo.arquivo && <div class="cartao-texto"><strong>Usar um arquivo</strong><p>Baixe o arquivo do mês no chess.com e escolha aqui. Se a última atualização foi em outro mês, escolha os arquivos dos dois.</p>
          {link && <a class="botao secundario" href={link} target="_blank" rel="noreferrer">Baixar o arquivo deste mês</a>}
          <button class="botao secundario" disabled={!nome} onClick={() => arquivo.current!.click()}>Escolher arquivo</button><input ref={arquivo} type="file" hidden multiple onChange={(e) => { abrirArquivos([...(e.currentTarget.files ?? [])]); e.currentTarget.value = ""; }} /></div>}
      </> : null}

      {passo.nome === "lista" && (() => { const { novas, fora } = passo.a, foraTexto = fora ? ` ${plural(fora, "partida de outro ritmo ficou", "partidas de outros ritmos ficaram")} de fora.` : ""; return <>
        <p class="nota-bot">{novas.length ? `${plural(novas.length, "partida nova", "partidas novas")}, sem contar as que o bot já usou.` : `Nenhuma partida ${ritmos.replaceAll(" e ", " ou ")} nova. O chess.com pode demorar um pouco para mostrar as mais recentes.`}{foraTexto}</p>
        <div class="novas">{[...novas].reverse().map((x) => { const r = resultadoDe(x, nome); return <div class="linha" key={x.url}><span><strong>{rival([x], x.url)}</strong><small>{quando(x.end_time)}, {ritmoDe(x)}, {corDe(x, nome) === "w" ? "brancas" : "pretas"}, {aberturaDe(x)}</small></span><em class={r.tom}>{r.texto}</em></div>; })}</div>
        {novas.length > LOTE && <p class="miudo">São muitas de uma vez. O app analisa as {LOTE} mais antigas agora e o resto quando você tocar de novo.</p>}
        {novas.length > 0 && <button class="botao" onClick={() => analisar(novas)}>Analisar {plural(Math.min(LOTE, novas.length), "partida", "partidas")}</button>}
        <button class="botao vazado" onClick={() => setPasso({ nome: "parado" })}>Voltar</button></>; })()}

      {passo.nome === "analisando" && <><p class="nota-bot">Analisando: {passo.feitos} de {passo.total} lances</p><progress class="andamento" max={passo.total} value={passo.feitos} /><p class="miudo">Deixe o app aberto. Se ele fechar, toque em atualizar de novo e a análise continua da última partida pronta.</p><button class="botao secundario" onClick={() => corta.current?.abort()}>Parar</button></>}
      {passo.nome === "provando" && <p class="nota-bot">Comparando a versão nova com a atual…</p>}

      {passo.nome === "pronto" && <>
        <p class={`nota-bot${passo.r.muda === "nada" ? "" : " bom"}`} role="status">{passo.r.muda === "tudo" ? "O bot foi atualizado." : passo.r.muda === "ritmo" ? "O bot foi atualizado no tempo por lance e nas desistências. Os lances ficaram como estavam." : "O bot não mudou."} {passo.r.muda === "tudo" ? "" : `Motivo: ${passo.r.motivo}.`}</p>
        <p class="miudo">{plural(passo.r.usadas, "partida entrou", "partidas entraram")} no aprendizado e {plural(passo.r.reservadas, "ficou reservada", "ficaram reservadas")} para a prova. Nada se perde: na próxima vez, elas continuam contando.</p>
        {passo.r.antes.lances > 0 && <><Tabela nome={b.nome} antes={passo.r.antes} depois={passo.r.depois} trocou={passo.r.muda !== "nada"} /><p class="miudo">Medido em {plural(passo.r.antes.partidas, "partida reservada", "partidas reservadas")}.</p></>}
        {passo.r.diferencas.length > 0 && <><h2>Onde o bot anterior jogaria diferente</h2>{passo.r.diferencas.map((d) => <div class="linha" key={d.jogo + d.fen}><span><strong>{lanceEscrito(d.fen, d.lance)}</strong><small>Contra {rival(passo.xs, d.jogo)}. O bot preferia {lanceEscrito(d.fen, d.prefere).replace(/^\S+ /, "")}{d.perda > 0.1 ? "; foi um erro" : ""}.</small></span></div>)}</>}
        <button class="botao" onClick={() => (passo.resta ? buscar() : setPasso({ nome: "parado" }))}>{passo.resta ? `Continuar com mais ${plural(passo.resta, "partida", "partidas")}` : "Concluir"}</button></>}

      <h2>Versões</h2>
      <div class="bots" role="radiogroup" aria-label="Versão do bot">{[...locais, ...b.versoes!].map((v) => <button key={v.id} role="radio" aria-checked={v.id === emUso} disabled={ocupado} class={`linha${v.id === emUso ? " ligado" : ""}`} onClick={() => v.id !== emUso && trocar(v)}><span><strong>{v.nome}</strong><small>{v.nota}</small></span></button>)}</div>
    </div></main>;
}

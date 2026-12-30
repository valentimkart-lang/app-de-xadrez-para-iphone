# Como adicionar um bot

Um bot é um `PerfilBot` (`src/bots/tipos.ts`): nome, rating, repertório de aberturas e estilo. O app lista os bots que vêm com ele e todo perfil guardado em `bots` no banco local, na tela "Contra o bot".

## Categoria e status

A tela não conhece nenhum bot pelo nome. Ela lê dois campos do perfil:

- `categoria`: a seção em que o bot aparece. As seções, com título, descrição e ordem, ficam em `src/bots/categorias.json`. Para criar uma, acrescente uma entrada. Para mover um bot, troque o campo.
- `status`: `"publicado"` ou `"em treino"`. Bot em treino só aparece na versão de teste do app, com etiqueta.

Seção sem bot visível some da tela. Bot sem categoria, como o importado de uma cópia, vai para "Importados". Dentro da seção, a ordem é o rating.

## Importar de PGN ou do chess.com

```ts
import { importarChessCom, importarPgn } from "./src/bots/importar.ts";
import { guardar } from "./src/dados/banco.ts";

const { perfil } = importarPgn(textoDosPgns, { jogador: "nome-nas-partidas", nome: "Nome no app" });
// ou: const { perfil } = await importarChessCom("usuario", { meses: 6 });
await guardar("bots", perfil);
```

Um perfil importado assim joga as aberturas da pessoa e segue pelo motor genérico no rating dela. Para imitar também erros, estilo e tempo, use o tipo `pessoal`, descrito abaixo.

Para outro jeito de jogar, implemente `Bot` e registre uma fábrica em `src/bots/registro.ts`. O perfil escolhe a fábrica pelo campo `tipo`.

## Bot que joga como uma pessoa (tipo `pessoal`)

São o Valentim e o Corradini. Cada um tem três arquivos em `src/bots/perfis/`:

- `<id>.json`: nome, rating, categoria, status, etiqueta, descrição, foto e falas. Escrito à mão.
- `<id>.modelo.json`: aberturas, pesos e tempos. Gerado pelo treino, sem nome de usuário e sem as partidas.
- `<id>.versoes.json`: versões guardadas. As antigas ficam em `public/bots/` e podem ser ligadas de novo no perfil do bot.

`public/bots/<id>-aprendizado.json` guarda o resumo do treino (sem partidas nem nomes), para o app somar partidas novas.

### Trocar foto, descrição ou etiqueta

```sh
node scripts/trocar-foto.ts corradini caminho/da/foto.jpg
bash scripts/publicar.sh
```

O script só reduz o arquivo para caber em 384 pontos, sem cortar nem mudar cores, e atualiza o perfil. Para a descrição, acrescente `"descricao": "texto"` em `<id>.json`; sem o campo, o espaço não aparece. A etiqueta, como "Em teste", é o campo `etiqueta`: apague a linha para tirar.

### Refazer com partidas novas

```sh
bash scripts/pessoal/atualizar.sh <id> <usuario-do-chess.com>
bash scripts/publicar.sh
```

O primeiro comando baixa as rapid novas, reserva uma em cada três para a prova, analisa, treina com todo o histórico e compara com a versão do app. A troca segue `escolher`, em `src/bots/pessoal/aprender.ts`:

- os lances só trocam se a versão nova prever melhor os da pessoa, com folga maior que a margem de sorte, sem perder lances iguais nem se afastar da qualidade dela;
- o tempo por lance e as desistências são julgados à parte e podem trocar sozinhos;
- a versão que sai do app fica guardada.

As partidas e o nome de usuário ficam em `.bots-cache/`, fora do git. Do zero, a análise leva uns 20 minutos em 4 núcleos. No fim, o bot joga contra o genérico de mesmo rating e deve ficar perto de 50%.

Os ajustes do sorteio estão em `RECEITA` e foram escolhidos por validação cruzada (`scripts/pessoal/validar.ts`), sem olhar a prova.

### No iPhone

O botão "Atualizar com partidas novas", no perfil do bot, repete o processo no aparelho (`noAparelho.ts`): busca, análise, soma ao que já foi aprendido, prova e troca. Ele soma as partidas novas em vez de treinar do zero, vale só naquele aparelho e exige que a última partida conhecida esteja na conta informada. Com menos de 6 partidas reservadas, guarda o aprendizado e não troca nada.

Como funciona: a Maia-3 dá a chance de cada lance para gente daquele nível, o Stockfish mede quanto cada lance custa, e uma regressão treinada com as partidas da pessoa corrige o sorteio com uns 60 traços (erro por fase, trocas, ataque ao rei, roque, tipo de peça). Nas posições que ela já jogou, a frequência real pesa mais.

### Outra pessoa, do zero

O bot nasce em `.em-treino/`, fora do git, e só entra no app publicado depois de aprovado.

1. Crie `.em-treino/<id>.json` com `id`, `nome`, `rating`, `categoria`, `status: "em treino"` e `ritmos`, os ritmos que servem para aprender: um tipo (`"rapid"`) ou um tempo exato em segundos (`"300"`).
2. `node scripts/pessoal/baixar.ts <id> <usuario>` baixa as partidas e reserva 20% para o teste final.
3. `node scripts/pessoal/nivel.ts` escolhe o nível da Maia mais parecido com a pessoa, `avaliar.ts` analisa os lances e `resumo.ts` descreve como ela joga.
4. Ajuste a receita em rodadas com `validar.ts` (compara receitas) e `desvios.ts` (mostra onde o bot ainda se afasta). Os dois só usam as partidas de treino. Grave a escolhida em `.bots-cache/<id>/receita.json`.
5. `treinar.ts <id>` e `provar.ts <id> aplicar` gravam o modelo em `.em-treino/`.
6. `comparar.ts <id>` é o teste final, com as partidas reservadas, contra o genérico de mesmo rating e os outros bots de pessoas. Rode uma vez: ajustar depois de ver o resultado estraga o teste.

A receita aceita, além dos campos de `RECEITA`: `marcas`, traços que o sorteio não pode exagerar (capturas, xeques, roque), e `passo`, como a pessoa reage ao relógio.

O uso de cada script está na primeira linha do arquivo.

### Versão de teste

`bash scripts/publicar-teste.sh` publica o app com os bots de `.em-treino/` na pasta `teste/` do site. Ela tem nome, ícone e dados próprios, e a versão oficial não muda. O link é o do site com `teste/?baixar=1`; o final evita que a versão oficial já instalada abra no lugar. Fica pública para quem tiver o link. Antes de publicar, rode `node testes/e2e/teste.cjs` com `COR=w` e `COR=b`.

`scripts/publicar.sh` mantém a pasta `teste/` e para se achar um bot em treino na versão oficial.

### Publicar um bot aprovado

Mova `<id>.json`, `<id>.modelo.json` e `<id>.versoes.json` para `src/bots/perfis/`, o aprendizado e a foto para `public/bots/`, troque o status para `"publicado"` e acrescente o bot em `src/bots/doApp.ts`. Depois rode `pessoal.cjs`, com `COR=w` e `COR=b`, e `falas.cjs`, os dois com `BOT=<id>`. As falas saem no máximo uma vez a cada 8 lances e uma vez por momento em cada partida (`src/bots/falas.ts`).

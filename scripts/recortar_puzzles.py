"""Recorta a base de puzzles do Lichess (CC0) para caber no celular.

Uso: python3 scripts/recortar_puzzles.py lichess_db_puzzle.csv.zst public/dados/puzzles.txt
Cada linha da saída: id|fen|lances|rating|temas
"""
import csv, io, random, sys
import zstandard

POR_FAIXA, LARGURA, MIN, MAX = 480, 100, 300, 2900
TEMAS_FORA = {"veryLong"}
random.seed(2026)

def aceita(l):
    return int(l["Popularity"]) >= 88 and int(l["NbPlays"]) >= 800 and int(l["RatingDeviation"]) <= 85 \
        and not TEMAS_FORA & set(l["Themes"].split())

def frouxa(l):  # os extremos têm poucos puzzles; aceita com critério menor
    return int(l["Popularity"]) >= 75 and int(l["NbPlays"]) >= 100 and int(l["RatingDeviation"]) <= 110

faixas, reserva, vistos = {}, {}, {}
with open(sys.argv[1], "rb") as f:
    texto = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
    for l in csv.DictReader(texto):
        r = int(l["Rating"])
        if not MIN <= r < MAX:
            continue
        b = (r - MIN) // LARGURA
        destino = faixas if aceita(l) else reserva if frouxa(l) else None
        if destino is None:
            continue
        lista, chave = destino.setdefault(b, []), (destino is faixas, b)
        vistos[chave] = n = vistos.get(chave, 0) + 1
        item = (l["PuzzleId"], l["FEN"], l["Moves"], r, l["Themes"])
        if len(lista) < POR_FAIXA:       # amostragem por reservatório: uniforme em toda a base
            lista.append(item)
        elif (k := random.randrange(n)) < POR_FAIXA:
            lista[k] = item
saida = []
for b in range((MAX - MIN) // LARGURA):
    bons = faixas.get(b, [])
    bons = bons + reserva.get(b, [])[: POR_FAIXA - len(bons)]
    print(MIN + b * LARGURA, len(bons), "sendo", len(faixas.get(b, [])), "no critério principal")
    saida += bons
saida.sort(key=lambda p: p[3])
with open(sys.argv[2], "w") as f:
    f.write("\n".join("|".join(map(str, p)) for p in saida))
print(len(saida), "puzzles")

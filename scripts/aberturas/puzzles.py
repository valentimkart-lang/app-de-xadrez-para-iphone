"""Separa os puzzles táticos de cada abertura, pela etiqueta de abertura do Lichess (CC0).

Uso: python3 puzzles.py .aberturas-cache/puzzles.csv.zst .aberturas-cache [id ...]
Só entram puzzles resolvidos pelo lado estudado, até o lance 16, com nota boa dos jogadores. Nada é completado com outra abertura.
Depois: node scripts/aberturas/puzzles.ts <id ...>, que confere cada um e marca os outros lances bons.
"""
import io, random, re, sys
import zstandard

ETIQUETAS = {
    "italiana": ("w", r"^Italian_Game"), "londres": ("w", r"London_System|Accelerated_London"), "quatro-cavalos": ("w", r"^(Four_Knights_Game|Three_Knights_Opening)"),
    "bispo": ("w", r"^Bishops_Opening"), "gambito-da-dama": ("w", r"^(Queens_Gambit|Slav_Defense|Semi-Slav_Defense)"),
    "escandinava": ("b", r"^Scandinavian_Defense"), "philidor": ("b", r"^Philidor_Defense"), "caro-kann": ("b", r"^Caro-Kann_Defense"),
    "francesa": ("b", r"^French_Defense"), "siciliana": ("b", r"^Sicilian_Defense"),
}
# Começa fácil: dez faixas de rating de puzzle do Lichess, uma por puzzle da rodada.
FAIXAS = [(400, 550), (550, 650), (650, 750), (750, 850), (850, 950), (950, 1050), (1050, 1150), (1150, 1250), (1250, 1350), (1350, 1450)]
POR_FAIXA, LANCE_MAX = 10, 16
random.seed(1200)
querem = sys.argv[3:] or list(ETIQUETAS)
regra = {k: (ETIQUETAS[k][0], re.compile(ETIQUETAS[k][1])) for k in querem}
bolsa = {k: [[] for _ in FAIXAS] for k in querem}; vistos = {k: [0] * len(FAIXAS) for k in querem}
f = io.TextIOWrapper(zstandard.ZstdDecompressor(max_window_size=2**31).stream_reader(open(sys.argv[1], "rb"), read_across_frames=True), encoding="utf-8", errors="replace")
next(f)
for l in f:
    p = l.rstrip("\n").split(",")
    if len(p) < 10 or not p[9]: continue
    r = int(p[3]); b = next((i for i, (a, z) in enumerate(FAIXAS) if a <= r < z), None)
    if b is None or int(p[5]) < 85 or int(p[4]) > 95 or int(p[6]) < 200: continue
    c = p[1].split(" "); lances = p[2].split(" ")
    if int(c[5]) > LANCE_MAX or len(lances) > 8: continue
    solve = "b" if c[1] == "w" else "w"
    for k, (lado, e) in regra.items():
        if solve == lado and e.search(p[9]):
            n = vistos[k][b] = vistos[k][b] + 1; item = (p[0], p[1], p[2], r, p[7], p[9])
            if len(bolsa[k][b]) < POR_FAIXA: bolsa[k][b].append(item)
            elif (j := random.randrange(n)) < POR_FAIXA: bolsa[k][b][j] = item
for k in querem:
    todos = sorted((x for b in bolsa[k] for x in b), key=lambda x: x[3])
    open(f"{sys.argv[2]}/{k}.puzzles.tsv", "w").write("\n".join("\t".join(map(str, x)) for x in todos))
    print(k, len(todos), "escolhidos; disponíveis por faixa:", vistos[k])

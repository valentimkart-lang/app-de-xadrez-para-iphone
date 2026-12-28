"""Respostas mais comuns em cada ponto, entre jogadores de até 1500 no Lichess (perto de 1200 no chess.com).
Uso: python3 arvore.py "e4 e5 Nf3 Nc6 Bc4" ["outra linha" ...]
"""
import collections, glob, os, sys
J = []
for f in sorted(glob.glob(os.path.join(os.path.dirname(__file__), "../../.aberturas-cache/2026-*.tsv"))):
    for l in open(f, errors="replace"):
        p = l.rstrip("\n").split("\t")
        if len(p) == 8 and max(int(p[1]), int(p[2])) <= 1500: J.append((p[7] + " ", p[3]))
def ramo(pre):
    a = pre + " " if pre else ""; c, pts = collections.Counter(), collections.Counter(); n = 0
    for s, r in J:
        if s.startswith(a):
            m = s[len(a):].split(" ", 1)[0]
            if m: n += 1; c[m] += 1; pts[m] += 1 if r == "1-0" else .5 if r[0:3] == "1/2" else 0
    return n, [(m, k, pts[m] / k) for m, k in c.most_common(9)]
if __name__ == "__main__":
    for pre in sys.argv[1:]:
        n, r = ramo(pre.strip()); print(f"[{pre}] n={n}: " + "  ".join(f"{m} {100*k/n:.0f}%({100*v:.0f})" for m, k, v in r if k >= 15))

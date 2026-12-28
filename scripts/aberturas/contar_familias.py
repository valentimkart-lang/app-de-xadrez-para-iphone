import sys,glob,collections as C
def limpa(m): return m.rstrip("+#")
def fam(m,nome=""):
  m=[limpa(x) for x in m]; w=m[0::2]; b=m[1::2]; W=B=None
  w1,b1=w[0],b[0]; w5=w[:5]; 
  # brancas
  if w1=="e4" and b1=="e5":
    s2=w[1]
    if s2=="Nf3":
      if b[1]=="Nc6": W={"Bc4":"Italiana","Bb5":"Ruy Lopez","d4":"Escocesa","Nc3":"Tres/Quatro Cavalos","c3":"Ponziani"}.get(w[2],"e4 e5 Cf3 outras")
      elif b[1]=="Nf6" and w[2]=="Nc3" : W="Tres/Quatro Cavalos"
      else: W="e4 e5 Cf3 (pretas desviam)"
    elif s2=="Bc4":
      W="Italiana" if ("Nf3" in w[2:4] and "Nc6" in b[:4] and "Bc4" in w[:4]) else "Bispo (2.Bc4)"
    elif s2=="Nc3": W="Vienense"
    elif s2=="d4": W="Centro/Dinamarques"
    elif s2=="Qh5" or s2=="Qf3": W="Dama cedo (2.Dh5/Df3)"
    elif s2=="f4": W="Gambito do Rei"
    else: W="e4 e5 outras"
  elif w1=="d4" or (w1=="Nf3" and "d4" in w[:3]) :
    i=lambda x: w5.index(x) if x in w5 else 9
    if i("Bf4")<9 and i("Bf4")<i("c4"):
      W="Jobava" if i("Nc3")<i("Bf4") else "Londres"
    elif i("c4")<9 and "d5" in b[:3] and i("c4")<=2: W="Gambito da Dama"
    elif i("c4")<=2: W="d4+c4 contra indias"
    else: W="d4 outras"
  elif w1=="c4": W="Inglesa"
  elif w1=="e4": W=None
  else: W="outras 1o lance"
  # pretas: so contra 1.e4/1.d4, definidas pela resposta
  if w1=="e4":
    if b1=="c5":B="Siciliana"
    elif b1=="c6":B="Caro-Kann"
    elif b1=="e6":B="Francesa"
    elif b1=="d5":B="Escandinava"
    elif b1 in("d6","g6"):
      B="Pirc/Moderna"
      if b1=="d6" and "e5" in b[1:3] and w[1]=="Nf3": B="Philidor"
    elif b1=="Nf6":B="Alekhine"
    elif b1=="Nc6":B="Nimzowitsch"
    elif b1=="b6":B="Owen"
    elif b1=="e5" and w[1]=="Nf3" and b[1]=="d6":B="Philidor"
    elif b1=="e5" and w[1]=="Nf3" and b[1]=="Nf6":B="Petrov"
    elif b1=="e5" and w[1:3]==["Nf3","Bc4"] and b[1:3]==["Nc6","Nf6"]: B="Dois Cavalos"
  elif w1=="d4":
    if b1=="e5":B="Englund"
    elif b1=="f5":B="Holandesa"
    elif b1=="c5":B="Benoni 1...c5"
    elif len(w)>1 and "c4" in w[:3] and "d5" in b[:3]:
      j=w.index("c4")
      r=b[j:j+1]
      if "c6" in b[:3] and "e6" not in b[:3]:B="Eslava"
      elif r==["dxc4"]:B="Gambito da Dama Aceito"
      elif "e6" in b[:3]:B="Gambito da Dama Recusado"
    elif "Nf6" in b[:4] and "g6" in b[:4] and "d5" not in b[:3]:B="India do Rei"
  return W,B
def ler(d):
  for f in sorted(glob.glob(d+"/2026-*.tsv")):
    for l in open(f,errors="replace"):
      p=l.rstrip("\n").split("\t")
      if len(p)==8 and len(p[7].split())>=6: yield p[0],int(p[1]),int(p[2]),p[3],p[4][:7],p[6],p[7].split()
if __name__=="__main__":
  R=[r+fam(r[6]) for r in ler(sys.argv[1])]
  cor={"rapid<=1500":lambda r:r[0]=="R" and max(r[1:3])<=1500,"rapid<=1300":lambda r:r[0]=="R" and max(r[1:3])<=1300,"rapid<=1700":lambda r:r[0]=="R" and max(r[1:3])<=1700,"blitz<=1500":lambda r:r[0]=="B" and max(r[1:3])<=1500}
  for m in ("2026.08","2026.09","2026.10","2026.11"): cor["R1500 "+m]=lambda r,m=m:r[0]=="R" and max(r[1:3])<=1500 and r[4]==m
  T={k:[r for r in R if f(r)] for k,f in cor.items()}
  print({k:len(v) for k,v in T.items()})
  for idx,nm in ((7,"BRANCAS"),(8,"PRETAS")):
    cs={k:C.Counter(r[idx] for r in v) for k,v in T.items()}
    print("\n"+nm); 
    for a,_ in cs["rapid<=1500"].most_common(20): print(f"{str(a):28}"," ".join(f"{100*cs[k][a]/len(T[k]):6.2f}" for k in T))
  X=T["rapid<=1500"]
  for a in ("e4","d4"): print(a, sum(r[6][0]==a for r in X))
  print("e4 e5",sum(r[6][:2]==["e4","e5"] for r in X))

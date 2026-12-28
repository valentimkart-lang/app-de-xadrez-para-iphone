"""Baixa o comeco de um mes da base aberta do Lichess e guarda so blitz e rapid ate 2000, sem nomes.\nUso: python3 baixar_partidas.py 2026-11 200 .aberturas-cache/2026-11.tsv"""
import sys,re,io,zstandard,urllib.request,json,os
mes,mb,out=sys.argv[1],int(sys.argv[2]),sys.argv[3]
u=f"https://database.lichess.org/standard/lichess_db_standard_rated_{mes}.pgn.zst"
r=urllib.request.urlopen(urllib.request.Request(u,headers={"Range":f"bytes=0-{mb*1000000}","User-Agent":"curl/8"}),timeout=60)
f=io.BufferedReader(zstandard.ZstdDecompressor(max_window_size=2**31).stream_reader(r),1<<20)
lim=re.compile(rb"\{[^}]*\}|\d+\.+|[?!]+"); h={}; n=0;k=0
o=open(out,"wb")
try:
  for l in f:
    if l[:1]==b"[":
      a,b=l[1:].split(b" ",1); h[a]=b[1:-3]
    elif l[:1] in b"1" and len(l)>2:
      n+=1
      try: w,b=int(h[b"WhiteElo"]),int(h[b"BlackElo"])
      except: h={};continue
      ev=h.get(b"Event",b"")
      if b"Rapid" in ev or b"Blitz" in ev:
        if max(w,b)<2000 and abs(w-b)<=200:
          m=lim.sub(b" ",l[:1500]).split()[:20]
          if len(m)>=6:
            k+=1; o.write(b"\t".join([b"R" if b"Rapid" in ev else b"B",str(w).encode(),str(b).encode(),h[b"Result"],h[b"UTCDate"],h.get(b"ECO",b""),h.get(b"Opening",b""),b" ".join(m)])+b"\n")
      h={}
except Exception as e: print(mes,"fim:",type(e).__name__)
print(mes,n,"partidas lidas,",k,"guardadas")

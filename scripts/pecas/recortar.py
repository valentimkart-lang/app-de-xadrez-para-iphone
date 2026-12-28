import numpy as np, sys, os
from PIL import Image
from scipy import ndimage as nd
FRESTA={("min",1):22,("min",10):10,("ui",2):2,("ui",9):26}
LIM=17; K=4*1.152; TIPOS="prbnqk"; LADO=192
def bordas(m):
    r,_=nd.label(m); b=np.unique(np.concatenate([r[0],r[-1],r[:,0],r[:,-1]])); return np.isin(r,b[b>0])
def cortar(nome,i,j,cor):
    im=np.asarray(Image.open(f"{nome}-{i:02d}.png"),np.float32)
    cx=(68+104.6*j)*K; y=(0,127) if cor=="w" else (127,244)
    y0,y1=int(y[0]*K),min(im.shape[0],int(y[1]*K)); x0,x1=max(0,int(cx-51.5*K)),min(im.shape[1],int(cx+51.5*K))
    return im[y0:y1,x0:x1]
def recortar(nome,i,j,cor):
    c=cortar(nome,i,j,cor); H,W,_=c.shape
    anel=np.concatenate([c[:6].reshape(-1,3),c[-6:].reshape(-1,3),c[:,:6].reshape(-1,3),c[:,-6:].reshape(-1,3)]); fundo=np.median(anel,0)
    d=np.abs(c-fundo).max(2); neon=nome=="tem" and i==5
    if neon:
        br=(c-fundo).max(2); R=16; g=np.pad(~bordas(br<95),R*2); g=nd.binary_fill_holes(nd.distance_transform_edt(~g)<=R); g=nd.distance_transform_edt(g)>R; dentro=~bordas(br<95)|g[R*2:-R*2,R*2:-R*2]
        r,n=nd.label(dentro); t=nd.sum(dentro,r,range(1,n+1)); dentro=r==1+np.argmax(t)
        a=np.where(dentro,1,np.clip((br-14)/150,0,1)); q=np.where(dentro[...,None],c,np.clip(fundo+(c-fundo)/np.maximum(a,.05)[...,None],0,255))
        pre=np.dstack([q*a[...,None],a*255]); m=dentro
    else:
        if cor=="b": claro=d<70
        elif nome=="ui" and i==2: claro=d<75  # a sombra impressa fica fora; só o contorno segura
        elif nome=="ui" and i==10: claro=(c.max(2)-c.min(2)<26)&(c.min(2)>110)
        elif nome=="min" and i==6: claro=(c.max(2)-c.min(2)<LIM)&(c.min(2)>120)
        else: claro=d<16
        m=~bordas(claro)
        r,n=nd.label(m); t=nd.sum(m,r,range(1,n+1)); m=np.isin(r,1+np.flatnonzero(t>(max(t)*.02 if nome=='tem' else 150)))
        if (nome,i) in FRESTA and (cor=="w" or i==9):  # contorno aberto: fecha a fresta e preenche por dentro
            def fechar(R): g=np.pad(m,R*2); g=nd.binary_fill_holes(nd.distance_transform_edt(~g)<=R); g=nd.distance_transform_edt(g)>R; return m|g[R*2:-R*2,R*2:-R*2]
            R=FRESTA[nome,i]; cheia=fechar(R)
            if nome=="ui" and i==9:  # o traço só abre na base: fecha ali e preenche, sem tapar os vãos da coroa e da cruz
                ys=np.flatnonzero(m.any(1)); faixa=np.arange(H)[:,None]>=ys[-1]-.15*(ys[-1]-ys[0]); cheia=nd.binary_fill_holes(fechar(4)|(cheia&faixa))
            m=cheia
        m=nd.binary_erosion(m,iterations=1); fundo_d=nd.distance_transform_edt(m); seguro=fundo_d>=3.5
        idx=nd.distance_transform_edt(~seguro,return_distances=False,return_indices=True); q=c[idx[0],idx[1]]; q=np.where((fundo_d<3.5)[...,None],q,c)
        a=nd.gaussian_filter(m.astype(np.float32),.8); pre=np.dstack([q*a[...,None],a*255])
    if nome=="min" and i==6 and cor=="w":  # creme sobre casa clara some; ganha um contorno fino
        o=nd.gaussian_filter((nd.distance_transform_edt(~m)<=5).astype(np.float32),.8); b=np.array([120,98,70],np.float32); fundo_a=o*(1-pre[...,3:]/255)[...,0]
        pre=np.dstack([pre[...,:3]+b*fundo_a[...,None],pre[...,3]+255*fundo_a]); m=o>.5
    if nome=="ui" and i in (2,10):  # refaz a sombra da prancha como transparência, para valer em qualquer cor de casa
        o=nd.shift(nd.gaussian_filter(m.astype(np.float32),7),(9,0),order=1)*.38; pre=np.dstack([pre[...,:3],pre[...,3]+255*np.clip(o,0,1)*(1-pre[...,3]/255)])
    ys,xs=np.where(m); return pre,(xs.min(),ys.min(),xs.max()+1,ys.max()+1)
def conjunto(nome,i):
    r={(cor,j):recortar(nome,i,j,cor) for cor in "wb" for j in range(6)}
    alt=max(b[3]-b[1] for _,b in r.values()); larg=max(b[2]-b[0] for _,b in r.values()); e=min(LADO*.93/alt,LADO*.96/larg); out={}
    for (cor,j),(pre,b) in r.items():
        n=int(round(LADO/e)); tela=np.zeros((n,n,4),np.float32); base=int(n*.965); mx=(b[0]+b[2])/2
        ox,oy=int(round(n/2-mx)),base-b[3]; h,w,_=pre.shape
        ax0,ay0=max(0,ox),max(0,oy); ax1,ay1=min(n,ox+w),min(n,oy+h)
        tela[ay0:ay1,ax0:ax1]=pre[ay0-oy:ay1-oy,ax0-ox:ax1-ox]
        p=np.dstack([np.asarray(Image.fromarray(tela[...,k]).resize((LADO,LADO),Image.LANCZOS)) for k in range(4)])
        a=np.clip(p[...,3],0,255); rgb=np.where(a[...,None]>.5,p[...,:3]/np.maximum(a,.5)[...,None]*255,0)
        out[cor+TIPOS[j]]=Image.fromarray(np.dstack([np.clip(rgb,0,255),a]).round().astype("u1"),"RGBA")
    return out
def folha(conj,arq):
    C=[(233,220,192),(95,140,148)]; s=110; t=Image.new("RGB",(12*s,len(conj)*s))
    for l,cj in enumerate(conj):
        for k,(n,p) in enumerate(cj.items()):
            q=Image.new("RGB",(s,s),C[(k+l)%2]); r=p.resize((s,s),Image.LANCZOS); q.paste(r,(0,0),r); t.paste(q,(k*s,l*s))
    t.save(arq)
IDS={'min':'linha-unica silhueta geometrico icone nordico papel duotone contorno totem estencil'.split(),'tem':'pixel bauhaus medieval steampunk neon madeira cristal cartoon gotico egipcio'.split(),
 'ui':'contorno-suave sombra-mesa esmalte chanfro coroa acento marfim-grafite vetor caligrafico placa'.split()}
if __name__=="__main__":
    import pickle
    nome=sys.argv[1]; cj=[conjunto(nome,i) for i in range(1,11)]; pickle.dump(cj,open(nome+".pkl","wb")); folha(cj,f"folha-{nome}.png")
    import json,base64,io
    dest=sys.argv[2]; os.makedirs(dest,exist_ok=True)
    for id_,c in zip(IDS[nome],cj):
        r={}
        for k,im in c.items(): b=io.BytesIO(); im.save(b,"WEBP",quality=88,alpha_quality=95,method=6); r[k]="data:image/webp;base64,"+base64.b64encode(b.getvalue()).decode()
        json.dump(r,open(f"{dest}/{id_}.json","w"),separators=(",",":"))

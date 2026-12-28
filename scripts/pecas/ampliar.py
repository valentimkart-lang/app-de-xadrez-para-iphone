"""Real-ESRGAN anime 6B: lê os pesos oficiais sem executar o pickle e monta o grafo em ONNX."""
import zipfile, pickle, sys, collections, numpy as np, onnx, onnxruntime as ort
from onnx import helper as h, numpy_helper as nh, TensorProto as T
from PIL import Image
def pesos(arq):
    z = zipfile.ZipFile(arq); raiz = z.namelist()[0].split("/")[0]
    class U(pickle.Unpickler):
        def find_class(self, m, n):
            if (m, n) == ("collections", "OrderedDict"): return collections.OrderedDict
            if m == "torch._utils" and n.startswith("_rebuild_tensor"): return lambda s, off, shape, stride, *a: s[off:off + int(np.prod(shape))].reshape(shape)
            if m == "torch" and n == "FloatStorage": return "f4"
            raise ValueError((m, n))
        def persistent_load(self, p): return np.frombuffer(z.read(f"{raiz}/data/{p[2]}"), p[1])
    return U(z.open(f"{raiz}/data.pkl")).load()["params_ema"]
def modelo(w):
    nos, ini, c = [], [], [0]
    for k, v in w.items(): ini.append(nh.from_array(np.array(v), k))
    ini += [nh.from_array(np.float32(0.2), "k02"), nh.from_array(np.float32([1, 1, 2, 2]), "x2")]
    def op(t, i, **a): c[0] += 1; o = f"t{c[0]}"; nos.append(h.make_node(t, i, [o], **a)); return o
    conv = lambda x, k: op("Conv", [x, k + ".weight", k + ".bias"], pads=[1, 1, 1, 1])
    lr = lambda x: op("LeakyRelu", [x], alpha=0.2)
    res = lambda x, y: op("Add", [x, op("Mul", [y, "k02"])])
    f = conv("e", "conv_first"); x = f
    for b in range(6):
        r = x
        for d in (1, 2, 3):
            p = f"body.{b}.rdb{d}.conv"; l = [r]
            for i in (1, 2, 3, 4): l.append(lr(conv(op("Concat", l, axis=1) if len(l) > 1 else l[0], p + str(i))))
            r = res(r, conv(op("Concat", l, axis=1), p + "5"))
        x = res(x, r)
    x = op("Add", [f, conv(x, "conv_body")])
    for u in ("conv_up1", "conv_up2"): x = lr(conv(op("Resize", [x, "", "x2"], mode="nearest", nearest_mode="floor", coordinate_transformation_mode="asymmetric"), u))
    nos.append(h.make_node("Identity", [conv(lr(conv(x, "conv_hr")), "conv_last")], ["s"]))
    v = lambda n: h.make_tensor_value_info(n, T.FLOAT, [1, 3, None, None])
    m = h.make_model(h.make_graph(nos, "g", [v("e")], [v("s")], ini), opset_imports=[h.make_opsetid("", 17)]); m.ir_version = 9; return m.SerializeToString()
if __name__ == "__main__":
    s = ort.InferenceSession(modelo(pesos("peso/anime.pth")), providers=["CPUExecutionProvider"])
    import time
    for arq, nome in zip(sys.argv[1::2], sys.argv[2::2]):
        im = np.asarray(Image.open(arq).convert("RGB"), np.float32) / 255; H, W, _ = im.shape; e = W / 1500
        for i in range(10):
            x0, y0 = (63 if i % 2 == 0 else 768) + 6, 260 + 342 * (i // 2) + 56
            a = [round(v * e) for v in (x0, y0, x0 + 656, y0 + 244)]; t = time.time()
            tile = np.pad(im[a[1]:a[3], a[0]:a[2]], ((8, 8), (8, 8), (0, 0)), "edge").transpose(2, 0, 1)[None]
            o = s.run(None, {"e": tile})[0][0].transpose(1, 2, 0)[32:-32, 32:-32]
            Image.fromarray((o.clip(0, 1) * 255 + .5).astype("u1")).save(f"{nome}-{i + 1:02d}.png"); print(nome, i + 1, o.shape, round(time.time() - t, 1), flush=True)

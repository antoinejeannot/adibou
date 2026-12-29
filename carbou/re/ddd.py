"""Exploratory DDD parser (reverse engineering aid). Usage: python3 -I ddd.py FILE.DDD"""

import struct, sys

MARK = 0xDDD0


def cstr(d, o):
    e = d.index(b"\0", o)
    return d[o:e].decode("latin1"), e + 1


def tag(d, o):
    t, m = struct.unpack_from("<HH", d, o)
    assert m == MARK, (hex(o), t, hex(m))
    return t, o + 4


def parse(d, verbose=True):
    assert d[:4] == b"DdD "
    secs = [struct.unpack_from("<II", d, 0x10 + 8 * i) for i in range(7)]
    out = {"secs": secs}
    # textures
    n, o = secs[0]
    tex = []
    for _ in range(n):
        t, o = tag(d, o)
        assert t == 1
        s, o = cstr(d, o)
        tex.append(s)
        t, o = tag(d, o)
        assert t == 2
    out["tex"] = tex
    n, o = secs[1]
    mats = []
    for _ in range(n):
        t, o = tag(d, o)
        assert t == 3
        s, o = cstr(d, o)
        f = struct.unpack_from("<I4f3ff3fIi", d, o)
        o += 56
        t, o = tag(d, o)
        assert t == 4
        mats.append((s, f))
    out["mats"] = mats
    n, o = secs[2]
    meshes = []
    for _ in range(n):
        t, o = tag(d, o)
        assert t == 5, t
        s, o = cstr(d, o)
        a, b, nv, nf = struct.unpack_from("<HHII", d, o)
        o += 12
        o0 = o
        o += nv * 32
        faces = [struct.unpack_from("<4I3fI", d, o + 32 * i) for i in range(nf)]
        o += nf * 32
        t, o = tag(d, o)
        assert t == 6, (t, s)
        meshes.append((s, a, b, nv, nf, o0, faces))
    out["meshes"] = meshes
    n, o = secs[3]
    frames = []
    for _ in range(n):
        t, o = tag(d, o)
        assert t == 7, t
        s, o = cstr(d, o)
        m = struct.unpack_from("<16f", d, o)
        o += 64
        (idx,) = struct.unpack_from("<I", d, o)
        o += 4
        t, o = tag(d, o)
        assert t == 8
        frames.append((s, m, idx))
    out["frames"] = frames
    n, o = secs[4]
    inst = []
    for _ in range(n):
        t, o = tag(d, o)
        assert t == 9, t
        s, o = cstr(d, o)
        m = struct.unpack_from("<16f", d, o)
        o += 64
        (idx,) = struct.unpack_from("<I", d, o)
        o += 4
        t, o = tag(d, o)
        assert t == 10
        inst.append((s, m, idx))
    out["inst"] = inst
    out["rest"] = (secs[5], secs[6], len(d))
    return out


if __name__ == "__main__":
    d = open(sys.argv[1], "rb").read()
    r = parse(d)
    print("secs", r["secs"])
    print("tex", r["tex"])
    for s, f in r["mats"]:
        print(
            "mat",
            s,
            "flags",
            f[0],
            "diff",
            ["%.2f" % x for x in f[1:5]],
            "pow",
            f[8],
            "x",
            f[12],
            "tex",
            f[13],
        )
    for s, a, b, nv, nf, o0, faces in r["meshes"]:
        mi = sorted(set(x[3] for x in faces))
        fl = sorted(set(x[7] for x in faces))
        print("mesh", s, a, b, nv, nf, "facemats", mi[:12], "faceflags", fl)
    for s, m, idx in r["frames"]:
        print("frame", s, "idx", idx, "T", ["%.2f" % x for x in m[12:15]])
    for s, m, idx in r["inst"]:
        print(
            "inst",
            s,
            "idx",
            idx,
            "T",
            ["%.2f" % x for x in m[12:15]],
            "diag",
            ["%.2f" % m[i] for i in (0, 5, 10)],
        )
    print("rest", r["rest"])

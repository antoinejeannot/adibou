#!/usr/bin/env python3
"""Unpack a Coktel STK/ITK archive (format of scummvm engines/gob/dataio.cpp).
usage: unstk.py ARCHIVE OUTDIR [--list]"""

import struct, sys, os


def unpack_chunk(data, pos, size):
    out = bytearray()
    if data[pos : pos + 4] == b"\x34\x12\x78\x56":
        ext, idx = 18, 273
        pos += 4
    else:
        ext, idx = 100, 4078
    buf = bytearray(b" " * 4096)
    cmd = 0
    while True:
        cmd >>= 1
        if not cmd & 0x100:
            cmd = data[pos] | 0xFF00
            pos += 1
        if cmd & 1:
            b = data[pos]
            pos += 1
            out.append(b)
            buf[idx] = b
            idx = (idx + 1) % 4096
            if len(out) >= size:
                return bytes(out)
        else:
            t1, t2 = data[pos], data[pos + 1]
            pos += 2
            off = t1 | ((t2 & 0xF0) << 4)
            ln = (t2 & 0x0F) + 3
            if ln == ext:
                ln = data[pos] + 18
                pos += 1
            for i in range(ln):
                b = buf[(off + i) % 4096]
                out.append(b)
                if len(out) >= size:
                    return bytes(out)
                buf[idx] = b
                idx = (idx + 1) % 4096


def unpack(raw, comp):
    if comp == 1:
        size = struct.unpack_from("<I", raw, 0)[0]
        return unpack_chunk(raw, 4, size)
    # comp 2: chunks
    out = bytearray()
    pos = 0
    while True:
        csize, rsize = struct.unpack_from("<HH", raw, pos)
        out += unpack_chunk(raw, pos + 6, rsize)
        if csize == 0xFFFF:
            return bytes(out)
        pos += csize + 2


def main():
    path, outdir = sys.argv[1], sys.argv[2]
    data = open(path, "rb").read()
    n = struct.unpack_from("<H", data, 0)[0]
    os.makedirs(outdir, exist_ok=True)
    p = 2
    for _ in range(n):
        name = data[p : p + 13].split(b"\0")[0].decode("latin1")
        p += 13
        size, off = struct.unpack_from("<II", data, p)
        p += 8
        comp = 1 if data[p] else 0
        p += 1
        if name.upper().endswith(".0OT"):
            name = name[:-3] + "TOT"
            comp = 2
        if "--list" in sys.argv:
            print(f"{name:14s} {size:9d} {off:9d} {comp}")
            continue
        raw = data[off : off + size]
        try:
            content = unpack(raw, comp) if comp else raw
        except Exception as e:  # noqa
            print("fail", name, e)
            content = raw
        safe = os.path.basename(name.replace("\\", "/"))
        open(os.path.join(outdir, safe), "wb").write(content)
    print(n, "files")


main()

"""Test S8B ADPCM hypotheses. python3 -I s8b.py FILE.S8B [out.wav]"""

import struct, sys, wave

STEP = [
    7,
    8,
    9,
    10,
    11,
    12,
    13,
    14,
    16,
    17,
    19,
    21,
    23,
    25,
    28,
    31,
    34,
    37,
    41,
    45,
    50,
    55,
    60,
    66,
    73,
    80,
    88,
    97,
    107,
    118,
    130,
    143,
    157,
    173,
    190,
    209,
    230,
    253,
    279,
    307,
    337,
    371,
    408,
    449,
    494,
    544,
    598,
    658,
    724,
    796,
    876,
    963,
    1060,
    1166,
    1282,
    1411,
    1552,
    1707,
    1878,
    2066,
    2272,
    2499,
    2749,
    3024,
    3327,
    3660,
    4026,
    4428,
    4871,
    5358,
    5894,
    6484,
    7132,
    7845,
    8630,
    9493,
    10442,
    11487,
    12635,
    13899,
    15289,
    16818,
    18500,
    20350,
    22385,
    24623,
    27086,
    29794,
    32767,
]
IDX = [-1, -1, -1, -1, 2, 4, 6, 8]


def ima(data, hi_first, pred=0, idx=0):
    out = []
    for b in data:
        for n in (b >> 4, b & 15) if hi_first else (b & 15, b >> 4):
            st = STEP[idx]
            diff = st >> 3
            if n & 1:
                diff += st >> 2
            if n & 2:
                diff += st >> 1
            if n & 4:
                diff += st
            pred = pred - diff if n & 8 else pred + diff
            pred = max(-32768, min(32767, pred))
            idx = max(0, min(88, idx + IDX[n & 7]))
            out.append(pred)
    return out


def score(s):
    import math

    rms = math.sqrt(sum(x * x for x in s) / len(s)) or 1
    d = sum(abs(s[i] - s[i - 1]) for i in range(1, len(s))) / len(s)
    return d / rms, rms


if __name__ == "__main__":
    d = open(sys.argv[1], "rb").read()
    rate, bits, ch, comp = struct.unpack_from("<4I", d, 0x14)
    (nsamp,) = struct.unpack_from("<I", d, 0x28)
    _, _, csize = struct.unpack_from("<3I", d, 0x30)
    data = d[0x3C : 0x3C + csize]
    for hf in (True, False):
        s = ima(data, hf)
        print(
            "hi_first" if hf else "lo_first",
            "smooth %.3f rms %.0f" % score(s[:200000]),
            len(s),
            nsamp,
        )
    if len(sys.argv) > 2:
        s = ima(data, sys.argv[3] == "hi" if len(sys.argv) > 3 else False)
        w = wave.open(sys.argv[2], "wb")
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(struct.pack("<%dh" % len(s), *s))
        w.close()

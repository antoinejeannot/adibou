"""Decode S8B 'MC' (compression 2): one byte per sample -> int16 via 256-entry table from CARBOU.EXE @0x48b918 (sub 2) / 0x48bb18 (sub 1).
python3 -I s8b_mc.py CARBOU.EXE IN.S8B OUT.wav"""
import struct, sys, wave, math
exe = open(sys.argv[1], 'rb').read()
d = open(sys.argv[2], 'rb').read()
assert d[:4] == b'S8B\0'
rate, bits, ch, _, _, outbytes, comp = struct.unpack_from('<7I', d, 0x14)
_, sub, csize = struct.unpack_from('<3I', d, 0x30)
tab = struct.unpack_from('<256h', exe, (0x48b918 if sub == 2 else 0x48bb18) - 0x401600)
s = [tab[b] for b in d[0x3c:0x3c + csize]]
rms = math.sqrt(sum(x * x for x in s) / len(s)); diff = sum(abs(s[i] - s[i - 1]) for i in range(1, len(s))) / len(s)
print(sys.argv[2], 'rate', rate, 'comp', comp, 'sub', sub, 'samples', len(s), 'outbytes', outbytes, 'dur %.2fs' % (len(s) / rate), 'smooth %.3f rms %.0f' % (diff / rms, rms))
if len(sys.argv) > 3:
    w = wave.open(sys.argv[3], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
    w.writeframes(struct.pack('<%dh' % len(s), *s)); w.close()

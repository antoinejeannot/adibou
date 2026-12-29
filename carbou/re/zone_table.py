"""Extract the hard-coded zone event table (FUN_00420290 in CARBOU.EXE, Ghidra output) into JSON.
Entries are 0x30 bytes, one per PLANVIEW.BMP zone index. Fields seen: +0 in-func, +4 out-func, +0x10 link to an
other entry (the zone you come from), +0x14 4-char code (KOR<code> synchro sound), others: ints."""
import re, json, sys, collections
src = open(sys.argv[1]).read()
start = src.index('// ==== FUN_00420290'); end = src.index('// ==== ', start + 10)
body = src[start:end]
funcs = dict(re.findall(r'\*\(undefined4 \*\*\)\(param_1 \+ (0x[0-9a-f]+)\) = puVar1;', body) and [])
# map holder offsets -> function names: "puVar1 = FUN_xxx(pvVar2,s_Name_..." then "*(undefined4 **)(param_1 + 0xNNN) = puVar1;"
holder = {}
for m in re.finditer(r'puVar1 = FUN_[0-9a-f]+\(pvVar2,s_([A-Za-z_]+?)_0047[0-9a-f]+\);.*?\*\(undefined4 \*\*\)\(param_1 \+ (0x[0-9a-f]+)\) = puVar1;', body, re.S):
    holder[m.group(2)] = m.group(1)
zones = collections.defaultdict(dict)
for m in re.finditer(r'\*\(\w+ \*\)\(\*\(int \*\)\(param_1 \+ 0xedc\) \+ (0x[0-9a-f]+|\d+)\) =\s*(.+?);', body):
    off = int(m.group(1), 0); z, f = divmod(off, 0x30); v = m.group(2).strip()
    hm = re.match(r'\*\(undefined4 \*\)\(param_1 \+ (0x[0-9a-f]+)\)', v)
    lm = re.match(r'\*\(int \*\)\(param_1 \+ 0xedc\) \+ (0x[0-9a-f]+)', v)
    if v == 'puVar1': v = 'Fonction_Module'
    if hm: v = holder.get(hm.group(1), 'field' + hm.group(1))
    elif lm: v = 'zone%d' % (int(lm.group(1), 16) // 0x30)
    elif re.match(r'0x[0-9a-f]{8}$', v) and f == 0x14:
        v = 'KOR' + bytes.fromhex(v[2:]).decode('latin1')
    zones[z]['+0x%02x' % f] = v
json.dump({str(k): zones[k] for k in sorted(zones)}, open(sys.argv[2], 'w'), indent=1)
codes = collections.Counter(v for z in zones.values() for v in z.values() if isinstance(v, str) and v.startswith('KOR'))
print(len(zones), 'zones with data;', sum(codes.values()), 'synchro codes:', ' '.join(sorted(codes)))
print('functions used:', collections.Counter(v for z in zones.values() for k, v in z.items() if k in ('+0x00', '+0x04')))

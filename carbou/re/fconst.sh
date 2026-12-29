#!/bin/zsh
# fconst.sh ADDR LEN : disassemble and decode float constants referenced as [global.0x...]
RE="${0:A:h}"
cd "${CARBOU_DATA:-$RE/../../adibou-web/gamedata/adibou2/sciences/APPLI_05/CONDUITE}"
"$RE/r2.sh" CARBOU.EXE "pD $2 @ $1" 2>/dev/null | sed 's/^[ |:`>-]*//' | python3 -I -c '
import sys,re,struct
for l in sys.stdin:
    l=l.rstrip()
    m=re.search(r"\[0x[0-9a-f]+:4\]=(0x[0-9a-f]+)",l)
    if m: l+="   ; f=%g" % struct.unpack("<f",struct.pack("<I",int(m.group(1),16)))[0]
    if re.search(r"fld|fmul|fadd|fsub|fdiv|fcom|call|0x9[a-c][0-9a-f]\]|0xc2[0-9a-f]\]|push 0x|mov dword \[esp", l): print(l)
'

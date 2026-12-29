import sys,struct
d=open(sys.argv[1],'rb').read()
n,hl,rl=struct.unpack_from('<IHH',d,4)
fields=[];p=32
while d[p]!=0x0d:
    name=d[p:p+11].split(b'\0')[0].decode();ln=d[p+16];fields.append((name,ln));p+=32
print([f for f,_ in fields])
flt=sys.argv[2] if len(sys.argv)>2 else None
for i in range(n):
    r=d[hl+i*rl:hl+(i+1)*rl];q=1;vals=[]
    for nm,ln in fields: vals.append(r[q:q+ln].decode('cp850','replace').strip());q+=ln
    if not flt or flt in '|'.join(vals): print('|'.join(vals))

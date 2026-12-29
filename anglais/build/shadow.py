"""Mirror SRC into DST as real directories with symlinked files (skips index.json)."""
import os, sys
src, dst = sys.argv[1], sys.argv[2]
for root, dirs, files in os.walk(src, followlinks=True):
    rel = os.path.relpath(root, src)
    d = os.path.join(dst, rel)
    os.makedirs(d, exist_ok=True)
    for f in files:
        if f == 'index.json': continue
        t = os.path.join(d, f)
        if not os.path.lexists(t):
            os.symlink(os.path.realpath(os.path.join(root, f)), t)

#!/bin/zsh
# Static analysis helper: r2.sh FILE 'r2 commands'. Never executes the binary.
f=$1; shift
r2 -q -e bin.relocs.apply=true -e scr.color=0 -e asm.bytes=false -e scr.utf8=false -c "aaa; $*" "$f" 2>/dev/null

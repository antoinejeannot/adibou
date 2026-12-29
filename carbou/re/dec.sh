#!/bin/zsh
# dec.sh OUT ADDR... : decompile functions at addresses (creates them if Ghidra missed them)
export JAVA_HOME=/opt/homebrew/opt/openjdk@25 PATH=/opt/homebrew/opt/openjdk@25/bin:$PATH
out=$1; shift
cd "${0:A:h}"
/opt/homebrew/Cellar/ghidra/12.2/libexec/support/analyzeHeadless ghidra_proj carbou -process CARBOU.EXE -noanalysis -scriptPath ghidra_scripts -postScript DecompileAt.java $PWD/out/$out "$@" > out/dec.log 2>&1
cat out/$out

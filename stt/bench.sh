#!/bin/zsh
P="apple, dog, red, hello, thank you, one, two, three, banana, cat"
echo "| model | file | transcript | sec |"; echo "|---|---|---|---|"
for m in large-v3 large-v3-turbo; do for f in tests/*.wav; do
s=$(python3 -c 'import time;print(time.time())')
t=$(whisper-cli -m models/ggml-$m.bin -f $f -l en -nt --prompt "$P" 2>/dev/null | tr '\n' ' ' | sed 's/^ *//;s/ *$//')
e=$(python3 -c 'import time;print(time.time())')
printf "| %s | %s | %s | %.2f |\n" $m $(basename $f) "$t" $(python3 -c "print($e-$s)")
done; done

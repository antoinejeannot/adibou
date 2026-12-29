# Bench (whisper.cpp 1.9.6, Metal, 16 test files)
Both models: 16/16 correct (punctuation differs only). Turbo ~0.95s vs ~1.45s per file.

| model | file | transcript | sec |
|---|---|---|---|
| large-v3 | apple.wav | apple | 7.12 |
| large-v3 | banana.wav | banana | 1.50 |
| large-v3 | cat.wav | cat | 1.47 |
| large-v3 | dog.wav | dog. | 1.44 |
| large-v3 | hello.wav | hello | 1.46 |
| large-v3 | high_apple.wav | apple | 1.44 |
| large-v3 | high_banana.wav | banana | 1.50 |
| large-v3 | high_cat.wav | cat | 1.43 |
| large-v3 | high_dog.wav | dog. | 1.45 |
| large-v3 | high_hello.wav | hello | 1.51 |
| large-v3 | high_one_two_three.wav | one, two, three | 1.48 |
| large-v3 | high_red.wav | red | 1.46 |
| large-v3 | high_thank_you.wav | thank you | 1.45 |
| large-v3 | one_two_three.wav | one, two, three | 1.49 |
| large-v3 | red.wav | red | 1.45 |
| large-v3 | thank_you.wav | thank you | 1.44 |
| large-v3-turbo | apple.wav | apple. | 1.03 |
| large-v3-turbo | banana.wav | banana | 0.95 |
| large-v3-turbo | cat.wav | cat | 1.64 |
| large-v3-turbo | dog.wav | dog. | 0.94 |
| large-v3-turbo | hello.wav | hello, | 0.94 |
| large-v3-turbo | high_apple.wav | apple. | 0.94 |
| large-v3-turbo | high_banana.wav | banana. | 0.94 |
| large-v3-turbo | high_cat.wav | cat | 1.64 |
| large-v3-turbo | high_dog.wav | dog. | 0.93 |
| large-v3-turbo | high_hello.wav | hello, | 0.94 |
| large-v3-turbo | high_one_two_three.wav | one, two, three, | 0.97 |
| large-v3-turbo | high_red.wav | red, | 0.95 |
| large-v3-turbo | high_thank_you.wav | thank you. | 0.94 |
| large-v3-turbo | one_two_three.wav | one, two, three, | 1.04 |
| large-v3-turbo | red.wav | red, | 0.94 |
| large-v3-turbo | thank_you.wav | thank you. | 0.94 |

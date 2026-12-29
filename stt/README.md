# adibou-stt
Local speech-to-text, whisper.cpp 1.9.6 (Metal), bound to 127.0.0.1 only.

Model: models/ggml-large-v3-turbo.bin (as accurate as large-v3 on the bench, ~35% faster).
See BENCH.md.

## Start
    cd adibou-stt   # this folder
    nohup whisper-server -m models/ggml-large-v3-turbo.bin --host 127.0.0.1 --port 8643 -l en > server.log 2>&1 &
    echo $! > server.pid

## Stop
    kill $(cat server.pid)

## Endpoint
POST http://127.0.0.1:8643/inference (multipart: file=<16 kHz wav>, response_format=json)
Optional field: prompt="apple, dog, ..." to bias vocabulary.

## Example
    curl -s 127.0.0.1:8643/inference -F file=@tests/dog.wav -F response_format=json
    {"text":" dog.\n"}

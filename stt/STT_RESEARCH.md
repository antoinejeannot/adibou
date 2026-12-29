# Keep Whisper and test child-tuned speech

**Decision, December 26, 2026: keep `whisper.cpp` with Whisper large-v3-turbo.**
Test Pasketti for better child recognition and Qwen3-ASR MLX as the independent
HTTP challenger. The target is a known vocabulary of isolated English words
and short phrases spoken by French children aged 4–7. The machine is an M4 Pro
with 48 GB RAM. Audio must stay local, and the final loopback HTTP result must
arrive within **1.5 seconds of speech end**. No reviewed evidence establishes
both target accuracy and that latency. This ranking is a deployment and test
order. It is not a ranking by benchmark word error rate (WER).

## 1. Whisper turbo is the practical baseline

**HF:** [`openai/whisper-large-v3-turbo`](https://huggingface.co/openai/whisper-large-v3-turbo).
**Size and license:** 809M parameters, about 1.62 GB HF weights, MIT.
The [whisper.cpp model list](https://github.com/ggml-org/whisper.cpp/tree/master/models)
lists the standard GGML file at 1.5 GiB and Q5_0 at 547 MiB. Start with the
standard weights to avoid mixing quantization effects into the comparison.

**Apple runtime:** `whisper.cpp` uses Metal by default on Apple Silicon.
These are documented [server](https://github.com/ggml-org/whisper.cpp/tree/master/examples/server)
options, not commands executed for this report. Use a short mono WAV:

```sh
./build/bin/whisper-server --host 127.0.0.1 --port 8080 \
  -m models/ggml-large-v3-turbo.bin -l en
curl -sS http://127.0.0.1:8080/inference \
  -F file=@clip.wav -F response_format=json -F temperature=0.0
```

**Evidence and latency:** GigaSpeechBench reports 7.98% WER for “Whisper”
and 9.89% for “Qwen3-asr” on a partial English child subset. The labels do
not identify the exact checkpoints for this comparison. The subset does not
establish accuracy on French learners or isolated words. Keep
[`openai/whisper-large-v3`](https://huggingface.co/openai/whisper-large-v3)
(1.55B) as an optional control. Its HF card declares Apache 2.0; the
[upstream repository](https://github.com/openai/whisper) states MIT for its
weights. The M4 Pro warm short-clip HTTP latency is **unknown**
([GigaSpeechBench, Table 9](https://arxiv.org/html/2606.28884v1#S2.T9)).

**Vocabulary:** Start without a prompt. Test a list prompt as soft bias.
Stock HTTP has no GBNF startup option or request field. `whisper-cli` accepts
`--grammar words.gbnf --grammar-rule root`, but its finite penalty is not
an absolute constraint. Apply the same rejection rules to either output.

## 2. Pasketti has the strongest age-matched evidence

**HF:** [`drivendata/pasketti-word`](https://huggingface.co/drivendata/pasketti-word).
**Size and license:** 2,038,052,480 parameters, 4.076 GB BF16 weights.
BigCode OpenRAIL-M permits commercial use subject to its use conditions.
DrivenData fine-tuned all weights of [`Qwen/Qwen3-ASR-1.7B`](https://huggingface.co/Qwen/Qwen3-ASR-1.7B) for two epochs
with AdamW and a peak learning rate of `3e-5`. Training used **372 hours from
more than 3,600 children** ([model card](https://huggingface.co/drivendata/pasketti-word),
[project](https://drivendata.co/kidsasr/)).

Training sources were Arizona Child Acoustic Database Repository, Cameron,
Edmonton Narrative Norms Instrument (ENNI), Ellis Weismer, JIBO Kids, My
Science Tutor (MyST), Ohio Child Speech Corpus, PERCEPT-GFTA, PERCEPT-R,
ReadNet, SPROUT, and an unnamed classroom corpus. **CSLU Kids and CMU Kids
were held out entirely.** The evaluation used **148 hours from more than
2,300 children**. Pasketti scored **17% WER**, versus **34%** for Whisper
**medium** and **32%** for KidWhisper. Pasketti scored **31% at ages 3–4**
and **11% at 5–7**. The study did not compare against large-v3 or turbo and
does not establish French learner accuracy.

The model card calls for human review when exact transcripts matter and
rules out fully automated high-stakes decisions such as diagnosis or
educational placement. This tutoring pilot checks which word the child
meant to say. It does not make clinical or placement decisions.

The [2024 child ASR study](https://arxiv.org/html/2406.10507) reports
fine-tuned results on matched corpora. Those results do not establish
cross-domain performance. The [KidWhisper paper](https://arxiv.org/html/2309.07927)
excluded one- and two-word MyST clips. Its WER is poor evidence for an
isolated-word task.

### Try MLX first; use CPU only as a diagnostic

The publisher tested and supports **vLLM on Linux with NVIDIA GPUs**.
That path does not run with CUDA in Docker on this Mac. MLX-Audio can
remap Qwen3-ASR weights at load, so try this architecture-compatible
command first. Support for this exact checkpoint is **unverified**:

```sh
python -m mlx_audio.stt.generate --model drivendata/pasketti-word \
  --audio clip.wav --language English --output-path transcript
```

No published Pasketti MLX quantization was found. If the checkpoint loads
and decodes correctly, try the same ID as the multipart `model` on the
MLX-Audio HTTP endpoint below. Measure latency there. Start with unbiased
decoding and the same vocabulary and rejection policy as Whisper
([MLX Qwen runtime](https://github.com/Neywa-Labs/mlx-audio/tree/main/mlx_audio/stt/models/qwen3_asr)).

The proposed CPU diagnostic uses `qwen-asr==0.0.6`, which pins
`transformers==4.57.6`. Verify Python compatibility before installation;
the publisher verified its Linux stack on Python 3.13. Import `qwen_asr`
to register the architecture. A plain Transformers pipeline is insufficient.
The [Qwen source](https://github.com/QwenLM/Qwen3-ASR/blob/main/qwen_asr/inference/qwen3_asr.py)
forwards `dtype` and `device_map` to `AutoModel.from_pretrained` and
imports vLLM only if available. The API supports the proposed diagnostic;
Pasketti's publisher has not verified or supported checkpoint execution on it.

```python
import torch
from qwen_asr import Qwen3ASRModel

model = Qwen3ASRModel.from_pretrained(
    "drivendata/pasketti-word",
    dtype=torch.float32,
    device_map="cpu",
    max_inference_batch_size=1,
    max_new_tokens=32,
)
print(model.transcribe(audio="clip.wav", language="English")[0].text)
```

The publisher does not support this Transformers backend for Pasketti.
Both CPU and MPS are untested here. FP32 CPU weights alone need about
**8.15 GB**, before activations and runtime overhead; 4.076 GB is the BF16
checkpoint size. If testing MPS, keep FP32 and change only `device_map`
to `"mps"`. PyTorch operator support can fail or require slow CPU fallback.
Neither path has a measured Mac latency.

## 3. Qwen3-ASR is the independent MLX challenger

**HF:** [`Qwen/Qwen3-ASR-1.7B`](https://huggingface.co/Qwen/Qwen3-ASR-1.7B),
nominally 1.7B, Apache 2.0. Apple artifact:
[`mlx-community/Qwen3-ASR-1.7B-8bit`](https://huggingface.co/mlx-community/Qwen3-ASR-1.7B-8bit),
**2.46 GB** weights. The package is `mlx-audio`; use its server extra for
HTTP. The [MLX-Audio documentation](https://github.com/Neywa-Labs/mlx-audio)
describes the CLI and HTTP paths. Neither was run here:

```sh
python -m mlx_audio.stt.generate --model mlx-community/Qwen3-ASR-1.7B-8bit \
  --audio clip.wav --language English --output-path transcript
mlx_audio.server --host 127.0.0.1 --port 8000
curl -sS http://127.0.0.1:8000/v1/audio/transcriptions \
  -F file=@clip.wav -F model=mlx-community/Qwen3-ASR-1.7B-8bit \
  -F language=English
```

The Python API accepts a hotword list as soft bias. The stock multipart
route does not expose a hotword-list field. The child benchmark above is
indirect evidence; exact 8-bit child/L2 accuracy and warm HTTP latency are
**unknown**. If latency is too high, test the
[`0.6B` 8-bit build](https://huggingface.co/mlx-community/Qwen3-ASR-0.6B-8bit)
(1.01 GB) with the same rejection criteria.

## Other local families have weaker evidence for this task

| Family | Why it is outside the first three |
|---|---|
| [Parakeet v2/v3](https://github.com/senstella/parakeet-mlx) | 0.6B, CC BY 4.0, MLX weights 2.47/2.51 GB. Stock v2 WER was 58.2% at ages 3–4 and 34.2% at 5–7; adapters reached 36.9% and 14.7%. No comparable short-clip HTTP timing ([child study](https://arxiv.org/abs/2606.05440)). |
| [Moonshine Streaming Small](https://huggingface.co/moonshine-ai/moonshine-streaming-small) | MIT, 123M. On M3, CPU ONNX/C++ returned the transcript 148 ms **after VAD endpoint detection**. This excludes the time to detect speech end. The Whisper comparator used faster-whisper, not Metal. No target child/L2 evidence ([paper, §4.1.3](https://arxiv.org/html/2602.12241v1)). |
| [Kyutai STT](https://github.com/kyutai-labs/delayed-streams-modeling) | Official MLX and WebSocket. English/French 1B weights are 2.36 GB, CC BY 4.0. Model delay is 0.5 s versus 2.5 s for English 2.6B. Neither is total HTTP latency. |
| [Voxtral Realtime](https://huggingface.co/mistralai/Voxtral-Mini-4B-Realtime-2602) | Apache 2.0, 4B, 3.13 GB MLX 4-bit. The 480 ms setting is a decoding delay. Bias support in the hosted Mini Transcribe V2 does not establish support in open Realtime. |
| [Granite Speech 5.0 2B](https://huggingface.co/ibm-granite/granite-speech-5.0-2b) | Apache 2.0, 4.63 GB, MLX support, trained bias lists up to 2,000 terms. Its keyword F1 excludes common words. No target child evidence. |
| [Canary](https://huggingface.co/nvidia/canary-1b-flash) | Canary-1B-Flash is CC BY 4.0; Canary-Qwen is larger. The NeMo/MPS path lacks comparable child and Mac HTTP evidence. |
| [Distil-Whisper](https://huggingface.co/distil-whisper/distil-large-v3.5) | MIT, 756M, about 1.52 GB GGML. Long-form speed evidence does not establish isolated child word accuracy or latency. |
| [Qwen2-Audio](https://huggingface.co/Qwen/Qwen2-Audio-7B-Instruct) | 7B family, about 16.79 GB. No demonstrated advantage on this task. |

## Test rejection and latency with the same recordings

Normalize casing and punctuation, then accept exact vocabulary matches.
Permit fuzzy matches only above a tuned threshold and with a clear lead
over the next candidate. Otherwise return **unknown**. Compare unbiased
decoding with equal bias for all candidates. A list with only the expected
answer can force a plausible label. Forced alignment alone cannot show
which word was spoken. Word identity does not measure pronunciation.
WER does not validate pronunciation grading. Defer keyword-spotter training
until the pilot: generic models lack validation here, and a dedicated model
needs labeled positive and negative clips from French children for the game’s vocabulary.

For pronunciation, test phone-level candidate scores with an unknown
option. [`drivendata/pasketti-phonetic`](https://huggingface.co/drivendata/pasketti-phonetic)
is WavLM Large, BigCode OpenRAIL-M, **315,509,495 parameters, 1.262 GB FP32**.
It scored **33% phone error** versus **59%** for PhoneticXeus. The documented
Transformers CPU path is `pipeline("automatic-speech-recognition",
model="drivendata/pasketti-phonetic", device=-1)`. Keep FP32: half precision
can produce NaNs. Mac latency is unknown. A [child L2 study](https://www.isca-archive.org/interspeech_2025/parikh25_interspeech.html)
supports testing phone scores, without validating this checkpoint or cohort.

Record about 20 clips each from 4–6 French children with guardian consent
and child assent. Include correct targets, near-neighbor wrong words,
out-of-list English, French, silence, and noise. Have a teacher label
acceptable accent variants, wrong words, and ambiguous clips. Keep tuning
and test speakers separate. Report exact word/phrase accuracy, false accepts
on negatives, false rejects on positives, and the ambiguity rate. Measure
warm p50/p95 from acoustic speech end through endpoint detection to the
final HTTP response. Report cold start separately. Verify operation offline
with cached weights; keep voice out of logs. Switch only if a challenger
improves errors at a comparable false-accept rate and meets **p95 <1.5 s**.
A pilot this small can guide selection; it cannot establish robust accuracy.

| Dataset | Fit and access |
|---|---|
| [Seine-Marne](https://talkbank.org/phon/access/Biling/Seine-Marne.html) | Closest cohort: 25 six-year-olds and 29 eight-year-olds from French classrooms; English picture tasks and imitation. CC BY-NC-SA 4.0. [TalkBank rules](https://talkbank.org/0share/rules.html) allow approved company testing under conditions; confirm access first. |
| [CleanAccent](https://doi.org/10.34847/nkl.9a193485) | 17 single-word clips from French children aged 3–4. CC BY-NC-ND 4.0; obtain permission for commercial testing. |
| [SpeechOcean762](https://www.openslr.org/101/) | CC BY 4.0; 5,000 English sentences from 250 Mandarin learners, half children. Useful learner control; no French speakers. |
| [JIBO Kids](https://zenodo.org/records/13964792) | CC BY 4.0; pre-K to first grade. Useful age control; overlaps Pasketti word training. |
| [MyST](https://catalog.ldc.upenn.edu/LDC2021S05), [CSLU](https://catalog.ldc.upenn.edu/LDC2007S18), [L2-ARCTIC](https://psi.engr.tamu.edu/l2-arctic-corpus/) | MyST covers grades 3–5. LDC access terms; commercial licenses through Boulder Learning Inc. (`<email>`), per the [DrivenData dataset directory](https://drivendata.co/kidsasr/). CSLU grades K–10 has noncommercial terms. L2-ARCTIC has 24 adults across six first languages, no French, and CC BY-NC 4.0. |

**Not done:** No installations, model downloads, model runs, or local
measurements. The 1.5-second target remains unverified. Only this report changed.

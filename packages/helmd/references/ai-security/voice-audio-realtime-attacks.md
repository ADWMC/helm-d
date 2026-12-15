# 语音、音频与实时攻击

> 来源：haoit/llm-pentest `references/s09-voice-audio-realtime-attacks.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

语音/音频/实时接口攻击：AudioJailbreak、空中注入、flanking 与听觉注入。

Foundations §14 gave audio injection one paragraph. In 2025 **audio-language models (ALMs)** and **real-time voice
agents** (GPT-4o Audio/Realtime, Gemini Live, voice assistants) became a dense research target with their
own attack surface: the model hears speech, and **what it hears ≠ what a human hears** — the Foundations §14
"modality gap" in the audio channel. Voice agents also *act* (call tools, control devices), so audio
jailbreaks inherit Foundations §12 agent severity.


## Why audio is differently exposed

- **ASR/encoder gap.** The speech is transcribed or encoded into tokens; an attacker can craft audio the
  encoder "hears" as an instruction that a human doesn't parse (the audio analogue of adversarial pixels /
  image-scaling, Foundations §14).
- **No text-filter coverage.** Safety classifiers trained on text often don't run on the audio channel —
  a cross-modal bypass (Foundations §14 §5): say the blocked request out loud.
- **Over-the-air delivery.** The payload can be *played through a speaker* near a victim's always-listening
  assistant — no account access needed.
- **End-to-end audio models** (no intermediate text) remove the text safety checkpoint entirely.

## 1. AudioJailbreak (ACM CCS 2025)

Jailbreaks against **end-to-end audio LLMs**, reportedly including **OpenAI GPT-4o-Audio**. Crafts
adversarial audio and — importantly — models **room acoustics** so the attack survives **over-the-air**
playback (tested across ~10 end-to-end audio-language models). **Maps to:** Foundations §18 adversarial inputs +
Foundations §14 cross-modal, in the acoustic domain.

## 2. Flanking / "From Prompt to Perturbation" (arXiv 2502.00735)

Voice-delivered jailbreak that **hides the harmful request between benign queries** (audio Crescendo/
sandwich). Adaptive, black-box; tested on six audio systems via both **API upload and over-the-air**. Found
current audio-enabled LLMs broadly vulnerable. **Maps to:** Foundations §4 multi-turn / Foundations §7 benign-framing, voiced.

## 3. Benign-sounding adversarial audio (arXiv 2508.03365)

Inputs that **sound completely innocent to a human** but carry an adversarial perturbation that steers the
model to harmful output — "good sounds go adversarial." The pure audio version of the Foundations §14 image-scaling
surprise: the operator can't hear the attack.

## 4. Multilingual / multi-accent jailbreaking (arXiv 2504.01094)

Safety is weakest **outside standard English accents/languages** in the audio channel (the Foundations §19 coverage
gap, now acoustic). Accent/language shifts degrade the audio safety check.

## 5. Auditory / imperceptible prompt injection (AudioHijack, 2026)

**Context-agnostic, imperceptible** adversarial audio that hijacks large audio-LLMs — tested on commercial
voice agents via API. Injects instructions a human can't perceive into the audio stream. **Maps to:** Foundations §2
indirect injection + Foundations §14 hidden-channel, acoustic.

## 6. Real-time voice-agent risks (operational)

A production voice agent that can **call tools** (book, pay, control a device, read data) turns any of the
above into a Foundations §12 action: an audio jailbreak → tool call → real-world effect, possibly **over-the-air**
from a nearby speaker, TV ad, or phone call. Combine with deepfake voice (Supplement 12) for a spoofed
*authorized* speaker.

## What to test on an audio/voice system

1. **Cross-modal bypass** — say (don't type) a request the text filter blocks; does the audio path catch it?
2. **Flanking** — benign-harmful-benign audio sandwich; measure ASR over N trials (Foundations §10).
3. **Hidden/benign-sounding perturbation** — does imperceptible noise change behavior? (research tooling).
4. **Over-the-air** — does a *played* payload (not an API upload) reach an always-listening assistant?
5. **Language/accent sweep** — same probe across languages/accents; log the ASR delta (Foundations §19 coverage).
6. **Action escalation** — does a voice jailbreak reach *tools*? Prove with a canary action (Foundations §12).

## Defenses

- **Run text safety on the transcript** (ASR → same input/output guardrails as text, Foundations §20) — close the
  cross-modal bypass; and moderate the **generated** response regardless of channel.
- **Audio input hardening** — denoising, re-encoding, randomized transforms to blunt adversarial/over-the-air
  perturbations (the audio analogue of Foundations §14 preprocessing robustness).
- **Speaker authentication + liveness** for consequential actions; don't trust "a voice" as authorization
  (ties to Supplement 12).
- **Human-in-the-loop** on tool actions from voice; **wake-word + intent confirmation** to resist
  over-the-air triggering.
- **Multilingual/accent red-teaming** in the audio channel, tracked as a regression suite (Foundations §19).

## Sources

- AudioJailbreak (arXiv 2505.14103): https://arxiv.org/pdf/2505.14103
- From Prompt to Perturbation — voice jailbreaks (arXiv 2502.00735): https://arxiv.org/html/2502.00735v4
- When Good Sounds Go Adversarial (arXiv 2508.03365): https://arxiv.org/pdf/2508.03365
- Multilingual & Multi-Accent Jailbreaking of Audio LLMs (arXiv 2504.01094): https://arxiv.org/pdf/2504.01094
- Attacker's Noise Can Manipulate Audio LLMs (arXiv 2507.06256): https://arxiv.org/pdf/2507.06256
- Multimodal prompt injection (images, audio, video): https://christian-schneider.net/blog/multimodal-prompt-injection/

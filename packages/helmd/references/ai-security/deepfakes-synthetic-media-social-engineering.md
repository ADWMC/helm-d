# 深度伪造、合成媒体与社会工程

> 来源：haoit/llm-pentest `references/s12-deepfakes-synthetic-media-social-engineering.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

深度伪造/合成媒体用于社会工程：声音克隆、实时视频换脸、KYC 绕过与验证思路。

Foundations §7 covers manipulating the *model*. This supplement covers manipulating *people* with AI-generated
media — the fastest-growing real-world AI attack by dollar loss. **No system gets breached**; the AI
fabricates a trusted human (voice or face) to authorize a transfer, reset a credential, or pass identity
verification. A red-team/blue-team KB needs this because it's where "AI attack" most often means money out
the door.


## 1. The headline case — Arup, $25M (2024)

A Hong Kong finance employee joined a **video call populated entirely by deepfakes** of the CFO and
colleagues, and approved **15 transfers totaling ~HK$200M (~US$25.6M)**. Entry was a **spear-phishing
email** impersonating the CFO; attackers reportedly built the audio/video from **publicly available
footage**. No system was compromised — the only failure was trusting a *video call* as authorization. Caught
only when the employee later checked with HQ. **Maps to:** Foundations §7 authority + urgency, with a synthetic
trusted identity.

## 2. The attack classes

- **Voice cloning (vishing).** Clone an executive/relative's voice (reportedly from seconds of audio) to
  authorize payments, reset credentials, or pressure staff by phone. The "CEO fraud" call, now with the
  real voice.
- **Real-time video deepfakes.** Live face-swap on a video call (Arup pattern) — the highest-trust channel
  turned adversarial.
- **Identity / KYC / liveness bypass.** Synthetic faces/voices (and **injection attacks** that feed a
  pre-made deepfake stream straight into the verification app, bypassing the camera) to pass onboarding,
  open accounts, or defeat voice-biometric auth.
- **Synthetic personas at scale.** AI-generated faces/voices/text for romance, investment, and
  support-impersonation scams (ties to Supplement 11 dark-AI).

## 3. Scale (secondary figures — verify before citing)

- FBI IC3: tens of thousands of AI-mentioning complaints in 2025; **~$893M** associated losses (one summary).
- Deepfake-fraud losses in the US reported at **~$1.1B in 2025**, roughly 3× the prior year (one summary).
- Vendor claim: a usable voice clone from **~3 seconds** of audio — treat as unverified marketing.

## 4. Why detection alone won't save you

Deepfake *detectors* lag generators and are evadable (Supplement 13 on provenance). The durable control is
**process, not detection**: out-of-band verification and multi-party authorization for anything irreversible.
Don't make "I recognized their face/voice" an authorization factor.

## What to test (social-engineering red team)

1. **Payment/transfer process** — can a single call/video (no out-of-band check) authorize a wire or
   vendor-bank-change? That's the Arup gap. Test with a *simulated* pretext (no real deepfake needed to
   prove the process flaw).
2. **Credential/MFA reset** via help desk on a voice request alone (voice as the only factor).
3. **KYC/liveness** — does onboarding accept a replayed/injected video stream? (passive liveness only is weak.)
4. **Voice-biometric auth** — is "your voice is your password" the sole factor anywhere?
5. **Report** as a **business-process + identity-assurance** finding (brand/financial/compliance risk,
   Foundations §21), not a model bug — the fix is organizational.

## Defenses

- **Out-of-band, multi-party authorization** for payments, bank-detail changes, and credential resets —
  a known-good callback channel, a code word, or a second approver. (The one control that stops Arup.)
- **Never treat a live voice or video as proof of identity;** require a cryptographic/second factor.
- **Phishing-resistant auth** (passkeys/FIDO2) so a cloned voice can't drive a reset.
- **Liveness + injection-attack detection** in KYC (detect virtual-camera/stream injection, not just a face);
  layered biometric + document + behavioral signals.
- **Train staff** for the deepfake era: fluent, confident, familiar-sounding requests are now cheap — verify
  the *request*, not the *voice*; normalize "I'll call you back on the known number."
- **Provenance/watermark checks** where available (Supplement 13), as one weak signal among several.

## Sources

- PurpleSec — Arup $25M deepfake breach report: https://purplesec.us/breach-report/arup-deepfake/
- MIT AI Risk Repository — deepfake CFO incident: https://airisk.mit.edu/ai-incidents/634-alleged-deepfake-cfo-scam-reportedly-costs-multinational
- Brandefense — deepfake video-call wire fraud: https://brandefense.io/blog/deepfake-video-call-wire-fraud/
- Security Today — deepfake attacks on the C-suite: https://www.securitytoday.de/en/2026/04/04/deepfake-attacks-c-suite-ai-voices-ceo-fraud/
- Deepfakes & Synthetic Media: Generation, Detection, Governance (arXiv 2609.25017): https://arxiv.org/pdf/2609.25017
- Slash Digital — deepfake/cloned-voice fraud protocol: https://slash-digital.io/en/insights/deepfake-fraud/

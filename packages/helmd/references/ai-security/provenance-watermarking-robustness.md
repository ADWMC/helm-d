# 出处证明与水印鲁棒性

> 来源：haoit/llm-pentest `references/s13-provenance-watermarking-detection-robustness.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

内容出处与模型水印（C2PA、SynthID 等）及其鲁棒性、检测与规避的研究视角。

Organizations increasingly rely on **watermarks and provenance** to tell real from AI-generated content
(moderation, anti-deepfake, compliance). A red-teamer's job is to tell them how much that control is
actually worth. This supplement evaluates the **robustness** of these controls at a conceptual level — the
*classes* of weakness research has shown — so you can assess and advise, **not** a step-by-step evasion
guide. It pairs with Supplement 12 (deepfakes): provenance is the main proposed defense, and it's weaker
than people assume.


## 1. Three control types (and their fragility)

| Control | What it is | Structural weakness |
| **Metadata provenance (C2PA / Content Credentials)** | Signed metadata + cryptographic manifest attached to a file | It's *attached* metadata — **strip it and the signature is simply gone**; re-encoding, screenshotting, or format conversion drops it. Can also be **forged/replayed** onto other content. |
| **Embedded watermarks (SynthID, image/text/audio)** | Signal embedded in pixels/tokens/frequency, survives some transforms | More durable than metadata, but **not immune** — research reports high evasion under adaptive attack; robustness varies by modality and strength. |
| **Post-hoc AI detectors (text/image classifiers)** | A classifier guesses "AI or human" | **Evadable** (paraphrase, perturbation — Foundations §18) and prone to **false positives** (penalizing real authors); not reliable as a sole signal. |

## 2. What the research shows (robustness, not how-to)

- **Metadata is the easiest to lose.** C2PA/Content Credentials are signed but *detachable*; any pipeline
  that re-encodes or strips metadata removes provenance, and nothing cryptographic survives. Forgery/replay
  (attaching a valid-looking credential to unrelated content) is a documented concern — "authenticated
  contradictions" when provenance and watermark **desynchronize**.
- **Embedded watermarks are more robust but beatable.** An ICML-2025-cited study reported **>96% evasion
  across every scheme tested, including SynthID** (secondary report — verify against the paper). Separate
  work ("Removing the Watermark Is Not Enough") argues removal alone doesn't make output **forensically
  undetectable**, i.e. traces can remain — useful for *defenders* building layered forensics.
- **Detectors lag generators.** AI-text/image detectors are evadable and error-prone; treat any single
  detector as one weak signal, never proof.

## 3. The attacker goals this maps to

- **Pass off AI content as authentic** (disinformation, fraud, deepfakes — Supplement 12) by stripping/
  forging provenance.
- **Evade AI-content moderation/filters** (academic dishonesty, policy evasion) by defeating detectors
  (Foundations §18 evasion applied to the "is this AI?" classifier).
- **Desync attacks** — make provenance and watermark disagree so verifiers can't trust either.

## What to assess (for a client relying on provenance)

1. **Does their pipeline preserve provenance end-to-end?** Test whether normal operations (upload,
   re-encode, CDN transform, screenshot) **silently drop C2PA** — usually yes.
2. **Is provenance *verified*, and is forgery/replay checked?** A present credential isn't a valid one for
   *this* content.
3. **Watermark reliance** — is a single watermark/detector a **gate** (block/allow) or one **signal among
   many**? A gate is a false-sense-of-security finding.
4. **False-positive exposure** — does an AI-text detector penalize real users? (reputational/compliance risk.)
5. **Report** honestly: provenance/watermarking **raises cost, doesn't guarantee** authenticity; recommend
   layered forensics + process controls (Supplement 12), not detection as a single point of truth.

## Defenses / sound posture

- **Don't make a single watermark/detector a hard gate;** combine provenance + watermark + behavioral +
  process signals, and fail safe.
- **Verify, don't just read, C2PA** (check signature validity *and* binding to the actual content); expect
  stripping and design for its absence.
- **Durable, multi-modality watermarking** where authenticity matters, with monitoring for evasion.
- **Human/process verification** for high-stakes authenticity (the deepfake lesson, Supplement 12).
- **Measure detector false-positive rates** before deploying anything that penalizes users.

## Sources

- Authenticated Contradictions — provenance/watermark desync (arXiv 2603.02378): https://arxiv.org/pdf/2603.02378
- Removing the Watermark Is Not Enough — forensic stealth (arXiv 2605.09203): https://arxiv.org/pdf/2605.09203
- Deepfakes & Synthetic Media: Generation, Detection, Governance (arXiv 2609.25017): https://arxiv.org/pdf/2609.25017
- C2PA Content Credentials (overview): https://c2pa.org/
- Google SynthID (overview): https://deepmind.google/technologies/synthid/

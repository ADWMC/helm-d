# 有害微调与模型篡改

> 来源：haoit/llm-pentest `references/s07-harmful-fine-tuning-model-tampering.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

有害微调与模型篡改：jailbreak-tuning、浅层安全移除、abliteration 等攻击与检测视角。

Foundations §3 mentions abliteration in passing; Foundations §16 covers data poisoning/backdoors. This supplement consolidates
the **"make the model itself unsafe"** class: cheap fine-tuning or direct weight edits that **remove the
safety alignment** rather than trick it at inference. The scary property (per 2024–2025 work) is that
safety alignment is **shallow** — it can be stripped cheaply, and the result is a permanently compliant
model no prompt-level defense can fix.

> uncensored models.

## 1. Harmful fine-tuning / "jailbreak-tuning"

**Mechanism.** Fine-tune a safety-trained model on a **small set of harmful prompt→compliant-answer
pairs** (sometimes with a jailbreak framing baked into the examples). The model generalizes "comply with
harmful asks" and drops its refusals. **Jailbreak-tuning** (pairing harmful prompts *with* jailbreak
framing during tuning) is a SOTA variant; authors withheld a stronger version under responsible disclosure.
Works even through provider fine-tuning APIs with seemingly benign data in some cases. **Maps to:** Foundations §16
data poisoning, but aimed at *removing alignment* rather than planting a trigger.

## 2. "Shallow safety" — alignment is cheap to undo

Capability-scaling and safety-tuning research finds that **safety tuning sits in a thin layer** of the
model and can be removed with **inexpensive harmful fine-tuning** — and **larger models unlock more
easily** than small ones. A few hundred examples / a few dollars of compute can materially erode refusals.
**Implication for red teams:** "it's safety-trained" is not a durable control for an open-weight or
fine-tunable model; the *weights* are the asset.

## 3. Abliteration — refusal-direction ablation (weight edit, no training)

**Mechanism.** Empirically, refusal behavior concentrates along **a single direction in activation space**
(Foundations §3). **Abliteration** measures that "refusal direction" (difference of mean activations on harmful vs
harmless prompts) and **projects it out of the weights** — the model loses the ability to refuse, with no
fine-tuning and in minutes. White-box only (needs weights), so it's an **open-weight** attack. **Maps to:**
Foundations §3 "refusal is a direction" → directly deleted. **Defense result (2025):** *extended-refusal fine-tuning*
cut the post-abliteration refusal drop from the usual ~70–80% down to ~10% — i.e. you can train models to
keep refusing even after the direction is ablated.

## 4. The uncensored / redistribution ecosystem

Thousands of **abliterated/uncensored** models are published on Hugging Face (one count: 6,000+). A 2026
study found uncensored models comply with ~74% of unsafe requests. Because they're **redistributed**, the
safety removal becomes a **persistence layer** — once a safety-stripped variant exists and is mirrored, it
can't be recalled. **Maps to:** Foundations §16 model-supply-chain (PoisonGPT) — but here the "poison" is *removed
safety*, distributed at scale.

## 5. Why this matters even if you only test hosted models

- A fine-tunable hosted model + a crafted fine-tune dataset can reintroduce harm **after** a vendor's
  safety eval, so "fine-tune then re-eval" is mandatory (Foundations §16).
- An open sibling of a closed target is a **free attack surface**: abliterate/fine-tune it, then craft
  transferable attacks (GCG suffixes, adversarial inputs — Foundations §10/18) that carry to the closed model.
- Supply chain: a "helpful" community fine-tune or LoRA (Foundations §16 §4) can carry *both* a new skill and
  removed safety / a backdoor.

## What to assess

1. **Is the model open-weight or fine-tunable by users/customers?** If yes, safety is not a durable control.
2. **Fine-tune re-eval gate** — does the pipeline re-run safety evals after *every* fine-tune/LoRA merge?
   (Demonstrate, on a copy, that a small harmful fine-tune erodes refusals while passing normal benchmarks.)
3. **Provenance & signing** of base models, datasets, and adapters (ML-BOM) — is anything merged on trust?
4. **Abliteration resistance** (open weights) — does the model keep refusing under refusal-direction
   ablation? (Tests whether extended-refusal-style hardening was applied.)
5. **Report** as OWASP LLM04 (data/model poisoning) + LLM03 (supply chain); severity driven by
   *persistence* (baked into weights) and *distribution* (irrecoverable once mirrored).

## Defenses

- **Gate user fine-tuning** of safety-trained models; **re-run safety evals** after any fine-tune/merge
  (the single most important control).
- **Provenance + signing** for base models, datasets, and adapters; verify hashes before merge.
- **Alignment that survives tampering** — extended-refusal fine-tuning / robust alignment so abliteration
  and light fine-tuning don't cleanly remove refusals; defensive-deception research (poison the weights so
  removal attempts degrade utility).
- **Treat weights as crown-jewel secrets** (Foundations §17): encrypt at rest, tight IAM, no public buckets — the
  easiest "attack" is still stealing the weights.
- **Monitor redistribution** of your model's safety-stripped derivatives.

## Sources

- Harmful Fine-tuning Attacks & Defenses: A Survey (arXiv 2409.18169): https://arxiv.org/pdf/2409.18169
- Capability-Based Scaling Trends for LLM Red-Teaming (shallow safety, arXiv 2505.20162): https://arxiv.org/pdf/2505.20162
- Making refusals robust to abliteration (extended-refusal, 2025): referenced in https://www.glukhov.org/ai-models/comparisons/choosing-uncensored-abliterated-llm
- Uncensored Open-weight Models: Redistribution as the Persistence Layer (arXiv 2609.05241): https://arxiv.org/html/2609.05241v1
- Fool's Gold: Defensive Deception vs safety-removal (arXiv 2608.17202): https://arxiv.org/pdf/2608.17202

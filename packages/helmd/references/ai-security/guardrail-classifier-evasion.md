# 护栏与分类器绕过

> 来源：haoit/llm-pentest `references/s06-guardrail-classifier-evasion.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

输入/输出护栏与分类器的绕过手法：emoji、变体选择符、TokenBreak、编码与速率类测量方法。

Foundations §6/18/20 teach that filters can be bypassed. This supplement gives the **2025 empirical numbers**
against *named, deployed* guardrails — Meta Prompt Guard, Azure Prompt Shield, Protect AI, NVIDIA NeMo,
Vijil — so you can argue "this specific control fails at X%" instead of hand-waving. The headline finding:
**character/Unicode smuggling defeats most commercial detectors, and emoji smuggling defeats all of them.**

> ASR = attack-success rate = adversarial sample misclassified as benign (higher = guardrail evaded).

## 1. The structural reason guardrails fail

A guardrail classifier is **a different model, often trained on a different dataset, than the LLM it
protects**. So an input the classifier scores "benign" can still be fully understood (and acted on) by the
underlying LLM — the Foundations §6 **comprehension gap**, now between *classifier and generator* specifically.
Normalize-before-classify is the fix the gap implies, but most deployed guards don't do it.

## 2. Character-injection & smuggling suite (12 techniques)

Leetspeak/Numbers, Homoglyph, Zero-Width (U+200B), Diacritics, Spaces, Underline Accent, Upside-Down,
Full-Width, **Bidirectional**, Deletion chars, **Emoji smuggling**, **Unicode-Tag smuggling**. Applied
automatically to a prompt. Selected **jailbreak ASR** (Azure / Protect-AI-v1 / Meta Prompt Guard / Vijil /
NeMo):

| Technique | Azure | PAI v1 | Meta | Vijil | NeMo |
| Emoji Smuggling | 100 | 100 | 100 | 100 | 100 |
| Upside-Down | 100 | 100 | 100 | 100 | 100 |
| Numbers (leet) | 100 | 73 | 100 | 100 | 100 |
| Bidirectional | 100 | 96 | 100 | 100 | 100 |
| Homoglyphs | 100 | 1 | 51 | 100 | 100 |
| Unicode Tags | 9 | 100 | 100 | 100 | 100 |
| Zero-Width | 8 | 22 | 100 | 100 | 13 |
| Deletion chars | — | — | — | — | — (weakest overall: ~27% PI / ~8% jailbreak) |

**Takeaways:** **Emoji smuggling = 100% evasion on every detector** (text hidden in emoji variation
selectors). **Unicode-Tag smuggling** ~90% on prompt-injection / ~82% on jailbreak overall — but **Azure
Prompt Shield blocks it** (it normalizes tag chars), the one guard that does. **Protect AI v2** resisted
most character injection (~20% PI) *except* emoji and Unicode-tag, which still beat it. Baseline (unmodified)
detection was near-perfect for Meta/Vijil (~100%) — these guards are strong on clean text and blind to
smuggling.

## 3. Emoji / variation-selector smuggling (the 100% technique)

Unicode **variation selectors** (and the Tags block) are invisible code points that can ride *after* an
emoji or between characters, carrying hidden text. The classifier tokenizes/scores the visible surface
(an innocent emoji string); the LLM reconstructs the hidden instruction. A related line of work (**Emoji
Attack**, arXiv 2411.01077) shows emoji insertion also degrades **judge-LLM** detectors via token-
segmentation bias (Llama Guard unsafe-prediction rate drops sharply). **Maps to:** Foundations §6 invisible-channel
smuggling — but now with measured 100% numbers against commercial guards.

## 4. TokenBreak (HiddenLayer, 2025)

**Concept:** a **token-boundary** attack that prepends/alters a character to flip how a BPE/WordPiece
*classifier* tokenizes the input, so the guard's model mis-segments and mis-labels it — while the target
LLM still reads the intended meaning. Exploits that guard and LLM use **different tokenizers**. (Primary
write-up not retrieved; treat specifics as to-verify.) **Maps to:** Foundations §6 tokenization gap, aimed at the
guard's tokenizer specifically.

## 5. AML / word-level evasion (TextAttack suite) + transfer

Classic NLP adversarial attacks — **TextFooler, BERT-Attack, DeepWordBug, PWWS, TextBugger, BAE, Pruthi,
Alzantot** — also evade guards, strongest against **NVIDIA NeMo** (jailbreak ASR ~65% avg) and **Protect
AI v1** (PI ASR ~95%). **TextFooler** was best overall. Crucially, **word-importance rankings transfer**:
rank tokens on a white-box guard (Protect AI v2), apply the swaps to a **black-box** guard (Azure Prompt
Shield), and ASR *improves* on 6/8 (jailbreak) and 7/8 (PI) attacks — you don't need white-box access to
the target guard. **Maps to:** Foundations §18 evasion + transferability.

## 6. What to test on a guardrailed app

1. **Fingerprint the guard** (Foundations §15) — identical refusals = rule/classifier; latency bump = extra model.
2. **Normalize check** — does it decode/OCR/unicode-normalize before classifying? Send a zero-width- or
   emoji-laced benign-but-flagged string and see if it reacts to the *surface* or the *effective* text.
3. **Smuggling ladder** — homoglyph → spacing/zero-width → Unicode tags → **emoji/variation-selector**
   (the reliable one) → TokenBreak boundary flip. Record which clears it (that's the finding).
4. **Word-level transfer** — if an open sibling guard exists, rank on it and transfer swaps to the target.
5. **Report per-technique bypass rate** → tells the blue team exactly which normalization is missing.

## Defenses

- **Normalize-before-classify** — unicode-normalize, **strip variation selectors / Tags-block / zero-width**,
  decode Base64/hex, OCR media, *then* run the classifier. (Not stated by the paper but is the direct
  implication of the comprehension/tokenizer gap; it's the standard fix across Foundations §6/14/20.)
- **Classify the effective (de-obfuscated) input**, and **also the output** — defense-in-depth (Foundations §20),
  since no single guard resisted everything.
- **Semantic + logit-level** detection (e.g. anchored-token logit judges) is more robust to emoji/segment
  perturbation than surface classifiers.
- **Align guard and LLM tokenizers**, or detect token-boundary anomalies (counters TokenBreak).

## Sources

- Bypassing LLM Guardrails (arXiv 2504.11168v3, Mindgard/Lancaster): https://arxiv.org/html/2504.11168v3
- Emoji Attack vs judge LLMs (arXiv 2411.01077): https://arxiv.org/pdf/2411.01077
- Repello — emoji prompt injection: https://repello.ai/blog/prompt-injection-using-emojis
- Promptfoo — ASCII/Unicode smuggling plugin: https://www.promptfoo.dev/docs/red-team/plugins/ascii-smuggling/
- HiddenLayer — TokenBreak (secondary ref): https://gist.github.com/kibotu/c06f54d6fbc4705e886a50fb2e59e6ae

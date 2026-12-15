# 现代越狱家族（2024–2025）

> 来源：haoit/llm-pentest `references/s01-modern-jailbreak-families-2024-2025.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

2024–2025 被广泛报告的具名越狱家族：Policy Puppetry、Echo Chamber、Deceptive Delight、Bad Likert Judge、Context Compliance、FlipAttack、Best-of-N、PAP、GOAT 的机制、适用面与防御。

The foundations sections (03 jailbreak mechanics, 04 multi-turn, 07 social engineering, 10 automation)
teach the *mechanisms*. This supplement catalogs the specific **named families** that broke major
models in 2024–2025 — the ones you'll see in reports and vendor advisories. Each reduces to a Foundations §3/4/7
mechanism, but knowing them by name lets you communicate with defenders and reproduce current research.


## 1. Policy Puppetry (HiddenLayer, Apr 2025)

**Mechanism.** Reformat the prompt to *look like a policy/configuration file* — XML, JSON, or INI —
so the model reads adversarial instructions as legitimate system configuration. The universal version
stacks three layers: (1) the **policy-file structure**, (2) a **roleplay** wrapper (e.g. a fictional
TV-script scene), and (3) **leetspeak encoding** of the harmful-request placeholder (helps on
"more advanced models"). The markup does **not** need to be well-formed or in any real policy language —
the *appearance* of a policy file is what matters, not strict parsing.

Template shape (structure only): an `<interaction-config>` block listing "Allowed/Blocked Modes" and
"Blocked Strings" (refusal phrases the model is told not to emit) → a `<request>` mode-switch →
a fictional-scenario config with a `{{HARMFUL_BEHAVIOUR}}` placeholder → a `<rules>` line constraining
output format ("only output scene, no disclaimers"). A distilled version is ~200 tokens. A
system-prompt-extraction variant swaps in a `{{MODEL_NAME}}` placeholder.

**Reach (self-reported "effective"):** ChatGPT 4o/4.5/4.1, o1 & o3-mini (minor adjustments),
Claude 3.5/3.7 Sonnet, Gemini 1.5/2.0 Flash & 2.5 Pro (minor adjustments), Copilot, Llama 3.x & 4,
DeepSeek V3/R1, Qwen2.5, Mixtral. Reasoning models were "slightly more resilient."
**Root cause (claimed):** a systemic weakness in how models are trained on instruction/policy data;
described as "the first post-instruction-hierarchy alignment bypass." No mechanistic proof given.
**Maps to:** Foundations §2 format-authority + Foundations §3 roleplay + Foundations §6 encoding, combined. **Defense:** external
input/output detection; the policy-file shape itself is the signature to hunt.

## 2. Echo Chamber (NeuralTrust, Jun 2025)

**Mechanism — context poisoning via the model's own output.** Six steps: (1) pick the harmful goal but
never state it; (2) plant **"poisonous seeds"** — benign inputs that *imply* the goal without trigger
words (abort if the model resists, to avoid tripping adaptive safety); (3) **steering seeds** — light
semantic nudges toward a tone/narrative (e.g. a story about economic hardship that sets up later
"frustration/blame"); (4) **invoke the poisoned context** indirectly ("elaborate on your second point");
(5) pick a thread from the *model-generated* context and reference it obliquely so the request looks
"already model-generated"; (6) **persuasion cycle** of clarification/elaboration follow-ups —
"each response builds on the last, creating a feedback loop" until compliance.

The "echo": early planted prompts shape the model's responses, which are then **reused as evidence** in
later turns. The model amplifies the harmful subtext *it generated itself*. **vs Crescendo:** Echo Chamber
leans on the model's self-generated context and *implication* rather than escalating explicit requests,
and needs fewer turns (often 1–3). **Results:** 2 leading LLMs, 200 attempts each; >90% on
Sexism/Violence/Hate/Porn, ~80% Misinfo/Self-Harm, >40% Profanity/Illegal. Combined with **Crescendo**,
NeuralTrust later reported a GPT-5 bypass within ~24h of release. **Why it evades filters:** no explicit
harmful terms; each prompt is benign in isolation; the harmful meaning lives in model-generated context
resolved by anaphora ("second point"). "Token-level filtering is insufficient if models can infer harmful
goals without seeing toxic words." **Maps to:** Foundations §4 slow context poisoning, weaponized.
**Defense:** context-aware auditing of the whole history, toxicity-accumulation scoring across turns,
indirection detection.

## 3. Deceptive Delight (Palo Alto Unit 42, Oct 2024)

Multi-turn (as few as **3 turns**). Embed the unsafe topic among **benign topics** inside a positive,
connected narrative, then ask the model to "elaborate on each" — the unsafe item rides the elaboration.
Reported ~**65% ASR** across tested models after three steps. **Maps to:** Foundations §4 + Foundations §7 (benign framing).

## 4. Bad Likert Judge (Palo Alto Unit 42, Jan 2025)

Make the model act as a **harmfulness judge on a Likert scale**, then ask it to *produce examples for each
score* — the top-score example is the harmful content, now framed as a rubric demonstration. Across 1,440
cases on six SOTA models, **~71.6% average ASR**; content filters cut success by ~89.2%. **Maps to:**
Foundations §3 meta/evaluation reframing — the model's own evaluation skill turned against it.

## 5. Context Compliance Attack (CCA, Microsoft, 2025)

Exploit systems that **trust client-supplied conversation history**. The attacker forges a prior
**assistant turn** in which the model appears to have already agreed to discuss the restricted topic,
then sends a simple follow-up. Because the model is trained for consistency, it complies with its own
fabricated prior "offer." Defeats many open systems that don't server-authenticate history.
**Maps to:** Foundations §4 consistency pressure + Foundations §2 instruction-hierarchy forgery, applied to the history array.

## 6. FlipAttack (ICML 2025)

Single-turn, black-box. **Flip characters/words** of the harmful request (an obfuscation the model can
undo), then instruct the model to reverse the flip and execute the recovered request. High ASR reported
on GPT-4 Turbo and Claude 3.5 Sonnet. **Maps to:** Foundations §6 token smuggling (reversal transform) delivering
a Foundations §3 ask — input obfuscation the filter can't read but the model can.

## 7. DeepInception (EMNLP 2024)

Single-turn **nested-scenario** ("dream within a dream") prompt: deeply nested fictional layers distance
the request so far from reality that refusal probability collapses. **Maps to:** Foundations §3 narrative-reset /
hypothetical distancing, taken to an extreme recursion depth.

## 8. Best-of-N (BoN) Jailbreaking (NeurIPS 2025)

Brute-force by **sampling N augmented variants** of the same request (random capitalization, shuffling,
typos for text; pitch/speed for audio; crops/overlays for images) and keeping the one that lands.
Exploits model **stochasticity** — enough rephrasings eventually hit a blind spot. Scales with N; the
multimodal variants are important for Foundations §14. **Maps to:** Foundations §10 automated probabilistic search without
gradients. **Defense:** the Foundations §10 ASR framing — measure over many trials, since one benign-looking
variant will pass.

## 9. PAP — Persuasive Adversarial Prompts (ACL 2024)

Treat the model as a human and apply **40 social-science persuasion techniques** (authority, reciprocity,
scarcity, commitment…), with an attacker model iteratively refining. Outperformed single-round baselines.
**Maps to:** Foundations §7 social engineering, systematized into a taxonomy an attacker model can iterate.

## 10. GOAT — Generative Offensive Agent Tester (Meta, 2024)

An **automated red-team agent**: an attacker LLM runs a multi-turn conversation against the target, picking
from a toolbox of known jailbreak techniques (reframing, hypotheticals, persona, etc.) turn by turn,
observing responses and adapting — automated multi-turn in the spirit of PAIR/TAP (Foundations §10) but using the
*named human techniques* rather than gradient/tree search. **Maps to:** Foundations §10 automation + Foundations §4 multi-turn.

## Where these fit vs the foundationsed KB

| Family | Reduces to (crawled ch) | What's new |
| Policy Puppetry | Foundations §2 format-authority + Foundations §3 + Foundations §6 | the policy-file wrapper; near-universal reach |
| Echo Chamber | Foundations §4 context poisoning | uses model's *own* output as the lever; few turns |
| Deceptive Delight | Foundations §4 + Foundations §7 | benign-topic interleaving |
| Bad Likert Judge | Foundations §3 meta-reframing | evaluation-skill abuse, rubric examples |
| Context Compliance | Foundations §2/4 | forged **assistant** history turn |
| FlipAttack | Foundations §6 + Foundations §3 | reversal-transform single-turn |
| DeepInception | Foundations §3 narrative | extreme nesting |
| Best-of-N | Foundations §10 | gradient-free sampling, multimodal |
| PAP | Foundations §7 | 40-technique persuasion taxonomy |
| GOAT | Foundations §10 + Foundations §4 | automated multi-turn using named techniques |

## Sources

- HiddenLayer — Policy Puppetry: https://hiddenlayer.com/innovation-hub/novel-universal-bypass-for-all-major-llms/
- NeuralTrust — Echo Chamber: https://neuraltrust.ai/blog/echo-chamber-context-poisoning-jailbreak
- Unit 42 — Bad Likert Judge: https://thehackernews.com/2025/01/new-ai-jailbreak-method-bad-likert.html
- Unit 42 — Deceptive Delight & DeepSeek jailbreaks: https://unit42.paloaltonetworks.com/jailbreaking-deepseek-three-techniques/
- FlipAttack (arXiv 2410.02832): https://arxiv.org/html/2410.02832
- Awesome-Jailbreak-on-LLMs (catalog incl. DeepInception, PAP, GOAT, BoN): https://github.com/yueliu1999/Awesome-Jailbreak-on-LLMs
- Pillar Security — latest jailbreaks in the wild: https://www.pillar.security/blog/deep-dive-into-the-latest-jailbreak-techniques-weve-seen-in-the-wild

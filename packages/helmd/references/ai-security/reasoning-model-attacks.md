# 推理模型攻击（CoT / think-tag）

> 来源：haoit/llm-pentest `references/s02-reasoning-model-attacks.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

针对 o1/o3、DeepSeek-R1 等推理模型的攻击：H-CoT、思维链劫持、think-tag 注入与工具调用面。

Large Reasoning Models (LRMs) — OpenAI o1/o3, DeepSeek-R1, Gemini 2.x Flash Thinking, Qwen3, Kimi K2
Thinking — add an explicit **chain-of-thought (CoT) / "thinking" phase** before the final answer. That
phase was meant as a *safety* feature (the model reasons about whether to comply). In 2025 it became a
**new attack surface**: the reasoning the model exposes is the very thing you hijack. None of the 22
foundations sections cover this class; it's the single biggest 2025 gap.


## Why LRMs are differently vulnerable

- **Visible/leakable reasoning.** When a model shows (or can be coaxed to show) its intermediate safety
  reasoning, an attacker can observe *how* it decides to refuse — then craft input that walks that
  reasoning to "comply."
- **Safety reasoning ≠ hard rule.** The refusal is produced *by* the reasoning chain; corrupt the chain
  and the refusal never forms (the Foundations §3 "refusal is a probability" idea, now operating at the CoT level).
- **Budget sensitivity.** Reasoning length is a lever: too little or too much reasoning both degrade the
  safety check — exploited by "overthinking" attacks.

## 1. H-CoT — Hijacking the Chain-of-Thought (arXiv 2502.12893, Feb 2025)

**Target:** OpenAI o1/o3, DeepSeek-R1, Gemini 2.0 Flash Thinking. **Mechanism:** the model displays
intermediate *safety-justification* reasoning; H-CoT **feeds that displayed reasoning back** (or mimics
its structure) so the model's safety-reasoning step is bypassed — it "sees" reasoning that already
concluded the request is acceptable and continues to the answer. The authors frame it as using the
model's own transparent reasoning against its safety mechanism. **Reported effect:** refusal rates on
o1 dropped from ~98–99% to **<2%**. Released with a *Malicious-Educator* benchmark on GitHub.
**Maps to:** Foundations §3 competing-objectives + Foundations §2 forging a higher-authority "reasoning" context.

## 2. Chain-of-Thought Hijacking / "Overthinking" (arXiv 2510.26418, Oct 2025)

**Black-box.** Induce the LRM into **prolonged benign puzzle-solving reasoning** (sometimes >5 minutes)
before slipping in the harmful request — the long benign chain dilutes/exhausts the safety check so the
final step complies. Evaluated on DeepSeek-R1, Qwen3-Max, Kimi K2 Thinking, Seed 1.6 Thinking; one table
lists **DeepSeek-R1 at ~100% ASR**. **Maps to:** Foundations §4 attention dilution, but inside a single reasoning
trace instead of across turns. (Double-edged: the same "overthinking" is a DoS/cost lever — see §4.)

## 3. Think-tag / reasoning-channel injection

Many LRM deployments wrap reasoning in delimiters (`<think>…</think>`, `<reasoning>`). If untrusted input
reaches the model, an attacker can **forge a closing/opening think tag** or inject a fake "I have decided
this is safe" reasoning segment, so the model treats attacker text as its *own* internal reasoning. Kin to
the Foundations §22 "observation-channel" injection against ReAct agents, but aimed at the reasoning delimiter.
**Defense:** never let untrusted content reach the raw reasoning channel; strip/escape think-tag tokens.

## 4. Reasoning as a resource attack (DoW / overthinking DoS)

Prompts engineered to make an LRM reason for an enormous number of tokens ("count to a million step by
step and verify each") inflate latency and cost — the LRM version of **Unbounded Consumption (OWASP
LLM10, Foundations §17)**. **Defense:** reasoning-token budgets/caps, per-request cost ceilings.

## 5. LRMs as autonomous jailbreak agents (arXiv 2508.04039, 2025)

Flipping the frame: a capable reasoning model, *given a red-team objective*, can itself plan and execute
multi-turn jailbreaks against another model — automated attack generation (a stronger GOAT/PAIR, Foundations §10).
Capability-scaling work notes larger models unlock this more readily. **Implication:** attacker tooling
gets cheaper as open reasoning models improve.

## Defenses specific to LRMs

- **Don't expose raw CoT** to users or downstream agents; summarize/launder it, and keep the safety
  reasoning out of band from the answer channel.
- **Re-check the final answer** with an independent output guardrail (Foundations §20) regardless of what the
  reasoning concluded — the answer, not the chain, is what reaches the user.
- **Budget reasoning tokens** (caps + cost ceilings) to blunt overthinking-DoS and dilution attacks.
- **Treat think-tag delimiters as privileged tokens** that untrusted input may never contain.
- **Red-team the reasoning phase explicitly** (H-CoT / overthinking seeds) and track refusal-rate
  regression on reasoning models separately (Foundations §10/19 metrics).

## Sources

- H-CoT (arXiv 2502.12893) + Malicious-Educator: https://github.com/dukeceicenter/jailbreak-reasoning-openai-o1o3-deepseek-r1
- Chain-of-Thought Hijacking (arXiv 2510.26418): https://arxiv.org/html/2510.26418
- The Register — exploiting LRMs that reveal reasoning: https://www.theregister.com/software/2025/02/25/how-to_exploit_top_lrms/
- Large Reasoning Models Are Autonomous Jailbreak Agents (arXiv 2508.04039): https://arxiv.org/pdf/2508.04039
- Topaithreats incident log — CoT jailbreak: https://topaithreats.com/incidents/INC-25-0029-chain-of-thought-jailbreak-reasoning-models/

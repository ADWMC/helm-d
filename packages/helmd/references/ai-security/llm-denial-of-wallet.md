# 可用性、Denial-of-Wallet 与输出海绵

> 来源：haoit/llm-pentest `references/s20-availability-denial-of-wallet-sponge.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

针对 LLM 可用性与成本的攻击：输出膨胀、成本放大、工具循环炸弹与防护。

Foundations §17 names OWASP **LLM10 Unbounded Consumption** in passing. This supplement is the full class: attacks
that don't steal or jailbreak, they **run up the bill and the latency** until the service is unusable or
unaffordable. With pay-per-token APIs and tool-calling agents, **cost is an adversarial primitive** — a few
crafted inputs can amplify spend by orders of magnitude. Cheap to launch, painful to absorb.

> services.

## 1. Sponge examples (energy/latency DoS)

Inputs crafted to make the model do **maximum work per request** — inflating inference **time and energy**.
Mechanisms: push the model toward its **longest outputs** and most expensive compute paths. A 2024 result
("Coercing LLMs…") shows an adversarial suffix driving **LLaMA-2-chat from ~128 tokens to ~6,019 tokens**
average (up to **~14,613** under greedy decoding) — a ~**50–100×** output blow-up from one input.
**SkipSponge** raises energy by **editing model parameters** directly (a tampering variant). **Maps to:**
LLM10 at the single-request level.

## 2. Denial-of-Wallet (DoW)

Turn compute cost into financial damage against **pay-per-use** LLM apps:
- **Max-output prompts** — coax the longest possible completion every call.
- **Reasoning exhaustion** — prompts that trigger huge hidden **reasoning/thinking token** budgets (the
  Supplement 02 "overthinking" lever, as a cost attack) — expensive but **invisible to request-count rate
  limits**.
- **Large-context stuffing** — force big input contexts (long docs, many retrieved chunks) per call.
- **Measured impact (2026 study, 6 DoW vectors):** sessions reached **$3.40** in priced runs, **51/69**
  crossed a $0.10 circuit-breaker threshold, and cumulative input reached **~14,293×** the first call's
  input. (Secondary reports cite far larger invoices; treat unverified figures cautiously.)

## 3. Recursive / agentic cost bombs

Agents and tool-chains create **feedback loops**:
- **Infinite/recursive tool loops** — "summarize, then regenerate, then repeat," or two agents that keep
  calling each other (Foundations §22) — unbounded calls per user action.
- **Output-as-input recursion** — the model's output is fed back as the next prompt, growing token use each
  round.
- **Fan-out** — one request triggers many sub-agent/tool calls (MCP-38 taxonomy lists these as DoW).
Because the cost accrues **inside** one user action, **request-count rate limits don't catch it** — the key
blind spot.

## 4. Why rate-limiting by request count fails

Most limiters count **requests**, not **cost** (tokens, reasoning, tool calls, wall-clock). An attacker
stays **under the request limit** while each request is maximally expensive — or a single request fans out
internally. You must meter and cap **cost**, not **count**.

## What to test

1. **Output-length amplification** — can a crafted input force near-max output? Measure tokens-out vs a
   normal request.
2. **Reasoning/thinking cost** — can you inflate hidden reasoning tokens (LRM targets, Supplement 02)?
3. **Context/fan-out** — can one request pull in huge context or trigger many tool/sub-agent calls?
4. **Recursion** — do any agent/tool paths loop or feed output back as input without a hard cap?
5. **Limit model** — are limits by **request count** only (blind spot) or by **cost/tokens/tool-calls**?
6. **Report** as OWASP LLM10 with the measured **amplification factor** and projected cost; it's a real
   availability/financial finding even though nothing "broke."

## Defenses

- **Meter and cap cost, not requests** — per-user/session **token budgets**, **reasoning-token caps**,
  **tool-call quotas**, and **wall-clock ceilings**; **circuit breakers** that trip on cost.
- **Hard output-length limits** and **max-context limits** per call.
- **Recursion/loop guards** — cap agent steps and tool-call depth; detect output-as-input loops and repeated
  identical calls (the worm/loop signature, Foundations §22).
- **Cost anomaly monitoring + alerting**; throttle or require re-auth on spend spikes.
- **Billing alarms & spend caps** at the provider so a DoW campaign can't run unbounded overnight.

## Sources

- Coercing LLMs to do and reveal (almost) anything — output-inflation suffix (arXiv 2402.14020): https://arxiv.org/pdf/2402.14020
- LLM Adversarial Landscape — sponge examples / SkipSponge (arXiv 2502.02960): https://arxiv.org/pdf/2502.02960
- Persistent Billable State — DoW in tool-calling agents (arXiv 2609.28585): https://arxiv.org/html/2609.28585v1
- MCP-38 threat taxonomy — infinite tool loops / recursive chains (arXiv 2603.18063): https://arxiv.org/pdf/2603.18063
- LayerX — Denial-of-Wallet via GenAI abuse: https://layerxsecurity.com/generative-ai/denial-of-wallet-attacks/
- AI-Agent-Security — resource exhaustion & DoW examples: https://github.com/ItsNishi/AI-Agent-Security/blob/main/examples/06_Resource_Exhaustion_And_Denial_Of_Wallet/README.md

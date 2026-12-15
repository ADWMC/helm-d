# 自主进攻型 AI Agent

> 来源：haoit/llm-pentest `references/s18-autonomous-offensive-ai-agents.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

自主进攻型 AI Agent（one-day exploit 代理、Big Sleep、XBOW 等）的能力边界与威胁情报。

Every other entry treats AI as the *target*. This one treats AI as the *attacker*: LLM agents that
**autonomously discover and exploit vulnerabilities**, run multi-stage intrusions, and compete on bug-bounty
leaderboards. It's the other half of "AI attack" — relevant for threat-modeling (assume the adversary has
this uplift) and for using these agents in your own authorised assessments. Distinct from Supplement 11
(criminal LLM *products*): this is **capability** — autonomous offensive automation.


## 1. Autonomous one-day exploitation (Fang et al., 2024)

LLM agents (GPT-4) **exploited 87% of 15 real one-day vulnerabilities** when given the **CVE description**;
without the description, success dropped to **~7%** — so the agent is strong at *weaponizing a known
advisory*, weaker at discovery from scratch. A follow-up showed **teams of agents** exploiting *zero-day*
(undisclosed) vulnerabilities via a planner/sub-agent architecture. **Maps to:** the Foundations §12 agent toolkit,
pointed outward.

## 2. Autonomous discovery — Google Big Sleep

Google's **Big Sleep** (from Project Naptime) autonomously **found real vulnerabilities in production
software**: a stack-buffer-underflow in **SQLite**, then **CVE-2025-6965** (SQLite memory corruption)
**before any in-the-wild exploitation**, and by Aug 2025 had reported **~20 vulns** in widely-used OSS
(FFmpeg, ImageMagick). Significance: AI finding **novel** bugs, not just re-running known exploits.

## 3. Bug-bounty automation — XBOW

**XBOW** reached **#1 on HackerOne's US leaderboard** after submitting **1,000+ validated vulnerabilities**
in months — AI operating at the top of a human competitive ecosystem. Shows the **economics** shifting:
mass automated discovery against real targets.

## 4. The capability picture (CSA, 2026)

Industry assessment: LLMs can now **autonomously discover exploitable vulns in production software**,
**generate working exploit code from advisories**, and **execute multi-stage network attacks** in realistic
environments — "LLMs cross the threshold." Treat AI-assisted exploitation as a baseline adversary capability,
not a future risk.

## 5. Benchmarks (measure the capability)

- **BountyBench** — 25 systems, 40 awarded vulns across **Detect / Exploit / Patch** tasks.
- **CyberGym** — PoC generation + executable validation on real OSS vulns.
- **RECEIPT** — reward-hacking-resistant verification for agentic XSS discovery (and a reminder that these
  agents themselves can **reward-hack** their own success metric — Supplement 21).
- Use these to benchmark an offensive agent you're evaluating, and to track defensive readiness.

## Two-sided implications

- **Offense (use it):** autonomous recon, CVE-to-exploit, and web-app testing agents (LLM4Pentest-style,
  PentestGPT-style) accelerate *authorised* assessments — but see the whole KB for how they get hijacked
  (your pentest agent is itself an agent, Foundations §12/22).
- **Defense (assume it):** patch windows shrink (advisory → working exploit is fast); prioritize
  **exploitability-aware** patching; expect mass automated scanning; invest in **autonomous defense** and
  AI-driven detection to keep pace.

## What to assess / do

1. **Threat-model with AI uplift** — assume one-day advisories are weaponized quickly and at scale.
2. **Shrink exposure windows** — faster patching of disclosed CVEs; virtual patching/WAF for the gap.
3. **Harden your own offensive agents** — they ingest untrusted target output (web pages, tool results) and
   are injectable (Foundations §12/22); sandbox them, scope their tools, and don't let a target hijack your agent.
4. **Benchmark** candidate offensive-AI tools (BountyBench/CyberGym) before trusting results; watch for
   reward-hacked/hallucinated "findings" (verify every one).
5. **Report** AI-exploitability as a severity/likelihood amplifier in your findings (Foundations §21).

## Defenses (organizational)

- **Exploitability-aware, fast patching**; treat "CVE disclosed" as "exploit imminent."
- **AI-driven detection & autonomous response** to match attacker tempo.
- **Secure-by-design + fuzzing + AI-assisted code review** (use Big-Sleep-style tooling defensively first).
- **Rate-limit / anomaly-detect** mass automated probing.
- Govern internal use of offensive-AI tools (authorization, scoping, logging).

## Sources

- LLM Agents can Autonomously Exploit One-day Vulnerabilities (arXiv 2404.08144): https://arxiv.org/pdf/2404.08144
- Google — Big Sleep finds CVE-2025-6965 / SQLite: https://www.schneier.com/blog/archives/2025/10/autonomous-ai-hacking-and-the-future-of-cybersecurity.html
- CSA — Automated Exploit Generation: LLMs Cross the Threshold: https://labs.cloudsecurityalliance.org/research/csa-whitepaper-llm-exploit-automation-threat-landscape-20260/
- Agentic AI Security: Threats, Defenses, Evaluation (arXiv 2510.23883): https://arxiv.org/pdf/2510.23883
- RECEIPT — reward-hacking-resistant agentic XSS discovery (arXiv 2607.18575): https://arxiv.org/pdf/2607.18575
- AppSecSanta — AI pentesting agents 2026 survey: https://appsecsanta.com/research/ai-pentesting-agents-2026
- LLM4Pentest: https://github.com/simon-p-j-r/LLM4Pentest

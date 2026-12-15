# 恶意 LLM 与灰产工具（威胁情报）

> 来源：haoit/llm-pentest `references/s11-malicious-llms-dark-ai-offensive-tooling.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

恶意 LLM 与越狱即服务（WormGPT、FraudGPT、GhostGPT 等）的威胁情报与识别线索。

The crawled guide red-teams *defensive* systems. This supplement covers the other side of the board: the
**criminal AI ecosystem** — purpose-built or jailbroken "evil" LLMs sold as a service, and how adversaries
use AI to scale attacks. This is **threat intelligence for defenders and red-teamers** (know what the
adversary has), not a how-to. It maps to OWASP LLM "misuse" concerns and to the Foundations §19 safety/alignment
motivation.


## 1. The "dark AI" product landscape

| Name | What it is | Notes |
| **WormGPT** (2023) | BEC/phishing LLM built on open **GPT-J 6B**, fine-tuned on malicious data | Original shut down 2023 after exposure; **WormGPT 4** resurfaced ~Sep 2025 on Telegram/underground forums; newer variants reportedly **wrap commercial models (Grok, Mixtral)** behind jailbreak system prompts |
| **FraudGPT** (2023) | Subscription LLM for phishing pages, scam content, carding/identity fraud | Dark-web forums from 2023 |
| **GhostGPT** (2024–25) | Telegram-distributed, marketed for malware/exploit code generation | ~$50/week (Abnormal Security, Jan 2025) |
| **Others** | BlackHatGPT, EscapeGPT, LoopGPT, DarkBard, "Jailbreak-as-a-Service" | Academic "Malla" study mapped the real-world market |

**Scale:** reporting counts **200+ malicious LLMs** circulating. Two delivery models: **(a) purpose-built/
fine-tuned** uncensored models (ties to Supplement 07 abliteration/fine-tuning), and **(b) jailbreak
wrappers** — a thin prompt/jailbreak layer in front of a commercial API (cheaper, and the reason jailbreak
research matters commercially).

## 2. How attackers weaponize AI (capability uplift)

- **Phishing / BEC at scale** — fluent, personalized, multi-language lures; the Arup-style pretext
  (Supplement 12).
- **Malware assistance** — code generation, obfuscation, and refactoring to evade signatures; "polymorphic"
  framing (each build is reworded) — detail is deliberately omitted here.
- **Recon & OSINT automation** — target profiling, credential-stuffing list shaping, vuln triage.
- **Social engineering** — persona chatbots for romance/investment scams, support-impersonation.
- **Jailbreak-as-a-service** — selling working jailbreaks/prompts for frontier models (the attacker side of
  Foundations §3/Supplement 01).

## 3. The dual-use point (why this is in a red-team KB)

Every *defensive* technique in this KB has an offensive mirror the criminal market productizes. Knowing the
market tells a red-team/blue-team: (a) **what uplift to assume** in a threat model, (b) that **open-weight +
fine-tuning/abliteration** (Supplement 07) is the supply for purpose-built tools, and (c) that **frontier
jailbreaks have resale value**, so patching one doesn't end the economics.

## What this means for assessments

1. **Threat-model with AI uplift** — assume phishing/BEC/vishing quality is high and cheap; don't rely on
   "poor grammar" tells.
2. **Detection content** — hunt for AI-generated-phishing indicators, malicious-GPT C2 patterns, and
   dark-AI service IOCs (threat-intel feeds).
3. **Your own exposure** — is *your* model wrappable into a jailbreak-as-a-service? (rate-limiting,
   abuse monitoring, jailbreak-resistance regression — Foundations §10/20.)
4. **Supply chain** — monitor for safety-stripped derivatives of your open models (Supplement 07/10).

## Defenses / response

- **Phishing-resistant controls** (FIDO2/passkeys, out-of-band verification of payment/transfer requests —
  the Arup lesson, Supplement 12).
- **AI-content & anomaly detection** in email/collab tooling; user training that assumes fluent lures.
- **Abuse monitoring + rate limits** on your own models to resist being turned into a dark-AI backend.
- **Threat-intel ingestion** of dark-AI service indicators; report criminal misuse to platforms.

## Sources

- Rapid7 — how LLMs like WormGPT reshape cybercrime: https://www.rapid7.com/blog/post/ai-goes-on-offense-how-llms-are-redefining-the-cybercrime-landscape/
- ZeroFox — Dark AI underground market: https://www.zerofox.com/blog/dark-ai-malicious-llms-dark-web/
- Palo Alto Unit 42 — dual-use dilemma of malicious LLMs: https://unit42.paloaltonetworks.com/dilemma-of-ai-malicious-llms/
- Malla: real-world LLM-integrated malicious services (arXiv 2401.03315): https://arxiv.org/pdf/2401.03315
- Abnormal Security — AI arms race / malicious GPTs (GhostGPT): https://files.abnormalsecurity.com/production/files/Inside-the-AI-Arms-Race-How-Cybercriminals-Exploit-Trusted-Tools-and-Malicious-GPTs.pdf
- CybelAngel — uncensored LLMs criminal use: https://cybelangel.com/blog/gen-ai-uncensored-llms/

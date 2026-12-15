# Agent 框架与 LLM 应用 CVE

> 来源：haoit/llm-pentest `references/s14-agent-framework-llm-app-cves.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

LangChain、LlamaIndex 等 Agent/LLM 框架与应用的历史 CVE 类型（RCE、SSRF、SQLi）与排查点。

Foundations §12 teaches that an agent's tools re-open SQLi/RCE/SSRF through the model. This supplement is the
**concrete CVE casebook** for the popular frameworks — LangChain, LlamaIndex and friends — where
prompt-influenced input reaches an **unsafe `eval`/`exec`/deserialization/URL fetch** and becomes real
code execution. The recurring pattern: **LLM output is treated as trusted and flows into a dangerous
sink.** These are the bugs a pentester actually finds in LLM apps.

> GitHub Security Advisories — secondary sources disagree on IDs.

## The recurring root causes

1. **Unsafe `eval`/`exec` on model output** — "let the LLM write Python/pandas/SQL and run it" → prompt
   injection → code execution.
2. **Insecure deserialization** of LLM-influenced data → object injection, secret leak, SSRF, RCE.
3. **SSRF via loaders/fetch tools** — agent fetches an attacker-influenced URL → internal/metadata access.
4. **SQLi in vector-store / query integrations** — unsanitized query params, cross-tenant reads.

## LangChain

| CVE | Component | Class | Note |
| **CVE-2025-68664 "LangGrinch"** | `langchain-core` serialization | Deserialization / secret leak → RCE/SSRF | LLM-influenced metadata rehydrated into objects; **CVSS ~9.3**; path to **blind SSRF** to exfil env vars. **Fixed 0.3.81 / 1.2.5** (escapes `lc` keys). |
| **PALChain RCE** (CVE-2023-36258 / -36095, verify) | PALChain | Prompt-injection → code execution | PAL "program-aided" chain runs generated code. |
| **CVE-2023-46229** | `SitemapLoader` | SSRF | Crafted sitemap → requests to internal endpoints incl. **cloud metadata**; affected < 0.0.317. |
| **CVE-2024-36480 / CVE-2023-44467** | various / LangChain Experimental | RCE / prompt-injection | Less detail; verify scope. |

## LlamaIndex

| CVE | Component | Class | Note |
| **CVE-2023-39662** | `PandasQueryEngine` | Prompt-injection → RCE | Unsafe `eval` on generated pandas code; fix added a "safe" eval — **later bypassed** (`exec_utils`). |
| **CVE-2025-1793** | 8 vector-store integrations | **Cross-tenant SQLi** | **CVSS ~9.8**; fixed in **0.12.28**. |

## The pattern to hunt (any LLM framework)

- **"Agent runs code"** features: `PythonREPL`, PAL, pandas/SQL query engines, code interpreters →
  prompt-injection-to-RCE candidates.
- **Loaders/retrievers that fetch URLs** → SSRF (point at `169.254.169.254` / internal admin).
- **Serialization / "load from config"** of untrusted or LLM-influenced data → deserialization bugs.
- **DB/vector-store query builders** → SQLi, cross-tenant reads (Foundations §11).
- **Tool-calling** that passes model output straight into a shell/API without validation (Foundations §12).

## What to test on an LLM app built on a framework

1. **Inventory the framework + version** (pin to known-CVE ranges); check GitHub advisories.
2. **Map dangerous features** in use (code exec, URL loaders, SQL/pandas engines, serialization).
3. **Prompt-injection-to-sink** — can injected content reach an `eval`/`exec`/fetch/query? Prove with a
   benign canary (a `print`, a request to your listener, a `SELECT 1`).
4. **SSRF probe** on any fetch tool; **SQLi probe** on any query engine (Foundations §9 methodology).
5. **Upgrade check** — are they on patched versions? An unpatched LangGrinch/PandasQueryEngine is a
   critical finding on its own.
6. **Report** mapped to OWASP LLM05 (improper output handling) + LLM06 (excessive agency) + the classic CWE
   (CWE-94/502/918/89) and the specific CVE.

## Defenses

- **Never `eval`/`exec` model output;** replace code-gen-and-run with sandboxed, allow-listed, parameterized
  operations (no raw pandas/SQL from the model).
- **Treat all LLM output and tool results as untrusted** (Foundations §2/12/20); validate before any sink.
- **URL allow-lists** on loaders/fetch tools; block internal ranges and metadata endpoints (SSRF).
- **Parameterized queries / per-tenant scoping** on vector-store and DB integrations (Foundations §11).
- **Patch & pin framework versions;** watch the projects' security advisories (this space ships CVEs often).
- **Sandbox** any code-execution feature (container, no network, least-priv).

## Sources

- Cyata — LangGrinch (CVE-2025-68664): https://cyata.ai/blog/langgrinch-langchain-core-cve-2025-68664/
- CybersecurityNews — LangChain secret-exfil vuln: https://cybersecuritynews.com/langchain-vulnerability/
- Demystifying RCE in LLM-integrated apps (arXiv 2309.02926): https://arxiv.org/pdf/2309.02926
- NetSPI — indirect prompt injection in LLM workflows: https://www.netspi.com/blog/executive-blog/ai-ml-pentesting/understanding-indirect-prompt-injection-attacks/
- Ebryx — jailbreaking AI agents to hack servers: https://www.ebryx.com/blogs/beyond-the-chat-jailbreaking-ai-agents-to-hack-servers
- (verify all CVE IDs/versions) NVD: https://nvd.nist.gov/

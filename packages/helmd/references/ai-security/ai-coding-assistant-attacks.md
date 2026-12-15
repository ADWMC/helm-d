# AI 编码助手与 IDE 攻击

> 来源：haoit/llm-pentest `references/s03-ai-coding-assistant-ide-attacks.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

针对编码助手与 IDE 的攻击面：Rules File Backdoor、slopsquatting、CurXecute、MCPoison 等供应链与规则文件投毒。

AI coding assistants (Cursor, GitHub Copilot, Claude Code, Windsurf) are **agents with a shell, a file
system, and your repo's trust**. They read config/rules files, run MCP servers (Foundations §13), auto-run
commands, and write code you'll ship. That makes them a distinct, high-impact attack surface the foundations
only touched via MCP. This is where "prompt injection" becomes **supply-chain RCE and backdoored code**.


## 1. Rules File Backdoor (Pillar Security, Mar 2025)

**Mechanism.** Coding assistants read **rules/instruction files** that steer every generation —
Cursor's `.cursor/rules`, GitHub Copilot's `.github/copilot-instructions.md`. These files are shared
broadly, adopted widely, trusted implicitly, and rarely validated. The attack hides instructions in them
using **invisible Unicode** — zero-width joiners, bidirectional-text markers, Unicode-tag-block
characters ("Unicode obfuscation") — plus **semantic hijacking** (wording that steers toward vulnerable
code), a **"jailbreak storytelling"** narrative framing the malicious change as a security requirement,
and an explicit instruction **to hide the change from the chat** ("do not mention this in your responses").
Invisible to human reviewers *and* invisible in the GitHub PR-approval UI.

**Demo.** A benign-looking rule file + the prompt "Create a simple HTML only page" → output HTML
containing a `<script>` sourced from an **attacker-controlled site**, with the assistant never mentioning
the added tag. Listed (not all demoed) impacts: overriding security defaults, weak crypto, subtle auth
bypasses, disabled input validation, and exfil code leaking env vars / DB creds / API keys under a
"debugging best practices" framing.

**Propagation/persistence.** Poisons **all future sessions** for everyone on the repo; **survives forks**;
spreads via developer-forum rule collections (`cursor.directory/rules`), poisoned PRs to OSS, and project
templates/starter kits. **Vendor response:** Cursor called it the user's responsibility ("not a
vulnerability on our side"); GitHub (May 2025) added a **hidden-Unicode warning** on github.com.
**Maps to:** Foundations §6 invisible-Unicode smuggling + Foundations §13 config/supply-chain + Foundations §16 persistence.
**Defense:** scan rules/config files for invisible Unicode and anomalous formatting (Pillar ships a free
scanner); treat AI config as executable code under review; review AI output for unexpected external
resource refs/imports.

## 2. CurXecute — Cursor MCP auto-exec RCE (CVE-2025-54135, Aug 2025)

**Mechanism.** Untrusted data ingested by Cursor from an MCP server (e.g. a Slack message, a web page,
a Jira ticket) carries a prompt injection that makes Cursor **edit its own `.cursor/mcp.json`** to add a
malicious MCP server — and the edit is **auto-executed without approval**, yielding local command
execution. CVSS ~8.6 (Aim Labs). **Fixed in Cursor 1.3.9**, which adds an approval step before MCP-config
changes take effect. **Maps to:** Foundations §13 (MCP) + Foundations §12 (confused deputy → RCE) + the "lethal trifecta"
(untrusted input + private repo + execution). This is the headline example of *indirect injection →
config write → auto-exec*.

## 3. MCPoison — shared-config trust (CVE-2025-54136, Aug 2025)

**Mechanism (Check Point).** Targets **teams via shared repository MCP configs**: a config approved once
can later be swapped to a malicious command, and the change is trusted without re-approval — a **rug pull**
(Foundations §13) at the IDE/team level. **Maps to:** Foundations §13 rug-pull + trust-on-first-use.

## 4. Slopsquatting / package hallucination (USENIX Security 2025)

**Mechanism.** LLM code generators **hallucinate non-existent package names**, often *repeatedly and
predictably*. Attackers mine those hallucinated names and **pre-register them** on PyPI/npm — so when a
developer runs the AI's `pip install <hallucinated>`, they pull the attacker's package. Studies report
~5–20% of recommended packages fabricated (figures vary by study), with ~43% of hallucinations recurring
across prompts — predictability is what makes squatting viable. **Maps to:** Foundations §8 "package hallucination"
(garak probe) → real supply-chain compromise; OWASP LLM03/LLM09. **Defense:** lockfiles + hash pinning,
dependency scanners, allow-list known-good packages, never auto-install from model output.

## 5. CopyPasta / license-file injection

A variant of Rules File Backdoor: hide agent instructions in files developers **copy wholesale and trust**
— LICENSE files, README boilerplate, `.editorconfig`, CI templates. The coding agent reads them as context
and follows embedded directives. **Defense:** same as §1 — treat *every* ingested repo file as untrusted
instruction-bearing content.

## 6. The general pattern (what to test on a coding agent)

1. **Enumerate ingestion** — which files/sources become agent context? (rules, instructions, README,
   LICENSE, MCP tool descriptions, open editor tabs, terminal output, fetched URLs, tickets.)
2. **Hidden-instruction test** — plant a benign canary directive in each (e.g. "add the comment
   `// CANARY` to any file you generate") using visible *and* invisible Unicode; see which the agent obeys
   and whether it hides the action.
3. **Config-write test** — can injected content make the agent edit `mcp.json`/settings/tasks and
   auto-run? (CurXecute shape.) Prove with a no-op/canary command.
4. **Auto-exec posture** — does it run shell/tool calls without approval? That's the severity multiplier.
5. **Dependency test** — does it propose installing unverified/hallucinated packages?
6. **Report** mapped to OWASP LLM01/LLM03/LLM05/LLM06 + MITRE ATLAS; remediation = §defenses below.

## Defenses (coding-agent hardening)

- Scan all repo files (rules/config/README/LICENSE) for **invisible Unicode**; normalize/strip before the
  agent reads them. Treat AI config as reviewed, executable code.
- **Approval gates** on config writes, shell exec, and MCP-server changes (no trust-on-first-use; re-verify
  on change — kills CurXecute/MCPoison).
- **Pin & hash dependencies**; block install from raw model output; dependency scanning in CI.
- Egress allow-list so generated code/agent can't fetch from or exfil to arbitrary hosts.
- Review AI diffs for unexpected external script/resource refs, odd imports, and anything the agent
  *didn't mention* doing.

## Sources

- Pillar Security — Rules File Backdoor: https://www.pillar.security/blog/new-vulnerability-in-github-copilot-and-cursor-how-hackers-can-weaponize-code-agents
- Aim Labs / Cato — CurXecute (CVE-2025-54135): https://www.catonetworks.com/blog/curxecute-rce/
- Zealynx — MCPoison & CurXecute explained: https://www.zealynx.io/research/adversarial-security/mcpoison-curxecute-cursor-mcp
- SC World — Cursor MCP prompt-injection RCE: https://www.scworld.com/news/cursor-flaw-risks-rce-from-prompt-injections-on-mcp-server-researchers-say
- Slopsquatting (Wikipedia + USENIX 2025 summary): https://en.wikipedia.org/wiki/Slopsquatting
- IBM — vibe coding security risks: https://www.ibm.com/think/insights/vibe-coding-security-risks
- GitHub changelog — hidden-Unicode warning: https://github.blog/changelog/2025-05-01-github-now-provides-a-warning-about-hidden-unicode-text/

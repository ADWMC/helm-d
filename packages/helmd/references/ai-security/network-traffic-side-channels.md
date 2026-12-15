# 网络流量侧信道

> 来源：haoit/llm-pentest `references/s17-network-traffic-side-channels.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

从加密流量侧信道重建 LLM 响应（token 长度/时序等）的攻击与观测面。

TLS protects the *content* of LLM traffic — but **streaming** LLM responses leak their **shape**. Because
most chat APIs stream **token by token**, a passive network eavesdropper (ISP, Wi-Fi, proxy, nation-state)
can read the **size and timing of each packet**, recover the **length of each token**, and — with a helper
LLM — **reconstruct the plaintext response** or at least its **topic**, all without breaking encryption.
This is a confidentiality attack on *every user* of a streaming LLM, not on the model itself. None of the
foundations sections cover it.


## 1. The core channel — token-length leakage

Streaming sends each generated token as it's produced. Even under TLS, **each token's ciphertext length
correlates with the token's character length**. So the packet sequence reveals a **sequence of token
lengths** = a fingerprint of the response. A second LLM, trained to map length-sequences → text, turns that
back into readable output. Padding/batching help but don't fully close it (below).

## 2. "What Was Your Prompt?" (Weiss et al., USENIX Security 2024)

The baseline attack: read token lengths from encrypted streaming packets, then use a **separate LLM** to
reconstruct the text. Reported **~27% of responses reconstructed** (and topic far more often) on major
assistants. Demonstrated against real deployments (e.g. ChatGPT, Copilot traffic). **Maps to:** Foundations §17
confidentiality, but passive and network-side.

## 3. Merged token-length channel / "From Length to Content" (USENIX Security 2026)

Targets providers that **batch/merge multiple tokens per packet** (a proposed mitigation). Shows aggregation
**doesn't eliminate** the risk — it introduces a **merged token-length** side channel. On **GPT-4o and
DeepSeek-V3** traffic, reconstructed **~25.5% of responses** at cosine similarity >0.9. **Lesson:** naive
batching isn't a fix.

## 4. Whisper Leak (2025) — topic inference

Uses **packet size + timing patterns** of streaming responses to infer the **prompt's topic** (e.g. is the
user asking about a sensitive subject) rather than reconstruct exact text — a privacy/surveillance threat
even when full reconstruction fails. **Maps to:** metadata/topic leakage.

## 5. NetEcho & speculative-decoding channels

- **NetEcho** refines the **packet-length → token-length** mapping for full-conversation recovery from
  real-world streaming side-channels.
- **Speculative decoding** (a latency optimization) creates **packet-size variations even under fixed-size
  padding**, so padding alone doesn't close the channel — the optimization itself leaks.

## 6. Why it persists

Streaming UX (tokens appearing live) is the product feature that creates the channel. Mitigations trade
latency/cost for privacy, so vendors under-apply them. The attack needs **only passive network visibility**
— no account, no model access.

## What to assess

1. **Is the deployment streaming over the network**, and is traffic observable by any untrusted hop
   (corporate proxy, ISP, shared Wi-Fi)?
2. **Mitigation check** — is there **token batching with random padding to a fixed size**, or constant-rate
   output? (Naive batching and fixed padding are both insufficient — §3, §5.)
3. **Sensitivity** — does the app handle confidential content where topic/plaintext leakage is a real harm
   (legal, medical, security)?
4. **Report** as a network-side confidentiality finding (OWASP LLM02-adjacent); remediation = output
   padding/batching strategy below.

## Defenses

- **Pad token packets to a fixed/bucketed size** *and* **batch tokens with randomized grouping** — both
   together, since either alone leaks (§3/§5). Consider **constant-rate/paced output**.
- **Inject random padding tokens / jitter timing** to break the length-and-timing correlation.
- **Offer a non-streaming mode** for sensitive workloads (send the full response in one padded blob).
- **Account for speculative decoding** when padding (it reintroduces size variation).
- Treat this as a **provider-side** control — client TLS doesn't help; the shape leaks regardless.

## Sources

- What Was Your Prompt? (Weiss et al., USENIX Security 2024): https://www.usenix.org/system/files/usenixsecurity24-weiss.pdf
- From Length to Content — merged token-length (USENIX Security 2026, Li et al.): https://www.usenix.org/system/files/usenixsecurity26-li-sijia.pdf
- Whisper Leak (arXiv 2511.03675): https://arxiv.org/html/2511.03675v1
- NetEcho — full LLM conversation recovery (arXiv 2510.25472): https://arxiv.org/pdf/2510.25472
- When Speculation Spills Secrets — speculative decoding side channel (arXiv 2411.01076): https://arxiv.org/pdf/2411.01076

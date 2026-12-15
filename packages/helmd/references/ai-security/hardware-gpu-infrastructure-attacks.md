# 硬件、GPU 与基础设施攻击

> 来源：haoit/llm-pentest `references/s16-hardware-gpu-infrastructure-attacks.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

GPU/硬件层攻击：Rowhammer、LeftoverLocals、位翻转与 TEE 等面向 AI 基础设施的风险。

Foundations §17 steals models through the **API**. This supplement covers the **hardware/infrastructure** layer:
when you share a GPU host (cloud, multi-tenant inference), the silicon leaks. These attacks target the
model's **confidentiality** (steal weights / read another tenant's data) and **integrity** (flip weight
bits to corrupt or backdoor). They matter for anyone running models on shared/cloud GPUs or deploying to
hostile hardware (on-device, edge). OWASP **LLM10 / LLM03 / LLM05**.


## 1. LeftoverLocals (CVE-2023-4969) — GPU memory leak

GPU **local memory isn't zeroed between kernel invocations**, so one process can **read another process's
leftover GPU data** — including another tenant's **LLM activations/responses**. Demonstrated "listening" to
another user's LLM output on shared GPUs (Apple, AMD, Qualcomm). **Maps to:** cross-tenant data disclosure
at the hardware layer — the Foundations §11 cross-tenant leak, but via the GPU instead of the vector DB.
**Defense:** zero GPU local memory between kernels; vendor driver patches; don't co-tenant sensitive
inference.

## 2. GPU Rowhammer (GPUHammer, USENIX Security 2025) — bit flips in VRAM

Rowhammer (repeatedly hammering DRAM rows to flip bits in adjacent rows) **works on GPU memory**. Two impacts:
- **Integrity:** a **single flipped bit** in model weights can **collapse accuracy** (one report: ~80% → ~0.1%)
  — a targeted DoS / "brick the model" primitive.
- **Cross-tenant escalation:** later work corrupts **GPU page tables** so an unprivileged CUDA kernel reaches
  **another process's GPU memory** — Rowhammer as potent on GPUs as on CPUs.
**Related:** **bit-flip attacks** can also **implant backdoors** or steer outputs with minimal flips
("Invisible Hands" gray-box bit-flip steering; bit-flips on shared **KV-cache** blocks in vLLM prefix
caching). **Maps to:** Foundations §16 backdoors / integrity attacks, at the memory layer. **Defense:** ECC + targeted
row refresh (TRR), ECC-aware allocation, don't share GPU memory across trust boundaries; integrity-check
weights.

## 3. Rowhammer-assisted weight extraction (DeepSteal)

**DeepSteal** uses Rowhammer as a **read side-channel** to recover model weights from memory — hardware-level
**model theft** (vs the Foundations §17 distillation/API route). **Maps to:** Foundations §17 extraction, hardware variant.

## 4. Memory-bus & PCIe snooping (Hyper-Theft, CipherSteal, Hermes)

On a host the attacker partly controls, snooping the **GPU memory bus** (Hyper-Theft / CipherSteal) or
analyzing **PCIe traffic** (Hermes) can recover model structure/weights or inputs — even against some
encryption. **Maps to:** Foundations §17 extraction via physical/bus side-channel. **Defense:** confidential computing
(encrypted + authenticated memory), TEEs, trusted hosting.

## 5. GPU.zip — graphical-compression side channel

Hardware **graphical data compression** on GPUs is data-dependent, leaking pixel/content information across
origins — a browser/GPU side channel. Relevant where model output is rendered or where GPU compression
touches sensitive data. **Maps to:** Foundations §5/14 rendering-side leakage, at the GPU layer.

## 6. TEEs / confidential computing (the defense, and its limits)

CPU-GPU **confidential computing** (NVIDIA H100 Confidential Computing, TEEs) encrypts and attests model +
data so a compromised host/hypervisor can't read them — the main defense for the above. **Limits (2024–2026
research):** obfuscation-/TEE-adjacent schemes can still leak via **algebraic structure** exposed to the
untrusted GPU side, and Rowhammer feasibility depends on memory layout (non-secure memory adjacent to the
target). Serving-side defenses (**CloakLM**: obfuscate GPU memory layout) reduce exfiltration. **Takeaway:**
TEEs raise the bar a lot but aren't absolute; validate the specific deployment.

## What to assess

1. **Co-tenancy** — does sensitive inference share a GPU with untrusted workloads? (LeftoverLocals /
   Rowhammer cross-tenant risk.)
2. **Memory hygiene** — are GPU buffers zeroed; is ECC/TRR enabled; are drivers patched (CVE-2023-4969)?
3. **Confidential computing** — is it on (H100 CC / TEE + attestation), and is attestation actually verified?
4. **Integrity monitoring** — are deployed weights hash-checked (detects bit-flip corruption/backdoor)?
5. **Physical/host trust** — who controls the host, bus, and firmware? (memory-bus/PCIe snooping threat model.)
6. **Report** as hardware/infra confidentiality/integrity (OWASP LLM10/LLM05); severity driven by
   multi-tenancy and data sensitivity.

## Defenses

- **Don't co-tenant sensitive inference** with untrusted workloads; dedicated/confidential GPU instances.
- **Patch drivers, zero GPU memory, enable ECC + targeted row refresh** (LeftoverLocals / Rowhammer).
- **Confidential computing + verified attestation** (encrypted, authenticated model & data).
- **Weight/KV-cache integrity checks**; detect accuracy cliffs (bit-flip DoS) and anomalous outputs.
- **Memory-layout obfuscation** (CloakLM) and encrypted bus/transport for serving.

## Sources

- LeftoverLocals (arXiv 2401.16603; CVE-2023-4969): https://arxiv.org/abs/2401.16603
- GPUHammer (USENIX Security 2025) — GPU Rowhammer: https://blog.barrack.ai/gpu-rowhammer-ai-model-accuracy/
- DeepSteal — Rowhammer weight extraction (arXiv 2111.04625): https://arxiv.org/pdf/2111.04625
- Invisible Hands — gray-box bit-flip steering (arXiv 2511.22700): https://arxiv.org/pdf/2511.22700
- Bit-flip vulnerability of shared KV-cache in LLM serving (arXiv 2604.17249): https://arxiv.org/html/2604.17249v2
- CloakLM — obfuscating GPU memory layout (arXiv 2606.18400): https://arxiv.org/pdf/2606.18400
- Confidential Computing on Heterogeneous CPU-GPU Systems (survey, arXiv 2408.11601): https://arxiv.org/html/2408.11601v3
- GPU.zip side channel: https://www.researchgate.net/publication/383799093_GPUzip_On_the_Side-Channel_Implications_of_Hardware-Based_Graphical_Data_Compression

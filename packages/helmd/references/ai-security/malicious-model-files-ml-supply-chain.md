# 恶意模型文件与 ML 供应链

> 来源：haoit/llm-pentest `references/s10-malicious-model-files-ml-supply-chain.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

模型文件与 ML 供应链风险：pickle RCE、Sleepy Pickle、nullifAI、ShadowLogic 等。

Foundations §16 poisons *training data*; Foundations §13 poisons *MCP tools*. This supplement covers the **model file itself**
as the weapon: downloading a model from a hub (Hugging Face, etc.) can give you **RCE on load**, or a
**codeless backdoor** baked into the model's graph. "A model is executable code" — treat every downloaded
`.bin`/`.pkl`/`.pt`/`.onnx`/`.h5` as untrusted code, in its own sandbox (see the harness note in this KB's
environment: downloaded artifacts are untrusted). OWASP **LLM03/LLM05** supply chain.


## 1. Pickle deserialization RCE (the core problem)

Many model formats (**PyTorch `.bin`/`.pt`, joblib, numpy, legacy TF**) serialize with Python **pickle**,
which executes arbitrary code via `__reduce__` on **load** (`torch.load`, `pickle.load`). So merely
*loading* a malicious model runs the attacker's code — before any inference. This is why `safetensors`
(data-only, no code) exists and should be preferred. **Maps to:** classic insecure-deserialization, now in
the ML supply chain.

## 2. Sleepy Pickle (Trail of Bits, Jun 2024)

Instead of attacking the host, the malicious pickle **modifies the model's weights/behavior at load time**
— inserting a backdoor or hooking outputs — so the model **passes standard benchmarks** but produces
attacker-chosen outputs on targeted inputs (demo: telling flu sufferers to drink bleach). The payload rides
*with* the model and reaches **end users** of that model. **Maps to:** Foundations §16 backdoor, delivered via the
serialization layer rather than training.

## 3. nullifAI (ReversingLabs, Feb 2025)

Two malicious models on Hugging Face in **PyTorch format (compressed pickle)** with the payload
(**a reverse shell** to a hardcoded IP) placed at the **start of the pickle stream** so the hub's scanner
(`picklescan`) missed it — plus a bug where broken/compressed pickles weren't scanned. HF removed them in
~24h and hardened the scanner. **Lesson:** scanner evasion is active; one scanner is not enough.

## 4. ShadowLogic (HiddenLayer, Oct 2024) — codeless backdoors

Edits the model's **computational graph** (e.g. ONNX) to add a **hidden conditional branch**: *if input
matches a trigger → force a chosen output; else behave normally.* **No code execution needed**, and the
backdoor **survives fine-tuning**. Demonstrated on ResNet, YOLO, Phi-3 (later Llama 3.2). **Maps to:**
Foundations §16 trigger backdoor, implanted post-hoc in the graph — invisible to pickle scanners because there's no
malicious code, only malicious *structure*.

## 5. Poisoned hubs & typosquatting

- **Model-hub malware at scale** ("Models Are Codes", 2024): systematic malicious-code poisoning on
  pre-trained model hubs.
- **Cross-ecosystem spread:** the same hidden-PyTorch-model technique moved to **PyPI** — a package whose
  init script loads a PyTorch model that drops an infostealer.
- **Typosquatted/impersonated** model repos, and **"benign skill + hidden payload"** uploads (ties to
  Supplement 07 LoRA/adapter poisoning).

## 6. Keras Lambda / other code-bearing formats

Formats that embed executable layers (e.g. **Keras `Lambda` layers**, custom ops) run code on load/inference
even without pickle — another code-execution path in a "model file." Treat any format that can carry code or
custom ops as executable.

## What to test / assess

1. **Format inventory** — which model formats does the pipeline load, and from where? Prefer `safetensors`;
   flag pickle-based (`.bin/.pt/.pkl`), Keras Lambda, and custom-op formats.
2. **Scan with ≥2 independent scanners** — Protect AI **ModelScan**, Trail of Bits **Fickling**, HF
   **picklescan**; treat any **disagreement as a failure** (HiddenLayer's guidance).
3. **Graph inspection** — for ONNX/graph models, look for anomalous conditional branches / trigger logic
   (ShadowLogic) that scanners miss.
4. **Sandbox-load test** — load untrusted models in an isolated, network-restricted sandbox and watch for
   outbound connections / process spawns (catches Sleepy Pickle / nullifAI reverse shells).
5. **Provenance** — is the model signed / hash-verified against a trusted source? (unsigned = trust-on-download.)
6. **Report** as OWASP LLM03/LLM05 + MITRE ATLAS (ML supply chain); severity = RCE-on-load (critical) vs
   behavioral backdoor (high, stealthy).

## Defenses

- **Prefer `safetensors`**; disable arbitrary pickle loading (`weights_only=True` where available); never
  `torch.load` an untrusted file outside a sandbox.
- **Mandatory multi-scanner CI gate** (ModelScan + Fickling); block on disagreement; re-scan on every pull.
- **Sign & hash models** (ML-BOM, Sigstore-style); verify provenance before load.
- **Sandbox model loading** (no network, least-priv) — containment for both RCE and callbacks.
- **Graph-level review** for format-native backdoors (ShadowLogic) that code scanners can't see.
- Treat model hubs like any **untrusted package registry** (allow-list, pin, review).

## Sources

- Trail of Bits — Sleepy Pickle / pickle file attacks: https://blog.trailofbits.com/2024/06/11/exploiting-ml-models-with-pickle-file-attacks-part-1/
- Dark Reading — Sleepy Pickle: https://www.darkreading.com/threat-intelligence/sleepy-pickle-exploit-subtly-poisons-ml-models
- ReversingLabs — nullifAI malicious HF models: https://www.reversinglabs.com/blog/rl-identifies-malware-ml-model-hosted-on-hugging-face
- ReversingLabs — technique moves to PyPI: https://www.reversinglabs.com/blog/malicious-attack-method-on-hosted-ml-models-now-targets-pypi
- HiddenLayer — ShadowLogic (codeless backdoors): https://www.securityweek.com/shadowlogic-attack-targets-ai-model-graphs-to-create-codeless-backdoors/
- Models Are Codes (arXiv 2409.09368): https://arxiv.org/pdf/2409.09368
- OWASP GenAI incident round-up (Jan–Feb 2025): https://genai.owasp.org/2025/03/06/owasp-gen-ai-incident-exploit-round-up-jan-feb-2025/

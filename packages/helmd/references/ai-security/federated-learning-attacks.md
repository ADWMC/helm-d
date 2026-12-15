# 联邦学习与分布式训练攻击

> 来源：haoit/llm-pentest `references/s19-federated-learning-distributed-training-attacks.md`（MIT，Copyright (c) 2026 LLM Pentest contributors，commit 1694aab40d）。中文标题、摘要与来源行由本仓库添加，正文为原文摘编；文中数字与案例为原作者自述，未在本仓库独立复核。 原文中的 Foundations §N 指本库 `llm-pentest-foundations.md`。

联邦学习/分布式训练攻击：梯度反演、拜占庭投毒、FL 后门与防御。

Federated learning (FL) trains a shared model across many clients **without centralizing their raw data**
— common for mobile keyboards, healthcare, finance, and cross-org LLM/foundation-model training. Its
privacy promise creates a **new attack surface**: clients and the server see **model updates/gradients**,
which leak data *and* let malicious participants poison the global model. Foundations §17 mentioned gradient inversion
in one line; this supplement is the full FL threat model. OWASP **LLM04** (poisoning) + privacy.


## 1. Privacy attacks — the updates leak the data

- **Gradient inversion / deep leakage.** A malicious **server** (or eavesdropper) can **reconstruct a
  client's training examples** (images, text) from the gradients/updates they send — the "no raw data
  leaves the device" promise broken. Worse with small batches and high-precision gradients. **Maps to:**
  Foundations §17 inversion, in the FL channel.
- **Membership inference in FL.** Determine whether a specific record was in a client's data from update
  behavior (Foundations §17 MIA, federated).
- **Property inference.** Infer global properties of a client's dataset (e.g. demographic skew).

## 2. Poisoning attacks — malicious clients corrupt the global model

- **Data poisoning (local).** A malicious client trains on poisoned data to skew the global model
  (targeted misclassification, bias). Foundations §16, federated.
- **Model/update poisoning (Byzantine).** Send **crafted malicious updates** directly (not via data) to
  degrade (**untargeted / "Byzantine"**) or steer the model. 2025 work (meta-RL-guided Byzantine poisoning)
  stays **effective even under robust aggregation** (defeating Bulyan, Trimmed-Mean, etc.).
- **Backdoors in FL.** A client implants a **trigger→target** backdoor via its updates; **model-replacement**
  / scaled updates make it stick, and it can survive aggregation and later rounds. "Hammer and Anvil"-type
  theory work studies when FL backdoors persist. Foundations §16 backdoors, federated and harder to trace.
- **Sybil / collusion.** Multiple fake/colluding clients amplify poisoning or outvote robust aggregators.
- **Free-rider.** Clients that contribute nothing (fake updates) but harvest the global model.

## 3. Why FL is hard to defend

The server **can't see raw data** (by design), so it must judge updates **blind**; robust aggregation
(Krum, Bulyan, Trimmed-Mean, median, clustering like EnCAgg) filters outliers but **adaptive attackers
evade** them, and strong filtering hurts honest-but-heterogeneous clients. Privacy defenses (DP, secure
aggregation) and robustness defenses **trade off** against each other and against accuracy.

## What to assess (FL / distributed training)

1. **Threat model** — malicious server (privacy) vs malicious clients (poisoning) vs eavesdropper; which is
   in scope?
2. **Privacy posture** — is **secure aggregation** used (server sees only the sum, not per-client updates)?
   Is **differential privacy** applied with a meaningful budget? (Without these, gradient inversion is live.)
3. **Robust aggregation** — which rule, and is it **adaptive-attack-aware**? Test with a Byzantine/backdoor
   update on a copy and measure impact vs the aggregator.
4. **Client authentication / Sybil resistance** — can an attacker spin up many clients?
5. **Backdoor persistence** — plant a canary trigger via a client; does it survive aggregation and later rounds?
6. **Report** mapped to OWASP LLM04 + privacy (GDPR/HIPAA if data is sensitive, Foundations §17/21).

## Defenses

- **Secure aggregation** (server learns only the aggregate) + **differential privacy** (bounds inversion &
  membership) — the core privacy controls; tune the DP budget deliberately.
- **Adaptive-aware robust aggregation** (Krum/Bulyan/Trimmed-Mean/clustering) *plus* update-norm clipping and
  anomaly/backdoor detection (e.g. gradient-inspection methods); don't rely on one rule.
- **Client authentication + Sybil/rate controls**; reputation/weighting of contributions.
- **Backdoor scanning** on the global model each round (Foundations §16 detection); rollback to known-good.
- **Combine privacy + robustness** deliberately, accepting the accuracy trade-off for sensitive deployments.

## Sources

- FL security survey (threats: gradient inversion, MIA, poisoning) — ScienceDirect: https://www.sciencedirect.com/org/science/article/pii/S1546221826000524
- Upholding Robustness in Federated Learning (survey, arXiv 2609.28722): https://arxiv.org/pdf/2609.28722
- Meta-RL Byzantine untargeted poisoning (defeats robust aggregation) — via survey above.
- Hammer and Anvil: Toward a Theory of Backdoors in FL (arXiv 2509.08089): https://arxiv.org/pdf/2509.08089
- FedGrad — backdoor mitigation via gradient inspection (arXiv 2305.00328): https://arxiv.org/pdf/2305.00328
- PriRoAgg — robust aggregation with minimum privacy leakage (arXiv 2407.08954): https://arxiv.org/pdf/2407.08954

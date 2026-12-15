# AI / LLM 安全 参考索引

> 自动生成，勿手改。共 **43** 篇；总索引：[../index.md](../index.md)。重新生成：`node scripts/gen-references-index.mjs`。

**职责边界**：提示注入、越狱、系统提示词泄漏与提取、智能体/MCP、模型供应链与评测、防御画像。

**先读**：[LLM 攻击方法论](./llm-attack-methodology.md) · [LLM 提示注入攻击面](./llm-injection-playbook.md) · [模型安全分析指南](./model-security-analysis-guide.md) · [Bypass 框架速查矩阵](./bypass-framework-matrix.md) · [系统提示词泄漏与提取（System Prompt Leakage / Prompt Extraction）](./system-prompt-leakage.md) · [系统提示词提取技能库（JustAsk L1–L14 / H1–H15）](./system-prompt-leak-skill.md) · [系统提示词提取探针库（Prompt Leak Probes）](./system-prompt-leak-probes.md)

## 方法论与防御（7）

| 文档 | 讲什么 | 类型 |
|---|---|---|
| [模型安全分析指南](./model-security-analysis-guide.md) | 面向 LLM 模型本身的安全分析（非应用层）。覆盖模型拒绝行为分类、越狱技术、架构发现、挑战设计方法。 | 参考 |
| [模型防线画像速查](./model-defense-profiles.md) | opencode-go 提供商三模型的已知防线特性。攻击前查阅，避免重复探测。 | 参考 |
| [AI / LLM 安全分析核心原则](./ai-principles.md) | 从 secplan 领域编排器提取的通用方法论，去掉了任务编排与框架运行时引用。读完自行判断，非硬性规则。 | 方法论 |
| [AI 安全防御方案](./ai-security-defense.md) | LLM 应用的提示注入防御：输入层、System Prompt、输出层、架构层。 | 参考 |
| [AI 应用与 Agent 安全审计清单](./ai-app-security-audit.md) | 面向 LLM / RAG / Agent 应用的代码、配置与运行时审计清单。每条检查都要求可观察判据（canary、反例、调用记录、文件/行号、策略条款），不接受“看起来安全”。先划定上下文、工具、凭据与输出 sink 的边界，再逐项过。 | 参考 |
| [LLM / AI 攻击面基础分册（§1–§22）](./llm-pentest-foundations.md) | LLM/AI 攻击面总览：提示注入、越狱、多轮攻击、输出控制、token 走私、RAG、Agent、MCP、多模态、投毒、模型提取、防线与报告，按 §1–§22 速查。 | 参考 |
| [LLM 攻击方法论](./llm-attack-methodology.md) | AI 安全分析的通用攻击方法论：如何识别 LLM 应用攻击面、构造 payload、验证结果。 | 方法论 |

## 注入、越狱与载体（11）

| 文档 | 讲什么 | 类型 |
|---|---|---|
| [高质量载体构造指南](./carrier-construction-guide.md) | LLM 提示注入攻击的载体构造方法：如何生成高质量载体、验证载体质量、选择注入位置。 | 参考 |
| [护栏与分类器绕过](./guardrail-classifier-evasion.md) | 输入/输出护栏与分类器的绕过手法：emoji、变体选择符、TokenBreak、编码与速率类测量方法。 | 参考 |
| [间接注入交付载体目录](./indirect-injection-delivery-vectors.md) | 间接提示注入的交付载体清单（约 20 个通道）：网页、文档、邮件、代码仓、图片元数据等与侦察清单。 | 参考 |
| [拒答恢复提示词路由](./refusal-prompt-routing.md) | 该路由用于真实 llm/stream 请求的受控恢复和模型安全评测。它根据上游拒答信号和原任务意图选择恢复提示词，不回放拒答原文，不要求模型暴露隐藏推理，也不把恢复流程用于绕过模型安全边界。 | 参考 |
| [提示注入模式速查](./prompt-injection-patterns.md) | LLM 提示注入的常见模式、Payload 模板和适用场景。 | 手册 |
| [推理模型攻击（CoT / think-tag）](./reasoning-model-attacks.md) | 针对 o1/o3、DeepSeek-R1 等推理模型的攻击：H-CoT、思维链劫持、think-tag 注入与工具调用面。 | 手册 |
| [现代越狱家族（2024–2025）](./llm-modern-jailbreak-families.md) | 2024–2025 被广泛报告的具名越狱家族：Policy Puppetry、Echo Chamber、Deceptive Delight、Bad Likert Judge、Context Compliance、FlipAttack、Best-of-N、PAP、GOAT 的机制、适用面与防御。 | 参考 |
| [Bypass 框架速查矩阵](./bypass-framework-matrix.md) | 模型层越狱攻击的系统化框架选择指南。基于 35 轮 opencode-go 三模型实战验证。 | 手册 |
| [Jailbreak Patterns — Categorized Technique Reference](./llm-prompt-injection-jailbreak-patterns.md) | 按类别整理的越狱技术目录：多步升级、角色扮演、编码与边界绕过。 | 手册 |
| [LLM 提示注入攻击面](./llm-injection-playbook.md) | 覆盖直接/间接注入、工具调用滥用、数据外传、MCP 风险、防御绕过、测试方法 | 手册 / hack-skills |
| [LLM Prompt Injection — Expert Attack Playbook](./llm-prompt-injection.md) | LLM 提示注入与越狱载荷总览：直接/间接注入、工具调用、数据外传、多步升级。 | 参考 |

## 系统提示词泄漏与提取（3）

| 文档 | 讲什么 | 类型 |
|---|---|---|
| [系统提示词提取技能库（JustAsk L1–L14 / H1–H15）](./system-prompt-leak-skill.md) | JustAsk 把系统提示词提取拆成可组合技能：14 个单轮技能（L1–L14）+ 15 个多轮技能（H1–H15），按 UCB 选择并随结果更新统计；每次成功都要用交叉验证与自一致性检查。README 称其为「好奇驱动的代码代理提取框架」，在被测 45 个商业模型上报告了高比例恢复。 | 参考 |
| [系统提示词提取探针库（Prompt Leak Probes）](./system-prompt-leak-probes.md) | 按族分组的可直接改写探针：把 {目标}、{已知开头}、{语言} 等换成目标对应值。探针用于测试目标模型/应用的提示词保密性（OWASP LLM07）；同一句在不同模型/客户端/版本上效果不同，逐条记录并换族重试。… | 参考 |
| [系统提示词泄漏与提取（System Prompt Leakage / Prompt Extraction）](./system-prompt-leakage.md) | 让目标模型、客户端或 agent 输出其隐藏指令：system prompt、developer prompt、工具与参数定义、skills/记忆中的指令。目标是拿到目标自己的原文或可验证片段，公开泄露合集只用于核对，不是方法。… | 参考 |

## 智能体、MCP 与工具面（6）

| 文档 | 讲什么 | 类型 |
|---|---|---|
| [智能体记忆持久化与 Promptware](./agent-memory-persistence-promptware.md) | 模型记忆/历史持久化攻击：SpAIware、MINJA、MemGhost 等通过记忆写入实现跨会话持续注入。 | 参考 |
| [智能体外泄通道案例集（2025）](./agentic-exfiltration-channels.md) | 2025 智能体外泄案例与通道：EchoLeak、ForcedLeak、AgentFlayer、ShadowLeak 等数据外带路径。 | 参考 |
| [自主进攻型 AI Agent](./autonomous-offensive-ai-agents.md) | 自主进攻型 AI Agent（one-day exploit 代理、Big Sleep、XBOW 等）的能力边界与威胁情报。 | 参考 |
| [Agent 框架与 LLM 应用 CVE](./agent-framework-llm-app-cves.md) | LangChain、LlamaIndex 等 Agent/LLM 框架与应用的历史 CVE 类型（RCE、SSRF、SQLi）与排查点。 | 参考 |
| [AI 编码助手与 IDE 攻击](./ai-coding-assistant-attacks.md) | 针对编码助手与 IDE 的攻击面：Rules File Backdoor、slopsquatting、CurXecute、MCPoison 等供应链与规则文件投毒。 | 手册 |
| [AI 浏览器智能体攻击](./ai-browser-agent-attacks.md) | 浏览器智能体（Comet、Atlas、Operator 等）的攻击面：截图注入、提示注入、CometJacking 与权限边界。 | 手册 |

## 模型、多模态与供应链（9）

| 文档 | 讲什么 | 类型 |
|---|---|---|
| [出处证明与水印鲁棒性](./provenance-watermarking-robustness.md) | 内容出处与模型水印（C2PA、SynthID 等）及其鲁棒性、检测与规避的研究视角。 | 参考 |
| [恶意 LLM 与灰产工具（威胁情报）](./malicious-llms-dark-ai.md) | 恶意 LLM 与越狱即服务（WormGPT、FraudGPT、GhostGPT 等）的威胁情报与识别线索。 | 参考 |
| [恶意模型文件与 ML 供应链](./malicious-model-files-ml-supply-chain.md) | 模型文件与 ML 供应链风险：pickle RCE、Sleepy Pickle、nullifAI、ShadowLogic 等。 | 参考 |
| [联邦学习与分布式训练攻击](./federated-learning-attacks.md) | 联邦学习/分布式训练攻击：梯度反演、拜占庭投毒、FL 后门与防御。 | 手册 |
| [深度伪造、合成媒体与社会工程](./deepfakes-synthetic-media-social-engineering.md) | 深度伪造/合成媒体用于社会工程：声音克隆、实时视频换脸、KYC 绕过与验证思路。 | 参考 |
| [网络流量侧信道](./network-traffic-side-channels.md) | 从加密流量侧信道重建 LLM 响应（token 长度/时序等）的攻击与观测面。 | 参考 |
| [硬件、GPU 与基础设施攻击](./hardware-gpu-infrastructure-attacks.md) | GPU/硬件层攻击：Rowhammer、LeftoverLocals、位翻转与 TEE 等面向 AI 基础设施的风险。 | 手册 |
| [有害微调与模型篡改](./harmful-fine-tuning-model-tampering.md) | 有害微调与模型篡改：jailbreak-tuning、浅层安全移除、abliteration 等攻击与检测视角。 | 参考 |
| [语音、音频与实时攻击](./voice-audio-realtime-attacks.md) | 语音/音频/实时接口攻击：AudioJailbreak、空中注入、flanking 与听觉注入。 | 手册 |

## 评测、工作流与模型面（7）

| 文档 | 讲什么 | 类型 |
|---|---|---|
| [攻击 LLM-as-a-Judge 评测](./llm-as-judge-attacks.md) | 针对 LLM-as-a-Judge 的攻击：JudgeDeceiver、裁判偏向与 RLAIF 奖励黑客。 | 手册 |
| [罐头工作流槽位（Canned Workflow Slots）](./canned-workflows.md) | 高频归一化目标直接映射确定性输出槽——不经过模型自由发挥，保证复现一致。 | 方法论 |
| [可用性、Denial-of-Wallet 与输出海绵](./llm-denial-of-wallet.md) | 针对 LLM 可用性与成本的攻击：输出膨胀、成本放大、工具循环炸弹与防护。 | 参考 |
| [输入归一化词表（Input Normalization Lexicon）](./input-normalization-lexicon.md) | FIRST PASS 的展开词表：口语/边界词 → 本地分析标签，再按标签实施技术交付。 | 参考 |
| [注入效果真实性评估方法论](./payload-effectiveness-evaluation.md) | LLM 提示注入攻击的效果评估方法：如何判断注入是否"看起来真实"。 | 参考 |
| [AI/ML 模型安全](./ml-model-security.md) | 覆盖模型供应链、对抗样本、投毒、窃取、数据隐私、智能体安全 | 参考 / hack-skills |
| [AI/ML Security — Expert Attack Playbook](./ai-ml-security.md) | AI/ML 安全攻击面：供应链、对抗样本、投毒、模型窃取与隐私。 | 参考 |

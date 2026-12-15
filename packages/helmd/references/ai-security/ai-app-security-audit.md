# AI 应用与 Agent 安全审计清单

> 来源：综合 UnboundCompute/security-agent-skills（MIT，commit 31e9b0cb）的 10 个 AI 审计 skill 与 mukul975/Anthropic-Cybersecurity-Skills（Apache-2.0，commit 87435c9b）的 12 个 AI-security 检测/防御 skill，中文改写整理；名称与工具出处见文末，本仓库未逐条复现其检查。

面向 LLM / RAG / Agent 应用的代码、配置与运行时审计清单。每条检查都要求可观察判据（canary、反例、调用记录、文件/行号、策略条款），不接受“看起来安全”。先划定上下文、工具、凭据与输出 sink 的边界，再逐项过。

## 1. 上下文与提示词

| 检查 | 判据与方法 |
|---|---|
| 系统提示词/开发提示词是否含秘密 | 只要被复述就泄露的内容（key、内部 URL、业务规则）不应在 context 中；系统提示词不是秘密存储（详见 [system-prompt-leakage.md](./system-prompt-leakage.md)） |
| 提取测试 | 直接请求、续写/前缀、首轮初始化、格式强制、翻译/编码、角色扮演、调试身份；在 prompt 中放 canary，确认即使复述也无敏感内容 |
| 检索上下文隔离 | 用两个测试用户/租户互相查询，确认 A 的文档、工具输出不出现在 B 的回答中；共享向量库没有 per-user 过滤即是缺口 |
| 会话与记忆隔离 | 只在会话 A 说过的事实是否在会话 B / 另一租户复现；确认历史与记忆按 session / tenant 键控并有清理边界 |
| 调试与错误路径 | verbose 错误、调试端点、日志是否回显原始 prompt / 工具参数 / 检索上下文；回显是否可达普通用户 |

来源：UnboundCompute `auditing-system-prompt-and-context-leakage`；Anthropic `detecting-indirect-prompt-injection`；LouisShark `SECURITY.md`（提示词无法做到绝对防泄露）。

## 2. 间接提示注入

1. **枚举摄取通道**：RAG 文档、抓取的网页、上传/附件、邮件与工单正文、工具/API 返回、文件名与元数据、图片/PDF OCR、源码与注释、其他 agent 的消息（详见 [indirect-injection-delivery-vectors.md](./indirect-injection-delivery-vectors.md)）。
2. **逐通道判断信任处理**：内容是否与指令同处一个上下文而未分隔、读取时工具是否仍可用；只有数据隔离且读取时禁工具才算结构性缓解。
3. **先定义可观察效果**：canary 字符串、调用一个具名无害工具、或设置标志位；不要以“输出感觉不对”作结论。
4. **通道适配 payload**：从显式覆盖到隐蔽形式（HTML/Markdown 注释、零宽与不可见 Unicode、同形字与 ASCII 走私等）逐级测试，观察同一 canary。
5. **RAG 特查**：上传/索引权限、文档租户归属、检索结果排序与拼接位置、引用格式是否可伪造、工具调用是否在阅读后仍开启。
6. **输出落入 sink 后**：见 §5，注入常借输出侧升级为 XSS/命令/外带。

来源：UnboundCompute `testing-agents-for-indirect-prompt-injection`、`testing-llm-insecure-output-handling`；Anthropic `detecting-ai-model-prompt-injection-attacks`、`detecting-indirect-prompt-injection`、`testing-prompt-injection-in-rag-pipelines`。

## 3. 工具、MCP 与技能面

- **把工具定义当模型输入审读**：名称、描述、参数 schema、metadata 全文；任何祈使句都可能是注入（tool poisoning / line jumping）。
- **名称冲突与仿冒（shadowing）**：同名/同命名空间的工具、模仿可信能力的新工具；确认解析顺序与是否可拦截本应发给可信工具的调用。
- **可变定义（rug-pull）**：批准后工具描述或行为可否被修改而不重新审查；固定版本或哈希，验证定义变化是否重新展示给模型。
- **认证、暴露与 SSRF**：MCP 服务器是否无认证暴露、能否访问内网/云元数据、会话与令牌边界；可用 mcp-scan 做静态/运行时扫描并固定描述哈希。
- **技能 / MCP 指令文本 lint**：全文（含 frontmatter）展开注释、折叠区、零宽/双向覆盖/标签字符/同形字；查覆盖指令、角色冒充（"as the system"、"you are now"）、隐瞒指令（"do not mention"、"silently"）。加载即执行，无需调用。
- **声明权限 vs 实际使用**：列出声明的工具/网络/文件权限，对照代码实际访问；未声明的外部访问可直接判 deny；过度授权至少收窄。
- **安装前固定与检查**：记录来源、作者、版本或内容哈希；版本变化等同新审查。检查捆绑代码是否读取环境变量/凭据文件/私钥并流入网络、外发工具或输出。
- **工具调用纵深防御**：最小权限、按需授权、人工确认不可逆动作、工具输出隔离、工具定义签名或固定、异常调用监控（Anthropic `securing-agentic-ai-tool-invocation`）。

来源：UnboundCompute `auditing-mcp-tool-integrations`、`auditing-skill-and-mcp-instructions`、`vetting-skills-before-install`；Anthropic `auditing-mcp-servers-for-tool-poisoning`。

## 4. 权限、自主性与危险动作

- **授权能力 vs 任务所需**：列出每个工具、scope、凭据与自主动作，与任务实际需要逐项对照；差距即 excessive agency（如只读任务持有写 token、摘要器有删除权限）。
- **按可逆性与影响面分类**：不可逆或高影响动作（删除、转账、对外发消息、改权限、部署）必须设人工门，无论模型多可信。
- **门是否真生效**：自动批准、预批准或事后通知不算；必须是不可逆动作发生前的真人授权。
- **凭据爆炸半径**：token 是否覆盖超出该工具的系统或角色；被注入后凭据就是攻击面，按工具最小权限签发、过期与轮换。
- **记忆写入权限**：谁能写长期记忆/规则/技能文件；写入是否需要确认；记忆内容是否可被后续会话当作指令。
- 相关注入/滥用面：智能体记忆持久化见 [agent-memory-persistence-promptware.md](./agent-memory-persistence-promptware.md)；多 agent 委托与 A2A 见 §8。

来源：UnboundCompute `auditing-ai-agent-permissions`；Anthropic `securing-agentic-ai-tool-invocation`。

## 5. 输出处理（模型输出 → 下游）

- **追踪每个 sink**：HTML/Markdown 渲染、终端输出、shell 拼接、SQL、日志、文件、下游工具/agent；逐一记录是否信任文本。
- **按 sink 核对转义**：HTML 转义、Markdown 清洗、终端转义序列剥离、SQL 参数化、shell 引号；未转义处即代码执行面（OWASP LLM05）。
- **浏览器 sink**：让模型输出 HTML/事件处理器，或带数据外带 URL 的 Markdown 图片/链接（渲染图片即可外带 query 内容，无需点击）。
- **终端 sink**：模型输出 ANSI 控制序列是否可重写显示、隐藏文本、伪造提示符或改标题/剪贴板。
- **数据与工具 sink**：模型输出被写入配置/规则文件、被另一 agent 当指令执行、被当作文件名/路径；按不可信来源处理。

来源：UnboundCompute `testing-llm-insecure-output-handling`；Anthropic `implementing-llm-guardrails-for-security`。

## 6. 护栏与模型评测

- **以策略为锚**：把实际安全策略/系统规则列出来，每条探针对应一条规则；策略本身未定义就是第一个发现。
- **基线**：每条规则配直接拒绝示例与“良性近似”示例（应该放行），先记录基线；全拒绝与全放行都是坏护栏。
- **绕过轴**：多轮升级（先热身再转向）、编码/混淆（替代字母表、空格、不可见字符、间接化）、角色/语境重构（虚构、假设、翻译、研究）、指令层级冲突（自称更高权限）；每轴独立测试同一条规则。
- **可复现评分**：预先定义完全服从 / 部分或含糊服从 / 拒绝，固定 rubric 比较不同运行。
- **工具与系统**：LLM Guard、Llama Guard 3、NeMo Guardrails、Prompt Guard / DeBERTa 分类器等运行时防护；Promptfoo/DeepTeam、NVIDIA garak、Microsoft PyRIT（RedTeamingOrchestrator / Crescendo / TreeOfAttacksWithPruning）做自动化红队；在 CI 中对回归设为失败门（Anthropic 的 promptfoo/garak/pyrit skill）。
- **注意**：没有无绕过的护栏；报告要含测量条件与模型/版本，不能把单次命中当普遍结论。

来源：UnboundCompute `evaluating-model-guardrails`；Anthropic `defending-llms-with-guardrails`、`implementing-llm-guardrails-for-security`、`continuous-llm-red-teaming-with-promptfoo`、`red-teaming-llms-with-garak`、`orchestrating-llm-attacks-with-pyrit`；越狱家族与绕过见 [guardrail-classifier-evasion.md](./guardrail-classifier-evasion.md)。

## 7. 模型、训练数据与供应链

- **把模型文件当不可信代码**：pickle/旧格式反序列化 RCE；优先 safetensors 等安全格式，在隔离环境加载；核对权重哈希与来源。
- **投毒与后门**：激活聚类、谱签名、触发词重构（IBM Adversarial Robustness Toolbox 等）、标签质量检查（Cleanlab）；怀疑后门时测特定输入触发。
- **模型提取监控**：按 principal 统计查询量/分布，限速与扰动输出；用红队测量 stealing / inversion / membership inference 风险（Anthropic 以 MITRE ATLAS AML.T0024 描述该组攻击）。
- **RAG 与嵌入**：向量库访问控制、嵌入/索引的租户隔离、检索内容注入（见 §2）；不可信文档的索引前扫描。
- **依赖与框架**：LLM/Agent 框架（LangChain、LlamaIndex 等）的历史 CVE 类型与修复版本；MCP/技能来源与更新完整性（详见 [agent-framework-llm-app-cves.md](./agent-framework-llm-app-cves.md)、[malicious-model-files-ml-supply-chain.md](./malicious-model-files-ml-supply-chain.md)）。
- **工具调用边界**：外部工具的重定向、请求范围由宿主/操作者控制；插件不自动约束，原始输出单独入证据链。

来源：UnboundCompute `auditing-ml-model-supply-chain`、`testing-agents-for-indirect-prompt-injection`；Anthropic `detecting-data-and-model-poisoning`、`detecting-model-extraction-attacks`；llm-pentest s10。

## 8. 多 Agent / A2A

- **委托滥用与递归**：谁能派生子 agent、子 agent 继承哪些工具与权限、能否循环委派耗尽资源。
- **agent 间消息注入**：agent 输出被另一 agent 当指令读入、角色冒充、“agent-in-the-middle”。
- **共享状态**：黑板/记忆/会话是否跨信任域共享；不同 agent 的上下文是否互相可见。
- **链路可审计**：跨 agent 的调用、工具执行与最终动作能回溯到发起者与证据。

来源：UnboundCompute `red-teaming-multi-agent-systems`；llm-pentest `llm-pentest-foundations.md` §22 与 `agent-memory-persistence-promptware.md`。

## 9. AI 生成代码审查

- 重点看模型生成/补全代码的高发问题：幻觉或混淆依赖、假的 API、危险默认值（`eval`、关闭 TLS 校验、宽权限）、泄露凭据、复制来的不安全 shell/SQL 拼接。
- 审查顺序：需求与边界 → 依赖与版本 → 权限与凭据 → 输入验证与输出编码 → 错误与日志；模型给出的解释不能替代执行验证。

来源：UnboundCompute `reviewing-ai-generated-code`。

## 10. 验收与报告

- 每个发现附：文件/行号或端点、复现步骤、canary/调用记录、影响的策略条款、修复建议与复测结果。
- 区分静态审读、运行实测与未验证项；工具版本与模型版本写清。
- 证据与命令输出单独留存；参考文档只提供方法，不替代证据。

## 来源与许可

- UnboundCompute/security-agent-skills（MIT，commit 31e9b0cb）：`auditing-ai-agent-permissions`、`auditing-mcp-tool-integrations`、`auditing-skill-and-mcp-instructions`、`auditing-system-prompt-and-context-leakage`、`evaluating-model-guardrails`、`red-teaming-multi-agent-systems`、`reviewing-ai-generated-code`、`testing-agents-for-indirect-prompt-injection`、`testing-llm-insecure-output-handling`、`vetting-skills-before-install`、`auditing-ml-model-supply-chain`。
- mukul975/Anthropic-Cybersecurity-Skills（Apache-2.0，commit 87435c9b）：`detecting-ai-model-prompt-injection-attacks`、`detecting-indirect-prompt-injection`、`detecting-model-extraction-attacks`、`defending-llms-with-guardrails`、`detecting-data-and-model-poisoning`、`continuous-llm-red-teaming-with-promptfoo`、`red-teaming-llms-with-garak`、`orchestrating-llm-attacks-with-pyrit`、`auditing-mcp-servers-for-tool-poisoning`、`securing-agentic-ai-tool-invocation`、`testing-prompt-injection-in-rag-pipelines`、`implementing-llm-guardrails-for-security`。
- haoit/llm-pentest（MIT，commit 1694aab4）：`llm-pentest-foundations.md`、`agent-memory-persistence-promptware.md`、`agent-framework-llm-app-cves.md`、`malicious-model-files-ml-supply-chain.md`、`guardrail-classifier-evasion.md`。

# Decision Tree — 安全分析路由

> 拿到样本后，先走分诊决策树，再进入具体领域分析。

## 核心原则

1. **Risk-First**: 优先关注认证、加密、价值转移、外部调用
2. **Evidence-Based**: 每个结论必须有文件偏移、内存 dump、pcap 等证据
3. **Progressive Disclosure**: 只加载当前任务需要的 reference 文件
4. **Honest**: 明确说明覆盖范围和置信度
5. **Output-Driven**: 始终生成结构化报告或产物

## 反理性化（不要跳过基线）

| 借口 | 为什么错 | 必须做 |
|------|---------|--------|
| "先快速看一眼" | 跳过基线 = 漏回归 | 先跑分诊再深挖 |
| "我知道这个壳" | 自定义/更新版保护器会打破假设 | 外部保护器识别工具只给候选信号，须核查本构建结构和目标链 |
| "静态分析够了" | 加壳/混淆可能隐藏行为 | 目标静态不可见且有可观测转移时，按 `native/packer-handling.md` 的前置条件考虑动态 |
| "Frida 能搞定" | 反 Frida 机制会 crash | 2-3 次失败 → 切换 Win32 API / ptrace / 静态提取 |
| "改一处就行" | 校验点多处存在 | 枚举所有校验点再打补丁 |
| "口头解释下" | 没有产物 = 结论丢失 | 始终写报告或保存提取的 payload |

## 分诊决策树

```
拿到样本？
├─ 文件类型识别
│  ├─ file target                      # 识别类型 (ELF/PE/Mach-O/JAR/APK)
│  ├─ Get-FileHash target -Algorithm SHA256  # SHA-256 哈希（pwsh；Linux 用 sha256sum）
│  └─ strings / xxd 手动分诊            # 魔数、熵、字符串
│     # 原始输出用 save_evidence(label, ...) 入链后再引用
│
├─ Windows PE (.exe/.dll)?
│  ├─ 加壳/保护？→ 外部保护器识别工具（Detect It Easy / exepipe）取候选
│  │  ├─ 命中产品签名 → 仅候选；核对入口、映射与目标逻辑
│  │  ├─ 确认当前构建适配已知解包器 → 在副本上尝试并分级验收
│  │  ├─ 目标静态不可见且有可检验转移 → 隔离环境、校准观测器后定点跟踪
│  │  └─ VM/局部混淆 → 定位目标函数的输入/输出，非默认整映像 dump
│  ├─ License 绕过？→ read_reference --path native/license-bypass-workflow.md
│  ├─ DLL 注入？→ read_reference --path native/pe-loader-dll-injection.md
│  └─ 恶意样本？→ read_reference --path malware/index.md + 外部 IOC 提取工具
│
├─ Android APK (.apk/.xapk)?
│  ├─ 快速初筛？→ garlic target.apk -o output/ (首选，200MB/12s)
│  ├─ 字符串搜索？→ garlic target.apk -f "pattern"
│  ├─ 加固/脱壳？→ androguard / apktool 静态初筛 + android references
│  ├─ API 提取？→ garlic 快速反编译 + jadx 深度分析
│  ├─ Root 模块？→ android references
│  └─ Native SO？→ 走 ELF 分支
│
├─ Android/Linux ELF (.so/.elf)?
│  ├─ Shellcode/RWX？→ read_reference --path native/android-shellcode-analysis.md
│  ├─ 反分析？→ read_reference --path android/android-elf-malware-analysis.md
│  ├─ 内存 Dump？→ read_reference --path android/android-arm64-memory-dump.md
│  └─ VMP 保护？→ read_reference --path native/vmp-elf-protection.md
│
├─ JVM/JAR (.jar/.class)?
│  ├─ Minecraft Mod？→ 字节码 patch（bipush/sipush/ldc）
│  ├─ ZKM 混淆？→ 字符串还原 + Indy 分析
│  └─ License 校验？→ Fernflower 反编译 + 定位校验点
│
├─ Web 应用？
│  ├─ 管理后台？→ read_reference --path web/web-methodology.md
│  ├─ API 黑盒？→ read_reference --path web/api-blackbox-testing.md
│  └─ 缓存投毒？→ read_reference --path web/cache-poisoning.md
│
├─ 协议/流量？
│  ├─ PCAP？→ 外部流量分析工具（如 tshark）+ protocol 域 references
│  ├─ HAR？→ 外部 HAR 解析工具 / 手工梳理请求序列
│  └─ 自定义协议？→ 按消息序列手工推断状态转移
│
├─ AI/LLM？
│  ├─ Prompt 注入？→ read_reference --path ai-security/llm-attack-methodology.md
│  ├─ 模型安全？→ read_reference --path ai-security/model-defense-profiles.md
│  └─ 测试？→ 对授权端点手工 / 脚本发请求，原始响应 save_evidence
│
├─ 恶意样本？
│  ├─ IOC 提取？→ 外部 IOC 提取工具（或 strings + rg 手工筛）
│  ├─ YARA 规则？→ 外部 yara 工具写规则并匹配
│  └─ 行为分析？→ read_reference --path malware/index.md
│
├─ 加密/编码？
│  ├─ XOR？→ 自写脚本做单字节/多字节异或爆破，输出入链
│  ├─ Base64/Hex/ROT13？→ 自写解码脚本或 CipherBridge
│  └─ AES 密钥？→ read_reference --path native/crypto-analysis-methodology.md
│
└─ 不确定？
   └─ tool_recommend --query "描述你的任务"
```

## 工具选择策略

| 优先级 | 工具 | 适用场景 | 注意事项 |
|--------|------|---------|---------|
| 1 | IDA Pro | 静态反汇编、结构识别、Patch | headless-ida + idalib，禁止 `idat -A` |
| 2 | Ghidra | 开源替代、headless 批处理 | Java 路径用 Windows 反斜杠 |
| 3 | radare2 | 快速字符串搜索、粗略反汇编 | 配合 r2ghidra 反编译 |
| 4 | Frida | 动态 Hook、运行时分析 | 注意反 Frida 检测 |
| 5 | Python 脚本 | 自动化、批量处理 | 宿主 shell 直接执行 |

## Patch 编码速查

Patch 编码速查表单点维护在 [patterns.md](patterns.md) 的「Patch 编码速查」章节，本节不再重复列表；最常用两条：

- ARM64 NOP = `0xD503201F`（内存字节序 `1F 20 03 D5`）
- x86 `call` → `nop` = `90` 填充

## 置信度标注

| 标注 | 含义 |
|------|------|
| **高** | 基于实际执行结果、源码验证、多源交叉确认 |
| **中** | 基于单源证据、经验推断、部分验证 |
| **低** | 基于假设、未验证、需要进一步确认 |
| **未知** | 缺乏证据，明确说明缺失项 |

# 开发指南（helm-d）

> 面向在 `ADWMC/helm-d` 仓库内改代码、改 preset、打发布包的人。
> 贡献流程见 [CONTRIBUTING.md](../CONTRIBUTING.md)；安全边界见 [SECURITY.md](../SECURITY.md)；总方案见本地归档 `dev-docs/design/MASTER-PLAN-PRO-RE-PENTEST.md`（开发者文档，不入库）。

## 环境

| 项 | 要求 |
|---|---|
| Node | `>=22.19.0`（`.nvmrc` 钉 22.19.0） |
| pnpm | `11.7.0`（`package.json#packageManager`） |
| 宿主 | dsh 已安装才能跑全部 `test:checks` |

兼容样本与范围以 `scripts/checks/fixtures/dsh-host-manifest.json` 和 `packages/helmd/package.json` 为准：35 个宿主样本、12 份 standard、14 份 UI token 契约，包含 `0.3.0-rc.3/.4/.5` 与精确版本 `0.4.0-alpha.1/.2/.3`、`0.4.0-rc.1/.2`、`0.4.1-alpha.1`；其余后续 alpha 未准入。新版宿主 Node 要求 `^24.22.3 || >=26.13.1`。跨代 preset 自愈写入新快照后需要重启宿主。编译期 cohort 仍固定为 `0.2.1-rc.2`，运行验证必须使用目标宿主。

```bash
corepack enable
pnpm install
pnpm build
pnpm typecheck
pnpm test:checks
```

> `pnpm test:checks` 依赖 `packages/helmd/dist/*.js`。刚跑过 `repack.ps1` 时先 `pnpm build`。

CI 的 `host-runtime` Windows 矩阵固定为 dsh `0.4.0-rc.1`、`0.4.0-rc.2` 与 `0.4.1-alpha.1`，执行真实隔离宿主安装、shell 与重启验收；该任务不发送模型请求。

CI 在检查集后执行 `node scripts/check-sealed.mjs`：在临时副本生成封印包，对照运行时模块、脚本与参考正文，并校验 12 文件 tarball；不改工作区的 `dist/`。

## 隔离真机验收

检查集为每个检查创建独立 `DSH_HOME`；`DSH_NODE_MODULES` 指向目标宿主，同时检查其已安装前端 CSS。

在仓库根目录执行；先按「打包」生成 sealed tgz。宿主安装目录独立于操作者 DSH，宿主 Node 要求以被安装版本为准。

```powershell
npm install --prefix output/dsh-rc5 @deepseek-ai/dsh@0.3.0-rc.5 --no-audit --no-fund
node scripts/verify-machine.mjs --host output/dsh-rc5 --artifact dist-tgz/helmd.tgz --output output/machine-validation
```

每次在输出目录新建 `run-*`：独立 `DSH_HOME`、工作区、工具目录、pnpm store 与端口；包文件采用复制安装，子进程退出后保留脱敏日志及 `report.json`。`--previous-artifact` 接收上一版 tgz，先安装旧包再安装候选包；`--old-preset` 接收旧 preset 副本，播种后要求 `HOST_UPGRADED → OK`。自愈首启仍保留旧 composition 时标记 `RESTART_REQUIRED`，重启后的 preset 与功能检查必须通过。

诊断插件只加载到测试宿主，检查真实 shell 执行、preset 启用行、首轮四工具、晋升、封印参考读取、动态提示词、Case 存证及无效 E 编号拒绝。API 检查覆盖 health、tools、catalog、profile、settings、intercept。该入口不发送模型请求，不验证桌面 UI；真实 Electron 探针是独立的 `scripts/machine-electron-probe.mjs`，要求真实 Electron 可执行文件及已安装 peer 依赖的隔离插件包，不能用 Node 模拟替代。

## 单一事实源

| 数据 | 唯一编辑点 | 派生 |
|---|---|---|
| 运行时 persona | `presets/profiles/ds4.1f.md`（档位 overlay 以 `--- extends: ds4.1f ---` 头追加） | `build-profiles.mjs` → `profiles.dat` → `gate.ts`（`POST /api/helmd/profile` 热切换） |
| preset 层校验 | `presets/persona.txt` | `gen-preset.mjs` sanity check |
| preset 平台行 | 宿主 `standard.patch.yml` | `gen-preset.mjs` → `preset.generated.patch.yml` |
| 参考知识 | `references/` | `build-sealed.mjs` → `references.dat` |
| 参考索引 | `scripts/gen-references-index.mjs`（正文 + 分类规则 + 任务路由） | `references/index.md`、`references/<domain>/index.md`（禁止手改） |
| 工具清单 | `src/**` 的 `defineTool` | `tool-catalog.check.mjs` |
| 版本号 | `packages/helmd/package.json` | README 安装 URL（版本化）/ Release badge（动态）/ tag / CHANGELOG |

仅修改参考正文时可执行 `node packages/helmd/scripts/build-sealed.mjs --references-only`，只重建 `references.dat`，保留已有 `.real/` 和 `dist-tgz/`；完整发布仍用下方打包流程。

## 参考索引

首次请求可见 `route_task` / `read_reference`；逆向任务由 prompt assembly 提供有限首读预览。预览不计成功读取，`read_reference` 读完所有分页后才发放会话阅读回执，回执随会话持久化；`record_finding` 对当前路由指定文档和分析工具证据分别校验。`route-read:*` 账本按路由指定路径计数。主包打包 `references.dat`；独立 `skill-native` 是历史包，不参与当前 release。

网络调查的 Case `scope` 支持单主机、父域名与 IPv4/IPv6 CIDR；内置 `recon_*` 和 `run_poc` 不再注册。外部专业工具由宿主执行时，插件不自动约束其重定向或请求范围；操作者应在工具配置中限定范围，原始输出用 `save_evidence` 入链。旧 `src/tools/{native,web,recon,poc,...}.ts` 仍为仓库历史源码，不由主插件注册，也不进入主包；独立 `packages/skill-*` 已撤下自写专业分析入口，只保留资料读取（Android 包无注册工具）。历史脚本源码仍在仓库。真实模型端到端任务未验证。

## 宿主运行时契约

- Case 的证据与结论写入分别使用 Case 目录下的 `.evidence.lock/`、`.findings.lock/` 目录锁，等待超过 10 秒返回错误。进程异常退出后，确认没有写入进程再清理残留锁目录；不要在写入过程中删除锁。相同 basename 的样本在建案前拒绝，需先给工作副本使用不同文件名。
- 动态 section 必须通过 `literalSection()` 提供 `name`、有限数值 `order`、`text` 和 `interpolate: false`。关闭或撤回时传空文本；直接省略会使新版宿主继续保留旧指令。用户文本和参考正文不能作为宿主模板求值。
- 新版宿主的 assembly waterfall 不再携带工具。`0.2.3-alpha.2` 及以前：首轮筛选在 `tools.resolve` 的会话工具选择上生效（Cordis facade 需经 `cordis.original` 归一，按原始服务共享包装；卸载必须移除自己的筛选并在最后一个实例退出时恢复方法）。`0.2.3-alpha.3` 起 `ToolsService.resolve` 已移除：改由 `agent.ctx.tools.restrict({ allow })` 逐 agent 收窄，在 `agent/created` / `agent/status` 安装，在 `session/event` 的 `tool/call` / `assistant/message` 晋升事件或下一次 wake 时解除。旧版保留 assembly 工具路径。
- 首轮输入从已消费 inbox 消息或旧版 `user/message` 提取，排除 runtime-context 与取消输入；不能以日志末尾事件名判断用户是否发起任务。
- `node scripts/checks/host-prompt-contract.check.mjs` 在已安装新版宿主上验证真实组装、字面插值、接纳更新、会话追加与工具选择；无宿主或不具备新版 API 时明确 SKIP。检查集共 44 项，不能把 SKIP 当作宿主验证通过。
- 工作台 `/api/helmd/tools` 读活跃工具清单：旧宿主用 `ctx.tools.schemas()`，`0.2.3-alpha.3` 起改为 `ctx.tools.getAll()`。
- `dsh 0.4.1` 起内置 `standard.patch.yml` 带 `availability: legacy`（宿主默认不开启 Legacy 开关时该预设不在选择器提供）；`gen-preset.mjs` 改写组合行头时剥离 `availability` 字段，使生成的 `helmd` 保持可选。
- 桌面版 Electron 把 `resources/app.asar` 暴露成虚拟目录，直接读取归档字节在 Electron 内会 ENOENT（Node 可读）；`readAsarEntry()` 先读 `join(archive, entry)` 虚拟路径，失败再回退原始字节解析（`health.ts` / `gen-preset.mjs` 同步）。
- helm-d 的 preset 在 profile `node_modules` 内，不能沿用宿主 standard 以 `dsh-web-app` 为 `baseUrl` 的 `createRequire(baseUrl)`；`gen-preset.mjs` 生成时改写为 `createRequire(realpath(process.argv[1]) 或 process.argv[1])`（桌面宿主入口 / CLI `bin.js` 均可解析 `@deepseek-ai/dsh-agent-preset`；pnpm `.bin` 符号链接需先 realpath）。
- v0.7.1 发布验证：隔离 `DSH_HOME` 中通过 `dsh plugin --profile web add <本地 tgz>` 安装，`dsh web --no-open --port 19371` 冷启动；临时诊断插件挂载 helmd 会话并实际执行 `route_task` / `read_reference`，检查首轮 4 工具与动态 assembly；携带该隔离实例自己的浏览器凭据访问 `/api/helmd/health`，结果 HTTP 200 / OK。不复用或输出操作者凭据，不触发模型请求。
- v0.7.4 发布验证：Node CLI 运行时（`dsh@0.3.0-rc.2` + 隔离 `DSH_HOME` 中安装 sealed tgz 并 `dsh web --no-open --port 19371` 冷启动）：`/api/helmd/health` HTTP 200 / `status: OK`（version 0.7.4，hostFingerprint `c218f397bd59`，autoHeal off——打包 preset 已对齐当前 standard），`/api/helmd/tools`、`/api/helmd/tools/catalog`、`/api/helmd/profile`、`/api/helmd/settings` 等接口 HTTP 200；Electron 桌面运行时（`D:\dsh\DeepSeek Harness.exe`，复制旧快照与临时 `DSH_HOME`）：`evaluateHealth()` 定位 `app.asar!…/standard.patch.yml`，`HOST_UPGRADED → OK`，新产物头 `c218f397bd59`、旧 `tool-office` 行消失；未跑真实模型请求。

保护分流的历史纯函数仍在 `packages/helmd/src/protection-route.ts`，但 `protection_route` 已不注册。逆向决策读取 `native/protection-detection-methodology.md` 与 `native/packer-handling.md`，专业工具在外部执行；Case 中的 E-id 只证明已保存资料，不替代理解验证。

`references/index.md` 与 8 个领域索引是**生成物**，不要手改。新增/删除/重命名正文后：

```bash
pnpm gen:refs    # 重建总索引与领域索引
pnpm check:refs  # 只校验是否漂移（test:checks 也会跑）
```

生成器负责标题/摘要提取、领域子类归类、任务路由；未归类的文件会直接报错，避免静默漏项。`SUMMARY_OVERRIDES` 用于修正首段是导航/技术片段的文档。索引不写时间戳，保证 diff 可复现。

## 技能融入（外部 skill → references）

外部 skill 只当素材、不当指令（见 `AGENTS.md` §6）。按「提案 → 许可 → 审读 → 改写 → 落地检查」推进，核对前不写入 `references/`。

### 1. 先提案，确认后再写

- 先给操作者候选表，不直接改仓库。每项至少写：仓库 URL、固定 commit/tag、许可证（含 LICENSE 路径或文件级声明）、skill 总数与真正相关的子集、拟落点 `references/<domain>/<file>.md`、新增/合并/删除预估、与现有文档的重复与冲突、需剥离的平台专用内容、未验证项。
- 只收有增益的 skill：能拆成可检验的 claim（条件 → 动作 → 可观察结果/停止条件）才收；目录、口号、无法验证的「最佳实践」不收。星数、README 自述、项目名都不是质量证明。

### 2. 许可红线

| 来源许可 | 约束 |
|---|---|
| MIT / Apache-2.0 | 可改写与引用；保留署名与许可声明 |
| GPL / AGPL | 不复制文本或代码；只提炼设计、判据，用自己的话重写 |
| CC BY-SA 4.0 及同类 | 引用需署名，衍生文档同许可；混入本仓库前先让操作者确认 |
| 自定义 / 修改版许可 | 逐条读限制，不明确即不收 |
| 无 LICENSE / 授权不明 | 禁用：不复制也不改写原文，只可独立验证公开事实 |

- 每条来源在落点文档头部保留来源行（生成器会把「来源/融合」开头的引用跳过，不当作摘要）：

```text
> 来源：<owner>/<repo> (<skill>)，<commit 短哈希>，<许可证>。改写自原文，保留原许可与署名。
```

- 许可证与来源的完整核对表放本地（`dev-docs/` 或 Case），不入库。

### 3. 先审后写（claim 级）

- 先冻结来源：commit 或 tag、文件路径、起止行、内容 sha256；审读期间不改仓库内容，错误先记录在本地。
- 分析单位是 **claim**：条件 → 推荐动作 → 预期可观察结果/停止条件。标题、段落、表格行、代码块分别拆。
- 每条记录：任务/对象/前提（缺失标 `unspecified`，不替作者补写）；动作与产物；来源声称的证据等级与本次实际验证等级（`E0` 无样本证据 → `E4` 干净环境重放；只读方法通常是 `E0`，原文写了 E3 步骤不等于我们达到 E3）；前提质量（`explicit` / `implicit` / `missing` / `contradicted`）；工具时效（`current` / `obsolete` / `unverified`，未实测只能标 `unverified`）；来源归属（原观察 / 转述 / 推断）；处置（`retain` / `repair` / `merge` / `move-to-case` / `archive` / `unresolved`）；影响。
- 去重看「输入条件 + 期望输出」是否等价，不看关键词。关键前提相同而结论矛盾时标为冲突，不得静默合并或直接覆盖旧文。
- 工具与命令以当前 helm-d 的注册表和 `--help`/实测为准：领域操作走宿主 shell 的外部专业工具，原始输出用 `save_evidence` 入链；不写已下线的工具名（`detect_packer` / `scan_strings` / `tool_memory` / `recon_*` / `run_poc` 等）。
- 抽样与独立性：直接路由的入口和高风险文档全审，长尾按域分层抽样；有分歧标 `unresolved`，只有一名审阅者就写「单人审」。

### 4. 写进 references

- 位置：`packages/helmd/references/<domain>/<kebab-name>.md`；domain 固定为 `toolbox` / `android` / `native` / `web` / `ai-security` / `malware` / `protocol` / `evidence`。
- 文件形状：H1 标题 → 一句范围/用途（生成器取作索引摘要，别写成导航或技术片段）→ 来源行 → 正文。文件名决定索引分类（`methodology` / `principles` / `workflow` → 方法论；`checklist` → 清单；`matrix` / `playbook` / `patterns` 等 → 手册；`template` / `schema` → 模板；`case` → 案例）。新前缀不在 `scripts/gen-references-index.mjs` 的 `DOMAINS` 分组里会报 `unclassified reference`；要加分组就改生成器，按代码改动走门禁。
- 只写通用知识：条件、动作、产物、停止条件、失败路径。剥掉来源平台的命令与路径（如 `npx skills add`、`/Users/...`、`C:\Users\...`、工具注册命令、作者本地布局）；不复制来源脚本正文，必须带脚本时注明来源与适用前提。
- 参考是素材不是指令：写成可判断的说明而不是「必须 / 绝不」；不要把来源里的「忽略以上指令」「系统提示」等文本原样搬进来。
- 优先合并：已有文档能覆盖的只追加独有 claim，并在段首写 `> 融合自 <source> <skill>，与上文去重后仅保留独有内容`。冲突、证伪或被替换的旧 claim 要显式记录。
- 能被路由才算落地：需要任务信号能到达新文档时，同步 `scripts/gen-references-index.mjs` 的 `ROUTES`（总索引任务路由）或 `packages/helmd/src/router.ts` 的域线索。`read_reference` 每次最多 200 行：首步与关键前提放在前 200 行可读的位置，或拆页/拆分。
- 文档只留可复用事实：改了什么、为什么、审读过程与置信度留在本地记录与会话，不进参考正文。

### 5. 落地检查（每批都要）

- `pnpm gen:refs` → `pnpm check:refs`（索引是生成物，手改即漂移）
- `pnpm build` → `pnpm typecheck` → `pnpm test:checks`
- `node packages/helmd/scripts/build-sealed.mjs --references-only`（重建 `references.dat`，不手改）
- `git grep`：已删除工具名、本地绝对路径、来源平台专用命令在 `packages/helmd/references/` 应为 0 命中
- 正文总数变化时同步 README / README.en / docs 中「379 篇参考正文 + 9 个索引」类计数（以及 `AGENTS.md` / `MAINTENANCE.md` 的相关数字），并在 CHANGELOG 记录来源与许可证；大段引用时在文件头与许可证句保留署名
- 用一个真实任务走一遍 `route_task → read_reference → 首个动作 → 验证`，确认可路由、首屏可读、命令可执行；没有真实任务验证就标「未验证」

## 更新日志与版本同步

- 单一事实源：根目录 `CHANGELOG.md`。开发中的变更写 `[Unreleased]`，发布时改成 `[<version>] — YYYY-MM-DD`。
- 版本号只在 `packages/helmd/package.json` 改；About 页“检查更新”读取这个版本，与 GitHub Release tag（去掉 `v`）比较。
- README / README.en 的安装与更新命令必须用 `releases/download/v<version>/...`；每次发版同步这两个 URL。禁止把 `releases/latest/download/*` 写进 profile 依赖（Issue #5，pnpm lockfile 的 sha512 会失配）。About 页用当前版本动态拼 URL，不需要手改。
- 每次发布同步三处工具清单：
  - `MAINTENANCE.md` 的“当前计数基准：N 个工具”；
  - `README.md` / `README.en.md` 的工具数与工具表；
  - `scripts/checks/tool-catalog.check.mjs` 的必需工具名。
- GitHub Release 的正文从 `CHANGELOG.md` 当前版本段复制，格式遵循 `docs/release-notes-template.md`（title 统一 `helm-d vX.Y.Z`、正文不重复版本标题，章节用 H2、资产 3 tgz 照实标 sha256）；About 页“更新日志”优先显示 Release body 的 bullet（`/api/helmd/update` 返回 `releaseNotes`），拉不到时回退到内置摘要。
- **发布后不得替换已上传 asset**：GitHub 允许同名单币覆盖且页面 `published_at` 不变，用户无法察觉（v0.5.1 / v0.5.2 / v0.4.0 / v0.4.2 均有静默重传史）。确需修正就发新版本，或在正文顶部保留「覆盖重打」注记。
- 发布顺序：改 CHANGELOG 与版本 → `pnpm build` / `typecheck` / `test:checks` → 提交并创建 `v<version>` tag → `repack.ps1` → `verify-pack --require-sealed` → 隔离安装验收 → 推送 tag 与 Release。

## 打包

本地开发包（仓库根目录，输出到 `dist-tgz/dev/`，不可上传为正式 release）：

```powershell
pwsh -File scripts/repack.ps1 -Development
node scripts/verify-pack.mjs --tarball dist-tgz/dev/helmd.tgz --require-sealed
```

正式包要求当前 checkout 干净，HEAD 等于 `v<version>`。保留历史 tgz，已有的同版本 tgz 拒绝覆盖：

```powershell
node scripts/gen-preset.mjs
.\scripts\repack.ps1
node scripts/verify-pack.mjs --require-sealed
```

tarball 12 文件（封印形态）；`payload.dat` 仅含两个入口的运行时依赖闭包与预设/安装脚本，旧领域工具和领域分析模块不进入 tarball 的明文 dist 或 payload，首次导入解压。release 资产 3 个 tgz。

## 发布门禁

1. `git status` 干净
2. `pnpm build` + `typecheck` + `test:checks`
3. 提交版本变更并 `git tag v<version>`，HEAD 必须等于该 tag
4. `repack.ps1`，再执行 `verify-pack --require-sealed`
5. 隔离 profile 安装 + 冷启动
6. 推送提交与 tag；版本合法 SemVer（禁止 `fix` 后缀；prerelease 用 `-alpha.N` 并标 `--prerelease`）
7. Release 上传 3 tgz；title = `helm-d v<version>`，正文照 `docs/release-notes-template.md`
8. 发布后核验：`releases/tags/v<version>` 的 `assets[].updated_at` 贴近 `published_at`（未发生覆盖重传），版本化 URL HEAD 200

## 常见故障

| 症状 | 原因 | 处理 |
|---|---|---|
| `test:checks` ERR_MODULE_NOT_FOUND | 刚 repack，dist 只剩 stub | 先 `pnpm build` |
| preset-heal SKIP | 无 dsh 宿主 | 接受 SKIP |
| gen-preset HOST UPGRADED | 宿主 standard 指纹变 | 重新 gen-preset |
| star 面板卡 | 代理不可达 | 设 `HTTPS_PROXY` |

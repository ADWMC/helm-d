# DSH 0.3 compatibility patch note

## Repro / impact

On DSH NEXT v2.0.27-next with upstream DSH 0.3.0-rc.1, the host skips `@adwmc/helm-d@0.7.1` at profile load. The log cites `@deepseek-ai/dsh-settings` and `@deepseek-ai/dsh-tools` ranges capped below `0.2.3-alpha.3`; the plugin never executes, so its settings entry, workbench and analysis tools do not appear.

## Source review

Runtime code uses `ctx.tools.register`, `ctx.inject`, `ctx.systemPrompt`/sections, `ctx.webServer`/API routes and an `llm/stream` hook. The check scripts exercise `Session.create` and `ToolsService.resolve` against the installed host API; those are part of the official 0.3 breaking-change list. The runtime source does not call `agent-loop`, `deepseekAuth`, `list_agents`, or worktree APIs. Because the host seam APIs themselves changed in 0.3, this patch does not assert runtime compatibility — only that the version gate no longer suppresses the bundle.

## Local change

In `packages/helmd/package.json`, appended `>=0.3.0-0 <0.4.0-0` to the `@deepseek-ai/cordis`, `@deepseek-ai/dsh-settings`, and `@deepseek-ai/dsh-tools` peer/dev ranges. No source, preset, generated artifact, config shape, or tool behavior changed.

## Verification state

- Gate: proposed ranges admit 0.3.0-rc.1 while retaining all existing 0.2.x targets; `0.2.3-alpha.3` remains excluded, matching upstream's existing test expectation — passed.
- `pnpm build` / `pnpm typecheck` / `pnpm test:checks`: NOT RUN (no pnpm-installed dependencies in this checkout; host-package contract checks would SKIP without an installed compatible host).
- Live host load + settings/workbench smoke + core analysis tools: NOT RUN.

Status: 发现问题 (version gate confirmed); core-function pass UNVERIFIED / uncertain because of real 0.3 seam changes.

## Upstream uncertainty for maintainer

0.3 moves tools to a Native/PTC registry, changes session-prompt assembly, and changes session status. Reconcile `ctx.tools.register`, the prompt-section service, `Session.create`/append in the checks, and `ToolsService.resolve` against 0.3 before claiming support. Also decide whether helm-d's security-analysis persona overlaps with any 0.3 built-in capability; user instruction is to keep the plugin and flag the overlap as uncertain.

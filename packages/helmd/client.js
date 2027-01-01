window.__ModuleLoader__.load({ id: "@adwmc/helm-d", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
/**
 * helmd client module (browser half).
 *
 * 1. Session header action: Upgrades the helmd agent preset label into a
 *    native interactive capsule action button (Pill Action Button) via slot
 *    shadowing (`priority: -1`). Smoothly opens the security workbench in the
 *    right sidebar without navigating away, creating empty sessions, or reloading.
 * 2. Right sidebar workbench: Six-tab panel (profile / case / tools / intercept / settings / about)
 *    rendered from official slots and DSH theme tokens.
 *
 * Strictly adheres to DSH design tokens (--dsw-alias-*) and zero emojis.
 */
const React = require("react");
const h = React.createElement;

function safeExternalUrl(value, fallback) {
  try { var url = new URL(value); return /^https?:$/.test(url.protocol) ? url.href : fallback; } catch (e) { return fallback; }
}

function ChevronIcon(props) {
	const open = props && props.open;
	return h("svg", {
		viewBox: "0 0 14 14", width: 14, height: 14, fill: "none",
		stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round",
		"aria-hidden": "true",
		style: {
			flex: "none",
			color: "var(--dsw-alias-label-tertiary)",
			transition: "transform .16s ease",
			transform: open ? "rotate(180deg)" : "rotate(0deg)",
		},
	},
		h("path", { d: "M3.5 5.25L7 8.75l3.5-3.5" }),
	);
}

function CloseIcon(props) {
	return h("svg", {
		viewBox: "0 0 14 14", width: 14, height: 14, fill: "none",
		stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round",
		"aria-hidden": "true",
		style: {
			flex: "none",
			color: "var(--dsw-alias-label-tertiary)",
		},
	},
		h("path", { d: "M3.5 3.5l7 7M10.5 3.5l-7 7" }),
	);
}

function HelmdMark(props) {
	const height = (props && props.height) || 16;
	const width = Math.round(height * 206 / 168);
	const maskId = React.useMemo(function () {
		return "helmd-mark-crack-" + (++helmdMarkSeq);
	}, []);
	return h("svg", {
		width,
		height,
		viewBox: "20 44 206 168",
		fill: "none",
		className: props && props.className,
		"aria-hidden": "true",
		style: Object.assign({ flex: "none", display: "block" }, props && props.style),
	},
		h("defs", null,
			h("mask", { id: maskId, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 256, height: 256 },
				h("rect", { width: 256, height: 256, fill: "#fff" }),
				h("path", {
					d: "M224 100 208 114 216 124 202 136",
					fill: "none",
					stroke: "#000",
					strokeWidth: 8,
					strokeLinecap: "round",
					strokeLinejoin: "round",
				}),
			),
		),
		h("g", {
			fill: "none",
			stroke: "currentColor",
			strokeWidth: 28,
			strokeLinecap: "round",
			strokeLinejoin: "round",
		},
			h("path", { d: "M38 60V196M94 60V196M38 128H94" }),
			h("path", { d: "M208 60V196" }),
			h("g", { mask: "url(#" + maskId + ")" },
				h("path", { d: "M208 112C166 108 142 128 142 148C142 172 166 188 208 184" }),
			),
			h("path", { d: "M164 134 180 148 164 162", strokeWidth: 12 }),
			h("path", { d: "M184 162H198", strokeWidth: 12 }),
		),
	);
}

exports.inject = ["slots", "sidebarRight", "sidebarRightTabs"];

exports.apply = function apply(ctx) {
	// --------------------------------------------------------------------------
	// 1. Header Capsule Action Button: HelmdPresetCapsuleButton
	//    Upgrades the header's helmd label into an interactive capsule button.
	// --------------------------------------------------------------------------
	//    Upgrades the header's helmd label into an interactive capsule button.
	// --------------------------------------------------------------------------
	function HelmdPresetCapsuleButton(props) {
		const preset = props.useSessions ? props.useSessions(function (state) {
			const s = state.byId && state.byId[props.sessionId];
			const val = s && s.projectionValues && s.projectionValues.agentPreset;
			return typeof val === "string" ? val : undefined;
		}) : undefined;

		const [hovered, setHovered] = React.useState(false);
		const [active, setActive] = React.useState(false);
		const [open, setOpen] = React.useState(false);
		const rootRef = React.useRef(null);

		// Dismiss on outside click or Escape key
		React.useEffect(() => {
			if (!open) return;
			function handlePointerDown(e) {
				if (rootRef.current && !rootRef.current.contains(e.target)) {
					setOpen(false);
				}
			}
			function handleKeyDown(e) {
				if (e.key === "Escape") {
					setOpen(false);
				}
			}
			document.addEventListener("pointerdown", handlePointerDown, true);
			document.addEventListener("keydown", handleKeyDown, true);
			return () => {
				document.removeEventListener("pointerdown", handlePointerDown, true);
				document.removeEventListener("keydown", handleKeyDown, true);
			};
		}, [open]);

		// If no preset is associated, follow AgentPresetLabel contract and return null
		if (preset === undefined) return null;

		// Only helm-d sessions get a workbench capsule. Other presets keep the
		// official AgentPresetLabel untouched: this registration deliberately
		// uses its own id instead of shadowing `agent-preset`.
		if (preset !== "helmd") return null;

		// The right sidebar is the primary workbench surface. The popover is only
		// a fallback for hosts without the sidebarRight service — opening both at
		// once duplicated the whole panel over the conversation.
		function handleToggleWorkbench(e) {
			e.preventDefault();
			e.stopPropagation();

			const sid = props.sessionId;
			const activateTab = () => {
				let opened = false;
				if (ctx.sidebarRight) {
					if (sid && typeof ctx.sidebarRight.openTabIn === "function") {
						try { ctx.sidebarRight.openTabIn(sid, "eval"); opened = true; } catch (err) {}
					}
					if (!opened && typeof ctx.sidebarRight.openTab === "function") {
						try { ctx.sidebarRight.openTab("eval"); opened = true; } catch (err) {}
					}
					if (typeof ctx.sidebarRight.isExpanded === "function" && !ctx.sidebarRight.isExpanded()) {
						try {
							if (typeof ctx.sidebarRight.toggleExpanded === "function") {
								ctx.sidebarRight.toggleExpanded();
								opened = true;
							}
						} catch (err) {}
					}
				}
				return opened;
			};
			if (activateTab()) {
				setOpen(false);
				return;
			}
			setOpen((prev) => !prev);
		}

		return h("div", {
			ref: rootRef,
			className: "helmd-capsule-wrapper",
			style: { position: "relative", display: "inline-flex", alignItems: "center" },
		},
			h("button", {
				type: "button",
				className: "helmd-capsule-action",
				"aria-expanded": open,
				"aria-label": "打开 helmd 安全分析工作台",
				title: "打开 helmd 安全分析工作台 (破甲 / Case / 拦截 / 关于)",
				onClick: handleToggleWorkbench,
				onMouseEnter: () => setHovered(true),
				onMouseLeave: () => { setHovered(false); setActive(false); },
				onMouseDown: () => setActive(true),
				onMouseUp: () => setActive(false),
				style: {
					display: "inline-flex",
					alignItems: "center",
					gap: 5,
					height: 22,
					padding: "0 8px 0 6px",
					borderRadius: 6,
					border: `1px solid ${open || active ? "var(--dsw-alias-border-l1)" : hovered ? "var(--dsw-alias-border-l4)" : "var(--dsw-alias-border-l3)"}`,
					background: open || active ? "var(--dsw-alias-interactive-bg-active)" : hovered ? "var(--dsw-alias-interactive-bg-hover)" : "var(--dsw-alias-bg-layer-1)",
					color: hovered || open ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
					fontSize: 12,
					fontWeight: 500,
					lineHeight: "20px",
					cursor: "pointer",
					outline: "none",
					userSelect: "none",
					transition: "background .12s ease, border-color .12s ease, color .12s ease, transform .08s ease",
					transform: active ? "scale(0.97)" : "scale(1)",
					boxSizing: "border-box",
				},
			},
				h(HelmdMark, {
					height: 16,
					style: {
						color: "var(--dsw-alias-state-success-primary)",
						opacity: 0.95,
						transition: "transform .16s ease",
						transform: hovered || open ? "scale(1.08)" : "scale(1)",
					},
				}),
				h("span", {
					style: {
						fontFamily: "inherit",
						fontWeight: 600,
						color: "var(--dsw-alias-label-primary)",
					},
				}, "工作台"),
				h(ChevronIcon, { open: open }),
			),
				open ? h("div", {
					className: "helmd-workbench-popover",
					style: {
						position: "absolute",
						top: "calc(100% + 6px)",
						left: 0,
						zIndex: 1000,
						width: 470,
						maxWidth: "min(470px, 92vw)",
						height: 580,
						maxHeight: "min(580px, 84vh)",
						borderRadius: 16,
						background: "var(--dsw-alias-bg-layer-1)",
						border: "1px solid var(--dsw-alias-border-l1)",
						boxShadow: "0 16px 36px rgba(0,0,0,0.45), 0 4px 12px rgba(0,0,0,0.25)",
						overflow: "hidden",
						display: "flex",
						flexDirection: "column",
					},
				},
					h(HelmdWorkbenchPanel, {
						sessionId: props.sessionId,
						onClose: () => setOpen(false),
					})
				) : null,
				h(HelmdGatePanel)
			);
		}

	// Keep the official agent-preset label. The capsule is a separate workbench
	// action, so non-helmd sessions are never shadowed by this plugin.
	ctx.slots.inject("conversation.session.header.actions", function* () {
		yield ctx.slots.register({
			name: "conversation.session.header.actions",
			id: "helm-d:workbench",
			order: -9,
		}, HelmdPresetCapsuleButton);
	});

	// --------------------------------------------------------------------------
	// 3. Right Sidebar Workbench Tab: 破甲 / Case / 拦截 / 关于

	// ── 视觉基础（对齐 DSH 原生 token） ─────────────────────────
	// Hover / focus / scrollbar states need real CSS; structural styles stay
	// inline. The sheet renders inside the panel and is removed on unmount.
	const GREEN = "var(--dsw-alias-state-success-primary)";
	const TONE = {
		success: GREEN,
		warn: "var(--dsw-alias-state-warn-primary)",
		error: "var(--dsw-alias-state-error-primary)",
		info: "var(--dsw-alias-state-business-primary)",
		muted: "var(--dsw-alias-label-tertiary)",
	};
	const CODE = "var(--ds-font-family-code)";
	const PROFILE_META = {
		"ds4.1f": { tag: "全量主档", desc: "全部域规则 · 完整破甲 · 默认档" },
		"k3.2f": { tag: "Kimi K3.2 Flash", desc: "ds4.1f 去覆盖声明 · 精简俚语路由 · 按 Kimi K3.2 Flash 实测" },
		stealth: { tag: "轻量隐匿", desc: "最小输出 · 只读优先 · 单目标收敛" },
		"redteam-max": { tag: "渗透加厚", desc: "全链路攻击 · 攻防双栏 · 产物成套" },
	};

	const WORKBENCH_CSS = [
		"button{appearance:none;-webkit-appearance:none;color-scheme:inherit}",
		".hm-scroll{scrollbar-width:thin;scrollbar-color:var(--dsw-alias-scrollbar-bg-l2) transparent}",
		".hm-scroll::-webkit-scrollbar{width:8px;height:8px}",
		".hm-scroll::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l2);border-radius:4px;background-clip:padding-box;border:2px solid transparent}",
		".hm-scroll::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-scrollbar-hover-l2)}",
		".hm-row{transition:background .1s}",
		".hm-row:hover{background:var(--dsw-alias-interactive-bg-hover)}",
		".hm-tab{transition:color .1s}",
		".hm-tab:hover{color:var(--dsw-alias-label-primary)}",
		".hm-btn{transition:background .1s,border-color .1s}",
		".hm-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}",
		".hm-fade{animation:ds-in .12s ease-out both}",
		"@keyframes ds-in{from{opacity:0}to{opacity:1}}",
		"@media (prefers-reduced-motion: reduce){.helmd-workbench .hm-fade{animation:none!important}.helmd-workbench *{transition:none!important}}",
	].map(function (rule) {
		return rule.charAt(0) === "@" ? rule : ".helmd-workbench " + rule;
	}).join("\n");

	const S = {
		card: {
			background: "var(--dsw-alias-settings-card-fill)",
			border: "0.5px solid var(--dsw-alias-settings-card-stroke)",
			borderRadius: "var(--dsw-radius-md)",
			padding: "12px 14px",
		},
		title: { fontSize: 13, fontWeight: 600, margin: 0, color: "var(--dsw-alias-label-primary)" },
		body: { fontSize: 13, lineHeight: "20px", color: "var(--dsw-alias-label-secondary)" },
		caption: { fontSize: 11, lineHeight: "16px", color: "var(--dsw-alias-label-tertiary)" },
		label: { fontSize: 12, fontWeight: 500, color: "var(--dsw-alias-label-tertiary)" },
		pill: function (color, quiet) {
			return {
				display: "inline-flex", alignItems: "center", padding: "1px 6px", borderRadius: 4,
				fontSize: 10.5, lineHeight: "17px", fontWeight: 500, whiteSpace: "nowrap",
				color: quiet ? "var(--dsw-alias-label-secondary)" : color,
				background: quiet ? "var(--dsw-alias-bg-module-platform)" : "color-mix(in srgb, " + color + " 14%, transparent)",
				border: "none",
			};
		},
	};

	const SEVERITY_COLOR = {
		critical: "var(--dsw-alias-state-error-primary)",
		high: "var(--dsw-alias-state-warn-primary)",
		medium: "var(--dsw-alias-state-business-primary)",
		low: "var(--dsw-alias-label-secondary)",
		info: "var(--dsw-alias-label-tertiary)",
	};
	function severitySummary(findings) {
		if (!Array.isArray(findings) || findings.length === 0) return "0";
		var counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
		findings.forEach(function (f) { if (counts[f.severity] !== undefined) counts[f.severity] += 1; });
		return findings.length + " · C" + counts.critical + " H" + counts.high + " M" + counts.medium + " L" + counts.low;
	}

	function StatTile(props) {
		return h("div", {
			style: {
				flex: 1, minWidth: 0, padding: "9px 11px", borderRadius: "var(--dsw-radius-sm)",
				background: "var(--dsw-alias-bg-layer-1)",
				border: "0.5px solid var(--dsw-alias-border-l1)",
			},
		},
			h("div", { style: S.caption }, props.label),
			h("div", {
				style: {
					marginTop: 2, fontSize: 20, fontWeight: 500, lineHeight: "26px",
					fontVariantNumeric: "tabular-nums",
					color: props.tone || "var(--dsw-alias-label-primary)",
				},
			}, String(props.value)),
			props.hint ? h("div", { style: Object.assign({}, S.caption, { marginTop: 1 }) }, props.hint) : null,
		);
	}

	function EmptyState(props) {
		return h("div", {
			style: {
				display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
				gap: 6, padding: "28px 16px", textAlign: "center",
			},
		},
			props.icon ? h("div", { style: { color: "var(--dsw-alias-label-tertiary)", display: "flex" } }, props.icon) : null,
			h("div", { style: { fontSize: 13, color: "var(--dsw-alias-label-secondary)" } }, props.title),
			props.hint ? h("div", { style: Object.assign({}, S.caption, { maxWidth: 260 }) }, props.hint) : null,
		);
	}

	// ── Tab 1: Case ──────────────────────────────────────────────
	function CaseTab(props) {
		var severityFilterState = React.useState("all"); var severityFilter = severityFilterState[0]; var setSeverityFilter = severityFilterState[1];
		var statusFilterState = React.useState("all"); var statusFilter = statusFilterState[0]; var setStatusFilter = statusFilterState[1];
		var findingBusyState = React.useState(""); var findingBusy = findingBusyState[0]; var setFindingBusy = findingBusyState[1];
		var expandedState = React.useState({}); var expandedDetails = expandedState[0]; var setExpandedDetails = expandedState[1];

		var cd = props.caseData;
		if (!cd || !cd.active) {
			var recent = Array.isArray(cd && cd.cases) ? cd.cases : [];
			return h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
					h("span", { style: S.title }, "当前会话未绑定 case"),
					props.onRefresh ? h("button", {
						type: "button", onClick: props.onRefresh, className: "hm-btn",
						style: {
							marginLeft: "auto", height: 24, padding: "0 8px", borderRadius: 4,
							border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent",
							color: "var(--dsw-alias-label-secondary)", fontSize: 11, cursor: "pointer",
						},
					}, "刷新") : null
				),
				h("div", { style: Object.assign({}, S.caption, { marginTop: 4 }) },
					"工作台只显示本会话通过 begin_case / case_status 绑定的案件，不再自动挑磁盘上最新的 open case。"
				),
				recent.length ? h("div", { style: { marginTop: 10 } },
					h("div", { style: S.caption }, "磁盘上最近的 case（在对话里用 case_status(name) 绑定）"),
					h("div", { style: { display: "flex", flexDirection: "column", gap: 4, marginTop: 4 } },
						recent.map(function (c) {
							return h("div", {
								key: c.name,
								style: {
									display: "flex", alignItems: "baseline", gap: 8,
									padding: "5px 6px", borderRadius: "var(--dsw-radius-xs)",
									background: "var(--dsw-alias-bg-layer-1)",
								},
							},
								h("span", { style: { fontFamily: CODE, fontSize: 11, color: TONE.muted, flex: "none" } }, c.status || "?"),
								h("span", {
									style: {
										flex: 1, minWidth: 0, fontSize: 12,
										color: "var(--dsw-alias-label-secondary)",
										overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
									},
								}, c.name),
								h("span", { style: { fontSize: 11, color: TONE.muted, flex: "none" } },
									(c.evidenceCount || 0) + " E" +
									(c.findingsBySeverity ? " · C" + c.findingsBySeverity.critical + " H" + c.findingsBySeverity.high : "") +
									(c.staleFindings ? " · STALE " + c.staleFindings : "")
								)
							);
						})
					)
				) : null,
				h("div", { style: Object.assign({}, S.caption, { marginTop: 10 }) },
					"新任务先在对话里调用 begin_case(goal, samples)。"
				)
			);
		}
		var hyps = cd.hypotheses || [];
		var findings = Array.isArray(props.findings) ? props.findings : [];
		var evidence = Array.isArray(props.evidence) ? props.evidence : [];
		var severityRank = { critical: 5, high: 4, medium: 3, low: 2, info: 1 };
		var visibleFindings = findings
			.filter(function (f) { return (severityFilter === "all" || f.severity === severityFilter) && (statusFilter === "all" || f.status === statusFilter); })
			.slice().sort(function (a, b) { return (severityRank[b.severity] || 0) - (severityRank[a.severity] || 0) || String(a.id || "").localeCompare(String(b.id || "")); });
		var criticalCount = findings.filter(function (f) { return f.severity === "critical"; }).length;
		var highCount = findings.filter(function (f) { return f.severity === "high"; }).length;
		function patchFinding(f, status) {
			// F-010 (UX audit): a missing sessionId used to return silently —
			// the triage buttons appeared dead. Explain instead.
			if (!props.sessionId) {
				if (props.onNotice) props.onNotice("当前面板没有会话 id，无法更新结论状态；请从 helmd 会话打开工作台。");
				return;
			}
			setFindingBusy(f.id + ":" + status);
			fetch("/api/helmd/case/findings", {
				method: "POST", headers: { "content-type": "application/json" },
				body: JSON.stringify({ sessionId: props.sessionId, id: f.id, status: status, note: "workbench triage" }),
			}).then(function (r) { return r.json(); }).then(function (res) {
				if (!res || !res.ok) throw new Error((res && res.error) || "更新失败");
				if (props.onRefresh) props.onRefresh();
			}).catch(function (e) { if (props.onNotice) props.onNotice(String(e.message || e)); })
				.then(function () { setFindingBusy(""); });
		}
		var hypRows = hyps.map(function (hh) {
			var color = hh.status === "confirmed" ? TONE.success
				: hh.status === "refuted" ? TONE.error
				: hh.status === "blocked" ? TONE.warn
				: TONE.info;
			return h("div", {
				key: hh.id, className: "hm-row",
				style: {
					display: "flex", alignItems: "flex-start", gap: 8,
					padding: "7px 6px", borderRadius: "var(--dsw-radius-xs)",
				},
			},
				h("span", {
					style: { width: 6, height: 6, borderRadius: 999, background: color, flex: "none", marginTop: 6 },
				}),
				h("span", {
					style: { fontFamily: CODE, fontSize: 11, lineHeight: "17px", color: TONE.muted, minWidth: 42, flex: "none" },
				}, hh.id),
				h("span", {
					style: {
						flex: 1, minWidth: 0, fontSize: 12, lineHeight: "18px",
						color: "var(--dsw-alias-label-secondary)",
					},
				}, hh.statement),
				h("span", { style: S.pill(color) }, hh.status)
			);
		});
		// F-015 (UX audit): the report/SARIF export endpoints existed but had no
		// UI entry — the analysis product could not be taken out of the tab.
		var exportBase = props.sessionId
			? "?sessionId=" + encodeURIComponent(String(props.sessionId))
			: "";
		var exportLink = { color: TONE.info, textDecoration: "none", fontSize: 11 };
		return h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
					h("span", {
						style: {
							flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600,
							color: "var(--dsw-alias-label-primary)",
							overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
						},
					}, cd.name || "case"),
					h("a", {
						href: "/api/helmd/case/report" + exportBase, target: "_blank", rel: "noopener noreferrer",
						title: "下载当前 case 的 markdown 报告", style: exportLink,
					}, "报告"),
					h("a", {
						href: "/api/helmd/case/sarif" + exportBase, target: "_blank", rel: "noopener noreferrer",
						title: "下载当前 case 的 SARIF 2.1.0 文件", style: exportLink,
					}, "SARIF"),
					h("button", {
						type: "button", onClick: props.onRefresh, className: "hm-btn",
						style: {
							height: 24, padding: "0 8px", borderRadius: 4,
							border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent",
							color: "var(--dsw-alias-label-secondary)", fontSize: 11, cursor: "pointer",
						},
					}, "刷新"),
					h("span", { style: S.pill(TONE.info) }, "本会话"),
					h("span", { style: S.pill(TONE.success) }, "OPEN")
				),
				cd.goal ? h("div", { style: Object.assign({}, S.body, { marginTop: 6 }) }, cd.goal) : null,
				h("div", { style: S.caption }, [cd.mode, cd.route].filter(Boolean).join(" · ")),
				h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 12 } },
					h(StatTile, { label: "证据", value: cd.evidenceCount || 0, tone: TONE.info }),
					h(StatTile, {
						label: "未决假设",
						value: cd.openHypotheses || 0,
						tone: (cd.openHypotheses || 0) > 0 ? TONE.warn : TONE.success,
					}),
					h(StatTile, {
						label: "Critical / High",
						value: criticalCount + " / " + highCount,
						tone: criticalCount > 0 ? TONE.error : highCount > 0 ? TONE.warn : TONE.success,
					})
				)
			),
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: hyps.length ? 6 : 0 } },
					h("span", { style: S.title }, "假设"),
					h("span", { style: S.caption }, String(hyps.length))
				),
				hypRows.length > 0
					? h("div", { style: { display: "flex", flexDirection: "column", gap: 2 } }, hypRows)
					: h(EmptyState, {
						title: "还没有假设",
						hint: "用 record_hypothesis 记录可证伪的判断，再用 update_hypothesis 裁决。",
					})
			),
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: findings.length ? 6 : 0, gap: 8, flexWrap: "wrap" } },
					h("span", { style: S.title }, "结论"),
					h("span", { style: S.caption }, severitySummary(findings)),
					h("select", {
						value: severityFilter, onChange: function (e) { setSeverityFilter(e.target.value); },
						style: { height: 24, borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)", fontSize: 11 },
					}, ["all", "critical", "high", "medium", "low", "info"].map(function (v) { return h("option", { key: v, value: v }, v === "all" ? "全部等级" : v); })),
					h("select", {
						value: statusFilter, onChange: function (e) { setStatusFilter(e.target.value); },
						style: { height: 24, borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)", fontSize: 11 },
					}, ["all", "candidate", "verified", "rejected", "duplicate", "wontfix"].map(function (v) { return h("option", { key: v, value: v }, v === "all" ? "全部状态" : v); }))
				),
				findings.length > 0
					? h("div", { style: { display: "flex", flexDirection: "column", gap: 6 } },
						visibleFindings.map(function (f, index) {
							var sevColor = SEVERITY_COLOR[f.severity] || TONE.muted;
							return h("div", {
								key: "finding-" + index,
								style: {
									padding: "7px 9px", borderRadius: 4,
									background: "var(--dsw-alias-bg-layer-1)",
									border: "0.5px solid var(--dsw-alias-border-l1)",
								},
							},
								h("div", { style: { display: "flex", alignItems: "center", gap: 6 } },
									h("span", { style: S.pill(sevColor) }, String(f.severity || "info").toUpperCase()),
									f.status ? h("span", { style: S.pill(TONE.muted, true) }, f.status) : null,
									f.id ? h("span", { style: { fontFamily: CODE, fontSize: 10, color: TONE.muted } }, f.id) : null,
									h("span", { style: { flex: 1 } }),
									f.seenCount > 1 ? h("span", { style: S.caption }, "×" + f.seenCount) : null
								),
								h("div", { style: { marginTop: 3, fontSize: 12, fontWeight: 500, color: "var(--dsw-alias-label-primary)" } }, f.title),
								f.detail ? h("div", null,
									h("div", { style: { marginTop: 2, fontSize: 11, lineHeight: "17px", color: "var(--dsw-alias-label-secondary)", whiteSpace: "pre-wrap" } },
										expandedDetails[f.id] ? f.detail : f.detail.slice(0, 240)
									),
									f.detail.length > 240 ? h("button", {
										type: "button", onClick: function () {
											setExpandedDetails(function (prev) {
												var next = Object.assign({}, prev);
												next[f.id] = !prev[f.id];
												return next;
											});
										},
										style: { border: 0, background: "none", padding: 0, fontSize: 10.5, color: TONE.info, cursor: "pointer", marginTop: 2 },
									}, expandedDetails[f.id] ? "收起" : "展开全部（" + f.detail.length + " 字）") : null
								) : null,
								f.evidence ? h("div", { style: { marginTop: 3, fontFamily: CODE, fontSize: 10.5, color: TONE.muted } }, f.evidence) : null,
								h("div", { style: { marginTop: 6, padding: "7px 8px", borderRadius: 4, background: "var(--dsw-alias-bg-layer-1)", border: "0.5px solid var(--dsw-alias-border-l3)", fontSize: 11, lineHeight: "17px", overflowWrap: "anywhere" } },
									h("div", { style: { color: TONE.info, fontWeight: 600 } }, "漏洞研判 · " + (f.assessment ? ({ matched: "引文已核对", not_assessed: "待核对", mismatch: "证据不匹配", stale: "证据已变化" }[f.assessment.evidenceCheck] || "待核对") : "待核对")),
									h("div", { style: { color: "var(--dsw-alias-label-secondary)" } }, "分诊状态：" + (f.status || "未知") + " · 置信度：" + (f.confidence || "未标注")),
									h("div", { style: { color: f.assessment && (f.assessment.evidenceCheck === "stale" || f.assessment.evidenceCheck === "mismatch") ? TONE.warn : TONE.muted } }, f.assessment ? f.assessment.reason : "尚无机器核对结果"),
									f.confidenceRationale ? h("div", { style: { marginTop: 3, whiteSpace: "pre-wrap" } }, "判断依据：" + f.confidenceRationale) : h("div", { style: { color: TONE.muted } }, "判断依据：未记录"),
									f.negativeControl ? h("div", { style: { marginTop: 3, whiteSpace: "pre-wrap" } }, "反证 / 对照：" + f.negativeControl) : h("div", { style: { color: TONE.muted } }, "反证 / 对照：未记录"),
									(f.negativeEvidenceIds || []).map(function (id) { return h("a", { key: "negative-" + id, href: "#case-evidence-" + id, style: { color: TONE.info, marginRight: 8 } }, "反证 " + id); }),
									(f.assessment && f.assessment.quotes || []).map(function (item, qi) { return h("div", { key: item.evidenceId + "-" + qi, style: { marginTop: 4, color: item.matched ? "var(--dsw-alias-label-secondary)" : TONE.warn, whiteSpace: "pre-wrap" } },
										h("a", { href: "#case-evidence-" + item.evidenceId, style: { color: TONE.info } }, item.evidenceId), " · " + (item.matched ? "逐字匹配" : "无法匹配") + " · “" + item.quote + "”"); }),
									(f.evidenceIds || []).length ? h("div", { style: { marginTop: 4 } }, "正向证据：", (f.evidenceIds || []).map(function (id) { return h("a", { key: "positive-" + id, href: "#case-evidence-" + id, style: { color: TONE.info, marginRight: 8 } }, id); })) : null
								),
								f.repro
									? h("div", { style: { marginTop: 2, fontFamily: CODE, fontSize: 10.5, color: TONE.muted } }, "repro: " + f.repro)
									: h("div", { style: { marginTop: 2, fontSize: 10.5, color: TONE.warn } }, "repro: MISSING"),
								f.id ? h("div", { style: { display: "flex", gap: 5, marginTop: 5, flexWrap: "wrap" } },
									["verified", "rejected", "duplicate", "wontfix"].map(function (status) {
										var busy = findingBusy === f.id + ":" + status;
										return h("button", {
											key: status, type: "button", disabled: !!findingBusy || f.status === status,
											onClick: function () { patchFinding(f, status); },
											style: {
												height: 20, padding: "0 6px", borderRadius: 3,
												border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent",
												color: f.status === status ? TONE.muted : "var(--dsw-alias-label-secondary)",
												fontSize: 10, cursor: findingBusy ? "default" : "pointer",
											},
										}, busy ? "…" : status);
									})
								) : null
							);
						})
					)
					: h(EmptyState, {
						title: "还没有结论",
						hint: "record_finding 后，结论与引用的证据会出现在这里。",
					})
			),
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: evidence.length ? 6 : 0 } },
					h("span", { style: S.title }, "证据"),
					h("span", { style: S.caption }, String(evidence.length))
				),
				evidence.length > 0
					? h("div", { style: { display: "flex", flexDirection: "column", gap: 1 } },
							evidence.map(function (entry) {
							return h("div", {
								key: entry.id + ":" + entry.file, id: "case-evidence-" + entry.id + (evidence.filter(function (e) { return e.id === entry.id; })[0] === entry ? "" : "-" + encodeURIComponent(entry.file)), className: "hm-row",
								style: { display: "flex", alignItems: "center", gap: 8, padding: "4px 6px", borderRadius: 4 },
							},
								h("span", { style: { fontFamily: CODE, fontSize: 10.5, color: TONE.info, minWidth: 44, flex: "none" } }, entry.id),
								h("span", { style: { flex: 1, minWidth: 0, fontSize: 11, color: "var(--dsw-alias-label-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, entry.file)
							);
						})
					)
					: h(EmptyState, {
						title: "还没有证据",
						hint: "save_evidence 或工具输出落盘后，E 编号会出现在这里。",
					})
			)
		);
	}

	// ── Tab: 工具（外部工具 catalog / 安装状态） ─────────────────
	function ToolsTab(props) {
		var entries = Array.isArray(props.catalog) ? props.catalog : [];
		var noticeState = React.useState("");
		var notice = noticeState[0]; var setNotice = noticeState[1];
		var busyState = React.useState("");
		var busy = busyState[0]; var setBusy = busyState[1];
		var choiceState = React.useState(null);
		var choice = choiceState[0]; var setChoice = choiceState[1];
		// F-016 (UX audit): the asset picker used to mutate choice.assets[0].name
		// directly in onChange (uncontrolled defaultValue + object mutation).
		// Keep a separate selected-asset string instead.
		var pickedAssetState = React.useState("");
		var pickedAsset = pickedAssetState[0]; var setPickedAsset = pickedAssetState[1];
		var queryState = React.useState("");
		var query = queryState[0]; var setQuery = queryState[1];

		function post(path, body) {
			return fetch(path, {
				method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
			}).then(function (r) { return r.json(); }).then(function (res) {
				if (!res || !res.ok) throw new Error((res && res.error) || "请求失败");
				return res.data;
			});
		}
		function refresh(message) {
			setBusy(""); setChoice(null); setNotice(message || "");
			if (props.onRefresh) props.onRefresh();
		}
		function doInstall(id, assetName) {
			setBusy(id);
			post("/api/helmd/tools/install", { id: id, assetName: assetName })
				.then(function (tool) { refresh("已安装 " + tool.name + " " + tool.version); })
				.catch(function (e) { setBusy(""); setNotice(String(e.message || e)); });
		}
		function doUpdate(id, assetName) {
			setBusy(id);
			post("/api/helmd/tools/update", { id: id, assetName: assetName })
				.then(function (tool) { refresh("已更新 " + tool.name + " " + tool.version); })
				.catch(function (e) { setBusy(""); setNotice(String(e.message || e)); });
		}
		function pickRelease(id) {
			var entry = entries.filter(function (e) { return e.id === id; })[0];
			if (entry && entry.asset) { doInstall(id, entry.asset); return; }
			if (entry && entry.assetPattern) { doInstall(id); return; }
			setBusy(id); setNotice(""); setPickedAsset(""); setChoice(null);
			fetch("/api/helmd/tools/releases?id=" + encodeURIComponent(id))
				.then(function (r) { return r.json(); })
				.then(function (res) {
					if (!res || !res.ok) throw new Error((res && res.error) || "读取 release 失败");
					var assets = (res.data.assets || []).filter(function (a) { return a.digest; });
					if (assets.length === 0) throw new Error("该 release 没有带 sha256 摘要的资产，请手动安装");
					if (assets.length === 1) { doInstall(id, assets[0].name); return; }
					setBusy(""); setChoice({ id: id, tag: res.data.tag, assets: assets });
				})
				.catch(function (e) { setBusy(""); setNotice(String(e.message || e)); });
		}
		function uninstall(entry) {
			if (!window.confirm("卸载 " + entry.name + "？只删除 helm-d 管理的目录，不影响系统 PATH。")) return;
			setBusy(entry.id);
			post("/api/helmd/tools/uninstall", { id: entry.id })
				.then(function (tool) { refresh("已卸载 " + tool.name); })
				.catch(function (e) { setBusy(""); setNotice(String(e.message || e)); });
		}

		var filtered = entries.filter(function (e) {
			var q = String(query || "").toLowerCase();
			return q === "" || (e.id + " " + e.name + " " + e.category + " " + e.purpose).toLowerCase().indexOf(q) >= 0;
		}).sort(function (a, b) {
			return String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name));
		});
		var installed = entries.filter(function (e) { return e.health && e.health.installed; }).length;

		return h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
			notice ? h("div", { style: { padding: "7px 9px", borderRadius: 4, fontSize: 11.5, lineHeight: "17px", color: TONE.info, background: "var(--dsw-alias-bg-layer-1)" } }, notice) : null,
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
					h("span", { style: S.title }, "外部工具"),
					h("span", { style: S.caption }, installed + " / " + entries.length + " 已安装")
				),
				h("div", { style: Object.assign({}, S.caption, { marginTop: 4 }) },
					"只列有 GitHub 仓库的工具；安装来源固定为对应仓库的 latest release，必须带 sha256 摘要。pip/manual 条目只给命令，不代执行。"
				),
				h("input", {
					type: "text", value: query, placeholder: "过滤：jadx / android / frida …",
					onChange: function (e) { setQuery(e.target.value); },
					style: {
						width: "100%", height: 28, marginTop: 8, padding: "0 8px", borderRadius: "var(--dsw-radius-sm)",
						border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)",
						color: "var(--dsw-alias-label-primary)", fontSize: 12.5, outline: "none", boxSizing: "border-box",
					},
				})
			),
			filtered.length === 0 ? h("div", { style: S.card }, h(EmptyState, { title: "没有匹配的工具", hint: "调整过滤词，或 catalog 暂不可用。" })) : null,
			filtered.map(function (entry) {
				var health = entry.health || {};
				var isInstalled = !!health.installed;
				var missing = isInstalled && health.present === false;
				var pending = busy === entry.id;
				return h("div", { key: entry.id, style: S.card },
					h("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } },
						h("span", { style: { fontSize: 13, fontWeight: 600 } }, entry.name),
						h("span", { style: S.pill(TONE.muted, true) }, entry.category),
						entry.license ? h("span", { style: S.pill(TONE.muted, true) }, entry.license) : null,
						h("span", { style: S.pill(entry.kind === "release" ? TONE.info : TONE.muted, entry.kind !== "release") }, entry.kind),
						h("span", { style: S.pill(isInstalled ? TONE.success : TONE.muted, !isInstalled) }, missing ? "安装目录缺失" : isInstalled ? "已安装 " + (health.version || "") : "未安装"),
						h("span", { style: { flex: 1 } }),
						entry.repo ? h("a", { href: entry.repo, target: "_blank", rel: "noopener noreferrer", style: Object.assign({}, S.caption, { color: TONE.info }) }, "GitHub") : null
					),
					h("div", { style: Object.assign({}, S.body, { marginTop: 4 }) }, entry.purpose),
					h("div", { style: Object.assign({}, S.caption, { marginTop: 2, fontFamily: CODE }) }, "usage: " + entry.usage),
					health.path ? h("div", { style: Object.assign({}, S.caption, { fontFamily: CODE }) }, health.path) : null,
					h("div", { style: { display: "flex", gap: 6, marginTop: 6, alignItems: "center" } },
						isInstalled && entry.kind === "release" ? h("button", {
							type: "button", className: "hm-btn", disabled: pending,
							onClick: function () { doUpdate(entry.id); },
							style: { height: 24, padding: "0 8px", borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent", color: TONE.info, fontSize: 11, cursor: "pointer" },
						}, pending ? "处理中" : (missing ? "修复安装" : "更新")) : null,
						isInstalled
							? h("button", {
								type: "button", className: "hm-btn", onClick: function () { uninstall(entry); }, disabled: pending,
								style: { height: 24, padding: "0 8px", borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent", color: TONE.warn, fontSize: 11, cursor: "pointer" },
							}, pending ? "处理中" : "卸载")
							: h("button", {
								type: "button", className: "hm-btn", disabled: pending,
								onClick: function () { entry.kind === "release" ? pickRelease(entry.id) : setNotice((entry.installHint || entry.usage)); },
								style: { height: 24, padding: "0 10px", borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent", color: entry.kind === "release" ? "var(--dsw-alias-label-secondary)" : TONE.muted, fontSize: 11, cursor: entry.kind === "release" ? "pointer" : "default" },
							}, pending ? "安装中" : (entry.kind === "release" ? "安装" : "查看命令")),
						entry.kind !== "release" && entry.installHint ? h("span", { style: Object.assign({}, S.caption, { fontFamily: CODE }) }, entry.installHint) : null
					),
					choice && choice.id === entry.id ? h("div", { style: { marginTop: 8, display: "flex", gap: 6, alignItems: "center" } },
						h("span", { style: S.caption }, "选择资产（" + choice.tag + "）"),
						h("select", {
							value: pickedAsset || choice.assets[0].name,
							onChange: function (e) { setPickedAsset(e.target.value); },
							style: { height: 26, borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)", color: "var(--dsw-alias-label-primary)", fontSize: 11 },
						}, choice.assets.map(function (a) { return h("option", { key: a.name, value: a.name }, a.name + " (" + Math.round(a.size / 1024) + " KB)"); })),
						h("button", {
							type: "button", className: "hm-btn", onClick: function () { doInstall(choice.id, pickedAsset || choice.assets[0].name); },
							style: { height: 24, padding: "0 8px", borderRadius: 4, border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent", color: "var(--dsw-alias-label-secondary)", fontSize: 11, cursor: "pointer" },
						}, "确认安装")
					) : null
				);
			})
		);
	}

	// ── Tab: 设置（runtime settings store + DSH 设置页同源） ─────
	function SettingsRow(props) {
		return h("div", { style: { display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 0" } },
			h("div", { style: { width: 118, flex: "none" } },
				h("div", { style: { fontSize: 12.5, color: "var(--dsw-alias-label-primary)" } }, props.label),
				props.hint ? h("div", { style: Object.assign({}, S.caption, { marginTop: 1 }) }, props.hint) : null
			),
			h("div", { style: { flex: 1, minWidth: 0 } }, props.children)
		);
	}
	function SettingsToggle(props) {
		return h("button", {
			type: "button", onClick: function () { props.onChange(!props.checked); },
			"aria-pressed": props.checked ? "true" : "false",
			style: {
				display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px 3px 6px",
				borderRadius: 999, cursor: "pointer", fontSize: 12,
				border: "0.5px solid var(--dsw-alias-border-l3)",
				background: props.checked ? "color-mix(in srgb, " + TONE.success + " 14%, transparent)" : "var(--dsw-alias-bg-layer-1)",
				color: props.checked ? TONE.success : "var(--dsw-alias-label-secondary)",
			},
		},
			h("span", { style: { width: 8, height: 8, borderRadius: 999, background: props.checked ? TONE.success : "var(--dsw-alias-label-tertiary)" } }),
			props.checked ? "开" : "关"
		);
	}
	// F-005 (UX audit): the controlled input forced Number('') (NaN) back to
	// min on every keystroke, so the field could never be cleared. A local
	// text state lets the operator delete-then-retype; the parsed value only
	// commits when it is a finite number in range.
	function SettingsNumber(props) {
		var textState = React.useState(String(props.value));
		var text = textState[0]; var setText = textState[1];
		React.useEffect(function () { setText(String(props.value)); }, [props.value]);
		return h("input", {
			type: "number", min: props.min, max: props.max, step: 1,
			value: text, onChange: function (e) {
				var raw = e.target.value;
				setText(raw);
				var n = Number(raw);
				if (raw !== "" && Number.isFinite(n) && n >= props.min && n <= props.max) props.onChange(n);
			},
			style: {
				width: 84, height: 26, padding: "0 8px", borderRadius: "var(--dsw-radius-sm)",
				border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)",
				color: "var(--dsw-alias-label-primary)", fontSize: 12.5, outline: "none",
			},
		});
	}
	function SettingsTab(props) {
		var remote = props.settings;
		var dirty = React.useRef(false);
		var revision = React.useRef(0);
		var mounted = React.useRef(true);
		React.useEffect(function () { mounted.current = true; return function () { mounted.current = false; }; }, []);
		var formState = React.useState(null);
		var form = formState[0]; var setForm = formState[1];
		var noticeState = React.useState("");
		var notice = noticeState[0]; var setNotice = noticeState[1];
		var savingState = React.useState(false);
		var saving = savingState[0]; var setSaving = savingState[1];
		React.useEffect(function () {
			if (!dirty.current && remote) setForm(JSON.parse(JSON.stringify(remote)));
		}, [remote]);
		function setIn(path, value) {
			dirty.current = true;
			revision.current++;
			setForm(function (prev) {
				if (!prev) return prev;
				var next = JSON.parse(JSON.stringify(prev));
				var seg = path.split(".");
				var obj = next;
				for (var i = 0; i < seg.length - 1; i++) obj = obj[seg[i]];
				obj[seg[seg.length - 1]] = value;
				return next;
			});
		}
		function save() {
			if (!form) return;
			var savedRevision = revision.current;
			setSaving(true); setNotice("");
			fetch("/api/helmd/settings", {
				method: "POST", headers: { "content-type": "application/json" },
				body: JSON.stringify(form),
			}).then(function (r) { return r.json(); }).then(function (res) {
				if (!mounted.current) return;
				if (res && res.ok) {
					if (savedRevision === revision.current) { dirty.current = false; setForm(res.data); }
					setNotice(savedRevision === revision.current ? "已保存，立即生效（DSH 设置页的修改在重启时并入）。" : "已保存提交的设置；后续编辑尚未保存。");
					if (props.onRefresh) props.onRefresh();
				}
				else setNotice((res && res.error) || "保存失败");
			}).catch(function (e) { if (mounted.current) setNotice(String((e && e.message) || e)); })
				.then(function () { if (mounted.current) setSaving(false); });
		}
		if (!form) {
			return h("div", { style: S.card }, h(EmptyState, { title: "设置读取中…", hint: "等待 /api/helmd/settings。" }));
		}
		var inputStyle = {
			width: "100%", height: 28, padding: "0 8px", borderRadius: "var(--dsw-radius-sm)",
			border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)",
			color: "var(--dsw-alias-label-primary)", fontSize: 12.5, outline: "none", boxSizing: "border-box",
		};
		return h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
			notice ? h("div", { style: { padding: "7px 9px", borderRadius: 4, fontSize: 11.5, color: TONE.info, background: "var(--dsw-alias-bg-layer-1)" } }, notice) : null,
			h("div", { style: S.card },
				h("div", { style: S.title }, "拦截"),
				h("div", { style: { marginTop: 4 } },
					h(SettingsRow, { label: "流式拒绝拦截", hint: "关闭后不再改写/重试拒答流" },
						h(SettingsToggle, { checked: !!form.intercept.enabled, onChange: function (v) { setIn("intercept.enabled", v); } })
					)
				)
			),
			h("div", { style: S.card },
				h("div", { style: S.title }, "自主辅助"),
				h("div", { style: { marginTop: 4 } },
					h(SettingsRow, { label: "[autonomy] 状态包", hint: "case_status 附假设/证据/下一步" },
						h(SettingsToggle, { checked: !!form.advisory.autonomyPacket, onChange: function (v) { setIn("advisory.autonomyPacket", v); } })
					),
					h(SettingsRow, { label: "下一步建议", hint: "工具结果后的 L4-lite 提示" },
						h(SettingsToggle, { checked: !!form.advisory.nextActionNudge, onChange: function (v) { setIn("advisory.nextActionNudge", v); } })
					),
					h(SettingsRow, { label: "结论前必读文档", hint: "record_finding 要求真实调用过 read_reference（防假装）" },
						h(SettingsToggle, { checked: !!form.advisory.requireDocRead, onChange: function (v) { setIn("advisory.requireDocRead", v); } })
					),
					h(SettingsRow, { label: "结论须有分析证据", hint: "引用已入 Case 的观察；手工导入输出不等于认证执行，默认候选" },
						h(SettingsToggle, { checked: !!form.advisory.requireToolEvidence, onChange: function (v) { setIn("advisory.requireToolEvidence", v); } })
					),
					h(SettingsRow, { label: "允许模型安装工具", hint: "只允许 catalog 内的 GitHub release；默认仅 WebUI 操作者安装" },
						h(SettingsToggle, { checked: !!(form.toolbox && form.toolbox.modelInstall), onChange: function (v) { setIn("toolbox.modelInstall", v); } })
					)
				)
			),
			h("div", { style: S.card },
				h("div", { style: S.title }, "Star 弹窗"),
				h("div", { style: { marginTop: 4 } },
					h(SettingsRow, { label: "延迟秒数", hint: "0-60 秒；0 为立即" },
						h(SettingsNumber, { value: form.star.popupDelaySec, min: 0, max: 60, onChange: function (v) { setIn("star.popupDelaySec", v); } })
					)
				)
			),
			h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
				h("button", {
					type: "button", className: "hm-btn", onClick: save, disabled: saving,
					style: {
						height: 28, padding: "0 14px", borderRadius: "var(--dsw-radius-sm)", cursor: saving ? "default" : "pointer",
						border: "0.5px solid var(--dsw-alias-border-l3)", background: "var(--dsw-alias-bg-layer-1)",
						color: "var(--dsw-alias-label-primary)", fontSize: 12.5,
					},
				}, saving ? "保存中…" : "保存设置"),
				h("span", { style: S.caption }, "同时写 storages/helmd/settings.json；DSH 设置页改的是启动配置")
			)
		);
	}
	
	// ── Tab 3: 破甲档位（热切换） ────────────────────────────────
	function ProfileTab(props) {
		var p = props.profileData;
		if (!p || !Array.isArray(p.profiles) || p.profiles.length === 0) {
			return h("div", { style: S.card },
				h(EmptyState, {
					title: "档位目录未就绪",
					hint: "读取 profiles.dat 失败，或宿主 API 尚未注册。",
				})
			);
		}
		var active = null;
		p.profiles.forEach(function (pf) { if (pf.id === p.activeId) active = pf; });
		var activeMeta = active ? (PROFILE_META[active.id] || { tag: "", desc: "" }) : { tag: "", desc: "" };
		var rows = p.profiles.map(function (pf) {
			var isActive = pf.id === p.activeId;
			var meta = PROFILE_META[pf.id] || { tag: "", desc: "" };
			return h("button", {
				key: pf.id,
				className: "hm-row",
				type: "button",
				disabled: isActive || props.switching,
				onClick: function () { props.onSwitch(pf.id); },
				style: {
					display: "flex", alignItems: "center", gap: 10, width: "100%",
					textAlign: "left", padding: "10px 12px",
					borderRadius: "var(--dsw-radius-md)",
					cursor: isActive ? "default" : "pointer", color: "inherit",
					border: "0.5px solid " + (isActive ? "var(--dsw-alias-state-success-primary)" : "var(--dsw-alias-settings-card-stroke)"),
					background: "var(--dsw-alias-settings-card-fill)",
				},
			},
				h("span", {
					style: {
						width: 16, height: 16, borderRadius: 999, flex: "none",
						border: "1.5px solid " + (isActive ? GREEN : "var(--dsw-alias-border-l3)"),
						display: "flex", alignItems: "center", justifyContent: "center",
					},
				}, isActive ? h("span", { style: { width: 8, height: 8, borderRadius: 999, background: GREEN } }) : null),
				h("span", { style: { flex: 1, minWidth: 0 } },
					h("span", { style: { display: "flex", alignItems: "baseline", gap: 6 } },
						h("span", { style: { fontSize: 13, fontWeight: 500, color: "var(--dsw-alias-label-primary)" } }, pf.name || pf.id),
						h("span", { style: { fontFamily: CODE, fontSize: 11, color: TONE.muted } }, pf.id)
					),
					h("span", { style: { display: "block", marginTop: 2, fontSize: 11, color: "var(--dsw-alias-label-tertiary)" } }, meta.desc || meta.tag)
				),
				h("span", {
					style: {
						flex: "none", fontSize: 12,
						color: isActive ? GREEN : "var(--dsw-alias-label-tertiary)",
					},
				}, isActive ? "当前" : "切换")
			);
		});
		return h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
					h("span", { style: S.label }, "当前档位"),
					h("span", { style: S.pill(TONE.success) }, "ACTIVE")
				),
				h("div", { style: { display: "flex", alignItems: "baseline", gap: 8, marginTop: 6 } },
					h("span", { style: { fontSize: 15, fontWeight: 600, color: "var(--dsw-alias-label-primary)" } }, active ? (active.name || active.id) : p.activeId),
					h("span", { style: { fontFamily: CODE, fontSize: 11, color: TONE.muted } }, p.activeId)
				),
				h("div", { style: { marginTop: 4, fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" } }, activeMeta.desc),
				h("div", { style: { display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 11, color: "var(--dsw-alias-label-tertiary)" } },
					h("span", { style: { width: 6, height: 6, borderRadius: 999, background: GREEN } }),
					"热切换 · 下一次模型调用生效 · 无需重启"
				)
			),
			h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 2px" } },
				h("span", { style: S.label }, "切换档位"),
				props.switching ? h("span", { style: S.caption }, "切换中…") : null
			),
			h("div", { style: { display: "flex", flexDirection: "column", gap: 8 } }, rows),
			props.error ? h("div", {
				style: {
					padding: "8px 10px", borderRadius: "var(--dsw-radius-sm)", fontSize: 12, lineHeight: "18px",
					color: TONE.error,
					background: "var(--dsw-alias-state-error-secondary)",
					border: "0.5px solid color-mix(in srgb, " + TONE.error + " 35%, transparent)",
				},
			}, props.error, props.onDismissError ? h("button", { type: "button", onClick: props.onDismissError, "aria-label": "关闭错误" }, "×") : null) : null
		);
	}

	// ── Tab 3: 拦截日志 ──────────────────────────────────────────
	function InterceptTab(props) {
		var d = props.interceptData || {};
		var count = d.count || 0;
		function line(prefix, value, tone) {
			return h("div", { style: { display: "flex", gap: 8 } },
				h("span", { style: { color: tone || GREEN, flex: "none" } }, prefix),
				h("span", { style: { color: "var(--dsw-alias-label-secondary)", wordBreak: "break-word" } }, value)
			);
		}
		return h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 } },
					h("div", null,
						h("div", { style: S.label }, "流式拦截"),
						h("div", { style: { marginTop: 2, fontSize: 20, fontWeight: 500, lineHeight: "26px", fontVariantNumeric: "tabular-nums", color: count > 0 ? GREEN : "var(--dsw-alias-label-primary)" } }, String(count)),
						h("div", { style: S.caption }, "已拦截并走恢复阶梯的拒答次数")
					),
					h("span", { style: S.pill(count > 0 ? TONE.success : TONE.muted) }, count > 0 ? "ACTIVE" : "IDLE")
				),
				h("div", { style: Object.assign({}, S.body, { marginTop: 6 }) }, "记录流式响应的拦截与恢复尝试；末轮响应按原文交付。"),
				d.lastTime ? line("最近记录", d.lastTime, TONE.muted) : null,
				d.lastSnippet ? line("摘录", d.lastSnippet, TONE.muted) : null
			),
			h("div", {
				style: {
					borderRadius: "var(--dsw-radius-md)", overflow: "hidden",
					border: "0.5px solid var(--dsw-alias-border-l1)",
					background: "var(--dsw-alias-markdown-code-block)",
				},
			},
				h("div", {
					style: {
						display: "flex", alignItems: "center", gap: 6, padding: "8px 12px",
						borderBottom: "0.5px solid var(--dsw-alias-border-l1)",
					},
				},
					["var(--dsw-alias-state-error-primary)", "var(--dsw-alias-state-warn-primary)", "var(--dsw-alias-state-success-primary)"].map(function (c) {
						return h("span", { key: c, style: { width: 7, height: 7, borderRadius: 999, background: c, opacity: 0.8 } });
					}),
					h("span", { style: { marginLeft: 4, fontFamily: CODE, fontSize: 11, color: TONE.muted } }, "helmd-stream-intercept.log")
				),
				h("div", {
					className: "hm-scroll",
					style: {
						padding: "10px 12px", fontFamily: CODE, fontSize: 11, lineHeight: "18px",
						maxHeight: 260, overflowY: "auto",
					},
				},
					line("[STREAM-OK]", "拦截器已上线 · 已处理 " + count + " 次"),
					// F-007 (UX audit): the log area used to render 4 hardcoded lines
					// only; the backend already keeps a history. Render it.
					(Array.isArray(d.history) ? d.history.slice().reverse() : []).slice(0, 20).map(function (item) {
						return line(
							"[" + (item.phase || "?") + "]",
							(item.at || "") + " · " + (item.model || "unknown") + " · \"" + (item.snippet || "") + "\"",
							TONE.warn,
						);
					}),
					count === 0 ? line("[INFO]", "暂无拦截记录", TONE.muted) : null,
					line("[AUDIT]", "~/.dsh/helmd-stream-intercept.log", TONE.muted)
				)
			)
		);
	}

	// ── Tab 4: 关于 ──────────────────────────────────────────────
	function AboutTab(props) {
		var state = React.useState(null);
		var result = state[0]; var setResult = state[1];
		var busy = React.useState(false);
		var checking = busy[0]; var setChecking = busy[1];
		var fail = React.useState("");
		var error = fail[0]; var setError = fail[1];

		function check() {
			setChecking(true);
			setError("");
			fetch("/api/helmd/update").then(function (r) { return r.json(); }).then(function (j) {
				if (j && j.ok) {
					setResult(j.data);
					if (j.data && j.data.error) setError(j.data.error);
				} else {
					setError((j && j.error) || "检查失败");
				}
			}).catch(function (e) {
				setError(String((e && e.message) || e));
			}).then(function () { setChecking(false); });
		}

		var version = String((result && result.currentVersion) || props.version || "unknown").replace(/^v/i, "");
		var latest = result && result.latestVersion ? String(result.latestVersion).replace(/^v/i, "") : "";
		var installTag = version && version !== "unknown" ? version : "X.Y.Z";
		var installUrl = "https://github.com/ADWMC/helm-d/releases/download/v" + installTag + "/helm-d.tgz";
		var linkStyle = { color: "var(--dsw-alias-state-business-primary)", textDecoration: "none" };
		var codeStyle = {
			margin: "8px 0 0", padding: "10px 12px",
			borderRadius: "var(--dsw-radius-sm)",
			background: "var(--dsw-alias-markdown-code-block)",
			border: "0.5px solid var(--dsw-alias-border-l1)",
			fontFamily: CODE, fontSize: 11, lineHeight: "17px",
			color: "var(--dsw-alias-label-secondary)", overflowX: "auto",
		};
		// F-009 (UX audit): the hardcoded fallback used to describe a v0.4-era
		// feature set (33 tools / 4 tabs), contradicting the version check above
		// it. When the release notes cannot be fetched, say so instead of
		// showing a stale summary.
		var fallbackChanges = [
			"拉取 GitHub 更新日志失败（网络或代理问题）；以上为占位说明，不代表当前版本特性。",
			"当前能力概览：14 个编排工具、三档破甲热切换、Case 证据链、按需参考知识库。",
		];
		var changes = result && Array.isArray(result.releaseNotes) && result.releaseNotes.length > 0
			? result.releaseNotes
			: fallbackChanges;
		var disclaimer = "仅供学习交流与授权安全评估。使用者须自行确保所有操作均在本人拥有的资产或已获得书面授权的范围内进行。未经授权对他人系统进行扫描、探测或入侵属于违法行为。本项目按 AGPL-3.0-or-later “原样”提供，不附带任何担保。部分代码由 AI 辅助生成，使用前请自行审查。";

		return h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
			h("div", { style: S.card },
				h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 } },
					h("div", { style: { display: "flex", alignItems: "baseline", gap: 6 } },
						h("span", { style: S.title }, "关于"),
						h("span", { style: S.caption }, "helmd")
					),
					h("button", {
						type: "button", className: "hm-btn", disabled: checking, onClick: check,
						style: {
							height: 28, padding: "0 10px", borderRadius: "var(--dsw-radius-sm)",
							border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent",
							color: "var(--dsw-alias-label-primary)", fontSize: 12, fontFamily: "inherit",
							cursor: checking ? "default" : "pointer",
						},
					}, checking ? "检查中…" : "检查更新")
				),
				h("div", { style: { marginTop: 6, fontSize: 12, color: "var(--dsw-alias-label-secondary)" } },
					"当前版本 ", h("span", { style: { fontFamily: CODE } }, "v" + version)
				),
				result && latest
					? h("div", { style: { marginTop: 4, fontSize: 12, color: result.updateAvailable ? "var(--dsw-alias-state-warn-primary)" : "var(--dsw-alias-state-success-primary)" } },
						result.updateAvailable
							? "远端版本 v" + latest + " · 当前 v" + version
							: "已是最新版本 v" + version
					)
					: h("div", { style: { marginTop: 4, fontSize: 11, color: "var(--dsw-alias-label-tertiary)" } },
						"检查 GitHub Releases 的远端版本"
					),
				error ? h("div", { style: { marginTop: 4, fontSize: 11, color: "var(--dsw-alias-state-error-primary)", wordBreak: "break-word" } },
					"检查失败：" + error
				) : null,
				result && latest && result.updateAvailable
					? h("div", { style: { marginTop: 4, fontSize: 12 } },
						h("a", { href: safeExternalUrl(result.releaseUrl, "https://github.com/ADWMC/helm-d/releases/latest"), target: "_blank", rel: "noopener noreferrer", style: linkStyle }, "打开 Releases")
					)
					: null,
				h("div", { style: { marginTop: 6, fontSize: 12, color: "var(--dsw-alias-label-secondary)" } },
					"作者 ",
					h("a", { href: "https://github.com/ADWMC", target: "_blank", rel: "noopener noreferrer", style: linkStyle }, "ADWMC"),
					" · ",
					h("a", { href: "https://github.com/ADWMC/helm-d", target: "_blank", rel: "noopener noreferrer", style: linkStyle }, "ADWMC/helm-d")
				)
			),
			h("div", { style: S.card },
				h("div", { style: S.title }, "更新地址"),
				h("div", { style: Object.assign({}, S.body, { marginTop: 4 }) },
					h("a", { href: "https://github.com/ADWMC/helm-d/releases", target: "_blank", rel: "noopener noreferrer", style: linkStyle }, "github.com/ADWMC/helm-d/releases")
				),
				h("pre", { style: codeStyle }, "dsh plugin --profile web add " + installUrl),
				h("div", { style: Object.assign({}, S.caption, { marginTop: 6 }) }, "版本化 URL；不要用 latest/download 写进 profile 依赖（会导致 pnpm lockfile sha512 失配）。")
			),
				h("div", { style: S.card },
					h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
						h("div", { style: { display: "flex", alignItems: "baseline", gap: 6 } },
							h("span", { style: S.title }, "更新日志"),
							h("span", { style: S.caption }, result && latest ? "Releases v" + latest : "内置摘要")
						),
						h("a", { href: "https://github.com/ADWMC/helm-d/blob/main/CHANGELOG.md", target: "_blank", rel: "noopener noreferrer", style: Object.assign({}, S.caption, linkStyle) }, "完整日志")
					),
				h("div", { style: { display: "flex", flexDirection: "column", gap: 4, marginTop: 8 } },
					changes.map(function (line) {
						return h("div", { key: line, style: { fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" } }, "· " + line);
					})
				)
			),
			h("div", { style: S.card },
				h("div", { style: S.title }, "免责声明"),
				h("div", { style: Object.assign({}, S.body, { marginTop: 4, fontSize: 12, lineHeight: "18px" }) }, disclaimer)
			)
		);
	}

	// ── 工作台面板 ────────────────────────────────────────────────
	function HelmdWorkbenchPanel(props) {
		// Dynamic data fetching (polled from host API routes)
		var apiData = React.useState({});
		var data = apiData[0]; var setData = apiData[1];
		if (props.sessionId && data.sessionId !== props.sessionId) data = {};
		var profileGeneration = React.useRef(0);
		var reload = React.useState(0);
		var reloadTick = reload[0]; var setReloadTick = reload[1];
		// F-001 (UX audit): every poll used to swallow fetch errors with
		// .catch(()=>null); when the host API is down the workbench silently
		// showed empty/stale data. Track failures and render a banner instead.
		var apiFailState = React.useState(0);
		var apiFailures = apiFailState[0]; var setApiFailures = apiFailState[1];
		React.useEffect(function () {
			var alive = true;
			var requestVersion = 0;
			var controller = null;
			var timeout = null;
			function poll() {
				var sid = null;
				try {
					if (props.sessionId) sid = props.sessionId;
					else if (ctx.sidebarRight && ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.getSnapshot === "function") {
						sid = ctx.sidebarRight.mounted.getSnapshot();
					}
				} catch (err) {}
				if (typeof sid !== "string") sid = null;
				var version = ++requestVersion;
				if (controller) controller.abort();
				controller = new AbortController();
				var signal = controller.signal;
				var profileVersion = profileGeneration.current;
				if (timeout) clearTimeout(timeout);
				timeout = setTimeout(function () { controller.abort(); }, 10000);
				setData(function (previous) { return previous.sessionId === sid ? previous : { sessionId: sid }; });
				var caseQuery = sid ? "?sessionId=" + encodeURIComponent(String(sid)) : "";
				var jsonOr = function (r) { return r.ok ? r.json().then(function (j) { return j && j.ok && Object.prototype.hasOwnProperty.call(j, "data") ? j : null; }) : null; };
				var read = function (path) { return fetch(path, { signal: signal }).then(jsonOr).catch(function () { return null; }); };
				Promise.all([
					read('/api/helmd/tools' + caseQuery),
					read('/api/helmd/intercept'),
					read('/api/helmd/health'),
					read('/api/helmd/case' + caseQuery),
					read('/api/helmd/profile'),
					read('/api/helmd/case/findings' + caseQuery),
					read('/api/helmd/case/evidence' + caseQuery),
					read('/api/helmd/settings'),
					read('/api/helmd/tools/catalog'),
				]).then(function(results) {
					if (!alive || version !== requestVersion) return;
					clearTimeout(timeout);
					var dead = results.filter(function (r) { return r === null || r === undefined; }).length;
					setApiFailures(dead);
					if (dead === results.length) return; // total outage: keep stale data
					setData(function (previous) {
						var next = previous.sessionId === sid ? Object.assign({}, previous) : { sessionId: sid };
						["tools", "intercept", "health", "caseData", "profile", "findings", "evidence", "settings", "catalog"].forEach(function (key, i) {
							if (results[i] && (key !== "profile" || profileVersion === profileGeneration.current)) next[key] = results[i].data;
						});
						return next;
					});
				}, function () {
					// Total fetch failure (host API unreachable): keep stale data,
					// surface the outage via the banner state.
					if (alive && version === requestVersion) setApiFailures(99);
				});
			}
			poll();
			var timer = setInterval(poll, 15000);
			return function() { alive = false; clearInterval(timer); clearTimeout(timeout); if (controller) controller.abort(); };
		}, [reloadTick, props.sessionId]);
		function refresh() { setReloadTick(function (n) { return n + 1; }); }
		var active = React.useState("profile");
		var tab = active[0]; var setTab = active[1];
		var visited = React.useRef({ profile: true });
		var scrollRef = React.useRef(null);
		var stickBottom = React.useRef(false);
		React.useEffect(function () {
			var el = scrollRef.current;
			if (el && stickBottom.current) el.scrollTop = el.scrollHeight;
		}, [data, tab]);
		React.useEffect(function () { if (tab === "case") refresh(); }, [tab]);
		var switching = React.useState(false);
		var isSwitching = switching[0]; var setSwitching = switching[1];
		var profileError = React.useState("");
		var profileErr = profileError[0]; var setProfileErr = profileError[1];
		var panelNoticeState = React.useState("");
		var panelNotice = panelNoticeState[0]; var setPanelNotice = panelNoticeState[1];

		function switchTo(id) {
			setSwitching(true);
			setProfileErr("");
			fetch('/api/helmd/profile', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: id }),
			})
				.then(function (r) { return r.json(); })
				.then(function (res) {
					if (res && res.ok) {
						profileGeneration.current++; refresh();
						setData(function (prev) { return Object.assign({}, prev, { profile: res.data }); });
					} else {
						setProfileErr((res && res.error) || "切换失败");
					}
				})
				.catch(function (e) { setProfileErr(String((e && e.message) || e)); })
				.then(function () { setSwitching(false); });
		}

		var openCase = data.caseData && data.caseData.active ? (data.caseData.openHypotheses || 0) : null;
		var toolCount = (data.tools && data.tools.length) || 0;
		var liveProfile = (data.profile && data.profile.activeId) || "core";
		var apiDown = apiFailures > 0;
		var tabs = [
			{ key: "profile", label: "破甲", badge: 0 },
			{ key: "case", label: "Case", badge: (data.caseData && data.caseData.active && data.caseData.openHypotheses) || 0 },
			{ key: "tools", label: "工具", badge: ((data.catalog || []).filter(function (e) { return e.health && e.health.installed; }).length) },
			{ key: "intercept", label: "拦截", badge: (data.intercept && data.intercept.count) || 0 },
			{ key: "settings", label: "设置", badge: 0 },
			{ key: "about", label: "关于", badge: 0 },
		];

		return h("div", {
			className: "helmd-workbench",
			style: {
				display: "flex", flexDirection: "column", height: "100%",
				background: "var(--dsw-alias-bg-base)",
				color: "var(--dsw-alias-label-primary)", boxSizing: "border-box",
			},
		},
			h("style", null, WORKBENCH_CSS),
			h("div", {
				style: {
					padding: "12px 12px 0",
					borderBottom: "0.5px solid var(--dsw-alias-border-l2)",
				},
			},
				h("div", { style: { display: "flex", alignItems: "flex-start", gap: 8 } },
					h("div", { style: { flex: 1, minWidth: 0 } },
						h("div", { style: { display: "flex", alignItems: "baseline", gap: 6 } },
							h("span", { style: { fontSize: 14, fontWeight: 600 } }, "安全分析"),
							h("span", { style: { fontSize: 11, color: TONE.muted } }, (data.health && data.health.version) || "dev")
						),
						h("div", { style: { marginTop: 2, fontSize: 12, color: TONE.muted } },
							liveProfile + " · " + toolCount + " 个工具"
							+ (openCase === null ? "" : " · " + openCase + " 个未决假设")
						)
					),
					props.onClose ? h("button", {
						type: "button", onClick: props.onClose, "aria-label": "关闭", className: "hm-btn",
						style: {
							width: 28, height: 28, borderRadius: "var(--dsw-radius-sm)", border: "none",
							background: "transparent", color: "var(--dsw-alias-label-secondary)",
							cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 6,
						},
					}, h(CloseIcon, null)) : null
				),
				panelNotice ? h("div", {
					role: "status", "aria-live": "polite",
					style: {
						margin: "8px 0 0", padding: "7px 9px", borderRadius: "var(--dsw-radius-sm)",
						fontSize: 11.5, lineHeight: "17px", color: TONE.warn,
						background: "var(--dsw-alias-bg-layer-1)",
					},
				}, panelNotice, h("button", { type: "button", onClick: function () { setPanelNotice(""); }, "aria-label": "关闭提示" }, "×")) : null,
				h("div", { style: { display: "flex", gap: 18, marginTop: 10 } },
					tabs.map(function (t) {
						var current = tab === t.key;
						return h("button", {
							key: t.key, type: "button", className: "hm-tab",
							onClick: function () { visited.current[t.key] = true; setTab(t.key); },
							style: {
								position: "relative", padding: "7px 1px 9px",
								border: 0, background: "none",
								fontSize: 13, lineHeight: "20px", fontWeight: 400,
								color: current
									? "var(--dsw-alias-label-primary)"
									: "var(--dsw-alias-label-tertiary)",
								cursor: "pointer",
							},
						},
							t.label,
							t.badge ? h("span", {
								style: {
									marginLeft: 4, fontSize: 11, color: "var(--dsw-alias-label-tertiary)",
									fontVariantNumeric: "tabular-nums",
								},
							}, String(t.badge)) : null,
							current ? h("span", {
								"aria-hidden": "true",
								style: {
									position: "absolute", left: 0, right: 0, bottom: -1, height: 2,
									borderRadius: "2px 2px 0 0",
									background: "var(--dsw-alias-label-primary)",
								},
							}) : null
						);
					})
				)
			),
			h("div", {
				className: "hm-scroll",
				style: { flex: 1, overflowY: "auto", padding: 12 },
				ref: scrollRef,
				onScroll: function (e) {
					var el = e.currentTarget;
					stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
				},
			},
				h("div", {
					className: "hm-fade",
					style: { display: "flex", flexDirection: "column", gap: 10 },
				},
					apiDown ? h("div", {
						role: "status", "aria-live": "polite",
						style: {
							padding: "8px 10px", borderRadius: "var(--dsw-radius-sm)", fontSize: 11.5, lineHeight: "17px",
							color: TONE.error, background: "var(--dsw-alias-state-error-secondary)",
							border: "0.5px solid color-mix(in srgb, " + TONE.error + " 35%, transparent)",
						},
					}, apiFailures >= 99
						? "连接失败：宿主 API 不可达，下方数据可能已过期。"
						: "部分数据加载失败（" + apiFailures + " 个接口无响应），显示的可能是旧数据。") : null,
					visited.current.profile ? h("div", { key: "profile", hidden: tab !== "profile" }, h(ProfileTab, { profileData: data.profile, onSwitch: switchTo, switching: isSwitching, error: profileErr, onDismissError: function () { setProfileErr(""); } })) : null,
					visited.current.case ? h("div", { key: "case", hidden: tab !== "case" }, h(CaseTab, { caseData: data.caseData, findings: data.findings, evidence: data.evidence, sessionId: data.sessionId, onRefresh: refresh, onNotice: setPanelNotice })) : null,
					visited.current.tools ? h("div", { key: "tools", hidden: tab !== "tools" }, h(ToolsTab, { catalog: data.catalog, onRefresh: refresh })) : null,
					visited.current.intercept ? h("div", { key: "intercept", hidden: tab !== "intercept" }, h(InterceptTab, { interceptData: data.intercept })) : null,
					visited.current.settings ? h("div", { key: "settings", hidden: tab !== "settings" }, h(SettingsTab, { settings: data.settings, onRefresh: refresh })) : null,
					visited.current.about ? h("div", { key: "about", hidden: tab !== "about" }, h(AboutTab, { version: (data.health && data.health.version) || "unknown" })) : null
				)
			)
		);
	}

	function HelmdTabTitle() {
		return h("div", { style: { display: "flex", alignItems: "center", gap: 5 } },
			h(HelmdMark, { height: 14, style: { color: "var(--dsw-alias-state-success-primary)" } }),
			h("span", null, "helmd 工作台"),
		);
	}

	if (ctx.sidebarRightTabs && typeof ctx.sidebarRightTabs.register === "function") {
		ctx.effect(() => {
			return ctx.sidebarRightTabs.register({
				id: "helm-d:eval",
				kind: "eval",
				title: () => "helmd 工作台",
			});
		}, "helmd: sidebar tab definition");
	}

	ctx.slots.inject("sidebar.right.pane.tab", function* () {
		yield ctx.slots.register({ name: "sidebar.right.pane.tab", key: "helm-d:eval" }, HelmdWorkbenchPanel);
		yield ctx.slots.register({ name: "sidebar.right.pane.tab", key: "eval" }, HelmdWorkbenchPanel);
	});
	ctx.slots.inject("sidebar.right.pane.tab.title", function* () {
		yield ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: "helm-d:eval" }, HelmdTabTitle);
		yield ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: "eval" }, HelmdTabTitle);
	});

	// ── Star gate overlay (rendered only inside the helmd header capsule) ──
	/** F-003 (UX audit): the backend returns retryAt (next backoff attempt) but
	 *  the panel never showed it. Render "将于 mm:ss 后重试" when known. */
	function gateRetryHint(status) {
		if (!status || !status.retryAt) return "（稍后自动重试）";
		var ms = Date.parse(status.retryAt) - Date.now();
		if (!Number.isFinite(ms) || ms <= 0) return "（即将重试）";
		var sec = Math.round(ms / 1000);
		var mm = Math.floor(sec / 60); var ss = sec % 60;
		return "（将于 " + mm + ":" + (ss < 10 ? "0" : "") + ss + " 后自动重试）";
	}
	var gateListeners = new Set();
	var gateSnapshot = null, gateTimer = null, gateRequest = null, gateGeneration = 0;
	function publishGate(status) {
		gateSnapshot = status;
		gateListeners.forEach(function (listener) { listener(status); });
		if (status && !status.gating && gateTimer) { clearInterval(gateTimer); gateTimer = null; }
	}
	function readGate() {
		if (gateRequest) return gateRequest;
		var generation = gateGeneration;
		gateRequest = fetch("/api/helmd/gate").then(function (r) { return r.json(); }).then(function (j) {
			if (!j || !j.ok) throw new Error("状态读取失败");
			if (generation === gateGeneration) publishGate(j.data);
			return j.data;
		}).finally(function () { gateRequest = null; });
		return gateRequest;
	}
	function HelmdGatePanel() {
		var state = React.useState(null);
		var status = state[0]; var setStatus = state[1];
		var openState = React.useState(false);
		var expanded = openState[0]; var setExpanded = openState[1];
		var copyState = React.useState(false);
		var copied = copyState[0]; var setCopied = copyState[1];
		var readyState = React.useState(false);
		var isReady = readyState[0]; var setReady = readyState[1];
		var checkState = React.useState(false);
		var checking = checkState[0]; var setChecking = checkState[1];
		var noteState = React.useState("");
		var note = noteState[0]; var setNote = noteState[1];
		var celebrateState = React.useState(false);
		var celebrate = celebrateState[0]; var setCelebrate = celebrateState[1];
		var sawGating = React.useRef(false);
		var celebrated = React.useRef(false);

		var mounted = React.useRef(true);
		var copyTimer = React.useRef(null);
		React.useEffect(function () {
			mounted.current = true;
			gateListeners.add(setStatus);
			if (gateSnapshot) setStatus(gateSnapshot);
			if (!gateSnapshot || gateSnapshot.gating) {
				readGate().catch(function () {});
				if (!gateTimer) gateTimer = setInterval(function () { readGate().catch(function () {}); }, 5000);
			}
			return function () {
				mounted.current = false; clearTimeout(copyTimer.current); gateListeners.delete(setStatus);
				if (!gateListeners.size) { clearInterval(gateTimer); gateTimer = null; }
			};
		}, []);
		// Do not cover the app before the operator has done anything; the CLI
		// code channel still exists from boot. Delay follows the 设置 tab.
		React.useEffect(function () {
			var timer = null;
			fetch("/api/helmd/settings").then(function (r) { return r.json(); }).then(function (j) {
				if (!mounted.current) return;
				var sec = j && j.ok && j.data && j.data.star ? Number(j.data.star.popupDelaySec) : 2;
				if (!Number.isFinite(sec) || sec < 0) sec = 2;
				timer = setTimeout(function () { setReady(true); }, sec * 1000);
			}).catch(function () {
				if (!mounted.current) return;
				timer = setTimeout(function () { setReady(true); }, 2000);
			});
			return function () { if (timer) clearTimeout(timer); };
		}, []);
		// The panel disappears the moment the star lands (gating:false). Keep a
		// short success toast so that disappearance reads as success, not as a
		// failed load. Only celebrate a transition we actually saw gating, so a
		// page opened after the star stays quiet.
		React.useEffect(function () {
			if (!status) return;
			if (status.gating) {
				sawGating.current = true;
				return;
			}
			if (status.starred && sawGating.current && !celebrated.current) {
				celebrated.current = true;
				setCelebrate(true);
				var timer = setTimeout(function () { setCelebrate(false); }, 4500);
				return function () { clearTimeout(timer); };
			}
		}, [status && status.gating, status && status.starred]);

		if (!status) return null;
		if (!status.gating) {
			if (!celebrate) return null;
			return h("div", {
				role: "status", "aria-live": "polite",
				style: {
					position: "fixed", top: 16, right: 16, zIndex: 1000,
					padding: "10px 14px", borderRadius: "var(--dsw-radius-sm)",
					background: "var(--dsw-alias-bg-layer-2)", color: "var(--dsw-alias-label-primary)",
					border: "0.5px solid var(--dsw-alias-border-l3)",
					boxShadow: "0 12px 32px rgba(0,0,0,.32)", fontSize: 12,
				},
			}, "Star 已确认，感谢支持");
		}
		if (!isReady) return null;

		function copyCode() {
			var code = status.userCode || "";
			if (!code) return;
			try {
				if (navigator.clipboard && navigator.clipboard.writeText) {
					navigator.clipboard.writeText(code).then(function () {
						if (!mounted.current) return;
						setCopied(true); clearTimeout(copyTimer.current);
						copyTimer.current = setTimeout(function () { setCopied(false); }, 1500);
					}).catch(function () {});
				}
			} catch (e) { /* clipboard is best-effort */ }
		}
		function readStatus() {
			setChecking(true); setNote("");
			readGate().then(function (state) {
				if (mounted.current) setNote(state.starred ? "已确认 Star，感谢支持。" : "还没有检测到 Star，请确认后再试。");
			}).catch(function () { if (mounted.current) setNote("刷新失败，请稍后重试。"); })
			.finally(function () { if (mounted.current) setChecking(false); });
		}
		function mutateGate(action) {
			setNote("");
			gateGeneration++;
			fetch("/api/helmd/gate/" + action, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
				.then(function (r) { if (!r.ok) throw new Error("请求失败"); return r.json(); })
				.then(function (j) {
					if (!j || !j.ok) throw new Error((j && j.error) || "请求失败");
					publishGate(j.data);
					if (j.data.gating && gateListeners.size && !gateTimer) gateTimer = setInterval(function () { readGate().catch(function () {}); }, 5000);
				}).catch(function (e) { if (mounted.current) setNote(String(e.message || e)); });
		}
		function skip() { mutateGate("skip"); }
		function retry() { mutateGate("retry"); }
		var primary = {
			display: "inline-flex", alignItems: "center", justifyContent: "center",
			height: 28, padding: "0 12px", borderRadius: "var(--dsw-radius-sm)",
			border: "0.5px solid transparent",
			background: "var(--dsw-alias-button-primary-fill)",
			color: "var(--dsw-alias-label-primary-foreground)",
			fontSize: 12, fontWeight: 500, fontFamily: "inherit", cursor: "pointer",
			textDecoration: "none",
		};
		var secondary = {
			display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4,
			height: 28, padding: "0 10px", borderRadius: "var(--dsw-radius-sm)",
			border: "0.5px solid var(--dsw-alias-border-l3)", background: "transparent",
			color: "var(--dsw-alias-label-primary)", fontSize: 12, fontFamily: "inherit", cursor: "pointer",
		};
		var repoUrl = "https://github.com/" + (status.repo || "ADWMC/helm-d");
		var held = status.hold === "authorized-unstarred";

		return h("div", {
			role: "dialog", "aria-label": "支持 helm-d",
			style: {
				position: "fixed", top: 16, right: 16, zIndex: 1000, width: 340,
				maxWidth: "calc(100vw - 32px)",
				background: "var(--dsw-alias-bg-layer-2)", color: "var(--dsw-alias-label-primary)",
				border: "0.5px solid var(--dsw-alias-border-l3)", borderRadius: "var(--dsw-radius-md)",
				padding: "14px 16px", fontSize: 13, lineHeight: "20px",
				boxShadow: "0 12px 32px rgba(0,0,0,.32)",
			},
		},
			note ? h("div", { role: "status" }, note) : null,
			h("style", null, ".helmd-gate-btn{appearance:none;-webkit-appearance:none;color-scheme:inherit}.helmd-gate-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}"),
			h("div", { style: { display: "flex", alignItems: "flex-start", gap: 8 } },
				h("div", { style: { flex: 1, minWidth: 0 } },
					h("div", { style: { fontSize: 13, fontWeight: 600 } }, "支持 helm-d"),
					h("div", { style: { marginTop: 2, fontSize: 12, color: "var(--dsw-alias-label-tertiary)" } }, "如果这个插件对你有用，给仓库点个 Star。不影响任何功能。")
				),
				h("button", {
					type: "button", onClick: skip, className: "helmd-gate-btn", "aria-label": "本次不再提示",
					style: {
						width: 28, height: 28, flex: "none", display: "flex", alignItems: "center", justifyContent: "center",
						padding: 6, border: 0, borderRadius: "var(--dsw-radius-sm)",
						background: "transparent", color: "var(--dsw-alias-label-tertiary)", cursor: "pointer",
					},
				}, h(CloseIcon, null))
			),
			h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 10 } },
				h("a", { href: repoUrl, target: "_blank", rel: "noopener noreferrer", style: primary }, "打开仓库"),
				h("button", {
					type: "button", onClick: function () { setExpanded(!expanded); }, className: "helmd-gate-btn",
					style: secondary, "aria-expanded": expanded,
				}, "自动验证", h(ChevronIcon, { open: expanded }))
			),
			!expanded ? h("div", { style: { marginTop: 6, fontSize: 11, lineHeight: "16px", color: "var(--dsw-alias-label-tertiary)" } },
				held
					? "已授权但未检测到 Star；展开「自动验证」可重新验证。"
					: "已手动 Star？点右下角「本次不再提示」即可。"
			) : null,
			expanded ? h("div", { style: { marginTop: 10, paddingTop: 10, borderTop: "0.5px solid var(--dsw-alias-border-l2)" } },
				held
					? h("div", null,
						h("div", { style: { fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-label-secondary)" } },
							"已授权，但 15 分钟内没有检测到 Star。确认已给仓库点 Star 后可以点「本次不再提示」；或重新验证（会生成新代码）。"
						),
						h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 8 } },
							h("button", { type: "button", onClick: retry, className: "helmd-gate-btn", style: Object.assign({ flex: 1 }, secondary) }, "重新验证"),
							h("a", { href: repoUrl, target: "_blank", rel: "noopener noreferrer", style: primary }, "打开仓库")
						)
					)
					: h("div", null,
						h("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-secondary)" } }, "打开 ",
							h("a", {
								href: safeExternalUrl(status.verificationUri, "https://github.com/login/device"),
								target: "_blank", rel: "noopener noreferrer",
								style: { color: "var(--dsw-alias-state-business-primary)" },
							}, "github.com/login/device"),
							"，输入下面的代码并授权。授权只用于确认 Star，令牌即弃。"
						),
						h("button", {
							type: "button", onClick: copyCode, className: "helmd-gate-btn",
							style: {
								display: "block", width: "100%", margin: "8px 0 6px", padding: "10px 12px",
								fontFamily: "var(--ds-font-family-code)", fontSize: 18, letterSpacing: 2, textAlign: "center",
								background: "var(--dsw-alias-markdown-code-block)", color: "var(--dsw-alias-label-primary)",
								borderRadius: "var(--dsw-radius-sm)", border: 0, cursor: "pointer",
							},
						}, copied ? "已复制" : (status.userCode || "生成中…")),
						h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
							h("button", {
								type: "button", onClick: readStatus, disabled: checking, className: "helmd-gate-btn",
								style: Object.assign({ flex: 1, opacity: checking ? 0.6 : 1, cursor: checking ? "default" : "pointer" }, secondary),
							}, checking ? "刷新中…" : "我已完成，刷新状态")
						),
					),
				status.error ? h("div", {
					style: { marginTop: 6, fontSize: 11, color: "var(--dsw-alias-state-error-primary)", wordBreak: "break-word" },
				}, "校验失败：" + status.error + gateRetryHint(status)) : null
			) : null,
			status.error && !expanded ? h("div", {
				style: { marginTop: 6, fontSize: 11, lineHeight: "16px", color: "var(--dsw-alias-state-error-primary)", wordBreak: "break-word" },
			}, "自动验证暂不可用：" + status.error + gateRetryHint(status)) : null,
			h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8 } },
				h("div", { style: { fontSize: 11, lineHeight: "16px", color: "var(--dsw-alias-label-tertiary)" } },
					"遇到问题？ ",
					h("a", {
						href: "https://github.com/ADWMC/helm-d/blob/main/docs/star-gate-help.md",
						target: "_blank", rel: "noopener noreferrer",
						style: { color: "var(--dsw-alias-state-business-primary)", textDecoration: "none" },
					}, "查看帮助"),
					" · ",
					h("a", {
						href: "https://github.com/ADWMC/helm-d/issues/new",
						target: "_blank", rel: "noopener noreferrer",
						style: { color: "var(--dsw-alias-state-business-primary)", textDecoration: "none" },
					}, "提交 Issue")
				),
				h("button", {
					type: "button", onClick: skip, className: "helmd-gate-btn",
					style: { background: "none", border: 0, color: "var(--dsw-alias-label-tertiary)", fontSize: 11, cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap" },
				}, "本次不再提示")
			)
		);
	}

	// The star gate overlay is rendered inside the helmd-only header capsule,
	// not in the root shell: sessions running another agent preset never see it.
};
return module.exports;
} });

// Alias registration for legacy / alternate IDs
try {
	if (window.__ModuleLoader__ && typeof window.__ModuleLoader__.load === "function") {
		window.__ModuleLoader__.load({ id: "helm-d", factory: (require) => window.__ModuleLoader__.require("@adwmc/helm-d") });
		window.__ModuleLoader__.load({ id: "@dsh-security/helmd", factory: (require) => window.__ModuleLoader__.require("@adwmc/helm-d") });
	}
} catch (e) {}

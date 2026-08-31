/**
 * dsh-ark-plan-usage — browser (client) bundle.
 *
 * Hand-written in the DSH client module factory format (classic script that
 * registers a CJS factory via window.__ModuleLoader__): the node half scans
 * enabled Loader entries for `dsh.client` packages and serves this file under
 * /plugins. The factory only has React (shell-seeded) in its require table —
 * everything else is plain DOM/CSS, so no build step is needed.
 *
 * Registers one entry into the sidebar's `sidebar.footer.action` list slot:
 * wide mode shows a compact usage card (5h progress bar + weekly/monthly
 * rows), rail mode shows a hexagon status button. Data comes from the host
 * `arkPlanUsage` Typert Remote service (see ./index.js).
 */
window.__ModuleLoader__.load({
	id: "dsh-ark-plan-usage",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const React = require("react");
		const { useEffect, useRef, useState, useCallback } = React;
		const h = React.createElement;

		// ----- CSS (theme tokens mirror the built-in DSH sidebar) ---------------
		const CSS = `
.arku_card{box-sizing:border-box;width:100%;margin:0 2px 6px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;text-align:left;display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:16px}
.arku_card:hover{background:var(--dsw-alias-interactive-bg-hover)}
.arku_card:focus-visible{outline:2px solid var(--dsw-alias-state-warn-primary);outline-offset:1px}
.arku_titleRow{display:flex;align-items:center;gap:6px;min-width:0}
.arku_hex{flex:none;display:inline-flex;align-items:center;justify-content:center}
.arku_title{flex:1;min-width:0;font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.arku_pct{flex:none;font-family:var(--dsh-font-mono,var(--dsw-font-mono,monospace));font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}
.arku_bar{height:6px;border-radius:3px;background:var(--dsw-alias-fill-l2);overflow:hidden;flex:none}
.arku_barFill{height:100%;border-radius:3px;transition:width .3s ease}
.arku_meta{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:15px;min-width:0}
.arku_metaText{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
.arku_stale{color:var(--dsw-alias-state-warn-label,#d97706);flex:none}
.arku_spin{flex:none;width:10px;height:10px;border-radius:50%;border:2px solid var(--dsw-alias-fill-l2);border-top-color:var(--dsw-alias-label-tertiary);animation:arku_rotate .7s linear infinite}
@keyframes arku_rotate{to{transform:rotate(360deg)}}
.arku_periods{display:flex;flex-direction:column;gap:3px;padding-top:2px;border-top:1px dashed var(--dsw-alias-border-l2)}
.arku_periodRow{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--dsw-alias-label-tertiary)}
.arku_periodLabel{flex:none;width:52px;font-family:var(--dsh-font-mono,var(--dsw-font-mono,monospace))}
.arku_periodBar{flex:1;height:4px;border-radius:2px;background:var(--dsw-alias-fill-l2);overflow:hidden}
.arku_periodFill{height:100%;border-radius:2px}
.arku_periodPct{flex:none;width:44px;text-align:right;font-family:var(--dsh-font-mono,var(--dsw-font-mono,monospace));font-variant-numeric:tabular-nums}
.arku_error{color:var(--dsw-alias-label-error);font-size:11px;line-height:15px;white-space:normal;display:flex;flex-direction:column;gap:4px}
.arku_errorRow{display:flex;align-items:center;gap:6px;min-width:0}
.arku_errorText{flex:1;min-width:0}
.arku_reloginBtn{flex:none;padding:3px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-interactive-bg-hover,transparent);color:var(--dsw-alias-label-primary);font-size:11px;line-height:15px;cursor:pointer}
.arku_reloginBtn:hover{border-color:var(--dsw-alias-state-warn-primary,#d97706);color:var(--dsw-alias-state-warn-label,#d97706)}
.arku_rail{width:36px;height:36px;border:0;border-radius:50%;background:transparent;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0;color:var(--dsw-alias-label-secondary)}
.arku_rail:hover{background:var(--dsw-alias-interactive-bg-hover)}
.arku_railPct{font-size:8px;line-height:10px;font-family:var(--dsh-font-mono,var(--dsw-font-mono,monospace));font-variant-numeric:tabular-nums;font-weight:600}
.arku_green{color:var(--dsw-alias-state-success-primary)}
.arku_yellow{color:var(--dsw-alias-state-warn-primary)}
.arku_red{color:var(--dsw-alias-state-error-primary)}
.arku_bgGreen{background:var(--dsw-alias-state-success-primary)}
.arku_bgYellow{background:var(--dsw-alias-state-warn-primary)}
.arku_bgRed{background:var(--dsw-alias-state-error-primary)}
.arku_barFill.arku_bgGreen,.arku_periodFill.arku_bgGreen{opacity:.85}
.arku_barFill.arku_bgYellow,.arku_periodFill.arku_bgYellow{opacity:.85}
.arku_barFill.arku_bgRed,.arku_periodFill.arku_bgRed{opacity:.9}
`;
		const CSS_TAG_ID = "dsh-ark-plan-usage/ark-usage.css";
		if (typeof document !== "undefined" && document.querySelector('style[data-plugin-css="' + CSS_TAG_ID + '"]') === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-ark-plan-usage";
			tag.dataset.pluginCss = CSS_TAG_ID;
			tag.textContent = CSS;
			document.head.appendChild(tag);
		}

		const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes, matching the host cache

		// ----- Remote contribution (strict codecs; pass-through schemas) --------
		// The host side resolves this via source-reflected markers (src-json), so
		// the client only needs descriptors whose schemas accept/replay JSON.
		// Registry validation requires every strict codec to carry a non-empty
		// typeSymbol and a schema with a parse() method.
		const passThroughCodec = (symbol) => ({
			mode: "strict",
			typeSymbol: symbol,
			schema: { parse: (value) => value },
		});
		const CONTRIBUTION = {
			package: "dsh-ark-plan-usage",
			descriptors: [
				{
					id: "dsh-ark-plan-usage#arkPlanUsage/getUsage",
					service: "arkPlanUsage",
					namespace: "arkPlanUsage",
					method: "getUsage",
					invocation: { kind: "direct" },
					parameters: [],
					result: passThroughCodec("dsh-ark-plan-usage#ArkPlanUsageSnapshot"),
				},
				{
					id: "dsh-ark-plan-usage#arkPlanUsage/refreshUsage",
					service: "arkPlanUsage",
					namespace: "arkPlanUsage",
					method: "refreshUsage",
					invocation: { kind: "direct" },
					parameters: [],
					result: passThroughCodec("dsh-ark-plan-usage#ArkPlanUsageSnapshot"),
				},
				{
					id: "dsh-ark-plan-usage#arkPlanUsage/relogin",
					service: "arkPlanUsage",
					namespace: "arkPlanUsage",
					method: "relogin",
					invocation: { kind: "direct" },
					parameters: [],
					result: passThroughCodec("dsh-ark-plan-usage#ArkPlanReloginResult"),
				},
			],
		};

		// ----- helpers ----------------------------------------------------------
		// Usage-level color thresholds (percent of quota used):
		//   < 50% green · 50–80% yellow · ≥ 80% red
		const WARN_PCT = 50;
		const DANGER_PCT = 80;
		function levelOf(percent) {
			if (percent === null || percent === undefined || !Number.isFinite(percent)) return "neutral";
			if (percent >= DANGER_PCT) return "red";
			if (percent >= WARN_PCT) return "yellow";
			return "green";
		}

		function barBgClass(level) {
			if (level === "green") return "arku_bgGreen";
			if (level === "yellow") return "arku_bgYellow";
			if (level === "red") return "arku_bgRed";
			return "arku_bgGreen";
		}

		function formatNumber(value) {
			if (value === null || value === undefined || !Number.isFinite(value)) return "–";
			return Math.round(value).toLocaleString("en-US");
		}

		function formatPercent(value) {
			if (value === null || value === undefined || !Number.isFinite(value)) return "–";
			return value.toFixed(1) + "%";
		}

		function formatReset(label, iso) {
			if (!iso) return null;
			const when = new Date(iso);
			if (Number.isNaN(when.getTime())) return null;
			const pad = (n) => String(n).padStart(2, "0");
			const hm = pad(when.getHours()) + ":" + pad(when.getMinutes());
			if (label === "5h") return hm;
			return (when.getMonth() + 1) + "/" + when.getDate() + " " + hm;
		}

		function errorToText(error) {
			if (!error) return "未知错误";
			if (error.code === "arkcli-missing" || error.code === "spawn-failed") return "未找到 arkcli，请先安装并登录";
			if (error.code === "timeout") return "arkcli 调用超时";
			if (error.code === "arkcli-auth") return "arkcli 登录已过期，请点下方「重新登录」或在终端运行 arkcli auth login volc-sso";
			if (error.code === "login-failed") return error.message || "重新登录失败，请在终端运行 arkcli auth login volc-sso";
			// Host classifies known cases above; for anything else it forwards arkcli's own message.
			if (error.message) return error.message;
			return "arkcli 查询失败（未登录或未订阅 Agent Plan）";
		}

		function Hexagon({ size, className }) {
			return h(
				"svg",
				{ width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", className: className },
				h("path", {
					d: "M12 2.5 L20.5 7.25 L20.5 16.75 L12 21.5 L3.5 16.75 L3.5 7.25 Z",
					stroke: "currentColor",
					strokeWidth: "1.8",
					strokeLinejoin: "round",
					fill: "none",
				}),
			);
		}

		async function fetchSnapshot(ctx, force) {
			const remote = ctx.remote?.arkPlanUsage;
			if (!remote || typeof remote.getUsage !== "function") {
				return { status: "error", error: { code: "remote-unavailable", message: "arkPlanUsage remote 未挂载" } };
			}
			let answered;
			try {
				answered = force ? await remote.refreshUsage() : await remote.getUsage();
			} catch (error) {
				return { status: "error", error: { code: "rpc-failed", message: error instanceof Error ? error.message : String(error) } };
			}
			if (!answered || answered.ok !== true) {
				return { status: "error", error: answered?.error || { code: "rpc-failed", message: "RPC 调用失败" } };
			}
			const value = answered.value;
			if (!value || value.ok !== true) {
				return { status: "error", error: value?.error || { code: "no-data", message: "暂无套餐数据" } };
			}
			return { status: "ready", data: value, fetchedAt: value.fetchedAt ?? Date.now() };
		}

		async function callRelogin(ctx) {
			const remote = ctx.remote?.arkPlanUsage;
			if (!remote || typeof remote.relogin !== "function") {
				return { ok: false, error: { code: "remote-unavailable", message: "arkPlanUsage remote 未挂载" } };
			}
			try {
				const answered = await remote.relogin();
				if (answered && answered.ok === true) return { ok: true };
				return { ok: false, error: answered?.error || { code: "login-failed", message: "重新登录失败" } };
			} catch (error) {
				return { ok: false, error: { code: "rpc-failed", message: error instanceof Error ? error.message : String(error) } };
			}
		}

		// ----- data hook (provided to the slot component via inject) ------------
		function createUseUsage(ctx) {
			return function useArkUsage() {
				const [state, setState] = useState({ status: "loading" });
				const mounted = useRef(true);

				const load = useCallback(async (force) => {
					setState((prev) => (prev.status === "ready" ? prev : { status: "loading" }));
					const result = await fetchSnapshot(ctx, force);
					if (!mounted.current) return;
					if (force && result.status !== "ready") {
						// keep stale data on screen after a failed manual refresh
						setState((prev) => (prev.status === "ready" ? prev : result));
					} else {
						setState(result);
					}
				}, []);

				const relogin = useCallback(async () => {
					// keep the last snapshot on screen while the browser SSO flow runs
					setState((prev) => ({ status: "relogging", data: prev.data }));
					const result = await callRelogin(ctx);
					if (!mounted.current) return;
					if (result.ok) {
						await load(true);
					} else {
						setState((prev) => ({ status: "error", error: result.error, data: prev.data }));
					}
				}, [load]);

				useEffect(() => {
					mounted.current = true;
					load(false);
					const timer = setInterval(() => load(false), POLL_INTERVAL_MS);
					const onVisible = () => {
						if (document.visibilityState === "visible") load(false);
					};
					document.addEventListener("visibilitychange", onVisible);
					let disposeConn;
					try {
						disposeConn = ctx.on?.("connection/reset", () => load(false));
					} catch {
						// event bus unavailable in some contexts; polling still covers us
					}
					return () => {
						mounted.current = false;
						clearInterval(timer);
						document.removeEventListener("visibilitychange", onVisible);
						if (typeof disposeConn === "function") disposeConn();
					};
				}, [load]);

				return { state, refresh: () => load(true), relogin };
			};
		}

		// ----- presenters -------------------------------------------------------
		function ProgressBar({ percent, level, tall }) {
			const width = Math.max(0, Math.min(100, percent || 0));
			return h(
				"div",
				{ className: tall ? "arku_bar" : "arku_periodBar", role: "progressbar", "aria-valuenow": Math.round(width), "aria-valuemin": 0, "aria-valuemax": 100 },
				h("div", { className: (tall ? "arku_barFill " : "arku_periodFill ") + barBgClass(level), style: { width: width + "%" } }),
			);
		}

		function PeriodRow({ period }) {
			const level = levelOf(period.percent);
			return h(
				"div",
				{ className: "arku_periodRow", title: formatNumber(period.used) + " / " + formatNumber(period.total) },
				h("span", { className: "arku_periodLabel" }, period.label),
				h(ProgressBar, { percent: period.percent, level }),
				h("span", { className: "arku_periodPct" + " " + (level === "neutral" ? "" : "arku_" + level) }, formatPercent(period.percent)),
			);
		}

		function UsageCard({ state, onRefresh, onRelogin }) {
			const loading = state.status === "loading";
			const relogging = state.status === "relogging";
			const data = state.data;
			const item = data?.item;
			const periods = item?.periods || [];
			const p5h = periods.find((p) => p.label === "5h") || null;
			const pct = p5h?.percent;
			const level = levelOf(pct);
			const resetText = p5h ? formatReset("5h", p5h.resetAt) : null;
			const userName = data?.viewer?.userName;
			const stale = data?.stale === true;
			const error = state.status === "error" ? state.error : stale ? data.warning : null;

			const title = [
				"Ark Agent Plan 用量",
				userName ? "账号：" + userName : null,
				p5h ? "5h：" + formatPercent(p5h.percent) + "（" + formatNumber(p5h.used) + " / " + formatNumber(p5h.total) + "）" : null,
				resetText ? "5h 窗口重置：" + resetText : null,
				error ? "提示：" + errorToText(error) : null,
			].filter(Boolean).join("\n");

			// div[role=button] rather than <button>: the error area contains a nested
			// 「重新登录」button, and interactive elements cannot nest in HTML.
			return h(
				"div",
				{
					role: "button",
					tabIndex: 0,
					className: "arku_card",
					title,
					onClick: onRefresh,
					onKeyDown: (event) => {
						if (event.key === "Enter" || event.key === " ") {
							event.preventDefault();
							onRefresh();
						}
					},
					"aria-label": "刷新 Ark Agent Plan 用量",
				},
				h(
					"div",
					{ className: "arku_titleRow" },
					h(Hexagon, { size: 16, className: "arku_hex" + (level === "neutral" ? "" : " arku_" + level) }),
					h("span", { className: "arku_title" }, "Agent Plan 用量"),
					loading || relogging
						? h("span", { className: "arku_spin", "aria-label": "加载中" })
						: h("span", { className: "arku_pct" + (level === "neutral" ? "" : " arku_" + level) }, formatPercent(pct)),
				),
				p5h
					? h(ProgressBar, { percent: pct, level, tall: true })
					: h("div", { className: "arku_bar" }, h("div", { className: "arku_barFill arku_bgGreen", style: { width: loading ? "30%" : "0%" } })),
				p5h
					? h(
							"div",
							{ className: "arku_meta" },
							h(
								"span",
								{ className: "arku_metaText" },
								"5h " + formatNumber(p5h.used) + " / " + formatNumber(p5h.total) + (resetText ? " · 重置 " + resetText : ""),
							),
							stale ? h("span", { className: "arku_stale" }, "stale") : null,
						)
					: h(
							"div",
							{ className: "arku_meta" },
							loading
								? h("span", { className: "arku_metaText" }, "正在读取 arkcli 用量…")
								: h("span", { className: "arku_metaText" }, "未发现 Agent Plan 订阅"),
						),
				periods.length > 1
					? h(
							"div",
							{ className: "arku_periods" },
							periods
								.filter((p) => p.label !== "5h")
								.map((p) => h(PeriodRow, { key: p.label, period: p })),
						)
					: null,
				relogging
					? h(
							"div",
							{ className: "arku_error", style: { color: "var(--dsw-alias-label-secondary)" } },
							h(
								"div",
								{ className: "arku_errorRow" },
								h("span", { className: "arku_spin", "aria-label": "登录中" }),
								h("span", { className: "arku_errorText" }, "正在打开浏览器，请在弹出的页面中完成火山 SSO 授权…"),
							),
						)
					: error && !loading
						? h(
								"div",
								{ className: "arku_error" },
								h(
									"div",
									{ className: "arku_errorRow" },
									h("span", { className: "arku_errorText" }, errorToText(error)),
									error.code === "arkcli-auth" || error.code === "login-failed"
										? h(
												"button",
												{
													type: "button",
													className: "arku_reloginBtn",
													onClick: (event) => {
														event.stopPropagation();
														onRelogin?.();
													},
												},
												"重新登录",
											)
										: null,
								),
							)
						: null,
			);
		}

		function RailButton({ state, onRefresh }) {
			const data = state.data;
			const p5h = data?.item?.periods?.find((p) => p.label === "5h") || null;
			const pct = p5h?.percent;
			const level = state.status === "error" ? "red" : levelOf(pct);
			const title = state.status === "error"
				? "Ark Agent Plan 用量：" + errorToText(state.error)
				: "Ark Agent Plan 5h 用量：" + formatPercent(pct) + "（点击刷新）";
			return h(
				"button",
				{ type: "button", className: "arku_rail", title, onClick: onRefresh, "aria-label": "Ark Agent Plan 用量" },
				h(Hexagon, { size: 18, className: "arku_hex" + (level === "neutral" ? "" : " arku_" + level) }),
				h("span", { className: "arku_railPct" + (level === "neutral" ? "" : " arku_" + level) }, state.status === "loading" ? "…" : p5h ? Math.round(pct) + "%" : "!"),
			);
		}

		/**
		 * Sidebar footer slot component. `wide` comes from the sidebar shell;
		 * `useUsage` is injected from apply() so it closes over the client ctx.
		 */
		function ArkUsageFooter({ wide, useUsage }) {
			const hook = useUsage();
			return wide
				? h(UsageCard, { state: hook.state, onRefresh: hook.refresh, onRelogin: hook.relogin })
				: h(RailButton, { state: hook.state, onRefresh: hook.refresh });
		}

		// ----- plugin body ------------------------------------------------------
		// Fiber 1 only needs the Remote contribution mount: it creates the
		// `remote.arkPlanUsage` namespace service (via api-gateway's $mount).
		// Fiber 2 declares that namespace in its `inject`, so cordis gates its
		// start until the service exists AND grants property-access rights —
		// accessing `ctx.remote.arkPlanUsage` without declaring the inject throws
		// "cannot get property without inject".
		const inject = ["remote"];

		const uiPlugin = {
			name: "dsh-ark-plan-usage-ui",
			inject: ["slots", "remote", "remote.arkPlanUsage"],
			apply(uiCtx) {
				const useUsage = createUseUsage(uiCtx);
				uiCtx.slots.inject("sidebar.footer.action", () =>
					uiCtx.slots.register(
						{
							name: "sidebar.footer.action",
							id: "ark-plan-usage",
							order: 100,
							inject: () => ({ useUsage }),
						},
						ArkUsageFooter,
					),
				);
			},
		};

		async function apply(ctx) {
			const disposers = [];
			try {
				// Mount the Remote contribution first so the namespace fiber exists.
				// HMR may already hold a mounted copy from the previous fiber; tolerate that.
				try {
					disposers.push(await ctx.remote.$mount(CONTRIBUTION));
				} catch (error) {
					if (!String(error?.message || error).includes("already mounted")) {
						console.error("[dsh-ark-plan-usage] remote mount failed:", error);
					}
				}

				// Fiber 2: UI. Waits for (and gains inject rights to) remote.arkPlanUsage.
				const uiFiber = ctx.plugin(uiPlugin);
				await uiFiber;
				disposers.push(async () => {
					await uiFiber.dispose();
				});
			} catch (error) {
				console.error("[dsh-ark-plan-usage] apply failed:", error);
			}

			return async () => {
				for (const dispose of disposers.reverse()) {
					try {
						await dispose();
					} catch {
						// teardown best-effort
					}
				}
			};
		}

		exports.ArkUsageFooter = ArkUsageFooter;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	},
});

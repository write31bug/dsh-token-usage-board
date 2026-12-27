/**
 * dsh-token-usage-board — 浏览器半侧（手写 __ModuleLoader__ bundle，无构建步骤）。
 *
 * 在左侧栏注册一个「用量」面板入口，并在主面板用 iframe 渲染宿主路由
 * /api/dsh-token-usage/page 提供的自包含看板页面。
 */
window.__ModuleLoader__.load({
	id: "dsh-token-usage-board",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const react = require("react");
		const h = react.createElement;
		const PANEL_ID = "dsh-token-usage-board";

		function TokenUsageIcon(props) {
			const size = props && typeof props.size === "number" ? props.size : 16;
			return h("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: 1.3,
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true"
			},
				h("path", { d: "M2.5 13.5h11" }),
				h("path", { d: "M4.5 13.5V8.5" }),
				h("path", { d: "M8 13.5V4.5" }),
				h("path", { d: "M11.5 13.5v-3" })
			);
		}

		function TokenUsagePage() {
			return h("div", {
				style: {
					display: "flex",
					flexDirection: "column",
					height: "100%",
					minHeight: "0",
					background: "#f7f8fa"
				}
			}, h("iframe", {
				src: "/api/dsh-token-usage/page",
				title: "Token 用量",
				style: {
					flex: "1 1 auto",
					width: "100%",
					height: "100%",
					minHeight: "0",
					border: "0",
					display: "block",
					background: "#f7f8fa"
				}
			}));
		}

		function apply(ctx) {
			ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
				name: "sidebar.panellist",
				id: PANEL_ID,
				order: 100,
				label: () => "用量"
			}, TokenUsageIcon));
			ctx.slots.inject("main", () => ctx.slots.register({
				name: "main",
				key: PANEL_ID
			}, TokenUsagePage));
		}

		exports.apply = apply;
		exports.inject = ["slots"];
		return module.exports;
	}
});

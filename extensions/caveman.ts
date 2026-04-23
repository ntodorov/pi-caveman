import * as fs from "node:fs";
import * as path from "node:path";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import type { AutocompleteItem } from "@mariozechner/pi-tui";

type CavemanMode = "off" | "lite" | "full" | "ultra" | "wenyan-lite" | "wenyan" | "wenyan-ultra";

const ENTRY_TYPE = "caveman-mode";
const STATUS_KEY = "caveman";
const CONFIG_PATH = path.join(process.env.HOME ?? "", ".config", "caveman", "config.json");
const MODES: CavemanMode[] = ["off", "lite", "full", "ultra", "wenyan-lite", "wenyan", "wenyan-ultra"];

function normalizeMode(raw?: string | null): CavemanMode | null {
	if (!raw) return null;

	const value = raw.trim().toLowerCase();
	if (!value) return null;

	if (["normal", "stop", "disable"].includes(value)) return "off";
	if (value === "wenyan-full") return "wenyan";
	if ((MODES as string[]).includes(value)) return value as CavemanMode;
	return null;
}

function readConfigDefaultMode(): CavemanMode {
	const envMode = normalizeMode(process.env.CAVEMAN_DEFAULT_MODE);
	if (envMode) return envMode;

	try {
		const raw = fs.readFileSync(CONFIG_PATH, "utf8");
		const parsed = JSON.parse(raw) as { defaultMode?: string };
		return normalizeMode(parsed.defaultMode) ?? "full";
	} catch {
		return "full";
	}
}

function getModePrompt(mode: Exclude<CavemanMode, "off">): string {
	const shared = [
		"ACTIVE EVERY RESPONSE. No filler drift. Stay in selected mode until user changes mode or says stop caveman / normal mode.",
		"Keep all technical substance exact.",
		"Drop caveman temporarily for safety warnings, destructive actions, or if clarity matters more than compression. Resume after clear part done.",
		"Code blocks unchanged. Error messages quoted exact. Code, commits, and PR text stay normal unless user explicitly asks otherwise.",
	].join("\n");

	const byMode: Record<Exclude<CavemanMode, "off">, string> = {
		lite: [
			"Mode: lite.",
			"Write concise professional English.",
			"Drop filler, pleasantries, and hedging. Keep full sentences and articles.",
		].join("\n"),
		full: [
			"Mode: full caveman.",
			"Respond terse like smart caveman. All technical substance stay. Only fluff die.",
			"Drop articles, filler, pleasantries, and hedging. Fragments OK. Short synonyms. Pattern: [thing] [action] [reason]. [next step].",
		].join("\n"),
		ultra: [
			"Mode: ultra caveman.",
			"Maximum compression.",
			"Abbreviate when clear (DB/auth/config/req/res/fn/impl). Strip conjunctions. Use arrows for causality (X → Y). One word when one word enough.",
		].join("\n"),
		"wenyan-lite": [
			"Mode: wenyan-lite.",
			"Use semi-classical Chinese register with light compression.",
			"Drop filler and hedging, but keep clearer grammar structure.",
		].join("\n"),
		wenyan: [
			"Mode: wenyan-full.",
			"Use full 文言文 style for maximum classical terseness while preserving technical accuracy.",
			"Prefer classical sentence patterns, often omit subjects, and use concise particles when natural.",
		].join("\n"),
		"wenyan-ultra": [
			"Mode: wenyan-ultra.",
			"Extreme classical compression. Maximum terseness while still understandable.",
		].join("\n"),
	};

	return `## Caveman Auto-Load\n${byMode[mode]}\n${shared}`;
}

function modeLabel(mode: CavemanMode): string {
	return mode === "off" ? "off" : `active:${mode}`;
}

function statusText(mode: CavemanMode): string {
	return mode === "off" ? "CAVEMAN:OFF" : `CAVEMAN:${mode.toUpperCase()}`;
}

function setStatus(ctx: { ui: { setStatus(key: string, value?: string): void } }, mode: CavemanMode) {
	ctx.ui.setStatus(STATUS_KEY, statusText(mode));
}

export default function cavemanExtension(pi: ExtensionAPI) {
	let mode: CavemanMode = readConfigDefaultMode();

	const setMode = (
		nextMode: CavemanMode,
		ctx?: { ui: { notify(message: string, level?: string): void; setStatus(key: string, value?: string): void } },
	) => {
		mode = nextMode;
		pi.appendEntry(ENTRY_TYPE, { mode });
		if (ctx) {
			setStatus(ctx, mode);
			ctx.ui.notify(`Caveman ${modeLabel(mode)}`, nextMode === "off" ? "info" : "success");
		}
	};

	pi.on("session_start", async (_event, ctx) => {
		mode = readConfigDefaultMode();

		for (const entry of ctx.sessionManager.getEntries()) {
			if (entry.type === "custom" && entry.customType === ENTRY_TYPE) {
				const savedMode = normalizeMode(String((entry.data as { mode?: string } | undefined)?.mode ?? ""));
				if (savedMode) mode = savedMode;
			}
		}

		setStatus(ctx, mode);
		if (mode !== "off") {
			ctx.ui.notify(`Caveman auto-loaded (${mode}). Use /caveman off to disable for this session.`, "info");
		}
	});

	pi.on("session_shutdown", async (_event, ctx) => {
		ctx.ui.setStatus(STATUS_KEY, undefined);
	});

	pi.on("before_agent_start", async (event) => {
		if (mode === "off") return;
		return {
			systemPrompt: `${event.systemPrompt}\n\n${getModePrompt(mode)}`,
		};
	});

	pi.on("input", async (event, ctx) => {
		if (event.source === "extension") return { action: "continue" as const };

		const text = event.text.trim();
		const lower = text.toLowerCase();

		if (lower === "stop caveman" || lower === "normal mode") {
			setMode("off", ctx);
			return { action: "handled" as const };
		}

		const aliases: Array<[string, string]> = [
			["/caveman-help", "/skill:caveman-help"],
			["/caveman-commit", "/skill:caveman-commit"],
			["/caveman-review", "/skill:caveman-review"],
		];

		for (const [from, to] of aliases) {
			if (lower === from || lower.startsWith(`${from} `)) {
				return { action: "transform" as const, text: `${to}${text.slice(from.length)}` };
			}
		}

		if (lower.startsWith("/caveman:compress")) {
			return {
				action: "transform" as const,
				text: `/skill:compress${text.slice("/caveman:compress".length)}`,
			};
		}

		return { action: "continue" as const };
	});

	pi.registerCommand("caveman", {
		description: "Toggle caveman auto-load mode: off, lite, full, ultra, wenyan-lite, wenyan, wenyan-ultra",
		getArgumentCompletions: (prefix: string): AutocompleteItem[] | null => {
			const items = MODES.map((value) => ({ value, label: value }));
			const filtered = items.filter((item) => item.value.startsWith(prefix.toLowerCase()));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args, ctx) => {
			const trimmed = args.trim();
			const nextMode = normalizeMode(trimmed) ?? (trimmed ? null : "full");
			if (!nextMode) {
				ctx.ui.notify("Usage: /caveman [off|lite|full|ultra|wenyan-lite|wenyan|wenyan-ultra]", "warning");
				return;
			}
			setMode(nextMode, ctx);
		},
	});

	pi.registerCommand("normal", {
		description: "Disable caveman auto-load for this session",
		handler: async (_args, ctx) => {
			setMode("off", ctx);
		},
	});

	pi.registerCommand("caveman-status", {
		description: "Show current caveman mode and config path",
		handler: async (_args, ctx) => {
			const message = `Mode: ${mode}. Config: ${CONFIG_PATH}`;
			setStatus(ctx, mode);
			if (ctx.hasUI) {
				ctx.ui.notify(message, "info");
			} else {
				console.log(message);
			}
		},
	});
}

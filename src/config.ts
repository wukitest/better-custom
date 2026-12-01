import { getAgentDir } from "@oh-my-pi/pi-coding-agent";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ModelsConfig } from "./types.ts";

// models.yml is read and written with Bun's built-in YAML, which ships in the
// omp binary and needs no dependency of its own. (The npm `yaml` package used
// to be loaded through a hand-rolled require; omp's extension loader serves
// this file from a virtual module graph that cannot reach the plugin's sibling
// node_modules, so that path threw "Cannot find module 'yaml'".)
type YamlApi = {
	parse(text: string): any;
	stringify(value: any, space?: number | string): string;
};

function yamlApi(): YamlApi | undefined {
	return (globalThis as { Bun?: { YAML?: YamlApi } }).Bun?.YAML;
}

const AGENT_DIR = getAgentDir();
// OMP prefers YAML and still accepts legacy JSON; normal Pi uses JSON only.
export const MODELS_JSON_PATH = ["models.yml", "models.yaml", "models.json"]
	.map((name) => join(AGENT_DIR, name))
	.find(existsSync) ?? join(AGENT_DIR, "models.yml");
const IS_YAML_CONFIG = /\.ya?ml$/i.test(MODELS_JSON_PATH);
// Built-in provider ids, copied from pi-ai's getBuiltinProviders() (the
// authoritative source — regenerate against the installed pi when updating).
// A custom provider reusing one of these ids COLLIDES with the built-in: pi
// merges the built-in catalog into the provider (built-in models can never be
// removed via models.json), and the built-in's credentials are keyed by id, so
// /login & /logout for the built-in also read/wipe the custom provider's key.
export const BUILTIN_PROVIDER_IDS = new Set([
	"amazon-bedrock",
	"ant-ling",
	"anthropic",
	"azure-openai-responses",
	"baseten",
	"cerebras",
	"cloudflare-ai-gateway",
	"cloudflare-workers-ai",
	"deepseek",
	"fireworks",
	"github-copilot",
	"google",
	"google-vertex",
	"groq",
	"huggingface",
	"kimi-coding",
	"minimax",
	"minimax-cn",
	"mistral",
	"moonshotai",
	"moonshotai-cn",
	"nvidia",
	"openai",
	"openai-codex",
	"opencode",
	"opencode-go",
	"openrouter",
	"qwen-token-plan",
	"qwen-token-plan-cn",
	"qwen-token-plan-individual",
	"together",
	"vercel-ai-gateway",
	"xai",
	"xiaomi",
	"xiaomi-token-plan-ams",
	"xiaomi-token-plan-cn",
	"xiaomi-token-plan-sgp",
	"zai",
	"zai-coding-cn",
]);

// Warning text shown when a custom provider (re)uses a built-in id.
export const BUILTIN_COLLISION_WARNING =
	"This id matches a built-in provider. omp merges the built-in model catalog into it — built-in models stay visible even if you delete them here — and /login & /logout for this id share the same credential entry, so logging out wipes your key too. Consider a distinct id (e.g. suffix -relay) unless you deliberately want to extend the built-in.";

function ensureConfigDir() {
	mkdirSync(dirname(MODELS_JSON_PATH), { recursive: true });
}

// Credentials live inline in models.yml (`apiKey:`), which is where omp keeps
// them: its stored credentials are encrypted inside agent.db, not in the plain
// auth.json upstream pi uses, and models.yml `apiKey` is the documented way to
// give a custom provider a key. `$ENV` / `!cmd` references work the same way.
export function storedApiKey(_providerId: string, provider: any): string | undefined {
	const inline = typeof provider?.apiKey === "string" ? provider.apiKey : "";
	return inline || undefined;
}

export function loadModelsConfig(): ModelsConfig {
	ensureConfigDir();
	if (!existsSync(MODELS_JSON_PATH)) {
		return { providers: {} };
	}

	const raw = readFileSync(MODELS_JSON_PATH, "utf8").trim();
	if (!raw) return { providers: {} };

	const parsed = (IS_YAML_CONFIG ? parseYamlConfig(raw) : JSON.parse(raw)) as ModelsConfig;
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error("models config must be an object");
	}
	if (!parsed.providers || typeof parsed.providers !== "object") {
		parsed.providers = {};
	}
	return parsed;
}

// Parse a models.yml. Bun's built-in YAML handles it; when it is missing
// (a non-Bun host) JSON is accepted, because JSON is a valid YAML subset.
// Genuine YAML gets a clear error instead of corrupting the file.
function parseYamlConfig(raw: string): any {
	const yaml = yamlApi();
	if (yaml) return yaml.parse(raw);
	try {
		return JSON.parse(raw);
	} catch {
		throw new Error(`${MODELS_JSON_PATH} is YAML, but this host has no built-in YAML parser.`);
	}
}

export function saveModelsConfig(config: ModelsConfig) {
	ensureConfigDir();
	const yaml = IS_YAML_CONFIG ? yamlApi() : undefined;
	// Block style (space 2) keeps the file readable and diff-friendly; JSON is
	// valid YAML, so a host without Bun.YAML still writes a loadable file.
	// Bun.YAML pads keys with a trailing space ("providers: "); strip it so the
	// file matches the layout omp itself writes and saves stay diff-clean.
	const content = yaml
		? yaml.stringify(config, null, 2).replace(/[ \t]+$/gm, "")
		: JSON.stringify(config, null, 2);
	writeFileSync(MODELS_JSON_PATH, `${content.trimEnd()}\n`, "utf8");
}

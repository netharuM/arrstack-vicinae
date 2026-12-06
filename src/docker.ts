import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getServiceMetadata } from "./service-meta";
import type {
	ArrService,
	ComposeAction,
	ComposePsEntry,
	ComposePublisher,
	ContainerHealth,
	ContainerRuntime,
	ContainerState,
} from "./types";

const execFileAsync = promisify(execFile);

const COMPOSE_STATUS_TIMEOUT_MS = 10_000;
const COMPOSE_ACTION_TIMEOUT_MS = 60_000;
const LOGS_TIMEOUT_MS = 5_000;

export function parseComposeServices(stdout: string): string[] {
	return stdout
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
}

export function parseComposePsJson(stdout: string): ComposePsEntry[] {
	const trimmed = stdout.trim();
	if (!trimmed) {
		return [];
	}

	if (trimmed.startsWith("[")) {
		const parsed = JSON.parse(trimmed) as unknown;
		return Array.isArray(parsed) ? (parsed as ComposePsEntry[]) : [];
	}

	const entries: ComposePsEntry[] = [];
	for (const line of trimmed.split(/\r?\n/)) {
		const clean = line.trim();
		if (!clean) continue;
		entries.push(JSON.parse(clean) as ComposePsEntry);
	}
	return entries;
}

export function extractTcpPort(
	publishers: ComposePublisher[] | null | undefined,
	preferredPort?: number,
): number | undefined {
	if (!publishers || publishers.length === 0) {
		return undefined;
	}

	const published = publishers.filter(
		(pub): pub is ComposePublisher & { PublishedPort: number } =>
			typeof pub.PublishedPort === "number" && pub.PublishedPort > 0,
	);
	if (published.length === 0) {
		return undefined;
	}

	const tcpPublished = published.filter(
		(pub) => (pub.Protocol ?? "tcp").toLowerCase() === "tcp",
	);

	if (preferredPort !== undefined) {
		// Prefer a TCP mapping targeting the service's known WebUI port (handles e.g. qBittorrent 6881 + 8080 or host:8080 remaps).
		const targetMatch = tcpPublished.find(
			(pub) => pub.TargetPort === preferredPort,
		);
		if (targetMatch) {
			return targetMatch.PublishedPort;
		}

		const publishedMatch = tcpPublished.find(
			(pub) => pub.PublishedPort === preferredPort,
		);
		if (publishedMatch) {
			return publishedMatch.PublishedPort;
		}
	}

	return tcpPublished[0]?.PublishedPort ?? published[0]?.PublishedPort;
}

export function normalizeState(raw?: string): ContainerState {
	const value = raw?.trim().toLowerCase();
	switch (value) {
		case "running":
			return "running";
		case "exited":
			return "exited";
		case "paused":
			return "paused";
		case "restarting":
			return "restarting";
		case "created":
			return "created";
		case "dead":
			return "dead";
		default:
			return "not-created";
	}
}

export function normalizeHealth(raw?: string): ContainerHealth {
	const value = raw?.trim().toLowerCase();
	switch (value) {
		case "healthy":
			return "healthy";
		case "unhealthy":
			return "unhealthy";
		case "starting":
			return "starting";
		default:
			return "none";
	}
}

export function buildWebUrl(
	host: string,
	port: number | undefined,
	hasWebUi: boolean,
): string | undefined {
	if (!port || !hasWebUi) {
		return undefined;
	}
	const cleanHost = host.trim() || "localhost";
	return `http://${cleanHost}:${port}`;
}

export function mergeStackServices(
	services: string[],
	psEntries: ComposePsEntry[],
	host = "localhost",
): ArrService[] {
	const entryByService = new Map<string, ComposePsEntry>();
	for (const entry of psEntries) {
		const key = (entry.Service ?? entry.Name ?? "").trim();
		if (key) {
			entryByService.set(key, entry);
		}
	}

	const orderedNames = [...services];
	for (const key of entryByService.keys()) {
		if (!orderedNames.includes(key)) {
			orderedNames.push(key);
		}
	}

	return orderedNames.map((service) => {
		const meta = getServiceMetadata(service);
		const entry = entryByService.get(service);
		const publishedPort = extractTcpPort(entry?.Publishers, meta.defaultPort);
		const port = publishedPort ?? meta.defaultPort;
		const hasWebUi = meta.hasWebUi || publishedPort !== undefined;
		const exists = entry !== undefined;
		const state = exists ? normalizeState(entry.State) : "not-created";
		const health = exists ? normalizeHealth(entry.Health) : "none";

		return {
			service,
			containerName: entry?.Name?.trim() || service,
			label: meta.label,
			role: meta.role,
			image: entry?.Image?.trim() || "—",
			state,
			health,
			statusText: entry?.Status?.trim() || "Not created",
			port,
			webUrl: buildWebUrl(host, port, hasWebUi),
			exists,
		};
	});
}

function formatExecError(error: unknown, runtime: ContainerRuntime): Error {
	if (error && typeof error === "object") {
		const err = error as {
			code?: string | number;
			stderr?: string;
			message?: string;
		};
		if (err.code === "ENOENT") {
			return new Error(
				`Could not find "${runtime}" CLI in PATH. Check your Container Runtime preference.`,
			);
		}
		const detail = err.stderr?.trim() || err.message?.trim();
		if (detail) {
			return new Error(detail);
		}
	}
	return new Error(String(error));
}

export async function getStackStatus(
	runtime: ContainerRuntime,
	composePath: string,
	host = "localhost",
): Promise<ArrService[]> {
	try {
		const [servicesResult, psResult] = await Promise.all([
			execFileAsync(
				runtime,
				["compose", "-f", composePath, "config", "--services"],
				{ timeout: COMPOSE_STATUS_TIMEOUT_MS },
			),
			execFileAsync(
				runtime,
				["compose", "-f", composePath, "ps", "--all", "--format", "json"],
				{ timeout: COMPOSE_STATUS_TIMEOUT_MS },
			),
		]);

		const services = parseComposeServices(servicesResult.stdout);
		const psEntries = parseComposePsJson(psResult.stdout);
		return mergeStackServices(services, psEntries, host);
	} catch (error) {
		throw formatExecError(error, runtime);
	}
}

export async function getContainerLogs(
	runtime: ContainerRuntime,
	containerName: string,
	tail = 40,
): Promise<string> {
	try {
		const { stdout, stderr } = await execFileAsync(
			runtime,
			["logs", "--tail", String(tail), containerName],
			{ timeout: LOGS_TIMEOUT_MS, maxBuffer: 1024 * 1024 },
		);
		const combined = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n");
		return combined || "(No log output)";
	} catch (error) {
		throw formatExecError(error, runtime);
	}
}

export async function runComposeAction(
	runtime: ContainerRuntime,
	composePath: string,
	action: ComposeAction,
	service?: string,
): Promise<void> {
	const args = ["compose", "-f", composePath];
	if (action === "up") {
		args.push("up", "-d");
	} else {
		args.push(action);
	}

	if (service) {
		args.push(service);
	}

	try {
		await execFileAsync(runtime, args, { timeout: COMPOSE_ACTION_TIMEOUT_MS });
	} catch (error) {
		throw formatExecError(error, runtime);
	}
}

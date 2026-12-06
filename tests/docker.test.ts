import assert from "node:assert/strict";
import test from "node:test";
import {
	buildWebUrl,
	extractTcpPort,
	mergeStackServices,
	parseComposePsJson,
	parseComposeServices,
} from "../src/docker.ts";

test("parseComposeServices parses service lines cleanly", () => {
	const raw =
		"jellyfin\nseerr\nradarr\nsonarr\nqbittorrent\nprowlarr\nbazarr\nflaresolverr\n\n";
	assert.deepEqual(parseComposeServices(raw), [
		"jellyfin",
		"seerr",
		"radarr",
		"sonarr",
		"qbittorrent",
		"prowlarr",
		"bazarr",
		"flaresolverr",
	]);
});

test("parseComposePsJson parses NDJSON output from docker compose ps", () => {
	const ndjson = [
		JSON.stringify({
			Name: "jellyfin",
			Service: "jellyfin",
			State: "running",
			Status: "Up 2 hours",
			Image: "jellyfin/jellyfin",
			Publishers: [
				{
					URL: "0.0.0.0",
					TargetPort: 8096,
					PublishedPort: 8096,
					Protocol: "tcp",
				},
			],
		}),
		JSON.stringify({
			Name: "seerr",
			Service: "seerr",
			State: "running",
			Health: "healthy",
			Status: "Up 2 hours (healthy)",
			Image: "ghcr.io/seerr-team/seerr:latest",
			Publishers: [
				{
					URL: "0.0.0.0",
					TargetPort: 5055,
					PublishedPort: 5055,
					Protocol: "tcp",
				},
			],
		}),
	].join("\n");

	const entries = parseComposePsJson(ndjson);
	assert.equal(entries.length, 2);
	assert.equal(entries[0]?.Service, "jellyfin");
	assert.equal(entries[1]?.Health, "healthy");
});

test("parseComposePsJson parses JSON array output and empty output", () => {
	assert.deepEqual(parseComposePsJson("   \n"), []);
	const jsonArray = JSON.stringify([
		{ Name: "radarr", Service: "radarr", State: "exited" },
	]);
	const entries = parseComposePsJson(jsonArray);
	assert.equal(entries.length, 1);
	assert.equal(entries[0]?.State, "exited");
});

test("extractTcpPort prefers TCP published ports and ignores zero/unpublished", () => {
	assert.equal(extractTcpPort(null), undefined);
	assert.equal(
		extractTcpPort([
			{ TargetPort: 7359, PublishedPort: 7359, Protocol: "udp" },
			{ TargetPort: 8096, PublishedPort: 8096, Protocol: "tcp" },
		]),
		8096,
	);
	assert.equal(
		extractTcpPort([{ TargetPort: 8191, PublishedPort: 0, Protocol: "tcp" }]),
		undefined,
	);
});

test("extractTcpPort prefers the known WebUI port over earlier torrent ports like 6881", () => {
	assert.equal(
		extractTcpPort(
			[
				{ TargetPort: 6881, PublishedPort: 6881, Protocol: "tcp" },
				{ TargetPort: 6881, PublishedPort: 6881, Protocol: "udp" },
				{ TargetPort: 8080, PublishedPort: 8080, Protocol: "tcp" },
			],
			8080,
		),
		8080,
	);

	// Custom host port mapped to container WebUI port 8080
	assert.equal(
		extractTcpPort(
			[
				{ TargetPort: 6881, PublishedPort: 6881, Protocol: "tcp" },
				{ TargetPort: 8080, PublishedPort: 8888, Protocol: "tcp" },
			],
			8080,
		),
		8888,
	);
});

test("mergeStackServices preserves all 8 services including uncreated and internal ones", () => {
	const services = [
		"jellyfin",
		"seerr",
		"radarr",
		"sonarr",
		"qbittorrent",
		"prowlarr",
		"bazarr",
		"flaresolverr",
	];
	const psEntries = [
		{
			Name: "jellyfin",
			Service: "jellyfin",
			State: "running",
			Status: "Up 1 hour",
			Image: "jellyfin/jellyfin",
			Publishers: [{ TargetPort: 8096, PublishedPort: 8096, Protocol: "tcp" }],
		},
		{
			Name: "flaresolverr",
			Service: "flaresolverr",
			State: "running",
			Status: "Up 1 hour",
			Image: "ghcr.io/flaresolverr/flaresolverr:latest",
			Publishers: [{ TargetPort: 8191, PublishedPort: 0, Protocol: "tcp" }],
		},
		{
			Name: "radarr",
			Service: "radarr",
			State: "exited",
			Status: "Exited (0) 10 minutes ago",
			Image: "lscr.io/linuxserver/radarr:latest",
			Publishers: [],
		},
		{
			Name: "qbittorrent",
			Service: "qbittorrent",
			State: "running",
			Status: "Up 1 hour",
			Image: "lscr.io/linuxserver/qbittorrent:latest",
			Publishers: [
				{ TargetPort: 6881, PublishedPort: 6881, Protocol: "tcp" },
				{ TargetPort: 6881, PublishedPort: 6881, Protocol: "udp" },
				{ TargetPort: 8080, PublishedPort: 8080, Protocol: "tcp" },
			],
		},
	];

	const merged = mergeStackServices(services, psEntries, "localhost");
	assert.equal(merged.length, 8);

	const jellyfin = merged.find((s) => s.service === "jellyfin");
	assert.ok(jellyfin);
	assert.equal(jellyfin.state, "running");
	assert.equal(jellyfin.webUrl, "http://localhost:8096");
	assert.equal(jellyfin.exists, true);

	const flaresolverr = merged.find((s) => s.service === "flaresolverr");
	assert.ok(flaresolverr);
	assert.equal(flaresolverr.port, undefined);
	assert.equal(flaresolverr.webUrl, undefined);

	const radarr = merged.find((s) => s.service === "radarr");
	assert.ok(radarr);
	assert.equal(radarr.state, "exited");
	assert.equal(radarr.port, 7878);
	assert.equal(radarr.webUrl, "http://localhost:7878");

	const sonarr = merged.find((s) => s.service === "sonarr");
	assert.ok(sonarr);
	assert.equal(sonarr.state, "not-created");
	assert.equal(sonarr.exists, false);
	assert.equal(sonarr.webUrl, "http://localhost:8989");

	const qbittorrent = merged.find((s) => s.service === "qbittorrent");
	assert.ok(qbittorrent);
	assert.equal(qbittorrent.port, 8080);
	assert.equal(qbittorrent.webUrl, "http://localhost:8080");
});

test("buildWebUrl handles custom hosts and missing ports", () => {
	assert.equal(
		buildWebUrl("alagediya.local", 8096, true),
		"http://alagediya.local:8096",
	);
	assert.equal(buildWebUrl("  ", 8096, true), "http://localhost:8096");
	assert.equal(buildWebUrl("localhost", 8191, false), undefined);
	assert.equal(buildWebUrl("localhost", undefined, true), undefined);
});

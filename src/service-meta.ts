import type { ServiceMetadata } from "./types";

export const SERVICE_METADATA: Record<string, ServiceMetadata> = {
	jellyfin: {
		label: "Jellyfin",
		role: "Media Server",
		defaultPort: 8096,
		hasWebUi: true,
	},
	seerr: {
		label: "Seerr",
		role: "Media Requests",
		defaultPort: 5055,
		hasWebUi: true,
	},
	radarr: {
		label: "Radarr",
		role: "Movies",
		defaultPort: 7878,
		hasWebUi: true,
	},
	sonarr: {
		label: "Sonarr",
		role: "TV & Anime",
		defaultPort: 8989,
		hasWebUi: true,
	},
	qbittorrent: {
		label: "qBittorrent",
		role: "Torrent Client",
		defaultPort: 8080,
		hasWebUi: true,
	},
	prowlarr: {
		label: "Prowlarr",
		role: "Indexer Manager",
		defaultPort: 9696,
		hasWebUi: true,
	},
	bazarr: {
		label: "Bazarr",
		role: "Subtitles",
		defaultPort: 6767,
		hasWebUi: true,
	},
	flaresolverr: {
		label: "FlareSolverr",
		role: "Cloudflare Proxy",
		hasWebUi: false,
	},
};

export function getServiceMetadata(service: string): ServiceMetadata {
	const known = SERVICE_METADATA[service.toLowerCase()];
	if (known) {
		return known;
	}
	return {
		label: service,
		role: "Docker Service",
		hasWebUi: false,
	};
}

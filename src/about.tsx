import {
	Action,
	ActionPanel,
	Color,
	Detail,
	environment,
	Icon,
	openExtensionPreferences,
} from "@vicinae/api";
import { EXTENSION_META } from "./extension-meta";
import { SERVICE_METADATA } from "./service-meta";

function buildAboutMarkdown(): string {
	const serviceLines = Object.entries(SERVICE_METADATA).map(([key, meta]) => {
		const portInfo = meta.defaultPort
			? `:${meta.defaultPort}`
			: "Internal only";
		return `- **${meta.label}** (\`${key}\`) — ${meta.role} (${portInfo})`;
	});

	return [
		`# ${EXTENSION_META.title}`,
		"",
		EXTENSION_META.description,
		"",
		"## Features",
		"",
		"- **Dynamic Compose Discovery**: Reads all services from your `docker-compose.yml`, including stopped and uncreated containers.",
		"- **Live Status & Health Polling**: Tracks container state, uptime, and healthchecks automatically.",
		"- **Stack & Container Controls**: Start Jellyfin only, start/stop/restart the entire stack, or manage individual containers.",
		"- **Web UI & Logs**: Open service Web UIs in your browser, inspect recent logs in-app, or tail live logs in your terminal.",
		"- **Docker & Podman**: Switch container runtimes in Extension Preferences.",
		"",
		"## Built-in Services",
		"",
		...serviceLines,
		"",
		"## Repository & Links",
		"",
		`- [GitHub Repository](${EXTENSION_META.repositoryUrl})`,
		`- [Releases](${EXTENSION_META.releasesUrl})`,
		`- [Report an Issue](${EXTENSION_META.issuesUrl})`,
		`- [Documentation (README)](${EXTENSION_META.readmeUrl})`,
		`- [MIT License](${EXTENSION_META.licenseUrl})`,
		`- [Vicinae](${EXTENSION_META.vicinaeUrl})`,
	].join("\n");
}

export function AboutView() {
	const vicinaeTag = environment.vicinaeVersion?.tag?.trim();

	return (
		<Detail
			navigationTitle={`About ${EXTENSION_META.title}`}
			markdown={buildAboutMarkdown()}
			metadata={
				<Detail.Metadata>
					<Detail.Metadata.Label
						title="Extension"
						text={EXTENSION_META.title}
					/>
					<Detail.Metadata.Link
						title="Author"
						target={EXTENSION_META.authorUrl}
						text={EXTENSION_META.author}
					/>
					<Detail.Metadata.Link
						title="License"
						target={EXTENSION_META.licenseUrl}
						text={EXTENSION_META.license}
					/>
					{vicinaeTag && (
						<Detail.Metadata.Label title="Vicinae" text={vicinaeTag} />
					)}
					<Detail.Metadata.Separator />
					<Detail.Metadata.Link
						title="Repository"
						target={EXTENSION_META.repositoryUrl}
						text={EXTENSION_META.repositoryLabel}
					/>
					<Detail.Metadata.Link
						title="Releases"
						target={EXTENSION_META.releasesUrl}
						text="GitHub Releases"
					/>
					<Detail.Metadata.Link
						title="Issues"
						target={EXTENSION_META.issuesUrl}
						text="Report a Bug or Request"
					/>
					<Detail.Metadata.Link
						title="Documentation"
						target={EXTENSION_META.readmeUrl}
						text="README"
					/>
					<Detail.Metadata.Link
						title="Vicinae"
						target={EXTENSION_META.vicinaeUrl}
						text="vicinae.com"
					/>
					<Detail.Metadata.Separator />
					<Detail.Metadata.TagList title="Runtimes">
						{EXTENSION_META.runtimes.map((runtime) => (
							<Detail.Metadata.TagList.Item
								key={runtime}
								text={runtime}
								color={Color.Blue}
							/>
						))}
					</Detail.Metadata.TagList>
					<Detail.Metadata.TagList title="Categories">
						{EXTENSION_META.categories.map((category) => (
							<Detail.Metadata.TagList.Item key={category} text={category} />
						))}
					</Detail.Metadata.TagList>
				</Detail.Metadata>
			}
			actions={
				<ActionPanel>
					<ActionPanel.Section title="Repository & Links">
						<Action.OpenInBrowser
							title="Open GitHub Repository"
							icon={Icon.Github}
							url={EXTENSION_META.repositoryUrl}
						/>
						<Action.OpenInBrowser
							title="View Releases"
							icon={Icon.Tag}
							url={EXTENSION_META.releasesUrl}
						/>
						<Action.OpenInBrowser
							title="Report an Issue"
							icon={Icon.Bug}
							url={EXTENSION_META.issuesUrl}
						/>
						<Action.OpenInBrowser
							title="Open Documentation"
							icon={Icon.Book}
							url={EXTENSION_META.readmeUrl}
						/>
						<Action.OpenInBrowser
							title="Visit Vicinae"
							icon={Icon.Globe}
							url={EXTENSION_META.vicinaeUrl}
						/>
					</ActionPanel.Section>
					<ActionPanel.Section title="Extension">
						<Action.CopyToClipboard
							title="Copy Repository URL"
							content={EXTENSION_META.repositoryUrl}
						/>
						<Action.OpenInBrowser
							title="View MIT License"
							icon={Icon.CheckRosette}
							url={EXTENSION_META.licenseUrl}
						/>
						<Action
							title="Open Extension Preferences"
							icon={Icon.Cog}
							onAction={() => void openExtensionPreferences()}
						/>
					</ActionPanel.Section>
				</ActionPanel>
			}
		/>
	);
}

import { existsSync } from "node:fs";
import {
	Action,
	ActionPanel,
	Alert,
	Color,
	confirmAlert,
	getPreferenceValues,
	Icon,
	Keyboard,
	List,
	openExtensionPreferences,
	showToast,
	Toast,
} from "@vicinae/api";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AboutView } from "./about";
import { getContainerLogs, getStackStatus, runComposeAction } from "./docker";
import { EXTENSION_META } from "./extension-meta";
import type {
	ArrService,
	ComposeAction,
	ContainerHealth,
	ContainerRuntime,
	ContainerState,
} from "./types";

type StatusFilter = "all" | "running" | "stopped";

const TRANSITIONAL_POLL_INTERVAL_MS = 2_000;
const STEADY_POLL_INTERVAL_MS = 5_000;

function getStateColor(state: ContainerState, health: ContainerHealth): Color {
	if (state === "running") {
		if (health === "unhealthy") return Color.Red;
		if (health === "starting") return Color.Yellow;
		return Color.Green;
	}
	if (state === "restarting") return Color.Yellow;
	if (state === "paused" || state === "created") return Color.Orange;
	if (state === "dead") return Color.Red;
	if (state === "exited") return Color.Red;
	return Color.SecondaryText;
}

function getStateIcon(state: ContainerState, health: ContainerHealth): Icon {
	if (state === "running") {
		if (health === "unhealthy") return Icon.Warning;
		if (health === "starting") return Icon.Stopwatch;
		return Icon.CheckCircle;
	}
	if (state === "restarting") return Icon.RotateClockwise;
	if (state === "paused") return Icon.Pause;
	if (state === "exited" || state === "dead") return Icon.XMarkCircle;
	return Icon.Circle;
}

function formatStateLabel(state: ContainerState): string {
	switch (state) {
		case "running":
			return "Running";
		case "exited":
			return "Stopped";
		case "paused":
			return "Paused";
		case "restarting":
			return "Restarting";
		case "created":
			return "Created";
		case "dead":
			return "Dead";
		default:
			return "Not Created";
	}
}

function formatHealthLabel(health: ContainerHealth): string {
	switch (health) {
		case "healthy":
			return "Healthy";
		case "unhealthy":
			return "Unhealthy";
		case "starting":
			return "Starting";
		default:
			return "None";
	}
}

function getHealthColor(health: ContainerHealth): Color {
	switch (health) {
		case "healthy":
			return Color.Green;
		case "unhealthy":
			return Color.Red;
		case "starting":
			return Color.Yellow;
		default:
			return Color.SecondaryText;
	}
}

function buildDetailMarkdown(
	service: ArrService,
	logs: string | undefined,
	showLogs: boolean,
	isLoadingLogs: boolean,
): string {
	const header = `## ${service.label}\n${service.role}`;
	if (!showLogs) {
		return header;
	}
	if (!service.exists) {
		return `${header}\n\nContainer has not been created yet.`;
	}
	if (isLoadingLogs && logs === undefined) {
		return `${header}\n\n### Recent Logs\nLoading logs...`;
	}
	const safeLogs = (logs ?? "(No logs loaded)").replace(/```/g, "'''");
	return `${header}\n\n### Recent Logs\n\`\`\`\n${safeLogs}\n\`\`\``;
}

export default function ArrStackStatus() {
	const prefs = getPreferenceValues<Preferences.ArrStackStatus>();
	const runtime: ContainerRuntime =
		prefs.runtime === "podman" ? "podman" : "docker";
	const composePath = prefs.composePath?.trim() ?? "";
	const isComposeConfigured = composePath.length > 0;
	const host = prefs.host?.trim() || "localhost";
	const showLogsInDetail = prefs.showLogsInDetail ?? true;

	const [services, setServices] = useState<ArrService[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [filter, setFilter] = useState<StatusFilter>("all");
	const [isShowingDetail, setIsShowingDetail] = useState(false);
	const [selectedService, setSelectedService] = useState<string | null>(null);
	const [logsByService, setLogsByService] = useState<Record<string, string>>(
		{},
	);
	const [loadingLogsFor, setLoadingLogsFor] = useState<string | null>(null);
	const fetchSeqRef = useRef(0);
	const isPollingRef = useRef(false);

	const loadLogs = useCallback(
		async (item: ArrService, silent = false) => {
			if (!item.exists || !showLogsInDetail) {
				return;
			}
			if (!silent) {
				setLoadingLogsFor(item.service);
			}
			try {
				const output = await getContainerLogs(runtime, item.containerName, 40);
				setLogsByService((prev) => ({
					...prev,
					[item.service]: output,
				}));
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				setLogsByService((prev) => ({
					...prev,
					[item.service]: `Failed to fetch logs: ${message}`,
				}));
			} finally {
				if (!silent) {
					setLoadingLogsFor((current) =>
						current === item.service ? null : current,
					);
				}
			}
		},
		[runtime, showLogsInDetail],
	);

	const refresh = useCallback(
		async (options?: { clearLogsCache?: boolean; silent?: boolean }) => {
			const { clearLogsCache = false, silent = false } = options ?? {};
			if (!isComposeConfigured) {
				setServices([]);
				setError(null);
				setIsLoading(false);
				return;
			}
			if (!existsSync(composePath)) {
				setServices([]);
				setError(
					`Docker Compose file not found at "${composePath}". Update the path in Extension Preferences.`,
				);
				setIsLoading(false);
				return;
			}
			if (silent && isPollingRef.current) {
				return;
			}
			const seq = ++fetchSeqRef.current;
			isPollingRef.current = true;
			if (!silent) {
				setIsLoading(true);
				setError(null);
			}
			if (clearLogsCache) {
				setLogsByService({});
			}
			try {
				const items = await getStackStatus(runtime, composePath, host);
				if (fetchSeqRef.current !== seq) return;
				setError(null);
				setServices(items);
			} catch (err) {
				if (fetchSeqRef.current !== seq) return;
				if (!silent) {
					setError(err instanceof Error ? err.message : String(err));
					setServices([]);
				}
			} finally {
				if (fetchSeqRef.current === seq) {
					isPollingRef.current = false;
					if (!silent) {
						setIsLoading(false);
					}
				}
			}
		},
		[runtime, composePath, isComposeConfigured, host],
	);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const hasTransitionalService = useMemo(
		() =>
			services.some(
				(item) => item.health === "starting" || item.state === "restarting",
			),
		[services],
	);

	useEffect(() => {
		if (!isComposeConfigured) {
			return;
		}
		const intervalMs = hasTransitionalService
			? TRANSITIONAL_POLL_INTERVAL_MS
			: STEADY_POLL_INTERVAL_MS;

		const timer = setInterval(() => {
			void refresh({ silent: true });
		}, intervalMs);

		return () => clearInterval(timer);
	}, [isComposeConfigured, hasTransitionalService, refresh]);

	useEffect(() => {
		if (!isShowingDetail || !showLogsInDetail || !selectedService) {
			return;
		}
		const target = services.find((item) => item.service === selectedService);
		if (!target || !target.exists) {
			return;
		}
		if (logsByService[target.service] === undefined) {
			void loadLogs(target);
		}
	}, [
		isShowingDetail,
		showLogsInDetail,
		selectedService,
		services,
		logsByService,
		loadLogs,
	]);

	const handleComposeAction = useCallback(
		async (
			action: ComposeAction,
			options: {
				service?: string;
				label: string;
				confirmTitle?: string;
				confirmMessage?: string;
			},
		) => {
			if (!isComposeConfigured || !existsSync(composePath)) {
				await showToast({
					style: Toast.Style.Failure,
					title: "Docker Compose file not configured",
					message:
						"Set a valid docker-compose.yml path in Extension Preferences.",
				});
				await openExtensionPreferences();
				return;
			}

			if (options.confirmTitle) {
				const confirmed = await confirmAlert({
					title: options.confirmTitle,
					message: options.confirmMessage,
					primaryAction: {
						title: options.label,
						style: Alert.ActionStyle.Destructive,
					},
				});
				if (!confirmed) {
					return;
				}
			}

			const toast = await showToast({
				style: Toast.Style.Animated,
				title: `${options.label}...`,
			});

			try {
				await runComposeAction(runtime, composePath, action, options.service);
				toast.style = Toast.Style.Success;
				toast.title = `${options.label} completed`;
				await toast.update();
				await refresh({ clearLogsCache: true });
			} catch (err) {
				toast.style = Toast.Style.Failure;
				toast.title = `${options.label} failed`;
				toast.message = err instanceof Error ? err.message : String(err);
				await toast.update();
			}
		},
		[runtime, composePath, isComposeConfigured, refresh],
	);

	const filteredServices = useMemo(() => {
		if (filter === "running") {
			return services.filter((item) => item.state === "running");
		}
		if (filter === "stopped") {
			return services.filter((item) => item.state !== "running");
		}
		return services;
	}, [services, filter]);

	const runningCount = useMemo(
		() => services.filter((item) => item.state === "running").length,
		[services],
	);

	const stackControlActions = (
		<ActionPanel.Section title="Stack Controls">
			<Action
				title="Start Jellyfin Only"
				icon={Icon.FilmStrip}
				shortcut={{ modifiers: ["cmd", "shift"], key: "j" }}
				onAction={() =>
					void handleComposeAction("up", {
						service: "jellyfin",
						label: "Start Jellyfin Only",
					})
				}
			/>
			<Action
				title="Start Entire Stack"
				icon={Icon.PlayFilled}
				shortcut={{ modifiers: ["cmd", "shift"], key: "a" }}
				onAction={() =>
					void handleComposeAction("up", {
						label: "Start Entire Stack",
					})
				}
			/>
			<Action
				title="Stop Entire Stack"
				icon={Icon.StopFilled}
				style={Action.Style.Destructive}
				shortcut={{ modifiers: ["cmd", "shift"], key: "s" }}
				onAction={() =>
					void handleComposeAction("stop", {
						label: "Stop Entire Stack",
						confirmTitle: "Stop the entire ARR stack?",
						confirmMessage:
							"This will stop all running containers defined in docker-compose.yml.",
					})
				}
			/>
			<Action
				title="Restart Entire Stack"
				icon={Icon.RotateClockwise}
				onAction={() =>
					void handleComposeAction("restart", {
						label: "Restart Entire Stack",
					})
				}
			/>
		</ActionPanel.Section>
	);

	const aboutSectionActions = (
		<ActionPanel.Section title="About">
			<Action.Push
				title="About ARRStack"
				icon={Icon.Info}
				shortcut={{ modifiers: ["cmd"], key: "i" }}
				target={<AboutView />}
			/>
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
		</ActionPanel.Section>
	);

	return (
		<List
			isLoading={isLoading}
			isShowingDetail={isShowingDetail}
			navigationTitle={
				services.length > 0
					? `ARR Stack (${runningCount}/${services.length} running)`
					: "ARR Stack Status"
			}
			searchBarPlaceholder="Filter ARR stack containers..."
			onSelectionChange={(id) => setSelectedService(id)}
			searchBarAccessory={
				<List.Dropdown
					tooltip="Filter by container status"
					value={filter}
					onChange={(val) => setFilter(val as StatusFilter)}
				>
					<List.Dropdown.Item
						title={`All Services (${services.length})`}
						value="all"
					/>
					<List.Dropdown.Item
						title={`Running (${runningCount})`}
						value="running"
					/>
					<List.Dropdown.Item
						title={`Stopped (${services.length - runningCount})`}
						value="stopped"
					/>
				</List.Dropdown>
			}
			actions={
				<ActionPanel>
					{stackControlActions}
					<ActionPanel.Section title="Extension">
						<Action
							title="Refresh Status"
							icon={Icon.ArrowClockwise}
							shortcut={Keyboard.Shortcut.Common.Refresh}
							onAction={() => void refresh({ clearLogsCache: true })}
						/>
						<Action
							title="Open Extension Preferences"
							icon={Icon.Cog}
							onAction={() => void openExtensionPreferences()}
						/>
					</ActionPanel.Section>
					{aboutSectionActions}
				</ActionPanel>
			}
		>
			{!isComposeConfigured ? (
				<List.EmptyView
					title="Set Your Docker Compose Path"
					description="Select your ARR stack docker-compose.yml file in Extension Preferences to view and control your containers."
					icon={Icon.Cog}
					actions={
						<ActionPanel>
							<Action
								title="Open Extension Preferences"
								icon={Icon.Cog}
								onAction={() => void openExtensionPreferences()}
							/>
							{aboutSectionActions}
						</ActionPanel>
					}
				/>
			) : error ? (
				<List.EmptyView
					title="Unable to Read ARR Stack"
					description={error}
					icon={Icon.Warning}
					actions={
						<ActionPanel>
							<Action
								title="Open Extension Preferences"
								icon={Icon.Cog}
								onAction={() => void openExtensionPreferences()}
							/>
							<Action
								title="Retry"
								icon={Icon.ArrowClockwise}
								onAction={() => void refresh({ clearLogsCache: true })}
							/>
							{stackControlActions}
							{aboutSectionActions}
						</ActionPanel>
					}
				/>
			) : filteredServices.length === 0 && !isLoading ? (
				<List.EmptyView
					title="No Matching Containers"
					description="Try clearing the search query or changing the status filter."
					icon={Icon.Docker}
					actions={
						<ActionPanel>
							{stackControlActions}
							<Action
								title="Refresh Status"
								icon={Icon.ArrowClockwise}
								shortcut={Keyboard.Shortcut.Common.Refresh}
								onAction={() => void refresh({ clearLogsCache: true })}
							/>
							{aboutSectionActions}
						</ActionPanel>
					}
				/>
			) : (
				<List.Section
					title="Containers"
					subtitle={`${runningCount} of ${services.length} running`}
				>
					{filteredServices.map((item) => {
						const stateColor = getStateColor(item.state, item.health);
						const stateIcon = getStateIcon(item.state, item.health);
						const stateLabel = formatStateLabel(item.state);
						const isRunning = item.state === "running";
						const subtitleParts = [item.role];
						if (item.port) {
							subtitleParts.push(`:${item.port}`);
						}

						const accessories: List.Item.Accessory[] = [];
						if (item.health !== "none") {
							accessories.push({
								tag: {
									value: formatHealthLabel(item.health),
									color: getHealthColor(item.health),
								},
							});
						}
						accessories.push({
							tag: {
								value: stateLabel,
								color: stateColor,
							},
							tooltip: item.statusText,
						});
						if (!isShowingDetail) {
							accessories.push({
								text: item.statusText,
							});
						}

						return (
							<List.Item
								key={item.service}
								id={item.service}
								title={item.label}
								subtitle={subtitleParts.join(" • ")}
								icon={{
									value: { source: stateIcon, tintColor: stateColor },
									tooltip: item.statusText,
								}}
								keywords={[
									item.service,
									item.containerName,
									item.role,
									item.state,
									item.port ? String(item.port) : "",
								]}
								active={isRunning}
								accessories={accessories}
								detail={
									<List.Item.Detail
										isLoading={loadingLogsFor === item.service}
										markdown={buildDetailMarkdown(
											item,
											logsByService[item.service],
											showLogsInDetail,
											loadingLogsFor === item.service,
										)}
										metadata={
											<List.Item.Detail.Metadata>
												<List.Item.Detail.Metadata.Label
													title="State"
													text={{ value: stateLabel, color: stateColor }}
												/>
												{item.health !== "none" && (
													<List.Item.Detail.Metadata.Label
														title="Health"
														text={{
															value: formatHealthLabel(item.health),
															color: getHealthColor(item.health),
														}}
													/>
												)}
												<List.Item.Detail.Metadata.Label
													title="Status"
													text={item.statusText}
												/>
												<List.Item.Detail.Metadata.Separator />
												<List.Item.Detail.Metadata.Label
													title="Container"
													text={item.containerName}
												/>
												<List.Item.Detail.Metadata.Label
													title="Image"
													text={item.image}
												/>
												<List.Item.Detail.Metadata.Label
													title="Port"
													text={
														item.port ? `${item.port}/tcp` : "Internal only"
													}
												/>
												{item.webUrl && (
													<List.Item.Detail.Metadata.Link
														title="Web UI"
														target={item.webUrl}
														text={item.webUrl}
													/>
												)}
											</List.Item.Detail.Metadata>
										}
									/>
								}
								actions={
									<ActionPanel>
										<ActionPanel.Section title={item.label}>
											{isRunning && item.webUrl && (
												<Action.OpenInBrowser
													title="Open Web UI"
													icon={Icon.Globe}
													url={item.webUrl}
												/>
											)}
											{!isRunning && (
												<Action
													title={`Start ${item.label}`}
													icon={Icon.Play}
													onAction={() =>
														void handleComposeAction(
															item.exists ? "start" : "up",
															{
																service: item.service,
																label: `Start ${item.label}`,
															},
														)
													}
												/>
											)}
											{!isRunning && item.webUrl && (
												<Action.OpenInBrowser
													title="Open Web UI"
													icon={Icon.Globe}
													url={item.webUrl}
												/>
											)}
											{item.exists && (
												<Action
													title={`Restart ${item.label}`}
													icon={Icon.RotateClockwise}
													shortcut={{ modifiers: ["cmd", "shift"], key: "r" }}
													onAction={() =>
														void handleComposeAction("restart", {
															service: item.service,
															label: `Restart ${item.label}`,
														})
													}
												/>
											)}
											{(isRunning ||
												item.state === "restarting" ||
												item.state === "paused") && (
												<Action
													title={`Stop ${item.label}`}
													icon={Icon.Stop}
													style={Action.Style.Destructive}
													onAction={() =>
														void handleComposeAction("stop", {
															service: item.service,
															label: `Stop ${item.label}`,
															confirmTitle: `Stop ${item.label}?`,
															confirmMessage: `Container "${item.containerName}" will be stopped.`,
														})
													}
												/>
											)}
											<Action
												title={
													isShowingDetail ? "Hide Details" : "Show Details"
												}
												icon={isShowingDetail ? Icon.EyeDisabled : Icon.Eye}
												shortcut={{ modifiers: ["cmd"], key: "d" }}
												onAction={() => setIsShowingDetail((prev) => !prev)}
											/>
											{item.exists && (
												<Action.RunInTerminal
													title="Tail Live Logs in Terminal"
													icon={Icon.Terminal}
													shortcut={{ modifiers: ["cmd"], key: "l" }}
													args={[
														runtime,
														"logs",
														"-f",
														"--tail",
														"100",
														item.containerName,
													]}
												/>
											)}
										</ActionPanel.Section>

										{stackControlActions}

										<ActionPanel.Section title="Utilities">
											<Action
												title="Refresh Status"
												icon={Icon.ArrowClockwise}
												shortcut={Keyboard.Shortcut.Common.Refresh}
												onAction={() => void refresh({ clearLogsCache: true })}
											/>
											{item.webUrl && (
												<Action.CopyToClipboard
													title="Copy Web UI URL"
													content={item.webUrl}
												/>
											)}
											<Action.CopyToClipboard
												title="Copy Container Name"
												content={item.containerName}
											/>
											<Action
												title="Open Extension Preferences"
												icon={Icon.Cog}
												onAction={() => void openExtensionPreferences()}
											/>
										</ActionPanel.Section>
										{aboutSectionActions}
									</ActionPanel>
								}
							/>
						);
					})}
				</List.Section>
			)}
		</List>
	);
}

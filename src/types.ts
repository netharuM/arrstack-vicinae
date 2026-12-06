export type ContainerRuntime = "docker" | "podman";

export type ContainerState =
	| "running"
	| "exited"
	| "paused"
	| "restarting"
	| "created"
	| "dead"
	| "not-created";

export type ContainerHealth = "healthy" | "unhealthy" | "starting" | "none";

export type ComposeAction = "start" | "stop" | "restart" | "up";

export interface ComposePublisher {
	URL?: string;
	TargetPort?: number;
	PublishedPort?: number;
	Protocol?: string;
}

export interface ComposePsEntry {
	ID?: string;
	Name?: string;
	Image?: string;
	Service?: string;
	State?: string;
	Status?: string;
	Health?: string;
	Publishers?: ComposePublisher[] | null;
}

export interface ServiceMetadata {
	label: string;
	role: string;
	defaultPort?: number;
	hasWebUi: boolean;
}

export interface ArrService {
	service: string;
	containerName: string;
	label: string;
	role: string;
	image: string;
	state: ContainerState;
	health: ContainerHealth;
	statusText: string;
	port?: number;
	webUrl?: string;
	exists: boolean;
}

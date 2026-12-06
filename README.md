<p align="center">
  <img src="assets/extension_icon.png" alt="ARRStack Extension Icon" width="112" />
</p>

# ARRStack — Vicinae Extension

A [Vicinae](https://vicinae.com) extension to monitor and control your local **ARR media stack** directly from your launcher using your `docker-compose.yml`.

## Features

-   **Dynamic Compose Discovery**: Automatically reads all services defined in your `docker-compose.yml` (even stopped or not-yet-created containers).
-   **Live Status & Healthcheck Polling**: Shows running state, uptime, and Docker healthcheck status (`starting`, `healthy`, `unhealthy`) with automatic silent polling (`2s` while containers are transitioning, `5s` steady-state).
-   **One-Click Stack Controls**:
    -   **Start Jellyfin Only** (`compose up -d jellyfin`) — spin up just your media server without starting the rest of the stack.
    -   **Start Entire Stack** (`compose up -d`) — bring up all services.
    -   **Stop Entire Stack** (`compose stop`) — stop all running stack containers (with confirmation prompt).
    -   **Restart Entire Stack** (`compose restart`).
-   **Per-Container Actions**:
    -   **Open Web UI** in your browser for services with exposed HTTP ports (plus **Copy Web UI URL** and **Copy Container Name**).
    -   **Start**, **Restart**, and **Stop** individual containers (with confirmation before stopping).
    -   **Tail Live Logs in Terminal** (`docker logs -f --tail 100 <container>`).
    -   **Detail Panel** with container metadata (state, health, image, published port, Web UI link) and the last 40 log lines.
    -   **Filter Dropdown** for `All Services`, `Running`, and `Stopped`.
-   **Docker & Podman Support**: Switch between `docker` (default) and `podman` in extension preferences.

## Built-in Service Metadata

The extension recognizes common ARR stack services out of the box and automatically discovers any additional services in your Compose file:

| Service        | Role             | Default Port  |
| -------------- | ---------------- | ------------- |
| `jellyfin`     | Media Server     | `8096`        |
| `seerr`        | Media Requests   | `5055`        |
| `radarr`       | Movies           | `7878`        |
| `sonarr`       | TV & Anime       | `8989`        |
| `qbittorrent`  | Torrent Client   | `8080`        |
| `prowlarr`     | Indexer Manager  | `9696`        |
| `bazarr`       | Subtitles        | `6767`        |
| `flaresolverr` | Cloudflare Proxy | Internal only |

## Prerequisites

-   [Vicinae](https://docs.vicinae.com/) installed and running
-   **Docker** (with Docker Compose v2, `docker compose`) or **Podman** (with `podman compose`)
-   **Node.js** (v20+ recommended) and `npm` _(only required if building from source)_

## Installation & Setup

### Option 1: Install from GitHub Releases (Recommended)

1. Download `arrstack-vicinae-extension.zip` from the [GitHub Releases](https://github.com/netharuM/arrstack-vicinae/releases) page.
2. Extract the bundle into your Vicinae extensions directory under `arrstack`:

    - **Linux / macOS**:

        ```bash
        unzip arrstack-vicinae-extension.zip -d /tmp/arrstack-release
        mkdir -p "${XDG_DATA_HOME:-$HOME/.local/share}/vicinae/extensions/arrstack"
        cp -r /tmp/arrstack-release/release-bundle/* "${XDG_DATA_HOME:-$HOME/.local/share}/vicinae/extensions/arrstack/"
        rm -rf /tmp/arrstack-release
        ```

    - **Windows**: Extract `arrstack-vicinae-extension.zip` and copy the contents of `release-bundle` into `%LOCALAPPDATA%\vicinae\data\extensions\arrstack\`.

3. Restart Vicinae if it does not pick up the extension automatically, then proceed to [First Launch Setup](#first-launch-setup).

### Option 2: Build from Source

1. Clone the repository and install dependencies:

    ```bash
    git clone https://github.com/netharuM/arrstack-vicinae.git
    cd arrstack-vicinae
    npm install
    ```

2. Build and install the extension into Vicinae (or run in dev mode):

    ```bash
    npm run build
    ```

    Or for live development with hot reload:

    ```bash
    npm run dev
    ```

### First Launch Setup

-   Open Vicinae and run **Arr Stack Status**.
-   On first launch (since **Docker Compose File** is required), Vicinae prompts you to select your `docker-compose.yml` file. You can also configure settings anytime via Extension Preferences (`Ctrl+,` / `Cmd+,`).

## Preferences

| Preference              | Type                  | Default     | Description                                     |
| ----------------------- | --------------------- | ----------- | ----------------------------------------------- |
| **Docker Compose File** | File _(required)_     | —           | Path to your ARR stack `docker-compose.yml`     |
| **Container Runtime**   | Dropdown _(required)_ | `docker`    | CLI binary (`docker` or `podman`)               |
| **Web UI Host**         | Text                  | `localhost` | Hostname used for **Open Web UI** links         |
| **Detail Logs**         | Checkbox              | `true`      | Fetch the last 40 log lines in the detail panel |

## Keyboard Shortcuts

_(On Linux/Windows, `Cmd` maps to `Ctrl`.)_

| Shortcut                          | Action                                         |
| --------------------------------- | ---------------------------------------------- |
| `Cmd + D`                         | Toggle container detail panel                  |
| `Cmd + L`                         | Tail live logs in terminal                     |
| `Cmd + Shift + R`                 | Restart selected container                     |
| `Cmd + Shift + J`                 | Start Jellyfin only (`compose up -d jellyfin`) |
| `Cmd + Shift + A`                 | Start entire stack (`compose up -d`)           |
| `Cmd + Shift + S`                 | Stop entire stack (`compose stop`)             |
| Standard Refresh (`Cmd/Ctrl + R`) | Refresh container status and logs              |

## Development & Verification

```bash
npm run format   # Format source and tests with Biome
npm run lint     # Validate Vicinae extension manifest (vici lint)
npm test         # Run unit tests for compose parsing and merging
npm run build    # Typecheck and build extension bundle for Vicinae
```

## License

[MIT](LICENSE)

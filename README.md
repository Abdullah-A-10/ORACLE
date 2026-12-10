---
title: ORACLE 3D
emoji: "\U0001F680"
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# ORACLE 3D

**A real-world emergency routing and 3D traffic intelligence platform for Islamabad.**

ORACLE 3D combines a native C++ routing engine, a FastAPI backend, and an interactive React + MapLibre frontend. It uses real OpenStreetMap road geometry to calculate routes, visualize search algorithms, simulate emergency response vehicles, and compare live or simulated traffic conditions.

## Live Demo

**Open ORACLE 3D:** [oracle-3d.onrender.com](https://oracle-3d.onrender.com)

## Highlights

- Real Islamabad road network: 65,680 nodes and 159,543 edges
- Native C++17 algorithms: A*, Dijkstra, BFS, and DFS
- Distance and estimated-time routing modes
- Real exploration traces for step-by-step algorithm visualization
- 3D city environment with building geometry and terrain
- Emergency dispatch ranking and vehicle-follow camera
- Google traffic integration with secure server-side API-key handling
- Automatic simulated traffic fallback
- Single-container Docker deployment

## System Overview

```text
OpenStreetMap
      |
      v
Python data pipeline -> Binary road graph -> C++17 routing engine
                                                   |
                                                   v
                                            ctypes bridge
                                                   |
                                                   v
                                          FastAPI REST API
                                                   |
                                                   v
                              React + MapLibre 3D interface
```

### Core Components

| Component | Technology | Responsibility |
| --- | --- | --- |
| Routing engine | C++17 | Graph storage, spatial snapping, and pathfinding |
| Data pipeline | Python, OSMnx, NetworkX | Downloading, processing, and exporting the road network |
| Backend | FastAPI, NumPy, `ctypes` | Native-engine integration and REST endpoints |
| Frontend | React 19, Vite, MapLibre GL | Interactive 3D map and operations dashboard |
| Deployment | Docker | Builds the engine and frontend, then runs the complete app |

## Interface Modes

### Explore

- Navigate a 3D view of Islamabad
- Inspect buildings and landmarks
- Switch between orbit, chase, and fly-camera controls
- Toggle day and night rendering

### Route

- Search or select origin and destination points
- Snap coordinates to the nearest road network node
- Optimize by shortest distance or estimated travel time
- Compare Dijkstra, A*, BFS, and DFS
- Display route geometry and benchmark metrics

### Algorithms

- Replay the actual C++ search trace
- Inspect discovered frontier nodes and expanded nodes
- Play, pause, step, scrub, and adjust playback speed
- Compare each algorithm's explored-node count and execution time

### Simulation

- Run sedan, SUV, taxi, bus, truck, and motorcycle models
- Adjust global and individual vehicle playback speed
- Use vehicle-follow, orbit, or manual camera modes
- Monitor live route and vehicle status information

### Dispatch

- Rank available response units by estimated travel time
- Use live Google traffic when configured
- Fall back to engine-generated estimated routes when traffic data is unavailable

## Technology

- **Frontend:** React 19, Vite 8, MapLibre GL 6
- **Backend:** Python 3.12, FastAPI, Uvicorn, NumPy
- **Engine:** C++17
- **Data:** OpenStreetMap, OSMnx, NetworkX
- **Traffic:** Google Routes API and Google Map Tiles
- **Deployment:** Docker

## Quick Start

### Prerequisites

- Python 3.10 or newer
- Node.js 20 or newer
- A C++17 compiler
- On Windows, `g++` available through MinGW or MSYS2

### 1. Prepare the road graph

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt

python backend/data_processing/download_islamabad.py
python backend/data_processing/export_binary.py
python backend/data_processing/export_geometry.py
```

The processed graph is written to `data/processed/`.

### 2. Build the native engine

#### Windows

```powershell
cd engine
g++ -std=c++17 -O3 -shared -fPIC src/Graph.cpp src/Algorithms.cpp src/SpatialIndex.cpp src/capi.cpp -o oracle_engine.dll
cd ..
```

#### Linux or macOS

```bash
cd engine
g++ -std=c++17 -O3 -shared -fPIC src/Graph.cpp src/Algorithms.cpp src/SpatialIndex.cpp src/capi.cpp -o liboracle_engine.so
cd ..
```

Rebuild the engine after changing C++ sources or when adding algorithm tracing support.

### 3. Start the backend

```powershell
python -m pip install -r backend/requirements-api.txt
uvicorn backend.api.main:app --host 0.0.0.0 --port 8000 --reload
```

The API will be available at `http://localhost:8000`, with interactive documentation at `http://localhost:8000/docs`.

### 4. Start the frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Vite will print the local frontend URL, normally `http://localhost:5173`.

## Docker Deployment

The Docker image builds the frontend and native engine, then serves the complete application through FastAPI.

```bash
docker build -t oracle-3d .
docker run --rm -p 7860:7860 oracle-3d
```

Open `http://localhost:7860`.

The container listens on port `7860` by default. Override it with the `PORT` environment variable if required.

## Google Traffic Integration

Live traffic is optional. ORACLE 3D remains fully usable with simulated traffic.

1. Copy `.env.example` to `.env`.
2. Enable Google Routes API and, optionally, Map Tiles API.
3. Add a restricted API key:

```env
GOOGLE_MAPS_API_KEY=your_api_key
TRAFFIC_CACHE_TTL=180
TRAFFIC_TILE_TTL=120
```

The key is read only by the backend. It is never sent to or exposed by the frontend.

When no key is configured:

- The traffic provider reports `simulated`
- Corridor congestion is generated from a rush-hour model
- Route fallback uses the native C++ engine

Corridor definitions can be edited in `backend/api/corridors.json`.

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health and loaded node count |
| `GET` | `/route` | Calculate a route with a selected algorithm and mode |
| `GET` | `/compare` | Benchmark multiple algorithms for the same trip |
| `GET` | `/explore` | Return route geometry and the C++ exploration trace |
| `GET` | `/traffic/status` | Report live or simulated traffic status |
| `GET` | `/traffic/corridors` | Return monitored corridor congestion |
| `GET` | `/traffic/route` | Get a traffic-aware route and ETA |
| `POST` | `/traffic/eta` | Rank multiple origins against one incident |
| `GET` | `/traffic/tiles/{z}/{x}/{y}.png` | Proxied Google traffic map tile |

Example route request:

```text
GET /route?from_lat=33.7215&from_lon=73.0433&to_lat=33.6844&to_lon=73.0479&algo=astar&mode=time
```

Available algorithms:

- `astar`
- `dijkstra`
- `bfs`
- `dfs`

Available routing modes:

- `time`
- `distance`

## Controls

| Input | Action |
| --- | --- |
| Drag | Pan |
| Right-drag | Orbit |
| Mouse wheel | Zoom |
| `W`, `A`, `S`, `D` | Move the camera |
| `Q`, `E` | Rotate the camera |
| `R`, `F` | Adjust camera tilt |
| `Z`, `X` | Adjust camera zoom |
| `1`-`8` | Move to saved landmarks |
| `O` | Toggle cinematic orbit |
| `C` | Toggle chase camera |
| `Space` | Play or pause simulation or trace |
| `T` | Switch day and night |
| `H` | Hide the HUD |
| `?` | Display controls |

## Benchmark Snapshot

The benchmark below demonstrates a representative route through the processed Islamabad network. Exact runtime values vary with hardware and build configuration.

| Algorithm | Nodes Explored | Execution Time | Result |
| --- | ---: | ---: | --- |
| A* | 6,179 | 9.9 ms | Shortest path |
| Dijkstra | 21,097 | 19.9 ms | Shortest path |
| BFS | — | — | Path search without travel-cost weighting |
| DFS | 53,410 | 13.4 ms | Non-optimal path; approximately 474 km detour |

Additional benchmark data and validation scripts are available in `tests/`:

- `test_engine_dll.py`
- `validate_astar.py`
- `validate_dijkstra.py`
- `analyze_benchmark.py`

## Project Structure

```text
.
├── backend/
│   ├── api/                 # FastAPI app, engine bridge, and traffic providers
│   └── data_processing/     # OSM download and binary/export utilities
├── data/
│   └── processed/           # Generated graph and geometry files
├── engine/
│   ├── include/             # C++ graph, algorithm, and spatial-index headers
│   └── src/                 # Native engine and C API
├── frontend/
│   └── src/                 # React interface, 3D scene, and map components
├── tests/                   # Engine validation and benchmark utilities
├── Dockerfile               # Combined frontend, backend, and engine build
└── render.yaml              # Example cloud deployment configuration
```

## Development Notes

- Run `npm run build` in `frontend/` to verify a production frontend build.
- Run `npm run lint` in `frontend/` to check frontend source.
- Rebuild the C++ shared library before testing algorithm tracing.
- Keep processed graph files in `data/processed/` for the backend and Docker build.
- Never commit a real Google Maps API key.

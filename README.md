# 🚀 ORACLE 

**Real-World Emergency Routing & 3D Traffic Intelligence for Islamabad.**

<div align="center">

<img src="assets/banner.jpg" alt="ORACLE: 65,680 nodes and 159,543 edges, C++17 routing engine, emergency dispatch and ETA ranking, live traffic intelligence, interactive 3D city and terrain" width="900">

</div>

ORACLE 3D is an intelligent urban routing platform combining a high-performance **C++ routing engine**, **FastAPI backend**, and **interactive React + MapLibre 3D interface** to model real-world road networks, visualize pathfinding algorithms, simulate emergency response vehicles, and analyze traffic conditions.

## 🌐 **[🚀 Experience ORACLE 3D — Launch Live Demo →](https://oracle-3d.onrender.com)**

## ✨ Key Features

- 🗺️ **Real-World Road Network:** 65,680 nodes and 159,543 edges derived from OpenStreetMap.
- ⚡ **High-Performance Routing:** Native C++17 implementations of A*, Dijkstra, BFS, and DFS.
- 📍 **Route Optimization:** Shortest-distance and estimated-travel-time routing.
- 🔍 **Algorithm Visualization:** Interactive playback of actual search traces and explored nodes.
- 🏙️ **3D Urban Environment:** Interactive city geometry, buildings, terrain, and cinematic camera controls.
- 🚑 **Emergency Dispatch:** Response-unit ranking based on estimated arrival times.
- 🚦 **Traffic Intelligence:** Google traffic integration with simulated-traffic fallback.
- 🚗 **Vehicle Simulation:** Animated vehicles with route-following and camera controls.

## 🏗️ Architecture

```text
        🗺️ OpenStreetMap Data
                 |
                 v
        🐍 Python Data Pipeline
                 |
                 v
          Binary Road Graph
                 |
                 v
        ⚙️ Native C++17 Engine
                 |
                 v
            ctypes Bridge
                 |
                 v
           🚀 FastAPI Backend
                 |
                 v
       ⚛️ React + MapLibre Frontend
                 |
                 v
        🌆 Interactive 3D Platform
```

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| 🎨 Frontend | React 19, Vite 8, MapLibre GL 6 |
| 🔌 Backend | Python 3.12, FastAPI, Uvicorn, NumPy |
| ⚙️ Routing Engine | C++17, ctypes |
| 📊 Data Processing | OSMnx, NetworkX |
| 🗺️ Mapping Data | OpenStreetMap |
| 🚦 Traffic | Google Routes API, Google Map Tiles |
| 🐳 Deployment | Docker |

## 🌐 Platform Modules

### 🏙️ 01 — Explore
Navigate an interactive 3D representation of Islamabad, inspect buildings and landmarks, and switch between orbit, chase, and fly-camera modes. Includes day/night rendering.

### 📍 02 — Route
Select origin and destination points, snap coordinates to the road network, calculate optimized routes, and compare pathfinding algorithms using distance or estimated travel time.

### 🔬 03 — Algorithms
Visualize actual C++ search execution through interactive trace playback. Explore discovered nodes, expanded nodes, frontier progression, and algorithm performance with play, pause, step, and playback-speed controls.

### 🚘 04 — Simulation
Simulate sedans, SUVs, taxis, buses, trucks, and motorcycles. Control vehicle speed, follow individual vehicles, and monitor their routes and status.

### 🚨 05 — Emergency Dispatch
Rank available response units according to estimated travel time. Integrate Google traffic data when configured, with automatic fallback to simulated congestion and native-engine routing.

## ⚙️ Routing Engine

ORACLE 3D implements four fundamental graph-search algorithms in native C++17:

| Algorithm | Approach |
|---|---|
| A* | Heuristic-guided shortest-path search |
| Dijkstra | Optimal weighted shortest-path search |
| BFS | Unweighted breadth-first exploration |
| DFS | Depth-first graph exploration |

**Optimization Modes:**

- 📏 **Distance:** Minimize total route distance.
- ⏱️ **Time:** Minimize estimated travel time using road-class speed profiles.

The Python backend communicates with the compiled C++ engine through a `ctypes` interface, combining native execution performance with a flexible REST API.

## 📈 Benchmark Snapshot

Representative performance measurements from the processed Islamabad road network:

| Algorithm | Nodes Explored | Execution Time |
|---|---:|---:|
| A* | 6,179 | 9.9 ms |
| Dijkstra | 21,097 | 19.9 ms |
| BFS | 18,500 | 12.5 ms |
| DFS | 53,410 | 13.4 ms |

*Results vary with route selection, hardware, and build configuration. DFS does not guarantee an optimal route.*

📂 Additional validation and benchmarking utilities are available in `tests/`.

## 🚀 Quick Start

### 📋 Requirements

- Python 3.10+
- Node.js 20+
- C++17 compiler
- Docker (optional)

### 1️⃣ Install Backend Dependencies

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1

python -m pip install -r backend/requirements.txt
python -m pip install -r backend/requirements-api.txt
```

### 2️⃣ Generate Road Network Data

```powershell
python backend/data_processing/download_islamabad.py
python backend/data_processing/export_binary.py
python backend/data_processing/export_geometry.py
```

### 3️⃣ Build the Native Engine

**Windows:**

```powershell
cd engine
g++ -std=c++17 -O3 -shared src/Graph.cpp src/Algorithms.cpp src/SpatialIndex.cpp src/capi.cpp -o oracle_engine.dll
cd ..
```

**Linux:**

```bash
cd engine
g++ -std=c++17 -O3 -shared -fPIC src/Graph.cpp src/Algorithms.cpp src/SpatialIndex.cpp src/capi.cpp -o liboracle_engine.so
cd ..
```

### 4️⃣ Start the Backend

```powershell
uvicorn backend.api.main:app --host 0.0.0.0 --port 8000 --reload
```

📖 API documentation: `http://localhost:8000/docs`

### 5️⃣ Start the Frontend

```powershell
cd frontend
npm install
npm run dev
```

🌐 Frontend: `http://localhost:5173`

## 🐳 Docker Deployment

Build and run the complete application in a single container:

```bash
docker build -t oracle-3d .
docker run --rm -p 7860:7860 oracle-3d
```

Access: `http://localhost:7860`

## 🚦 Google Traffic Configuration

Live traffic integration is optional. Without an API key, the platform automatically uses simulated traffic conditions.

Create a `.env` file:

```env
GOOGLE_MAPS_API_KEY=your_api_key
TRAFFIC_CACHE_TTL=180
TRAFFIC_TILE_TTL=120
```

Enable the required Google APIs and configure appropriate key restrictions.

🔒 **Security:** The API key remains server-side and is never exposed to the frontend.

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Service health and graph status |
| GET | `/route` | Calculate an optimized route |
| GET | `/compare` | Compare routing algorithms |
| GET | `/explore` | Retrieve route geometry and search traces |
| GET | `/traffic/status` | Traffic provider status |
| GET | `/traffic/corridors` | Monitored road congestion |
| GET | `/traffic/route` | Traffic-aware routing and ETA |
| POST | `/traffic/eta` | Rank emergency response units |
| GET | `/traffic/tiles/{z}/{x}/{y}.png` | Traffic map tiles |

**Example Request:**

```text
GET /route?from_lat=33.7215&from_lon=73.0433&to_lat=33.6844&to_lon=73.0479&algo=astar&mode=time
```

Supported algorithms: `astar`, `dijkstra`, `bfs`, `dfs`.

Supported modes: `time`, `distance`.

## 🎮 Controls

| Input | Action |
|---|---|
| Drag | Pan |
| Right-drag | Orbit |
| Mouse wheel | Zoom |
| WASD | Camera movement |
| Q / E | Camera rotation |
| R / F | Camera tilt |
| Z / X | Camera zoom |
| 1–8 | Saved landmarks |
| O | Cinematic orbit |
| C | Chase camera |
| Space | Play / Pause |
| T | Day / Night |
| H | Toggle HUD |
| ? | Show controls |

## 📁 Project Structure

```text
ORACLE-3D/
├── assets/                   # README banner image
├── backend/
│   ├── api/                  # FastAPI and traffic services
│   └── data_processing/      # OSM data pipeline
├── data/
│   └── processed/            # Road graph and geometry
├── engine/
│   ├── include/              # C++ headers
│   └── src/                  # Native engine and C API
├── frontend/
│   └── src/                  # React and 3D interface
├── tests/                    # Validation and benchmarks
├── Dockerfile
└── render.yaml
```

## 📝 Development Notes

- Run `npm run build` to verify the production frontend.
- Run `npm run lint` to check frontend code.
- Rebuild the native engine after modifying C++ sources.
- Keep generated graph and geometry files in `data/processed/`.
- Never commit API keys or production credentials.

---

<div align="center">

### 🚀 ORACLE 3D

**Intelligent Routing. Real-World Data. Immersive Urban Intelligence.**

*Bringing pathfinding algorithms and emergency response simulation to life.*

</div>
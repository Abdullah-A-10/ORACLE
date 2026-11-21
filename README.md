# 🚨 ORACLE: Islamabad Emergency Routing Engine

An end-to-end routing engine and emergency dispatch dashboard built on the real Islamabad road network (**65,680 nodes**, **159,543 edges**).

---

## 🏗️ Architecture

* **Data Pipeline:** Python (`OSMnx` + `NetworkX`) — Extracts real OpenStreetMap data for Islamabad, isolates the largest strongly connected component (SCC), exports binary graph structures, and generates ground-truth benchmarks.
* **Core Routing Engine:** `C++17` — Custom Compressed Sparse Row (CSR) graph representation implementing **Dijkstra**, **A***, **BFS**, and **DFS**. Validated against `NetworkX` with **100/100** matching shortest-path results across random origin-destination (OD) pairs.
* **Backend API:** Python (`FastAPI` + `ctypes`) — Bridges the compiled high-performance C++ shared library (`oracle_engine.dll`) to a low-latency REST API.
* **Frontend Dashboard:** `React` + `MapLibre GL` + `OpenFreeMap` — Interactive emergency dispatch interface with live route visualization (zero API keys required).

---

## 🚀 How to Run Locally

### 1. Data Preparation (Python)
Create a virtual environment, install dependencies, and generate the binary graph files from OpenStreetMap:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
python backend/data_processing/download_islamabad.py
python backend/data_processing/export_binary.py
```

### 2. Build the C++ Engine
Compile the C++17 routing engine into a shared library (`oracle_engine.dll`):

```powershell
cd engine
g++ -std=c++17 -O3 -shared -fPIC src/Graph.cpp src/Algorithms.cpp src/c_api.cpp -o oracle_engine.dll
cd ..
```

### 3. Start the Backend API
From the project root directory, launch the FastAPI server:

```powershell
uvicorn backend.api.main:app --reload
```

### 4. Start the Frontend Dashboard
In a new terminal window, install Node dependencies and start the development server:

```powershell
cd frontend
npm install
npm run dev
```

---

## 📊 Benchmark Results (A* vs. Dijkstra)

> *(Insert your dashboard and terminal screenshots here)*

| Algorithm | Nodes Explored | Execution Time | Notes |
| :--- | :--- | :--- | :--- |
| **A*** | **6,179** | **9.9 ms** | Optimal shortest path (~3.4x fewer nodes than Dijkstra) |
| **Dijkstra** | 21,097 | 19.9 ms | Optimal shortest path (uninformed search baseline) |
| **DFS** | 53,410 | 13.4 ms | Non-optimal path (474 km detour across the network) |

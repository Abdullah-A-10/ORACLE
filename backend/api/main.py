import pickle
from pathlib import Path
from typing import Any, Literal

import numpy as np
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from backend.api import engine

# ==============================================================================
# Configuration & File Paths
# ==============================================================================
ROOT = Path(__file__).resolve().parents[2]
GRAPH_BIN = ROOT / "data" / "processed" / "graph.bin"
GEOMETRY_PKL = ROOT / "data" / "processed" / "edge_geometry.pkl"

# Maximum allowed distance (in meters) from a clicked point to the nearest road node
MAX_SNAP_M = 2000

# ==============================================================================
# Data Initialization (Loaded at Startup)
# ==============================================================================
# Parse the binary node table directly from graph.bin:
# Layout: 16-byte file header, followed by 24-byte records (8B OSM ID, 8B lat, 8B lon)
raw_graph = GRAPH_BIN.read_bytes()
num_nodes = int(np.frombuffer(raw_graph, dtype="<u4", count=1, offset=8)[0])

node_table = np.frombuffer(
    raw_graph,
    dtype=np.dtype([("osm", "<i8"), ("lat", "<f8"), ("lon", "<f8")]),
    count=num_nodes,
    offset=16,
)

# Convert columns to standard Python lists for fast O(1) index lookups during requests
OSM: list[int] = node_table["osm"].tolist()
LAT: list[float] = node_table["lat"].tolist()
LON: list[float] = node_table["lon"].tolist()

# Load precomputed road curvatures: maps (osm_u, osm_v) -> [(lon, lat), ...]
with open(GEOMETRY_PKL, "rb") as f:
    GEOMETRY: dict[tuple[int, int], list[tuple[float, float]]] = pickle.load(f)

# ==============================================================================
# FastAPI App & Type Definitions
# ==============================================================================
app = FastAPI(
    title="ORACLE Routing API",
    description="High-performance pathfinding API supporting multiple search algorithms.",
    version="1.0.0",
)

# Enable CORS so frontend clients (e.g., React/Leaflet/Mapbox) can query the API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Strict literal types for FastAPI query validation and OpenAPI docs
Algo = Literal["bfs", "dfs", "dijkstra", "astar"]
Mode = Literal["distance", "time"]


# ==============================================================================
# Helper Functions
# ==============================================================================
def snap_or_400(lat: float, lon: float, label: str) -> tuple[int, float]:
    """
    Snap a raw geographic coordinate to the nearest graph node.
    Raises an HTTP 400 error if the coordinate is outside the road network bounds.
    """
    node, dist = engine.snap(lat, lon)
    if dist > MAX_SNAP_M:
        raise HTTPException(
            status_code=400,
            detail=f"{label} point is {dist:.0f} m from the nearest road (max {MAX_SNAP_M} m).",
        )
    return node, dist


def build_polyline(path: list[int]) -> list[tuple[float, float]]:
    """
    Expand a sequence of internal node indices into a detailed GeoJSON-compatible
    [lon, lat] coordinate list that follows true road curves.
    """
    if len(path) == 1:
        return [(LON[path[0]], LAT[path[0]])]

    coords: list[tuple[float, float]] = []
    for u, v in zip(path, path[1:]):
        # Look up curved edge geometry using original OSM node IDs; fallback to straight line
        seg = GEOMETRY.get((OSM[u], OSM[v]))
        if seg is None:
            seg = [(LON[u], LAT[u]), (LON[v], LAT[v])]

        # Append segment while skipping the shared junction vertex to avoid duplicates
        coords.extend(seg if not coords else seg[1:])

    return coords


# ==============================================================================
# API Routes
# ==============================================================================
@app.get("/health", tags=["System"])
def health() -> dict[str, Any]:
    """
    Health check endpoint.
    Verifies the API is responsive and returns the total number of loaded graph nodes.
    """
    return {
        "status": "ok",
        "nodes": engine.NUM_NODES,
    }


@app.get("/route", tags=["Routing"])
def route(
    from_lat: float = Query(..., description="Starting latitude"),
    from_lon: float = Query(..., description="Starting longitude"),
    to_lat: float = Query(..., description="Destination latitude"),
    to_lon: float = Query(..., description="Destination longitude"),
    algo: Algo = Query("astar", description="Pathfinding algorithm to execute"),
    mode: Mode = Query("time", description="Optimization metric ('time' or 'distance')"),
) -> dict[str, Any]:
    """
    Calculate the optimal route between two geographic coordinates.

    - **Snaps** start and end coordinates to the nearest road network nodes.
    - **Computes** the path using the chosen algorithm (`astar`, `dijkstra`, `bfs`, `dfs`).
    - **Returns** trip metrics (distance, duration, execution time) and a GeoJSON `LineString`.
    """
    s, ds = snap_or_400(from_lat, from_lon, "Start")
    t, dt = snap_or_400(to_lat, to_lon, "End")

    result = engine.route(s, t, algo, mode)
    if not result["found"]:
        raise HTTPException(
            status_code=404,
            detail="No valid route found between the selected points.",
        )

    return {
        "algo": algo,
        "mode": mode,
        "distance_km": round(result["distance_m"] / 1000, 3),
        "time_min": round(result["time_s"] / 60, 2),
        "explored": result["explored"],
        "engine_ms": round(result["ms"], 3),
        "start": {"node": s, "lat": LAT[s], "lon": LON[s], "snap_m": round(ds)},
        "end": {"node": t, "lat": LAT[t], "lon": LON[t], "snap_m": round(dt)},
        "geometry": {
            "type": "LineString",
            "coordinates": build_polyline(result["nodes"]),
        },
    }


@app.get("/compare", tags=["Routing"])
def compare(
    from_lat: float = Query(..., description="Starting latitude"),
    from_lon: float = Query(..., description="Starting longitude"),
    to_lat: float = Query(..., description="Destination latitude"),
    to_lon: float = Query(..., description="Destination longitude"),
    mode: Mode = Query("time", description="Optimization metric ('time' or 'distance')"),
) -> list[dict[str, Any]]:
    """
    Benchmark multiple algorithms (`dijkstra`, `astar`, `bfs`) on the exact same trip.

    Used to populate frontend comparison panels with side-by-side metrics
    (nodes explored, execution speed in ms, total distance, and travel time).
    """
    s, _ = snap_or_400(from_lat, from_lon, "Start")
    t, _ = snap_or_400(to_lat, to_lon, "End")

    benchmarks = []
    for algo in ("dijkstra", "astar", "bfs"):
        result = engine.route(s, t, algo, mode)
        benchmarks.append(
            {
                "algo": algo,
                "distance_km": round(result["distance_m"] / 1000, 3),
                "time_min": round(result["time_s"] / 60, 2),
                "explored": result["explored"],
                "engine_ms": round(result["ms"], 3),
            }
        )

    return benchmarks

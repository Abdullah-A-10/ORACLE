import ctypes
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DLL_PATH = ROOT / "engine" / "oracle_engine.dll"
GRAPH_PATH = ROOT / "data" / "processed" / "graph.bin"

ALGOS = {"bfs": 0, "dfs": 1, "dijkstra": 2, "astar": 3}
MODES = {"distance": 0, "time": 1}

_lib = ctypes.CDLL(str(DLL_PATH))

_lib.oracle_load.argtypes = [ctypes.c_char_p]
_lib.oracle_load.restype = ctypes.c_int
_lib.oracle_node_count.restype = ctypes.c_uint32
_lib.oracle_snap.argtypes = [ctypes.c_double, ctypes.c_double,
                             ctypes.POINTER(ctypes.c_uint32), ctypes.POINTER(ctypes.c_double)]
_lib.oracle_snap.restype = ctypes.c_int
_lib.oracle_route.argtypes = [ctypes.c_uint32, ctypes.c_uint32, ctypes.c_int, ctypes.c_int,
                              ctypes.POINTER(ctypes.c_uint32), ctypes.c_int,
                              ctypes.POINTER(ctypes.c_double)]
_lib.oracle_route.restype = ctypes.c_int

if not _lib.oracle_load(str(GRAPH_PATH).encode()):
    raise RuntimeError(f"Could not load {GRAPH_PATH}")
NUM_NODES = _lib.oracle_node_count()


def snap(lat, lon):
    """Nearest road node to a lat/lon -> (node_index, distance_m)."""
    node = ctypes.c_uint32()
    dist = ctypes.c_double()
    _lib.oracle_snap(lat, lon, ctypes.byref(node), ctypes.byref(dist))
    return node.value, dist.value


def route(start, goal, algo="astar", mode="time"):
    buf = (ctypes.c_uint32 * NUM_NODES)()     # per call, so concurrent requests don't clash
    stats = (ctypes.c_double * 4)()
    n = _lib.oracle_route(start, goal, ALGOS[algo], MODES[mode], buf, NUM_NODES, stats)
    if n < 0:
        raise ValueError(f"oracle_route failed with code {n}")
    return {
        "found": n > 0,
        "nodes": list(buf[:n]),
        "distance_m": stats[0],
        "time_s": stats[1],
        "explored": int(stats[2]),
        "ms": stats[3],
    }
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const API = "http://127.0.0.1:8000";
const EMPTY = { type: "FeatureCollection", features: [] };

// Real Islamabad Hospital Coordinates (Lon, Lat)
const HOSPITALS = [
  { name: "PIMS Hospital", coords: [73.0505, 33.7006] },
  { name: "Shifa International", coords: [73.0652, 33.6745] },
  { name: "Polyclinic", coords: [73.0745, 33.7138] }
];

export default function App() {
  const mapDiv = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  
  // App State
  const [appMode, setAppMode] = useState("route"); // "route" or "dispatch"
  const [points, setPoints] = useState([]);       // clicked [lon, lat], max 2
  const [algo, setAlgo] = useState("astar");
  const [mode, setMode] = useState("time");
  const [route, setRoute] = useState(null);
  const [compare, setCompare] = useState([]);
  const [error, setError] = useState("");
  const [is3D, setIs3D] = useState(true);
  const [dispatchInfo, setDispatchInfo] = useState(null);

  // Create the 3D map once
  useEffect(() => {
    const m = new maplibregl.Map({
      container: mapDiv.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [73.05, 33.68],
      zoom: 12.5,
      pitch: 55,             
      bearing: -15,          
      maxPitch: 85,
      antialias: true,       
    });

    m.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      "top-right"
    );

    m.on("load", () => {
      // 1. Add 3D Terrain
      m.addSource("terrain-dem", {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 15,
      });
      m.setTerrain({ source: "terrain-dem", exaggeration: 1.3 });

      // 2. Atmospheric sky dome
      if (m.setSky) {
        m.setSky({
          "sky-color": "#7dd3fc",
          "sky-horizon-blend": 0.5,
          "horizon-color": "#f0f9ff",
          "horizon-fog-blend": 0.7,
          "fog-color": "#e2e8f0",
          "fog-ground-blend": 0.4,
        });
      }

      const layers = m.getStyle().layers;
      const labelLayerId = layers.find(
        (l) => l.type === "symbol" && l.layout && l.layout["text-field"]
      )?.id;

      // 3. Add 3D Extruded Buildings
      if (m.getSource("openmaptiles")) {
        if (m.getLayer("building")) {
          m.setLayoutProperty("building", "visibility", "none");
        }

        m.addLayer(
          {
            id: "3d-buildings",
            source: "openmaptiles",
            "source-layer": "building",
            type: "fill-extrusion",
            minzoom: 13,
            paint: {
              "fill-extrusion-color": [
                "interpolate", ["linear"], ["coalesce", ["get", "render_height"], 10],
                0, "#e2e8f0", 30, "#cbd5e1", 80, "#94a3b8",
              ],
              "fill-extrusion-height": [
                "interpolate", ["linear"], ["zoom"],
                13, 0, 13.5, ["coalesce", ["get", "render_height"], 10],
              ],
              "fill-extrusion-base": [
                "interpolate", ["linear"], ["zoom"],
                13, 0, 13.5, ["coalesce", ["get", "render_min_height"], 0],
              ],
              "fill-extrusion-opacity": 0.88,
            },
          },
          labelLayerId
        );
      }

      // 4. Route source & dual-layer glowing line
      m.addSource("route", { type: "geojson", data: EMPTY });

      m.addLayer(
        {
          id: "route-glow",
          type: "line",
          source: "route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["case", ["==", ["get", "isDispatch"], true], "#fca5a5", "#60a5fa"],
            "line-width": 12,
            "line-opacity": 0.4,
            "line-blur": 4,
          },
        },
        labelLayerId
      );

      m.addLayer(
        {
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["case", ["==", ["get", "isDispatch"], true], "#ef4444", "#2563eb"],
            "line-width": 5,
          },
        },
        labelLayerId
      );
    });

    m.on("click", (e) => {
      const pt = [e.lngLat.lng, e.lngLat.lat];
      if (appMode === "route") {
        setPoints((p) => (p.length >= 2 ? [pt] : [...p, pt]));
      } else {
        handleDispatchIncident(pt);
      }
    });

    map.current = m;
    return () => m.remove();
  }, [appMode]); // Re-bind click handler when mode changes

  // Toggle between 3D pitched view and 2D top-down view
  const toggle3D = () => {
    if (!map.current) return;
    const next = !is3D;
    setIs3D(next);
    map.current.easeTo({
      pitch: next ? 55 : 0,
      bearing: next ? -15 : 0,
      duration: 800,
    });
    map.current.setTerrain(
      next ? { source: "terrain-dem", exaggeration: 1.3 } : null
    );
  };

  // The Emergency Dispatch Logic
  const handleDispatchIncident = async (incidentCoords) => {
    setPoints([]);
    setRoute(null);
    setError("");
    setDispatchInfo({ loading: true, incidentCoords, hospital: "Searching..." });
    
    // Clear any existing route immediately
    if (map.current.getSource("route")) {
      map.current.getSource("route").setData(EMPTY);
    }

    try {
      const promises = HOSPITALS.map(async (h) => {
        const q = `from_lat=${h.coords[1]}&from_lon=${h.coords[0]}&to_lat=${incidentCoords[1]}&to_lon=${incidentCoords[0]}`;
        const res = await fetch(`${API}/route?${q}&algo=astar&mode=time`);
        const data = await res.json();
        return { hospital: h.name, ...data };
      });

      const results = await Promise.all(promises);
      const bestRoute = results.reduce(
        (prev, curr) => (curr.found && curr.time_min < prev.time_min ? curr : prev),
        { time_min: Infinity }
      );

      if (bestRoute.found) {
        setDispatchInfo({
          loading: false,
          incidentCoords,
          hospital: bestRoute.hospital,
          time: bestRoute.time_min,
          distance: bestRoute.distance_km
        });
        setRoute({ ...bestRoute, isDispatch: true }); // trigger route drawing
      }
    } catch (err) {
      console.error(err);
      setError("Error contacting dispatch API");
    }
  };

  // Keep markers in sync
  useEffect(() => {
    markers.current.forEach((mk) => mk.remove());
    markers.current = [];

    // Draw Hospital Markers (Blue)
    HOSPITALS.forEach(h => {
      markers.current.push(
        new maplibregl.Marker({ color: "#3b82f6", scale: 0.8 })
          .setLngLat(h.coords)
          .addTo(map.current)
      );
    });

    if (appMode === "route") {
      markers.current.push(...points.map((pt, i) =>
        new maplibregl.Marker({ color: i === 0 ? "#16a34a" : "#dc2626", pitchAlignment: "viewport" })
          .setLngLat(pt)
          .addTo(map.current)
      ));
    } else if (dispatchInfo && !dispatchInfo.loading) {
      markers.current.push(
        new maplibregl.Marker({ color: "#dc2626", pitchAlignment: "viewport" })
          .setLngLat(dispatchInfo.incidentCoords)
          .addTo(map.current)
      );
    }
  }, [points, dispatchInfo, appMode]);

  // Fetch route (Standard routing mode only)
  useEffect(() => {
    if (appMode !== "route" || points.length < 2) {
      if (appMode === "route") setRoute(null);
      return;
    }
    const [a, b] = points;
    const q = `from_lat=${a[1]}&from_lon=${a[0]}&to_lat=${b[1]}&to_lon=${b[0]}`;
    let cancelled = false;
    setError("");

    fetch(`${API}/route?${q}&algo=${algo}&mode=${mode}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).detail || r.statusText);
        return r.json();
      })
      .then((data) => { if (!cancelled) setRoute(data); })
      .catch((e) => { if (!cancelled) { setRoute(null); setError(e.message); } });

    fetch(`${API}/compare?${q}&mode=${mode}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => { if (!cancelled) setCompare(d); })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [points, algo, mode, appMode]);

  // Draw the route
  useEffect(() => {
    const src = map.current && map.current.getSource("route");
    if (!src) return;
    
    src.setData(
      route ? { 
        type: "Feature", 
        geometry: route.geometry, 
        properties: { isDispatch: route.isDispatch || false } 
      } : EMPTY
    );
    
    if (route) {
      const c = route.geometry.coordinates;
      const bounds = c.reduce((bb, p) => bb.extend(p), new maplibregl.LngLatBounds(c[0], c[0]));
      map.current.fitBounds(bounds, {
        padding: { top: 100, bottom: 100, left: 360, right: 100 },
        maxZoom: 16,
        pitch: is3D ? 55 : 0,
        duration: 1200,
      });
    }
  }, [route, is3D]);

  const hint =
    appMode === "dispatch"
      ? "Click anywhere on the map to simulate an emergency incident."
      : points.length === 0
      ? "Click the map to set the start"
      : points.length === 1
      ? "Click again to set the destination"
      : "Click anywhere to start a new route";

  return (
    <div style={{ height: "100vh", position: "relative", fontFamily: "system-ui, sans-serif" }}>
      <div ref={mapDiv} style={{ position: "absolute", inset: 0 }} />

      <div style={styles.panel}>
        <div style={styles.header}>
          <h2 style={{ margin: 0, letterSpacing: "-0.02em" }}>ORACLE</h2>
          <button onClick={toggle3D} style={styles.badgeBtn}>
            {is3D ? "3D View" : "2D View"}
          </button>
        </div>

        {/* MODE TOGGLE */}
        <div style={{ display: "flex", gap: 8, marginTop: 12, marginBottom: 12 }}>
          <button 
            style={{ ...styles.toggleBtn, ...(appMode === "route" ? styles.toggleActive : {}) }}
            onClick={() => { setAppMode("route"); setDispatchInfo(null); setRoute(null); setPoints([]); }}
          >
            Standard Routing
          </button>
          <button 
            style={{ ...styles.toggleBtn, ...(appMode === "dispatch" ? styles.toggleActiveDispatch : {}) }}
            onClick={() => { setAppMode("dispatch"); setDispatchInfo(null); setRoute(null); setPoints([]); }}
          >
            🚨 Dispatch
          </button>
        </div>

        <div style={styles.hint}>{hint}</div>

        {appMode === "route" && (
          <>
            <div style={styles.row}>
              <label style={{ flex: 1 }}>
                Algorithm
                <select value={algo} onChange={(e) => setAlgo(e.target.value)} style={styles.select}>
                  <option value="astar">A*</option>
                  <option value="dijkstra">Dijkstra</option>
                  <option value="bfs">BFS (fewest segments)</option>
                  <option value="dfs">DFS (demo only)</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Optimize
                <select value={mode} onChange={(e) => setMode(e.target.value)} style={styles.select}>
                  <option value="time">Fastest</option>
                  <option value="distance">Shortest</option>
                </select>
              </label>
            </div>
            {route && !route.isDispatch && (
              <div style={styles.statsBox}>
                <div style={styles.big}>{route.time_min} min · {route.distance_km} km</div>
                <div style={styles.hint}>{route.explored.toLocaleString()} nodes explored · {route.engine_ms} ms in C++</div>
              </div>
            )}
            {compare.length > 0 && (
              <table style={styles.table}>
                <thead>
                  <tr><th>Algo</th><th>km</th><th>min</th><th>Explored</th><th>ms</th></tr>
                </thead>
                <tbody>
                  {compare.map((c) => (
                    <tr key={c.algo}>
                      <td style={{ fontWeight: 500 }}>{c.algo}</td>
                      <td>{c.distance_km}</td>
                      <td>{c.time_min}</td>
                      <td>{c.explored.toLocaleString()}</td>
                      <td>{c.engine_ms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {appMode === "dispatch" && (
          <div style={{ marginTop: 12 }}>
            {dispatchInfo?.loading && <div style={{ ...styles.hint, color: "#ef4444", fontWeight: "bold" }}>Finding closest ambulance...</div>}
            {dispatchInfo?.hospital && !dispatchInfo.loading && (
              <div style={{ ...styles.statsBox, borderLeft: "4px solid #ef4444" }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#dc2626" }}>🚑 {dispatchInfo.hospital}</div>
                <div style={{ fontSize: 13, marginTop: 4 }}>
                  Distance: <strong>{dispatchInfo.distance.toFixed(2)} km</strong>
                </div>
                <div style={{ fontSize: 13 }}>
                  ETA: <strong>{dispatchInfo.time.toFixed(1)} min</strong>
                </div>
              </div>
            )}
          </div>
        )}

        <button onClick={() => { setPoints([]); setRoute(null); setDispatchInfo(null); }} style={styles.button}>
          Reset
        </button>
      </div>
    </div>
  );
}

const styles = {
  panel: {
    position: "absolute",
    top: 14,
    left: 14,
    width: 310,
    padding: 16,
    background: "rgba(255, 255, 255, 0.85)",
    backdropFilter: "blur(12px)",
    WebkitBackdropFilter: "blur(12px)",
    border: "1px solid rgba(255, 255, 255, 0.6)",
    borderRadius: 14,
    boxShadow: "0 8px 32px rgba(15, 23, 42, 0.18)",
    fontSize: 14,
    color: "#0f172a",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  badgeBtn: {
    background: "#1e293b",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    padding: "4px 10px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
  },
  toggleBtn: {
    flex: 1,
    padding: "8px",
    background: "#f1f5f9",
    border: "1px solid #cbd5e1",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    color: "#475569",
  },
  toggleActive: {
    background: "#2563eb",
    color: "#fff",
    borderColor: "#2563eb",
  },
  toggleActiveDispatch: {
    background: "#dc2626",
    color: "#fff",
    borderColor: "#dc2626",
  },
  hint: { color: "#475569", fontSize: 13 },
  row: { display: "flex", gap: 10, marginTop: 12, fontSize: 12, fontWeight: 500 },
  select: {
    display: "block",
    marginTop: 4,
    width: "100%",
    padding: "5px 6px",
    borderRadius: 6,
    border: "1px solid #cbd5e1",
    background: "#fff",
  },
  statsBox: {
    marginTop: 12,
    padding: "8px 10px",
    background: "rgba(241, 245, 249, 0.8)",
    borderRadius: 8,
  },
  big: { fontSize: 20, fontWeight: 700, color: "#1d4ed8" },
  table: {
    width: "100%",
    marginTop: 12,
    fontSize: 12,
    textAlign: "left",
    borderCollapse: "collapse",
  },
  button: {
    marginTop: 12,
    width: "100%",
    padding: "8px 0",
    cursor: "pointer",
    background: "#f1f5f9",
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    fontWeight: 600,
    color: "#334155",
  },
};
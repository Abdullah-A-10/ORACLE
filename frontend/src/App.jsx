import { useEffect, useRef, useState } from "react";
import  * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const API = "http://127.0.0.1:8000";
const EMPTY = { type: "FeatureCollection", features: [] };

export default function App() {
  const mapDiv = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const [points, setPoints] = useState([]);       // clicked [lon, lat], max 2
  const [algo, setAlgo] = useState("astar");
  const [mode, setMode] = useState("time");
  const [route, setRoute] = useState(null);
  const [compare, setCompare] = useState([]);
  const [error, setError] = useState("");

  // Create the map once
  useEffect(() => {
    const m = new maplibregl.Map({
      container: mapDiv.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [73.05, 33.68],
      zoom: 11,
    });
    m.addControl(new maplibregl.NavigationControl(), "top-right");
    m.on("load", () => {
      m.addSource("route", { type: "geojson", data: EMPTY });
      m.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#1d4ed8", "line-width": 5 },
      });
    });
    m.on("click", (e) => {
      const pt = [e.lngLat.lng, e.lngLat.lat];
      setPoints((p) => (p.length >= 2 ? [pt] : [...p, pt]));
    });
    map.current = m;
    return () => m.remove();
  }, []);

  // Keep the start/end markers in sync with the clicked points
  useEffect(() => {
    markers.current.forEach((mk) => mk.remove());
    markers.current = points.map((pt, i) =>
      new maplibregl.Marker({ color: i === 0 ? "#16a34a" : "#dc2626" })
        .setLngLat(pt)
        .addTo(map.current)
    );
  }, [points]);

  // Ask the API whenever the points, algorithm or mode change
  useEffect(() => {
    if (points.length < 2) {
      setRoute(null);
      setCompare([]);
      setError("");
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
  }, [points, algo, mode]);

  // Draw the route and zoom to it
  useEffect(() => {
    const src = map.current && map.current.getSource("route");
    if (!src) return;
    src.setData(route ? { type: "Feature", geometry: route.geometry, properties: {} } : EMPTY);
    if (route) {
      const c = route.geometry.coordinates;
      const bounds = c.reduce((bb, p) => bb.extend(p), new maplibregl.LngLatBounds(c[0], c[0]));
      map.current.fitBounds(bounds, { padding: 90, maxZoom: 16 });
    }
  }, [route]);

  const hint =
    points.length === 0 ? "Click the map to set the start"
    : points.length === 1 ? "Click again to set the destination"
    : "Click anywhere to start a new route";

  return (
    <div style={{ height: "100vh", position: "relative" }}>
      <div ref={mapDiv} style={{ position: "absolute", inset: 0 }} />

      <div style={styles.panel}>
        <h2 style={{ margin: "0 0 4px" }}>ORACLE</h2>
        <div style={styles.hint}>{hint}</div>

        <div style={styles.row}>
          <label>Algorithm
            <select value={algo} onChange={(e) => setAlgo(e.target.value)} style={styles.select}>
              <option value="astar">A*</option>
              <option value="dijkstra">Dijkstra</option>
              <option value="bfs">BFS (fewest segments)</option>
              <option value="dfs">DFS (demo only)</option>
            </select>
          </label>
          <label>Optimize
            <select value={mode} onChange={(e) => setMode(e.target.value)} style={styles.select}>
              <option value="time">Fastest</option>
              <option value="distance">Shortest</option>
            </select>
          </label>
        </div>

        {error && <div style={{ color: "#b91c1c", marginTop: 8 }}>{error}</div>}

        {route && (
          <div style={{ marginTop: 10 }}>
            <div style={styles.big}>{route.time_min} min · {route.distance_km} km</div>
            <div style={styles.hint}>
              {route.explored.toLocaleString()} nodes explored · {route.engine_ms} ms in C++
            </div>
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
                  <td>{c.algo}</td><td>{c.distance_km}</td><td>{c.time_min}</td>
                  <td>{c.explored.toLocaleString()}</td><td>{c.engine_ms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <button onClick={() => setPoints([])} style={styles.button}>Reset</button>
      </div>
    </div>
  );
}

const styles = {
  panel: {
    position: "absolute", top: 12, left: 12, width: 300, padding: 14,
    background: "rgba(255,255,255,0.95)", borderRadius: 10,
    boxShadow: "0 2px 12px rgba(0,0,0,0.25)", fontSize: 14,
  },
  hint: { color: "#555", fontSize: 13 },
  row: { display: "flex", gap: 10, marginTop: 10 },
  select: { display: "block", marginTop: 2, width: "100%" },
  big: { fontSize: 22, fontWeight: 600 },
  table: { width: "100%", marginTop: 10, fontSize: 12, textAlign: "left" },
  button: { marginTop: 12, width: "100%", padding: 6, cursor: "pointer" },
};
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const API = "http://127.0.0.1:8000";
const EMPTY = { type: "FeatureCollection", features: [] };

// Expanded Islamabad Emergency Fleet [lon, lat] — 6 units per category
const UNITS = [
  // 1. Hospitals & Ambulances (6)
  { id: "h-shifa", type: "hospital", code: "AMB-01", name: "Shifa International Hospital", coords: [73.0672, 33.6748] },
  { id: "h-pims", type: "hospital", code: "AMB-02", name: "PIMS Medical Complex (G-8/3)", coords: [73.0525, 33.7026] },
  { id: "h-poly", type: "hospital", code: "AMB-03", name: "FG Polyclinic Hospital (G-6/2)", coords: [73.0748, 33.7138] },
  { id: "h-krl", type: "hospital", code: "AMB-04", name: "KRL Hospital (G-9/1)", coords: [73.0352, 33.6884] },
  { id: "h-cda", type: "hospital", code: "AMB-05", name: "CDA Capital Hospital (G-6/2)", coords: [73.0772, 33.7165] },
  { id: "h-quaid", type: "hospital", code: "AMB-06", name: "Quaid-i-Azam Int. Hospital (Golra)", coords: [72.9896, 33.6664] },

  // 2. Fire & Rescue Stations (6)
  { id: "f-g7", type: "fire", code: "FIRE-01", name: "CDA Central Fire HQ (G-7/1)", coords: [73.0705, 33.7065] },
  { id: "f-f10", type: "fire", code: "FIRE-02", name: "Fire & Rescue Station (F-10)", coords: [73.0145, 33.6945] },
  { id: "f-i9", type: "fire", code: "FIRE-03", name: "Industrial Fire Station (I-9)", coords: [73.0565, 33.6635] },
  { id: "f-f8", type: "fire", code: "FIRE-04", name: "Sector Fire Post (F-8)", coords: [73.0418, 33.7102] },
  { id: "f-g11", type: "fire", code: "FIRE-05", name: "Western Fire Station (G-11)", coords: [73.0052, 33.6788] },
  { id: "f-blue", type: "fire", code: "FIRE-06", name: "Jinnah Ave / Blue Area Post", coords: [73.0638, 33.7126] },

  // 3. Police & Rescue 15 (6)
  { id: "p-r15", type: "police", code: "POL-01", name: "Rescue 15 / Police HQ (G-8/4)", coords: [73.0586, 33.6997] },
  { id: "p-f6", type: "police", code: "POL-02", name: "Margalla / F-6 Police Station", coords: [73.0776, 33.7291] },
  { id: "p-g11", type: "police", code: "POL-03", name: "Ramna / G-11 Police Station", coords: [73.0055, 33.6785] },
  { id: "p-f10", type: "police", code: "POL-04", name: "Shalimar / F-10 Police Station", coords: [73.0168, 33.6968] },
  { id: "p-sabzi", type: "police", code: "POL-05", name: "Sabzi Mandi / I-10 Sector Unit", coords: [73.0341, 33.6681] },
  { id: "p-aap", type: "police", code: "POL-06", name: "Secretariat / Constitution Ave Unit", coords: [73.0912, 33.7265] },
];

// Separate visual & operational profiles per category
const SERVICE_PROFILES = {
  hospital: {
    key: "hospital",
    title: "Medical / Ambulance",
    badge: "EMS",
    emoji: "🚑",
    color: "#2563eb",
    routeColor: "#2563eb",
    glowColor: "#60a5fa",
    ringColor: "#3b82f6",
    bgSoft: "rgba(37, 99, 235, 0.10)",
    unitLabel: "Ambulance",
    speedFactor: 1.0,
  },
  fire: {
    key: "fire",
    title: "Fire & Rescue",
    badge: "FIRE",
    emoji: "🚒",
    color: "#ea580c",
    routeColor: "#ea580c",
    glowColor: "#fb923c",
    ringColor: "#f97316",
    bgSoft: "rgba(234, 88, 12, 0.10)",
    unitLabel: "Fire Truck",
    speedFactor: 0.92,
  },
  police: {
    key: "police",
    title: "Police / Rescue 15",
    badge: "LAW",
    emoji: "🚓",
    color: "#4f46e5",
    routeColor: "#4f46e5",
    glowColor: "#818cf8",
    ringColor: "#6366f1",
    bgSoft: "rgba(79, 70, 229, 0.10)",
    unitLabel: "Patrol Unit",
    speedFactor: 1.05,
  },
};

function interpolateLine(coords, t) {
  if (!Array.isArray(coords) || coords.length === 0) return null;
  if (coords.length === 1 || t <= 0) return coords[0];
  if (t >= 1) return coords[coords.length - 1];

  const segLengths = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const dx = coords[i + 1][0] - coords[i][0];
    const dy = coords[i + 1][1] - coords[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    total += len;
  }

  if (total === 0) return coords[0];
  const target = t * total;
  let acc = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (acc + len >= target) {
      const localT = len === 0 ? 0 : (target - acc) / len;
      return [
        coords[i][0] + (coords[i + 1][0] - coords[i][0]) * localT,
        coords[i][1] + (coords[i + 1][1] - coords[i][1]) * localT,
      ];
    }
    acc += len;
  }

  return coords[coords.length - 1];
}

export default function App() {
  const mapDiv = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const movingMarker = useRef(null);
  const animFrame = useRef(null);
  const pulseFrame = useRef(null);

  const [appMode, setAppMode] = useState("route"); // "route" | "dispatch"
  const [dispatchCategory, setDispatchCategory] = useState("hospital"); // "hospital" | "fire" | "police"
  const [visibleTypes, setVisibleTypes] = useState({
    hospital: true,
    fire: true,
    police: true,
  });

  const appModeRef = useRef(appMode);
  appModeRef.current = appMode;

  const dispatchCategoryRef = useRef(dispatchCategory);
  dispatchCategoryRef.current = dispatchCategory;

  const [points, setPoints] = useState([]);
  const [algo, setAlgo] = useState("astar");
  const [mode, setMode] = useState("time");
  const [route, setRoute] = useState(null);
  const [compare, setCompare] = useState([]);
  const [error, setError] = useState("");
  const [is3D, setIs3D] = useState(true);
  const [dispatchInfo, setDispatchInfo] = useState(null);
  const [simProgress, setSimProgress] = useState(0);

  const stopMovingAnimation = () => {
    if (animFrame.current) {
      cancelAnimationFrame(animFrame.current);
      animFrame.current = null;
    }
    if (movingMarker.current) {
      movingMarker.current.remove();
      movingMarker.current = null;
    }
    setSimProgress(0);
  };

  // Create 3D map once
  useEffect(() => {
    const m = new maplibregl.Map({
      container: mapDiv.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [73.055, 33.692],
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
      // 1. 3D Terrain
      m.addSource("terrain-dem", {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 15,
      });
      m.setTerrain({ source: "terrain-dem", exaggeration: 1.3 });

      // 2. Sky dome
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

      // 3. 3D Extruded Buildings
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
                "interpolate",
                ["linear"],
                ["coalesce", ["get", "render_height"], 10],
                0, "#e2e8f0",
                30, "#cbd5e1",
                80, "#94a3b8",
              ],
              "fill-extrusion-height": [
                "interpolate",
                ["linear"],
                ["zoom"],
                13, 0,
                13.5, ["coalesce", ["get", "render_height"], 10],
              ],
              "fill-extrusion-base": [
                "interpolate",
                ["linear"],
                ["zoom"],
                13, 0,
                13.5, ["coalesce", ["get", "render_min_height"], 0],
              ],
              "fill-extrusion-opacity": 0.88,
            },
          },
          labelLayerId
        );
      }

      // 4. Panic Ring Source & Layers (Outer wave + Inner core)
      m.addSource("panic-ring", { type: "geojson", data: EMPTY });

      m.addLayer(
        {
          id: "panic-ring-outer",
          type: "circle",
          source: "panic-ring",
          paint: {
            "circle-radius": ["coalesce", ["get", "outerRadius"], 24],
            "circle-color": ["coalesce", ["get", "ringColor"], "#ef4444"],
            "circle-opacity": ["coalesce", ["get", "outerOpacity"], 0.25],
            "circle-stroke-width": 2.5,
            "circle-stroke-color": ["coalesce", ["get", "ringColor"], "#ef4444"],
            "circle-stroke-opacity": ["coalesce", ["get", "strokeOpacity"], 0.85],
          },
        },
        labelLayerId
      );

      m.addLayer(
        {
          id: "panic-ring-core",
          type: "circle",
          source: "panic-ring",
          paint: {
            "circle-radius": 8,
            "circle-color": ["coalesce", ["get", "ringColor"], "#ef4444"],
            "circle-opacity": 0.95,
            "circle-stroke-width": 3,
            "circle-stroke-color": "#ffffff",
          },
        },
        labelLayerId
      );

      // 5. Route Source & Dual Glow + Line Layers
      m.addSource("route", { type: "geojson", data: EMPTY });

      m.addLayer(
        {
          id: "route-glow",
          type: "line",
          source: "route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "glowColor"], "#60a5fa"],
            "line-width": 13,
            "line-opacity": 0.42,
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
            "line-color": ["coalesce", ["get", "routeColor"], "#2563eb"],
            "line-width": 5,
          },
        },
        labelLayerId
      );
    });

    m.on("click", (e) => {
      const pt = [e.lngLat.lng, e.lngLat.lat];
      if (appModeRef.current === "route") {
        setPoints((p) => (p.length >= 2 ? [pt] : [...p, pt]));
      } else {
        dispatchRef.current(pt);
      }
    });

    map.current = m;
    return () => {
      stopMovingAnimation();
      if (pulseFrame.current) cancelAnimationFrame(pulseFrame.current);
      m.remove();
    };
  }, []);

  // Pulsing Panic Ring loop whenever an incident is active
  useEffect(() => {
    const m = map.current;
    if (!m) return;

    const activeCoords =
      appMode === "dispatch" && dispatchInfo?.incidentCoords
        ? dispatchInfo.incidentCoords
        : null;

    if (!activeCoords) {
      if (pulseFrame.current) {
        cancelAnimationFrame(pulseFrame.current);
        pulseFrame.current = null;
      }
      if (m.getSource("panic-ring")) {
        m.getSource("panic-ring").setData(EMPTY);
      }
      return;
    }

    const profile =
      SERVICE_PROFILES[dispatchInfo?.winner?.type] ||
      SERVICE_PROFILES[dispatchCategory] ||
      SERVICE_PROFILES.hospital;

    const start = performance.now();

    const tick = (now) => {
      const elapsed = ((now - start) % 1600) / 1600; // 1.6s pulse cycle
      const outerRadius = 12 + elapsed * 38;
      const outerOpacity = (1 - elapsed) * 0.35;
      const strokeOpacity = (1 - elapsed) * 0.9;

      if (m.getSource("panic-ring")) {
        m.getSource("panic-ring").setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: activeCoords },
              properties: {
                outerRadius,
                outerOpacity,
                strokeOpacity,
                ringColor: profile.ringColor,
              },
            },
          ],
        });
      }

      pulseFrame.current = requestAnimationFrame(tick);
    };

    pulseFrame.current = requestAnimationFrame(tick);
    return () => {
      if (pulseFrame.current) {
        cancelAnimationFrame(pulseFrame.current);
        pulseFrame.current = null;
      }
    };
  }, [appMode, dispatchInfo, dispatchCategory]);

  // Animate responding vehicle along the route in Dispatch Mode
  useEffect(() => {
    stopMovingAnimation();

    const m = map.current;
    const coords = route?.geometry?.coordinates;
    if (!m || !route?.isDispatch || !Array.isArray(coords) || coords.length < 2) {
      return;
    }

    const profile =
      SERVICE_PROFILES[route.type] ||
      SERVICE_PROFILES[dispatchCategory] ||
      SERVICE_PROFILES.hospital;

    const el = document.createElement("div");
    el.style.width = "34px";
    el.style.height = "34px";
    el.style.borderRadius = "999px";
    el.style.background = "#ffffff";
    el.style.border = `3px solid ${profile.color}`;
    el.style.boxShadow = `0 0 16px ${profile.color}, 0 4px 10px rgba(0,0,0,0.28)`;
    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.justifyContent = "center";
    el.style.fontSize = "17px";
    el.textContent = profile.emoji;

    const mk = new maplibregl.Marker({
      element: el,
      pitchAlignment: "viewport",
      rotationAlignment: "viewport",
    })
      .setLngLat(coords[0])
      .addTo(m);

    movingMarker.current = mk;

    // Smooth visual trip duration (~5.5 seconds for demo clarity)
    const durationMs = 5500;
    const startTime = performance.now();

    const step = (now) => {
      const rawT = Math.min((now - startTime) / durationMs, 1);
      // Slight ease-in-out
      const easedT =
        rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      const pos = interpolateLine(coords, easedT);
      if (pos && movingMarker.current) {
        movingMarker.current.setLngLat(pos);
      }
      setSimProgress(Math.round(rawT * 100));

      if (rawT < 1) {
        animFrame.current = requestAnimationFrame(step);
      } else {
        animFrame.current = null;
      }
    };

    animFrame.current = requestAnimationFrame(step);

    return () => {
      stopMovingAnimation();
    };
  }, [route, dispatchCategory]);

  const handleDispatchIncident = async (incidentCoords) => {
    stopMovingAnimation();
    setPoints([]);
    setRoute(null);
    setCompare([]);
    setError("");

    const activeCat = dispatchCategoryRef.current;
    const profile = SERVICE_PROFILES[activeCat] || SERVICE_PROFILES.hospital;
    const fleet = UNITS.filter((u) => u.type === activeCat);

    setDispatchInfo({
      loading: true,
      category: activeCat,
      incidentCoords,
      candidates: [],
      winner: null,
    });

    if (map.current?.getSource("route")) {
      map.current.getSource("route").setData(EMPTY);
    }

    try {
      const promises = fleet.map(async (u) => {
        const q = `from_lat=${u.coords[1]}&from_lon=${u.coords[0]}&to_lat=${incidentCoords[1]}&to_lon=${incidentCoords[0]}`;
        const res = await fetch(`${API}/route?${q}&algo=astar&mode=time`);
        if (!res.ok) return { ...u, found: false };
        const data = await res.json();
        const found =
          Boolean(data?.geometry?.coordinates?.length) &&
          typeof data?.time_min === "number";

        // Apply category-specific dispatch priority/speed adjustment if needed
        const adjustedTime = found
          ? Number((data.time_min / profile.speedFactor).toFixed(2))
          : null;

        return {
          ...u,
          found,
          ...data,
          raw_time_min: data.time_min,
          time_min: adjustedTime ?? data.time_min,
        };
      });

      const results = await Promise.all(promises);
      const valid = results
        .filter((r) => r.found && typeof r.time_min === "number")
        .sort((a, b) => a.time_min - b.time_min);

      if (valid.length === 0) {
        setDispatchInfo(null);
        setError(`No reachable ${profile.unitLabel} found for that location.`);
        return;
      }

      const best = valid[0];

      setDispatchInfo({
        loading: false,
        category: activeCat,
        incidentCoords,
        winner: best,
        candidates: valid,
      });

      setRoute({
        ...best,
        isDispatch: true,
        type: activeCat,
        routeColor: profile.routeColor,
        glowColor: profile.glowColor,
      });
    } catch (err) {
      console.error(err);
      setDispatchInfo(null);
      setError("Error contacting dispatch API.");
    }
  };

  const dispatchRef = useRef(handleDispatchIncident);
  dispatchRef.current = handleDispatchIncident;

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

  // Sync static markers (service units + route start/end)
  useEffect(() => {
    if (!map.current) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = [];

    UNITS.forEach((u) => {
      if (!visibleTypes[u.type]) return;
      const profile = SERVICE_PROFILES[u.type];
      const isWinner = dispatchInfo?.winner?.id === u.id;

      const el = document.createElement("div");
      el.style.width = isWinner ? "32px" : "25px";
      el.style.height = isWinner ? "32px" : "25px";
      el.style.borderRadius = "999px";
      el.style.background = isWinner ? "#ffffff" : profile.color;
      el.style.border = isWinner
        ? `3px solid ${profile.color}`
        : "2px solid #ffffff";
      el.style.boxShadow = isWinner
        ? `0 0 14px ${profile.color}`
        : "0 2px 6px rgba(15, 23, 42, 0.35)";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.fontSize = isWinner ? "15px" : "12px";
      el.style.cursor = "pointer";
      el.textContent = profile.emoji;

      markers.current.push(
        new maplibregl.Marker({
          element: el,
          pitchAlignment: "viewport",
        })
          .setLngLat(u.coords)
          .setPopup(
            new maplibregl.Popup({ offset: 18 }).setHTML(
              `<div style="font-family:system-ui,sans-serif;font-size:12px;">
                <strong>${profile.emoji} ${u.code} · ${u.name}</strong><br/>
                <span style="color:#475569;">Division: ${profile.title}</span>
              </div>`
            )
          )
          .addTo(map.current)
      );
    });

    if (appMode === "route") {
      points.forEach((pt, i) => {
        markers.current.push(
          new maplibregl.Marker({
            color: i === 0 ? "#16a34a" : "#dc2626",
            pitchAlignment: "viewport",
          })
            .setLngLat(pt)
            .addTo(map.current)
        );
      });
    }
  }, [points, dispatchInfo, appMode, visibleTypes]);

  // Standard routing fetch
  useEffect(() => {
    if (appMode !== "route" || points.length < 2) {
      if (appMode === "route") {
        setRoute(null);
        setCompare([]);
      }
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
      .then((data) => {
        if (!cancelled) {
          setRoute({
            ...data,
            isDispatch: false,
            routeColor: "#2563eb",
            glowColor: "#60a5fa",
          });
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setRoute(null);
          setError(e.message);
        }
      });

    fetch(`${API}/compare?${q}&mode=${mode}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!cancelled) setCompare(Array.isArray(d) ? d : []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [points, algo, mode, appMode]);

  // Draw route and fit camera bounds
  useEffect(() => {
    const src = map.current && map.current.getSource("route");
    if (!src) return;

    const coords = route?.geometry?.coordinates;
    if (route && Array.isArray(coords) && coords.length > 0) {
      src.setData({
        type: "Feature",
        geometry: route.geometry,
        properties: {
          isDispatch: Boolean(route.isDispatch),
          routeColor: route.routeColor || "#2563eb",
          glowColor: route.glowColor || "#60a5fa",
        },
      });

      const bounds = coords.reduce(
        (bb, p) => bb.extend(p),
        new maplibregl.LngLatBounds(coords[0], coords[0])
      );

      map.current.fitBounds(bounds, {
        padding: { top: 100, bottom: 100, left: 375, right: 100 },
        maxZoom: 16,
        pitch: is3D ? 55 : 0,
        duration: 1200,
      });
    } else {
      src.setData(EMPTY);
    }
  }, [route, is3D]);

  const resetAll = () => {
    stopMovingAnimation();
    setPoints([]);
    setRoute(null);
    setCompare([]);
    setDispatchInfo(null);
    setError("");
  };

  const switchMode = (nextMode) => {
    setAppMode(nextMode);
    resetAll();
  };

  const selectDispatchCategory = (cat) => {
    setDispatchCategory(cat);
    setVisibleTypes((prev) => ({ ...prev, [cat]: true }));
    stopMovingAnimation();
    setRoute(null);
    setDispatchInfo(null);
    setError("");
    if (map.current?.getSource("route")) {
      map.current.getSource("route").setData(EMPTY);
    }
  };

  const toggleLayerVisibility = (type) => {
    setVisibleTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const activeProfile =
    SERVICE_PROFILES[dispatchCategory] || SERVICE_PROFILES.hospital;

  const hint =
    appMode === "dispatch"
      ? `Click anywhere to trigger a ${activeProfile.title} alert & panic ring.`
      : points.length === 0
      ? "Click the map to set the start"
      : points.length === 1
      ? "Click again to set the destination"
      : "Click anywhere to start a new route";

  return (
    <div
      style={{
        height: "100vh",
        position: "relative",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div ref={mapDiv} style={{ position: "absolute", inset: 0 }} />

      <div style={styles.panel}>
        <div style={styles.header}>
          <h2 style={{ margin: 0, letterSpacing: "-0.02em" }}>ORACLE</h2>
          <button onClick={toggle3D} style={styles.badgeBtn}>
            {is3D ? "3D View" : "2D View"}
          </button>
        </div>

        {/* MODE TOGGLE */}
        <div style={{ display: "flex", gap: 8, marginTop: 10, marginBottom: 10 }}>
          <button
            style={{
              ...styles.toggleBtn,
              ...(appMode === "route" ? styles.toggleActive : {}),
            }}
            onClick={() => switchMode("route")}
          >
            Standard Routing
          </button>
          <button
            style={{
              ...styles.toggleBtn,
              ...(appMode === "dispatch" ? styles.toggleActiveDispatch : {}),
            }}
            onClick={() => switchMode("dispatch")}
          >
            🚨 Dispatch
          </button>
        </div>

        {/* SEPARATE SERVICE LAYER VISIBILITY */}
        <div style={styles.layerBar}>
          {Object.entries(SERVICE_PROFILES).map(([key, prof]) => {
            const active = visibleTypes[key];
            const count = UNITS.filter((u) => u.type === key).length;
            return (
              <button
                key={key}
                onClick={() => toggleLayerVisibility(key)}
                style={{
                  ...styles.layerChip,
                  opacity: active ? 1 : 0.45,
                  borderColor: active ? prof.color : "#cbd5e1",
                }}
                title={`Show/hide ${prof.title} stations (${count})`}
              >
                {prof.emoji} {prof.badge} ({count})
              </button>
            );
          })}
        </div>

        <div style={{ ...styles.hint, marginTop: 10 }}>{hint}</div>

        {appMode === "route" && (
          <>
            <div style={styles.row}>
              <label style={{ flex: 1 }}>
                Algorithm
                <select
                  value={algo}
                  onChange={(e) => setAlgo(e.target.value)}
                  style={styles.select}
                >
                  <option value="astar">A*</option>
                  <option value="dijkstra">Dijkstra</option>
                  <option value="bfs">BFS (fewest segments)</option>
                  <option value="dfs">DFS (demo only)</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Optimize
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  style={styles.select}
                >
                  <option value="time">Fastest</option>
                  <option value="distance">Shortest</option>
                </select>
              </label>
            </div>

            {route && !route.isDispatch && (
              <div style={styles.statsBox}>
                <div style={styles.big}>
                  {route.time_min} min · {route.distance_km} km
                </div>
                <div style={styles.hint}>
                  {(route.explored ?? 0).toLocaleString()} nodes explored ·{" "}
                  {route.engine_ms ?? 0} ms in C++
                </div>
              </div>
            )}

            {compare.length > 0 && (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th>Algo</th>
                    <th>km</th>
                    <th>min</th>
                    <th>Explored</th>
                    <th>ms</th>
                  </tr>
                </thead>
                <tbody>
                  {compare.map((c) => (
                    <tr key={c.algo}>
                      <td style={{ fontWeight: 500 }}>{c.algo}</td>
                      <td>{c.distance_km}</td>
                      <td>{c.time_min}</td>
                      <td>{(c.explored ?? 0).toLocaleString()}</td>
                      <td>{c.engine_ms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {appMode === "dispatch" && (
          <div style={{ marginTop: 10 }}>
            {/* DISTINCT SERVICE SELECTOR */}
            <div style={styles.categoryGrid}>
              {Object.entries(SERVICE_PROFILES).map(([key, prof]) => {
                const selected = dispatchCategory === key;
                return (
                  <button
                    key={key}
                    onClick={() => selectDispatchCategory(key)}
                    style={{
                      ...styles.categoryCard,
                      borderColor: selected ? prof.color : "#cbd5e1",
                      background: selected ? prof.bgSoft : "#ffffff",
                    }}
                  >
                    <div style={{ fontSize: 16 }}>{prof.emoji}</div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: selected ? prof.color : "#334155",
                      }}
                    >
                      {prof.badge}
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={styles.divisionBanner}>
              Active Protocol: <strong>{activeProfile.title}</strong> · 6 Stations Ready
            </div>

            {dispatchInfo?.loading && (
              <div
                style={{
                  ...styles.hint,
                  color: activeProfile.color,
                  fontWeight: 700,
                  marginTop: 10,
                }}
              >
                Scanning 6 {activeProfile.unitLabel} stations via A*...
              </div>
            )}

            {dispatchInfo?.winner && !dispatchInfo.loading && (
              <>
                <div
                  style={{
                    ...styles.statsBox,
                    borderLeft: `4px solid ${activeProfile.color}`,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: activeProfile.color }}>
                    DISPATCHED {activeProfile.unitLabel.toUpperCase()} · {dispatchInfo.winner.code}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", marginTop: 2 }}>
                    {activeProfile.emoji} {dispatchInfo.winner.name}
                  </div>

                  {typeof dispatchInfo.winner.distance_km === "number" && (
                    <div style={{ fontSize: 13, marginTop: 4 }}>
                      Distance:{" "}
                      <strong>{dispatchInfo.winner.distance_km.toFixed(2)} km</strong>
                    </div>
                  )}
                  {typeof dispatchInfo.winner.time_min === "number" && (
                    <div style={{ fontSize: 13 }}>
                      ETA: <strong>{dispatchInfo.winner.time_min.toFixed(1)} min</strong>
                    </div>
                  )}

                  {/* Live en-route progress bar */}
                  <div style={{ marginTop: 8 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 11,
                        color: "#475569",
                        marginBottom: 3,
                      }}
                    >
                      <span>
                        {simProgress < 100 ? "En route to incident" : "Unit on scene"}
                      </span>
                      <strong>{simProgress}%</strong>
                    </div>
                    <div style={styles.progressTrack}>
                      <div
                        style={{
                          ...styles.progressFill,
                          width: `${simProgress}%`,
                          background: activeProfile.color,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {dispatchInfo.candidates?.length > 1 && (
                  <div style={styles.rankList}>
                    <div style={styles.rankHeader}>
                      {activeProfile.title} Fleet Queue
                    </div>
                    {dispatchInfo.candidates.map((c, idx) => (
                      <div key={c.id} style={styles.rankRow}>
                        <span>
                          #{idx + 1} <strong>{c.code}</strong> · {c.name}
                        </span>
                        <strong>{c.time_min.toFixed(1)}m</strong>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {error && (
          <div style={{ color: "#b91c1c", marginTop: 10, fontSize: 13 }}>
            {error}
          </div>
        )}

        <button onClick={resetAll} style={styles.button}>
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
    width: 325,
    maxHeight: "calc(100vh - 28px)",
    overflowY: "auto",
    padding: 16,
    background: "rgba(255, 255, 255, 0.88)",
    backdropFilter: "blur(12px)",
    WebkitBackdropFilter: "blur(12px)",
    border: "1px solid rgba(255, 255, 255, 0.65)",
    borderRadius: 14,
    boxShadow: "0 8px 32px rgba(15, 23, 42, 0.2)",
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
  layerBar: {
    display: "flex",
    gap: 6,
    flexWrap: "wrap",
  },
  layerChip: {
    background: "#fff",
    border: "1px solid #cbd5e1",
    borderRadius: 999,
    padding: "3px 8px",
    fontSize: 11,
    fontWeight: 600,
    cursor: "pointer",
    color: "#1e293b",
  },
  categoryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 6,
  },
  categoryCard: {
    padding: "8px 4px",
    borderRadius: 8,
    border: "1.5px solid #cbd5e1",
    cursor: "pointer",
    textAlign: "center",
    transition: "all 0.15s ease",
  },
  divisionBanner: {
    marginTop: 8,
    fontSize: 11.5,
    color: "#334155",
    background: "rgba(241, 245, 249, 0.85)",
    padding: "5px 8px",
    borderRadius: 6,
  },
  filterLabel: {
    display: "block",
    fontSize: 12,
    fontWeight: 600,
    color: "#334155",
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
    fontWeight: 400,
  },
  statsBox: {
    marginTop: 10,
    padding: "9px 11px",
    background: "rgba(241, 245, 249, 0.92)",
    borderRadius: 8,
  },
  progressTrack: {
    width: "100%",
    height: 6,
    borderRadius: 999,
    background: "#e2e8f0",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    transition: "width 0.08s linear",
  },
  rankList: {
    marginTop: 8,
    background: "rgba(248, 250, 252, 0.92)",
    borderRadius: 8,
    padding: "6px 8px",
    border: "1px solid #e2e8f0",
  },
  rankHeader: {
    fontSize: 11,
    fontWeight: 700,
    color: "#475569",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: "0.03em",
  },
  rankRow: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: 11,
    padding: "3px 0",
    borderBottom: "1px solid #f1f5f9",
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
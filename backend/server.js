// ====================================
// Flood Route Backend (CommonJS version)
// ====================================

const express = require("express");
const cors = require("cors");

// node-fetch ESM workaround
const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));

const app = express();
app.use(cors());
app.use(express.json());

// -------------------------------
// 1. TEST ROOT
// -------------------------------
app.get("/", (req, res) => {
  res.json({ message: "Backend running successfully ✔️" });
});

// -------------------------------
// 2. WEATHER API
// -------------------------------
app.get("/api/weather", async (req, res) => {
  try {
    const { lat, lon } = req.query;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;

    const r = await fetch(url);
    const data = await r.json();

    res.json(data);
  } catch (e) {
    console.error("Weather error:", e);
    res.status(500).json({ error: "Weather fetch failed" });
  }
});

// -------------------------------
// 3. GEOCODING API
// -------------------------------
app.get("/api/geocode", async (req, res) => {
  try {
    const { q } = req.query;
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      q
    )}`;

    const r = await fetch(url, {
      headers: { "User-Agent": "Flood-Route-App" }
    });

    const data = await r.json();
    res.json(data);
  } catch (e) {
    console.error("Geocode error:", e);
    res.status(500).json({ error: "Geocoding failed" });
  }
});

// -------------------------------
// 4. FLOOD GEOJSON
// -------------------------------
app.get("/api/floodzones", (req, res) => {
  const flood = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [77.213, 28.615],
              [77.216, 28.615],
              [77.216, 28.618],
              [77.213, 28.618],
              [77.213, 28.615]
            ]
          ]
        },
        properties: {}
      }
    ]
  };

  res.json({ geojson: flood });
});

// -------------------------------
// 5. OSRM ROUTE API
// -------------------------------
app.get("/api/route", async (req, res) => {
  try {
    const { start, end } = req.query;

    const [lat1, lon1] = start.split(",");
    const [lat2, lon2] = end.split(",");

    const s = `${lon1},${lat1}`; // OSRM requires lon,lat
    const e = `${lon2},${lat2}`;

    const url = `http://router.project-osrm.org/route/v1/driving/${s};${e}?overview=full&geometries=geojson&steps=true`;

    const r = await fetch(url);
    const data = await r.json();

    if (!data.routes || !data.routes[0])
      return res.status(400).json({ error: "No route found" });

    const route = data.routes[0];

    res.json({
      geometry: route.geometry,
      distance: route.distance,
      duration: route.duration,
      steps: route.legs[0]?.steps || []
    });
  } catch (e) {
    console.error("Route error:", e);
    res.status(500).json({ error: "Route fetch failed" });
  }
});

// -------------------------------
// START SERVER
// -------------------------------
app.listen(5000, () =>
  console.log("Backend running on port 5000 (CommonJS mode)")
);

// frontend/src/App.jsx
import React, { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, GeoJSON, useMap } from "react-leaflet";
import L from "leaflet";
import axios from "axios";
import * as turf from "@turf/turf";
import "leaflet/dist/leaflet.css";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";
import "leaflet-routing-machine";

import Sidebar from "./components/Sidebar";
import TurnByTurn from "./components/TurnByTurn";

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

function RoutingControl({ start, end }) {
  // fallback display when we don't have a custom routeGeo
  const map = useMap();
  const ref = useRef(null);

  useEffect(() => {
    if (!start || !end) return;
    if (ref.current) {
      try { map.removeControl(ref.current); } catch {}
      ref.current = null;
    }

    const control = L.Routing.control({
      waypoints: [L.latLng(start[0], start[1]), L.latLng(end[0], end[1])],
      router: L.Routing.osrmv1({ serviceUrl: "http://router.project-osrm.org/route/v1" }),
      show: false,
      addWaypoints: false,
      lineOptions: { styles: [{ color: "#00eaff", weight: 5 }] },
      createMarker: () => null
    }).addTo(map);

    ref.current = control;
    return () => {
      if (ref.current) try { map.removeControl(ref.current); } catch {}
    };
  }, [start, end, map]);

  return null;
}

export default function App() {
  const [center, setCenter] = useState([28.6139, 77.209]); // lat,lng
  const [start, setStart] = useState(null); // [lat, lng]
  const [end, setEnd] = useState(null);

  const [routeGeo, setRouteGeo] = useState(null); // GeoJSON geometry or Feature
  const [routeDistance, setRouteDistance] = useState(null); // meters
  const [routeDuration, setRouteDuration] = useState(null); // seconds
  const [routeSteps, setRouteSteps] = useState(null); // optional steps array
  const [routeIsRisky, setRouteIsRisky] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(false);

  const [floodGeo, setFloodGeo] = useState(null);
  const [weather, setWeather] = useState(null);

  const mapRef = useRef(null);

  // Load weather & flood for center
  useEffect(() => {
    (async () => {
      try {
        const [lat, lon] = center;
        const w = await axios.get(`${BACKEND}/api/weather?lat=${lat}&lon=${lon}`);
        const f = await axios.get(`${BACKEND}/api/floodzones?lat=${lat}&lon=${lon}`);
        setWeather(w.data);
        setFloodGeo(f.data.geojson);
      } catch (e) {
        console.error("fetch weather/flood error", e);
      }
    })();
  }, [center]);

  // Helper: safe conversion to Leaflet latlngs from GeoJSON LineString coords
  const geojsonToLatLngs = (geom) => {
    if (!geom || !geom.coordinates) return [];
    // OSRM returns [lng, lat] pairs; Leaflet wants [lat, lng]
    return geom.coordinates.map(coord => [coord[1], coord[0]]);
  };

  // Fit map to route bounds (safe)
  const fitMapToRoute = (geom) => {
    if (!mapRef.current || !geom || !geom.coordinates || geom.coordinates.length === 0) return;
    const latlngs = geojsonToLatLngs(geom);
    const bounds = L.latLngBounds(latlngs);
    try {
      mapRef.current.fitBounds(bounds, { padding: [60, 60] });
    } catch (e) {
      console.warn("fitBounds failed", e);
    }
  };

  // Fetch route from backend, set geometry + distance/duration + optional steps
  const fetchRoute = async (s, e) => {
    setLoadingRoute(true);
    try {
      // Backend expects start and end strings like "lat,lon" or "lng,lat"? we used lat,lng in UI.
      // Our backend expects start and end as "lat,lon" in previous versions; to be safe, convert to "lat,lon".
      const startStr = `${s[0]},${s[1]}`;
      const endStr = `${e[0]},${e[1]}`;

      const r = await axios.get(`${BACKEND}/api/route?start=${startStr}&end=${endStr}`);
      // Expect r.data.geometry, r.data.distance, r.data.duration, optional r.data.steps
      if (!r.data || !r.data.geometry) {
        console.warn("route response missing geometry", r.data);
        setRouteGeo(null);
        setRouteDistance(null);
        setRouteDuration(null);
        setRouteSteps(null);
        return null;
      }

      // If response gave geometry as object { type: "LineString", coordinates: [...] }, it's fine.
      const geom = r.data.geometry;
      // Normalize to GeoJSON Feature for safer handling by GeoJSON component
      const feature = { type: "Feature", properties: {}, geometry: geom };

      setRouteGeo(feature);
      setRouteDistance(Number(r.data.distance || 0));
      setRouteDuration(Number(r.data.duration || 0));
      setRouteSteps(r.data.steps || null);

      // fit map
      setTimeout(() => fitMapToRoute(geom), 100); // slight delay so map exists

      return feature;
    } catch (err) {
      console.error("fetchRoute error", err);
      setRouteGeo(null);
      setRouteDistance(null);
      setRouteDuration(null);
      setRouteSteps(null);
      return null;
    } finally {
      setLoadingRoute(false);
    }
  };

  // Analyze route vs flood polygons using turf (safe)
  const analyzeRouteRisk = (routeFeature, floodFeatureCollection) => {
    try {
      if (!routeFeature || !routeFeature.geometry || !floodFeatureCollection) return false;
      const line = turf.lineString(routeFeature.geometry.coordinates);
      for (const feat of floodFeatureCollection.features || []) {
        if (!feat || !feat.geometry) continue;
        const poly = turf.polygon(feat.geometry.coordinates);
        if (turf.booleanIntersects(line, poly) || turf.booleanCrosses(line, poly)) {
          return true;
        }
      }
      return false;
    } catch (e) {
      console.error("turf analysis error", e);
      return false;
    }
  };

  // Public API: compute route, analyze risk, update UI
  const computeRouteAndAnalyze = async () => {
    if (!start || !end) return alert("Set both start and end");
    const feature = await fetchRoute(start, end);
    if (!feature) return;
    const risky = analyzeRouteRisk(feature, floodGeo);
    setRouteIsRisky(Boolean(risky));
  };

  // Small helpers for UI
  const formatDistance = (meters) => {
    if (meters == null) return "--";
    if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
    return `${Math.round(meters)} m`;
  };
  const formatDuration = (sec) => {
    if (sec == null) return "--";
    const mins = Math.round(sec / 60);
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    const rmins = mins % 60;
    return `${hours} h ${rmins} m`;
  };

  // Recenter helper (centers on route midpoint or start)
  const recenter = () => {
    if (routeGeo && routeGeo.geometry && routeGeo.geometry.coordinates.length) {
      fitMapToRoute(routeGeo.geometry);
    } else if (start) {
      setCenter(start);
      if (mapRef.current) mapRef.current.setView(start, 13);
    }
  };

  // detect browser geolocation
  const detectMyLocation = () => {
    if (!navigator.geolocation) return alert("Geolocation not supported");
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      setCenter([lat, lon]);
      if (mapRef.current) mapRef.current.setView([lat, lon], 14);
    }, err => {
      alert("Location access denied");
    });
  };

  return (
    <div className="flex h-screen">
      <Sidebar
        start={start}
        end={end}
        weather={weather}
        onSetStart={(latlon) => { setStart(latlon); setCenter(latlon); }}
        onSetEnd={(latlon) => { setEnd(latlon); setCenter(latlon); }}
        onComputeRoute={computeRouteAndAnalyze}
        routeIsRisky={routeIsRisky}
        loadingRoute={loadingRoute}
        setCenter={setCenter}
      />

      <div className="flex-1 relative">
        {/* small floating controls */}
        <div style={{ position: "absolute", right: 18, top: 18, zIndex: 50 }}>
          <div style={{ background: "rgba(0,0,0,0.55)", padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.06)", color: "white" }}>
            {routeIsRisky ? <span style={{ color: "#ff7b7b", fontWeight: 700 }}>⚠ Flood on route</span> : <span style={{ color: "#9fefff", fontWeight: 700 }}>✓ Route clear</span>}
          </div>
        </div>

        {/* trip details card (Google Maps style) */}
        {routeDistance != null && routeDuration != null && (
          <div style={{ position: "absolute", right: 18, top: 80, zIndex: 50 }}>
            <div style={{ background: "rgba(0,0,0,0.6)", padding: 14, borderRadius: 12, width: 260, color: "#fff", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#00eaff", marginBottom: 8 }}>Trip details</div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <div style={{ color: "#cfd8dc" }}>Distance</div>
                <div style={{ fontWeight: 700 }}>{formatDistance(routeDistance)}</div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div style={{ color: "#cfd8dc" }}>Estimated time</div>
                <div style={{ fontWeight: 700 }}>{formatDuration(routeDuration)}</div>
              </div>
            </div>
          </div>
        )}

        {/* Map */}
        <MapContainer
          center={center}
          zoom={13}
          style={{ width: "100%", height: "100%" }}
          whenCreated={map => { mapRef.current = map; }}
        >
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

          {start && <Marker position={start}><Popup>Start</Popup></Marker>}
          {end && <Marker position={end}><Popup>End</Popup></Marker>}

          {/* Flood polygons */}
          {floodGeo && floodGeo.features && floodGeo.features.length > 0 && (
            <GeoJSON data={floodGeo} style={() => ({ color: "#ff3b3b", fillColor: "#ff6b6b", fillOpacity: 0.25, weight: 1 })} />
          )}

          {/* Route rendering - safe checks */}
          {routeGeo && routeGeo.geometry && Array.isArray(routeGeo.geometry.coordinates) && routeGeo.geometry.coordinates.length > 1 ? (
            <GeoJSON data={routeGeo} style={() => ({ color: routeIsRisky ? "#ff3b3b" : "#00eaff", weight: 5 })} />
          ) : (
            /* fallback to routing machine if start+end present and no custom geo */
            start && end && <RoutingControl start={start} end={end} />
          )}
        </MapContainer>

        {/* bottom-left buttons: recenter & geolocate */}
        <div style={{ position: "absolute", left: 18, bottom: 18, zIndex: 50, display: "flex", gap: 8 }}>
          <button onClick={recenter} style={{ padding: "10px 12px", borderRadius: 10, background: "rgba(0,0,0,0.6)", color: "#fff", border: "1px solid rgba(255,255,255,0.06)" }}>Recenter</button>
          <button onClick={detectMyLocation} style={{ padding: "10px 12px", borderRadius: 10, background: "rgba(0,0,0,0.6)", color: "#fff", border: "1px solid rgba(255,255,255,0.06)" }}>My location</button>
        </div>

        {/* Turn-by-turn panel (if available) */}
        {routeSteps && routeSteps.length > 0 && (
          <div style={{ position: "absolute", left: 18, top: 18, zIndex: 50 }}>
            <TurnByTurn steps={routeSteps} />
          </div>
        )}
      </div>
    </div>
  );
}

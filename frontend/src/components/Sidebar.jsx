// frontend/src/components/Sidebar.jsx
import React, { useState } from "react";
import axios from "axios";
import { Search, MapPin, Navigation, CloudRain } from "lucide-react";

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

export default function Sidebar({
  start, end, weather,
  onSetStart, onSetEnd,
  onComputeRoute, onTryAvoid,
  routeIsRisky, loadingRoute, setCenter
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);

  const search = async () => {
    if (!q.trim()) return;
    try {
      const r = await axios.get(`${BACKEND}/api/geocode?q=${encodeURIComponent(q)}`);
      setResults(r.data || []);
    } catch (e) {
      console.error(e);
      alert("Search failed");
    }
  };

  return (
    <aside className="w-96 bg-black/50 backdrop-blur-lg p-6 border-r border-white/5 overflow-y-auto">
      <h1 className="text-2xl font-bold text-primary mb-4">Flood Route — Ultra</h1>

      <div className="mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-3 text-primary" size={18} />
          <input
            className="w-full pl-10 p-3 rounded-lg bg-white/6 placeholder:text-white/60"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search places (Nominatim)"
            onKeyDown={(e) => { if (e.key === "Enter") search(); }}
          />
        </div>
        <button className="mt-3 w-full py-2 rounded-lg bg-primary text-black font-semibold" onClick={search}>
          Search
        </button>
      </div>

      {results.length > 0 && (
        <div className="mb-4 bg-white/5 p-3 rounded-md max-h-48 overflow-y-auto">
          {results.map((r, i) => (
            <div key={i} className="p-2 border-b border-white/6 last:border-0">
              <div className="text-sm mb-2">{r.display_name}</div>
              <div className="flex gap-2">
                <button className="px-2 py-1 text-sm rounded bg-white/6" onClick={() => { onSetStart([parseFloat(r.lat), parseFloat(r.lon)]); setCenter([parseFloat(r.lat), parseFloat(r.lon)]); setResults([]); }}>
                  Set Start
                </button>
                <button className="px-2 py-1 text-sm rounded bg-white/6" onClick={() => { onSetEnd([parseFloat(r.lat), parseFloat(r.lon)]); setCenter([parseFloat(r.lat), parseFloat(r.lon)]); setResults([]); }}>
                  Set End
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="p-4 bg-white/5 rounded-lg mb-4">
        <h3 className="text-primary font-semibold">Selected</h3>
        <p className="text-sm mt-2"><MapPin className="inline mr-2" /> <b>Start:</b> {start ? start.join(", ") : "Not set"}</p>
        <p className="text-sm mt-1"><MapPin className="inline mr-2" /> <b>End:</b> {end ? end.join(", ") : "Not set"}</p>

        <div className="mt-3 grid grid-cols-1 gap-2">
          <button className="py-2 rounded-lg bg-gradient-to-r from-primary to-cyan-400 text-black font-semibold" onClick={onComputeRoute}>
            <Navigation className="inline mr-2" size={16} /> Find Safest Route
          </button>

          <button className="py-2 rounded-lg border border-white/10 text-white" onClick={onTryAvoid}>
            Try Avoid Flood Zones
          </button>
        </div>

        {loadingRoute && <div className="mt-2 text-sm text-white/80">Computing route...</div>}
        {routeIsRisky && <div className="mt-2 text-sm text-red-400">Route intersects flood zones — take caution.</div>}
      </div>

      <div className="p-4 bg-white/5 rounded-lg mb-4">
        <h3 className="text-primary font-semibold">Weather</h3>
        {weather ? (
          <div className="mt-2 text-sm">
            <div><CloudRain className="inline mr-2" /> Temp: {weather.current_weather.temperature}°C</div>
            <div className="mt-1"><CloudRain className="inline mr-2" /> Max precip (24h): {weather.hourly ? Math.max(...weather.hourly.precipitation.slice(0,24)) : "n/a"} mm</div>
          </div>
        ) : <div className="mt-2 text-sm">Loading...</div>}
      </div>

      <footer className="text-xs text-white/60 mt-6">
        <div>Built with OpenStreetMap · Open-Meteo · OSRM (demo)</div>
        <div className="mt-2">Note: flood zones are simulated from precipitation forecast (demo).</div>
      </footer>
    </aside>
  );
}

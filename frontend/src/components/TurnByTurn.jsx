// frontend/src/components/TurnByTurn.jsx
import React from "react";

export default function TurnByTurn({ steps }) {
  if (!steps || steps.length === 0) return null;
  return (
    <div style={{ background: "rgba(0,0,0,0.6)", color: "#fff", padding: 10, borderRadius: 10, maxHeight: 300, overflowY: "auto", width: 320 }}>
      <div style={{ fontWeight: 700, color: "#00eaff", marginBottom: 8 }}>Directions</div>
      <ol style={{ paddingLeft: 16 }}>
        {steps.map((s, i) => (
          <li key={i} style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 13 }}>{s.maneuver && s.maneuver.instruction ? s.maneuver.instruction : s.name || s.ref || s.mode}</div>
            <div style={{ fontSize: 12, color: "#cfd8dc" }}>{Math.round(s.distance)} m</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* Crisp 16x16 pixel-art SVG icons for all 7 weapons and 7 armors. */

const GEAR_ICONS = {
  // --- Weapons ---
  sword: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="12" y="1" width="2" height="2" fill="#e5eef8"/>
    <rect x="11" y="2" width="2" height="2" fill="#cbd5e1"/>
    <rect x="9" y="4" width="3" height="2" fill="#e5eef8"/>
    <rect x="7" y="6" width="3" height="2" fill="#cbd5e1"/>
    <rect x="5" y="8" width="3" height="2" fill="#94a3b8"/>
    <rect x="3" y="7" width="2" height="2" fill="#f6c453"/>
    <rect x="5" y="9" width="2" height="2" fill="#f6c453"/>
    <rect x="7" y="11" width="2" height="2" fill="#d97706"/>
    <rect x="3" y="10" width="2" height="2" fill="#7c4a21"/>
    <rect x="2" y="11" width="2" height="2" fill="#5c3415"/>
    <rect x="1" y="13" width="2" height="2" fill="#f6c453"/>
  </svg>`,

  bow: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="1" width="2" height="2" fill="#9a6332"/>
    <rect x="3" y="3" width="2" height="3" fill="#7c4a21"/>
    <rect x="2" y="6" width="2" height="4" fill="#9a6332"/>
    <rect x="3" y="10" width="2" height="3" fill="#7c4a21"/>
    <rect x="4" y="13" width="2" height="2" fill="#9a6332"/>
    <rect x="6" y="2" width="1" height="12" fill="#e2e8f0"/>
    <rect x="5" y="7" width="8" height="2" fill="#d9a066"/>
    <rect x="12" y="6" width="2" height="4" fill="#cbd5e1"/>
    <rect x="14" y="7" width="1" height="2" fill="#f8fafc"/>
    <rect x="4" y="6" width="2" height="1" fill="#e94560"/>
    <rect x="4" y="9" width="2" height="1" fill="#e94560"/>
  </svg>`,

  "magic wand": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="11" y="1" width="2" height="2" fill="#67e8f9"/>
    <rect x="10" y="2" width="4" height="2" fill="#22d3ee"/>
    <rect x="11" y="4" width="2" height="2" fill="#f6c453"/>
    <rect x="9" y="5" width="2" height="2" fill="#7c4a21"/>
    <rect x="7" y="7" width="2" height="2" fill="#9a6332"/>
    <rect x="5" y="9" width="2" height="2" fill="#7c4a21"/>
    <rect x="3" y="11" width="2" height="2" fill="#5c3415"/>
    <rect x="2" y="13" width="2" height="2" fill="#f6c453"/>
    <rect x="8" y="1" width="1" height="2" fill="#fef08a"/>
    <rect x="14" y="4" width="1" height="2" fill="#fef08a"/>
  </svg>`,

  lute: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="11" y="1" width="3" height="2" fill="#5c3415"/>
    <rect x="9" y="3" width="3" height="2" fill="#7c4a21"/>
    <rect x="7" y="5" width="3" height="2" fill="#9a6332"/>
    <rect x="4" y="6" width="5" height="6" fill="#d97706"/>
    <rect x="3" y="7" width="7" height="5" fill="#b45309"/>
    <rect x="2" y="9" width="7" height="4" fill="#d97706"/>
    <rect x="3" y="12" width="5" height="2" fill="#92400e"/>
    <rect x="5" y="8" width="2" height="2" fill="#2b1708"/>
    <rect x="6" y="7" width="1" height="5" fill="#fef3c7"/>
    <rect x="7" y="6" width="1" height="5" fill="#fde68a"/>
  </svg>`,

  dagger: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="11" y="2" width="3" height="2" fill="#e2e8f0"/>
    <rect x="9" y="4" width="3" height="2" fill="#cbd5e1"/>
    <rect x="7" y="6" width="3" height="2" fill="#94a3b8"/>
    <rect x="5" y="7" width="4" height="2" fill="#e94560"/>
    <rect x="6" y="9" width="2" height="2" fill="#475569"/>
    <rect x="4" y="10" width="2" height="2" fill="#1e293b"/>
    <rect x="2" y="12" width="2" height="2" fill="#94a3b8"/>
  </svg>`,

  "Crystal Ball": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="5" y="2" width="6" height="2" fill="#67e8f9"/>
    <rect x="3" y="4" width="10" height="5" fill="#8b5cf6"/>
    <rect x="4" y="3" width="8" height="7" fill="#a78bfa"/>
    <rect x="5" y="4" width="3" height="2" fill="#e0f2fe"/>
    <rect x="7" y="6" width="3" height="2" fill="#22d3ee"/>
    <rect x="4" y="10" width="8" height="2" fill="#f6c453"/>
    <rect x="3" y="12" width="10" height="2" fill="#b45309"/>
  </svg>`,

  "Empty Handed": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="5" width="2" height="4" fill="#f6c29b"/>
    <rect x="6" y="4" width="2" height="5" fill="#fbd3b4"/>
    <rect x="8" y="4" width="2" height="5" fill="#f6c29b"/>
    <rect x="10" y="5" width="2" height="4" fill="#e3a67d"/>
    <rect x="3" y="8" width="9" height="4" fill="#f6c29b"/>
    <rect x="4" y="11" width="7" height="3" fill="#e3a67d"/>
    <rect x="2" y="7" width="3" height="3" fill="#fbd3b4"/>
  </svg>`,

  // --- Armors ---
  "Suit of Armor": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="2" width="8" height="3" fill="#cfdbe8"/>
    <rect x="2" y="4" width="12" height="3" fill="#469e2f"/>
    <rect x="4" y="5" width="8" height="7" fill="#73cd4b"/>
    <rect x="5" y="6" width="2" height="3" fill="#9be85d"/>
    <rect x="7" y="4" width="2" height="8" fill="#cfdbe8"/>
    <rect x="4" y="10" width="8" height="2" fill="#6b3a19"/>
    <rect x="7" y="10" width="2" height="2" fill="#ffd24c"/>
    <rect x="6" y="2" width="4" height="2" fill="#e84152"/>
  </svg>`,

  "Leather Tunic": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="2" width="8" height="2" fill="#92400e"/>
    <rect x="2" y="4" width="12" height="3" fill="#b45309"/>
    <rect x="4" y="5" width="8" height="8" fill="#7c4a21"/>
    <rect x="7" y="4" width="2" height="6" fill="#d97706"/>
    <rect x="4" y="10" width="8" height="2" fill="#451a03"/>
    <rect x="7" y="10" width="2" height="2" fill="#f6c453"/>
    <rect x="5" y="6" width="2" height="3" fill="#9a6332"/>
  </svg>`,

  "Magic Robes": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="5" y="1" width="6" height="3" fill="#2563eb"/>
    <rect x="3" y="4" width="10" height="3" fill="#1d4ed8"/>
    <rect x="4" y="7" width="8" height="7" fill="#2563eb"/>
    <rect x="3" y="11" width="10" height="3" fill="#1e40af"/>
    <rect x="7" y="3" width="2" height="11" fill="#f6c453"/>
    <rect x="5" y="6" width="1" height="1" fill="#fef08a"/>
    <rect x="10" y="9" width="1" height="1" fill="#67e8f9"/>
  </svg>`,

  "Fine Clothes": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="2" width="8" height="2" fill="#f8fafc"/>
    <rect x="2" y="4" width="12" height="3" fill="#be123c"/>
    <rect x="4" y="6" width="8" height="7" fill="#e11d48"/>
    <rect x="6" y="4" width="4" height="2" fill="#f6c453"/>
    <rect x="7" y="6" width="2" height="7" fill="#f6c453"/>
    <rect x="4" y="10" width="8" height="2" fill="#881337"/>
  </svg>`,

  "Hooded Cloak": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="5" y="1" width="6" height="4" fill="#334155"/>
    <rect x="6" y="3" width="4" height="3" fill="#0f172a"/>
    <rect x="3" y="5" width="10" height="3" fill="#1e293b"/>
    <rect x="2" y="8" width="12" height="5" fill="#334155"/>
    <rect x="4" y="11" width="8" height="3" fill="#0f172a"/>
    <rect x="6" y="5" width="4" height="2" fill="#e94560"/>
  </svg>`,

  "Clairvoyant Shawl": `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="2" width="8" height="3" fill="#7c3aed"/>
    <rect x="2" y="5" width="12" height="4" fill="#6d28d9"/>
    <rect x="4" y="9" width="8" height="4" fill="#5b21b6"/>
    <rect x="6" y="12" width="4" height="2" fill="#f6c453"/>
    <rect x="7" y="5" width="2" height="2" fill="#67e8f9"/>
    <rect x="3" y="7" width="1" height="2" fill="#f6c453"/>
    <rect x="12" y="7" width="1" height="2" fill="#f6c453"/>
  </svg>`,

  Nudity: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="5" y="2" width="6" height="3" fill="#f6c29b"/>
    <rect x="3" y="5" width="10" height="3" fill="#fbd3b4"/>
    <rect x="1" y="7" width="14" height="5" fill="#111827"/>
    <rect x="2" y="8" width="3" height="3" fill="#f8fafc"/>
    <rect x="5" y="8" width="3" height="3" fill="#334155"/>
    <rect x="8" y="8" width="3" height="3" fill="#f8fafc"/>
    <rect x="11" y="8" width="3" height="3" fill="#475569"/>
    <rect x="4" y="12" width="8" height="2" fill="#e3a67d"/>
  </svg>`,
};

function getGearIcon(name) {
  return (
    GEAR_ICONS[name] ||
    `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="3" y="3" width="10" height="10" fill="#64748b"/>
      <rect x="6" y="6" width="4" height="4" fill="#f6c453"/>
    </svg>`
  );
}

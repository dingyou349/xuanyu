import React from "react";

export function ThothMajorArt({ sid, accent, secondary }: { sid: string; accent: string; secondary: string }) {
  const rays = (
    <g stroke={accent} strokeOpacity="0.22" strokeWidth="0.9">
      {[0, 30, 60, 90, 120, 150].map((deg) => (
        <line key={deg} x1="60" y1="18" x2="60" y2="138" transform={`rotate(${deg} 60 78)`} />
      ))}
    </g>
  );

  switch (sid) {
    case "the_fool":
      return (
        <g>
          {rays}
          <path d="M60 78 C60 50,92 50,92 78 C92 114,24 114,24 72 C24 34,98 28,98 78" fill="none" stroke={accent} strokeWidth="2.1" />
          <path d="M60 32 L72 48 L60 44 L48 48 Z" fill={secondary} fillOpacity="0.75" stroke={accent} strokeWidth="1.2" />
          <circle cx="60" cy="78" r="10" fill={accent} fillOpacity="0.28" stroke="#FFF4D2" strokeWidth="1.5" />
          <path d="M35 124 Q60 112 85 124" fill="none" stroke={secondary} strokeWidth="1.5" />
        </g>
      );
    case "the_magician":
      return (
        <g>
          {rays}
          {/* Winged Caduceus + infinity lemniscate */}
          <path d="M40 28 C48 20,56 36,60 28 C64 20,72 36,80 28 C72 20,64 36,60 28 C56 20,48 36,40 28 Z" fill="none" stroke="#FFF1C2" strokeWidth="1.6" />
          <line x1="60" y1="36" x2="60" y2="132" stroke={accent} strokeWidth="2.6" />
          <path d="M60 44 C36 34,22 40,18 52 C32 50,46 52,60 54 C74 52,88 50,102 52 C98 40,84 34,60 44 Z" fill={accent} fillOpacity="0.34" stroke={accent} strokeWidth="1.4" />
          <path d="M48 64 C72 74,48 88,72 98 C48 108,70 118,54 126" fill="none" stroke={secondary} strokeWidth="1.8" />
          <path d="M72 64 C48 74,72 88,48 98 C72 108,50 118,66 126" fill="none" stroke="#FFF1C2" strokeWidth="1.4" />
          <circle cx="60" cy="40" r="5" fill={accent} />
        </g>
      );
    case "high_priestess":
      return (
        <g>
          {/* Twin pillars + crystalline veil + triple moon + silver bow */}
          <rect x="20" y="24" width="12" height="108" fill={accent} fillOpacity="0.16" stroke={accent} strokeWidth="1.3" />
          <rect x="88" y="24" width="12" height="108" fill={secondary} fillOpacity="0.16" stroke={secondary} strokeWidth="1.3" />
          <path d="M32 38 L88 118 M88 38 L32 118" stroke={accent} strokeOpacity="0.35" strokeWidth="1" />
          <circle cx="60" cy="44" r="11" fill={secondary} fillOpacity="0.26" stroke="#E5F1FF" strokeWidth="1.5" />
          <path d="M42 44 A11 11 0 0 1 49 34 A9 9 0 0 0 49 54 A11 11 0 0 1 42 44 Z" fill="#E5F1FF" />
          <path d="M78 44 A11 11 0 0 0 71 34 A9 9 0 0 1 71 54 A11 11 0 0 0 78 44 Z" fill="#E5F1FF" />
          <path d="M36 96 Q60 66 84 96" fill="none" stroke={accent} strokeWidth="2.2" />
          <line x1="60" y1="62" x2="60" y2="124" stroke="#E5F1FF" strokeWidth="1.6" />
          <polygon points="60,57 55,66 65,66" fill="#E5F1FF" />
        </g>
      );
    case "the_empress":
      return (
        <g>
          {rays}
          <circle cx="60" cy="64" r="24" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="2.2" />
          <line x1="60" y1="88" x2="60" y2="128" stroke={accent} strokeWidth="2.4" />
          <line x1="44" y1="108" x2="76" y2="108" stroke={accent} strokeWidth="2.4" />
          <path d="M38 30 L48 22 L60 30 L72 22 L82 30" fill="none" stroke="#F8E7B4" strokeWidth="1.7" />
          <path d="M44 64 C52 50,68 50,76 64 C68 78,52 78,44 64 Z" fill={secondary} fillOpacity="0.45" stroke="#F8E7B4" strokeWidth="1.2" />
        </g>
      );
    case "the_emperor":
      return (
        <g>
          {rays}
          <polygon points="60,22 98,78 60,134 22,78" fill={accent} fillOpacity="0.16" stroke={accent} strokeWidth="1.6" />
          {/* Aries ram horns + imperial orb */}
          <path d="M60 80 C60 44,28 36,28 56 C28 66,40 68,44 60" fill="none" stroke="#FFD6A0" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M60 80 C60 44,92 36,92 56 C92 66,80 68,76 60" fill="none" stroke="#FFD6A0" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="60" cy="96" r="14" fill={accent} fillOpacity="0.38" stroke="#FFD6A0" strokeWidth="1.7" />
          <line x1="60" y1="82" x2="60" y2="110" stroke="#FFD6A0" strokeWidth="1.4" />
          <line x1="46" y1="96" x2="74" y2="96" stroke="#FFD6A0" strokeWidth="1.4" />
        </g>
      );
    case "the_hierophant":
      return (
        <g>
          {/* Nested Hexagram & Pentagram + Sanctum Key */}
          <polygon points="60,24 96,86 24,86" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.8" />
          <polygon points="60,116 96,54 24,54" fill={secondary} fillOpacity="0.16" stroke={secondary} strokeWidth="1.8" />
          <polygon points="60,52 65,67 80,67 68,76 72,90 60,82 48,90 52,76 40,67 55,67" fill={accent} fillOpacity="0.45" stroke="#FFF2CC" strokeWidth="1.2" />
          <line x1="60" y1="116" x2="60" y2="136" stroke="#FFF2CC" strokeWidth="2.2" />
          <line x1="50" y1="126" x2="70" y2="126" stroke="#FFF2CC" strokeWidth="2" />
        </g>
      );
    case "the_lovers":
      return (
        <g>
          {/* Twin union circles + alchemical Grail + royal lance */}
          <circle cx="44" cy="76" r="24" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="1.7" />
          <circle cx="76" cy="76" r="24" fill={secondary} fillOpacity="0.22" stroke={secondary} strokeWidth="1.7" />
          <line x1="60" y1="22" x2="60" y2="134" stroke="#FFF1C2" strokeWidth="1.6" />
          <polygon points="60,20 55,32 65,32" fill="#FFF1C2" />
          <path d="M46 106 H74 C72 120,66 124,60 126 C54 124,48 120,46 106 Z" fill={accent} fillOpacity="0.4" stroke="#FFF1C2" strokeWidth="1.4" />
          <ellipse cx="60" cy="76" rx="8" ry="14" fill="#FFF1C2" fillOpacity="0.3" stroke="#FFF1C2" strokeWidth="1.3" />
        </g>
      );
    case "the_chariot":
      return (
        <g>
          {/* Starry canopy + revolving Grail + armored chariot wheel */}
          <path d="M22 46 Q60 18 98 46 L92 114 H28 Z" fill={accent} fillOpacity="0.12" stroke={accent} strokeWidth="1.4" />
          <circle cx="60" cy="86" r="22" fill="none" stroke="#F8E2B0" strokeWidth="2" />
          <circle cx="60" cy="86" r="8" fill={accent} fillOpacity="0.45" stroke="#F8E2B0" strokeWidth="1.3" />
          {[0, 45, 90, 135].map((a) => (
            <line key={a} x1="60" y1="64" x2="60" y2="108" stroke={accent} strokeWidth="1.4" transform={`rotate(${a} 60 86)`} />
          ))}
          <path d="M46 42 H74 L66 58 H54 Z" fill={secondary} fillOpacity="0.6" stroke="#F8E2B0" strokeWidth="1.3" />
        </g>
      );
    case "strength":
      return (
        <g>
          {rays}
          {/* Thoth XI Lust: Blazing solar chalice + scarlet flame serpent */}
          <circle cx="60" cy="74" r="30" fill={accent} fillOpacity="0.22" stroke={accent} strokeWidth="1.8" strokeDasharray="5 3" />
          <path d="M42 48 H78 C76 68,67 78,60 80 C53 78,44 68,42 48 Z" fill={accent} fillOpacity="0.52" stroke="#FFE9AE" strokeWidth="1.7" />
          <line x1="60" y1="80" x2="60" y2="104" stroke="#FFE9AE" strokeWidth="2.4" />
          <path d="M44 108 H76" stroke="#FFE9AE" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M28 122 C44 108,76 134,94 116" fill="none" stroke={secondary} strokeWidth="2.6" strokeLinecap="round" />
          <polygon points="60,24 64,37 77,37 66,44 70,56 60,48 50,56 54,44 43,37 56,37" fill="#FFE9AE" fillOpacity="0.85" />
        </g>
      );
    case "the_hermit":
      return (
        <g>
          {/* Radiant lantern star illuminating geometric peak */}
          <polygon points="60,26 98,128 22,128" fill={accent} fillOpacity="0.12" stroke={accent} strokeOpacity="0.55" strokeWidth="1.4" />
          <polygon points="60,52 78,72 60,104 42,72" fill={accent} fillOpacity="0.28" stroke="#FFF0BE" strokeWidth="1.8" />
          <polygon points="60,58 63,70 75,73 63,76 60,88 57,76 45,73 57,70" fill="#FFF4D2" />
          <circle cx="60" cy="73" r="22" fill="none" stroke="#FFF0BE" strokeOpacity="0.4" strokeDasharray="3 3" />
        </g>
      );
    case "wheel_of_fortune":
      return (
        <g>
          <circle cx="60" cy="78" r="38" fill={accent} fillOpacity="0.16" stroke={accent} strokeWidth="2.2" />
          <circle cx="60" cy="78" r="26" fill="none" stroke="#F8E2B0" strokeWidth="1.3" />
          <circle cx="60" cy="78" r="10" fill={secondary} fillOpacity="0.65" stroke="#F8E2B0" strokeWidth="1.5" />
          {Array.from({ length: 10 }, (_, i) => i * 36).map((a) => (
            <line key={a} x1="60" y1="40" x2="60" y2="68" stroke="#F8E2B0" strokeWidth="1.3" transform={`rotate(${a} 60 78)`} />
          ))}
          <polyline points="22,28 40,42 32,48 48,60" fill="none" stroke="#FFE9A8" strokeWidth="1.5" />
          <polyline points="98,128 80,114 88,108 72,96" fill="none" stroke="#FFE9A8" strokeWidth="1.5" />
        </g>
      );
    case "justice":
      return (
        <g>
          {/* Thoth VIII Adjustment: Diamond symmetry + vertical sword + twin scales */}
          <polygon points="60,20 100,78 60,136 20,78" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="1.5" />
          <line x1="60" y1="22" x2="60" y2="134" stroke="#E9FFF1" strokeWidth="2.4" />
          <line x1="28" y1="64" x2="92" y2="64" stroke="#F6E2B3" strokeWidth="1.8" />
          <path d="M28 64 L20 92 H36 Z M92 64 L84 92 H100 Z" fill={secondary} fillOpacity="0.35" stroke="#F6E2B3" strokeWidth="1.3" />
          <circle cx="60" cy="64" r="6" fill={accent} stroke="#E9FFF1" strokeWidth="1.3" />
        </g>
      );
    case "hanged_man":
      return (
        <g>
          {/* Pelagic grid + inverted Ankh cross & radiant halo */}
          <g stroke={accent} strokeOpacity="0.22" strokeWidth="0.8">
            {[32, 46, 60, 74, 88].map((x) => <line key={x} x1={x} y1="24" x2={x} y2="132" />)}
            {[42, 60, 78, 96, 114].map((y) => <line key={y} x1="22" y1={y} x2="98" y2={y} />)}
          </g>
          <line x1="28" y1="36" x2="92" y2="36" stroke="#C8E4FF" strokeWidth="2.4" />
          <line x1="60" y1="36" x2="60" y2="96" stroke="#C8E4FF" strokeWidth="2.4" />
          <line x1="40" y1="66" x2="80" y2="66" stroke={accent} strokeWidth="2" />
          <circle cx="60" cy="112" r="14" fill={accent} fillOpacity="0.35" stroke="#E6F4FF" strokeWidth="1.8" />
          <circle cx="60" cy="112" r="5" fill="#E6F4FF" />
        </g>
      );
    case "death":
      return (
        <g>
          {/* Sweeping crescent scythe + starry eclipse + rising phoenix lotus */}
          <path d="M30 40 C58 24,96 42,96 76 C84 52,58 46,34 56 Z" fill={accent} fillOpacity="0.45" stroke="#C8FFF4" strokeWidth="1.6" />
          <line x1="34" y1="42" x2="78" y2="130" stroke="#F4E2B6" strokeWidth="2.2" />
          <circle cx="60" cy="84" r="16" fill="#0B1218" stroke={accent} strokeWidth="1.6" />
          <path d="M44 122 Q60 98 76 122 Q60 112 44 122 Z" fill={secondary} fillOpacity="0.6" stroke="#F4E2B6" strokeWidth="1.2" />
        </g>
      );
    case "temperance":
      return (
        <g>
          {/* Thoth XIV Art: Rainbow arch + alchemical cauldron + fire/water streams */}
          <path d="M22 72 A38 38 0 0 1 98 72" fill="none" stroke={accent} strokeWidth="3.2" />
          <path d="M28 72 A32 32 0 0 1 92 72" fill="none" stroke={secondary} strokeWidth="2.4" />
          <path d="M34 72 A26 26 0 0 1 86 72" fill="none" stroke="#F8E2B0" strokeWidth="1.6" />
          <path d="M38 88 H82 C82 114,72 124,60 126 C48 124,38 114,38 88 Z" fill={accent} fillOpacity="0.32" stroke="#F8E2B0" strokeWidth="1.8" />
          <polygon points="60,54 70,74 50,74" fill="#F8E2B0" fillOpacity="0.7" />
          <polygon points="60,82 70,62 50,62" fill={secondary} fillOpacity="0.45" />
        </g>
      );
    case "the_devil":
      return (
        <g>
          {/* Indigo pentagram peak + third eye + twin horns */}
          <polygon points="60,24 98,128 22,128" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.6" />
          <path d="M32 42 C34 62,48 66,60 66 C72 66,86 62,88 42" fill="none" stroke="#F2D79A" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M36 86 Q60 68 84 86 Q60 104 36 86 Z" fill={accent} fillOpacity="0.4" stroke="#F2D79A" strokeWidth="1.7" />
          <circle cx="60" cy="86" r="7" fill="#F2D79A" />
          <circle cx="60" cy="86" r="3" fill="#14111E" />
        </g>
      );
    case "the_tower":
      return (
        <g>
          {/* Shattering lightning bolt + citadel tower + open eye */}
          <rect x="44" y="64" width="32" height="66" fill={accent} fillOpacity="0.24" stroke={accent} strokeWidth="1.7" />
          <path d="M40 60 L48 48 L60 56 L72 48 L80 60 Z" fill="#FFD38E" fillOpacity="0.7" stroke="#FFD38E" strokeWidth="1.3" />
          <polyline points="98,22 68,50 82,54 46,84 58,86 24,116" fill="none" stroke="#FFF2B8" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M38 30 Q60 18 82 30 Q60 42 38 30 Z" fill={accent} fillOpacity="0.38" stroke="#FFF2B8" strokeWidth="1.3" />
          <circle cx="60" cy="30" r="4" fill="#FFF2B8" />
        </g>
      );
    case "the_star":
      return (
        <g>
          {rays}
          {/* Seven-pointed Babalon star + twin spiral streams */}
          <polygon
            points="60,24 67,46 90,42 73,59 86,78 64,71 60,94 56,71 34,78 47,59 30,42 53,46"
            fill={accent}
            fillOpacity="0.45"
            stroke="#F6EAFF"
            strokeWidth="1.5"
          />
          <circle cx="60" cy="58" r="8" fill="#FFF6DC" />
          <path d="M26 112 C42 98,54 126,70 112 C82 102,90 112,96 106" fill="none" stroke={secondary} strokeWidth="2.1" />
          <path d="M26 124 C42 110,54 138,70 124 C82 114,90 124,96 118" fill="none" stroke="#F6EAFF" strokeWidth="1.4" />
        </g>
      );
    case "the_moon":
      return (
        <g>
          {/* Twin obsidian watchtowers + shadowed crescent + winding path + scarab */}
          <rect x="20" y="64" width="18" height="64" fill={accent} fillOpacity="0.28" stroke={accent} strokeWidth="1.4" />
          <rect x="82" y="64" width="18" height="64" fill={accent} fillOpacity="0.28" stroke={accent} strokeWidth="1.4" />
          <path d="M46 42 A18 18 0 1 0 74 42 A14 14 0 1 1 46 42 Z" fill="#F8E2B0" fillOpacity="0.82" />
          <path d="M60 128 C48 112,72 96,60 76" fill="none" stroke={secondary} strokeWidth="2.2" />
          <ellipse cx="60" cy="112" rx="11" ry="8" fill={accent} fillOpacity="0.55" stroke="#F8E2B0" strokeWidth="1.3" />
        </g>
      );
    case "the_sun":
      return (
        <g>
          {Array.from({ length: 12 }, (_, i) => i * 30).map((a) => (
            <polygon
              key={a}
              points="60,20 64,46 56,46"
              fill={a % 60 === 0 ? accent : "#FFE7A6"}
              fillOpacity="0.72"
              transform={`rotate(${a} 60 76)`}
            />
          ))}
          <circle cx="60" cy="76" r="24" fill={accent} fillOpacity="0.38" stroke="#FFF2C2" strokeWidth="2" />
          <circle cx="60" cy="76" r="12" fill="#FFF2C2" fillOpacity="0.78" />
          <path d="M26 122 H94" stroke="#FFF2C2" strokeWidth="1.6" strokeDasharray="4 3" />
        </g>
      );
    case "judgement":
      return (
        <g>
          {/* Thoth XX The Aeon: Arch of Nuit + Winged Solar Disk + Horus Fire Prism */}
          <path d="M18 58 Q60 14 102 58" fill="none" stroke="#D8C4FF" strokeWidth="2.2" />
          <path d="M28 52 C42 44,50 48,60 52 C70 48,78 44,92 52 C80 60,70 60,60 56 C50 60,40 60,28 52 Z" fill={accent} fillOpacity="0.62" stroke="#FFE7A6" strokeWidth="1.3" />
          <circle cx="60" cy="52" r="7" fill="#FFE7A6" />
          <polygon points="60,66 94,124 26,124" fill={accent} fillOpacity="0.3" stroke={accent} strokeWidth="2" />
          <polygon points="60,82 78,114 42,114" fill="#FFE7A6" fillOpacity="0.45" />
        </g>
      );
    case "the_world":
    default:
      return (
        <g>
          {/* Thoth XXI The Universe: Cosmic starry ellipse + world eye + four elemental corner sigils */}
          <ellipse cx="60" cy="78" rx="32" ry="48" fill={accent} fillOpacity="0.16" stroke={accent} strokeWidth="2" />
          <ellipse cx="60" cy="78" rx="22" ry="36" fill="none" stroke="#F6E2B3" strokeWidth="1.2" strokeDasharray="3 3" />
          <path d="M40 78 Q60 62 80 78 Q60 94 40 78 Z" fill={secondary} fillOpacity="0.5" stroke="#F6E2B3" strokeWidth="1.5" />
          <circle cx="60" cy="78" r="6" fill="#F6E2B3" />
          <circle cx="24" cy="30" r="4" fill={accent} />
          <circle cx="96" cy="30" r="4" fill={accent} />
          <circle cx="24" cy="126" r="4" fill={accent} />
          <circle cx="96" cy="126" r="4" fill={accent} />
        </g>
      );
  }
}

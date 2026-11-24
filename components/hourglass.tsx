import { clamp } from "@/lib/domain";
import type { SwitchStatus } from "@/lib/types";

const TOP_BULB =
  "M 92 76 C 92 140 130 178 152 202 L 168 202 C 190 178 228 140 228 76 Z";
const BOTTOM_BULB =
  "M 152 218 L 168 218 C 190 242 228 280 228 344 L 92 344 C 92 280 130 242 152 218 Z";

const statusInk: Record<SwitchStatus, string> = {
  watching: "#6f8668",
  overdue: "#b2543a",
  triggered: "#a3482f",
  paused: "#8a8477",
};

export function Hourglass({
  id,
  progress,
  status,
  className = "",
}: {
  id: string;
  progress: number;
  status: SwitchStatus;
  className?: string;
}) {
  const uid = id.replace(/[^a-zA-Z0-9_-]/g, "") || "hourglass";
  const remaining = clamp(progress, 0, 1);
  const isEmber = status === "overdue" || status === "triggered";

  const topY = 82 + (1 - remaining) * 104;
  const topT = clamp((topY - 82) / 104, 0, 1);
  const topRx = Math.max(4.5, 62 * Math.pow(1 - topT, 0.55));

  const fill = 1 - remaining;
  const bottomY = 342 - fill * 62;
  const mound = 6 + fill * 12;
  const bottomRx = Math.max(4, 62 * Math.pow(clamp(fill, 0, 1), 0.6) + 4);

  const showStream = status === "watching" && remaining > 0.015;
  const streamEnd = Math.max(210, bottomY - mound + 6);
  const sandTop = isEmber ? `url(#${uid}-sand-warm)` : `url(#${uid}-sand)`;
  const sandBottom = isEmber
    ? `url(#${uid}-sand-warm-bottom)`
    : `url(#${uid}-sand-bottom)`;

  return (
    <svg
      viewBox="0 0 320 480"
      className={className}
      role="presentation"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#778176" />
          <stop offset="0.16" stopColor="#515d53" />
          <stop offset="0.48" stopColor="#37423a" />
          <stop offset="0.8" stopColor="#252f28" />
          <stop offset="1" stopColor="#19221c" />
        </linearGradient>
        <linearGradient id={`${uid}-metal-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#899287" />
          <stop offset="0.4" stopColor="#5a665b" />
          <stop offset="1" stopColor="#333e36" />
        </linearGradient>
        <linearGradient id={`${uid}-metal-side`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#303b33" />
          <stop offset="0.42" stopColor="#737d72" />
          <stop offset="0.7" stopColor="#4b564c" />
          <stop offset="1" stopColor="#232d26" />
        </linearGradient>
        <linearGradient id={`${uid}-stone`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9d2c2" />
          <stop offset="0.26" stopColor="#f2ede2" />
          <stop offset="0.62" stopColor="#e4ddce" />
          <stop offset="0.86" stopColor="#cfc6b4" />
          <stop offset="1" stopColor="#bdb3a0" />
        </linearGradient>
        <linearGradient id={`${uid}-stone-top`} x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#faf7ef" />
          <stop offset="0.55" stopColor="#ece6d9" />
          <stop offset="1" stopColor="#d5ccba" />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.58" />
          <stop offset="0.2" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="0.52" stopColor="#dfe8dd" stopOpacity="0.1" />
          <stop offset="0.8" stopColor="#ffffff" stopOpacity="0.24" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id={`${uid}-glass-edge`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#6f806f" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.72" />
        </linearGradient>
        <radialGradient id={`${uid}-spec`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.8" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-sand`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dbe0c6" />
          <stop offset="0.45" stopColor="#bcc7a3" />
          <stop offset="1" stopColor="#93a47b" />
        </linearGradient>
        <linearGradient id={`${uid}-sand-bottom`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c8d1ac" />
          <stop offset="0.5" stopColor="#a8b78b" />
          <stop offset="1" stopColor="#7f9166" />
        </linearGradient>
        <linearGradient id={`${uid}-sand-warm`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ecd0b0" />
          <stop offset="0.45" stopColor="#d7a578" />
          <stop offset="1" stopColor="#b87d52" />
        </linearGradient>
        <linearGradient
          id={`${uid}-sand-warm-bottom`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0" stopColor="#e0b58f" />
          <stop offset="0.5" stopColor="#c98d62" />
          <stop offset="1" stopColor="#a66b45" />
        </linearGradient>
        <linearGradient id={`${uid}-plaque`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4b564c" />
          <stop offset="0.5" stopColor="#2c372f" />
          <stop offset="1" stopColor="#1b241e" />
        </linearGradient>
        <filter
          id={`${uid}-blur`}
          x="-50%"
          y="-50%"
          width="200%"
          height="200%"
        >
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter
          id={`${uid}-soft`}
          x="-80%"
          y="-80%"
          width="260%"
          height="260%"
        >
          <feGaussianBlur stdDeviation="13" />
        </filter>
        <clipPath id={`${uid}-top`}>
          <path d={TOP_BULB} />
        </clipPath>
        <clipPath id={`${uid}-bottom`}>
          <path d={BOTTOM_BULB} />
        </clipPath>
      </defs>

      {/* Atmosphere */}
      <ellipse
        cx="160"
        cy="244"
        rx="118"
        ry="146"
        fill="#9fb192"
        opacity="0.1"
        filter={`url(#${uid}-soft)`}
      />
      <g fill="none" stroke="#7f927a">
        <ellipse cx="160" cy="240" rx="142" ry="180" strokeWidth="0.8" opacity="0.22" />
        <ellipse
          cx="160"
          cy="240"
          rx="118"
          ry="152"
          strokeWidth="0.6"
          opacity="0.12"
          strokeDasharray="1 8"
          strokeLinecap="round"
        />
      </g>
      <circle cx="288" cy="156" r="2.2" fill="#8fa287" opacity="0.55" />

      {isEmber && (
        <ellipse
          cx="160"
          cy="286"
          rx="82"
          ry="72"
          fill="#b2543a"
          opacity={status === "triggered" ? 0.18 : 0.11}
          filter={`url(#${uid}-soft)`}
          className="glow-breathe"
        />
      )}

      {/* Contact shadow */}
      <ellipse
        cx="160"
        cy="456"
        rx="114"
        ry="9"
        fill="#2b332a"
        opacity="0.2"
        filter={`url(#${uid}-blur)`}
      />

      {/* Stone pedestal */}
      <path
        d="M 58 392 L 58 432 C 58 446 104 452 160 452 C 216 452 262 446 262 432 L 262 392 Z"
        fill={`url(#${uid}-stone)`}
      />
      <path
        d="M 58 432 C 58 446 104 452 160 452 C 216 452 262 446 262 432 L 262 438 C 262 451 216 457 160 457 C 104 457 58 451 58 438 Z"
        fill="#b3a893"
        opacity="0.42"
      />
      <ellipse cx="160" cy="392" rx="102" ry="15" fill={`url(#${uid}-stone-top)`} />
      <ellipse
        cx="160"
        cy="392"
        rx="102"
        ry="15"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="0.8"
      />

      {/* Engraved plaque */}
      <rect
        x="104"
        y="414"
        width="112"
        height="18"
        rx="3.5"
        fill={`url(#${uid}-plaque)`}
      />
      <rect
        x="104.6"
        y="414.6"
        width="110.8"
        height="16.8"
        rx="3"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.13"
        strokeWidth="0.7"
      />
      <circle
        cx="118"
        cy="423"
        r="2"
        fill={statusInk[status]}
        opacity="0.95"
      />
      <text
        x="166"
        y="425.2"
        textAnchor="middle"
        fontFamily="ui-monospace, SFMono-Regular, Consolas, monospace"
        fontSize="6.2"
        letterSpacing="2.1"
        fill="#e7dfcd"
        opacity="0.92"
      >
        KLEPSYDRA
      </text>

      {/* Stem */}
      <rect x="150" y="360" width="20" height="28" rx="5" fill={`url(#${uid}-metal)`} />
      <rect x="152" y="362" width="2" height="23" rx="1" fill="#ffffff" opacity="0.18" />

      {/* Frame pillars */}
      <rect x="73" y="76" width="7" height="268" rx="3.5" fill={`url(#${uid}-metal-side)`} />
      <rect x="74.2" y="79" width="1.4" height="261" rx="0.7" fill="#ffffff" opacity="0.22" />
      <rect x="78" y="80" width="1" height="260" rx="0.5" fill="#0d1510" opacity="0.28" />
      <rect x="240" y="76" width="7" height="268" rx="3.5" fill={`url(#${uid}-metal-side)`} />
      <rect x="241.2" y="79" width="1.4" height="261" rx="0.7" fill="#ffffff" opacity="0.2" />
      <rect x="245" y="80" width="1" height="260" rx="0.5" fill="#0d1510" opacity="0.3" />

      {/* Glass body */}
      <path d={TOP_BULB} fill={`url(#${uid}-glass)`} />
      <path d={BOTTOM_BULB} fill={`url(#${uid}-glass)`} />
      <rect x="151" y="198" width="18" height="24" rx="5" fill={`url(#${uid}-glass)`} />

      {/* Top sand */}
      <g clipPath={`url(#${uid}-top)`}>
        <rect x="88" y={topY} width="144" height={204 - topY} fill={sandTop} />
        <ellipse cx="160" cy={topY} rx={topRx} ry="3.6" fill="#e2e6d0" opacity="0.95" />
        <ellipse
          cx="160"
          cy={topY + 2.8}
          rx={Math.max(2, topRx * 0.84)}
          ry="2"
          fill="#9dab83"
          opacity="0.55"
        />
        <ellipse
          cx="160"
          cy={topY + 1.2}
          rx={Math.max(1.6, topRx * 0.24)}
          ry="1.3"
          fill="#7f8f67"
          opacity="0.4"
        />
      </g>

      {/* Bottom sand */}
      {fill > 0.005 && (
        <g clipPath={`url(#${uid}-bottom)`}>
          <path
            d={`M 90 ${bottomY + 4} Q 160 ${bottomY - mound} 230 ${bottomY + 4} L 230 348 L 90 348 Z`}
            fill={sandBottom}
          />
          <path
            d={`M 96 ${bottomY + 3.4} Q 160 ${bottomY - mound + 2} 224 ${bottomY + 3.4}`}
            fill="none"
            stroke="#dfe4cd"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.8"
          />
          <ellipse
            cx="160"
            cy={bottomY + 2}
            rx={bottomRx}
            ry="2.6"
            fill="#dfe4cd"
            opacity="0.35"
          />
        </g>
      )}

      {/* Falling sand */}
      {showStream && (
        <g>
          <line
            x1="160"
            y1="204"
            x2="160"
            y2={streamEnd}
            stroke={sandTop}
            strokeWidth="1.7"
            strokeDasharray="2 3.6"
            strokeLinecap="round"
            opacity="0.9"
            className="sand-stream"
          />
          <ellipse
            cx="160"
            cy={streamEnd}
            rx="5.5"
            ry="1.8"
            fill={isEmber ? "#c98d62" : "#a8b78b"}
            opacity="0.3"
            filter={`url(#${uid}-blur)`}
          />
          <circle cx="159.2" cy="214" r="1.15" fill={isEmber ? "#e0b58f" : "#dbe0c6"} className="grain" />
          <circle cx="160.7" cy="222" r="0.95" fill={isEmber ? "#d7a578" : "#bcc7a3"} className="grain grain-2" />
          <circle cx="160" cy="230" r="1.2" fill={isEmber ? "#e0b58f" : "#dbe0c6"} className="grain grain-3" />
        </g>
      )}

      {/* Glass edges and highlights */}
      <g fill="none">
        <path d={TOP_BULB} stroke="#ffffff" strokeWidth="3.4" opacity="0.5" />
        <path d={BOTTOM_BULB} stroke="#ffffff" strokeWidth="3.4" opacity="0.42" />
        <path
          d={TOP_BULB}
          stroke={`url(#${uid}-glass-edge)`}
          strokeWidth="1.15"
          opacity="0.95"
        />
        <path
          d={BOTTOM_BULB}
          stroke={`url(#${uid}-glass-edge)`}
          strokeWidth="1.15"
          opacity="0.88"
        />
        <rect
          x="151"
          y="198"
          width="18"
          height="24"
          rx="5"
          stroke="#6f806f"
          strokeOpacity="0.38"
          strokeWidth="0.9"
        />
        <path
          d="M 101 88 C 101 136 130 172 149 196"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path
          d="M 105 92 C 105 134 132 168 150 190"
          stroke="#ffffff"
          strokeWidth="0.9"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d="M 218 90 C 216 134 196 166 174 192"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.32"
        />
        <path
          d="M 100 326 C 102 308 110 286 121 268"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.36"
        />
        <path
          d="M 219 330 C 217 312 209 290 198 272"
          stroke="#ffffff"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.2"
        />
        <path
          d="M 134 312 C 142 302 154 294 160 292 C 166 294 178 302 186 312"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.18"
        />
      </g>
      <ellipse
        cx="112"
        cy="108"
        rx="9"
        ry="24"
        fill={`url(#${uid}-spec)`}
        transform="rotate(17 112 108)"
        opacity="0.75"
      />
      <ellipse
        cx="111"
        cy="306"
        rx="6"
        ry="15"
        fill={`url(#${uid}-spec)`}
        transform="rotate(-12 111 306)"
        opacity="0.45"
      />

      {/* Slate caps */}
      <ellipse cx="160" cy="54" rx="96" ry="9" fill={`url(#${uid}-metal-top)`} />
      <rect x="64" y="54" width="192" height="22" rx="8" fill={`url(#${uid}-metal)`} />
      <rect x="66" y="56" width="188" height="2.4" rx="1.2" fill="#ffffff" opacity="0.2" />
      <rect x="66" y="73.6" width="188" height="1.2" rx="0.6" fill="#0c130f" opacity="0.45" />
      <circle cx="83" cy="65" r="2.1" fill="#151d18" />
      <circle cx="82.4" cy="64.3" r="0.7" fill="#b9c0b5" opacity="0.5" />
      <circle cx="237" cy="65" r="2.1" fill="#151d18" />
      <circle cx="236.4" cy="64.3" r="0.7" fill="#b9c0b5" opacity="0.5" />

      <ellipse cx="160" cy="344" rx="96" ry="8" fill={`url(#${uid}-metal-top)`} />
      <rect x="64" y="344" width="192" height="22" rx="8" fill={`url(#${uid}-metal)`} />
      <rect x="66" y="346" width="188" height="2.2" rx="1.1" fill="#ffffff" opacity="0.18" />
      <rect x="66" y="363.6" width="188" height="1.2" rx="0.6" fill="#0c130f" opacity="0.5" />
      <circle cx="83" cy="355" r="2.1" fill="#151d18" />
      <circle cx="82.4" cy="354.3" r="0.7" fill="#b9c0b5" opacity="0.5" />
      <circle cx="237" cy="355" r="2.1" fill="#151d18" />
      <circle cx="236.4" cy="354.3" r="0.7" fill="#b9c0b5" opacity="0.5" />
    </svg>
  );
}

// Blossom Storybook sticker sheet: flat token fills + uniform 2.5px Raspberry Rose ink strokes.
// Every illustration is decorative (aria-hidden) and relies on `.blossom-landing svg *`
// using `vector-effect: non-scaling-stroke` so the stroke stays 2.5px at any rendered size.

const C = {
  canvas: '#FBF4EB',
  sunset: '#F3CC97',
  sunsetDeep: '#E5B678',
  blush: '#FBD9E5',
  blossom: '#F9C6D8',
  pink: '#F283AF',
  rose: '#C43670',
};

const INK = {
  stroke: C.rose,
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

function Svg({ viewBox, className, children }) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

function Eyes({ lx, rx, y, r = 1.9 }) {
  return (
    <g fill={C.rose}>
      <circle cx={lx} cy={y} r={r} />
      <circle cx={rx} cy={y} r={r} />
    </g>
  );
}

function Cheeks({ lx, rx, y, rxs = 3, rys = 2 }) {
  return (
    <g fill={C.pink}>
      <ellipse cx={lx} cy={y} rx={rxs} ry={rys} />
      <ellipse cx={rx} cy={y} rx={rxs} ry={rys} />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Mascots                                                             */
/* ------------------------------------------------------------------ */

export function SquirrelMascot({ className }) {
  return (
    <Svg viewBox="0 0 120 64" className={className}>
      {/* curled tail */}
      <path
        d="M72 54 C94 58 116 44 110 22 C105 5 80 6 79 22 C78 32 88 36 95 30 C93 42 84 48 72 46 Z"
        fill={C.blossom}
        {...INK}
      />
      <path d="M92 18 C99 18 101 26 95 27" fill="none" {...INK} />
      {/* body */}
      <path d="M22 62 C20 44 38 36 56 38 C74 40 82 50 78 62 Z" fill={C.sunset} {...INK} />
      {/* head + ears */}
      <path d="M14 30 L13 17 L24 25 Z" fill={C.sunset} {...INK} />
      <path d="M34 26 L40 14 L43 28 Z" fill={C.sunset} {...INK} />
      <ellipse cx="28" cy="42" rx="17" ry="15" fill={C.sunset} {...INK} />
      <ellipse cx="29" cy="47" rx="8" ry="6" fill={C.canvas} />
      <Eyes lx={22} rx={34} y={41} />
      <Cheeks lx={18} rx={39} y={47} />
      <path d="M26 48 Q28 50.5 29 48 Q30 50.5 32 48" fill="none" {...INK} />
      {/* paws */}
      <ellipse cx="22" cy="61" rx="5" ry="3" fill={C.canvas} {...INK} />
      <ellipse cx="36" cy="61" rx="5" ry="3" fill={C.canvas} {...INK} />
    </Svg>
  );
}

export function FoxMascot({ className }) {
  return (
    <Svg viewBox="0 0 110 100" className={className}>
      {/* tail */}
      <path
        d="M70 92 C96 94 106 70 94 52 C92 68 82 78 68 80 Z"
        fill={C.pink}
        {...INK}
      />
      <path d="M95 60 C100 70 98 80 92 86 C88 80 90 70 95 60 Z" fill={C.canvas} {...INK} />
      {/* body */}
      <path d="M32 96 C26 72 36 58 52 58 C68 58 78 72 72 96 Z" fill={C.pink} {...INK} />
      <path d="M44 96 C42 82 46 72 52 72 C58 72 62 82 60 96 Z" fill={C.canvas} />
      {/* ears */}
      <path d="M30 34 L26 10 L46 24 Z" fill={C.pink} {...INK} />
      <path d="M74 34 L78 10 L58 24 Z" fill={C.pink} {...INK} />
      <path d="M31 27 L29 16 L38 23 Z" fill={C.blush} />
      <path d="M73 27 L75 16 L66 23 Z" fill={C.blush} />
      {/* head */}
      <ellipse cx="52" cy="40" rx="25" ry="21" fill={C.pink} {...INK} />
      <path d="M36 46 C40 56 64 56 68 46 C62 50 42 50 36 46 Z" fill={C.canvas} />
      <Eyes lx={43} rx={61} y={40} r={2.2} />
      <circle cx="52" cy="47" r="2.2" fill={C.rose} />
      <Cheeks lx={37} rx={67} y={46} />
      {/* blossom berry in paws */}
      <circle cx="52" cy="70" r="8" fill={C.rose} {...INK} />
      <path d="M49 62 Q52 58 55 62" fill="none" {...INK} />
      <ellipse cx="44" cy="72" rx="4.5" ry="3.5" fill={C.canvas} {...INK} />
      <ellipse cx="60" cy="72" rx="4.5" ry="3.5" fill={C.canvas} {...INK} />
    </Svg>
  );
}

export function PillBunnyMascot({ className }) {
  return (
    <Svg viewBox="0 0 48 48" className={className}>
      <ellipse cx="17" cy="14" rx="5" ry="12" fill={C.canvas} {...INK} />
      <ellipse cx="31" cy="14" rx="5" ry="12" fill={C.canvas} {...INK} />
      <ellipse cx="17" cy="15" rx="2" ry="7" fill={C.blush} />
      <ellipse cx="31" cy="15" rx="2" ry="7" fill={C.blush} />
      <ellipse cx="24" cy="33" rx="15" ry="12" fill={C.canvas} {...INK} />
      <Eyes lx={19} rx={29} y={32} r={1.7} />
      <Cheeks lx={15} rx={33} y={37} rxs={2.6} rys={1.7} />
      <path d="M22 37 Q24 39 26 37" fill="none" {...INK} />
    </Svg>
  );
}

export function PeekingChecklistCritters({ className }) {
  return (
    <Svg viewBox="0 0 140 32" className={className}>
      {/* toadstool */}
      <path d="M22 32 V22 H32 V32" fill={C.canvas} {...INK} />
      <path d="M12 23 Q12 9 27 9 Q42 9 42 23 Z" fill={C.pink} {...INK} />
      <circle cx="22" cy="16" r="2.2" fill={C.canvas} />
      <circle cx="32" cy="14" r="1.8" fill={C.canvas} />
      {/* tiny bud */}
      <path d="M50 32 V24" fill="none" {...INK} />
      <ellipse cx="50" cy="21" rx="4" ry="5" fill={C.sunset} {...INK} />
      {/* peeking bunny */}
      <ellipse cx="102" cy="12" rx="4" ry="10" fill={C.canvas} {...INK} />
      <ellipse cx="116" cy="12" rx="4" ry="10" fill={C.canvas} {...INK} />
      <path d="M94 32 Q94 18 109 18 Q124 18 124 32" fill={C.canvas} {...INK} />
      <Eyes lx={104} rx={114} y={26} r={1.6} />
      <Cheeks lx={100} rx={118} y={29} rxs={2.4} rys={1.5} />
    </Svg>
  );
}

export function ReadingBunnyScene({ className }) {
  return (
    <Svg viewBox="0 0 160 170" className={className}>
      {/* stump */}
      <path d="M38 170 V134 H122 V170" fill={C.sunsetDeep} {...INK} />
      <path d="M58 150 V166 M100 146 V164" fill="none" {...INK} />
      <ellipse cx="80" cy="134" rx="42" ry="10" fill={C.sunset} {...INK} />
      <ellipse cx="80" cy="134" rx="22" ry="5" fill="none" {...INK} />
      {/* ears */}
      <ellipse cx="68" cy="30" rx="8" ry="22" transform="rotate(-10 68 30)" fill={C.canvas} {...INK} />
      <ellipse cx="68" cy="31" rx="3.5" ry="14" transform="rotate(-10 68 31)" fill={C.blush} />
      <ellipse cx="98" cy="36" rx="8" ry="20" transform="rotate(38 98 36)" fill={C.canvas} {...INK} />
      <ellipse cx="98" cy="37" rx="3.5" ry="12" transform="rotate(38 98 37)" fill={C.blush} />
      {/* body + head */}
      <ellipse cx="80" cy="106" rx="27" ry="25" fill={C.canvas} {...INK} />
      <circle cx="80" cy="68" r="23" fill={C.canvas} {...INK} />
      <path d="M68 68 Q71 71 74 68 M86 68 Q89 71 92 68" fill="none" {...INK} />
      <Cheeks lx={65} rx={95} y={75} />
      <path d="M78 76 Q80 78 82 76" fill="none" {...INK} />
      {/* open photo album */}
      <path d="M54 98 L80 106 L106 98 V122 L80 130 L54 122 Z" fill={C.sunset} {...INK} />
      <path d="M80 106 V130" fill="none" {...INK} />
      <rect x="61" y="106" width="12" height="9" rx="2" fill={C.blush} {...INK} />
      <path d="M88 110 H99 M88 116 H97" fill="none" {...INK} />
      <circle cx="56" cy="106" r="5" fill={C.canvas} {...INK} />
      <circle cx="104" cy="106" r="5" fill={C.canvas} {...INK} />
      {/* feet */}
      <ellipse cx="62" cy="132" rx="9" ry="6" fill={C.canvas} {...INK} />
      <ellipse cx="98" cy="132" rx="9" ry="6" fill={C.canvas} {...INK} />
      <circle cx="62" cy="132" r="2.4" fill={C.pink} />
      <circle cx="98" cy="132" r="2.4" fill={C.pink} />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Scenery                                                             */
/* ------------------------------------------------------------------ */

function Petal({ x, y, rotate, fill }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <path d="M0 0 C6 -10 18 -8 16 3 C14 12 3 11 0 0 Z" fill={fill} {...INK} />
      <path d="M4 1 L10 1" fill="none" {...INK} />
    </g>
  );
}

export function FloatingPetalsTop({ className }) {
  return (
    <Svg viewBox="0 0 96 44" className={className}>
      <Petal x={8} y={24} rotate={-24} fill={C.blossom} />
      <Petal x={66} y={14} rotate={32} fill={C.pink} />
    </Svg>
  );
}

function Toadstool({ x, y, scale = 1, cap }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-5 0 V-12 H5 V0" fill={C.canvas} {...INK} />
      <path d="M-14 -11 Q-14 -26 0 -26 Q14 -26 14 -11 Z" fill={cap} {...INK} />
      <circle cx="-5" cy="-18" r="2" fill={C.canvas} />
      <circle cx="5" cy="-20" r="1.6" fill={C.canvas} />
    </g>
  );
}

export function TwinBudsSticker({ className }) {
  return (
    <Svg viewBox="0 0 72 40" className={className}>
      <Toadstool x={22} y={38} cap={C.pink} />
      <Toadstool x={52} y={38} scale={0.75} cap={C.sunset} />
    </Svg>
  );
}

export function SpiralSun({ className }) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const x1 = 32 + Math.cos(a) * 21;
    const y1 = 32 + Math.sin(a) * 21;
    const x2 = 32 + Math.cos(a) * 28;
    const y2 = 32 + Math.sin(a) * 28;
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }).join(' ');

  return (
    <Svg viewBox="0 0 64 64" className={className}>
      <path d={rays} fill="none" {...INK} />
      <circle cx="32" cy="32" r="15" fill={C.pink} {...INK} />
      <path
        d="M32 32 C34 30 37 32 36 35 C35 39 28 39 27 34 C26 28 33 25 38 28 C42 31 42 38 38 41"
        fill="none"
        {...INK}
      />
    </Svg>
  );
}

export function TreesAndSunVignette({ className }) {
  return (
    <Svg viewBox="0 0 180 170" className={className}>
      <Petal x={20} y={40} rotate={-18} fill={C.blossom} />
      <Petal x={150} y={8} rotate={40} fill={C.pink} />
      {/* back blossom tree */}
      <rect x="64" y="104" width="7" height="52" rx="3" fill={C.rose} />
      <path
        d="M68 128 C40 128 32 104 40 84 C46 68 58 62 70 62 C86 62 98 78 96 98 C94 118 86 128 68 128 Z"
        fill={C.blossom}
        {...INK}
      />
      <path d="M68 128 V110 L60 100 M68 116 L76 106" fill="none" {...INK} />
      {/* tall sunset tree */}
      <rect x="125" y="110" width="8" height="46" rx="3" fill={C.rose} />
      <path
        d="M129 126 C98 126 92 98 102 70 C110 46 120 26 129 18 C138 26 148 46 156 70 C166 98 160 126 129 126 Z"
        fill={C.sunset}
        {...INK}
      />
      <path d="M129 126 V96 M129 112 L117 98 M129 104 L140 92" fill="none" {...INK} />
      {/* ground smudge */}
      <ellipse cx="98" cy="157" rx="78" ry="8" fill={C.sunset} {...INK} />
      <Toadstool x={36} y={157} scale={0.7} cap={C.pink} />
      <Toadstool x={158} y={158} scale={0.55} cap={C.rose} />
      <path d="M86 150 Q90 146 94 150 M104 152 Q108 148 112 152" fill="none" {...INK} />
    </Svg>
  );
}

export function FooterTreesLeft({ className }) {
  return (
    <Svg viewBox="0 0 240 190" className={className}>
      <rect x="62" y="110" width="10" height="80" rx="4" fill={C.rose} />
      <path
        d="M67 136 C22 136 6 104 14 72 C22 38 48 18 76 22 C110 26 132 56 126 92 C120 122 100 136 67 136 Z"
        fill={C.sunset}
        {...INK}
      />
      <path d="M67 136 V104 M67 120 L50 104 M67 112 L84 96" fill="none" {...INK} />
      <rect x="162" y="136" width="8" height="54" rx="3" fill={C.rose} />
      <path
        d="M166 156 C134 156 124 132 130 112 C136 92 152 84 168 86 C188 88 202 106 198 126 C194 146 184 156 166 156 Z"
        fill={C.blossom}
        {...INK}
      />
      <path d="M166 156 V134 L156 124" fill="none" {...INK} />
    </Svg>
  );
}

export function PuffyCloud({ className }) {
  return (
    <Svg viewBox="0 0 68 32" className={className}>
      <path
        d="M14 28 C5 28 3 17 11 15 C11 6 24 4 28 11 C32 2 47 3 49 13 C59 11 65 20 59 26 C57 28 55 28 52 28 Z"
        fill={C.canvas}
        {...INK}
      />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Icon stickers (32 x 32)                                             */
/* ------------------------------------------------------------------ */

export function VaultFrameIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <rect x="5" y="6" width="22" height="20" rx="4" fill={C.canvas} {...INK} />
      <path d="M9 22 L14 15 L18 20 L21 17 L24 22 Z" fill={C.pink} {...INK} />
      <circle cx="21" cy="11.5" r="2.4" fill={C.sunset} {...INK} />
    </Svg>
  );
}

export function AlbumFolderIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <path
        d="M4 11 Q4 7 8 7 H13 L16 10 H24 Q28 10 28 14 V23 Q28 26 24 26 H8 Q4 26 4 23 Z"
        fill={C.sunset}
        {...INK}
      />
      <path
        d="M16 22.5 C11.5 19.5 11 15.5 13.8 15 C15 14.8 15.8 15.6 16 16.4 C16.2 15.6 17 14.8 18.2 15 C21 15.5 20.5 19.5 16 22.5 Z"
        fill={C.pink}
        {...INK}
      />
    </Svg>
  );
}

export function BoothCameraIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <path d="M11 10 L13 6.5 H19 L21 10" fill={C.canvas} {...INK} />
      <rect x="4" y="10" width="24" height="16" rx="5" fill={C.canvas} {...INK} />
      <circle cx="16" cy="18" r="5" fill={C.blush} {...INK} />
      <circle cx="16" cy="18" r="1.6" fill={C.rose} />
      <circle cx="23.5" cy="13.5" r="1.3" fill={C.rose} />
    </Svg>
  );
}

export function EditorDialIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <path d="M6 10 H26 M6 16 H26 M6 22 H26" fill="none" {...INK} />
      <circle cx="12" cy="10" r="3" fill={C.pink} {...INK} />
      <circle cx="21" cy="16" r="3" fill={C.sunset} {...INK} />
      <circle cx="14" cy="22" r="3" fill={C.canvas} {...INK} />
    </Svg>
  );
}

export function MailSignInIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <rect x="4" y="8" width="24" height="17" rx="4" fill={C.canvas} {...INK} />
      <path d="M5.5 10.5 L16 18 L26.5 10.5" fill="none" {...INK} />
      <circle cx="16" cy="18" r="3" fill={C.pink} {...INK} />
    </Svg>
  );
}

export function MemeStripIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <rect x="9" y="3.5" width="14" height="25" rx="3" fill={C.canvas} {...INK} />
      <rect x="12" y="7" width="8" height="5" rx="1.5" fill={C.blush} {...INK} />
      <rect x="12" y="14" width="8" height="5" rx="1.5" fill={C.pink} {...INK} />
      <rect x="12" y="21" width="8" height="4" rx="1.5" fill={C.sunset} {...INK} />
    </Svg>
  );
}

export function TargetKbIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <circle cx="15" cy="17" r="11" fill={C.canvas} {...INK} />
      <circle cx="15" cy="17" r="6.5" fill={C.blush} {...INK} />
      <circle cx="15" cy="17" r="2.2" fill={C.rose} />
      <path d="M17 15 L27 5 M23 5 H27 V9" fill="none" {...INK} />
    </Svg>
  );
}

export function LiveFilterSunIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <path
        d="M16 3.5 V6.5 M16 25.5 V28.5 M3.5 16 H6.5 M25.5 16 H28.5 M7.2 7.2 L9.3 9.3 M22.7 22.7 L24.8 24.8 M7.2 24.8 L9.3 22.7 M22.7 9.3 L24.8 7.2"
        fill="none"
        {...INK}
      />
      <circle cx="16" cy="16" r="7.5" fill={C.sunset} {...INK} />
      <path d="M16 16 C17 15 18.6 16 18 17.6 C17.4 19.4 14 19.4 13.6 17 C13.2 14 16.6 12.6 19 14" fill="none" {...INK} />
    </Svg>
  );
}

export function ZipBoxIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <path d="M5 11.5 L16 6.5 L27 11.5 V22.5 L16 27.5 L5 22.5 Z" fill={C.sunset} {...INK} />
      <path d="M5 11.5 L16 16.5 L27 11.5 M16 16.5 V27.5" fill="none" {...INK} />
      <path d="M10 9 L21 14" fill="none" {...INK} />
    </Svg>
  );
}

export function FlowerShutterIcon({ className }) {
  const petals = [0, 60, 120, 180, 240, 300];
  return (
    <Svg viewBox="0 0 40 40" className={className}>
      {petals.map((deg) => (
        <ellipse
          key={deg}
          cx="20"
          cy="10.5"
          rx="5.5"
          ry="7"
          transform={`rotate(${deg} 20 20)`}
          fill={deg % 120 === 0 ? C.pink : C.blossom}
          {...INK}
        />
      ))}
      <circle cx="20" cy="20" r="6" fill={C.canvas} {...INK} />
      <circle cx="20" cy="20" r="2" fill={C.rose} />
    </Svg>
  );
}

export function RingedGlobeIcon({ className }) {
  return (
    <Svg viewBox="0 0 40 40" className={className}>
      <circle cx="20" cy="20" r="10" fill={C.sunset} {...INK} />
      <path d="M13 15 Q20 19 27 14 M12 23 Q20 27 28 22" fill="none" {...INK} />
      <ellipse cx="20" cy="20" rx="17" ry="5" transform="rotate(-18 20 20)" fill="none" {...INK} />
    </Svg>
  );
}

export function BlossomClusterIcon({ className }) {
  return (
    <Svg viewBox="0 0 44 40" className={className}>
      <path d="M12 38 V22 M30 38 V20 M21 38 V28" fill="none" {...INK} />
      <path d="M6 16 Q6 9 9 8 L12 12 L15 8 Q18 9 18 16 Q18 22 12 22 Q6 22 6 16 Z" fill={C.pink} {...INK} />
      <path d="M24 14 Q24 7 27 6 L30 10 L33 6 Q36 7 36 14 Q36 20 30 20 Q24 20 24 14 Z" fill={C.sunset} {...INK} />
      <path d="M21 29 C17 27 16 23 21 24 C26 23 25 27 21 29 Z" fill={C.blossom} {...INK} />
    </Svg>
  );
}

export function TrashBinIcon({ className }) {
  return (
    <Svg viewBox="0 0 32 32" className={className}>
      <path d="M12 10 V7.5 Q12 5.5 14 5.5 H18 Q20 5.5 20 7.5 V10" fill={C.sunset} {...INK} />
      <path d="M6.5 10 H25.5" fill="none" {...INK} />
      <path
        d="M9 10 H23 L21.8 24.5 Q21.6 26.5 19.6 26.5 H12.4 Q10.4 26.5 10.2 24.5 Z"
        fill={C.canvas}
        {...INK}
      />
      <path d="M13.5 14.5 V22 M18.5 14.5 V22" fill="none" {...INK} />
    </Svg>
  );
}

export function CheckmarkSvg({ className }) {
  return (
    <Svg viewBox="0 0 20 20" className={className}>
      <path d="M4.5 10.5 L8.5 14.5 L15.5 5.5" fill="none" {...INK} />
    </Svg>
  );
}

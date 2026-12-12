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

function Svg({ viewBox, className, preserveAspectRatio, children }) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      preserveAspectRatio={preserveAspectRatio}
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
/* Mascots (shared across authenticated views — keep exports intact)  */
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
/* Scenery (shared across authenticated views — keep exports intact)  */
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

/* ------------------------------------------------------------------ */
/* Landing-only stationery primitives (Photographer's Desk Spread)     */
/* ------------------------------------------------------------------ */

export function CapybaraMascot({ className }) {
  return (
    <Svg viewBox="0 0 120 68" className={className}>
      {/* far tiny rounded ear tucked back on crown */}
      <ellipse
        cx="53"
        cy="23"
        rx="4.6"
        ry="5.8"
        transform="rotate(-14 53 23)"
        fill={C.sunset}
        {...INK}
      />
      {/* continuous plump capybara loaf body flowing into blocky flat-topped snout */}
      <path
        d="M19 64 C11 64 8 56 8 44 C8 32 14 25 26 24 C36 23 48 23 58 26 C67 24 77 24 88 26 C104 29 113 40 112 55 C111 61 106 64 98 64 Z"
        fill={C.sunset}
        {...INK}
      />
      {/* soft sunlit belly/chin warmth */}
      <path
        d="M22 61 C15 61 11 55 11 47 C16 51 26 53 38 53 C46 53 52 56 54 61 Z"
        fill={C.sunsetDeep}
        opacity="0.45"
      />
      {/* subtle jaw/neck crease keeping head & body naturally joined */}
      <path d="M56 46 Q57 54 51 59" fill="none" {...INK} />
      {/* near tiny rounded ear set well behind the fruit */}
      <ellipse
        cx="61"
        cy="26"
        rx="5"
        ry="6.2"
        transform="rotate(14 61 26)"
        fill={C.sunset}
        {...INK}
      />
      <ellipse
        cx="61"
        cy="26.5"
        rx="2.1"
        ry="3"
        transform="rotate(14 61 26.5)"
        fill={C.blush}
      />
      {/* calm unbothered zen half-closed eyes */}
      <path d="M23 36 Q27 37.8 31 36" fill="none" {...INK} />
      <path d="M39 36.5 Q43.5 38.3 48 36.5" fill="none" {...INK} />
      {/* soft rosy cheek */}
      <ellipse cx="47" cy="44.5" rx="4.2" ry="2.4" fill={C.pink} />
      {/* classic blocky capybara nose & serene inverted-Y smile */}
      <path
        d="M12.5 41.5 C12.5 39.5 18.5 39.5 18.5 41.5 C18.5 43.2 16.8 44.6 15.5 44.6 C14.2 44.6 12.5 43.2 12.5 41.5 Z"
        fill={C.rose}
      />
      <path d="M15.5 44.5 V49 M12 50.5 Q15.5 52.8 19 50.5" fill="none" {...INK} />
      {/* iconic balanced blossom-yuzu fruit centered cleanly on flat forehead */}
      <path
        d="M34 9.5 C37 4.2 43.5 5 42 9.6 C40.5 11.8 36.5 11.4 34 9.5 Z"
        fill={C.blush}
        {...INK}
      />
      <circle cx="33" cy="16.5" r="7" fill={C.pink} {...INK} />
      <circle cx="30.6" cy="14.4" r="1.6" fill={C.canvas} />
      {/* tucked loafing paws seated flush on notebook edge */}
      <ellipse cx="26" cy="64.5" rx="6.2" ry="3" fill={C.canvas} {...INK} />
      <ellipse cx="43" cy="64.5" rx="6.2" ry="3" fill={C.canvas} {...INK} />
      <ellipse cx="96" cy="64.5" rx="7.2" ry="3.2" fill={C.canvas} {...INK} />
    </Svg>
  );
}

export function MeterCapybaraCamera({ className }) {
  return (
    <Svg viewBox="0 0 116 104" className={className}>
      {/* playful camera flash sparkle */}
      <path
        d="M12 36 L16 40 M7 49 H13 M13 61 L18 57"
        fill="none"
        {...INK}
      />
      <path
        d="M23 41 L25 46 L30 48 L25 50 L23 55 L21 50 L16 48 L21 46 Z"
        fill={C.pink}
        {...INK}
      />
      {/* plump seated capybara body (tailless rounded pear loaf) */}
      <path
        d="M32 102 C25 82 32 60 58 60 C84 60 91 82 84 102 Z"
        fill={C.sunset}
        {...INK}
      />
      <path
        d="M46 102 C44 88 49 80 58 80 C67 80 72 88 70 102 Z"
        fill={C.canvas}
      />
      {/* tiny rounded side-set capybara ears */}
      <ellipse cx="36" cy="28" rx="6" ry="7.2" transform="rotate(-18 36 28)" fill={C.sunset} {...INK} />
      <ellipse cx="36.5" cy="28.5" rx="2.6" ry="3.6" transform="rotate(-18 36.5 28.5)" fill={C.blush} />
      <ellipse cx="80" cy="28" rx="6" ry="7.2" transform="rotate(18 80 28)" fill={C.sunset} {...INK} />
      <ellipse cx="79.5" cy="28.5" rx="2.6" ry="3.6" transform="rotate(18 79.5 28.5)" fill={C.blush} />
      {/* iconic blocky rounded-rect capybara head */}
      <path
        d="M35 30 C35 20 44 17 58 17 C72 17 81 20 81 30 C83 41 81 55 71 58 C65 60 51 60 45 58 C35 55 33 41 35 30 Z"
        fill={C.sunset}
        {...INK}
      />
      {/* balanced little blossom-yuzu on flat crown */}
      <path d="M58 6.5 C61 2 67 3 65 7 C63.5 9 60 8.5 58 6.5 Z" fill={C.blush} {...INK} />
      <circle cx="58" cy="12" r="5.8" fill={C.pink} {...INK} />
      <circle cx="56" cy="10.4" r="1.3" fill={C.canvas} />
      {/* calm chill capybara eyes */}
      <path d="M43 35.5 Q47 37.8 51 35.5" fill="none" {...INK} />
      <path d="M65 35.5 Q69 37.8 73 35.5" fill="none" {...INK} />
      <Cheeks lx={41} rx={75} y={42.5} rxs={3.6} rys={2.2} />
      {/* classic capybara nose & calm smile */}
      <path
        d="M55 42 C55 40.3 61 40.3 61 42 C61 43.4 59.4 44.6 58 44.6 C56.6 44.6 55 43.4 55 42 Z"
        fill={C.rose}
      />
      <path d="M58 44.6 V48.2 M54.5 49.5 Q58 51.6 61.5 49.5" fill="none" {...INK} />
      {/* kawaii camera held in front taking a picture */}
      <path d="M49 62 L51.5 57.5 H64.5 L67 62" fill={C.sunset} {...INK} />
      <rect x="37" y="62" width="42" height="26" rx="7" fill={C.canvas} {...INK} />
      <rect x="38.2" y="72" width="39.6" height="6" fill={C.pink} />
      <circle cx="58" cy="75" r="8.5" fill={C.blush} {...INK} />
      <circle cx="58" cy="75" r="4.2" fill={C.rose} />
      <circle cx="56.4" cy="73.2" r="1.4" fill={C.canvas} />
      <circle cx="71.5" cy="67.5" r="2" fill={C.sunset} {...INK} />
      {/* paws gripping camera sides */}
      <ellipse cx="36.5" cy="76" rx="5.2" ry="4" fill={C.canvas} {...INK} />
      <ellipse cx="79.5" cy="76" rx="5.2" ry="4" fill={C.canvas} {...INK} />
      {/* seated little paws resting flush on quota bar */}
      <ellipse cx="42" cy="101.5" rx="6.5" ry="3.2" fill={C.canvas} {...INK} />
      <ellipse cx="74" cy="101.5" rx="6.5" ry="3.2" fill={C.canvas} {...INK} />
    </Svg>
  );
}

export function PeekingCapybaraCritters({ className }) {
  return (
    <Svg viewBox="0 0 144 38" className={className}>
      {/* toadstool (preserved stationery accent) */}
      <path d="M22 38 V28 H32 V38" fill={C.canvas} {...INK} />
      <path d="M12 29 Q12 15 27 15 Q42 15 42 29 Z" fill={C.pink} {...INK} />
      <circle cx="22" cy="22" r="2.2" fill={C.canvas} />
      <circle cx="32" cy="20" r="1.8" fill={C.canvas} />
      {/* tiny bud */}
      <path d="M50 38 V30" fill="none" {...INK} />
      <ellipse cx="50" cy="27" rx="4" ry="5" fill={C.sunset} {...INK} />
      {/* peeking capybara: tiny rounded side ears + blocky flat-topped head + balanced fruit */}
      <ellipse cx="88" cy="23.5" rx="4.8" ry="5.5" transform="rotate(-16 88 23.5)" fill={C.sunset} {...INK} />
      <ellipse cx="130" cy="23.5" rx="4.8" ry="5.5" transform="rotate(16 130 23.5)" fill={C.sunset} {...INK} />
      <path
        d="M88 38 C87 24 93 16.5 109 16.5 C125 16.5 131 24 130 38"
        fill={C.sunset}
        {...INK}
      />
      <ellipse cx="88.5" cy="24" rx="2" ry="2.6" transform="rotate(-16 88.5 24)" fill={C.blush} />
      <ellipse cx="129.5" cy="24" rx="2" ry="2.6" transform="rotate(16 129.5 24)" fill={C.blush} />
      {/* balanced pink blossom-yuzu on flat crown */}
      <path d="M109 5.5 C112 1.8 117 2.5 115.5 6 C114 7.8 111 7.4 109 5.5 Z" fill={C.blush} {...INK} />
      <circle cx="109" cy="11.5" r="5.2" fill={C.pink} {...INK} />
      <circle cx="107.2" cy="10" r="1.2" fill={C.canvas} />
      {/* zen peeking eyes, cheeks & nose */}
      <path d="M96.5 29 Q100 30.8 103.5 29" fill="none" {...INK} />
      <path d="M114.5 29 Q118 30.8 121.5 29" fill="none" {...INK} />
      <Cheeks lx={95} rx={123} y={34} rxs={2.8} rys={1.7} />
      <path
        d="M106.5 34 C106.5 32.7 111.5 32.7 111.5 34 C111.5 35.3 110 36.3 109 36.3 C108 36.3 106.5 35.3 106.5 34 Z"
        fill={C.rose}
      />
    </Svg>
  );
}

export function FooterCapybaraCameraScene({ className }) {
  return (
    <Svg viewBox="0 0 176 176" className={className}>
      {/* tree stump (grounded seamlessly on footer horizon) */}
      <path d="M44 176 V136 H134 V176" fill={C.sunsetDeep} {...INK} />
      <path d="M66 154 V171 M112 150 V169" fill="none" {...INK} />
      <ellipse cx="89" cy="136" rx="45" ry="11" fill={C.sunset} {...INK} />
      <ellipse cx="89" cy="136" rx="24" ry="5.5" fill="none" {...INK} />

      {/* camera flash starburst to the left (photographing the woodland trees!) */}
      <path
        d="M25 68 L28 75 L35 78 L28 81 L25 88 L22 81 L15 78 L22 75 Z"
        fill={C.pink}
        {...INK}
      />
      <path d="M13 98 L21 96 M31 59 L35 64 M34 100 L40 95" fill="none" {...INK} />

      {/* plump capybara seated on stump, facing 3/4 left */}
      <path
        d="M58 134 C53 108 62 84 91 84 C118 84 128 108 122 134 Z"
        fill={C.sunset}
        {...INK}
      />
      {/* warm sunlit belly patch */}
      <path
        d="M68 134 C66 116 74 106 86 106 C97 106 103 116 101 134 Z"
        fill={C.canvas}
        opacity="0.88"
      />
      {/* tiny rounded far ear (clear of balanced fruit) */}
      <ellipse cx="89" cy="48" rx="5.8" ry="7" transform="rotate(-12 89 48)" fill={C.sunset} {...INK} />
      {/* iconic blocky flat-topped capybara head facing left */}
      <path
        d="M84 46 C71 45 58 47 51 53 C45 59 44 68 46 77 C48 86 58 90 75 90 C94 90 108 84 111 70 C113 55 102 47 84 46 Z"
        fill={C.sunset}
        {...INK}
      />
      {/* tiny rounded near ear */}
      <ellipse cx="102" cy="52" rx="6.2" ry="7.5" transform="rotate(18 102 52)" fill={C.sunset} {...INK} />
      <ellipse cx="102" cy="52.5" rx="2.7" ry="3.8" transform="rotate(18 102 52.5)" fill={C.blush} />
      {/* balanced pink blossom-yuzu on flat crown */}
      <path d="M72 30 C75.5 24 82.5 25 81 30.2 C79.5 32.8 75 32.2 72 30 Z" fill={C.blush} {...INK} />
      <circle cx="71" cy="38" r="8" fill={C.pink} {...INK} />
      <circle cx="68.2" cy="35.6" r="1.8" fill={C.canvas} />
      {/* camera neck strap */}
      <path d="M98 87 Q94 102 82 106" fill="none" {...INK} />
      {/* chill photographer eyes */}
      <path d="M58 63 Q62 65.5 66 63" fill="none" {...INK} />
      <path d="M76 63.5 Q81 66.2 86 63.5" fill="none" {...INK} />
      <ellipse cx="86" cy="73" rx="5.2" ry="3" fill={C.pink} />
      {/* classic blocky capybara nose & calm smile */}
      <path
        d="M50 71 C50 69 56.5 69 56.5 71 C56.5 72.8 54.8 74.2 53.2 74.2 C51.6 74.2 50 72.8 50 71 Z"
        fill={C.rose}
      />
      <path d="M53.2 74.2 V78.6 M49.5 80.2 Q53.2 82.6 57 80.2" fill="none" {...INK} />

      {/* retro kawaii camera held cleanly below chin toward the left */}
      <path d="M50 96 L52.5 91.5 H64.5 L67 96" fill={C.sunset} {...INK} />
      <rect x="42" y="96" width="40" height="27" rx="7" fill={C.canvas} {...INK} />
      <rect x="43.2" y="106" width="37.6" height="6.5" fill={C.pink} />
      {/* lens pointing slightly left */}
      <circle cx="56" cy="109.5" r="8.8" fill={C.blush} {...INK} />
      <circle cx="55.5" cy="109.5" r="4.4" fill={C.rose} />
      <circle cx="53.6" cy="107.5" r="1.5" fill={C.canvas} />
      <circle cx="72" cy="101.5" r="2.2" fill={C.sunset} {...INK} />
      {/* paws holding camera */}
      <ellipse cx="44" cy="111" rx="5.5" ry="4.4" fill={C.canvas} {...INK} />
      <ellipse cx="82" cy="111" rx="6" ry="4.8" fill={C.canvas} {...INK} />

      {/* seated stubby paws resting on stump */}
      <ellipse cx="70" cy="135" rx="9" ry="5.5" fill={C.canvas} {...INK} />
      <ellipse cx="109" cy="135" rx="9" ry="5.5" fill={C.canvas} {...INK} />
      <circle cx="70" cy="135" r="2.2" fill={C.pink} />
      <circle cx="109" cy="135" r="2.2" fill={C.pink} />
    </Svg>
  );
}

export function NotebookSpreadSvg({ className }) {
  const ringYs = [74, 158, 242, 326];
  const ruleYs = [62, 102, 142, 182, 222, 262, 302, 342];

  return (
    <Svg viewBox="0 0 580 400" preserveAspectRatio="none" className={className}>
      <defs>
        <clipPath id="bl-notebook-clip">
          <rect x="2" y="2" width="576" height="396" rx="24" />
        </clipPath>
      </defs>

      <g clipPath="url(#bl-notebook-clip)">
        {/* Left Blush page */}
        <rect x="2" y="2" width="288" height="396" fill={C.blush} />
        {/* Right Champagne page */}
        <rect x="290" y="2" width="288" height="396" fill={C.canvas} />
        {/* Faint stationery lines & planner corner box on right page */}
        <g stroke={C.blush} strokeWidth="1.5" strokeLinecap="round">
          {ruleYs.map((y) => (
            <line key={y} x1="322" y1={y} x2="554" y2={y} />
          ))}
        </g>
        <rect x="498" y="24" width="54" height="24" rx="8" fill={C.blush} />
        <line x1="510" y1="36" x2="540" y2="36" stroke={C.blossom} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="536" cy="364" r="4" fill={C.blush} />
        <circle cx="548" cy="364" r="2.5" fill={C.blossom} />
        {/* Center Sunset binder spine */}
        <rect x="275" y="2" width="30" height="396" fill={C.sunset} />
        <line x1="275" y1="2" x2="275" y2="398" {...INK} />
        <line x1="305" y1="2" x2="305" y2="398" {...INK} />
      </g>

      {/* Outer notebook ink frame */}
      <rect x="2" y="2" width="576" height="396" rx="24" fill="none" {...INK} />

      {/* 4 binder rings bridging the spine */}
      {ringYs.map((y) => (
        <g key={y}>
          <circle cx="264" cy={y} r="4.5" fill={C.canvas} {...INK} />
          <circle cx="316" cy={y} r="4.5" fill={C.canvas} {...INK} />
          <path
            d={`M264 ${y - 2} C278 ${y - 14} 302 ${y - 14} 316 ${y - 2}`}
            fill="none"
            {...INK}
          />
        </g>
      ))}
    </Svg>
  );
}

export function WashiTapeSvg({ className, tone = 'blossom' }) {
  const fill = tone === 'sunset' ? C.sunset : C.blossom;
  return (
    <Svg viewBox="0 0 112 28" className={className}>
      <path
        d="M8 3 H104 L109 8 L103 14 L109 20 L104 25 H8 L3 20 L9 14 L3 8 Z"
        fill={fill}
        {...INK}
      />
      <path
        d="M22 14 H90"
        fill="none"
        stroke={C.rose}
        strokeWidth="1.75"
        strokeDasharray="4 6"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function SizeStampSvg({ className }) {
  return (
    <Svg viewBox="0 0 96 96" className={className}>
      <circle cx="48" cy="48" r="44" fill={C.canvas} {...INK} />
      <circle
        cx="48"
        cy="48"
        r="36"
        fill="none"
        stroke={C.rose}
        strokeWidth="1.75"
        strokeDasharray="4 4"
      />
      <circle cx="48" cy="21" r="2.2" fill={C.pink} />
      <circle cx="48" cy="75" r="2.2" fill={C.pink} />
      <text
        x="48"
        y="40"
        textAnchor="middle"
        fill={C.rose}
        fontSize="10.5"
        fontWeight="700"
        fontFamily="Nunito, system-ui, sans-serif"
      >
        target
      </text>
      <text
        x="48"
        y="59"
        textAnchor="middle"
        fill={C.rose}
        fontSize="16"
        fontWeight="700"
        fontFamily="Fredoka, Nunito, system-ui, sans-serif"
      >
        ≤ 100 KB
      </text>
    </Svg>
  );
}

import { MAX_UPLOAD_BYTES } from '@photostudio/shared';

export const MEME_UPLOAD_ALLOWED_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

export const MEME_PACKS = [
  {
    id: 'solo_photos',
    label: 'Photo Reactions',
    players: 'solo',
    description: 'Photo-style solo reaction portraits provided by PhotoStudio',
  },
  {
    id: 'solo_reactions',
    label: 'Classic Illustrated',
    players: 'solo',
    description: 'Illustrated solo reaction faces & dramatic expressions',
  },
  {
    id: 'solo_main_character',
    label: 'Main Character',
    players: 'solo',
    description: 'Confident, goofy, and theatrical solo poses',
  },
  {
    id: 'duo_photos',
    label: 'Photo Reactions',
    players: 'duo',
    description: 'Photo-style two-person meme reaction portraits',
  },
  {
    id: 'duo_iconic',
    label: 'Iconic Duos',
    players: 'duo',
    description: 'Illustrated two-person standoffs, whispers & twin reactions',
  },
  {
    id: 'duo_chaos',
    label: 'Bestie Chaos',
    players: 'duo',
    description: 'Bestie hearts, shared shock & victory poses',
  },
];

export const SYSTEM_PHOTO_MEMES = Object.freeze([
  {
    id: 'photo_solo_side_eye',
    conceptId: 'side_eye',
    title: 'Suspicious Side-Eye',
    caption: 'Criminally offensive side-eye',
    packId: 'solo_photos',
    players: 'solo',
    poseTip: 'Turn your chin slightly left and lock both eyes hard to the side.',
    imageUrl: '/memes/solo-side-eye.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_solo_mind_blown',
    conceptId: 'mind_blown',
    title: 'Mind Blown',
    caption: 'Brain officially left the chat',
    packId: 'solo_photos',
    players: 'solo',
    poseTip: 'Hold both hands beside your temples and burst fingers outward with wide eyes.',
    imageUrl: '/memes/solo-mind-blown.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_solo_shocked_gasp',
    conceptId: 'plot_twist_gasp',
    title: 'Plot Twist Gasp',
    caption: 'NO WAY that just happened',
    packId: 'solo_photos',
    players: 'solo',
    poseTip: 'Clap both palms to your cheeks, open your eyes wide, and gasp!',
    imageUrl: '/memes/solo-shocked-gasp.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_solo_thinking_hard',
    conceptId: 'big_brain_math',
    title: 'Big Brain Math',
    caption: 'Calculating at 200% brainpower',
    packId: 'solo_photos',
    players: 'solo',
    poseTip: 'Rest your index finger on your chin and squint thoughtfully upward.',
    imageUrl: '/memes/solo-thinking-hard.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_solo_smug_sip',
    conceptId: 'smug_sip',
    title: 'Unbothered Tea Sip',
    caption: 'Not my drama, just sipping tea',
    packId: 'solo_photos',
    players: 'solo',
    poseTip: 'Sip an imaginary (or real) mug with one raised brow and a smirk.',
    imageUrl: '/memes/solo-smug-sip.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_solo_chaos_smile',
    conceptId: 'chaos_smile',
    title: 'Smiling Through Chaos',
    caption: 'Everything is totally fine',
    packId: 'solo_photos',
    players: 'solo',
    poseTip: 'Grip both sides of your head with wide panicked eyes and a huge forced grin.',
    imageUrl: '/memes/solo-chaos-smile.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_duo_pointing_standoff',
    conceptId: 'pointing_standoff',
    title: 'Pointing Standoff',
    caption: 'Wait... who did it?!',
    packId: 'duo_photos',
    players: 'duo',
    poseTip: 'Stand left & right, lean in dramatically, and point straight at each other!',
    p1Hint: 'P1 (Left): Point hard right & accuse!',
    p2Hint: 'P2 (Right): Point hard left & gasp!',
    imageUrl: '/memes/duo-pointing-standoff.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_duo_whisper_gossip',
    conceptId: 'spilling_the_tea',
    title: 'Spilling The Tea',
    caption: 'Wait till you hear THIS',
    packId: 'duo_photos',
    players: 'duo',
    poseTip: "P1 cups a hand to whisper into P2's ear while P2 drops their jaw in shock.",
    p1Hint: 'P1: Cup hand & lean in to whisper',
    p2Hint: 'P2: Wide eyes & jaw-drop shock',
    imageUrl: '/memes/duo-whisper-gossip.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_duo_caught_looking',
    conceptId: 'caught_looking',
    title: 'Caught Looking',
    caption: 'Uh oh... busted in 4K',
    packId: 'duo_photos',
    players: 'duo',
    poseTip: 'P1 looks off-frame in awe while P2 turns straight to P1 with a stern glare.',
    p1Hint: 'P1: Look away in starry-eyed awe',
    p2Hint: 'P2: Stare hard at P1, brow furrowed',
    imageUrl: '/memes/duo-caught-looking.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_duo_sunshine_deadpan',
    conceptId: 'sunshine_deadpan',
    title: 'Sunshine & Deadpan',
    caption: 'Every iconic duo dynamic ever',
    packId: 'duo_photos',
    players: 'duo',
    poseTip: 'P1 beams with max happy energy while P2 delivers stone-faced deadpan.',
    p1Hint: 'P1: Biggest smile + jazz hands!',
    p2Hint: 'P2: Zero expression, staring straight',
    imageUrl: '/memes/duo-sunshine-deadpan.jpg',
    source: 'system',
    requiresCors: false,
  },
  {
    id: 'photo_duo_half_heart',
    conceptId: 'half_heart_besties',
    title: 'Half-Heart Besties',
    caption: 'Complete the heart in the center!',
    packId: 'duo_photos',
    players: 'duo',
    poseTip: 'Each person lifts one curved hand to meet in the middle and form a heart.',
    p1Hint: 'P1: Left half of heart in center',
    p2Hint: 'P2: Right half of heart to match!',
    imageUrl: '/memes/duo-half-heart.jpg',
    source: 'system',
    requiresCors: false,
  },
]);

function escapeXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const SVG_FONT = "'Nunito', 'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";
const INK = '#6B1B3D';
const ROSE = '#C43670';

function encodeSvgDataUrl(svgMarkup) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

function buildMemeCardSvg({
  bg = '#FBF4EB',
  band = '#FBD9E5',
  accent = '#F3CC97',
  badge = 'SOLO',
  topText = '',
  bottomText = '',
  scene = '',
}) {
  const safeBadge = escapeXml(badge);
  const safeTop = escapeXml(topText);
  const safeBottom = escapeXml(bottomText);

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">`,
    `<rect width="640" height="640" fill="${bg}"/>`,
    `<rect x="0" y="0" width="640" height="128" fill="${band}"/>`,
    `<rect x="0" y="516" width="640" height="124" fill="${band}"/>`,
    `<circle cx="92" cy="186" r="46" fill="${accent}" opacity="0.45"/>`,
    `<circle cx="554" cy="462" r="58" fill="${accent}" opacity="0.45"/>`,
    `<line x1="0" y1="128" x2="640" y2="128" stroke="${ROSE}" stroke-width="4"/>`,
    `<line x1="0" y1="516" x2="640" y2="516" stroke="${ROSE}" stroke-width="4"/>`,
    // Corner badge
    `<rect x="24" y="20" width="96" height="34" rx="17" fill="${accent}" stroke="${ROSE}" stroke-width="3"/>`,
    `<text x="72" y="43" text-anchor="middle" font-family="${SVG_FONT}" font-size="16" font-weight="900" fill="${INK}" letter-spacing="1.2">${safeBadge}</text>`,
    // Sparkles
    `<path d="M582 28 L588 42 L602 48 L588 54 L582 68 L576 54 L562 48 L576 42 Z" fill="${accent}" stroke="${ROSE}" stroke-width="3" stroke-linejoin="round"/>`,
    // Top title
    `<text x="320" y="96" text-anchor="middle" font-family="${SVG_FONT}" font-size="34" font-weight="900" fill="${INK}">${safeTop}</text>`,
    // Main illustration scene
    scene,
    // Bottom caption pill
    `<rect x="44" y="544" width="552" height="68" rx="22" fill="${bg}" stroke="${ROSE}" stroke-width="4"/>`,
    `<text x="320" y="587" text-anchor="middle" font-family="${SVG_FONT}" font-size="25" font-weight="800" fill="${INK}">${safeBottom}</text>`,
    `</svg>`,
  ].join('');

  return encodeSvgDataUrl(svg);
}

/** Shared solo character base: head, shoulders, cheeks. */
function soloBase({ cx = 320, cy = 320, shirt = '#F283AF', face = '#FFE6D4', tilt = 0 } = {}) {
  return [
    `<g transform="translate(${cx} ${cy}) rotate(${tilt})">`,
    // Shoulders
    `<path d="M-135 190 C-135 110 -80 84 0 84 C80 84 135 110 135 190 Z" fill="${shirt}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`,
    // Collar
    `<path d="M-36 86 Q0 118 36 86" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    // Ears
    `<circle cx="-92" cy="-10" r="20" fill="${face}" stroke="${INK}" stroke-width="6"/>`,
    `<circle cx="92" cy="-10" r="20" fill="${face}" stroke="${INK}" stroke-width="6"/>`,
    // Head
    `<rect x="-88" y="-110" width="176" height="186" rx="84" fill="${face}" stroke="${INK}" stroke-width="6"/>`,
    // Hair swoop
    `<path d="M-90 -30 C-94 -112 -40 -132 10 -126 C64 -120 96 -86 90 -24 C66 -66 26 -84 -16 -76 C-52 -70 -72 -52 -90 -30 Z" fill="${INK}"/>`,
    // Rosy cheeks
    `<ellipse cx="-52" cy="18" rx="16" ry="9" fill="#F283AF" opacity="0.65"/>`,
    `<ellipse cx="52" cy="18" rx="16" ry="9" fill="#F283AF" opacity="0.65"/>`,
    `</g>`,
  ].join('');
}

/** Shared duo pair character base (P1 left, P2 right). */
function duoBase({
  p1Shirt = '#F283AF',
  p2Shirt = '#F3CC97',
  p1Face = '#FFE6D4',
  p2Face = '#F7D3BA',
  p1X = 188,
  p2X = 452,
  y = 338,
  p1Tilt = 0,
  p2Tilt = 0,
} = {}) {
  const person = (cx, shirt, face, tilt, label, labelBg) => [
    `<g transform="translate(${cx} ${y}) rotate(${tilt})">`,
    `<path d="M-94 170 C-94 102 -54 76 0 76 C54 76 94 102 94 170 Z" fill="${shirt}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>`,
    `<circle cx="-68" cy="-8" r="15" fill="${face}" stroke="${INK}" stroke-width="5"/>`,
    `<circle cx="68" cy="-8" r="15" fill="${face}" stroke="${INK}" stroke-width="5"/>`,
    `<rect x="-66" y="-86" width="132" height="146" rx="64" fill="${face}" stroke="${INK}" stroke-width="5.5"/>`,
    `<path d="M-68 -24 C-72 -88 -26 -104 8 -98 C48 -92 72 -66 68 -20 C48 -52 18 -64 -12 -58 C-40 -52 -54 -40 -68 -24 Z" fill="${INK}"/>`,
    `<ellipse cx="-38" cy="14" rx="12" ry="7" fill="#F283AF" opacity="0.6"/>`,
    `<ellipse cx="38" cy="14" rx="12" ry="7" fill="#F283AF" opacity="0.6"/>`,
    `<rect x="-26" y="-128" width="52" height="26" rx="13" fill="${labelBg}" stroke="${ROSE}" stroke-width="3"/>`,
    `<text x="0" y="-110" text-anchor="middle" font-family="${SVG_FONT}" font-size="14" font-weight="900" fill="${INK}">${label}</text>`,
    `</g>`,
  ].join('');

  return (
    person(p1X, p1Shirt, p1Face, p1Tilt, 'P1', '#FBD9E5') +
    person(p2X, p2Shirt, p2Face, p2Tilt, 'P2', '#F3CC97')
  );
}

const RAW_MEME_PRESETS = [
  // ======================== SOLO: CLASSIC REACTIONS ========================
  {
    id: 'solo_side_eye',
    conceptId: 'side_eye',
    title: 'Bombastic Side-Eye',
    caption: 'Criminally offensive side-eye',
    packId: 'solo_reactions',
    players: 'solo',
    poseTip: 'Turn your chin slightly left and lock both eyes hard to the side.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'SOLO',
      topText: 'BOMBASTIC SIDE-EYE',
      bottomText: 'Turn slightly · Lock eyes sideways',
      scene: [
        soloBase({ cx: 310, cy: 325, shirt: '#F283AF', tilt: -4 }),
        // Narrow suspicious eyes darting right
        `<g transform="translate(310 325) rotate(-4)">`,
        `<ellipse cx="-32" cy="-14" rx="22" ry="13" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<ellipse cx="36" cy="-14" rx="22" ry="13" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-18" cy="-14" r="8" fill="${INK}"/>`,
        `<circle cx="50" cy="-14" r="8" fill="${INK}"/>`,
        `<line x1="-58" y1="-34" x2="-8" y2="-28" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`,
        `<line x1="12" y1="-28" x2="62" y2="-36" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`,
        // Pursed sideways mouth
        `<path d="M-12 36 Q10 30 28 38" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `</g>`,
        // Comic suspicion arrow
        `<path d="M446 296 L536 296 M514 276 L538 296 L514 316" fill="none" stroke="${ROSE}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<text x="492" y="264" text-anchor="middle" font-family="${SVG_FONT}" font-size="22" font-weight="900" fill="${ROSE}">HMM...</text>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_mind_blown',
    conceptId: 'mind_blown',
    title: 'Mind Blown (Doodle)',
    caption: 'Brain officially left the chat',
    packId: 'solo_reactions',
    players: 'solo',
    poseTip: 'Put both hands beside your temples and pop fingers outward with wide eyes.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#F283AF',
      badge: 'SOLO',
      topText: 'MIND BLOWN',
      bottomText: 'Hands by temples · Pop fingers out!',
      scene: [
        // Explosion rays behind head
        `<path d="M320 142 L338 190 L388 158 L374 206 L432 194 L402 238 L452 254 L406 274 L234 274 L188 254 L238 238 L208 194 L266 206 L252 158 L302 190 Z" fill="#F3CC97" stroke="${ROSE}" stroke-width="4" stroke-linejoin="round"/>`,
        soloBase({ cx: 320, cy: 332, shirt: '#C43670' }),
        `<g transform="translate(320 332)">`,
        // Wide shocked eyes
        `<circle cx="-34" cy="-16" r="18" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="34" cy="-16" r="18" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-34" cy="-16" r="7" fill="${INK}"/>`,
        `<circle cx="34" cy="-16" r="7" fill="${INK}"/>`,
        `<path d="M-56 -44 Q-34 -60 -14 -44" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M14 -44 Q34 -60 56 -44" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        // Jaw-drop O mouth
        `<ellipse cx="0" cy="36" rx="22" ry="26" fill="${ROSE}" stroke="${INK}" stroke-width="5"/>`,
        // Exploding hands left & right
        `<g transform="translate(-148 -18) rotate(-18)">`,
        `<rect x="-22" y="-20" width="44" height="50" rx="18" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<path d="M-24 -22 L-42 -48 M-8 -28 L-14 -58 M10 -28 L16 -56 M24 -18 L44 -42" stroke="${ROSE}" stroke-width="6" stroke-linecap="round"/>`,
        `</g>`,
        `<g transform="translate(148 -18) rotate(18)">`,
        `<rect x="-22" y="-20" width="44" height="50" rx="18" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<path d="M-24 -18 L-44 -42 M-10 -28 L-16 -56 M8 -28 L14 -58 M24 -22 L42 -48" stroke="${ROSE}" stroke-width="6" stroke-linecap="round"/>`,
        `</g>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_thinking',
    conceptId: 'big_brain_math',
    title: 'Big Brain Math (Doodle)',
    caption: 'Calculating at 200% brainpower',
    packId: 'solo_reactions',
    players: 'solo',
    poseTip: 'Rest your index finger on your chin and squint thoughtfully upward.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'SOLO',
      topText: 'BIG BRAIN MATH',
      bottomText: 'Finger on chin · Squint upward',
      scene: [
        // Floating math symbols
        `<text x="112" y="214" font-family="${SVG_FONT}" font-size="36" font-weight="900" fill="${ROSE}">2+2=?</text>`,
        `<text x="488" y="206" font-family="${SVG_FONT}" font-size="34" font-weight="900" fill="${ROSE}">π × ∞</text>`,
        `<text x="518" y="294" font-family="${SVG_FONT}" font-size="40" font-weight="900" fill="${INK}">???</text>`,
        soloBase({ cx: 304, cy: 332, shirt: '#F3CC97', tilt: 4 }),
        `<g transform="translate(304 332) rotate(4)">`,
        `<ellipse cx="-32" cy="-16" rx="18" ry="12" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<ellipse cx="32" cy="-16" rx="18" ry="12" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-36" cy="-21" r="6" fill="${INK}"/>`,
        `<circle cx="28" cy="-21" r="6" fill="${INK}"/>`,
        `<path d="M-54 -34 Q-32 -44 -12 -32" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M12 -38 Q32 -52 54 -36" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M-16 32 Q0 24 18 32" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        // Thinking hand under chin
        `<path d="M-56 96 L-26 62 L36 62 C52 62 56 80 42 86 L-12 96 Z" fill="#FFE6D4" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
        `<line x1="-24" y1="62" x2="-4" y2="34" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>`,
        `<line x1="-24" y1="62" x2="-4" y2="34" stroke="#FFE6D4" stroke-width="6" stroke-linecap="round"/>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_shocked_gasp',
    conceptId: 'plot_twist_gasp',
    title: 'Plot Twist Gasp (Doodle)',
    caption: 'NO WAY that just happened',
    packId: 'solo_reactions',
    players: 'solo',
    poseTip: 'Clap both palms to your cheeks, open your eyes wide, and gasp!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBC2D6',
      accent: '#F3CC97',
      badge: 'SOLO',
      topText: 'PLOT TWIST GASP',
      bottomText: 'Palms on cheeks · Biggest gasp!',
      scene: [
        `<text x="114" y="220" font-family="${SVG_FONT}" font-size="44" font-weight="900" fill="${ROSE}">!</text>`,
        `<text x="526" y="220" font-family="${SVG_FONT}" font-size="44" font-weight="900" fill="${ROSE}">!</text>`,
        soloBase({ cx: 320, cy: 332, shirt: '#F283AF' }),
        `<g transform="translate(320 332)">`,
        `<circle cx="-32" cy="-20" r="19" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="32" cy="-20" r="19" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-32" cy="-20" r="9" fill="${INK}"/>`,
        `<circle cx="32" cy="-20" r="9" fill="${INK}"/>`,
        `<circle cx="-36" cy="-24" r="3" fill="#FBF4EB"/>`,
        `<circle cx="28" cy="-24" r="3" fill="#FBF4EB"/>`,
        `<ellipse cx="0" cy="34" rx="20" ry="28" fill="${ROSE}" stroke="${INK}" stroke-width="5"/>`,
        // Palms pressed on cheeks
        `<ellipse cx="-84" cy="30" rx="24" ry="44" transform="rotate(-14 -84 30)" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<ellipse cx="84" cy="30" rx="24" ry="44" transform="rotate(14 84 30)" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_smug_sip',
    conceptId: 'smug_sip',
    title: 'Unbothered Sip',
    caption: 'Not my drama, just sipping tea',
    packId: 'solo_reactions',
    players: 'solo',
    poseTip: 'Hold an imaginary cup near your chin, raise one brow, and smirk.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#FBD9E5',
      badge: 'SOLO',
      topText: 'UNBOTHERED SIP',
      bottomText: 'Sip invisible tea · Raised eyebrow',
      scene: [
        soloBase({ cx: 308, cy: 330, shirt: '#C43670' }),
        `<g transform="translate(308 330)">`,
        `<ellipse cx="-32" cy="-16" rx="16" ry="9" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<ellipse cx="32" cy="-18" rx="16" ry="12" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-30" cy="-16" r="5.5" fill="${INK}"/>`,
        `<circle cx="34" cy="-18" r="6" fill="${INK}"/>`,
        `<line x1="-50" y1="-32" x2="-14" y2="-30" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M14 -38 Q34 -56 54 -36" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M-12 28 Q8 38 26 24" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        // Cute tea mug
        `<rect x="34" y="34" width="76" height="68" rx="14" fill="#F3CC97" stroke="${INK}" stroke-width="5"/>`,
        `<path d="M110 48 C132 48 132 86 110 86" fill="none" stroke="${INK}" stroke-width="6"/>`,
        `<text x="72" y="76" text-anchor="middle" font-family="${SVG_FONT}" font-size="22" font-weight="900" fill="${INK}">TEA</text>`,
        `<path d="M58 24 Q52 10 60 -2 M82 22 Q76 8 84 -4" fill="none" stroke="${ROSE}" stroke-width="4" stroke-linecap="round"/>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_chaos_scream',
    title: 'Internal Screaming',
    caption: 'Everything is totally fine',
    packId: 'solo_reactions',
    players: 'solo',
    poseTip: 'Grip both sides of your head with a huge wide grin-grimace.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F283AF',
      badge: 'SOLO',
      topText: 'INTERNAL SCREAMING',
      bottomText: 'Grip your head · Smile through chaos',
      scene: [
        // Zig-zag panic lines
        `<path d="M90 220 L122 246 L96 270 L132 294" fill="none" stroke="${ROSE}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M550 220 L518 246 L544 270 L508 294" fill="none" stroke="${ROSE}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
        soloBase({ cx: 320, cy: 332, shirt: '#F3CC97' }),
        `<g transform="translate(320 332)">`,
        `<circle cx="-32" cy="-16" r="17" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="32" cy="-16" r="17" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-32" cy="-16" r="4.5" fill="${INK}"/>`,
        `<circle cx="32" cy="-16" r="4.5" fill="${INK}"/>`,
        // Clenched teeth grin
        `<rect x="-40" y="18" width="80" height="30" rx="14" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<line x1="-38" y1="33" x2="38" y2="33" stroke="${INK}" stroke-width="3.5"/>`,
        `<line x1="-16" y1="18" x2="-16" y2="48" stroke="${INK}" stroke-width="3.5"/>`,
        `<line x1="16" y1="18" x2="16" y2="48" stroke="${INK}" stroke-width="3.5"/>`,
        // Hands gripping top sides of head
        `<rect x="-112" y="-76" width="38" height="62" rx="18" transform="rotate(14 -93 -45)" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<rect x="74" y="-76" width="38" height="62" rx="18" transform="rotate(-14 93 -45)" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `</g>`,
      ].join(''),
    }),
  },

  // ======================== SOLO: MAIN CHARACTER ========================
  {
    id: 'solo_finger_guns',
    title: 'Smooth Finger Guns',
    caption: 'Ayyyyy right back at ya',
    packId: 'solo_main_character',
    players: 'solo',
    poseTip: 'Lean toward the lens, wink one eye, and aim double finger guns!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#F283AF',
      badge: 'SOLO',
      topText: 'SMOOTH FINGER GUNS',
      bottomText: 'Wink + Double finger guns at lens',
      scene: [
        soloBase({ cx: 320, cy: 330, shirt: '#F283AF', tilt: -5 }),
        `<g transform="translate(320 330) rotate(-5)">`,
        // Left eye open, right eye winking
        `<circle cx="-32" cy="-16" r="14" fill="#FBF4EB" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="-32" cy="-16" r="6" fill="${INK}"/>`,
        `<path d="M16 -14 Q34 -28 50 -14" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M-26 24 Q4 48 34 20" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        // Finger guns on left & right
        `<g transform="translate(-138 42)">`,
        `<rect x="-26" y="-12" width="52" height="36" rx="14" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<rect x="16" y="-12" width="40" height="16" rx="8" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<rect x="-12" y="-36" width="16" height="30" rx="8" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `</g>`,
        `<g transform="translate(138 42) scale(-1 1)">`,
        `<rect x="-26" y="-12" width="52" height="36" rx="14" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<rect x="16" y="-12" width="40" height="16" rx="8" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<rect x="-12" y="-36" width="16" height="30" rx="8" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `</g>`,
        `</g>`,
        `<text x="116" y="218" font-family="${SVG_FONT}" font-size="26" font-weight="900" fill="${ROSE}">PEW!</text>`,
        `<text x="524" y="218" text-anchor="end" font-family="${SVG_FONT}" font-size="26" font-weight="900" fill="${ROSE}">PEW!</text>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_peace_cool',
    title: 'Too Cool Peace',
    caption: 'Unstoppable main character aura',
    packId: 'solo_main_character',
    players: 'solo',
    poseTip: 'Tilt your chin up and hold a crisp V peace sign beside one eye.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'SOLO',
      topText: 'TOO COOL PEACE',
      bottomText: 'Chin up · Peace sign by one eye',
      scene: [
        soloBase({ cx: 308, cy: 332, shirt: '#C43670', tilt: 5 }),
        `<g transform="translate(308 332) rotate(5)">`,
        // Cool shades
        `<rect x="-64" y="-32" width="54" height="32" rx="10" fill="${INK}" stroke="${ROSE}" stroke-width="4"/>`,
        `<rect x="10" y="-32" width="54" height="32" rx="10" fill="${INK}" stroke="${ROSE}" stroke-width="4"/>`,
        `<line x1="-10" y1="-18" x2="10" y2="-18" stroke="${ROSE}" stroke-width="5"/>`,
        `<line x1="-54" y1="-22" x2="-34" y2="-22" stroke="#FBF4EB" stroke-width="4" stroke-linecap="round"/>`,
        `<line x1="20" y1="-22" x2="40" y2="-22" stroke="#FBF4EB" stroke-width="4" stroke-linecap="round"/>`,
        `<path d="M-18 28 Q6 42 28 24" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        // Peace hand
        `<g transform="translate(116 14)">`,
        `<line x1="-8" y1="0" x2="-24" y2="-56" stroke="${INK}" stroke-width="18" stroke-linecap="round"/>`,
        `<line x1="-8" y1="0" x2="-24" y2="-56" stroke="#FFE6D4" stroke-width="8" stroke-linecap="round"/>`,
        `<line x1="8" y1="0" x2="24" y2="-56" stroke="${INK}" stroke-width="18" stroke-linecap="round"/>`,
        `<line x1="8" y1="0" x2="24" y2="-56" stroke="#FFE6D4" stroke-width="8" stroke-linecap="round"/>`,
        `<rect x="-24" y="-6" width="48" height="44" rx="18" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `</g>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_dramatic_faint',
    title: 'Victorian Faint',
    caption: 'Oh heavens, fetch the fainting couch',
    packId: 'solo_main_character',
    players: 'solo',
    poseTip: 'Press the back of one hand dramatically against your forehead and tilt back.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBC2D6',
      accent: '#F3CC97',
      badge: 'SOLO',
      topText: 'VICTORIAN FAINT',
      bottomText: 'Back of hand on forehead · Tilt back',
      scene: [
        soloBase({ cx: 320, cy: 338, shirt: '#F3CC97', tilt: 14 }),
        `<g transform="translate(320 338) rotate(14)">`,
        // Closed dramatic swoon eyes
        `<path d="M-48 -14 Q-32 0 -16 -14" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M16 -14 Q32 0 48 -14" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<ellipse cx="0" cy="30" rx="16" ry="12" fill="${ROSE}" stroke="${INK}" stroke-width="5"/>`,
        // Forehead hand
        `<path d="M-76 -66 C-46 -92 46 -92 78 -62 C92 -48 76 -26 52 -36 L-56 -38 C-78 -38 -88 -54 -76 -66 Z" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `</g>`,
        `<text x="114" y="210" font-family="${SVG_FONT}" font-size="24" font-weight="900" fill="${ROSE}">*GASP*</text>`,
      ].join(''),
    }),
  },
  {
    id: 'solo_chef_kiss',
    title: "Chef's Kiss",
    caption: 'Absolute 10 out of 10 perfection',
    packId: 'solo_main_character',
    players: 'solo',
    poseTip: 'Pinch your fingers near your lips, close your eyes blissfully, and smile.',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'SOLO',
      topText: "CHEF'S KISS",
      bottomText: 'Pinched fingers by lips · Happy squint',
      scene: [
        soloBase({ cx: 300, cy: 334, shirt: '#F283AF', tilt: -4 }),
        `<g transform="translate(300 334) rotate(-4)">`,
        `<path d="M-48 -14 Q-32 -28 -16 -14" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M16 -14 Q32 -28 48 -14" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M-18 26 Q0 42 18 26" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        // Pinched fingers hand
        `<g transform="translate(96 28)">`,
        `<circle cx="-12" cy="-12" r="18" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<path d="M-6 -28 L18 -54 M6 -24 L36 -42 M14 -14 L42 -18" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`,
        `</g>`,
        `</g>`,
        // Floating heart & sparkle
        `<path d="M478 242 C478 228 498 224 504 238 C510 224 530 228 530 242 C530 262 504 278 504 278 C504 278 478 262 478 242 Z" fill="${ROSE}" stroke="${INK}" stroke-width="4"/>`,
        `<text x="504" y="214" text-anchor="middle" font-family="${SVG_FONT}" font-size="22" font-weight="900" fill="${ROSE}">MWAH!</text>`,
      ].join(''),
    }),
  },

  // ======================== DUO: ICONIC DUOS ========================
  {
    id: 'duo_pointing',
    conceptId: 'pointing_standoff',
    title: 'The Pointing Standoff',
    caption: 'Wait... who did it?!',
    packId: 'duo_iconic',
    players: 'duo',
    poseTip: 'Stand on left & right, lean in dramatically, and point straight at each other!',
    p1Hint: 'P1 (Left): Point hard right & accuse!',
    p2Hint: 'P2 (Right): Point hard left & gasp!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'DUO',
      topText: 'THE POINTING STANDOFF',
      bottomText: 'P1 points right · P2 points left!',
      scene: [
        duoBase({ p1Tilt: 5, p2Tilt: -5 }),
        // P1 surprised eyes looking right
        `<g transform="translate(188 338) rotate(5)">`,
        `<circle cx="-20" cy="-12" r="12" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="24" cy="-12" r="12" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="-15" cy="-12" r="5" fill="${INK}"/>`,
        `<circle cx="29" cy="-12" r="5" fill="${INK}"/>`,
        `<ellipse cx="6" cy="24" rx="13" ry="15" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        // P2 surprised eyes looking left
        `<g transform="translate(452 338) rotate(-5)">`,
        `<circle cx="-24" cy="-12" r="12" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="20" cy="-12" r="12" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="-29" cy="-12" r="5" fill="${INK}"/>`,
        `<circle cx="15" cy="-12" r="5" fill="${INK}"/>`,
        `<ellipse cx="-6" cy="24" rx="13" ry="15" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        // Crossing pointing arrows in center
        `<path d="M250 388 L352 388 M332 372 L354 388 L332 404" fill="none" stroke="${ROSE}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M390 426 L288 426 M308 410 L286 426 L308 442" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
      ].join(''),
    }),
  },
  {
    id: 'duo_gossip',
    conceptId: 'spilling_the_tea',
    title: 'Spilling The Tea (Doodle)',
    caption: 'Wait till you hear THIS',
    packId: 'duo_iconic',
    players: 'duo',
    poseTip: 'P1 cups a hand to whisper into P2’s ear while P2 drops their jaw in shock.',
    p1Hint: 'P1: Cup hand & lean in to whisper',
    p2Hint: 'P2: Wide eyes & jaw-drop shock',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#F283AF',
      badge: 'DUO',
      topText: 'SPILLING THE TEA',
      bottomText: 'P1 whispers secret · P2 jaw drops!',
      scene: [
        duoBase({ p1X: 222, p2X: 432, p1Tilt: 10, p2Tilt: -4 }),
        `<g transform="translate(222 338) rotate(10)">`,
        `<path d="M-28 -12 Q-16 -22 -4 -12" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
        `<path d="M10 -12 Q22 -22 34 -12" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
        `<path d="M12 22 Q28 32 42 18" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
        // Whisper hand
        `<ellipse cx="66" cy="24" rx="18" ry="28" transform="rotate(-24 66 24)" fill="#FFE6D4" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        `<g transform="translate(432 338) rotate(-4)">`,
        `<circle cx="-22" cy="-14" r="14" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="22" cy="-14" r="14" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="-22" cy="-14" r="6" fill="${INK}"/>`,
        `<circle cx="22" cy="-14" r="6" fill="${INK}"/>`,
        `<ellipse cx="0" cy="26" rx="16" ry="20" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        `<text x="326" y="264" text-anchor="middle" font-family="${SVG_FONT}" font-size="22" font-weight="900" fill="${ROSE}">psst...!</text>`,
      ].join(''),
    }),
  },
  {
    id: 'duo_twin_side_eye',
    title: 'Twin Side-Eye',
    caption: 'Synchronized silent judgment',
    packId: 'duo_iconic',
    players: 'duo',
    poseTip: 'Both cross your arms and deliver matching unimpressed side-eye to the right.',
    p1Hint: 'P1: Cross arms + stern side-eye',
    p2Hint: 'P2: Match P1 angle & stare!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'DUO',
      topText: 'TWIN SIDE-EYE',
      bottomText: 'Both cross arms · Matching side-eye',
      scene: [
        duoBase({ p1Tilt: -3, p2Tilt: -3 }),
        ...[188, 452].map((cx) =>
          [
            `<g transform="translate(${cx} 338) rotate(-3)">`,
            `<ellipse cx="-22" cy="-12" rx="15" ry="9" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
            `<ellipse cx="22" cy="-12" rx="15" ry="9" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
            `<circle cx="-13" cy="-12" r="5.5" fill="${INK}"/>`,
            `<circle cx="31" cy="-12" r="5.5" fill="${INK}"/>`,
            `<line x1="-38" y1="-26" x2="-6" y2="-23" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `<line x1="6" y1="-23" x2="38" y2="-26" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `<line x1="-14" y1="24" x2="18" y2="24" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `</g>`,
          ].join('')
        ),
      ].join(''),
    }),
  },
  {
    id: 'duo_caught_looking',
    conceptId: 'caught_looking',
    title: 'Caught Looking (Doodle)',
    caption: 'Uh oh... busted in 4K',
    packId: 'duo_iconic',
    players: 'duo',
    poseTip: 'P1 looks off-frame in awe while P2 turns straight to P1 with a stern glare.',
    p1Hint: 'P1: Look away in starry-eyed awe',
    p2Hint: 'P2: Stare hard at P1, brow furrowed',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBC2D6',
      accent: '#F3CC97',
      badge: 'DUO',
      topText: 'CAUGHT LOOKING',
      bottomText: 'P1 stares off-frame · P2 glares!',
      scene: [
        duoBase({ p1Tilt: -6, p2Tilt: -4 }),
        // P1 starry awe looking left
        `<g transform="translate(188 338) rotate(-6)">`,
        `<circle cx="-22" cy="-12" r="13" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="22" cy="-12" r="13" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="-28" cy="-12" r="6" fill="${INK}"/>`,
        `<circle cx="16" cy="-12" r="6" fill="${INK}"/>`,
        `<ellipse cx="-4" cy="24" rx="12" ry="14" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        // P2 glaring right at P1
        `<g transform="translate(452 338) rotate(-4)">`,
        `<ellipse cx="-22" cy="-10" rx="14" ry="9" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<ellipse cx="22" cy="-10" rx="14" ry="9" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="-29" cy="-10" r="5.5" fill="${INK}"/>`,
        `<circle cx="15" cy="-10" r="5.5" fill="${INK}"/>`,
        `<line x1="-38" y1="-26" x2="-8" y2="-18" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<line x1="8" y1="-18" x2="38" y2="-26" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<path d="M-16 28 Q0 18 16 28" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'duo_secret_agents',
    title: 'Secret Agents',
    caption: 'Too cool to look at explosions',
    packId: 'duo_iconic',
    players: 'duo',
    poseTip: 'Stand back-to-back or shoulder-to-shoulder with serious action-movie faces.',
    p1Hint: 'P1: Chin up, arms crossed / cool pose',
    p2Hint: 'P2: Lean back-to-back, dead-serious!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#FBD9E5',
      badge: 'DUO',
      topText: 'SECRET AGENTS',
      bottomText: 'Back-to-back · Dead-serious faces',
      scene: [
        duoBase({ p1X: 224, p2X: 416, p1Shirt: '#6B1B3D', p2Shirt: '#C43670' }),
        ...[224, 416].map((cx) =>
          [
            `<g transform="translate(${cx} 338)">`,
            `<rect x="-48" y="-26" width="42" height="24" rx="8" fill="${INK}" stroke="#F3CC97" stroke-width="3.5"/>`,
            `<rect x="6" y="-26" width="42" height="24" rx="8" fill="${INK}" stroke="#F3CC97" stroke-width="3.5"/>`,
            `<line x1="-6" y1="-14" x2="6" y2="-14" stroke="#F3CC97" stroke-width="4"/>`,
            `<line x1="-14" y1="24" x2="14" y2="24" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `</g>`,
          ].join('')
        ),
      ].join(''),
    }),
  },
  {
    id: 'duo_golden_black_cat',
    conceptId: 'sunshine_deadpan',
    title: 'Sunshine & Deadpan (Doodle)',
    caption: 'Every iconic duo dynamic ever',
    packId: 'duo_iconic',
    players: 'duo',
    poseTip: 'P1 beams with maximal happy energy while P2 delivers pure stone-faced deadpan.',
    p1Hint: 'P1: Biggest smile + sparkly hands!',
    p2Hint: 'P2: Zero expression, staring straight',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F3CC97',
      badge: 'DUO',
      topText: 'SUNSHINE & DEADPAN',
      bottomText: 'P1 max happy · P2 zero expression',
      scene: [
        duoBase({ p1Shirt: '#F3CC97', p2Shirt: '#6B1B3D', p1Tilt: 5, p2Tilt: 0 }),
        // P1 beaming
        `<g transform="translate(188 338) rotate(5)">`,
        `<path d="M-36 -14 Q-22 -28 -8 -14" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `<path d="M8 -14 Q22 -28 36 -14" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `<path d="M-26 16 Q0 46 26 16 Z" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        // P2 stone-faced deadpan
        `<g transform="translate(452 338)">`,
        `<line x1="-34" y1="-14" x2="-10" y2="-14" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<line x1="10" y1="-14" x2="34" y2="-14" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
        `<line x1="-18" y1="26" x2="18" y2="26" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `</g>`,
        `<text x="188" y="182" text-anchor="middle" font-family="${SVG_FONT}" font-size="22" font-weight="900" fill="${ROSE}">YAY!!</text>`,
        `<text x="452" y="182" text-anchor="middle" font-family="${SVG_FONT}" font-size="22" font-weight="900" fill="${INK}">...</text>`,
      ].join(''),
    }),
  },

  // ======================== DUO: BESTIE CHAOS ========================
  {
    id: 'duo_half_heart',
    conceptId: 'half_heart_besties',
    title: 'Half-Heart Besties (Doodle)',
    caption: 'Complete the heart in the center!',
    packId: 'duo_chaos',
    players: 'duo',
    poseTip: 'Each person lifts one hand to the center to build a giant shared heart.',
    p1Hint: 'P1: Left half of heart in center',
    p2Hint: 'P2: Right half of heart to match!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBD9E5',
      accent: '#F283AF',
      badge: 'DUO',
      topText: 'HALF-HEART BESTIES',
      bottomText: 'Meet in the center to form a heart',
      scene: [
        duoBase({ p1X: 176, p2X: 464, p1Tilt: 6, p2Tilt: -6 }),
        ...[176, 464].map((cx) =>
          [
            `<g transform="translate(${cx} 338)">`,
            `<path d="M-32 -12 Q-20 -24 -8 -12" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `<path d="M8 -12 Q20 -24 32 -12" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `<path d="M-18 20 Q0 36 18 20" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `</g>`,
          ].join('')
        ),
        // Big heart in the middle
        `<path d="M320 432 C320 432 254 386 254 344 C254 316 278 298 302 312 C312 318 318 326 320 332 C322 326 328 318 338 312 C362 298 386 316 386 344 C386 386 320 432 320 432 Z" fill="${ROSE}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`,
      ].join(''),
    }),
  },
  {
    id: 'duo_same_braincell',
    title: 'Same Braincell Gasp',
    caption: 'LOOK AT THAT RIGHT THERE!!',
    packId: 'duo_chaos',
    players: 'duo',
    poseTip: 'Both lean in close, open your mouths wide, and point toward the center!',
    p1Hint: 'P1: Lean in, point center & gasp!',
    p2Hint: 'P2: Lean in, point center & gasp!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#F283AF',
      badge: 'DUO',
      topText: 'SAME BRAINCELL GASP',
      bottomText: 'Both point at center & gasp wide!',
      scene: [
        duoBase({ p1Tilt: 8, p2Tilt: -8 }),
        ...[
          { cx: 188, tilt: 8 },
          { cx: 452, tilt: -8 },
        ].map(({ cx, tilt }) =>
          [
            `<g transform="translate(${cx} 338) rotate(${tilt})">`,
            `<circle cx="-22" cy="-14" r="14" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
            `<circle cx="22" cy="-14" r="14" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
            `<circle cx="-22" cy="-14" r="6" fill="${INK}"/>`,
            `<circle cx="22" cy="-14" r="6" fill="${INK}"/>`,
            `<ellipse cx="0" cy="26" rx="18" ry="22" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
            `</g>`,
          ].join('')
        ),
        // Starburst in center
        `<path d="M320 264 L334 294 L368 298 L342 320 L350 352 L320 336 L290 352 L298 320 L272 298 L306 294 Z" fill="#F3CC97" stroke="${ROSE}" stroke-width="4.5" stroke-linejoin="round"/>`,
      ].join(''),
    }),
  },
  {
    id: 'duo_thumbs_cry',
    title: 'Thumbs Up Through Pain',
    caption: 'We are totally surviving this',
    packId: 'duo_chaos',
    players: 'duo',
    poseTip: 'P1 flashes an awkward forced thumbs-up while P2 wipes an imaginary dramatic tear.',
    p1Hint: 'P1: Awkward thumbs up + tight smile',
    p2Hint: 'P2: Wipe fake tear dramatically',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#FBC2D6',
      accent: '#F3CC97',
      badge: 'DUO',
      topText: 'THUMBS UP THROUGH PAIN',
      bottomText: 'P1 awkward thumbs up · P2 fake tear',
      scene: [
        duoBase({ p1Tilt: -2, p2Tilt: 4 }),
        // P1 awkward smile
        `<g transform="translate(188 338) rotate(-2)">`,
        `<circle cx="-20" cy="-12" r="10" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="20" cy="-12" r="10" fill="#FBF4EB" stroke="${INK}" stroke-width="4.5"/>`,
        `<circle cx="-20" cy="-12" r="4.5" fill="${INK}"/>`,
        `<circle cx="20" cy="-12" r="4.5" fill="${INK}"/>`,
        `<path d="M-22 24 Q0 30 22 24" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        // Thumbs up icon
        `<rect x="46" y="42" width="38" height="34" rx="10" fill="#FFE6D4" stroke="${INK}" stroke-width="4.5"/>`,
        `<rect x="54" y="16" width="16" height="32" rx="8" fill="#FFE6D4" stroke="${INK}" stroke-width="4.5"/>`,
        `</g>`,
        // P2 dramatic tear
        `<g transform="translate(452 338) rotate(4)">`,
        `<path d="M-32 -12 Q-20 -2 -8 -12" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `<path d="M8 -12 Q20 -2 32 -12" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `<path d="M-16 28 Q0 16 16 28" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
        `<path d="M22 -2 C30 12 30 22 22 22 C14 22 14 12 22 -2 Z" fill="#88C6F2" stroke="${INK}" stroke-width="3.5"/>`,
        `</g>`,
      ].join(''),
    }),
  },
  {
    id: 'duo_mission_passed',
    title: 'Mission Passed',
    caption: 'Certified iconic duo moment',
    packId: 'duo_chaos',
    players: 'duo',
    poseTip: 'Celebrate with a center fist bump or double peace signs and huge grins!',
    p1Hint: 'P1: Fist bump center or peace sign',
    p2Hint: 'P2: Meet in the middle & cheer!',
    imageUrl: buildMemeCardSvg({
      bg: '#FBF4EB',
      band: '#F3CC97',
      accent: '#F283AF',
      badge: 'DUO',
      topText: 'MISSION PASSED!',
      bottomText: 'Center fist bump or double peace!',
      scene: [
        duoBase({ p1Shirt: '#F283AF', p2Shirt: '#C43670', p1Tilt: 4, p2Tilt: -4 }),
        ...[
          { cx: 188, tilt: 4 },
          { cx: 452, tilt: -4 },
        ].map(({ cx, tilt }) =>
          [
            `<g transform="translate(${cx} 338) rotate(${tilt})">`,
            `<path d="M-34 -14 Q-20 -28 -6 -14" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `<path d="M6 -14 Q20 -28 34 -14" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`,
            `<path d="M-24 16 Q0 42 24 16 Z" fill="${ROSE}" stroke="${INK}" stroke-width="4.5"/>`,
            `</g>`,
          ].join('')
        ),
        // Center fist-bump impact
        `<circle cx="300" cy="410" r="24" fill="#FFE6D4" stroke="${INK}" stroke-width="5"/>`,
        `<circle cx="340" cy="410" r="24" fill="#F7D3BA" stroke="${INK}" stroke-width="5"/>`,
        `<path d="M320 356 L320 374 M294 366 L306 380 M346 366 L334 380" stroke="${ROSE}" stroke-width="6" stroke-linecap="round"/>`,
      ].join(''),
    }),
  },
];

export const MEME_PRESETS = Object.freeze(RAW_MEME_PRESETS);

/** Returns preset packs matching a given player count (`'solo'` | `'duo'`). */
export function getMemePacksForPlayers(playersMode = 'solo') {
  const mode = playersMode === 'duo' ? 'duo' : 'solo';
  return MEME_PACKS.filter((pack) => pack.players === mode);
}

/** Returns default combined system memes (photo-style reactions first, then illustrated poses). */
export function getDefaultSystemMemes() {
  return [...SYSTEM_PHOTO_MEMES, ...MEME_PRESETS];
}

function normalizeManifestMeme(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const id = String(item.id || '').trim();
  const title = String(item.title || '').trim();
  const rawFile = String(item.file || item.imageUrl || '').trim();
  if (!id || !title || !rawFile) {
    return null;
  }
  const imageUrl = /^(\/|https?:\/\/|data:|blob:)/i.test(rawFile)
    ? rawFile
    : `/memes/${rawFile.replace(/^\/+/, '')}`;
  const players = item.players === 'duo' ? 'duo' : item.players === 'both' ? 'both' : 'solo';
  const defaultPackId = players === 'duo' ? 'duo_photos' : 'solo_photos';

  return {
    id,
    title,
    caption: String(item.caption || '').trim() || 'Meme Challenge',
    packId: String(item.packId || defaultPackId),
    players,
    poseTip: String(item.poseTip || 'Recreate this meme pose and expression!'),
    ...(item.p1Hint ? { p1Hint: String(item.p1Hint) } : {}),
    ...(item.p2Hint ? { p2Hint: String(item.p2Hint) } : {}),
    imageUrl,
    source: 'system',
    requiresCors: /^https?:\/\//i.test(imageUrl),
  };
}

/**
 * Fetches `/memes/manifest.json` so users/admins can drop or swap custom photo files
 * in `apps/client/public/memes/` without rebuilding JS. Falls back to `SYSTEM_PHOTO_MEMES`.
 */
export async function loadSystemMemeManifest(fetchFn = globalThis.fetch) {
  if (typeof fetchFn !== 'function') {
    return getDefaultSystemMemes();
  }
  try {
    const response = await fetchFn('/memes/manifest.json', { cache: 'no-cache' });
    if (!response?.ok) {
      return getDefaultSystemMemes();
    }
    const payload = await response.json();
    const manifestEntries = Array.isArray(payload?.memes)
      ? payload.memes.map(normalizeManifestMeme).filter(Boolean)
      : [];
    if (manifestEntries.length === 0) {
      return getDefaultSystemMemes();
    }
    const seenIds = new Set(manifestEntries.map((item) => item.id));
    const illustrated = MEME_PRESETS.filter((item) => !seenIds.has(item.id));
    return [...manifestEntries, ...illustrated];
  } catch {
    return getDefaultSystemMemes();
  }
}

/** Returns selectable memes for the chosen player count, pack filter (`'all'` or packId), plus user custom memes. */
export function getMemePool({
  playersMode = 'solo',
  packId = 'all',
  customMemes = [],
  systemMemes = getDefaultSystemMemes(),
} = {}) {
  const mode = playersMode === 'duo' ? 'duo' : 'solo';
  const sourceList = Array.isArray(systemMemes) ? systemMemes : getDefaultSystemMemes();
  const presetMatches = sourceList.filter(
    (meme) =>
      (meme.players === mode || meme.players === 'both') &&
      (packId === 'all' || meme.packId === packId)
  );
  const customList = Array.isArray(customMemes) ? customMemes : [];
  if (packId === 'custom') {
    return customList;
  }
  return [...customList, ...presetMatches];
}

/**
 * Strictly resolves the Active Meme Deck (randomization pool) for a chosen deck scope:
 * - `'builtin'`: system/built-in memes filtered by `playersMode` & `packId`
 * - `'uploads'`: strictly user-uploaded meme photos
 * - `'library'`: photos loaded from the user's PhotoStudio Library
 * - `'custom'`: explicitly cherry-picked photos matching `chosenMemeIds` across any source
 * - `'album'`: non-trashed photos from the selected PhotoStudio Album
 */
export function resolveActiveMemeDeck({
  deckScope = 'builtin',
  playersMode = 'solo',
  packId = 'all',
  systemMemes = getDefaultSystemMemes(),
  uploadedMemes = [],
  chosenMemeIds = [],
  libraryMemes = [],
  albumMemes = [],
} = {}) {
  const systemList = Array.isArray(systemMemes) ? systemMemes : getDefaultSystemMemes();
  const uploadsList = Array.isArray(uploadedMemes) ? uploadedMemes.filter(Boolean) : [];
  const libList = Array.isArray(libraryMemes) ? libraryMemes.filter(Boolean) : [];
  const albumList = Array.isArray(albumMemes) ? albumMemes.filter(Boolean) : [];

  if (deckScope === 'uploads') {
    return uploadsList;
  }

  if (deckScope === 'library') {
    return libList;
  }

  if (deckScope === 'album') {
    return albumList;
  }

  if (deckScope === 'custom') {
    const idOrder = Array.isArray(chosenMemeIds) ? chosenMemeIds : [];
    if (idOrder.length === 0) {
      return [];
    }
    const catalogById = new Map();
    for (const item of [...uploadsList, ...libList, ...albumList, ...systemList]) {
      if (item?.id && !catalogById.has(item.id)) {
        catalogById.set(item.id, item);
      }
    }
    return idOrder.map((id) => catalogById.get(id)).filter(Boolean);
  }

  const mode = playersMode === 'duo' ? 'duo' : 'solo';
  return systemList.filter(
    (meme) =>
      (meme.players === mode || meme.players === 'both') &&
      (packId === 'all' || meme.packId === packId)
  );
}

/** Picks a random meme from `pool`, avoiding `excludeId` when `pool` has 2+ items. */
export function pickRandomMeme(pool, excludeId = null, rng = Math.random) {
  const items = Array.isArray(pool) ? pool.filter(Boolean) : [];
  if (items.length === 0) {
    return null;
  }
  if (items.length === 1) {
    return items[0];
  }
  const candidates = excludeId ? items.filter((item) => item.id !== excludeId) : items;
  const activeList = candidates.length > 0 ? candidates : items;
  const rawIndex = Math.floor(rng() * activeList.length);
  const index = Math.min(activeList.length - 1, Math.max(0, rawIndex));
  return activeList[index];
}

/**
 * Builds the exact `shotCount`-length reference meme queue for a capture run:
 * - `shotCount === 1`: picks `pinnedQueue[0]`, `selectedMeme`, or first pool item.
 * - `'same_meme'`: repeats `selectedMeme` (or first pinned/pool item).
 * - `'roulette'` with full `pinnedQueue` (`length >= shotCount`): locks the user's chosen
 *   pictures in exact order `#1 -> #2 -> #3...`.
 * - `'roulette'` with partial or empty `pinnedQueue`: locks pinned items (or staged
 *   `selectedMeme` as Shot #1), followed by shuffled distinct items from `pool`.
 */
export function buildMemeChallengeQueue({
  pool = [],
  shotCount = 1,
  stripMode = 'roulette',
  selectedMeme = null,
  pinnedQueue = [],
  rng = Math.random,
} = {}) {
  const count = Math.max(1, Number(shotCount) || 1);
  const normalizedPool = Array.isArray(pool) ? pool.filter(Boolean) : [];
  const normalizedPinned = Array.isArray(pinnedQueue) ? pinnedQueue.filter(Boolean) : [];

  if (count === 1) {
    const primary = normalizedPinned[0] ?? selectedMeme ?? normalizedPool[0] ?? SYSTEM_PHOTO_MEMES[0];
    return primary ? [primary] : [];
  }

  if (stripMode === 'same_meme') {
    const primary = selectedMeme ?? normalizedPinned[0] ?? normalizedPool[0] ?? SYSTEM_PHOTO_MEMES[0];
    return primary ? Array.from({ length: count }, () => primary) : [];
  }

  if (normalizedPinned.length >= count) {
    return normalizedPinned.slice(0, count);
  }

  if (normalizedPool.length === 0 && normalizedPinned.length === 0) {
    return [];
  }

  // Locked leading shots: either partial pinnedQueue from setup or the staged selectedMeme as Shot #1.
  const lockedPrefix =
    normalizedPinned.length > 0
      ? normalizedPinned
      : selectedMeme?.id
        ? [selectedMeme]
        : [];
  const lockedIds = new Set(lockedPrefix.map((item) => item.id).filter(Boolean));
  const remaining = normalizedPool.filter((item) => !lockedIds.has(item.id));

  // Fisher-Yates shuffle for fair non-repeating roulette order
  for (let i = remaining.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = remaining[i];
    remaining[i] = remaining[j];
    remaining[j] = tmp;
  }

  // Prefer distinct pose concepts first so photo & illustrated twins never repeat in one strip
  const seenConcepts = new Set();
  for (const locked of lockedPrefix) {
    if (locked?.conceptId) {
      seenConcepts.add(locked.conceptId);
    }
  }
  const distinctConceptItems = [];
  const duplicateConceptItems = [];
  for (const item of remaining) {
    if (item.conceptId && seenConcepts.has(item.conceptId)) {
      duplicateConceptItems.push(item);
    } else {
      if (item.conceptId) {
        seenConcepts.add(item.conceptId);
      }
      distinctConceptItems.push(item);
    }
  }

  const orderedUnique = [...lockedPrefix, ...distinctConceptItems, ...duplicateConceptItems];
  if (orderedUnique.length === 0) {
    return [];
  }
  return Array.from({ length: count }, (_, idx) => orderedUnique[idx % orderedUnique.length]);
}

function cleanTitleFromFilename(filename) {
  const stem = String(filename ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!stem) {
    return 'Custom Meme';
  }
  return stem.slice(0, 48);
}

/** Validates a user-uploaded meme file and wraps it with a revocable `blob:` URL + raw Blob. */
export function createUploadedMemeEntry(file, { title = '', createObjectUrl = URL.createObjectURL } = {}) {
  if (!file || typeof file !== 'object') {
    throw new Error('Select an image file to use as a reference meme.');
  }

  const mime = String(file.type || '').toLowerCase();
  if (!MEME_UPLOAD_ALLOWED_MIMES.includes(mime)) {
    throw new Error('Unsupported file format. Choose a JPEG, PNG, WebP, or GIF image.');
  }

  if (typeof file.size === 'number' && file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Meme image must be 20 MB or smaller.');
  }

  if (typeof createObjectUrl !== 'function') {
    throw new Error('Browser file preview is unavailable.');
  }

  const objectUrl = createObjectUrl(file);
  const cleanTitle = String(title || '').trim() || cleanTitleFromFilename(file.name);

  return {
    id: `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: cleanTitle,
    caption: 'Your custom meme challenge',
    packId: 'custom',
    players: 'both',
    poseTip: 'Match the pose, framing, and expression of your uploaded meme!',
    imageUrl: objectUrl,
    blob: file,
    mimeType: mime,
    createdAt: Date.now(),
    source: 'upload',
    isObjectUrl: true,
    requiresCors: false,
  };
}

/** Validates a batch of user-uploaded meme files (up to `maxBatch`), preserving valid files and returning per-file errors. */
export function createUploadedMemeEntries(
  files,
  { title = '', createObjectUrl = URL.createObjectURL, maxBatch = 30 } = {}
) {
  const fileList = Array.from(files ?? []).filter(Boolean);
  const added = [];
  const errors = [];

  if (fileList.length === 0) {
    return { added, errors };
  }

  const slice = fileList.slice(0, maxBatch);
  if (fileList.length > maxBatch) {
    errors.push(`Only the first ${maxBatch} images were added in one batch.`);
  }

  const customBaseTitle = String(title || '').trim();
  slice.forEach((file, idx) => {
    try {
      const entryTitle = customBaseTitle
        ? slice.length > 1
          ? `${customBaseTitle} #${idx + 1}`
          : customBaseTitle
        : '';
      const entry = createUploadedMemeEntry(file, {
        title: entryTitle,
        createObjectUrl,
      });
      added.push(entry);
    } catch (err) {
      errors.push(`${file?.name || 'File'}: ${err?.message || 'Unable to load image.'}`);
    }
  });

  return { added, errors };
}

/** Wraps an existing PhotoStudio Library photo as a CORS-safe reference meme. */
export function createLibraryMemeEntry(photo) {
  if (!photo?.id) {
    return null;
  }
  const imageUrl = photo.viewUrl || photo.editedUrl || photo.originalUrl || photo.thumbnailUrl || '';
  if (!imageUrl) {
    return null;
  }

  return {
    id: `library_${photo.id}`,
    photoId: photo.id,
    title: cleanTitleFromFilename(photo.filename || 'Library Photo'),
    caption: photo.caption || 'From your PhotoStudio Library',
    packId: 'library',
    players: 'both',
    poseTip: 'Recreate this photo from your library!',
    imageUrl,
    thumbnailUrl: photo.thumbnailUrl || imageUrl,
    source: 'library',
    isObjectUrl: false,
    requiresCors: /^https?:\/\//i.test(imageUrl),
  };
}

/**
 * Loads a meme's image into an `HTMLImageElement` suitable for `<canvas>.drawImage()`.
 * Sets `crossOrigin = "anonymous"` for remote URLs (e.g., Cloudinary Library photos)
 * so canvas exports are never tainted.
 */
export function loadMemeImage(meme, ImageCtor = globalThis.Image) {
  const src = meme?.imageUrl;
  if (!src) {
    return Promise.reject(new Error('Reference meme image is missing.'));
  }
  if (typeof ImageCtor !== 'function') {
    return Promise.reject(new Error('Image decoding is unavailable in this browser.'));
  }

  return new Promise((resolve, reject) => {
    const img = new ImageCtor();
    if (meme?.requiresCors || /^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          `Unable to load "${meme?.title || 'reference meme'}". Try another meme or upload a local image.`
        )
      );
    img.src = src;
  });
}

/** Roving-focus keyboard handler for a horizontal tablist (Arrow keys, Home, End). */
export function handleTablistKeyDown(event, ids, activeId, onActivate) {
  const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
  if (!keys.includes(event.key) || ids.length === 0) {
    return;
  }
  event.preventDefault();
  const current = Math.max(0, ids.indexOf(activeId));
  let next = current;
  if (event.key === 'ArrowRight') next = (current + 1) % ids.length;
  if (event.key === 'ArrowLeft') next = (current - 1 + ids.length) % ids.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = ids.length - 1;
  onActivate(ids[next]);
  const tablist = event.currentTarget;
  const target = tablist?.querySelector?.(`[data-tab-id="${ids[next]}"]`);
  target?.focus?.();
}

/** Browser rasterizer: decodes the first frame of an image Blob and re-encodes it as PNG. */
export async function rasterizeBlobToPng(blob) {
  if (typeof document === 'undefined') {
    throw new Error('Image conversion is unavailable in this browser.');
  }

  let source = null;
  let width = 0;
  let height = 0;
  let cleanup = () => {};

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    cleanup = () => bitmap.close?.();
  } else if (typeof URL?.createObjectURL === 'function' && typeof globalThis.Image === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    cleanup = () => URL.revokeObjectURL?.(objectUrl);
    const img = await loadMemeImage({ imageUrl: objectUrl, title: 'GIF', requiresCors: false });
    source = img;
    width = img.naturalWidth || img.width || 0;
    height = img.naturalHeight || img.height || 0;
  } else {
    throw new Error('Image conversion is unavailable in this browser.');
  }

  try {
    if (width <= 0 || height <= 0) {
      throw new Error('Unable to read image dimensions for GIF conversion.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image conversion is unavailable in this browser.');
    }
    ctx.drawImage(source, 0, 0);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) {
      throw new Error('Unable to convert GIF to PNG.');
    }
    return png;
  } finally {
    cleanup();
  }
}

function safeMemeStem(title, idx) {
  return (
    String(title || `meme-${idx + 1}`)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || `meme-${idx + 1}`
  );
}

/**
 * Prepares local uploaded memes for the Library presign/upload flow.
 * GIFs are rasterized to PNG (first frame) so the declared `mimeType` matches the bytes;
 * any file that cannot be converted is skipped with a warning instead of failing the batch.
 */
export async function prepareMemeUploadsForLibrary(
  items,
  { maxFiles = 25, rasterize = rasterizeBlobToPng } = {}
) {
  const all = (Array.isArray(items) ? items : []).filter((item) => item?.blob instanceof Blob);
  const capped = all.slice(0, maxFiles);
  const prepared = [];
  const warnings = [];
  if (all.length > maxFiles) {
    warnings.push(`Only the first ${maxFiles} memes can be saved at once; ${all.length - maxFiles} were left on this device.`);
  }

  for (let idx = 0; idx < capped.length; idx += 1) {
    const item = capped[idx];
    let blob = item.blob;
    let mimeType = String(item.mimeType || blob.type || 'image/jpeg').toLowerCase();
    if (mimeType === 'image/gif') {
      try {
        blob = await rasterize(blob);
        mimeType = 'image/png';
      } catch {
        warnings.push(`Skipped "${item.title || 'GIF'}": this GIF could not be converted to PNG.`);
        continue;
      }
    }
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    prepared.push({
      item,
      blob,
      mimeType,
      filename: `${safeMemeStem(item.title, idx)}.${ext}`,
    });
  }

  return { prepared, warnings };
}

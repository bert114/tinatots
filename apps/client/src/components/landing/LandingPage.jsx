import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  AlbumFolderIcon,
  BlossomClusterIcon,
  BoothCameraIcon,
  CheckmarkSvg,
  EditorDialIcon,
  FloatingPetalsTop,
  FlowerShutterIcon,
  FooterTreesLeft,
  FoxMascot,
  LiveFilterSunIcon,
  MailSignInIcon,
  MemeStripIcon,
  PeekingChecklistCritters,
  PillBunnyMascot,
  PuffyCloud,
  ReadingBunnyScene,
  RingedGlobeIcon,
  SpiralSun,
  SquirrelMascot,
  TargetKbIcon,
  TreesAndSunVignette,
  TwinBudsSticker,
  VaultFrameIcon,
  ZipBoxIcon,
} from './StorybookIllustrations';
import './landing.css';

// Copy is limited to features marked BUILT in knowledge-base/01-project-overview.md.
const SLIDES = [
  {
    id: 'vault',
    title: 'Vault & Privacy',
    checklistTitle: 'Vault checklist',
    tiles: [
      {
        id: 'vault',
        label: 'vault',
        variant: 'sunset',
        icon: VaultFrameIcon,
        text: 'Upload up to 25 JPEG, PNG, WebP or HEIC photos at a time, 20 MB each, into your private 5 GB.',
      },
      {
        id: 'albums',
        label: 'albums',
        variant: 'blush',
        icon: AlbumFolderIcon,
        text: 'Group photos by event date, pick a cover, sort them, and download a whole album as a .zip.',
      },
      {
        id: 'booth',
        label: 'booth',
        variant: 'pink',
        icon: BoothCameraIcon,
        text: 'Snap with your camera through 10 live filters, a countdown, mirror mode and a camera switch.',
      },
      {
        id: 'editor',
        label: 'editor',
        variant: 'sunset',
        icon: EditorDialIcon,
        text: 'Adjust, crop and add text, shapes or emoji. Edits stay non-destructive, so you can always revert.',
      },
    ],
    checklist: [
      { id: 'gps', label: 'GPS stripped' },
      { id: 'quota', label: '5 GB quota' },
      { id: 'heic', label: 'HEIC batches' },
      { id: 'trash', label: '30-day trash' },
    ],
  },
  {
    id: 'create',
    title: 'Create & Export',
    checklistTitle: 'Studio checklist',
    tiles: [
      {
        id: 'meme',
        label: 'meme strip',
        variant: 'pink',
        icon: MemeStripIcon,
        text: 'Play the Meme Challenge solo or as a duo, with 1, 3 or 4-shot strips and 3 frame themes.',
      },
      {
        id: 'targetkb',
        label: 'target kb',
        variant: 'sunset',
        icon: TargetKbIcon,
        text: 'Resize to exact pixels and compress under a target size such as 50, 100, 200 or 500 KB.',
      },
      {
        id: 'filters',
        label: 'filters',
        variant: 'blush',
        icon: LiveFilterSunIcon,
        text: 'Preview 10 filters live, then save Booth shots straight into a new or existing album.',
      },
      {
        id: 'zip',
        label: 'zip export',
        variant: 'sunset',
        icon: ZipBoxIcon,
        text: 'Download one photo or a batch of 25 as a streaming .zip, with GPS location removed.',
      },
    ],
    checklist: [
      { id: 'filters10', label: '10 live filters' },
      { id: 'memes', label: 'Meme strips' },
      { id: 'kb', label: 'Target KB' },
      { id: 'zip', label: '.zip export' },
    ],
  },
];

const QUOTA_SEGMENTS = [
  { id: 'originals', label: 'Originals', tone: 'rose', note: 'count toward your 5 GB.' },
  { id: 'edited', label: 'Edited copies', tone: 'pink', note: 'count too. Overwrites only add the size difference.' },
  { id: 'trash', label: 'Trash', tone: 'blush', note: 'still counts for 30 days, then empties itself.' },
  { id: 'thumbs', label: 'Thumbnails', tone: 'sunset', note: 'never count against your quota.' },
];

const RAIL_ITEMS = [
  { id: 'vault', label: 'library', variant: 'sunset', icon: VaultFrameIcon },
  { id: 'albums', label: 'albums', variant: 'blush', icon: AlbumFolderIcon },
  { id: 'booth', label: 'booth', variant: 'pink', icon: BoothCameraIcon },
  { id: 'editor', label: 'editor', variant: 'sunset', icon: EditorDialIcon },
];

const INITIAL_CHECKED = { gps: true, filters10: true };

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

function useElementSize(ref, fallback) {
  const [size, setSize] = useState(fallback);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (!width || !height) return;
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}

// Rounded card outline with a swept notch cut out of the bottom-right corner.
function heroNotchPath(w, h) {
  const s = 1.25; // half of the 2.5px stroke, keeps the outline inside the box
  const r = 22;
  const rn = 18;
  const nx = Math.round(w * 0.66);
  const ny = Math.round(h * 0.5);
  const L = s;
  const T = s;
  const R = w - s;
  const B = h - s;

  return [
    `M${L + r} ${T}`,
    `H${R - r}`,
    `A${r} ${r} 0 0 1 ${R} ${T + r}`,
    `V${ny - rn}`,
    `A${rn} ${rn} 0 0 1 ${R - rn} ${ny}`,
    `H${nx + rn}`,
    `A${rn} ${rn} 0 0 0 ${nx} ${ny + rn}`,
    `V${B - r}`,
    `A${r} ${r} 0 0 1 ${nx - r} ${B}`,
    `H${L + r}`,
    `A${r} ${r} 0 0 1 ${L} ${B - r}`,
    `V${T + r}`,
    `A${r} ${r} 0 0 1 ${L + r} ${T}`,
    'Z',
  ].join(' ');
}

function heroWavePath(w, h) {
  const y = Math.round(h * 0.42);
  return `M0 0 H${w} V${y - 6} C${w * 0.8} ${y + 10} ${w * 0.62} ${y - 14} ${w * 0.42} ${y - 2} S${w * 0.12} ${y + 12} 0 ${y} Z`;
}

/* ------------------------------------------------------------------ */
/* Design-system primitives                                            */
/* ------------------------------------------------------------------ */

export function StorybookCard({
  as: Tag = 'section',
  variant = 'champagne',
  padding = 'md',
  mascotSlot = null,
  labelledBy,
  className = '',
  children,
  ...rest
}) {
  return (
    <Tag
      className={`bl-card ${className}`.trim()}
      data-variant={variant}
      data-padding={padding}
      aria-labelledby={labelledBy}
      {...rest}
    >
      {mascotSlot ? (
        <span className="bl-card-mascot" aria-hidden="true">
          {mascotSlot}
        </span>
      ) : null}
      {children}
    </Tag>
  );
}

export function SquircleIcon({
  variant = 'sunset',
  size = 'md',
  selected = false,
  label,
  icon: Icon,
  to,
  onClick,
  ariaPressed,
  ariaControls,
}) {
  const content = (
    <>
      <span
        className="bl-squircle-tile"
        data-variant={variant}
        data-size={size}
        data-selected={selected || undefined}
      >
        <span className="bl-squircle-inner">
          <Icon className="bl-squircle-icon" />
        </span>
      </span>
      <span className="bl-squircle-label">{label}</span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className="bl-squircle">
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className="bl-squircle"
      onClick={onClick}
      aria-pressed={ariaPressed}
      aria-controls={ariaControls}
    >
      {content}
    </button>
  );
}

export function PillWidget({ to, waveTone = 'sunset', leftSlot, rightSlot, label }) {
  return (
    <Link to={to} className="bl-pill" data-wave={waveTone}>
      <span className="bl-pill-art" aria-hidden="true">
        {leftSlot}
        {rightSlot}
      </span>
      <span className="bl-pill-label">{label}</span>
    </Link>
  );
}

export function StripedChecklist({ title, titleId, items, checked, onToggle, idPrefix, footer }) {
  return (
    <section className="bl-checklist" aria-labelledby={titleId}>
      <h2 id={titleId} className="bl-checklist-title">
        {title}
      </h2>
      <ul className="bl-checklist-rows">
        {items.map((item) => {
          const inputId = `${idPrefix}-${item.id}`;
          const isChecked = Boolean(checked[item.id]);
          return (
            <li key={item.id}>
              <label htmlFor={inputId} className="bl-checklist-row">
                <input
                  id={inputId}
                  type="checkbox"
                  className="bl-sr-only"
                  checked={isChecked}
                  onChange={() => onToggle(item.id)}
                />
                <span className="bl-checkbox" data-checked={isChecked || undefined} aria-hidden="true">
                  {isChecked ? <CheckmarkSvg /> : null}
                </span>
                <span>{item.label}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {footer ? (
        <div className="bl-checklist-footer" aria-hidden="true">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

export function SegmentedMeter({ value, valueText, segments, activeIndex, onSelectSegment, ariaLabel, noteId }) {
  return (
    <div className="bl-meter">
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={valueText}
        className="bl-meter-track"
      >
        {segments.map((segment, index) => (
          <span
            key={segment.id}
            className="bl-meter-bar"
            data-tone={segment.tone}
            data-active={index === activeIndex || undefined}
          />
        ))}
      </div>
      <div className="bl-meter-hits" role="group" aria-label="Quota breakdown">
        {segments.map((segment, index) => (
          <button
            key={segment.id}
            type="button"
            className="bl-meter-hit"
            aria-label={segment.label}
            aria-pressed={index === activeIndex}
            aria-controls={noteId}
            onClick={() => onSelectSegment(index)}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

function HeroNotchCard() {
  const cardRef = useRef(null);
  const { width, height } = useElementSize(cardRef, { width: 320, height: 248 });
  const clipId = `bl-hero-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const outline = heroNotchPath(width, height);

  return (
    <section ref={cardRef} className="bl-hero bl-area-hero" aria-labelledby="bl-hero-title">
      <svg
        className="bl-hero-frame"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={outline} />
          </clipPath>
        </defs>
        <path d={outline} fill="var(--color-surface-card)" />
        <path d={heroWavePath(width, height)} fill="var(--color-surface-warm)" clipPath={`url(#${clipId})`} />
        <path
          d={outline}
          fill="none"
          stroke="var(--color-border-ink)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>

      <SquirrelMascot className="bl-hero-squirrel" />
      <FloatingPetalsTop className="bl-hero-petals" />
      <TwinBudsSticker className="bl-hero-buds" />
      <SpiralSun className="bl-hero-sun" />

      <div className="bl-hero-body">
        <div>
          <p className="bl-hero-kicker">vault · booth · editor</p>
          <h1 id="bl-hero-title" className="bl-hero-title">
            PhotoStudio
          </h1>
        </div>
        <div className="bl-hero-lower">
          <p className="bl-hero-tagline">a private 5 GB photo vault</p>
          <Link to="/sign-up" className="bl-btn">
            Create free account
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function LandingPage() {
  const [slideIndex, setSlideIndex] = useState(0);
  const [activeTiles, setActiveTiles] = useState({ vault: 'vault', create: 'meme' });
  const [checked, setChecked] = useState(INITIAL_CHECKED);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const gridRef = useRef(null);

  const slide = SLIDES[slideIndex];
  const activeTileId = activeTiles[slide.id];
  const activeTile = slide.tiles.find((tile) => tile.id === activeTileId) ?? slide.tiles[0];
  const segment = QUOTA_SEGMENTS[segmentIndex];
  const gridTitleId = `bl-grid-title-${slide.id}`;

  const selectTile = (slideId, tileId) => {
    setActiveTiles((prev) => ({ ...prev, [slideId]: tileId }));
  };

  const handleRail = (tileId) => {
    setSlideIndex(0);
    selectTile('vault', tileId);
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (tileId === 'vault') {
      window.scrollTo?.({ top: 0, behavior });
      return;
    }
    gridRef.current?.scrollIntoView?.({ behavior, block: 'center' });
  };

  const toggleItem = (itemId) => {
    setChecked((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  const railSelectedId = slideIndex === 0 ? activeTileId : null;

  return (
    <div className="blossom-landing">
      <a href="#landing-main" className="bl-skip">
        Skip to main content
      </a>

      <nav className="bl-rail" aria-label="Primary sections">
        <ul className="bl-rail-list">
          {RAIL_ITEMS.map((item) => (
            <li key={item.id}>
              <SquircleIcon
                variant={item.variant}
                label={item.label}
                icon={item.icon}
                selected={railSelectedId === item.id}
                ariaPressed={railSelectedId === item.id}
                ariaControls="bl-spotlight"
                onClick={() => handleRail(item.id)}
              />
            </li>
          ))}
          <li>
            <SquircleIcon variant="blush" label="sign in" icon={MailSignInIcon} to="/sign-in" />
          </li>
        </ul>
      </nav>

      <div className="bl-canvas">
        <main id="landing-main" className="bl-main" tabIndex={-1}>
          <HeroNotchCard />

          <div className="bl-area-scene" aria-hidden="true">
            <TreesAndSunVignette className="bl-scene-art" />
          </div>

          <section ref={gridRef} className="bl-area-grid" aria-labelledby={gridTitleId}>
            <h2 id={gridTitleId} className="bl-sr-only">
              {slide.title} features
            </h2>
            <ul className="bl-feature-grid">
              {slide.tiles.map((tile) => (
                <li key={tile.id}>
                  <SquircleIcon
                    variant={tile.variant}
                    size="lg"
                    label={tile.label}
                    icon={tile.icon}
                    selected={tile.id === activeTile.id}
                    ariaPressed={tile.id === activeTile.id}
                    ariaControls="bl-spotlight"
                    onClick={() => selectTile(slide.id, tile.id)}
                  />
                </li>
              ))}
            </ul>
          </section>

          <StorybookCard as="div" padding="sm" className="bl-area-spot">
            <p id="bl-spotlight" className="bl-spotlight-text" aria-live="polite">
              <strong>{activeTile.label}</strong> {activeTile.text}
            </p>
          </StorybookCard>

          <div className="bl-pills bl-area-pills">
            <PillWidget
              to="/sign-up"
              waveTone="sunset"
              label="start free"
              leftSlot={<FlowerShutterIcon />}
              rightSlot={<PillBunnyMascot />}
            />
            <PillWidget
              to="/sign-in"
              waveTone="blush"
              label="sign in"
              leftSlot={<BlossomClusterIcon />}
              rightSlot={<RingedGlobeIcon />}
            />
          </div>

          <section className="bl-area-meter" aria-labelledby="bl-meter-title">
            <h2 id="bl-meter-title" className="bl-meter-title">
              5 GB ready
            </h2>
            <div className="bl-meter-stage" aria-hidden="true">
              <FoxMascot />
            </div>
            <SegmentedMeter
              value={100}
              valueText="5 GB of free storage ready"
              ariaLabel="Storage ready"
              segments={QUOTA_SEGMENTS}
              activeIndex={segmentIndex}
              onSelectSegment={setSegmentIndex}
              noteId="bl-meter-note"
            />
            <p id="bl-meter-note" className="bl-meter-note" aria-live="polite">
              <strong>{segment.label}</strong> {segment.note}
            </p>
          </section>

          <div className="bl-area-list">
            <StripedChecklist
              title={slide.checklistTitle}
              titleId={`bl-checklist-title-${slide.id}`}
              items={slide.checklist}
              checked={checked}
              onToggle={toggleItem}
              idPrefix={`bl-check-${slide.id}`}
              footer={<PeekingChecklistCritters />}
            />
          </div>

          <div className="bl-dots bl-area-dots" role="group" aria-label="Feature pages">
            {SLIDES.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className="bl-dot"
                aria-label={`Show ${item.title}`}
                aria-pressed={index === slideIndex}
                onClick={() => setSlideIndex(index)}
              >
                <span className="bl-dot-mark" aria-hidden="true" />
              </button>
            ))}
            <p className="bl-dots-label">
              {slideIndex + 1} / {SLIDES.length} · {slide.title.toLowerCase()}
            </p>
          </div>
        </main>

        <footer className="bl-footer">
          <div className="bl-footer-scene" aria-hidden="true">
            <FooterTreesLeft className="bl-footer-trees" />
            <PuffyCloud className="bl-footer-cloud bl-footer-cloud-a" />
            <PuffyCloud className="bl-footer-cloud bl-footer-cloud-b" />
            <TwinBudsSticker className="bl-footer-buds" />
            <ReadingBunnyScene className="bl-footer-bunny" />
          </div>
          <div className="bl-ground">
            <div className="bl-ground-inner">
              <p className="bl-ground-meta">
                PhotoStudio · Clerk SMS 2FA · installable PWA · deterministic editing, no AI
              </p>
              <div className="bl-ground-links">
                <Link to="/sign-in" className="bl-ground-link">
                  Sign in
                </Link>
                <Link to="/sign-up" className="bl-ground-link">
                  Create account
                </Link>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default LandingPage;

import { useId, useState } from 'react';
import { PageLink as Link } from '../PageLink';
import {
  AlbumFolderIcon,
  BoothCameraIcon,
  CapybaraMascot,
  CheckmarkSvg,
  EditorDialIcon,
  FloatingPetalsTop,
  FooterCapybaraCameraScene,
  FooterTreesLeft,
  LiveFilterSunIcon,
  MemeStripIcon,
  MeterCapybaraCamera,
  NotebookSpreadSvg,
  PeekingCapybaraCritters,
  PuffyCloud,
  SizeStampSvg,
  SpiralSun,
  TargetKbIcon,
  TwinBudsSticker,
  VaultFrameIcon,
  WashiTapeSvg,
  ZipBoxIcon,
} from './StorybookIllustrations';

// All copy reflects ONLY built features documented in knowledge-base/01-project-overview.md.
const NAV_ANCHORS = [
  { href: '#vault', label: 'vault' },
  { href: '#albums', label: 'albums' },
  { href: '#booth', label: 'booth' },
  { href: '#editor', label: 'editor' },
];

const HERO_STRIP_SHOTS = [
  { src: '/landing/hero-strip-1.jpg', filterClass: 'bl-filter-clean' },
  { src: '/landing/hero-strip-2.jpg', filterClass: 'bl-filter-warm' },
  { src: '/landing/hero-strip-3.jpg', filterClass: 'bl-filter-cool' },
  { src: '/landing/hero-strip-4.jpg', filterClass: 'bl-filter-mono', desktopOnly: true },
];

const VAULT_GRID_PHOTOS = [
  '/memes/duo-cat-camera-inspectors.png',
  '/memes/solo-cat-tearful-thumbs-up.png',
  '/memes/duo-cat-the-side-eye.png',
  '/memes/solo-cat-awkward-smile.png',
  '/memes/duo-cat-caught-cuddling.png',
  '/memes/solo-cat-the-accusation.png',
];

const BOOTH_STRIP_SHOTS = [
  { src: '/memes/solo-cat-tearful-thumbs-up.png', filterClass: 'bl-filter-clean' },
  { src: '/memes/duo-cat-caught-cuddling.png', filterClass: 'bl-filter-warm' },
  { src: '/memes/solo-cat-midnight-scream.png', filterClass: 'bl-filter-cool' },
];

const QUOTA_SEGMENTS = [
  { id: 'originals', label: 'originals', tone: 'rose', x: 0, width: 224 },
  { id: 'edited', label: 'edited copies', tone: 'pink', x: 224, width: 132 },
  { id: 'pending', label: 'uploads in progress · 15 min', tone: 'sunset', x: 356, width: 92 },
  { id: 'trash', label: 'Trash · 30 days', tone: 'hatched', x: 448, width: 112 },
];

const PRIVACY_ITEMS = [
  'Clerk sign-in with SMS 2-step verification',
  'EXIF & GPS stripped on download by default',
  'Batch .zip of up to 25 photos',
  "Send with your device's share menu",
  'Trash empties itself after 30 days',
];

function BoothStrip({ shots, className = '', loading = 'lazy' }) {
  return (
    <div className={`bl-booth-strip bl-matte ${className}`.trim()}>
      {shots.map((shot) => (
        <div
          key={shot.src}
          className={`bl-strip-frame ${shot.desktopOnly ? 'bl-strip-frame-desktop' : ''}`.trim()}
        >
          <img
            src={shot.src}
            alt=""
            width="160"
            height="120"
            loading={loading}
            className={`bl-photo-img ${shot.filterClass}`}
          />
        </div>
      ))}
    </div>
  );
}

function QuotaRuler() {
  const patternId = `bl-trash-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div className="bl-quota-ruler-wrap">
      <div
        className="bl-quota-bar"
        role="img"
        aria-label="5 GB storage breakdown: originals, edited copies, uploads in progress for 15 minutes, and Trash for 30 days count toward your 5 GB quota. 400px thumbnails are never counted."
      >
        <svg
          viewBox="0 0 560 28"
          preserveAspectRatio="none"
          className="bl-quota-svg"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <pattern
              id={patternId}
              width="10"
              height="10"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="10" height="10" fill="#FBD9E5" />
              <line x1="0" y1="0" x2="0" y2="10" stroke="#C43670" strokeWidth="3" strokeOpacity="0.32" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="224" height="28" fill="#C43670" />
          <rect x="224" y="0" width="132" height="28" fill="#F283AF" />
          <rect x="356" y="0" width="92" height="28" fill="#F3CC97" />
          <rect x="448" y="0" width="112" height="28" fill={`url(#${patternId})`} />
          <line x1="224" y1="0" x2="224" y2="28" stroke="#C43670" strokeWidth="2.5" />
          <line x1="356" y1="0" x2="356" y2="28" stroke="#C43670" strokeWidth="2.5" />
          <line x1="448" y1="0" x2="448" y2="28" stroke="#C43670" strokeWidth="2.5" />
        </svg>
      </div>

      <ul className="bl-quota-legend" aria-hidden="true">
        {QUOTA_SEGMENTS.map((segment) => (
          <li key={segment.id} className="bl-quota-legend-item">
            {segment.tone === 'hatched' ? (
              <svg
                viewBox="0 0 14 14"
                className="bl-quota-swatch-svg"
                aria-hidden="true"
                focusable="false"
              >
                <rect x="1" y="1" width="12" height="12" rx="3" fill="#FBD9E5" stroke="#C43670" strokeWidth="2" />
                <path d="M3 11 L11 3 M3 6.5 L6.5 3 M7.5 11 L11 7.5" stroke="#C43670" strokeWidth="1.5" strokeOpacity="0.45" />
              </svg>
            ) : (
              <span className={`bl-quota-swatch bl-quota-swatch-${segment.tone}`} />
            )}
            <span className="bl-quota-label">{segment.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LandingPage() {
  const [editorMode, setEditorMode] = useState('after');

  return (
    <div className="blossom-landing">
      <a href="#landing-main" className="bl-skip">
        Skip to main content
      </a>

      {/* Section 0: Binder Header */}
      <header className="bl-header">
        <nav className="bl-container bl-header-inner" aria-label="Primary sections">
          <a href="#top" className="bl-brand">
            <MeterCapybaraCamera className="bl-brand-icon" />
            <span className="bl-brand-name">PhotoStudio</span>
          </a>

          <ul className="bl-nav-links">
            {NAV_ANCHORS.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="bl-nav-anchor">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="bl-header-actions">
            <Link to="/sign-in" className="bl-btn bl-btn-secondary bl-btn-compact">
              sign in
            </Link>
            <Link
              to="/sign-up"
              className="bl-btn bl-btn-primary bl-btn-compact bl-header-create"
            >
              create account
            </Link>
          </div>
        </nav>
      </header>

      <main id="landing-main" className="bl-main" tabIndex={-1}>
        {/* Section 1: Hero Desk Spread */}
        <section id="top" className="bl-hero" aria-labelledby="bl-hero-title">
          <div className="bl-container bl-hero-grid">
            <div className="bl-hero-copy">
              <h1 id="bl-hero-title" className="bl-hero-title">
                PhotoStudio
              </h1>
              <p className="bl-hero-tagline">your private photo vault, booth &amp; editor</p>

              <p className="bl-hero-body bl-hero-body-desktop">
                Upload up to 25 photos at a time, sort them into albums, shoot meme booth strips,
                and edit to the exact pixel size or file size you need. 5 GB free, with EXIF and
                GPS stripped on download.
              </p>
              <p className="bl-hero-body bl-hero-body-mobile">
                Upload, organize, shoot booth strips and edit to exact sizes. 5 GB free and
                private.
              </p>

              <div className="bl-hero-ctas">
                <Link to="/sign-up" className="bl-btn bl-btn-primary">
                  start free
                </Link>
                <Link to="/sign-in" className="bl-btn bl-btn-secondary">
                  sign in
                </Link>
              </div>

              <p className="bl-hero-meta">JPEG, PNG, WebP &amp; HEIC · installs as an app</p>
            </div>

            <div className="bl-hero-spread" aria-hidden="true">
              <FloatingPetalsTop className="bl-spread-petals" />
              <CapybaraMascot className="bl-spread-capybara" />
              <SpiralSun className="bl-spread-sun" />

              <div className="bl-notebook-stage">
                <NotebookSpreadSvg className="bl-notebook-bg" />

                <figure className="bl-hero-print">
                  <WashiTapeSvg tone="blossom" className="bl-hero-washi" />
                  <div className="bl-matte bl-print-matte">
                    <img
                      src="/landing/hero-main.jpg"
                      alt=""
                      width="240"
                      height="300"
                      loading="eager"
                      className="bl-photo-img bl-hero-main-img"
                    />
                  </div>
                </figure>

                <div className="bl-hero-strip-wrap">
                  <BoothStrip
                    shots={HERO_STRIP_SHOTS}
                    className="bl-hero-strip"
                    loading="eager"
                  />
                  <SizeStampSvg className="bl-hero-stamp" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Feature Spread */}
        <section className="bl-section bl-features" aria-labelledby="bl-features-title">
          <div className="bl-container">
            <h2 id="bl-features-title" className="bl-section-title">
              one cozy desk for every photo
            </h2>

            <div className="bl-bento">
              {/* Card 1: Private Vault (7 cols, Champagne) */}
              <article id="vault" className="bl-card bl-card-champagne bl-bento-vault">
                <header className="bl-card-head">
                  <VaultFrameIcon className="bl-card-icon" />
                  <h3 className="bl-card-title">private vault</h3>
                </header>

                <div className="bl-preview-stage bl-matte bl-vault-preview" aria-hidden="true">
                  {VAULT_GRID_PHOTOS.map((src) => (
                    <div key={src} className="bl-vault-cell">
                      <img
                        src={src}
                        alt=""
                        width="180"
                        height="135"
                        loading="lazy"
                        className="bl-photo-img"
                      />
                    </div>
                  ))}
                </div>

                <p className="bl-card-body">
                  Batch upload up to 25 photos, 20 MB each, HEIC included. Search by capture or
                  upload date, EXIF, keyword, format and orientation.
                </p>

                <div className="bl-chips">
                  <span className="bl-chip">25 per batch</span>
                  <span className="bl-chip">20 MB each</span>
                </div>
              </article>

              {/* Card 2: Albums (5 cols, Blush) */}
              <article id="albums" className="bl-card bl-card-blush bl-bento-albums">
                <header className="bl-card-head">
                  <AlbumFolderIcon className="bl-card-icon" />
                  <h3 className="bl-card-title">albums</h3>
                </header>

                <div className="bl-album-folio" aria-hidden="true">
                  <div className="bl-album-tab-row">
                    <span className="bl-album-tab">picnic day · jun 14</span>
                  </div>
                  <div className="bl-album-stack">
                    <div className="bl-album-back-leaf" />
                    <div className="bl-matte bl-album-cover">
                      <img
                        src="/memes/duo-cat-the-side-eye.png"
                        alt=""
                        width="320"
                        height="240"
                        loading="lazy"
                        className="bl-photo-img"
                      />
                    </div>
                  </div>
                </div>

                <p className="bl-card-body">
                  Give each album an event date and a custom cover, sort it your way, and download
                  the whole album as a .zip.
                </p>

                <div className="bl-chips">
                  <span className="bl-chip">custom cover</span>
                  <span className="bl-chip">
                    <ZipBoxIcon className="bl-chip-icon" />
                    album .zip
                  </span>
                </div>
              </article>

              {/* Card 3: Photo Booth & Meme Challenge (5 cols, Blush) */}
              <article id="booth" className="bl-card bl-card-blush bl-bento-booth">
                <header className="bl-card-head">
                  <BoothCameraIcon className="bl-card-icon" />
                  <h3 className="bl-card-title">photo booth &amp; meme challenge</h3>
                </header>

                <div className="bl-booth-showcase" aria-hidden="true">
                  <div className="bl-booth-strip-pair">
                    <div className="bl-booth-frame-back">
                      <div className="bl-booth-strip bl-matte bl-booth-mini-strip">
                        <div className="bl-strip-frame">
                          <img
                            src="/memes/duo-cat-camera-inspectors.png"
                            alt=""
                            width="110"
                            height="88"
                            loading="lazy"
                            className="bl-photo-img bl-filter-warm"
                          />
                        </div>
                        <div className="bl-strip-frame">
                          <img
                            src="/memes/solo-cat-flash-attack.png"
                            alt=""
                            width="110"
                            height="88"
                            loading="lazy"
                            className="bl-photo-img bl-filter-mono"
                          />
                        </div>
                        <div className="bl-strip-frame">
                          <img
                            src="/memes/solo-cat-awkward-smile.png"
                            alt=""
                            width="110"
                            height="88"
                            loading="lazy"
                            className="bl-photo-img bl-filter-cool"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="bl-booth-frame-theme">
                      <BoothStrip
                        shots={BOOTH_STRIP_SHOTS}
                        className="bl-booth-card-strip"
                        loading="lazy"
                      />
                    </div>
                  </div>
                  <span className="bl-booth-filter-badge">
                    <LiveFilterSunIcon className="bl-booth-filter-icon" />
                  </span>
                </div>

                <p className="bl-card-body">
                  Live camera with 10 filters, countdown, mirror and camera switch, saved straight
                  to an album. Play Solo or Duo meme challenges as 1-, 3- or 4-shot strips in 3
                  frame themes.
                </p>

                <div className="bl-chips">
                  <span className="bl-chip">
                    <LiveFilterSunIcon className="bl-chip-icon" />
                    10 live filters
                  </span>
                  <span className="bl-chip">solo · duo</span>
                  <span className="bl-chip">
                    <MemeStripIcon className="bl-chip-icon" />1 · 3 · 4 shots
                  </span>
                </div>
              </article>

              {/* Card 4: Studio Editor (7 cols, Champagne) */}
              <article id="editor" className="bl-card bl-card-champagne bl-bento-editor">
                <header className="bl-card-head">
                  <EditorDialIcon className="bl-card-icon" />
                  <h3 className="bl-card-title">studio editor</h3>
                </header>

                <div className="bl-editor-stage">
                  <div className="bl-matte bl-editor-matte" aria-hidden="true">
                    <div className="bl-editor-photo-wrap">
                      <img
                        src="/memes/duo-cat-personal-space.png"
                        alt=""
                        width="420"
                        height="260"
                        loading="lazy"
                        className="bl-photo-img bl-editor-img-before"
                      />
                      <img
                        src="/memes/duo-cat-personal-space.png"
                        alt=""
                        width="420"
                        height="260"
                        loading="lazy"
                        className={`bl-photo-img bl-editor-img-after ${
                          editorMode === 'after' ? 'is-visible' : ''
                        }`.trim()}
                      />
                      <span
                        className={`bl-editor-layer-badge ${
                          editorMode === 'after' ? 'is-visible' : ''
                        }`.trim()}
                      >
                        ≤ 100 KB · 4:3
                      </span>
                    </div>
                  </div>

                  <div className="bl-editor-controls">
                    <div
                      className="bl-seg-toggle"
                      role="group"
                      aria-label="Studio editor preview mode"
                    >
                      <button
                        type="button"
                        className="bl-seg-btn"
                        aria-pressed={editorMode === 'before'}
                        onClick={() => setEditorMode('before')}
                      >
                        before
                      </button>
                      <button
                        type="button"
                        className="bl-seg-btn"
                        aria-pressed={editorMode === 'after'}
                        onClick={() => setEditorMode('after')}
                      >
                        after
                      </button>
                    </div>
                  </div>
                </div>

                <p className="bl-card-body">
                  Adjust, transform, and add text, shape, photo and emoji layers with undo and
                  redo. Resize to exact pixels, or compress to 50, 100, 200 or 500 KB or a custom
                  target. Save a copy, overwrite or revert.
                </p>

                <div className="bl-chips">
                  <span className="bl-chip">
                    <TargetKbIcon className="bl-chip-icon" />
                    50 · 100 · 200 · 500 KB
                  </span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Section 3: Quota & Privacy Spread */}
        <section id="privacy" className="bl-section bl-trust" aria-labelledby="bl-trust-title">
          <div className="bl-container">
            <h2 id="bl-trust-title" className="bl-section-title">
              your 5 GB, counted plainly
            </h2>

            <div className="bl-trust-grid">
              {/* Meter Card (7 cols, Champagne) */}
              <article className="bl-card bl-card-champagne bl-meter-card">
                <h3 className="bl-card-title">how your 5 GB is counted</h3>

                <div className="bl-meter-visual">
                  <MeterCapybaraCamera className="bl-meter-capybara" />
                  <QuotaRuler />
                </div>

                <div className="bl-meter-extra">
                  <span className="bl-thumb-chip">400px thumbnails · never counted</span>
                  <p className="bl-quota-footnote">
                    Overwriting an edit only adds the size difference.
                  </p>
                </div>
              </article>

              {/* Privacy Card (5 cols, Blush) */}
              <article className="bl-card bl-card-blush bl-privacy-card">
                <PeekingCapybaraCritters className="bl-privacy-critters" />
                <h3 className="bl-card-title">private by default</h3>

                <ul className="bl-stamped-list">
                  {PRIVACY_ITEMS.map((item) => (
                    <li key={item} className="bl-stamped-item">
                      <span className="bl-stamp-tick" aria-hidden="true">
                        <CheckmarkSvg className="bl-stamp-tick-svg" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* Section 4a: Closing CTA */}
        <section className="bl-section bl-closing" aria-labelledby="bl-closing-title">
          <div className="bl-container">
            <div className="bl-closing-card">
              <div className="bl-closing-copy">
                <h2 id="bl-closing-title" className="bl-closing-title">
                  ready to set up your photo desk?
                </h2>
                <p className="bl-closing-body">
                  5 GB of private storage, free to start — upload from desktop or install on your
                  home screen.
                </p>
              </div>

              <div className="bl-closing-actions">
                <TwinBudsSticker className="bl-closing-buds" />
                <div className="bl-closing-ctas">
                  <Link to="/sign-up" className="bl-btn bl-btn-primary">
                    create free account
                  </Link>
                  <Link to="/sign-in" className="bl-btn bl-btn-secondary">
                    sign in
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Section 4b: Scenic Woodland Footer */}
      <footer className="bl-footer">
        <div className="bl-footer-scene" aria-hidden="true">
          <div className="bl-container bl-footer-scene-inner">
            <FooterTreesLeft className="bl-footer-trees" />
            <PuffyCloud className="bl-footer-cloud bl-footer-cloud-a" />
            <PuffyCloud className="bl-footer-cloud bl-footer-cloud-b" />
            <FooterCapybaraCameraScene className="bl-footer-capybara" />
          </div>
        </div>
        <div className="bl-ground">
          <div className="bl-container bl-ground-inner">
            <p className="bl-ground-meta">
              PhotoStudio · 5 GB free · Clerk SMS 2-step verification · installable PWA
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;

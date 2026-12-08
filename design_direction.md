# Blossom Storybook Design System

> **System Overview:** A cohesive, token-driven design system for a cozy, hand-drawn kawaii mobile dashboard and utility ecosystem. Built around a warm **Champagne, Sunset, Blush, and Raspberry Rose** palette, unified by consistent `2.5px` ink outlines and soft, tactile geometry.

---

## 1. Audit & Discovery

### Visual Language Audit
Based on the provided UI layout and color palette references, the core visual language is defined by:
* **Asymmetric Two-Zone Architecture:** A persistent left navigation rail (`Sunset #F3CC97`) paired with a modular, scrollable/swipeable main canvas (`Champagne #FBF4EB`).
* **Universal Ink Outlines:** Every interactive container, icon, and divider shares a `2.5px` solid `Raspberry Rose (#C43670)` stroke—eliminating pure black (`#000000`) and harsh drop shadows.
* **Tactile Sticker Geometry:** Large border radii (`16px` squircles, `22px` cards, `9999px` pills) paired with flat two-tone shading (alternating stripes or soft horizontal waves) instead of gradients or glassmorphism.
* **Illustrated Storytelling:** Characters and floral accents physically anchor to widget edges (e.g., sitting atop the clock or peeking over the to-do list) without breaking structural alignment.

### Explicit Baseline Assumptions
* **Primary Platform:** Mobile-first (iOS/Android & mobile web), scaling to tablet/desktop companion views.
* **Accessibility Target:** WCAG 2.1 Level AA compliance for all text and interactive controls.
* **Mode:** Light-first storybook theme (with a structured warm-plum dark mode override included in the token architecture).

---

## 2. Token Architecture

The token system is organized into three strict layers: **Primitive** (raw values), **Semantic** (purpose-based aliases), and **Component** (scoped UI properties).

### Figma-Compatible Naming Convention
Use slash-separated collections in Figma Variables to map 1:1 with CSS custom properties:
* **Primitives:** `primitive/color/champagne`, `primitive/space/4`, `primitive/radius/card`
* **Semantics:** `semantic/bg/canvas`, `semantic/ink/primary`, `semantic/surface/blush`
* **Components:** `component/card/border-width`, `component/icon-tile/size-md`

### Complete CSS Custom Properties

```css
/* ===========================================
   1. PRIMITIVE TOKENS (Raw values)
   =========================================== */
:root {
  /* Core Brand Palette Primitives */
  --primitive-champagne: #FBF4EB;
  --primitive-sunset: #F3CC97;
  --primitive-sunset-deep: #E5B678;     /* Hover/active shade */
  --primitive-blush: #FBD9E5;
  --primitive-cherry-blossom: #F9C6D8;  /* Distinct layering tint (ref swatch: #FBD9E5) */
  --primitive-tickle-pink: #F283AF;
  --primitive-tickle-pink-deep: #E06B9A;/* Hover/active shade */
  --primitive-raspberry-rose: #C43670;
  --primitive-raspberry-dark: #9B2656;  /* Pressed/high-contrast ink */

  /* Warm Dark Mode Primitives */
  --primitive-plum-950: #2A1620;
  --primitive-plum-900: #3B1F2D;
  --primitive-plum-800: #522B3F;

  /* Spacing Primitives (4px base unit) */
  --primitive-space-0: 0rem;            /* 0px */
  --primitive-space-1: 0.25rem;         /* 4px */
  --primitive-space-2: 0.5rem;          /* 8px */
  --primitive-space-3: 0.75rem;         /* 12px */
  --primitive-space-4: 1rem;            /* 16px */
  --primitive-space-5: 1.25rem;         /* 20px */
  --primitive-space-6: 1.5rem;          /* 24px */
  --primitive-space-8: 2rem;            /* 32px */
  --primitive-space-12: 3rem;           /* 48px */

  /* Typography Primitives */
  --primitive-font-display: 'Fredoka', 'Quicksand', system-ui, sans-serif;
  --primitive-font-sans: 'Nunito', 'Quicksand', system-ui, sans-serif;
  --primitive-font-size-xs: 0.75rem;    /* 12px */
  --primitive-font-size-sm: 0.875rem;   /* 14px */
  --primitive-font-size-base: 1rem;     /* 16px */
  --primitive-font-size-lg: 1.125rem;   /* 18px */
  --primitive-font-size-xl: 1.5rem;     /* 24px */
  --primitive-font-size-2xl: 2.5rem;    /* 40px */

  /* Border & Radius Primitives */
  --primitive-stroke-ink: 2.5px;
  --primitive-radius-sm: 6px;
  --primitive-radius-md: 16px;
  --primitive-radius-lg: 22px;
  --primitive-radius-pill: 9999px;

  /* Motion Primitives */
  --primitive-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --primitive-duration-fast: 160ms;
  --primitive-duration-base: 220ms;
}

/* ===========================================
   2. SEMANTIC TOKENS (Purpose-based)
   =========================================== */
:root {
  /* Surfaces & Backgrounds */
  --color-bg-canvas: var(--primitive-champagne);
  --color-bg-rail: var(--primitive-sunset);
  --color-surface-card: var(--primitive-champagne);
  --color-surface-blush: var(--primitive-blush);
  --color-surface-blossom: var(--primitive-cherry-blossom);
  --color-surface-warm: var(--primitive-sunset);

  /* Brand & Interactive Accents */
  --color-accent-primary: var(--primitive-tickle-pink);
  --color-accent-primary-hover: var(--primitive-tickle-pink-deep);
  --color-accent-warm: var(--primitive-sunset);
  --color-accent-warm-hover: var(--primitive-sunset-deep);

  /* Ink, Text & Borders */
  --color-ink-primary: var(--primitive-raspberry-rose);
  --color-ink-strong: var(--primitive-raspberry-dark);
  --color-ink-inverse: var(--primitive-champagne);
  --color-border-ink: var(--primitive-raspberry-rose);

  /* Feedback & Status */
  --color-status-full: var(--primitive-raspberry-rose);
  --color-status-mid: var(--primitive-tickle-pink);
  --color-status-low: var(--primitive-sunset);

  /* Layout & Spacing */
  --space-widget-gap: var(--primitive-space-4);
  --space-grid-gap: var(--primitive-space-3);
  --space-card-padding: var(--primitive-space-4);
  --space-page-padding: var(--primitive-space-4);
}

/* ===========================================
   3. COMPONENT TOKENS (Scoped usage)
   =========================================== */
:root {
  /* StorybookCard */
  --card-bg: var(--color-surface-card);
  --card-border: var(--primitive-stroke-ink) solid var(--color-border-ink);
  --card-radius: var(--primitive-radius-lg);

  /* SquircleIcon */
  --icon-tile-size: 52px;
  --icon-tile-radius: var(--primitive-radius-md);
  --icon-tile-border: var(--primitive-stroke-ink) solid var(--color-border-ink);

  /* StripedChecklist */
  --checklist-row-odd: var(--color-surface-blush);
  --checklist-row-even: var(--color-bg-canvas);
  --checklist-checkbox-size: 20px;

  /* Navigation Rail */
  --rail-width-mobile: 80px;
  --rail-width-tablet: 104px;
  --rail-divider: var(--primitive-stroke-ink) solid var(--color-border-ink);
}

/* Optional Warm Dark Mode Override */
@media (prefers-color-scheme: dark) {
  :root[data-theme="auto"] {
    --color-bg-canvas: var(--primitive-plum-950);
    --color-bg-rail: var(--primitive-plum-900);
    --color-surface-card: var(--primitive-plum-900);
    --color-surface-blush: var(--primitive-plum-800);
    --color-ink-primary: var(--primitive-blush);
    --color-border-ink: var(--primitive-tickle-pink);
  }
}
```

---

## 3. Scale Systems

### Typography Scale
Paired with rounded, friendly letterforms. Lowercase or title case is preferred over all-caps to preserve approachability.

| Token | Size | Weight | Line Height | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `font-size-2xl` | `40px` (`2.5rem`) | `700` (Bold) | `1.1` | Hero Clock (`08:08`) |
| `font-size-lg` | `18px` (`1.125rem`) | `600` (SemiBold) | `1.25` | Widget Headers (`To Do List`, `10/20 Wed`) |
| `font-size-sm` | `14px` (`0.875rem`) | `500` (Medium) | `1.4` | Checklist Items (`8 glasses water`) |
| `font-size-xs` | `12px` (`0.75rem`) | `500` (Medium) | `1.2` | Rail & Icon Labels (`calendar`, `browser`, `100%`) |

### Spacing & Sizing Scale
Built on a strict **4px (`0.25rem`)** grid:
* **Micro (`4px`–`8px`):** Checkbox-to-label gap, pagination dot spacing.
* **Component (`12px`–`16px`):** Internal widget padding, 2x2 icon grid gutters, vertical widget gaps.
* **Layout (`24px`–`32px`):** Section separation, bottom scenic footer breathing room.

### Contrast & Accessibility Matrix
* **Pass (WCAG AA — ~5.1:1):** `Raspberry Rose (#C43670)` on `Champagne (#FBF4EB)` and inverted `Champagne` on `Raspberry Rose`.
* **Large Text / UI Only (~4.2:1):** `Raspberry Rose (#C43670)` on `Blush (#FBD9E5)` — use for `16px+` bold headings, icons, and borders.
* **Decorative / Accent Guardrail:** Never place small body copy directly on `Tickle Me Pink (#F283AF)`. Reserve it for icon backgrounds, meter segments, and decorative fills framed by `Raspberry Rose` outlines.

---

## 4. Component Inventory & Specifications

### 1. `<StorybookCard />`
The foundational widget container (Clock, To-Do List, Weather).
* **Variants:** `champagne` (default), `sunset` (hero), `blush` (secondary), `wavy` (two-tone horizontal wave fill).
* **Props / API:** `variant`, `padding` (`sm | md`), `mascotSlot` (optional absolutely positioned SVG on top/bottom border with `pointer-events: none`).
* **States:** `default`, `interactive-hover` (subtle scale `1.01`), `focus-visible` (`3px` offset ring in `--color-ink-strong`).
* **Accessibility:** Uses semantic `<section>` or `<article>` with `aria-labelledby` pointing to the widget header; decorative `mascotSlot` must include `aria-hidden="true"`.

### 2. `<SquircleIcon />`
Used in the Left Navigation Rail and 2x2 quick-action grids.
* **Variants:** `sunset`, `blush`, `pink` (`Tickle Me Pink`), `blossom`.
* **Sizes:** `md` (`52px × 52px`, default), `lg` (`64px × 64px` for tablet).
* **States:** `default`, `hover` (fill darkens to `-deep` token), `active` (`scale(0.94)` with spring easing), `selected` (inner highlight ring + `Tickle Me Pink` fill), `disabled` (`opacity: 0.45`).
* **Accessibility:** Minimum `44px × 44px` touch target guaranteed; `<button>` element with visible label or `aria-label`.

### 3. `<PillWidget />`
Wide 2x1 capsule actions (e.g., `set`, `browser`).
* **Variants:** `dual-icon`, `icon-label`, `status-pill`.
* **States:** `default`, `hover`, `active` (`scale(0.96)`), `focus-visible`.
* **Accessibility:** Full pill acts as a single interactive target unless split into distinct `<button>` children with `>= 44px` width each.

### 4. `<StripedChecklist />`
Interactive daily habit and to-do tracker.
* **Anatomy:** Header (`Sunset` or `Blush`), alternating rows (`--checklist-row-odd` / `--checklist-row-even`), custom rounded checkbox (`6px` radius, `2.5px` border).
* **States:** `unchecked`, `checked` (animated `Raspberry Rose` SVG checkmark + subtle `±3deg` wiggle), `focus-visible`.
* **Accessibility:** Native `<input type="checkbox">` visually hidden with `sr-only` or styled directly; entire row acts as a `<label>` for a generous touch target.

### 5. `<SegmentedMeter />`
Battery, habit progress, or energy gauge.
* **Anatomy:** Outer rounded capsule (`2.5px` border) containing 4+ vertical rounded bars progressing across `Raspberry Rose` → `Tickle Me Pink` → `Blush` → `Sunset`.
* **Accessibility:** Implements `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"`, and `aria-label="Battery level"`.

---

## 5. Usage Guidelines (Do's & Don'ts)

### Code Transformation: Before vs. After

```css
/* ❌ DON'T: Hardcoded colors, thin gray borders, and blurry drop shadows */
.widget-card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  box-shadow: 0 10px 15px rgba(0, 0, 0, 0.1);
}

/* ✅ DO: Semantic tokens, universal 2.5px ink stroke, flat tactile geometry */
.widget-card {
  background: var(--card-bg);
  border: var(--card-border);
  border-radius: var(--card-radius);
  padding: var(--space-card-padding);
  transition: transform var(--primitive-duration-fast) var(--primitive-ease-spring);
}
```

### Quick Reference Rules
* **Do** balance pink surfaces (`Blush`, `Tickle Me Pink`) with generous `Champagne (#FBF4EB)` canvas space and `Sunset (#F3CC97)` warmth.
* **Do** align widget bounding boxes to the `4px` grid while letting character ears/tails overflow optically.
* **Do** respect `prefers-reduced-motion: reduce` by disabling spring bounces and ambient petal/character animations.
* **Don't** mix sharp `0px` corners, hairline `1px` borders, or pure `#000000` / `#FFFFFF` into the interface.
* **Don't** place `12px–14px` body copy on `Tickle Me Pink (#F283AF)` backgrounds.

---

## 6. Documentation & Governance Strategy

### Documentation Strategy
* **For Designers (Figma):** Publish a shared Figma Library containing Variable Collections (Primitives & Semantics), Auto Layout component variants with interactive states, and an SVG Icon/Mascot sticker sheet set to `2.5px` stroke weight.
* **For Developers (Code/Storybook):** Distribute tokens via Style Dictionary (exporting CSS custom properties, JSON, and Tailwind config). Document every component in Storybook with live controls for variants, dark mode, and automated `axe-core` accessibility checks.

### Governance & Versioning
* **Semantic Versioning (`MAJOR.MINOR.PATCH`):**
  * `MAJOR`: Breaking token renames or component API removals.
  * `MINOR`: New components, new seasonal palette themes, or new optional props.
  * `PATCH`: Contrast fixes, spacing tweaks, or SVG optimizations.
* **Contribution Workflow:** Propose new patterns via an RFC/Design Review → Audit against the `2.5px` ink and WCAG AA rules → Add tokens to Primitive/Semantic layers before component code → Release with changelog.

---

## 7. Next-Step Discovery Questions

Before moving into production code or Figma library setup, confirm:
1. **Framework Target:** Will this be implemented in React/Tailwind, Vue, Flutter, or native iOS/Android?
2. **Dark Mode Scope:** Do you want to ship the warm-plum dark mode override at launch, or keep v1 strictly light-mode (`Champagne`)?
3. **Custom Assets:** Are the character/blossom SVGs already illustrated, or do we need an SVG icon and mascot starter kit?
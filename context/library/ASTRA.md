# Astra + Impeccable — Library design direction

Create a concise design direction for PhotoStudio's authenticated **Library** (`/library`). This is a daily photo workspace: photos, search, filters, upload, selection, storage, and recovery must stay easy to use. Deliver direction for review; implement it only when asked.

**Use Impeccable:** Read `C:/Users/pwt/.agents/skills/impeccable/SKILL.md`. From `apps/client`, run its `scripts/impeccable.cmd context --target src/components/home/HomePage.jsx` once, then follow `reference/shape.md`. Treat Library as **Operate** mode. Inspect only the Library sections of `HomePage.jsx`, `PhotoGrid.jsx`, `library.css`, and dependencies needed to resolve a specific question. Use Live only on request. Keep the project's design loop paused.

**OnDisplay references:** [Justin Chung's archive](https://ondisplay.website/site/justin-chung) shows spacious photo grids with restrained captions; [DSL Studio](https://ondisplay.website/site/dslstudio) shows prominent imagery with simple filtering and labels. Use these as references for photo scale, whitespace, hierarchy, and metadata. OnDisplay is an inspiration archive, not a single design system. Do not copy its monochrome palette, portfolio navigation, or layouts wholesale.

**PhotoStudio identity:** Keep `design_direction.md`'s Blossom colors: Champagne `#FBF4EB`, Sunset `#F3CC97`, Blush `#FBD9E5`, Tickle Me Pink `#F283AF`, Raspberry Rose `#C43670`, and Deep Berry `#6B1B3D` for small text. Use `design_direction_visual_guidelines.md` for grouping and illustration placement, not its brown palette or sample dashboard widgets. Keep photo stages neutral, controls clearly grouped, touch targets at least `44px`, visible focus, readable contrast, and reduced-motion support.

Return a compact direction for desktop and mobile covering the top controls, photo grid, captions, selection, and empty/loading states. State what to preserve from the current Library and any assumption that needs verification. Do not reread full guides unless a specific detail is missing.

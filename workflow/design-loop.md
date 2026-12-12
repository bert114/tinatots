# Design Workflow

## Objective

Produce distinctive, polished, and functional UI/UX
designs comparable to high-quality professional websites.

## Configuration

- Maximum refinement cycles: 3
- Preserve existing functionality.
- Use existing project context.
- Avoid unnecessary token usage.

## Workflow

### 1. Research

Preferred model: Gemini Flash

- Understand the user's requirements.
- Find relevant, high-quality design references.
- Identify useful layouts, visual patterns, and aesthetics.
- Avoid blindly copying existing designs.

### 2. Design Direction

Preferred model: Claude Opus

Create or reuse DESIGN.md containing:

- Design intent
- Aesthetic and visual identity
- Visual references
- Typography
- Color palette
- Layout and spacing
- Component styling
- Design guardrails

### 3. Implementation Plan

Preferred model: Claude Opus

- Review the existing codebase.
- Identify affected pages and components.
- Plan the layout, interactions, and visual assets.
- Save the implementation plan in PLAN.md.

### 4. Implementation

Preferred model: Claude Sonnet

- Implement the approved design direction.
- Follow DESIGN.md and PLAN.md.
- Preserve existing functionality.
- Generate visual assets when necessary.
- Ensure responsive layouts.

### 5. Visual Inspection

Tool: Playwright or browser automation

- Render the actual application.
- Capture desktop and mobile screenshots.
- Inspect relevant interactive states.
- Check for layout and rendering issues.

### 6. Design Critique

Preferred model: Claude Opus

Compare the actual screenshots against DESIGN.md
and the selected design references.

Evaluate:

- Visual hierarchy
- Typography
- Composition
- Spacing and alignment
- Color consistency
- Aesthetic quality
- Responsiveness
- Accessibility
- Usability

Save actionable findings in CRITIQUE.md.

### 7. Refinement

Preferred model: Claude Sonnet

- Prioritize major design issues.
- Fix the issues identified in CRITIQUE.md.
- Avoid modifying unrelated components.
- Capture new screenshots after every refinement.

## Feedback Loop

1. Inspect the rendered interface.
2. Critique the actual screenshots.
3. If acceptance criteria are met, finish.
4. Otherwise, refine the implementation.
5. Repeat inspection and critique.
6. Stop after a maximum of 3 refinement cycles.

Do not repeat research or planning unless a
fundamental design problem is discovered.

## Acceptance Criteria

- Design follows DESIGN.md.
- Visual identity is distinctive and consistent.
- No major visual or usability issues remain.
- Desktop and mobile layouts work correctly.
- Existing functionality is preserved.
- Final screenshots have been inspected.

## Guardrails

- Avoid generic AI-generated aesthetics.
- Avoid unnecessary cards, gradients, and shadows.
- Do not sacrifice usability for decoration.
- Do not redesign unrelated pages.
- Do not claim success without visual verification.
- If a required tool is unavailable, report it.
- Use the preferred models when routing is supported.
- Otherwise, continue using the available model.

## Final Report

Provide a concise summary of:

- Changes implemented
- Design improvements
- Refinement cycles completed
- Remaining issues, if any
- Final verification results

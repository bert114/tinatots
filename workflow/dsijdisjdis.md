Execute a new design loop for [album PAGE] using the existing design workflow.

## Target Locking

- Identify the exact page, components, and dependencies.
- Lock the new target scope.
- Do not modify the previously completed landing page.

## Context Preparation

- Reuse the global DESIGN.md.
- Capture current desktop and mobile screenshots.
- Identify existing design issues.
- Research relevant visual references.
- Create a separate context package for the new target.

## Creative Direction

- Prepare a self-contained prompt for Claude Opus 5.5.
- Restrict Opus to the prepared context and screenshots.
- Allow only one dedicated Opus invocation.
- Do not allow codebase exploration.

## Implementation and Refinement

Once the new creative direction is provided:

- Create the implementation plan.
- Implement within the locked scope.
- Automatically execute the screenshot → critique → refinement loop.
- Maximum three refinement cycles.
- Use Gemini exclusively during implementation and refinement.

Preserve existing functionality and previously completed designs.

Begin with target locking and context preparation.

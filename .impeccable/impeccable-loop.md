# Reusable Design Improvement Loop

A page-agnostic, bounded fix-and-verify workflow for `/impeccable` that prevents regressions, avoids endless whack-a-mole loops, and tracks progress per target.

---

## Configuration

Provide `TARGET` at runtime. Override the defaults below only if explicitly requested.

- `TARGET`: The page, component file, or folder to improve (e.g., `apps/client/src/components/home/HomePage.jsx`, `apps/client/src/components/booth`, `apps/client/src/components/albums`).
- `GOAL_SCORE`: `32` (out of 40) with `p0_count == 0`
- `MAX_ROUNDS`: `4`
- `MAX_STAGNANT_ROUNDS`: `2`
- `MAX_ISSUES_PER_ROUND`: `3`

---

## State Tracking

Maintain a per-target state file at `.impeccable/loop-state-<target-slug>.json` (derive `<target-slug>` from `TARGET`, e.g., `src-components-home-homepage-jsx`).

```json
{
  "target": "",
  "round": 0,
  "best_score": 0,
  "best_p0": 0,
  "best_p1": 0,
  "stagnant_rounds": 0,
  "completed_issues": [],
  "failed_attempts": []
}
```

- If `.impeccable/loop-state-<target-slug>.json` already exists, load it and resume from its saved state.
- Never overwrite another target's state file.

---

## Loop Execution

### Step 1: Baseline & Checkpoint
1. Check `git status`. If there are uncommitted changes, create a clean checkpoint commit first:
   ```bash
   git add .
   git commit -m "chore: baseline before impeccable loop"
   ```
2. Record the current commit hash as `round_start_commit`.
3. If no critique report exists for the current commit of `TARGET`, run `/impeccable critique` on `TARGET`.
4. Read `total_score`, `p0_count`, `p1_count`, `p2_count`, and the **Priority Issues** list (including each issue's `Suggested command`).
5. On Round `0`, initialize `best_score`, `best_p0`, and `best_p1` from this baseline and save the state file.

### Step 2: Stop-Condition Check (Circuit Breaker)
Stop the loop immediately and print the **Final Summary** if ANY of these conditions is true:
- `best_score >= GOAL_SCORE` AND `best_p0 == 0`
- `round >= MAX_ROUNDS`
- `stagnant_rounds >= MAX_STAGNANT_ROUNDS`

### Step 3: Select This Round's Fix Queue
1. Choose issues strictly by priority:
   - If `p0_count > 0` or `p1_count > 0`: select **ONLY P0 and P1** issues (up to `MAX_ISSUES_PER_ROUND`). Ignore P2 and P3.
   - If `p0_count == 0` and `p1_count == 0`: select up to `MAX_ISSUES_PER_ROUND` **P2** issues.
2. Order the queue by severity: `P0` -> `P1` -> `P2`.
3. Skip issues already listed in `completed_issues` unless they explicitly reappeared in the latest critique.
4. Check `failed_attempts` before planning each fix—never repeat a strategy that previously stalled or regressed.

### Step 4: Execute Fixes (One Issue = One Commit)
For each issue in this round's queue:
1. Run its `Suggested command` (e.g., `/impeccable harden`, `/impeccable layout`, `/impeccable distill`, `/impeccable adapt`, `/impeccable audit`, `/impeccable clarify`, `/impeccable polish`).
2. **Scope Guardrail:** Edit ONLY the files and code needed to resolve this single issue. Do NOT restyle unrelated components, alter global design tokens, or refactor untouched features.
3. Verify the project builds and lints cleanly before committing.
4. Commit immediately:
   ```bash
   git add .
   git commit -m "fix(<target-slug>): round <round+1> - <short issue title>"
   ```

### Step 5: Re-Critique & Gate
After all queued issues in Step 4 are committed, run `/impeccable critique` on `TARGET` and compare against the round's starting baseline:

- **PASS** if ANY of the following is true (and no new P0 was introduced):
  - `new_score > best_score`
  - `new_p0 < best_p0`
  - `new_p0 == best_p0` AND `new_p1 < best_p1`
  - **Action on PASS:**
    - Keep all commits from this round.
    - Update `best_score = max(best_score, new_score)`, `best_p0 = new_p0`, `best_p1 = new_p1`.
    - Reset `stagnant_rounds = 0`.
    - Append the fixed issue titles to `completed_issues`.

- **FAIL (Regression or No Progress)** if `new_score < best_score`, OR `new_p0 > best_p0`, OR neither score nor P0/P1 counts improved:
  - **Action on FAIL:**
    - Roll back all commits from this round:
      ```bash
      git reset --hard <round_start_commit>
      ```
    - Increment `stagnant_rounds += 1`.
    - Record the attempted issues and why they failed or regressed in `failed_attempts`.

### Step 6: Advance Round
1. Increment `round += 1`.
2. Save the updated `.impeccable/loop-state-<target-slug>.json`.
3. Record the latest commit hash as the new `round_start_commit` and return to **Step 2**.

---

## Final Summary Format

When a stop condition triggers, output a concise report containing:
1. **Target & Stop Reason** (goal reached, max rounds hit, or stagnant circuit breaker)
2. **Score & Severity Progression** (e.g., `16/40 -> 24/40 -> 32/40`, `P0: 1 -> 0`, `P1: 3 -> 0`)
3. **Round-by-Round Log** (`PASS`/`FAIL`, commands executed, commits kept or rolled back)
4. **Remaining Priority Issues** from the latest critique report

---

## Quick Usage

Start a fresh AI coding session and paste:

```text
Follow the exact workflow in .impeccable/impeccable-loop.md.
Set TARGET="apps/client/src/components/home/HomePage.jsx"
Start at Step 1 and run until a Stop Condition is met.
```
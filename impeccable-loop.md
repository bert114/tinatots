# Reusable Design Improvement Loop

## Input
- `TARGET`: The page, file, or folder to improve (e.g., `src/components/home/HomePage.jsx`, `src/components/booth`, or `the albums page`).
- `GOAL_SCORE`: `32` (out of 40) with `p0_count == 0`.
- `MAX_ROUNDS`: `4`
- `MAX_STAGNANT_ROUNDS`: `2`

## State Tracking
Maintain a per-target state file at `.impeccable/loop-state-<target-slug>.json` with:
- `target`, `round`, `best_score`, `best_p0`, `best_p1`, `stagnant_rounds`
- `completed_issues` (short IDs/titles of issues already fixed)
- `failed_attempts` (what regressed or stalled, so you never repeat the same fix)

---

## Loop Execution

### Step 1: Baseline & Checkpoint
1. Ensure the working tree is clean, or create a `git commit` checkpoint before starting.
2. If no critique exists for the current commit of `TARGET`, run `/impeccable critique` on `TARGET`.
3. Read `total_score`, `p0_count`, `p1_count`, `p2_count`, and the **Priority Issues** list (including each issue's `Suggested command`).

### Step 2: Stop-Condition Check (Circuit Breaker)
Stop the loop immediately and output a final summary if ANY condition is true:
- `total_score >= GOAL_SCORE` AND `p0_count == 0`
- `round >= MAX_ROUNDS`
- `stagnant_rounds >= MAX_STAGNANT_ROUNDS`

### Step 3: Select This Round's Fix Queue (Strict Priority)
- **If `p0_count > 0` or `p1_count > 0`:** Select ONLY **P0** and **P1** issues (up to **3 issues max** per round). Ignore P2/P3 for now.
- **If `p0_count == 0` and `p1_count == 0`:** Select up to **3 P2 issues** per round.
- Skip any issue already in `completed_issues` unless it explicitly reappeared in the latest critique.
- Order the queue by severity: `P0` → `P1` → `P2`.

### Step 4: Run Suggested `/impeccable` Commands (One Issue = One Commit)
For each selected issue in the queue:
1. Run its `Suggested command` (e.g., `/impeccable harden`, `/impeccable layout`, `/impeccable distill`, `/impeccable adapt`, `/impeccable audit`, `/impeccable clarify`).
2. **Scope Guardrail:** Edit ONLY what is required to fix that specific issue. Do not restyle unrelated components, change design tokens, or refactor untouched features.
3. Verify the app still builds/lints cleanly.
4. Commit the change immediately: `git commit -m "fix(<target-slug>): round <N> - <short issue title>"`.

### Step 5: Re-Critique & Gate
After all selected commands in Step 4 are complete, run `/impeccable critique` on `TARGET` and compare against the round's starting baseline:
- **PASS** if `new_score > best_score` OR (`new_p0 < best_p0`) OR (`new_p0 == best_p0 && new_p1 < best_p1`):
  - Update `best_score`, `best_p0`, `best_p1`.
  - Reset `stagnant_rounds = 0`.
  - Append fixed issues to `completed_issues`.
- **FAIL (Regression or No Progress)** if `new_score < best_score` OR a new P0 was introduced OR score and P0/P1 counts did not improve:
  - Roll back this round's commits (`git reset --hard <round-start-commit>`).
  - Increment `stagnant_rounds += 1`.
  - Log the attempted issues and why they stalled in `failed_attempts`.

### Step 6: Next Round
Increment `round += 1` and return to **Step 2**.
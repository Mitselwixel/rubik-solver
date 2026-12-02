# Cube Six — build log

Built 29 Nov 2026 for make.fun bounty `rubiks-cube-solver-01-run-20261129`
($175, closes 2 Dec 2026 19.00 WIB; scored set drawn from drand round
34470012 after the deadline). Entry directory:
`~/workspace/make-fun/entries/rubik-solver/`. Status: READY TO SUBMIT
(local repo only — no push, no submit, awaiting user approval).

## What was built

A from-scratch two-phase Rubik's Cube solver (Kociemba's published
algorithm, my own implementation — coordinates, move/pruning tables and
search written by me, not copied from the house baseline or any solver):
phase 1 to the subgroup H with (twist, slice) and (flip, slice) pruning
tables, phase 2 inside H with (corner perm, slice perm) and (edge perm,
slice perm) pruning tables, all tables built at runtime by BFS. The
answer is the best over six views of the cube: three axes (U/D, F/B, R/L
as "up", via whole-cube facelet rotation) of the cube and the same three
of its inverse. Each view is searched with a fixed node budget
(12,000,000 nodes) and only for something shorter than the best so far.
Deterministic: node counts, never the wall clock.

## Bugs found and fixed

1. **NEXT2 returned move numbers, used as table indices** — the phase-2
   move tables are indexed 0..9 into MOVES2, but NEXT2 gave move numbers
   (0,1,2,4,7,9,10,11,13,16); moves came out permuted and some
   `undefined`. Fixed: NEXT2 returns indices into MOVES2.
2. **Slice coordinate's solved state was index 494, not 0** — a plain
   colex rank puts the solved slice (edges at positions 8–11) at 494, so
   the pruning BFS measured distance from the wrong state and the solver
   returned "solutions" that did not solve the cube. Fixed: rank the
   reversed positions (11 − p), so the solved slice is index 0.

## Verification (all in Node, 29 Nov 2026)

- Cube model vs the kit's `cube.mjs`: 200 random move sequences give
  identical facelet strings.
- Coordinate set/get round-trips (twist, flip, slice, permutations):
  pass. Move tables vs direct cube application: 600 random checks pass.
- Pruning tables: solved state distance 0, no unreachable states;
  phase-1 tables max 9, phase-2 tables max 14 / 12.
- Rotation: rotating the solved cube keeps it solved; solving a rotated
  cube and mapping the moves back solves the original. Inverse: solving
  the inverse cube and inverting the answer solves the original.
- Full practice set, end to end through `main.ts`: **score 728,407**
  (house baseline two-phase 1.0.0: **564,967**), lengths
  16, 19, 16, 20, 17, 19, 20, 19, 20, 17, every solution verified to
  solve its cube. Two runs byte-identical (deterministic). One set takes
  ~33 seconds here, against the 60-second wall. Repository 36 KiB, far
  under the 1 MiB cap.

## Budget recalibration (29 Nov 2026, after the 12M choice above)

- 12M/view, re-measured by grade-local (process driver): score **728,407**,
  per-instance 812.5 / 698.615 / 812.5 / 592 / 908.651 / 634.349 / 592 /
  698.615 / 712 / 822.837; direct run 32.7 s; grade-local flags
  `wall_budget_over_half` (bot wall > 30 s of the 60 s budget).
- 10M/view: NODES_PER_VIEW 12,000,000 → 10,000,000 in main.ts. Grade-local
  with --worktree: score **728,407** — identical per-instance, flags: none.
  Direct runs 27.5 s and 26.6 s; the two runs byte-identical, and identical
  to the 12M outputs as well (same solutions, lengths
  16, 19, 16, 20, 17, 19, 20, 19, 20, 17). The 10M budget buys ~5 s of
  wall-clock headroom on the grader with no score cost on the practice set.
  Committed as an amend — the repo stays at 1 commit.

- Single axis, 20M nodes: plateaued (i001 16, i002 20) — more nodes alone
  did not shorten answers.
- 3 axes, 27M/axis: 711,750 in 34.5 s.
- 3 axes, 15M/axis: 706,888 in 19.1 s.
- 6 views (3 axes + inverse), 15M/search: 734,101 in 38.1 s.
- 6 views, 10M/search: 728,407 in 25.0 s.
- 6 views, 12M/search (chosen): 728,407 in ~31–33 s — same practice
  score as 10M with headroom for the unseen scored set, and about half
  the wall so a slower grader machine still finishes.

## What remains before submit (needs user approval)

Push this repo to a public GitHub repo, then submit the bounty with the
repo URL + commit. Transcript bundle to be made by the top-level agent.
The scored set is drawn after entries close (2 Dec 19.00 WIB), so the
practice score is an estimate, not a guarantee.

## Re-verification + improvement attempts (29 Nov 2026, ~21:45 WIB)

Live practice leaderboard (API, 29 Nov 14:43 UTC): 4,815 submissions,
4,329 ranked entries. Top score 843,270 (many tied); rank 50 = 835,615;
rank 100 = 828,887; 387 entries score above 728,407; 109 above 828,887.
Our 728,407 would rank ~346th; 734,101 ~315th. The earlier "rank-50 =
828,887 / ~271 above" figure was stale/wrong — the bar is higher.

- grade-local (official, process driver, worktree, this VM, Node 24):
  10M/view re-run: score 728,407, per-instance 812500/698615/812500/
  592000/908651/634349/592000/698615/712000/822837, flags [], reproduced
  true, result_sha256 4cb8980fcdfb1ca88b0c033653a533551b7fe01902d7ff18c5ecb65659c7d097,
  snapshot 1cc8f92e83ef5dcf424a0722090f9320571c391139f6f045b3a773070dc44e6c.
  Score = 200 + 800*(par/moves)^2 per instance; par 14-16, our lengths
  16,19,16,20,17,19,20,19,20,17 (mean 18.3). Rank 50 needs mean points
  835.6, i.e. mean length ~16.6 — about 17 moves shorter in total.
- Experiment A, 15M/view, 6 views: 734,101 in 40.7 s (i002 19->18).
  Adopted (amended into the 1 commit below).
- Experiment B, 12 views (all 6 faces as up) x 5M/view: 715,552 in
  31.4 s — WORSE (i003 16->18). Extra views do not pay at low budget.
- Experiment C, window-replacement polisher (replace any window of
  3-6 moves by a shorter sequence with identical net effect, to a
  fixpoint): 0 moves saved on the 15M solutions. The solutions are
  locally optimal; shortening needs a stronger search, not cleanup.
- What would close the 101,514 gap: a ~10x faster search (WASM
  two-phase, as the top entries use) or a near-optimal solver — a
  multi-day rewrite, not realistic before the 2 Dec 19:00 WIB close.
  Verdict: NOT in the prize zone; do not submit as a prize bet.
  The 15M commit below is the best measured version, kept for the
  record / in case the user still wants it entered.

## tf2 variant applied (30 Nov 2026, ~09:20 WIB, at the owner's choice)

The rescue worker's best variant (/tmp/solver-tf2.mjs, (twist,flip)
pruning table + h1 threading) was applied to the repo: solver.mjs
replaced wholesale, main.ts NODES_PER_VIEW 15M -> 12M (12M is the
verified config; 15M scores the same 749,299 but takes ~56 s, too
close to the 60 s wall).

Verification (official grade-local, process driver, --worktree, this
VM, Node 24):
- score **749,299** (per-instance 812500/822837/812500/634349/908651/
  634349/634349/698615/712000/822837), answered 10/10, passed 1,
  L1 regrade reproduced byte for byte (deterministic), solutions
  16, 17, 16, 19, 17, 19, 19, 19, 20, 17 (total 179, mean 17.9).
- Direct run through main.ts: **46.7 s** for the set, under the
  60 s wall (flag wall_budget_over_half: wall > 30 s, informational
  only — the same flag fired for the earlier 12M version).
- A first grade-local run without --worktree graded the old commit
  (734,101) — the flag is what caught it; the --worktree re-run is
  the real 749,299 above.
- Still ~86k below rank-50 (835,615): entered at the owner's choice
  as a free ticket, not as a prize bet. Bundle is optional for this
  competition, so the submit will be the no-bundle path.

## Root h-ordering variant (2 Dec 2026, ~06:00 WIB, improvement cycle)

The 05:25 WIB cycle run tried to beat 749,299. Findings first: every
instance exhausts its full node budget (maxD1 12–13 per view; per-level
node counts for i009: d1=11 2.4M, d1=12 33.9M, d1=13 35.2M cut off —
completing level 13 needs ~3x nodes, so raw budget cannot do it), and
all six views win somewhere, so views must stay. Dead ends measured on
the practice set: S1 speedup variant (pre-check h in the parent, base
offsets, local node counter, skip p1tf when max(p1t,p1f) already
exceeds, Uint16 move tables) — same 749,299 at 2M/view in 68 s (its
"nodes" count only unpruned nodes, so 2M/view S1 ≈ 10x the real work
of 2M/view baseline, but no score gain at wall-fitting budgets);
iterative phase-1 with an explicit stack (same search, no call per
node) — byte-identical results to S1 at identical speed, so call
overhead was never the bottleneck (table lookups are); 12 views x 6M
— WORSE, 745,064 (i004 19->20). What worked: **order the root
frame's children by h ascending** (counting sort, stable in NEXT
order within equal h). Low-h first-move subtrees yield more phase-1
leaves per node, so the same budget reaches more leaves — and i004
dropped 19 -> 15. Phase 1 is now iterative (explicit stack) with the
root's children pre-sorted; deeper frames keep NEXT order. Only the
root is sorted, so the sort costs ~nothing.

Verification (official grade-local, process driver, --worktree, this
VM, Node 24), NODES_PER_VIEW 1.5M:
- score **775,553** (per-instance 812500/822837/812500/896889/908651/
  634349/634349/698615/712000/822837), answered 10/10, passed 1,
  prize_eligible true, ranked true, size 38,755 bytes.
- L1 regrade reproduced byte for byte (`"reproduced": true` in the
  grade summary); two direct runs through main.ts also byte-identical.
- Solutions 16, 17, 16, 15, 17, 19, 19, 19, 20, 17 (total 175,
  mean 17.5); i004's 15-move solution is par+1 (par 14).
- Direct run through main.ts: **42.0 s and 42.1 s** for the set,
  under the 60 s wall (flag wall_budget_over_half only, informational).
- Budget calibration: 1M/view loses the i004 15 (745,064); 1.5M,
  1.75M and 2M all score 775,553, so 1.5M is kept for wall margin.
  Evidence: ~/workspace/make-fun/work/verification-20261129/
  rubik-grade-o1-15m.json (result) and rubik-scores-o1-15m.json.
- Still ~60k below rank-50 (835,615): entered at the owner's choice
  as a free ticket, not as a prize bet. The gain is mechanism-based
  (more leaves per node budget), so it should help on the unseen
  scored set too, though the size of the gain there is unknowable.

## Improvement cycle v3 (2 Dec 2026, ~14:00–15:30 WIB) — PASSES the 790,000 bar

Target: local practice score >= 790,000 (one move shorter on any of
i006/i007/i008/i009). Method: per-view/per-level profiling of the
shipped solver (node counts, p1/p2 split, (d1, d2) of every best), then
big-budget probes (up to 300M nodes, one view at a time) to learn which
shorter solutions exist at all and at what node cost.

Findings:
- Every view exhausts its full node budget; the budget dies mid-way
  through phase-1 level d1 = 13 (a full d1 = 13 costs ~5.4M nodes),
  while d1 <= 12 is fully enumerated. The missing shorter solutions
  live in the unreached part of d1 = 13 (they need d2 = 5-6 there).
- Dead ends, all measured on the practice set: sorting phase-1 children
  by h at depths 1-3 (score unchanged 775,553, wall up); sorting
  phase-2 children by h2 (phase-2 nodes fall 5-7x but the score does
  not move — phase 2 was never the bottleneck); a table-walk
  startPhase2 with separate 18-move (ep, sp) tables (BROKEN: the ep
  transition depends on the slice permutation and vice versa, so the
  separate tables are wrong and the solutions do not solve — caught by
  adding solution verification to the harness, abandoned).
- What worked, 1: **cap the total length tried in phase 2 at 20**
  (one-line change in startPhase2). Deep phase-2 searches (d2 = 10-14
  at low d1) only ever produced 21-22-move answers that a higher d1
  level then beat, while burning the budget that should reach d1 = 13
  leaves. With the cap, v0 alone improved i006 20 -> 19. Cap 19 was
  measured to be too tight: it zeroes i009, whose only answer is
  20 moves. Cap 20 keeps every practice best.
- What worked, 2: **uneven per-view budgets** [1.5M, 1.5M, 750k, 6M,
  750k, 750k]. Probes proved i004 has NO 14-move solution at d1 <= 14
  (search completed, 72M nodes, nothing found — stop chasing i004),
  i006 has a 16 in view v3 (inverse identity, d1 = 13, d2 = 3) at
  ~5.6M nodes and an 18 in v4 at ~2.5M, and neither i005 v1 nor i010
  v4 has a <= 16 within 20M nodes. The 6M inverse-identity budget is
  what reaches i006's 16; the other views' practice wins were all
  found well inside 1.5M / 750k, so they were cut to fund it.
- In-place (allocation-free) phase-2 leaf replay: correct
  (byte-identical node counts) but no wall gain — the wall is the
  phase-1 DFS itself (~0.5 us/node), not the replay. Not adopted.

Verification (official grade-local, process driver, --worktree, this
VM, Node 24), budgets [1.5M, 1.5M, 750k, 6M, 750k, 750k], cap 20:
- score **793,368** (per-instance 812500/822837/812500/896889/908651/
  812500/634349/698615/712000/822837), answered 10/10, passed 1,
  L1 regrade reproduced byte for byte (deterministic), solutions
  16, 17, 16, 15, 17, 16, 19, 19, 20, 17 (total 172, mean 17.2).
- i006 19 -> 16 is the whole gain (+178,151 sum-points); i009 stays
  20 (its 19 needs ~3.5M nodes in v0, unaffordable together with the
  6M v3 inside the wall).
- Direct run through main.ts: **49.6 s** for the set, under the 60 s
  wall (margin ~10 s; the grader machine may be slower, so this is
  the practical ceiling of this architecture — a full d1 = 13 in every
  view would need ~3x the budget).
- Still ~42k below rank-50 (835,615) on the practice leaderboard:
  a free ticket with a better number, not a prize bet. The scored set
  is drawn after the deadline, so the practice score is an estimate,
  not a guarantee.

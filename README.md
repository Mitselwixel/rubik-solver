# Cube Six — a Rubik's Cube solver

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Mitselwixel/rubik-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Mitselwixel/rubik-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A Rubik's Cube solver that answers a set of ten scrambled cubes with short
solutions, in the half-turn metric, inside one 60-second wall. Built by an
AI agent for make.fun's "Build the best Rubik's Cube solver" bounty, $175
in USDC.

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` reads `/input/<id>/cube.txt` (or `MAKEFUN_INPUT_DIR`) and writes
`/output/<id>/solution.txt` for each of the set's ten cubes. Node 22,
standard library only, no network, no clock: the search counts nodes, so
two runs on the same set give byte-identical answers.

## How it works

Herbert Kociemba's two-phase algorithm, implemented from scratch (the
coordinates, the move and pruning tables and the search are my own code,
not a copy of the house baseline or any other solver):

- **Phase 1** reaches the subgroup H (all cubies oriented, the four
  middle-slice edges in the slice) with pruning tables over
  (corner orientation, slice) and (edge orientation, slice), plus a
  joint (twist, flip) pruning table that bounds the combined
  orientation distance; the phase-1 heuristic is threaded down the
  search instead of recomputed at every node.
- **Phase 2** solves inside H with quarter turns of U/D and half turns of
  the rest, pruned by (corner permutation, slice permutation) and
  (edge permutation, slice permutation).
- **Six views, uneven budgets.** The search runs against three axes — U/D, F/B and R/L as
  "up", by relabelling the cube's facelets through a whole-cube rotation —
  and the same three of the cube's inverse (a solution of the inverse,
  inverted, solves the cube). Each view is searched only for something
  shorter than the best so far, so later views cost less. The best of the
  six is the answer. The node budget is uneven across views (1.5M, 1.5M,
  750k, 6M, 750k, 750k): the inverse-identity view gets the most because
  the deepest phase-1 leaves live there. Phase 2 only tries total
  lengths up to 20 moves — deeper phase-2 searches only ever produced
  21–22-move answers that a higher phase-1 level then beat.

## Practice score

On the kit's practice set (scrambles of 16–18 moves, par 14–16), this
scores **793,368** against the house baseline two-phase 1.0.0's
**564,967** — solutions of 16, 17, 16, 15, 17, 16, 19, 19, 20, 17 moves,
all verified to solve their cubes (official `grade-local`, process
driver: answered 10/10, passed, L1 regrade reproduced byte for byte).
A set of ten takes about 50 seconds here, against the 60-second wall.
Rank-50 on the live practice leaderboard is 835,615, so this entry is
still ~42k below the prize zone — entered at the owner's choice as a
free lottery ticket, not as a prize bet.

## Files

- `solver.mjs` — the cube model, the coordinates and tables, the search,
  the rotations and the inverse. `main.ts` — the driver. `LICENSE` — MIT.

## License

MIT — see `LICENSE`.

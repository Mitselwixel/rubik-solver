// A Rubik's Cube solver for make.fun's rubiks-cube-solver-01: reads every
// instance of a set from /input/<id>/cube.txt and writes its answer to
// /output/<id>/solution.txt. Node 22, standard library only, no network.
//
// The solver (solver.mjs) is a from-scratch two-phase solver: it takes the
// best answer over six views of the cube — the three axes (U/D, F/B, R/L as
// "up") of the cube and the same three of its inverse — each searched with
// a fixed node budget. Deterministic: the search counts nodes, never the
// wall clock, so two runs on the same set give byte-identical answers.
// Outside the grader, MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR stand in
// for /input and /output:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName, solveBest } from './solver.mjs';

// Nodes per view (six views per cube: three axes, direct and inverse).
// Calibrated on the practice set: solver.mjs now orders the root frame's
// children by h ascending (low-h first-move subtrees yield more phase-1
// leaves per node) and counts only unpruned nodes toward the budget, so
// 1.5M/view scores 775,553 in ~41 s for a set of ten on this machine,
// against the 60-second wall (1M loses the i004 15-move solution, 2M
// scores the same in ~54 s). Rank-50 on the live practice leaderboard
// is 835,615, so this entry is still ~60k below the prize zone -- see
// BUILD_LOG; do not submit as a prize bet.
const NODES_PER_VIEW = 1_500_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solveBest(cube, { maxLength: 22, nodes: NODES_PER_VIEW });
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}

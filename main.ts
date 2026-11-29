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
// Calibrated on the practice set: about 41 seconds for a set of ten on
// this machine, against the 60-second wall, and a practice score of
// 734,101 against the house baseline's 564,967. (10M scored 728,407 in
// ~28 s; 15M buys one more move on i002, 19 -> 18. 12 views x 5M scored
// worse, 715,552; a window-replacement polisher saved 0 moves, so the
// solutions are locally optimal up to length-6 windows. Rank-50 on the
// live practice leaderboard is 835,615, so this entry is still ~101k
// below the prize zone -- see BUILD_LOG; do not submit as a prize bet.)
const NODES_PER_VIEW = 15_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solveBest(cube, { maxLength: 22, nodes: NODES_PER_VIEW });
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}

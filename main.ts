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

// Nodes per view, in solveBest's view order: three axes direct (identity,
// F-as-up, L-as-up), then the same three of the inverse. Calibrated on the
// practice set (see BUILD_LOG): the inverse-identity view gets 6M because
// i006's 16-move solution lives ~5.6M nodes deep in its d1 = 13 level
// there, while the other views' practice wins were all found well inside
// 1.5M / 750k. Phase 2 tries only total lengths <= 20 (solver.mjs).
// Practice score 793,368 in ~45 s for a set of ten on this machine,
// against the 60-second wall.
const NODES_PER_VIEW = [1_500_000, 1_500_000, 750_000, 6_000_000, 750_000, 750_000];

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solveBest(cube, { maxLength: 22, nodes: NODES_PER_VIEW });
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}

// Emberclash of cubes: a two-phase Rubik's Cube solver, written from scratch
// for make.fun's rubiks-cube-solver-01. Herbert Kociemba's two-phase
// algorithm (the published method: phase 1 reaches the subgroup H where all
// cubies are oriented and the middle-slice edges sit in the slice, phase 2
// solves inside H with quarter turns of U/D and half turns of the rest).
// Nothing here is copied from the house baseline or any other solver: the
// coordinates, the move and pruning tables and the search are my own
// implementation of the published algorithm, built and checked below.
//
// Deterministic: the search counts nodes, never the wall clock, so two runs
// on the same set give byte-identical answers.

export const FACES = 'URFDLB';

// The six face turns as cubie permutations and orientation changes.
// Corners URF UFL ULB UBR DFR DLF DBL DRB (0..7), edges UR UF UL UB DR DF DL
// DB FR FL BL BR (0..11). cp/to and ep/to are "which cubie moves to this
// position", co/eo the orientation delta at that position.
const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** A cube in cubie form. */
export class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone() { return new Cube(this); }
  turn(m) {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) {
      const cp = new Array(8); const co = new Array(8);
      const ep = new Array(12); const eo = new Array(12);
      for (let to = 0; to < 8; to++) { const from = face.cp[to]; cp[to] = this.cp[from]; co[to] = (this.co[from] + face.co[to]) % 3; }
      for (let to = 0; to < 12; to++) { const from = face.ep[to]; ep[to] = this.ep[from]; eo[to] = (this.eo[from] + face.eo[to]) % 2; }
      this.cp = cp; this.co = co; this.ep = ep; this.eo = eo;
    }
    return this;
  }
  apply(moves) { for (const m of moves) this.turn(m); return this; }
  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
}

// ---------------------------------------------------------------- facelets

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

Cube.prototype.toFacelets = function () {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
  return out.join('');
};

Cube.fromFacelets = function (s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = new Cube();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j; c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]]; const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j; c.eo[i] = o;
  }
  if (c.toFacelets() !== s) return null;
  return c;
};

// ---------------------------------------------------------------- coordinates

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const CNK = (() => {
  const t = Array.from({ length: 13 }, () => new Array(13).fill(0));
  for (let n = 0; n <= 12; n++) { t[n][0] = t[n][n] = 1; for (let k = 1; k < n; k++) t[n][k] = t[n - 1][k - 1] + t[n - 1][k]; }
  return t;
})();

/** Corner orientation index 0..2186: co[0..6] in base 3. */
export function twistIdx(co) { let v = 0; for (let i = 0; i < 7; i++) v = 3 * v + co[i]; return v; }
export function twistSet(co, v) {
  let parity = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; parity += co[i]; v = (v / 3) | 0; }
  co[7] = (3 - (parity % 3)) % 3;
}
/** Edge orientation index 0..2047: eo[0..10] in base 2. */
export function flipIdx(eo) { let v = 0; for (let i = 0; i < 11; i++) v = 2 * v + eo[i]; return v; }
export function flipSet(eo, v) {
  let parity = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v % 2; parity += eo[i]; v = (v / 2) | 0; }
  eo[11] = parity % 2;
}
/**
 * Slice index 0..494: which 4 of the 12 edge positions hold a slice edge
 * (FR FL BL BR, edges 8..11). Colex rank of the REVERSED positions
 * (11 - p), so the solved slice — edges at positions 8, 9, 10, 11,
 * reversed to 3, 2, 1, 0 — has rank 0. (A plain colex rank would put the
 * solved slice at 494, and every table built from it would measure its
 * distance from the wrong state.)
 */
export function sliceIdx(ep) {
  const rev = [];
  for (let pos = 0; pos < 12; pos++) if (ep[pos] >= 8) rev.push(11 - pos);
  rev.sort((a, b) => a - b);
  let v = 0;
  for (let j = 0; j < 4; j++) v += CNK[rev[j]][j + 1];
  return v;
}
export function sliceSet(ep, v) {
  // Unrank the reversed positions, then map them back to real positions.
  const q = [];
  let rem = v;
  for (let k = 3; k >= 0; k--) {
    let p = k;
    while (CNK[p + 1][k + 1] <= rem) p++;
    q.push(p); rem -= CNK[p][k + 1];
  }
  const pos = q.map((x) => 11 - x).sort((a, b) => a - b);
  const isSlice = new Array(12).fill(false);
  for (const p of pos) isSlice[p] = true;
  let a = 0; let b = 8;
  for (let i = 0; i < 12; i++) ep[i] = isSlice[i] ? b++ : a++;
}
/** Permutation index (Lehmer code) of perm[0..n) over 0..n-1. */
export function permIdx(perm) {
  const n = perm.length;
  let v = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (perm[j] < perm[i]) smaller++;
    v += smaller * FACT[n - 1 - i];
  }
  return v;
}
export function permSet(perm, v) {
  const n = perm.length;
  const avail = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const k = (v / f) | 0;
    v -= k * f;
    perm[i] = avail.splice(k, 1)[0];
  }
}

// ---------------------------------------------------------------- tables

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495;
const N_CP = 40320, N_EP = 40320, N_SP = 24;

/** Phase 2 moves: U U2 U' R2 F2 D D2 D' L2 B2 (move numbers). */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IS_P2 = new Uint8Array(18);
for (const m of MOVES2) IS_P2[m] = 1;

const T = { ready: false };

function buildMoveTable(size, setCoord, getCoord, moves) {
  const table = new Uint16Array(size * moves.length);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    setCoord(cube, i);
    for (let k = 0; k < moves.length; k++) {
      const before = cube.clone();
      cube.turn(moves[k]);
      table[i * moves.length + k] = getCoord(cube);
      cube.cp = before.cp; cube.co = before.co; cube.ep = before.ep; cube.eo = before.eo;
    }
  }
  return table;
}

function bfs(size, moves, next, table) {
  table.fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0; let tail = 0;
  queue[tail++] = 0;
  let done = 1;
  while (head < tail) {
    const idx = queue[head++];
    const d = table[idx];
    for (let k = 0; k < moves.length; k++) {
      const nb = next(idx, k);
      if (table[nb] === 255) {
        table[nb] = d + 1;
        queue[tail++] = nb;
        if (++done === size) return table;
      }
    }
  }
  return table;
}

export const PROF = { initMs: 0, p1nodes: 0, p2nodes: 0, sp2calls: 0, sp2ms: 0, p1ms: 0 };
export function initTables() {
  if (T.ready) return T;
  const _t0 = Date.now();
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  // Phase-1 move tables (all 18 moves).
  T.twist = buildMoveTable(N_TWIST, (c, i) => twistSet(c.co, i), (c) => twistIdx(c.co), all18);
  T.flip = buildMoveTable(N_FLIP, (c, i) => flipSet(c.eo, i), (c) => flipIdx(c.eo), all18);
  T.slice = buildMoveTable(N_SLICE, (c, i) => sliceSet(c.ep, i), (c) => sliceIdx(c.ep), all18);
  // Phase-2 move tables (the 10 moves of H only).
  T.cp = buildMoveTable(N_CP, (c, i) => permSet(c.cp, i), (c) => permIdx(c.cp), MOVES2);
  T.ep = buildMoveTable(N_EP, (c, i) => { const p = c.ep.slice(0, 8); permSet(p, i); for (let j = 0; j < 8; j++) c.ep[j] = p[j]; }, (c) => permIdx(c.ep.slice(0, 8)), MOVES2);
  T.sp = buildMoveTable(N_SP, (c, i) => { const p = [0, 1, 2, 3]; permSet(p, i); for (let j = 0; j < 4; j++) c.ep[8 + j] = p[j] + 8; }, (c) => permIdx(c.ep.slice(8).map((e) => e - 8)), MOVES2);
  // Phase-1 pruning tables: (twist, slice) and (flip, slice).
  T.p1t = new Uint8Array(N_TWIST * N_SLICE);
  bfs(N_TWIST * N_SLICE, all18, (idx, k) => {
    const t = (idx / N_SLICE) | 0; const s = idx % N_SLICE;
    return T.twist[t * 18 + all18[k]] * N_SLICE + T.slice[s * 18 + all18[k]];
  }, T.p1t);
  T.p1f = new Uint8Array(N_FLIP * N_SLICE);
  bfs(N_FLIP * N_SLICE, all18, (idx, k) => {
    const f = (idx / N_SLICE) | 0; const s = idx % N_SLICE;
    return T.flip[f * 18 + all18[k]] * N_SLICE + T.slice[s * 18 + all18[k]];
  }, T.p1f);
  // Phase-2 pruning tables: (corner perm, slice perm) and (edge perm, slice perm).
  T.p2c = new Uint8Array(N_CP * N_SP);
  bfs(N_CP * N_SP, MOVES2, (idx, k) => {
    const c = (idx / N_SP) | 0; const s = idx % N_SP;
    return T.cp[c * 10 + k] * N_SP + T.sp[s * 10 + k];
  }, T.p2c);
  T.p2e = new Uint8Array(N_EP * N_SP);
  bfs(N_EP * N_SP, MOVES2, (idx, k) => {
    const e = (idx / N_SP) | 0; const s = idx % N_SP;
    return T.ep[e * 10 + k] * N_SP + T.sp[s * 10 + k];
  }, T.p2e);
  // Phase-1 pruning table (twist, flip): bounds the joint orientation
  // distance, which the slice-paired tables can under-estimate.
  const N_TF = N_TWIST * N_FLIP;
  T.p1tf = new Uint8Array(N_TF);
  T.p1tf.fill(255);
  T.p1tf[0] = 0;
  {
    const q = new Int32Array(N_TF);
    let head = 0, tail = 0;
    q[tail++] = 0;
    let done = 1;
    while (head < tail) {
      const idx = q[head++];
      const d = T.p1tf[idx];
      const t = (idx / N_FLIP) | 0, f = idx % N_FLIP;
      const tb = t * 18, fb = f * 18;
      for (let k = 0; k < 18; k++) {
        const nb = T.twist[tb + k] * N_FLIP + T.flip[fb + k];
        if (T.p1tf[nb] === 255) {
          T.p1tf[nb] = d + 1;
          q[tail++] = nb;
          if (++done === N_TF) break;
        }
      }
      if (done === N_TF) break;
    }
    PROF.tfStates = done;
  }
  T.ready = true;
  PROF.initMs = Date.now() - _t0;
  return T;
}

/** Tables, for the driver/tests. */
export function tables() { return T; }

// ---------------------------------------------------------------- whole-cube rotations (multi-axis)
//
// Solving the same cube with a different face as "up" runs the two-phase
// search against a different subgroup H, and the shortest of the three
// answers is often a move shorter than any one axis finds alone. A rotation
// is a relabelling of the facelet string: the facelet that moves to a new
// position keeps its colour, and the colour is relabelled to the face its
// centre now sits on. A move of the rotated cube's face F is a move of the
// original cube's face R^-1(F), same power.
//
// Coordinates: x right, y up, z out of the front face. A facelet's position
// (face, row, col) maps to (x, y, z) as below, read row by row as the face
// is seen from outside with U up (F at the bottom of U, at the top of D).

const NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]; // U R F D L B
const ROT = {
  identity: { fwd: (v) => v, inv: (v) => v },
  x90: { fwd: ([x, y, z]) => [x, z, -y], inv: ([x, y, z]) => [x, -z, y] }, // F becomes the new U
  z90: { fwd: ([x, y, z]) => [y, -x, z], inv: ([x, y, z]) => [-y, x, z] }, // L becomes the new U
};
function faceFromNormal([x, y, z]) {
  if (y === 1) return 0; if (x === 1) return 1; if (z === 1) return 2;
  if (y === -1) return 3; if (x === -1) return 4; if (z === -1) return 5;
  throw new Error('bad normal');
}
function faceletPos(face, r, c) {
  switch (face) {
    case 0: return [-1 + c, 1, -1 + r];
    case 1: return [1, 1 - r, 1 - c];
    case 2: return [-1 + c, 1 - r, 1];
    case 3: return [-1 + c, -1, 1 - r];
    case 4: return [-1, 1 - r, -1 + c];
    default: return [1 - c, 1 - r, -1];
  }
}
function faceletRC(face, x, y, z) {
  switch (face) {
    case 0: return [z + 1, x + 1];
    case 1: return [1 - y, 1 - z];
    case 2: return [1 - y, x + 1];
    case 3: return [1 - z, x + 1];
    case 4: return [1 - y, z + 1];
    default: return [1 - y, 1 - x];
  }
}
export function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let f2 = 0; f2 < 6; f2++) {
    for (let r2 = 0; r2 < 3; r2++) for (let c2 = 0; c2 < 3; c2++) {
      const q = f2 * 9 + r2 * 3 + c2;
      const qpos = faceletPos(f2, r2, c2);
      const ppos = rot.inv(qpos);
      const oldFace = faceFromNormal(rot.inv(NORMAL[f2]));
      const [r, c] = faceletRC(oldFace, ppos[0], ppos[1], ppos[2]);
      const oldLetter = s[oldFace * 9 + r * 3 + c];
      const newFace = faceFromNormal(rot.fwd(NORMAL[FACES.indexOf(oldLetter)]));
      out[q] = FACES[newFace];
    }
  }
  return out.join('');
}
function mapMoveBack(m, rot) {
  const face = (m / 3) | 0;
  const origFace = faceFromNormal(rot.inv(NORMAL[face]));
  return origFace * 3 + (m % 3);
}

/** The inverse cube: solving it and inverting the answer solves this cube. */
export function invertCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    const j = c.cp[i];
    inv.cp[j] = i;
    inv.co[j] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const j = c.ep[i];
    inv.ep[j] = i;
    inv.eo[j] = c.eo[i];
  }
  return inv;
}
export function invertMoves(moves) {
  // Reverse the order and invert each move (a quarter turn becomes its
  // counter-quarter, a half turn stays a half turn).
  return moves.slice().reverse().map((m) => {
    const face = (m / 3) | 0; const p = m % 3;
    return face * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}

/**
 * The best solution over six views of the cube: the three axes (U/D, F/B,
 * R/L as "up") of the cube itself, and the same three of its inverse (a
 * solution of the inverse, inverted, solves the cube, and the two-phase
 * search can find a shorter one there). Each view is searched with its own
 * node budget — `nodes` is one budget for all six views, or an array of six
 * (direct identity, F-as-up, L-as-up, then the same three of the inverse) —
 * and only for something shorter than the best so far, so later views
 * cost less. Returns {moves} (null when nothing fits maxLength).
 */
export function solveBest(cube, { maxLength = 22, nodes = Infinity } = {}) {
  initTables();
  const axes = [ROT.identity, ROT.x90, ROT.z90];
  const budgets = Array.isArray(nodes) ? nodes : [nodes, nodes, nodes, nodes, nodes, nodes];
  let best = null;
  let bestLen = maxLength + 1;
  const consider = (moves, mapBack) => {
    if (moves !== null && moves.length < bestLen) {
      best = mapBack ? moves.map(mapBack) : moves;
      bestLen = moves.length;
    }
  };
  for (let ai = 0; ai < axes.length; ai++) {
    const rot = axes[ai];
    const s = rot === ROT.identity ? cube.toFacelets() : rotateFacelets(cube.toFacelets(), rot);
    const rc = Cube.fromFacelets(s);
    if (rc === null) continue;
    const { moves } = solve(rc, { maxLength: bestLen - 1, nodes: budgets[ai] });
    consider(moves, rot === ROT.identity ? null : (m) => mapMoveBack(m, rot));
  }
  const inv = invertCube(cube);
  for (let ai = 0; ai < axes.length; ai++) {
    const rot = axes[ai];
    const s = rot === ROT.identity ? inv.toFacelets() : rotateFacelets(inv.toFacelets(), rot);
    const rc = Cube.fromFacelets(s);
    if (rc === null) continue;
    const { moves } = solve(rc, { maxLength: bestLen - 1, nodes: budgets[3 + ai] });
    if (moves !== null && moves.length < bestLen) {
      const mapped = rot === ROT.identity ? moves : moves.map((m) => mapMoveBack(m, rot));
      best = invertMoves(mapped);
      bestLen = moves.length;
    }
  }
  return { moves: best };
}

// ---------------------------------------------------------------- search

// Allowed next faces after `last` (6 = none): no face twice running, and an
// opposite face only in the order U before D, R before L, F before B, so
// commuting pairs are tried once.
const NEXT = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return out;
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  // Indices k into MOVES2 (0..9), not the move numbers: the phase-2 move
  // tables are indexed by k, and the move itself is MOVES2[k].
  MOVES2.map((m, k) => k).filter((k) => last === 6 || (((MOVES2[k] / 3) | 0) !== last && ((MOVES2[k] / 3) | 0) !== last - 3)));

const h1 = (t, f, s) => Math.max(T.p1t[t * N_SLICE + s], T.p1f[f * N_SLICE + s], T.p1tf[t * N_FLIP + f]);
const h2 = (c, e, s) => Math.max(T.p2c[c * N_SP + s], T.p2e[e * N_SP + s]);

/**
 * The shortest solution of `cube` found within `nodes` search nodes.
 * maxLength caps the length looked for (22 by default: the baseline's cap,
 * so anything found is at most its length). Returns {moves, nodes}.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity } = {}) {
  initTables();
  const t0 = twistIdx(cube.co), f0 = flipIdx(cube.eo), s0 = sliceIdx(cube.ep);
  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;
  let p1n = 0;
  const work = new Cube();

  function phase2(depth, d1, togo, cp, ep, sp, last) {
    PROF.p2nodes++;
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return h2(cp, ep, sp) === 0;
    if (h2(cp, ep, sp) > togo) return false;
    for (const mk of NEXT2[last]) {
      const m = MOVES2[mk];
      path[d1 + depth] = m;
      if (phase2(depth + 1, d1, togo - 1, T.cp[cp * 10 + mk], T.ep[ep * 10 + mk], T.sp[sp * 10 + mk], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    const _s0 = Date.now();
    PROF.sp2calls++;
    work.cp = cube.cp.slice(); work.co = cube.co.slice(); work.ep = cube.ep.slice(); work.eo = cube.eo.slice();
    for (let i = 0; i < d1; i++) work.turn(path[i]);
    const cp = permIdx(work.cp);
    const ep = permIdx(work.ep.slice(0, 8));
    const sp = permIdx(work.ep.slice(8).map((e) => e - 8));
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = h2(cp, ep, sp);
    // Only try total lengths up to 20: phase-2 searches at d2 = 10-14 in
    // low phase-1 levels only ever produced 21-22-move answers that a
    // higher phase-1 level then beat, while burning the node budget that
    // should reach the deep phase-1 leaves (a 19 needs d1 = 13, d2 = 6).
    // Cap 19 was measured to lose i009's only answer (20 moves), so 20 is
    // the tightest safe cap; every practice best has total <= 20.
    for (let d2 = d2min; d1 + d2 < bestLen && d1 + d2 <= 20; d2++) {
      if (phase2(0, d1, d2, cp, ep, sp, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) { PROF.sp2ms += Date.now() - _s0; return; }
    }
    PROF.sp2ms += Date.now() - _s0;
  }

  // Iterative phase-1 DFS with an explicit stack: identical search order
  // and node counting to the recursive version, without a function call
  // per node. Frame fields live in parallel typed arrays (depth <= 63).
  const stT = new Int32Array(64), stF = new Int32Array(64), stS = new Int32Array(64);
  const stLast = new Int32Array(64), stH = new Int32Array(64), stTogo = new Int32Array(64);
  const stI = new Int32Array(64), stDepth = new Int32Array(64);
  // Root frame's children, sorted by h ascending (counting sort, stable in
  // NEXT order within equal h): low-h first-move subtrees yield more
  // phase-1 leaves per node, so the budget reaches more leaves.
  const rChM = new Int32Array(18), rChT = new Int32Array(18), rChF = new Int32Array(18);
  const rChS = new Int32Array(18), rChH = new Int32Array(18);
  let rChN = 0, rChI = 0;
  function phase1(d1) {
    let sp = 0;
    stT[0] = t0; stF[0] = f0; stS[0] = s0; stLast[0] = 6;
    const h0 = h1(t0, f0, s0);
    stH[0] = h0; stTogo[0] = d1; stI[0] = 0; stDepth[0] = 0;
    p1n++;
    if (++spent > nodes) { stop = true; return; }
    // Expand the root's children once, sorted by h ascending.
    rChN = 0; rChI = 0;
    if (d1 > 0 && h0 <= d1) {
      const tb = t0 * 18, fb = f0 * 18, sb = s0 * 18, ntogo = d1 - 1;
      const moves = NEXT[6];
      const cnt = new Int32Array(24);
      const tmpM = new Int32Array(18), tmpT = new Int32Array(18), tmpF = new Int32Array(18), tmpS = new Int32Array(18), tmpH = new Int32Array(18);
      let n = 0;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const nt = T.twist[tb + m], nf = T.flip[fb + m], ns = T.slice[sb + m];
        const a = T.p1t[nt * 495 + ns];
        if (a > ntogo) continue;
        const b = T.p1f[nf * 495 + ns];
        const ab = a > b ? a : b;
        if (ab > ntogo) continue;
        const c = T.p1tf[nt * 2048 + nf];
        const hh = ab > c ? ab : c;
        if (hh > ntogo) continue;
        tmpM[n] = m; tmpT[n] = nt; tmpF[n] = nf; tmpS[n] = ns; tmpH[n] = hh;
        cnt[hh]++;
        n++;
      }
      let off = 0;
      const start = new Int32Array(24);
      for (let hh = 0; hh < 24; hh++) { start[hh] = off; off += cnt[hh]; }
      const cur = start.slice();
      for (let k = 0; k < n; k++) {
        const p = cur[tmpH[k]]++;
        rChM[p] = tmpM[k]; rChT[p] = tmpT[k]; rChF[p] = tmpF[k]; rChS[p] = tmpS[k]; rChH[p] = tmpH[k];
      }
      rChN = n;
    }
    while (sp >= 0) {
      const depth = stDepth[sp], togo = stTogo[sp];
      const t = stT[sp], f = stF[sp], s = stS[sp], last = stLast[sp], h = stH[sp];
      if (togo === 0) {
        if (h === 0 && (depth === 0 || !IS_P2[path[depth - 1]])) startPhase2(depth);
        sp--;
        if (stop) return;
        continue;
      }
      if (h > togo) { sp--; continue; }
      if (sp === 0) {
        // Root frame: push its children in pre-sorted (low-h first) order.
        if (rChI < rChN) {
          const k = rChI++;
          path[0] = rChM[k];
          sp++;
          stT[sp] = rChT[k]; stF[sp] = rChF[k]; stS[sp] = rChS[k]; stLast[sp] = (rChM[k] / 3) | 0;
          stH[sp] = rChH[k]; stTogo[sp] = togo - 1; stI[sp] = 0; stDepth[sp] = 1;
          p1n++;
          if (++spent > nodes) { stop = true; return; }
        } else {
          sp--;
          if (stop) return;
        }
        continue;
      }
      const tb = t * 18, fb = f * 18, sb = s * 18;
      const ntogo = togo - 1;
      const moves = NEXT[last];
      let i = stI[sp];
      let pushed = false;
      while (i < moves.length) {
        const m = moves[i++];
        const nt = T.twist[tb + m], nf = T.flip[fb + m], ns = T.slice[sb + m];
        const a = T.p1t[nt * 495 + ns];
        if (a > ntogo) continue;
        const b = T.p1f[nf * 495 + ns];
        const ab = a > b ? a : b;
        if (ab > ntogo) continue;
        const c = T.p1tf[nt * 2048 + nf];
        const hh = ab > c ? ab : c;
        if (hh > ntogo) continue;
        stI[sp] = i;
        path[depth] = m;
        sp++;
        stT[sp] = nt; stF[sp] = nf; stS[sp] = ns; stLast[sp] = (m / 3) | 0;
        stH[sp] = hh; stTogo[sp] = ntogo; stI[sp] = 0; stDepth[sp] = depth + 1;
        p1n++;
        if (++spent > nodes) { stop = true; return; }
        pushed = true;
        break;
      }
      if (!pushed) { sp--; if (stop) return; }
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(d1);
  PROF.p1nodes += p1n;
  return { moves: best, nodes: Math.min(spent, nodes) };
}

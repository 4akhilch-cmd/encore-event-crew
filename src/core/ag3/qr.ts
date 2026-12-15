/**
 * @module core/ag3/qr
 * F10 — Pure TypeScript QR Code Model 2 encoder (Byte mode, ECC Level M,
 * versions 1–14, automatic lowest-penalty mask selection). Zero external
 * dependencies; outputs a boolean module matrix ready for inline SVG rendering.
 */
import {
  computeFormatBitsM,
  computeRsEcc,
  computeVersionBits,
  maskBit,
  QR_M_SPECS,
  type QrVersionSpec,
} from './qr-tables';

/** Encoded QR code matrix (true = dark module). */
export interface QrMatrix {
  readonly version: number;
  readonly size: number;
  readonly mask: number;
  readonly modules: readonly (readonly boolean[])[];
}

const BYTE_MODE_BITS = 0b0100;
const PAD_BYTE_A = 0xec;
const PAD_BYTE_B = 0x11;
const MIN_VERSION_FOR_16BIT_LEN = 10;
const MIN_VERSION_FOR_INFO = 7;
const MASK_COUNT = 8;

function pushBits(bits: number[], value: number, count: number): void {
  for (let i = count - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function selectSpec(byteLen: number): QrVersionSpec {
  for (const spec of QR_M_SPECS) {
    const overheadBytes = spec.version >= MIN_VERSION_FOR_16BIT_LEN ? 3 : 2;
    if (byteLen + overheadBytes <= spec.dataCodewords) return spec;
  }
  throw new RangeError(`QR input too long (${String(byteLen)} bytes)`);
}

function encodeDataCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  pushBits(bits, BYTE_MODE_BITS, 4);
  pushBits(bits, bytes.length, spec.version >= MIN_VERSION_FOR_16BIT_LEN ? 16 : 8);
  for (const b of bytes) pushBits(bits, b, 8);
  const totalBits = spec.dataCodewords * 8;
  const term = Math.min(4, totalBits - bits.length);
  pushBits(bits, 0, term);
  while (bits.length % 8 !== 0) bits.push(0);
  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | Number(bits[i + j]);
    codewords.push(byte);
  }
  let toggle = true;
  while (codewords.length < spec.dataCodewords) {
    codewords.push(toggle ? PAD_BYTE_A : PAD_BYTE_B);
    toggle = !toggle;
  }
  return codewords;
}

function interleaveBlocks(codewords: readonly number[], spec: QrVersionSpec): number[] {
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  const pushGroup = (count: number, size: number): void => {
    for (let b = 0; b < count; b += 1) {
      const slice = codewords.slice(offset, offset + size);
      offset += size;
      dataBlocks.push(slice);
      ecBlocks.push(computeRsEcc(slice, spec.ecPerBlock));
    }
  };
  pushGroup(spec.g1Blocks, spec.g1Data);
  pushGroup(spec.g2Blocks, spec.g2Data);
  const out: number[] = [];
  const maxData = Math.max(spec.g1Data, spec.g2Data);
  for (let i = 0; i < maxData; i += 1) {
    for (const blk of dataBlocks) {
      const val = blk[i];
      if (val !== undefined) out.push(val);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const blk of ecBlocks) {
      const val = blk[i];
      if (val !== undefined) out.push(val);
    }
  }
  return out;
}

function setFunc(
  grid: boolean[][],
  isFunc: boolean[][],
  row: number,
  col: number,
  dark: boolean,
): void {
  const gRow = grid[row];
  const fRow = isFunc[row];
  if (!gRow || !fRow || col < 0 || col >= gRow.length) return;
  gRow[col] = dark;
  fRow[col] = true;
}

function drawFinder(grid: boolean[][], isFunc: boolean[][], top: number, left: number): void {
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const dist = Math.max(Math.abs(dy - 3), Math.abs(dx - 3));
      const dark = dist !== 2 && dist !== 4;
      setFunc(grid, isFunc, top + dy, left + dx, dark);
    }
  }
}

function drawAlignments(grid: boolean[][], isFunc: boolean[][], align: readonly number[]): void {
  for (const r of align) {
    for (const c of align) {
      if (isFunc[r]?.[c]) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunc(grid, isFunc, r + dy, c + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1);
        }
      }
    }
  }
}

function drawVersionInfo(grid: boolean[][], isFunc: boolean[][], version: number): void {
  if (version < MIN_VERSION_FOR_INFO) return;
  const size = grid.length;
  const bits = computeVersionBits(version);
  for (let i = 0; i < 18; i += 1) {
    const dark = ((bits >>> i) & 1) !== 0;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFunc(grid, isFunc, a, b, dark);
    setFunc(grid, isFunc, b, a, dark);
  }
}

function drawFormatBits(grid: boolean[][], isFunc: boolean[][], mask: number): void {
  const size = grid.length;
  const bits = computeFormatBitsM(mask);
  for (let i = 0; i <= 5; i += 1) setFunc(grid, isFunc, 8, i, ((bits >>> (14 - i)) & 1) !== 0);
  setFunc(grid, isFunc, 8, 7, ((bits >>> 8) & 1) !== 0);
  setFunc(grid, isFunc, 8, 8, ((bits >>> 7) & 1) !== 0);
  setFunc(grid, isFunc, 7, 8, ((bits >>> 6) & 1) !== 0);
  for (let i = 0; i <= 5; i += 1) setFunc(grid, isFunc, 5 - i, 8, ((bits >>> (5 - i)) & 1) !== 0);
  for (let i = 0; i < 7; i += 1)
    setFunc(grid, isFunc, size - 1 - i, 8, ((bits >>> (14 - i)) & 1) !== 0);
  for (let i = 0; i < 8; i += 1)
    setFunc(grid, isFunc, 8, size - 8 + i, ((bits >>> (7 - i)) & 1) !== 0);
}

function initFunctionGrid(spec: QrVersionSpec): {
  readonly grid: boolean[][];
  readonly isFunc: boolean[][];
} {
  const size = 17 + 4 * spec.version;
  const grid = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  drawFinder(grid, isFunc, 0, 0);
  drawFinder(grid, isFunc, 0, size - 7);
  drawFinder(grid, isFunc, size - 7, 0);
  for (let i = 8; i < size - 8; i += 1) {
    setFunc(grid, isFunc, 6, i, i % 2 === 0);
    setFunc(grid, isFunc, i, 6, i % 2 === 0);
  }
  drawAlignments(grid, isFunc, spec.align);
  setFunc(grid, isFunc, size - 8, 8, true);
  drawFormatBits(grid, isFunc, 0);
  drawVersionInfo(grid, isFunc, spec.version);
  return { grid, isFunc };
}

function placeDataBits(
  grid: boolean[][],
  isFunc: readonly (readonly boolean[])[],
  codewords: readonly number[],
  mask: number,
): void {
  const size = grid.length;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const col = right - dx;
        if (isFunc[row]?.[col]) continue;
        const bit =
          bitIdx < totalBits
            ? ((Number(codewords[bitIdx >>> 3]) >>> (7 - (bitIdx & 7))) & 1) !== 0
            : false;
        bitIdx += 1;
        const gRow = grid[row];
        if (gRow) gRow[col] = bit !== maskBit(mask, row, col);
      }
    }
    upward = !upward;
  }
}

function scoreMatrix(grid: readonly (readonly boolean[])[]): number {
  const size = grid.length;
  let penalty = 0;
  let dark = 0;
  for (let r = 0; r < size; r += 1) {
    let run = 1;
    for (let c = 0; c < size; c += 1) {
      const cur = Boolean(grid[r]?.[c]);
      if (cur) dark += 1;
      if (c > 0 && cur === grid[r]?.[c - 1]) {
        run += 1;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }
  const balance = Math.abs(Math.round((dark * 100) / (size * size)) - 50);
  return penalty + balance * 2;
}

/**
 * Encodes UTF-8 text into a QR Code Model 2 boolean matrix (ECC Level M).
 *
 * @param text - Text or URL to encode (up to 362 UTF-8 bytes).
 * @returns Encoded QR matrix with version, size, chosen mask, and modules.
 */
export function encodeQr(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = selectSpec(bytes.length);
  const codewords = interleaveBlocks(encodeDataCodewords(bytes, spec), spec);
  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestGrid: boolean[][] = [];
  for (let mask = 0; mask < MASK_COUNT; mask += 1) {
    const { grid, isFunc } = initFunctionGrid(spec);
    placeDataBits(grid, isFunc, codewords, mask);
    drawFormatBits(grid, isFunc, mask);
    const score = scoreMatrix(grid);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestGrid = grid;
    }
  }
  return { version: spec.version, size: bestGrid.length, mask: bestMask, modules: bestGrid };
}

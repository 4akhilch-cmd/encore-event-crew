/**
 * @module core/ag3/qr-tables
 * ISO/IEC 18004 QR Code Model 2 tables (ECC Level M, versions 1–14) and
 * GF(256) Reed-Solomon polynomial math for {@link module:core/ag3/qr}.
 */

/** Version metadata for ECC Level M. */
export interface QrVersionSpec {
  readonly version: number;
  readonly dataCodewords: number;
  readonly ecPerBlock: number;
  readonly g1Blocks: number;
  readonly g1Data: number;
  readonly g2Blocks: number;
  readonly g2Data: number;
  readonly align: readonly number[];
}

/** ISO 18004 ECC Level M specs for versions 1 through 14 (up to 362 UTF-8 bytes). */
export const QR_M_SPECS: readonly QrVersionSpec[] = [
  {
    version: 1,
    dataCodewords: 16,
    ecPerBlock: 10,
    g1Blocks: 1,
    g1Data: 16,
    g2Blocks: 0,
    g2Data: 0,
    align: [],
  },
  {
    version: 2,
    dataCodewords: 28,
    ecPerBlock: 16,
    g1Blocks: 1,
    g1Data: 28,
    g2Blocks: 0,
    g2Data: 0,
    align: [6, 18],
  },
  {
    version: 3,
    dataCodewords: 44,
    ecPerBlock: 26,
    g1Blocks: 1,
    g1Data: 44,
    g2Blocks: 0,
    g2Data: 0,
    align: [6, 22],
  },
  {
    version: 4,
    dataCodewords: 64,
    ecPerBlock: 18,
    g1Blocks: 2,
    g1Data: 32,
    g2Blocks: 0,
    g2Data: 0,
    align: [6, 26],
  },
  {
    version: 5,
    dataCodewords: 86,
    ecPerBlock: 24,
    g1Blocks: 2,
    g1Data: 43,
    g2Blocks: 0,
    g2Data: 0,
    align: [6, 30],
  },
  {
    version: 6,
    dataCodewords: 108,
    ecPerBlock: 16,
    g1Blocks: 4,
    g1Data: 27,
    g2Blocks: 0,
    g2Data: 0,
    align: [6, 34],
  },
  {
    version: 7,
    dataCodewords: 124,
    ecPerBlock: 18,
    g1Blocks: 4,
    g1Data: 31,
    g2Blocks: 0,
    g2Data: 0,
    align: [6, 22, 38],
  },
  {
    version: 8,
    dataCodewords: 154,
    ecPerBlock: 22,
    g1Blocks: 2,
    g1Data: 38,
    g2Blocks: 2,
    g2Data: 39,
    align: [6, 24, 42],
  },
  {
    version: 9,
    dataCodewords: 182,
    ecPerBlock: 22,
    g1Blocks: 3,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    align: [6, 26, 46],
  },
  {
    version: 10,
    dataCodewords: 216,
    ecPerBlock: 26,
    g1Blocks: 4,
    g1Data: 43,
    g2Blocks: 1,
    g2Data: 44,
    align: [6, 28, 50],
  },
  {
    version: 11,
    dataCodewords: 254,
    ecPerBlock: 30,
    g1Blocks: 1,
    g1Data: 50,
    g2Blocks: 4,
    g2Data: 51,
    align: [6, 30, 54],
  },
  {
    version: 12,
    dataCodewords: 290,
    ecPerBlock: 22,
    g1Blocks: 6,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    align: [6, 32, 58],
  },
  {
    version: 13,
    dataCodewords: 334,
    ecPerBlock: 22,
    g1Blocks: 8,
    g1Data: 37,
    g2Blocks: 1,
    g2Data: 38,
    align: [6, 34, 62],
  },
  {
    version: 14,
    dataCodewords: 365,
    ecPerBlock: 24,
    g1Blocks: 4,
    g1Data: 40,
    g2Blocks: 5,
    g2Data: 41,
    align: [6, 26, 46, 66],
  },
  {
    version: 15,
    dataCodewords: 415,
    ecPerBlock: 24,
    g1Blocks: 5,
    g1Data: 41,
    g2Blocks: 5,
    g2Data: 42,
    align: [6, 26, 48, 70],
  },
  {
    version: 16,
    dataCodewords: 453,
    ecPerBlock: 28,
    g1Blocks: 7,
    g1Data: 45,
    g2Blocks: 3,
    g2Data: 46,
    align: [6, 26, 50, 74],
  },
  {
    version: 17,
    dataCodewords: 507,
    ecPerBlock: 28,
    g1Blocks: 10,
    g1Data: 46,
    g2Blocks: 1,
    g2Data: 47,
    align: [6, 30, 54, 78],
  },
  {
    version: 18,
    dataCodewords: 563,
    ecPerBlock: 26,
    g1Blocks: 9,
    g1Data: 43,
    g2Blocks: 4,
    g2Data: 44,
    align: [6, 30, 56, 82],
  },
];

const GF_POLY = 0x11d;
const FORMAT_MASK = 0x5412;
const FORMAT_GEN = 0x537;
const VERSION_GEN = 0x1f25;

/** Multiplies two GF(256) bytes modulo `0x11d`. */
function gfMul(a: number, b: number): number {
  let result = 0;
  let x = a;
  let y = b;
  for (let i = 0; i < 8; i += 1) {
    if ((y & 1) !== 0) result ^= x;
    const hi = x & 0x80;
    x = (x << 1) & 0xff;
    if (hi !== 0) x ^= GF_POLY & 0xff;
    y >>= 1;
  }
  return result;
}

/**
 * Computes Reed-Solomon error-correction bytes for a data block.
 *
 * @param data - Data codewords for one block.
 * @param ecCount - Number of ECC codewords to generate.
 * @returns Byte array of length `ecCount`.
 */
export function computeRsEcc(data: readonly number[], ecCount: number): number[] {
  let gen = [1];
  let root = 1;
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array<number>(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j += 1) {
      const g = Number(gen[j]);
      next[j] = Number(next[j]) ^ g;
      next[j + 1] = Number(next[j + 1]) ^ gfMul(g, root);
    }
    gen = next;
    root = gfMul(root, 2);
  }
  const rem = new Array<number>(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ Number(rem.shift());
    rem.push(0);
    for (let j = 0; j < ecCount; j += 1) {
      rem[j] = Number(rem[j]) ^ gfMul(Number(gen[j + 1]), factor);
    }
  }
  return rem;
}

/**
 * Computes the 15-bit BCH(15,5) QR format string for ECC Level M (`00`) and mask `0..7`.
 *
 * @param mask - Mask pattern index (`0..7`).
 * @returns 15-bit integer format value.
 */
export function computeFormatBitsM(mask: number): number {
  const data = mask & 0x7; // Level M indicator is 0b00
  let rem = data << 10;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((rem & (1 << bit)) !== 0) rem ^= FORMAT_GEN << (bit - 10);
  }
  return ((data << 10) | rem) ^ FORMAT_MASK;
}

/**
 * Computes the 18-bit BCH(18,6) QR version info string for versions >= 7.
 *
 * @param version - QR version (`7..14`).
 * @returns 18-bit integer version info.
 */
export function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let bit = 17; bit >= 12; bit -= 1) {
    if ((rem & (1 << bit)) !== 0) rem ^= VERSION_GEN << (bit - 12);
  }
  return (version << 12) | rem;
}

/**
 * Evaluates whether a QR data module at `(row, col)` should be inverted under `mask`.
 *
 * @param mask - Mask pattern index (`0..7`).
 * @param row - Row index.
 * @param col - Column index.
 * @returns `true` when the module bit is flipped.
 */
export function maskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

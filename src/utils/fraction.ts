import { SerializedBigM, SerializedFraction } from '../types/or';

function absBigInt(a: bigint): bigint {
  return a < 0n ? -a : a;
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0n ? 1n : x;
}

export class Fraction {
  readonly n: bigint;
  readonly d: bigint;

  constructor(numerator: bigint | number, denominator: bigint | number = 1n) {
    let n = typeof numerator === 'bigint' ? numerator : BigInt(Math.round(numerator));
    let d = typeof denominator === 'bigint' ? denominator : BigInt(Math.round(denominator));
    if (d === 0n) {
      throw new Error('Division by zero in Fraction');
    }
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    if (n === 0n) {
      this.n = 0n;
      this.d = 1n;
      return;
    }
    const g = gcdBigInt(n, d);
    this.n = n / g;
    this.d = d / g;
  }

  static ZERO = new Fraction(0n, 1n);
  static ONE = new Fraction(1n, 1n);
  static NEG_ONE = new Fraction(-1n, 1n);

  static fromNumber(value: number): Fraction {
    if (!Number.isFinite(value)) {
      throw new Error(`Non-finite number passed to Fraction: ${value}`);
    }
    if (Object.is(value, -0) || value === 0) return Fraction.ZERO;
    if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
      return new Fraction(BigInt(value), 1n);
    }

    // Parse exact decimal string representation to avoid float rounding noise
    let str = value.toString();
    if (str.includes('e') || str.includes('E')) {
      str = value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
    }
    const neg = str.startsWith('-');
    const clean = neg ? str.slice(1) : str;
    const parts = clean.split('.');
    if (parts.length === 1) {
      const n = BigInt(parts[0] || '0');
      return new Fraction(neg ? -n : n, 1n);
    }
    const intPart = parts[0] || '0';
    const decPart = parts[1] || '';
    const scale = 10n ** BigInt(decPart.length);
    const num = BigInt(intPart) * scale + BigInt(decPart || '0');
    return new Fraction(neg ? -num : num, scale);
  }

  isZero(): boolean {
    return this.n === 0n;
  }

  isPositive(): boolean {
    return this.n > 0n;
  }

  isNegative(): boolean {
    return this.n < 0n;
  }

  isInteger(): boolean {
    return this.d === 1n;
  }

  neg(): Fraction {
    return new Fraction(-this.n, this.d);
  }

  abs(): Fraction {
    return this.n < 0n ? new Fraction(-this.n, this.d) : this;
  }

  add(other: Fraction): Fraction {
    if (this.n === 0n) return other;
    if (other.n === 0n) return this;
    return new Fraction(this.n * other.d + other.n * this.d, this.d * other.d);
  }

  sub(other: Fraction): Fraction {
    if (other.n === 0n) return this;
    if (this.n === 0n) return other.neg();
    return new Fraction(this.n * other.d - other.n * this.d, this.d * other.d);
  }

  mul(other: Fraction): Fraction {
    if (this.n === 0n || other.n === 0n) return Fraction.ZERO;
    return new Fraction(this.n * other.n, this.d * other.d);
  }

  div(other: Fraction): Fraction {
    if (other.n === 0n) throw new Error('Division by zero');
    if (this.n === 0n) return Fraction.ZERO;
    return new Fraction(this.n * other.d, this.d * other.n);
  }

  cmp(other: Fraction): number {
    const diff = this.n * other.d - other.n * this.d;
    if (diff > 0n) return 1;
    if (diff < 0n) return -1;
    return 0;
  }

  eq(other: Fraction): boolean {
    return this.n === other.n && this.d === other.d;
  }

  floor(): bigint {
    if (this.d === 1n) return this.n;
    if (this.n >= 0n) return this.n / this.d;
    return (this.n - this.d + 1n) / this.d;
  }

  ceil(): bigint {
    if (this.d === 1n) return this.n;
    if (this.n >= 0n) return (this.n + this.d - 1n) / this.d;
    return this.n / this.d;
  }

  toNumber(): number {
    // Safe conversion even for larger BigInts
    const whole = this.n / this.d;
    const rem = this.n % this.d;
    return Number(whole) + Number(rem) / Number(this.d);
  }

  toExactString(): string {
    if (this.d === 1n) return this.n.toString();
    return `${this.n.toString()}/${this.d.toString()}`;
  }

  toSmartString(maxDenom = 1000n): string {
    if (this.d === 1n) return this.n.toString();
    if (this.d <= maxDenom) return `${this.n.toString()}/${this.d.toString()}`;
    const num = this.toNumber();
    return Number(num.toFixed(2)).toString();
  }

  serialize(): SerializedFraction {
    return {
      n: this.n.toString(),
      d: this.d.toString(),
      decimal: this.toNumber(),
      exactStr: this.toExactString(),
      smartStr: this.toSmartString(),
    };
  }
}

export interface BigM {
  num: Fraction;
  m: Fraction;
}

export const BIGM_ZERO: BigM = { num: Fraction.ZERO, m: Fraction.ZERO };

export function bigMAdd(a: BigM, b: BigM): BigM {
  return { num: a.num.add(b.num), m: a.m.add(b.m) };
}

export function bigMSub(a: BigM, b: BigM): BigM {
  return { num: a.num.sub(b.num), m: a.m.sub(b.m) };
}

export function bigMMulFrac(a: BigM, f: Fraction): BigM {
  return { num: a.num.mul(f), m: a.m.mul(f) };
}

export function bigMCmp(a: BigM, b: BigM): number {
  const mCmp = a.m.cmp(b.m);
  if (mCmp !== 0) return mCmp;
  return a.num.cmp(b.num);
}

export function bigMIsZero(a: BigM): boolean {
  return a.m.isZero() && a.num.isZero();
}

export function formatBigM(val: BigM): string {
  const { num, m } = val;
  if (m.isZero()) return num.toSmartString();

  let mPart = '';
  if (m.eq(Fraction.ONE)) mPart = 'M';
  else if (m.eq(Fraction.NEG_ONE)) mPart = '-M';
  else mPart = `${m.toSmartString()}M`;

  if (num.isZero()) return mPart;
  if (num.isPositive()) return `${mPart} + ${num.toSmartString()}`;
  return `${mPart} - ${num.abs().toSmartString()}`;
}

export function serializeBigM(val: BigM): SerializedBigM {
  return {
    num: val.num.serialize(),
    m: val.m.serialize(),
    displayStr: formatBigM(val),
  };
}

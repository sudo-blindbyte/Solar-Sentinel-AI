import { clsx, type ClassValue } from 'clsx';

/** Tailwind-aware className combiner. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

/** Format a number as scientific notation for flux values. */
export function fmtFlux(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  const exp = Math.floor(Math.log10(abs));
  const mant = v / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10^${exp}`;
}

/** Compact number formatting. */
export function fmtNum(v: number | null | undefined, digits = 2): string {
  if (v == null || Number.isNaN(v)) return '—';
  return v.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

/** Format a percentage 0..1. */
export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return '—';
  return `${(v * 100).toFixed(digits)}%`;
}

/** Relative time, e.g. "3m ago". */
export function fmtAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

/** Format a timestamp for the mission clock. */
export function fmtTime(iso: string | number | Date): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-GB', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** Format a date for the mission log. */
export function fmtDate(iso: string | number | Date): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

/** Map a flare class to its color token. */
export function flareColor(c: string): string {
  return {
    A: 'text-flare-a',
    B: 'text-flare-b',
    C: 'text-flare-c',
    M: 'text-flare-m',
    X: 'text-flare-x',
  }[c] ?? 'text-white';
}

/** Map a risk level to its color + label. */
export function riskMeta(level: string): {
  label: string;
  text: string;
  bg: string;
  border: string;
  dot: string;
} {
  return {
    normal: {
      label: 'Normal',
      text: 'text-risk-normal',
      bg: 'bg-risk-normal/10',
      border: 'border-risk-normal/30',
      dot: 'bg-risk-normal',
    },
    watch: {
      label: 'Watch',
      text: 'text-risk-watch',
      bg: 'bg-risk-watch/10',
      border: 'border-risk-watch/30',
      dot: 'bg-risk-watch',
    },
    warning: {
      label: 'Warning',
      text: 'text-risk-warning',
      bg: 'bg-risk-warning/10',
      border: 'border-risk-warning/30',
      dot: 'bg-risk-warning',
    },
    critical: {
      label: 'Critical',
      text: 'text-risk-critical',
      bg: 'bg-risk-critical/10',
      border: 'border-risk-critical/30',
      dot: 'bg-risk-critical',
    },
  }[level] ?? {
    label: 'Unknown',
    text: 'text-white',
    bg: 'bg-white/5',
    border: 'border-white/10',
    dot: 'bg-white',
  };
}

/** Deterministic seeded PRNG (mulberry32) for reproducible synthetic data. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

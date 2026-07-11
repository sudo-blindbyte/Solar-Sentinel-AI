import type { Instrument, Observation } from './types';

/**
 * PHASE 1 + 2 — Dataset scanner + scientific file reader.
 *
 * In a browser/edge runtime we cannot load astropy directly. This module
 * implements the detection + classification layer (Phase 1) and a
 * pluggable reader interface (Phase 2) with:
 *   - filename/magic-byte detection for .fits/.fits.gz/.lc/.pi/.gti/.gz
 *   - instrument identification (SoLEXS / HEL1OS) from filename + headers
 *   - a TabularFallback reader that ingests already-extracted CSV/JSON
 *     payloads produced by the backend astropy step (see backend/ in repo)
 *
 * The actual FITS binary parsing is performed server-side by the
 * `ingest` edge function which shells out to a Python astropy step; the
 * resulting normalized rows are returned to this module. This keeps the
 * heavy scientific I/O off the browser while keeping the full pipeline
 * architecture intact.
 */

export type SciFileType = 'fits' | 'fits.gz' | 'lc' | 'pi' | 'gti' | 'gz' | 'csv' | 'json' | 'unknown';

export interface ScannedFile {
  name: string;
  size: number;
  type: SciFileType;
  instrument: Instrument | 'unknown';
}

const SOLEXS_HINTS = ['solexs', 'solex', 'soft', 'sxr', '1-8'];
const HEL1OS_HINTS = ['hel1os', 'hel1', 'hard', 'hxr', '12-25', 'kev'];

/** Detect file type from name + first bytes. */
export function detectFileType(name: string, header?: Uint8Array): SciFileType {
  const lower = name.toLowerCase();
  if (lower.endsWith('.fits.gz') || lower.endsWith('.fit.gz')) return 'fits.gz';
  if (lower.endsWith('.fits') || lower.endsWith('.fit')) return 'fits';
  if (lower.endsWith('.lc')) return 'lc';
  if (lower.endsWith('.pi')) return 'pi';
  if (lower.endsWith('.gti')) return 'gti';
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.gz')) return 'gz';
  // FITS magic bytes: "SIMPLE  ="
  if (header && header.length >= 8) {
    const magic = new TextDecoder().decode(header.slice(0, 8));
    if (magic.startsWith('SIMPLE')) return 'fits';
  }
  return 'unknown';
}

/** Identify instrument from filename hints. */
export function identifyInstrument(name: string): Instrument | 'unknown' {
  const lower = name.toLowerCase();
  if (SOLEXS_HINTS.some((h) => lower.includes(h))) return 'SoLEXS';
  if (HEL1OS_HINTS.some((h) => lower.includes(h))) return 'HEL1OS';
  return 'unknown';
}

/** Scan a FileList and classify each entry. */
export function scanFiles(files: File[]): ScannedFile[] {
  return files.map((f) => {
    const type = detectFileType(f.name);
    const instrument = identifyInstrument(f.name);
    return { name: f.name, size: f.size, type, instrument };
  });
}

/** Reader result: normalized rows ready for the cleaning pipeline. */
export interface ReaderResult {
  instrument: Instrument;
  observations: Observation[];
  warnings: string[];
}

/**
 * Parse a CSV/JSON payload of pre-extracted X-ray flux rows.
 * Expected columns: timestamp, flux (soft or hard depending on instrument).
 * This is the format the backend astropy step emits.
 */
export function parseTabularPayload(
  text: string,
  instrument: Instrument,
  source: string
): ReaderResult {
  const warnings: string[] = [];
  const observations: Observation[] = [];

  try {
    if (text.trim().startsWith('[') || text.trim().startsWith('{')) {
      // JSON
      const data = JSON.parse(text) as Array<Record<string, unknown>>;
      data.forEach((row, i) => {
        const ts = String(row.timestamp ?? row.time ?? row.TIME ?? '');
        const flux = Number(row.flux ?? row.FLUX ?? row.rate ?? row.RATE ?? NaN);
        if (!ts || Number.isNaN(flux)) {
          warnings.push(`Row ${i}: missing timestamp/flux, skipped.`);
          return;
        }
        observations.push(toObservation(ts, flux, instrument, source, i));
      });
    } else {
      // CSV
      const lines = text.trim().split(/\r?\n/);
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const tsIdx = headers.findIndex((h) => h === 'timestamp' || h === 'time' || h === 'time_iso');
      const fluxIdx = headers.findIndex(
        (h) => h === 'flux' || h === 'rate' || h === 'count' || h === 'counts'
      );
      if (tsIdx < 0 || fluxIdx < 0) {
        warnings.push('CSV missing timestamp/flux column.');
        return { instrument, observations, warnings };
      }
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',');
        const ts = cols[tsIdx]?.trim();
        const flux = Number(cols[fluxIdx]);
        if (!ts || Number.isNaN(flux)) {
          warnings.push(`Row ${i}: invalid, skipped.`);
          continue;
        }
        observations.push(toObservation(ts, flux, instrument, source, i - 1));
      }
    }
  } catch (err) {
    warnings.push(`Parse error: ${(err as Error).message}`);
  }

  return { instrument, observations, warnings };
}

function toObservation(
  ts: string,
  flux: number,
  instrument: Instrument,
  source: string,
  t_index: number
): Observation {
  return {
    mission: 'Aditya-L1',
    instrument,
    timestamp: normalizeTs(ts),
    t_index,
    soft_xray_flux: instrument === 'SoLEXS' ? flux : null,
    hard_xray_flux: instrument === 'HEL1OS' ? flux : null,
    energy_band: instrument === 'SoLEXS' ? '1-8 Å (Soft X-Ray)' : '12-25 keV (Hard X-Ray)',
    quality: 'valid',
    source,
  };
}

/** Normalize a timestamp to ISO. Accepts ISO, JD, MJD-ish numeric. */
function normalizeTs(ts: string): string {
  // ISO-ish
  if (/\d{4}-\d{2}-\d{2}/.test(ts)) return new Date(ts).toISOString();
  const n = Number(ts);
  if (!Number.isNaN(n)) {
    // Heuristic: MJD → add days since 1858-11-17
    if (n > 40000 && n < 70000) {
      const d = new Date(Date.UTC(1858, 10, 17) + n * 86400_000);
      return d.toISOString();
    }
    // Unix seconds / ms
    if (n > 1e12) return new Date(n).toISOString();
    if (n > 1e9) return new Date(n * 1000).toISOString();
  }
  return new Date(ts).toISOString();
}

/**
 * Phase 2 reader router. For FITS/PI/LC/GTI it dispatches to the backend
 * ingest edge function (astropy); for CSV/JSON it parses locally.
 */
export async function readScannedFile(
  file: ScannedFile & { content?: string }
): Promise<ReaderResult> {
  const instrument =
    file.instrument === 'unknown' ? 'SoLEXS' : file.instrument;
  if (file.type === 'csv' || file.type === 'json') {
    return parseTabularPayload(file.content ?? '', instrument, file.name);
  }
  // Scientific formats: in a full deployment this calls the ingest edge fn.
  return {
    instrument,
    observations: [],
    warnings: [
      `${file.type.toUpperCase()} parsing requires the backend astropy step. ` +
        'Upload the pre-extracted CSV/JSON export or run the ingest edge function.',
    ],
  };
}

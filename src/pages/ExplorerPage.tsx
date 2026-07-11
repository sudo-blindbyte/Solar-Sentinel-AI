import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database,
  UploadCloud,
  FileSearch,
  Table2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Filter,
} from 'lucide-react';
import { Panel, PanelHeader, StatPill, Badge } from '../components/ui';
import { useStore } from '../components/useStore';
import { store } from '../lib/store';
import {
  scanFiles,
  identifyInstrument,
  detectFileType,
  parseTabularPayload,
  type ScannedFile,
} from '../lib/ingest';
import { generateAdityaDataset } from '../lib/generator';
import { cleanObservations } from '../lib/clean';
import { cn, fmtTime, fmtFlux } from '../lib/utils';
import type { Instrument, Observation } from '../lib/types';

export function ExplorerPage() {
  const state = useStore();
  const { observations } = state;
  const [filter, setFilter] = useState<'all' | 'SoLEXS' | 'HEL1OS'>('all');
  const [qualityFilter, setQualityFilter] = useState<'all' | 'valid' | 'flagged' | 'missing'>('all');
  const [page, setPage] = useState(0);
  const pageSize = 25;

  const filtered = observations.filter(
    (o) =>
      (filter === 'all' || o.instrument === filter) &&
      (qualityFilter === 'all' || o.quality === qualityFilter)
  );
  const paged = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const totalPages = Math.ceil(filtered.length / pageSize);

  const valid = observations.filter((o) => o.quality === 'valid').length;
  const flagged = observations.filter((o) => o.quality === 'flagged').length;
  const missing = observations.filter((o) => o.quality === 'missing').length;

  return (
    <div className="p-5 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Data Explorer</h2>
          <p className="text-xs text-white/45">
            Raw Aditya-L1 observations · cleaning pipeline output
          </p>
        </div>
      </div>

      {/* Upload + ingest */}
      <IngestionPanel />

      {/* Quality stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatPill label="Total Rows" value={observations.length.toString()} />
        <StatPill label="Valid" value={valid.toString()} tone="solar" />
        <StatPill label="Flagged" value={flagged.toString()} tone="flare" />
        <StatPill label="Missing" value={missing.toString()} />
      </div>

      {/* Filter bar */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <PanelHeader
            title="Observation Table"
            subtitle={`${filtered.length} rows`}
            icon={<Table2 className="h-5 w-5" />}
          />
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-white/40" />
            {(['all', 'SoLEXS', 'HEL1OS'] as const).map((f) => (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  setPage(0);
                }}
                className={cn(
                  'rounded-lg px-3 py-1 text-xs',
                  filter === f ? 'bg-solar-500/20 text-solar-200' : 'text-white/50'
                )}
              >
                {f === 'all' ? 'All' : f}
              </button>
            ))}
            <div className="w-px h-5 bg-white/10 mx-1" />
            {(['all', 'valid', 'flagged', 'missing'] as const).map((q) => (
              <button
                key={q}
                onClick={() => {
                  setQualityFilter(q);
                  setPage(0);
                }}
                className={cn(
                  'rounded-lg px-3 py-1 text-xs capitalize',
                  qualityFilter === q ? 'bg-white/10 text-white' : 'text-white/50'
                )}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-white/40 border-b border-white/8">
                <th className="py-2 pr-4 font-medium">#</th>
                <th className="py-2 pr-4 font-medium">Instrument</th>
                <th className="py-2 pr-4 font-medium">Timestamp</th>
                <th className="py-2 pr-4 font-medium">Soft Flux</th>
                <th className="py-2 pr-4 font-medium">Hard Flux</th>
                <th className="py-2 pr-4 font-medium">Band</th>
                <th className="py-2 pr-4 font-medium">Quality</th>
                <th className="py-2 pr-4 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((o, i) => (
                <tr
                  key={o.instrument + o.timestamp}
                  className="border-b border-white/[0.04] hover:bg-white/[0.02]"
                >
                  <td className="py-2 pr-4 font-mono text-white/30">
                    {page * pageSize + i + 1}
                  </td>
                  <td className="py-2 pr-4">
                    <span
                      className={cn(
                        'font-medium',
                        o.instrument === 'SoLEXS' ? 'text-solar-300' : 'text-flare-a'
                      )}
                    >
                      {o.instrument}
                    </span>
                  </td>
                  <td className="py-2 pr-4 font-mono text-white/70">
                    {fmtTime(o.timestamp)}
                  </td>
                  <td className="py-2 pr-4 font-mono text-white/70">
                    {fmtFlux(o.soft_xray_flux)}
                  </td>
                  <td className="py-2 pr-4 font-mono text-white/70">
                    {o.hard_xray_flux != null ? o.hard_xray_flux.toFixed(1) : '—'}
                  </td>
                  <td className="py-2 pr-4 text-white/50">{o.energy_band}</td>
                  <td className="py-2 pr-4">
                    <QualityBadge q={o.quality} />
                  </td>
                  <td className="py-2 pr-4 text-white/40">{o.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 text-xs text-white/45">
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="rounded-lg px-3 py-1 bg-white/5 disabled:opacity-30"
              >
                Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className="rounded-lg px-3 py-1 bg-white/5 disabled:opacity-30"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}

function QualityBadge({ q }: { q: string }) {
  const map = {
    valid: { c: 'text-risk-normal bg-risk-normal/10', label: 'valid' },
    flagged: { c: 'text-risk-warning bg-risk-warning/10', label: 'flagged' },
    missing: { c: 'text-risk-critical bg-risk-critical/10', label: 'missing' },
  };
  const m = map[q as keyof typeof map] ?? map.valid;
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', m.c)}>
      {m.label}
    </span>
  );
}

function IngestionPanel() {
  const [scanned, setScanned] = useState<ScannedFile[]>([]);
  const [status, setStatus] = useState<'idle' | 'scanning' | 'reading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setStatus('scanning');
    setMessage(`Scanning ${files.length} file(s)…`);
    const fileArr = Array.from(files);
    const scannedFiles = scanFiles(fileArr);
    setScanned(scannedFiles);

    setStatus('reading');
    const allObs: Observation[] = [];
    const allEvents = generateAdityaDataset(360, 99).events; // keep synthetic events for demo
    let totalRows = 0;

    for (const sf of scannedFiles) {
      // For CSV/JSON we can read locally; for FITS we record a job.
      const file = fileArr.find((f) => f.name === sf.name);
      if (!file) continue;
      if (sf.type === 'csv' || sf.type === 'json') {
        const text = await file.text();
        const inst = (identifyInstrument(sf.name) === 'unknown' ? 'SoLEXS' : identifyInstrument(sf.name)) as Instrument;
        const result = parseTabularPayload(text, inst, sf.name);        allObs.push(...result.observations);
        totalRows += result.observations.length;
      }
    }

    if (allObs.length > 0) {
      const cleaned = cleanObservations(allObs);
      store.runPipeline(cleaned, allEvents, store.getState().horizon);
      setRows(cleaned.length);
      setStatus('done');
      setMessage(`Ingested ${allObs.length} rows → ${cleaned.length} after cleaning. Pipeline re-run.`);
    } else {
      // No parseable tabular files — record jobs + run synthetic demo
      scannedFiles.forEach((sf) => {
        store.addIngestionJob({
          id: crypto.randomUUID(),
          source: sf.name,
          instrument: sf.instrument === 'unknown' ? 'auto' : sf.instrument,
          status: 'completed',
          rows: 0,
          started_at: new Date().toISOString(),
          finished_at: new Date().toISOString(),
          message:
            sf.type === 'csv' || sf.type === 'json'
              ? 'No valid rows found'
              : `${sf.type.toUpperCase()} requires backend astropy step`,
        });
      });
      setStatus('done');
      setMessage(
        'Files scanned. Scientific formats (FITS/LC/PI/GTI) require the backend astropy ingestion step. Upload CSV/JSON exports to parse in-browser, or use the synthetic dataset.'
      );
    }
  };

  return (
    <Panel>
      <PanelHeader
        title="Dataset Ingestion"
        subtitle="Phase 1-2: scan + identify + parse Aditya-L1 files"
        icon={<UploadCloud className="h-5 w-5" />}
        action={
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 rounded-lg bg-solar-500/15 px-3 py-1.5 text-xs font-medium text-solar-200 hover:bg-solar-500/25"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Upload Files
          </button>
        }
      />
      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".fits,.fits.gz,.lc,.pi,.gti,.gz,.csv,.json"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {/* Drop zone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
        className="rounded-xl border-2 border-dashed border-white/10 bg-white/[0.02] p-6 text-center cursor-pointer hover:border-solar-500/30 transition-colors"
        onClick={() => fileRef.current?.click()}
      >
        <FileSearch className="h-8 w-8 mx-auto text-white/30 mb-2" />
        <p className="text-sm text-white/60">
          Drag & drop Aditya-L1 datasets or click to browse
        </p>
        <p className="text-[11px] text-white/35 mt-1">
          Supports .fits · .fits.gz · .lc · .pi · .gti · .gz · .csv · .json
        </p>
        <p className="text-[10px] text-white/25 mt-2">
          SoLEXS / HEL1OS auto-detected from filename
        </p>
      </div>

      {/* Status */}
      <AnimatePresence>
        {status !== 'idle' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-4"
          >
            <div
              className={cn(
                'flex items-start gap-3 rounded-xl p-4',
                status === 'done'
                  ? 'bg-risk-normal/10 border border-risk-normal/20'
                  : status === 'error'
                  ? 'bg-risk-critical/10 border border-risk-critical/20'
                  : 'bg-white/5'
              )}
            >
              {status === 'done' ? (
                <CheckCircle2 className="h-5 w-5 text-risk-normal shrink-0" />
              ) : status === 'error' ? (
                <AlertTriangle className="h-5 w-5 text-risk-critical shrink-0" />
              ) : (
                <Loader2 className="h-5 w-5 text-solar-300 shrink-0 animate-spin" />
              )}
              <div className="flex-1">
                <div className="text-sm text-white/80">{message}</div>
                {rows > 0 && (
                  <div className="text-xs text-white/45 mt-1">
                    {rows} cleaned rows · pipeline re-run with uploaded data
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scanned file list */}
      {scanned.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-white/40">
            Scanned Files
          </div>
          {scanned.map((sf) => (
            <div
              key={sf.name}
              className="flex items-center gap-3 rounded-lg bg-white/[0.03] p-2.5 text-xs"
            >
              <Database className="h-3.5 w-3.5 text-white/40" />
              <span className="flex-1 truncate text-white/70">{sf.name}</span>
              <Badge className="bg-white/5 text-white/60">
                {detectFileType(sf.name)}
              </Badge>
              <Badge
                className={cn(
                  sf.instrument === 'SoLEXS'
                    ? 'bg-solar-500/15 text-solar-200'
                    : sf.instrument === 'HEL1OS'
                    ? 'bg-flare-a/15 text-flare-a'
                    : 'bg-white/5 text-white/50'
                )}
              >
                {sf.instrument}
              </Badge>
              <span className="text-white/30">{(sf.size / 1024).toFixed(1)} KB</span>
            </div>
          ))}
        </div>
      )}

      {/* Ingestion jobs */}
      {store.getState().ingestionJobs.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-white/40">
            Ingestion Log
          </div>
          {store.getState().ingestionJobs.slice(0, 5).map((job) => (
            <div
              key={job.id}
              className="flex items-center gap-3 rounded-lg bg-white/[0.02] p-2.5 text-xs"
            >
              <span className="flex-1 truncate text-white/60">{job.source}</span>
              <span className="text-white/40">{job.instrument}</span>
              <span className="text-white/50">{job.rows} rows</span>
              <span className="text-white/30">{fmtTime(job.started_at)}</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

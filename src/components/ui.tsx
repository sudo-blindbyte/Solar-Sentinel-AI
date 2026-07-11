import { cn } from '../lib/utils';
import type { ReactNode, HTMLAttributes } from 'react';

/** Frosted-glass mission console panel. */
export function Panel({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div
      className={cn(
        'glass rounded-2xl border border-white/8 p-5 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between mb-4">
      <div className="flex items-center gap-3">
        {icon && (
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-solar-300">
            {icon}
          </div>
        )}
        <div>
          <h3 className="font-display text-sm font-semibold tracking-wide text-white">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-white/45 mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}

export function StatPill({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'solar' | 'flare' | 'risk';
}) {
  const tones = {
    default: 'text-white/70',
    solar: 'text-solar-300',
    flare: 'text-flare-m',
    risk: 'text-risk-warning',
  };
  return (
    <div className="rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-white/40">
        {label}
      </div>
      <div className={cn('font-mono text-sm font-semibold mt-0.5', tones[tone])}>
        {value}
      </div>
    </div>
  );
}

export function Badge({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium',
        className
      )}
    >
      {children}
    </span>
  );
}

export function Dot({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-block h-2 w-2 rounded-full', className)}
    />
  );
}

/** Loading skeleton bar. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn('shimmer rounded-md bg-white/5', className)} />
  );
}

/** Small transient toast for status messages. */
export function Toast({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="fixed right-6 top-6 z-50 rounded-lg bg-ink-900/90 border border-white/8 px-4 py-2 text-sm text-white/90 shadow-md">
      {message}
    </div>
  );
}

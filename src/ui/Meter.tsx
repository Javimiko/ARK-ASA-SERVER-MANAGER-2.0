import { cn } from '../utils/helpers';

/** Usage bar with its value as text. The bar is decorative: the text carries the value. */
export function Meter({ label, ratio, value, className }: { label: string; ratio: number; value: string; className?: string }) {
    const pct = Math.min(100, Math.max(0, ratio * 100));
    return (
        <div className={cn('min-w-36', className)}>
            <div className="flex items-baseline justify-between gap-3 text-small">
                <span className="text-ink-dim">{label}</span>
                <span className="tabular-nums text-ink">{value}</span>
            </div>
            <div aria-hidden="true" className="mt-1 h-1 rounded-full bg-raised">
                <div
                    className={cn('h-full rounded-full', pct >= 90 ? 'bg-state-err' : 'bg-accent')}
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}

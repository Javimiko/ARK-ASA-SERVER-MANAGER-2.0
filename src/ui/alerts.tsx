import { toast } from 'react-hot-toast';
import { X } from 'lucide-react';
import i18n from '../i18n';

interface Alert {
    title: string;
    body?: string;
    suggestions?: string[];
    /** Raw log line, shown folded. */
    details?: string;
}

/** A problem that needs reading: title, what to try, and the original log line folded away. */
export function showAlert(id: string, alert: Alert) {
    toast.custom((item) => (
        <div role="alert" className="shell w-[26rem] max-w-[calc(100vw-18rem)] rounded-lg border border-line-strong border-l-4 border-l-state-err bg-raised p-3 font-ui text-body text-ink shadow-[0_8px_24px_rgb(0_0_0/0.45)]">
            <div className="flex items-start gap-2">
                <p className="flex-1 font-semibold">{alert.title}</p>
                <button onClick={() => toast.dismiss(item.id)} aria-label={i18n.t('alerts.close', 'Close')}
                    className="-mr-1 -mt-1 shrink-0 rounded p-1 text-ink-dim hover:bg-surface hover:text-ink">
                    <X aria-hidden className="size-4" />
                </button>
            </div>
            {alert.body && <p className="mt-1 text-small text-ink-dim">{alert.body}</p>}
            {!!alert.suggestions?.length && (
                <>
                    <p className="mt-2 text-small">{i18n.t('alerts.tryThis', 'What to try:')}</p>
                    <ul className="mt-1 list-disc pl-5 text-small text-ink-dim">
                        {alert.suggestions.map((s) => <li key={s}>{s}</li>)}
                    </ul>
                </>
            )}
            {alert.details && (
                <details className="mt-2 text-small">
                    <summary className="cursor-pointer text-ink-dim hover:text-ink">{i18n.t('alerts.logLine', 'Log line')}</summary>
                    <code className="mt-1 block break-all font-code text-tiny text-ink-dim">{alert.details}</code>
                </details>
            )}
        </div>
    ), { id, duration: 20000 });
}

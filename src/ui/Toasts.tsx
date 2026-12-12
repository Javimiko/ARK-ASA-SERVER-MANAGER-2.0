import { Toaster, ToastBar, toast } from 'react-hot-toast';
import { X } from 'lucide-react';
import i18n from '../i18n';

// Bottom left of the content area: clear of the page header actions and of the install center.
export function AppToaster() {
    return (
        <Toaster
            position="bottom-left"
            containerStyle={{ left: 256, bottom: 16 }}
            toastOptions={{
                duration: 4000,
                style: {
                    background: 'var(--c-raised)',
                    color: 'var(--c-ink)',
                    border: '1px solid var(--c-line-strong)',
                    borderRadius: 8,
                    padding: '8px 10px',
                    maxWidth: 420,
                    whiteSpace: 'pre-line',
                    boxShadow: '0 8px 24px rgb(0 0 0 / 0.45)',
                },
                success: { iconTheme: { primary: 'var(--c-state-run)', secondary: 'var(--c-raised)' } },
                error: { iconTheme: { primary: 'var(--c-state-err)', secondary: 'var(--c-raised)' }, duration: 8000 },
                loading: { iconTheme: { primary: 'var(--c-accent)', secondary: 'var(--c-line)' } },
            }}
        >
            {(item) => (
                <ToastBar toast={item}>
                    {({ icon, message }) => (
                        <div className="shell flex items-start gap-2 font-ui text-body">
                            <span className="mt-0.5 shrink-0">{icon}</span>
                            <div className="min-w-0 flex-1 [&>div]:m-0 [&>div]:justify-start">{message}</div>
                            {item.type !== 'loading' && (
                                <button onClick={() => toast.dismiss(item.id)} aria-label={i18n.t('alerts.close', 'Close')}
                                    className="-mr-1 shrink-0 rounded p-1 text-ink-dim hover:bg-surface hover:text-ink">
                                    <X aria-hidden className="size-4" />
                                </button>
                            )}
                        </div>
                    )}
                </ToastBar>
            )}
        </Toaster>
    );
}

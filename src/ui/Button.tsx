import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../utils/helpers';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT_CLASS: Record<Variant, string> = {
    primary: 'bg-accent text-canvas hover:brightness-110',
    secondary: 'border border-line-strong text-ink hover:bg-raised',
    ghost: 'text-ink-dim hover:bg-raised hover:text-ink',
    danger: 'border border-state-err text-state-err hover:bg-state-err hover:text-canvas',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    loading?: boolean;
    icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { variant = 'secondary', loading = false, icon, className, children, disabled, type = 'button', ...rest },
    ref,
) {
    return (
        <button
            ref={ref}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            className={cn(
                'inline-flex h-8 items-center gap-2 rounded px-3 font-ui text-body font-medium transition-colors',
                'disabled:cursor-not-allowed disabled:opacity-50',
                VARIANT_CLASS[variant],
                className,
            )}
            {...rest}
        >
            {loading ? <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : icon}
            {children}
        </button>
    );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    /** Accessible name; also shown as a tooltip. */
    label: string;
    children: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
    { label, className, children, type = 'button', ...rest },
    ref,
) {
    return (
        <button
            ref={ref}
            type={type}
            aria-label={label}
            title={label}
            className={cn(
                'inline-flex size-8 items-center justify-center rounded text-ink-dim transition-colors hover:bg-raised hover:text-ink',
                'disabled:cursor-not-allowed disabled:opacity-50',
                className,
            )}
            {...rest}
        >
            {children}
        </button>
    );
});

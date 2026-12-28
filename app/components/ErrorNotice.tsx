import type { ReactNode } from "react";
import { CircleAlert, RotateCw, X } from "lucide-react";

type ErrorNoticeProps = {
    message: string | null | undefined;
    className?: string;
    onDismiss?: () => void;
    /** Réservé à la relecture des données, jamais à la répétition d’une écriture. */
    onRetry?: () => void;
    retryLabel?: string;
    retrying?: boolean;
    polite?: boolean;
    children?: ReactNode;
};

/** Le même message dans une carte, une fenêtre ou un bandeau d’action. */
export function ErrorNotice({
    message, className = "", onDismiss, onRetry, retryLabel = "Réessayer", retrying, polite, children,
}: ErrorNoticeProps) {
    if (!message) return null;
    return (
        <div role={polite ? "status" : "alert"} aria-atomic="true"
            className={`flex min-w-0 items-start gap-2.5 rounded-2xl border border-error/25 bg-error/5 p-3 text-left text-sm font-medium leading-5 text-base-content ${className}`}>
            <CircleAlert aria-hidden="true" size={19} className="shrink-0 text-error" />
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-1 basis-44 whitespace-normal [overflow-wrap:anywhere]">{message}</span>
                {onRetry && (
                    <button type="button" className="btn btn-sm min-h-10 rounded-xl bg-base-100 text-primary"
                        onClick={onRetry} disabled={retrying}>
                        <RotateCw aria-hidden="true" size={15} className={retrying ? "animate-spin" : ""} />
                        {retryLabel}
                    </button>
                )}
                {children}
            </div>
            {onDismiss && (
                <button type="button" aria-label="Fermer le message d’erreur" onClick={onDismiss}
                    className="btn btn-ghost btn-circle -m-2 size-10 shrink-0">
                    <X aria-hidden="true" size={17} />
                </button>
            )}
        </div>
    );
}

// Les formulaires qui utilisent aria-describedby gardent une cible stable, même sans erreur.
export function FieldError({ id, message }: { id?: string; message?: string }) {
    return (
        <span id={id} role="status" className="mt-1 block whitespace-normal text-sm font-medium leading-5 text-base-content [overflow-wrap:anywhere]">
            {message ? (
                <span className="flex items-start gap-1.5">
                    <CircleAlert aria-hidden="true" size={15} className="mt-0.5 shrink-0 text-error" />
                    {message}
                </span>
            ) : id ? "\u00A0" : null}
        </span>
    );
}

import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import { Check, ChevronRight } from "lucide-react";
import type { StockExit } from "~/types/fridges";
import { useState, useEffect } from "react";
import axios from "axios";
import { apiClient } from "~/api/apiClient";
import type { FridgeItemLite } from "~/types/fridges";

const states = { full: "Neuf", opened: "Entamé", low: "Presque fini" } as const;

const colors = {
    full: "bg-emerald-700 text-white",
    opened: "bg-orange-400 text-slate-950",
    low: "bg-red-700 text-white",
};

export function StockMeter({ lot, grouped = false }: { lot: FridgeItemLite; grouped?: boolean }) {
    const start = lot.initial_quantity || lot.quantity;
    const label = grouped
        ? lot.expiration_date
            ? "Lot du " + lot.expiration_date.split("-").reverse().join("/")
            : "Lot sans date"
        : "Stock du lot";
    return (
        <div className="flex min-h-11 flex-col justify-center gap-1.5">
            <div className="flex flex-wrap justify-between gap-x-2 text-xs">
                <span className="text-base-content/75">{label}</span>
                <strong className="tabular-nums">
                    {lot.quantity} / {start}
                    {!lot.origin_recorded && " · premier relevé"}
                </strong>
            </div>
            <progress
                aria-label={label}
                aria-valuetext={`${lot.quantity} restantes sur ${start} ${lot.origin_recorded ? "au départ" : "au premier relevé"}`}
                className="progress progress-primary h-2.5 w-full bg-base-300"
                value={lot.quantity}
                max={Math.max(lot.quantity, start)}
            />
        </div>
    );
}

export function LotControls({
    grouped,
    lot,
    reload,
    onExit,
    onDetails,
}: {
    grouped?: boolean;
    onDetails?: () => void;
    onExit: (event: StockExit) => void;
    lot: FridgeItemLite;
    reload: () => Promise<void>;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [discard, setDiscard] = useState(false);
    const [amount, setAmount] = useState("1");
    const compact = Boolean(onDetails);
    useEffect(() => {
        if (compact) {
            setDiscard(false);
            setAmount("1");
        }
    }, [compact]);

    const visual = lot.tracking_mode === "visual";

    const now = new Date();
    const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
    ].join("-");
    const overdue = lot.expiration_date && lot.expiration_date < today;

    async function apply(state?: keyof typeof states, throwing = false) {
        setBusy(true);
        setError("");
        try {
            const action = state ? "change_state" : throwing ? "discard" : "consume";
            const quantity = throwing ? Number(amount) : 1;
            const { data } = await apiClient.post<{ movement_id?: number; restock: StockExit["restock"] }>(
                `/fridge_items/${action}/${lot.id}`,
                { version: lot.version, ...(state ? { consumption_state: state } : { quantity }) },
            );
            if (data.movement_id && (action !== "change_state" || (state === "low" && data.restock))) {
                onExit({
                    id: data.movement_id,
                    name: lot.product_name,
                    quantity: state ? 0 : quantity,
                    action: action === "change_state" ? "low" : action,
                    restock: data.restock,
                });
            }
            setDiscard(false);
            setAmount("1");
            await reload();
        } catch (e) {
            const status = axios.isAxiosError(e) ? e.response?.status : null;
            if (status === 409 || status === 404) {
                setError("Le stock a changé. Vérifie le lot avant de réessayer.");
                await reload();
            } else {
                setError(apiErrorMessage(e, "Action non confirmée. Actualise le frigo avant de réessayer."));
            }
        } finally {
            setBusy(false);
        }
    }

    return (
        <div aria-busy={busy} className={compact ? "mt-auto flex flex-col gap-2" : "flex flex-col gap-2"}>
            {visual ? (
                <div
                    role="group"
                    aria-label="État du contenant"
                    className="grid grid-cols-3 rounded-xl bg-base-200 p-1 ring-1 ring-inset ring-base-content/10"
                >
                    {(Object.keys(states) as (keyof typeof states)[]).map((state) => {
                        const active = lot.consumption_state === state;
                        return (
                            <button
                                key={state}
                                type="button"
                                aria-pressed={active}
                                disabled={busy}
                                className={`flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg px-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait ${active ? colors[state] + " shadow-sm" : "text-base-content/75 hover:bg-base-100"}`}
                                onClick={() => !active && void apply(state)}
                            >
                                {active && <Check size={14} className="shrink-0" aria-hidden="true" />}
                                {states[state]}
                            </button>
                        );
                    })}
                </div>
            ) : (
                <StockMeter lot={lot} grouped={grouped} />
            )}
            {visual && lot.quantity > 1 && <small>Chaque action concerne un seul contenant.</small>}
            {overdue && <span className="text-error text-sm">Date dépassée · Vérifier le lot</span>}
            {discard && !compact ? (
                <form
                    className="flex flex-wrap gap-2 items-center rounded-box bg-base-200 p-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void apply(undefined, true);
                    }}
                >
                    {visual ? (
                        <span>Jeter ce contenant ?</span>
                    ) : (
                        <label className="flex flex-wrap items-center gap-2">
                            Quantité à jeter
                            <input
                                type="number"
                                min={1}
                                max={lot.quantity}
                                value={amount}
                                required
                                className="input w-20"
                                onChange={(event) => setAmount(event.target.value)}
                            />
                            sur {lot.quantity}
                        </label>
                    )}
                    <button className="btn btn-error min-h-11" disabled={busy}>
                        Confirmer
                    </button>
                    <button
                        type="button"
                        className="btn btn-ghost min-h-11"
                        disabled={busy}
                        onClick={() => {
                            setDiscard(false);
                            setAmount("1");
                        }}
                    >
                        Annuler
                    </button>
                </form>
            ) : (
                <div className="flex flex-wrap justify-between gap-2">
                    <button
                        type="button"
                        className="btn btn-primary btn-soft min-h-11 px-3"
                        disabled={busy}
                        onClick={() => {
                            if (!overdue || window.confirm("Date dépassée. Enregistrer une consommation ?"))
                                void apply();
                        }}
                    >
                        {visual ? (onDetails ? "Terminé" : "Terminer un contenant") : "−1 Consommé"}
                    </button>
                    {onDetails ? (
                        <button
                            type="button"
                            className="btn min-h-11 bg-base-100 px-3"
                            disabled={busy}
                            onClick={onDetails}
                        >
                            Détails <ChevronRight size={16} />
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="btn btn-ghost text-error min-h-11"
                            disabled={busy}
                            onClick={() => setDiscard(true)}
                        >
                            Jeter
                        </button>
                    )}
                </div>
            )}
            {error && (
                <ErrorNotice message={error} />
            )}
        </div>
    );
}

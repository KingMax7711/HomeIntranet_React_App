import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import { capitalizeAllWords } from "~/tools/formater";
import FridgeDialog from "./FridgeDialog";
import type { StockExit } from "~/types/fridges";
import { useShoppingListStore } from "~/stores/shopping_list";
import { useEffect, useRef, useState } from "react";
import { History, Minus, Plus, Undo2, X } from "lucide-react";
import axios from "axios";
import { apiClient } from "~/api/apiClient";

const actions = {
    add: "Ajout",
    import: "Courses rangées",
    update: "Modification",
    move: "Déplacement",
    delete: "Suppression",
    state_change: "État modifié",
    consume: "Consommation",
    discard: "Mise au rebut",
    undo: "Annulation de sortie",
};
const states = { full: "Neuf", opened: "Entamé", low: "Presque fini" };
type Snapshot = { fridge_name: string; state: keyof typeof states | null; quantity: number };
type Movement = {
    id: number;
    product: string;
    author: string | null;
    created_at: string;
    action: keyof typeof actions;
    delta: number;
    can_undo: boolean;
    undone: boolean;
    previous: Snapshot | null;
    current: Snapshot | null;
};
type Page = { items: Movement[]; before: number | null };
type Props = {
    last: StockExit | null;
    dismiss: (value: null) => void;
    onRefresh: () => Promise<void>;
};

function locationLabel(m: Movement) {
    const from = m.previous?.fridge_name;
    const to = m.current?.fridge_name;
    return from && to && from !== to ? from + " → " + to : to || from;
}

export default function FridgeHistory({ last, dismiss, onRefresh }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [page, setPage] = useState<Page>({ items: [], before: null });
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [restockError, setRestockError] = useState("");
    const [undoError, setUndoError] = useState("");
    const [undoMessage, setUndoMessage] = useState("");
    const [error, setError] = useState("");
    const [packs, setPacks] = useState("1");
    const [handled, setHandled] = useState<number | null>(null);
    const offer = last && last.id !== handled && last.restock?.status !== "existing" ? last.restock : null;
    const serial = useRef(0);
    const maxPacks = offer ? Math.floor(2147483647 / offer.units_per_package) : 1;

    function adjust(delta: number) {
        setPacks(value => String(Math.max(1, Math.min(maxPacks, Math.trunc(Number(value)) + delta))));
    }

    useEffect(() => {
        setRestockError("");
        if (!last) return;
        setMessage("");
        setPacks("1");
    }, [last]);

    async function load(before?: number) {
        const request = ++serial.current;
        setLoading(true);
        setError("");
        try {
            const { data } = await apiClient.get<Page>("/fridge_movements/history", { params: { before } });
            if (request === serial.current) {
                setPage((old) => (before ? { ...data, items: [...old.items, ...data.items] } : data));
            }
        } catch (e) {
            if (request === serial.current) setError(apiErrorMessage(e, "Impossible de charger l’historique."));
        } finally {
            if (request === serial.current) setLoading(false);
        }
    }

    async function restock() {
        if (!last || !offer || busy) return;
        setRestockError("");
        setBusy(true);
        try {
            const { data } = await apiClient.post<{ added: boolean }>("/fridge_items/restock", {
                movement_id: last.id,
                list_id: offer.list_id,
                quantity: Number(packs),
                create_list: offer.status === "create",
            });
            setHandled(last.id);
            setMessage(data.added ? "Ajouté aux courses." : "Déjà dans les courses.");
            void useShoppingListStore
                .getState()
                .ensureSync()
                .catch(() => undefined);
        } catch (e) {
            setRestockError(apiErrorMessage(e, "Ajout non confirmé. Vérifie la liste de courses."));
        } finally {
            setBusy(false);
        }
    }

    async function undo(id: number) {
        if (busy) return;
        setBusy(true);
        let failed = false;
        let feedback = "Sortie annulée." + (handled === id ? " La liste de courses reste inchangée." : "");
        try {
            await apiClient.post(`/fridge_movements/undo/${id}`);
        } catch (e) {
            failed = true;
            feedback =
                axios.isAxiosError(e) && [404, 409].includes(e.response?.status ?? 0)
                    ? "Annulation impossible. Le lot a changé ou a déjà été rétabli."
                    : apiErrorMessage(e, "Annulation non confirmée. Vérifie l’historique.");
        }
        try {
            await onRefresh();
        } catch {
            feedback += " Actualise la page pour vérifier le stock.";
        }
        if (id === last?.id) dismiss(null);
        if (dialog.current?.open) await load();
        setUndoMessage(failed ? "" : feedback);
        setUndoError(failed ? feedback : "");
        setBusy(false);
    }

    return (
        <>
            <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => {
                    setUndoMessage("");
                    setUndoError("");
                    setPage({ items: [], before: null });
                    dialog.current?.showModal();
                    void load();
                }}
            >
                <History size={17} /> Historique
            </button>

            {(offer || message) && (
                <div
                    role="status"
                    className="fixed inset-x-3 bottom-5 max-h-[85dvh] overflow-y-auto z-50 mx-auto max-w-md rounded-2xl shadow-xl bg-base-100 text-base-content border border-primary/20 ring-1 ring-base-content/5 flex flex-wrap items-center gap-2 p-4"
                >
                    <span className="flex-1 min-w-24 break-words">
                        {last && <strong>{capitalizeAllWords(last.name)}</strong>}
                        {message && <span className="block">{message}</span>}
                    </span>
                    <button
                        type="button"
                        aria-label="Fermer"
                        className="btn btn-ghost btn-circle"
                        onClick={() => {
                            dismiss(null);
                            setMessage("");
                        }}
                    >
                        <X size={18} />
                    </button>
                    <ErrorNotice className="w-full" message={restockError} />
                    {offer && (
                        <form
                            className="w-full rounded-xl bg-primary/5 p-3 space-y-3"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void restock();
                            }}
                        >
                            <p>
                                {offer.remaining
                                    ? `Il en reste ${offer.remaining} en réserve. En racheter ?`
                                    : last?.action === "low"
                                      ? "Il n’en reste presque plus. En racheter ?"
                                      : "Il n’en reste plus. En racheter ?"}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label htmlFor="restock-packs" className="text-sm font-medium">
                                    {offer.units_per_package > 1
                                        ? `Paquets de ${offer.units_per_package}`
                                        : "Quantité à acheter"}
                                </label>
                                <div className="inline-flex items-center rounded-xl bg-base-100 border border-primary/20 focus-within:ring-2 focus-within:ring-primary">
                                    <button
                                        type="button"
                                        aria-label="Diminuer la quantité"
                                        className="btn btn-ghost size-11 text-primary"
                                        disabled={busy || Number(packs) <= 1}
                                        onClick={() => adjust(-1)}
                                    >
                                        <Minus size={18} />
                                    </button>
                                    <input
                                        id="restock-packs"
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        max={maxPacks}
                                        required
                                        disabled={busy}
                                        value={packs}
                                        onChange={(e) => setPacks(e.target.value)}
                                        className="w-16 border-x border-base-content/15 text-center text-base font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                    <button
                                        type="button"
                                        aria-label="Augmenter la quantité"
                                        className="btn btn-ghost size-11 text-primary"
                                        disabled={busy || Number(packs) >= maxPacks}
                                        onClick={() => adjust(1)}
                                    >
                                        <Plus size={18} />
                                    </button>
                                </div>
                            </div>
                            {offer.status === "create" && (
                                <p className="text-sm">
                                    La nouvelle liste inclura aussi les articles récurrents.
                                </p>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <button className="btn btn-primary min-h-11" disabled={busy}>
                                    {offer.status === "create"
                                        ? "Créer la liste et ajouter"
                                        : offer.status === "in_progress"
                                          ? "Ajouter aux courses en cours"
                                          : "Ajouter aux courses"}
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    className="btn btn-ghost min-h-11"
                                    onClick={() => {
                                        dismiss(null);
                                        setMessage("");
                                    }}
                                >
                                    Non merci
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            )}

            <FridgeDialog dialog={dialog} title="Historique du frigo" onClose={() => setUndoMessage("")}>
                <div className="space-y-3">
                    <ErrorNotice message={undoError} />
                    {undoMessage && (
                        <p role="status" className="text-sm">
                            {undoMessage}
                        </p>
                    )}
                    {error && (
                        <ErrorNotice message={error} onRetry={() => void load()} />
                    )}
                    {!loading && !error && !page.items.length && (
                        <p className="p-5">Les prochaines entrées et sorties de stock apparaîtront ici.</p>
                    )}
                    <ol className="space-y-3">
                        {page.items.map((m) => (
                            <li
                                key={m.id}
                                className="p-4 space-y-1 bg-base-100 rounded-2xl border border-base-content/10 shadow-sm"
                            >
                                <div className="flex justify-between gap-2 font-semibold">
                                    <span className="min-w-0 break-words">{capitalizeAllWords(m.product)}</span>
                                    {!!m.delta && (
                                        <span className="badge badge-secondary">
                                            {m.delta > 0 ? "+" : ""}
                                            {m.delta}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm">
                                    {actions[m.action]}
                                    {m.undone && " (annulée)"}
                                    {m.action === "state_change" &&
                                        m.current?.state &&
                                        " · " + states[m.current.state]}
                                    {" · "}
                                    {locationLabel(m)}
                                </p>
                                <p className="text-xs opacity-75">
                                    {m.author || "Ancien membre"} ·{" "}
                                    {new Date(m.created_at).toLocaleString("fr-FR", {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                    })}
                                </p>
                                {m.can_undo && (
                                    <button
                                        type="button"
                                        disabled={busy || loading}
                                        className="btn btn-sm btn-outline min-h-11 mt-2"
                                        onClick={() => void undo(m.id)}
                                    >
                                        <Undo2 size={16} /> Annuler cette sortie
                                    </button>
                                )}
                            </li>
                        ))}
                    </ol>
                    {loading && <span className="loading loading-spinner m-4" />}
                    {page.before && !loading && (
                        <button
                            type="button"
                            className="btn btn-block"
                            disabled={busy}
                            onClick={() => void load(page.before!)}
                        >
                            Voir les mouvements précédents
                        </button>
                    )}
                </div>
            </FridgeDialog>
        </>
    );
}

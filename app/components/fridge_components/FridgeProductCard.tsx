import type { FridgeItemLite, FridgeRecap } from "~/types/fridges";
import { formatDate } from "~/tools/formater";
import { useState } from "react";
import { calendarDay } from "./inventory";

export default function FridgeProductCard({
    item,
    onEdit,
    onDelete,
    onMove,
    availableFridges,
    isBusy = false,
}: {
    item: FridgeItemLite;
    onEdit: (item: FridgeItemLite) => void;
    onDelete: (item: FridgeItemLite) => void;
    onMove: (item: FridgeItemLite, newFridgeId: number) => Promise<void>;
    availableFridges: FridgeRecap[];
    isBusy?: boolean;
}) {
    const [moveError, setMoveError] = useState("");
    const [moving, setMoving] = useState(false);
    const [destination, setDestination] = useState("");
    const [saving, setSaving] = useState(false);
    const choices = availableFridges.filter((f) => f.fridge_id !== item.fridge_id);
    const selected = choices.find((f) => String(f.fridge_id) === destination);
    const start = item.added_at ? calendarDay(new Date(item.added_at)) : NaN;
    const end = item.expiration_date ? Date.parse(item.expiration_date) : NaN;
    const today = calendarDay(new Date());
    const busy = saving || isBusy;

    return (
        <div className="space-y-3 border-t border-base-content/10 pt-3" aria-busy={saving}>
            <div className="text-xs text-base-content/75 flex justify-between flex-wrap gap-2">
                {item.added_at && <span>Ajouté le {formatDate(item.added_at)}</span>}
                {item.expiration_date && (
                    <span>Échéance le {item.expiration_date.split("-").reverse().join("/")}</span>
                )}
            </div>
            {end > start && (
                <progress
                    className="progress progress-primary h-1 w-full"
                    aria-label="Temps écoulé avant échéance"
                    value={Math.min(1, Math.max(0, (today - start) / (end - start)))}
                    max={1}
                />
            )}
            {item.comment && (
                <p className="whitespace-pre-wrap rounded-xl bg-base-200 p-3 text-sm">{item.comment}</p>
            )}
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    className="btn btn-sm min-h-11 flex-auto"
                    disabled={busy}
                    onClick={() => onEdit(item)}
                >
                    Modifier
                </button>
                {choices.length > 0 && (
                    <button
                        type="button"
                        className="btn btn-sm min-h-11 flex-auto"
                        aria-expanded={moving}
                        disabled={busy}
                        onClick={() => setMoving(!moving)}
                    >
                        Déplacer
                    </button>
                )}
                <button
                    type="button"
                    className="btn btn-sm min-h-11 btn-ghost text-error flex-auto"
                    disabled={busy}
                    onClick={() => onDelete(item)}
                >
                    Supprimer
                </button>
            </div>
            {moving && (
                <form
                    className="space-y-2 bg-base-200 rounded-xl p-3"
                    onSubmit={async (e) => {
                        e.preventDefault();
                        if (!selected || busy) return;
                        setMoveError("");
                        setSaving(true);
                        try {
                            await onMove(item, selected.fridge_id);
                        } catch {
                            setMoveError(
                                "Déplacement impossible. Vérifie le lot et le frigo de destination.",
                            );
                        } finally {
                            setSaving(false);
                        }
                    }}
                >
                    {moveError && (
                        <p role="alert" className="text-sm text-error">
                            {moveError}
                        </p>
                    )}
                    <label className="block text-sm font-medium">
                        Frigo de destination
                        <select
                            required
                            disabled={busy}
                            value={selected ? destination : ""}
                            onChange={(e) => setDestination(e.target.value)}
                            className="select mt-1 w-full"
                        >
                            <option value="">Choisir un frigo</option>
                            {choices.map((f) => (
                                <option key={f.fridge_id} value={f.fridge_id}>
                                    {f.fridge_name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <div className="flex justify-end gap-2 flex-wrap">
                        <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => setMoving(false)}
                        >
                            Annuler
                        </button>
                        <button className="btn btn-primary" disabled={busy || !selected}>
                            Déplacer le lot
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}

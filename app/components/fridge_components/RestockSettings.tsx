import { ChevronDown, ShoppingBasket } from "lucide-react";
import { useState } from "react";
import { apiClient } from "~/api/apiClient";

export function RestockSettings({ productId }: { productId: number }) {
    const [open, setOpen] = useState(false);
    const [enabled, setEnabled] = useState(true);
    const [threshold, setThreshold] = useState("0");
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const url = `/fridge_preferences/${productId}`;

    async function toggle() {
        setNotice("");
        if (open) return setOpen(false);
        setBusy(true);
        try {
            const { data } = await apiClient.get<{
                suggest_restock: boolean;
                minimum_quantity: number | null;
            }>(url);
            setEnabled(data.suggest_restock);
            setThreshold(String(data.minimum_quantity ?? 0));
            setOpen(true);
        } catch {
            setNotice("Chargement des préférences impossible.");
        } finally {
            setBusy(false);
        }
    }

    async function save() {
        setBusy(true);
        try {
            await apiClient.patch(url + "/restock", {
                suggest_restock: enabled,
                minimum_quantity: Number(threshold),
            });
            setNotice("Préférences du foyer enregistrées.");
            setOpen(false);
        } catch {
            setNotice("Impossible d’enregistrer ces préférences.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div aria-busy={busy} className="rounded-2xl border border-base-content/10 bg-base-100 p-3 shadow-sm">
            <button
                type="button"
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-base-200 cursor-pointer"
                disabled={busy}
                aria-expanded={open}
                onClick={() => void toggle()}
            >
                <ShoppingBasket size={20} className="shrink-0 text-primary" />
                <span className="flex-1 font-semibold">Quand proposer de racheter ce produit ?</span>
                <ChevronDown size={18} className={open ? "rotate-180" : ""} />
            </button>
            {open && (
                <form
                    className="space-y-3 border-t border-base-content/10 pt-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void save();
                    }}
                >
                    <p className="text-sm">
                        Après une sortie ou un passage à « Presque fini », NestBoard peut proposer un rachat.
                        Le contenant presque fini reste en stock, mais ne compte pas dans la réserve.
                        L’ajout aux courses demande toujours une confirmation.
                    </p>
                    <label className="flex items-center gap-3 font-medium">
                        <input
                            type="checkbox"
                            className="toggle toggle-primary"
                            checked={enabled}
                            disabled={busy}
                            onChange={(e) => setEnabled(e.target.checked)}
                        />
                        Activer les suggestions pour la maison
                    </label>
                    {enabled && (
                        <label className="flex items-center justify-between gap-2 flex-wrap text-sm">
                            Seuil de réserve
                            <input
                                className="input w-24"
                                type="number"
                                min={0}
                                max={2147483647}
                                required
                                value={threshold}
                                disabled={busy}
                                onChange={(e) => setThreshold(e.target.value)}
                            />
                        </label>
                    )}
                    <p aria-live="polite" className="rounded-xl bg-primary/5 p-3 text-sm">
                        {!enabled
                            ? "Aucune suggestion de rachat pour ce produit."
                            : threshold === ""
                              ? "Choisis 0 pour attendre la dernière unité."
                              : Number(threshold) === 0
                                ? "La suggestion apparaîtra quand le stock sera épuisé ou quand le dernier contenant passera à « Presque fini »."
                                : `La suggestion apparaîtra s’il reste ${threshold} unité${Number(threshold) > 1 ? "s" : ""} ou moins en réserve, tous frigos confondus.`}
                    </p>
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                        Enregistrer les préférences
                    </button>
                </form>
            )}
            <p role="status" className="text-sm">
                {notice}
            </p>
        </div>
    );
}

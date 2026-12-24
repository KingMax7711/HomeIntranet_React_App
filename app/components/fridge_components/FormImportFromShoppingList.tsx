import { capitalizeAllWords } from "~/tools/formater";
import axios from "axios";
import { useEffect, useState } from "react";
import { apiClient } from "~/api/apiClient";
import type { FridgeRecap } from "~/types/fridges";

import type { Purchase } from "~/types/fridges";

export const purchaseDate = (list: Purchase) =>
    list.closed_at ? new Date(list.closed_at).toLocaleDateString("fr-FR") : "Date inconnue";

type Row = {
    shopping_list_item_id: number;
    name: string;
    quantity: number;
    existing: number;
    ignored: boolean;
    fridge_id: number | null;
    units_per_package: number;
    tracking_mode: "unit" | "visual";
};
type Draft = Row & {
    action: "import" | "later" | "ignore";
    expiration_date: string;
    comment: string;
    remember: boolean;
};
type Props = {
    fridges: FridgeRecap[];
    lists: Purchase[];
    initialId?: number;
    onImported: (ids: number[]) => Promise<void>;
    onCloseRequested: () => void;
};

export default function FormImportFromShoppingList({
    fridges,
    lists,
    initialId,
    onImported,
    onCloseRequested,
}: Props) {
    const [chosenId, setId] = useState(initialId);
    const id = chosenId ?? lists[0]?.id;
    const [items, setItems] = useState<Draft[]>([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [reload, setReload] = useState(0);
    const list = lists.find((entry) => entry.id === id);
    const fallback = fridges.find((f) => f.fridge_main)?.fridge_id ?? fridges[0]?.fridge_id;

    useEffect(() => {
        if (!id) return;
        let active = true;
        setLoading(true);
        setError("");
        setItems([]);
        apiClient
            .get<Row[]>(`/fridge_imports/preview/${id}`)
            .then(({ data }) => {
                if (!active) return;
                setItems(
                    data.map((row) => ({
                        ...row,
                        action: row.ignored ? "later" : "import",
                        fridge_id: fridges.some((f) => f.fridge_id === row.fridge_id)
                            ? row.fridge_id
                            : (fallback ?? null),
                        expiration_date: "",
                        comment: "",
                        remember: true,
                    })),
                );
            })
            .catch(() => {
                if (active) setError("Impossible de charger ces courses.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [id, reload, fallback, fridges]);

    const update = (row: Draft, change: Partial<Draft>) =>
        setItems((items) => items.map((item) => (item === row ? { ...item, ...change } : item)));
    const selected = items.filter((row) => row.action === "import");
    const ignored = items.filter((row) => row.action === "ignore");
    const total = selected.reduce((sum, row) => sum + row.quantity * row.units_per_package, 0);

    async function confirm() {
        if (busy || !id || (!selected.length && !ignored.length)) return;
        setBusy(true);
        setError("");
        try {
            const response = await apiClient.post<{ fridge_ids: number[] }>("/fridge_imports/confirm", {
                shopping_list_id: id,
                items: items
                    .filter((row) => row.action !== "later")
                    .map((row) => ({
                        shopping_list_item_id: row.shopping_list_item_id,
                        action: row.action,
                        ...(row.action === "import"
                            ? {
                                  fridge_id: row.fridge_id,
                                  units_per_package: row.units_per_package,
                                  tracking_mode: row.tracking_mode,
                                  expiration_date: row.expiration_date || null,
                                  comment: row.comment.trim() || null,
                                  remember: row.remember,
                              }
                            : {}),
                    })),
            });
            onCloseRequested();
            await onImported(response.data.fridge_ids);
        } catch (e) {
            const detail = axios.isAxiosError(e) ? e.response?.data?.detail : null;
            setError(
                typeof detail === "string"
                    ? detail
                    : "Confirmation impossible. Recharge la liste pour vérifier le stock.",
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <form
            aria-busy={busy}
            className="space-y-4"
            onSubmit={(event) => {
                event.preventDefault();
                void confirm();
            }}
        >
            {!lists.length ? (
                <p>Aucun achat à ranger pour le moment.</p>
            ) : (
                <>
                    <select
                        aria-label="Liste de courses"
                        className="select w-full bg-base-100"
                        value={id}
                        disabled={busy}
                        onChange={(event) => {
                            setItems([]);
                            setId(Number(event.target.value));
                        }}
                    >
                        {lists.map((entry) => (
                            <option key={entry.id} value={entry.id}>
                                {purchaseDate(entry)} · n° {entry.id} · {entry.remaining} à ranger ·{" "}
                                {entry.ignored} ignoré(s)
                            </option>
                        ))}
                    </select>
                    {list?.legacy && (
                        <p className="alert alert-warning text-sm">
                            Achat antérieur au suivi des imports. Vérifie les produits déjà rangés avant de
                            valider.
                        </p>
                    )}
                    {loading && <span className="loading loading-spinner" />}
                    {!loading && !items.length && !error && <p>Cette liste est déjà traitée.</p>}
                    {!fridges.length && <p>Crée un frigo avant de ranger tes achats.</p>}
                    {items.map((row) => (
                        <fieldset
                            disabled={busy}
                            key={row.shopping_list_item_id}
                            className="bg-base-100 rounded-2xl border border-base-content/10 shadow-sm p-3 sm:p-4 space-y-3 min-w-0"
                        >
                            <div className="flex flex-wrap justify-between gap-2">
                                <label className="flex gap-2 items-center font-semibold">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-primary"
                                        checked={row.action === "import"}
                                        onChange={(event) =>
                                            update(row, { action: event.target.checked ? "import" : "later" })
                                        }
                                    />
                                    {capitalizeAllWords(row.name)} × {row.quantity}
                                </label>
                                {!row.ignored && (
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-ghost"
                                        onClick={() =>
                                            update(row, {
                                                action: row.action === "ignore" ? "later" : "ignore",
                                            })
                                        }
                                    >
                                        {row.action === "ignore" ? "Annuler le choix" : "Ignorer"}
                                    </button>
                                )}
                            </div>
                            <p className="text-sm opacity-75">
                                {row.existing} en stock dans la maison ·{" "}
                                {row.action === "import"
                                    ? "Nouveau lot"
                                    : row.action === "ignore"
                                      ? "Sera ignoré pour la maison"
                                      : row.ignored
                                        ? "Ignoré · Coche pour ranger"
                                        : "Reporté à plus tard"}
                            </p>
                            {row.action === "import" && (
                                <>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <label>
                                            Emplacement
                                            <select
                                                className="select w-full"
                                                required
                                                value={row.fridge_id ?? ""}
                                                onChange={(e) =>
                                                    update(row, { fridge_id: Number(e.target.value) })
                                                }
                                            >
                                                {fridges.map((f) => (
                                                    <option key={f.fridge_id} value={f.fridge_id}>
                                                        {f.fridge_name}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                        <label>
                                            Suivi
                                            <select
                                                className="select w-full"
                                                value={row.tracking_mode}
                                                onChange={(e) =>
                                                    update(row, {
                                                        tracking_mode:
                                                            e.target.value === "unit" ? "unit" : "visual",
                                                    })
                                                }
                                            >
                                                <option value="unit">À l’unité</option>
                                                <option value="visual">À l’œil</option>
                                            </select>
                                        </label>
                                        <label>
                                            Unités par paquet
                                            <input
                                                type="number"
                                                min={1}
                                                required
                                                max={Math.floor(2147483647 / row.quantity)}
                                                className="input w-full"
                                                value={row.units_per_package || ""}
                                                onChange={(e) =>
                                                    update(row, { units_per_package: Number(e.target.value) })
                                                }
                                            />
                                        </label>
                                        <label>
                                            Péremption (facultative)
                                            <input
                                                type="date"
                                                className="input w-full"
                                                value={row.expiration_date}
                                                onChange={(e) =>
                                                    update(row, { expiration_date: e.target.value })
                                                }
                                            />
                                        </label>
                                    </div>
                                    <input
                                        className="input w-full"
                                        aria-label="Commentaire"
                                        placeholder="Commentaire facultatif"
                                        value={row.comment}
                                        onChange={(e) => update(row, { comment: e.target.value })}
                                    />
                                    <div className="flex flex-wrap justify-between gap-2">
                                        <label className="flex items-center gap-2 text-sm">
                                            <input
                                                type="checkbox"
                                                className="checkbox checkbox-sm"
                                                checked={row.remember}
                                                onChange={(e) => update(row, { remember: e.target.checked })}
                                            />
                                            Mémoriser le frigo, le suivi et les unités par paquet pour les prochains imports du foyer
                                        </label>
                                        <strong>
                                            {row.quantity} × {row.units_per_package} ={" "}
                                            {row.quantity * row.units_per_package} en plus
                                        </strong>
                                    </div>
                                </>
                            )}
                        </fieldset>
                    ))}
                    <div className="sticky bottom-0 z-10 border-t border-base-content/10 bg-base-200 py-3 space-y-2">
                        {error && (
                            <div role="alert">
                                {error}{" "}
                                <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() => setReload((x) => x + 1)}
                                >
                                    Recharger
                                </button>
                            </div>
                        )}
                        <button
                            className="btn btn-primary w-full h-auto py-3"
                            type="submit"
                            disabled={
                                loading ||
                                busy ||
                                (!selected.length && !ignored.length) ||
                                (!!selected.length && !fridges.length)
                            }
                        >
                            {busy
                                ? "Validation…"
                                : `Valider · +${total} en stock${ignored.length ? " · " + ignored.length + " à ignorer" : ""}`}
                        </button>
                    </div>
                </>
            )}
        </form>
    );
}

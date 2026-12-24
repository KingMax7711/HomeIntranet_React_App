import FridgeExport from "~/components/fridge_components/FridgeExport";
import { capitalizeAllWords } from "~/tools/formater";
import { useLocation } from "react-router";
import FridgeDialog from "~/components/fridge_components/FridgeDialog";
import {
    ListFilter,
    X,
    CalendarMinus,
    CalendarX,
    Clock3,
    Package,
    Plus,
    Search,
    Settings2,
    ShoppingBag,
    ShoppingBasket,
} from "lucide-react";
import { calendarDay, inventoryGroups, type Category } from "~/components/fridge_components/inventory";
import { useStore } from "zustand";
import { useAuthStore } from "~/stores/auth";
import { createFridgeStore } from "~/stores/fridge";
import type { StockExit, Purchase } from "~/types/fridges";
import FridgeHistory from "~/components/fridge_components/FridgeHistory";
import axios from "axios";
import type { FridgeItemLite, FridgeRecap } from "~/types/fridges";
import { apiClient } from "~/api/apiClient";
import { useMemo, useEffect, useRef, useState } from "react";
import FridgeRecapCard from "~/components/fridge_components/FridgeRecapCard";
import FormEditFridgeItem from "~/components/fridge_components/FormEditFridgeItem";
import FormManageFridges from "~/components/fridge_components/FormManageFridges";
import FormAddFridgeItem from "~/components/fridge_components/FormAddFridgeItem";
import FormImportFromShoppingList, {
    purchaseDate,
} from "~/components/fridge_components/FormImportFromShoppingList";

export function meta() {
    return [
        {
            title: "NestBoard - Frigo",
        },
    ];
}

export default function FridgeHome() {
    const user = useAuthStore((state) => state.user);
    if (!user) return null;
    return <HouseInventory key={`${user.id}:${user.house_id}`} houseId={user.house_id} />;
}

function HouseInventory({ houseId }: { houseId: number | null }) {
    const sync = useMemo(() => createFridgeStore(houseId), [houseId]);
    useEffect(sync.start, [sync]);
    const { inventory, status: fridgeRecapsStatus } = useStore(sync.store);
    const fridgeRecaps = inventory?.fridges ?? [];
    const lists = inventory?.pending ?? [];
    // Keep an open form on its original options, even when a remote edit arrives.
    const [formFridges, setFormFridges] = useState<FridgeRecap[]>([]);
    const [formLists, setFormLists] = useState<Purchase[]>([]);

    const [lastExit, setLastExit] = useState<StockExit | null>(null);
    const addItemDialogRef = useRef<HTMLDialogElement | null>(null);
    const manageFridgesDialogRef = useRef<HTMLDialogElement | null>(null);
    const importDialogRef = useRef<HTMLDialogElement | null>(null);
    const editDialogRef = useRef<HTMLDialogElement | null>(null);
    const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
    const [importRefreshToken, setImportRefreshToken] = useState(0);
    const editResolverRef = useRef<((value: FridgeItemLite | null) => void) | null>(null);
    const deleteResolverRef = useRef<((value: boolean) => void) | null>(null);
    const [selectedEditContext, setSelectedEditContext] = useState<{
        fridgeId: number;
        item: FridgeItemLite;
    } | null>(null);
    const [selectedDeleteContext, setSelectedDeleteContext] = useState<{
        fridgeId: number;
        item: FridgeItemLite;
    } | null>(null);

    const toSafeId = (value: unknown, fallback: number): number => {
        if (typeof value === "number" && Number.isFinite(value)) return value;
        if (typeof value === "string") {
            const parsed = Number(value);
            if (Number.isFinite(parsed)) return parsed;
        }
        return fallback;
    };

    const toSafeQuantity = (value: unknown): number => {
        if (typeof value === "number" && Number.isFinite(value)) return value;

        if (typeof value === "string") {
            const parsed = Number(value);
            if (Number.isFinite(parsed)) return parsed;
        }

        return 0;
    };

    const isValidDateInput = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

    const normalizeFridgeItem = (data: unknown, fallback: FridgeItemLite): FridgeItemLite => {
        const item = (data ?? {}) as any;

        const productName =
            typeof item.product_name === "string" && item.product_name.trim()
                ? item.product_name
                : typeof item.product?.name === "string" && item.product.name.trim()
                  ? item.product.name
                  : fallback.product_name;

        const addedAt =
            typeof item.added_at === "string"
                ? item.added_at
                : typeof item.created_at === "string"
                  ? item.created_at
                  : fallback.added_at;

        const expirationDate =
            typeof item.expiration_date === "string"
                ? item.expiration_date
                : item.expiration_date === null
                  ? null
                  : fallback.expiration_date;

        const comment =
            typeof item.comment === "string" ? item.comment : item.comment === null ? null : fallback.comment;

        return {
            ...fallback,
            version: item.version ?? fallback.version,
            tracking_mode: item.tracking_mode ?? fallback.tracking_mode,
            consumption_state: item.consumption_state ?? null,
            id: toSafeId(item.id ?? item.fridge_item_id, fallback.id),
            fridge_id: toSafeId(item.fridge_id ?? item.fridgeId, fallback.fridge_id),
            product_name: productName,
            quantity: toSafeQuantity(item.quantity ?? fallback.quantity),
            added_at: addedAt,
            expiration_date: expirationDate,
            comment,
        };
    };

    const openDialogAtTop = (dlg: HTMLDialogElement | null) => {
        if (!dlg) return;
        dlg.showModal();
        dlg.querySelector(".modal-box")?.scrollTo(0, 0);
    };

    const closeEditDialog = () => {
        editDialogRef.current?.close();
    };

    const handleEditDialogClose = () => {
        if (editResolverRef.current) {
            editResolverRef.current(null);
            editResolverRef.current = null;
        }
        setSelectedEditContext(null);
    };

    const closeDeleteDialog = () => {
        deleteDialogRef.current?.close();
    };

    const handleDeleteDialogClose = () => {
        if (deleteResolverRef.current) {
            deleteResolverRef.current(false);
            deleteResolverRef.current = null;
        }
        setSelectedDeleteContext(null);
    };

    const requestEditFridgeProduct = async (
        fridgeId: number,
        item: FridgeItemLite,
    ): Promise<FridgeItemLite | null> => {
        return await new Promise<FridgeItemLite | null>((resolve) => {
            editResolverRef.current = resolve;
            setSelectedEditContext({ fridgeId, item });
            openDialogAtTop(editDialogRef.current);
        });
    };

    const onEditFridgeProduct = async (
        fridgeId: number,
        item: FridgeItemLite,
    ): Promise<FridgeItemLite | null> => {
        const openedItem = await requestEditFridgeProduct(fridgeId, item);
        if (!openedItem) return null;

        return openedItem;
    };

    const handleMoveFridgeProduct = async (item: FridgeItemLite, newFridgeId: number): Promise<void> => {
        try {
            await apiClient.post<unknown>(`/fridge_items/move/${item.id}`, null, {
                params: {
                    new_fridge_id: newFridgeId,
                    version: item.version,
                },
            });

            await sync.refresh();
            return;
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? (error.response?.data?.detail ?? error.message)
                : "Une erreur est survenue pendant le déplacement.";
            console.error("Failed to move fridge item", error);
            throw new Error(String(message));
        }
    };

    const handleEditSubmit = async (values: {
        mode: "unit" | "visual";
        quantity: number;
        expirationDate: string;
        comment: string;
    }) => {
        if (!selectedEditContext) {
            throw new Error("Aucun article sélectionné.");
        }

        const payload: Record<string, unknown> = {
            fridge_id: selectedEditContext.fridgeId,
            tracking_mode: values.mode,
            version: selectedEditContext.item.version,
            expiration_date: null,
            quantity: values.quantity,
            comment: values.comment.trim().length > 0 ? values.comment.trim() : null,
        };

        const trimmedExpiration = values.expirationDate.trim();
        if (trimmedExpiration.length > 0) {
            if (!isValidDateInput(trimmedExpiration)) {
                throw new Error("La date de péremption doit être au format AAAA-MM-JJ.");
            }

            payload.expiration_date = trimmedExpiration;
        }

        try {
            const response = await apiClient.post<unknown>(
                `/fridge_items/update/${selectedEditContext.item.id}`,
                payload,
            );

            const updatedItem = normalizeFridgeItem(response.data, selectedEditContext.item);
            editResolverRef.current?.(updatedItem);
            editResolverRef.current = null;
            closeEditDialog();

            return;
        } catch (error) {
            const message = axios.isAxiosError(error)
                ? (error.response?.data?.detail ?? error.message)
                : "Une erreur est survenue pendant la mise à jour.";
            console.error("Failed to update fridge item", error);
            throw new Error(String(message));
        }
    };

    const onDeleteFridgeProduct = async (fridgeId: number, item: FridgeItemLite): Promise<boolean> => {
        return await new Promise<boolean>((resolve) => {
            deleteResolverRef.current = resolve;
            setDeleteError("");
            setSelectedDeleteContext({ fridgeId, item });
            openDialogAtTop(deleteDialogRef.current);
        });
    };

    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState("");
    const confirmDeleteFridgeProduct = async () => {
        if (deleting) return;
        if (!selectedDeleteContext) {
            deleteResolverRef.current?.(false);
            deleteResolverRef.current = null;
            closeDeleteDialog();
            return;
        }

        try {
            setDeleting(true);
            await apiClient.delete(`/fridge_items/${selectedDeleteContext.item.id}`, {
                params: { version: selectedDeleteContext.item.version },
            });
            deleteResolverRef.current?.(true);
            deleteResolverRef.current = null;
            closeDeleteDialog();
        } catch {
            setDeleteError("Suppression impossible. Vérifie que le lot n’a pas changé.");
            await sync.refresh();
        } finally {
            setDeleting(false);
        }
    };

    const [adding, setAdding] = useState(false);
    const handleGlobalAddArticle = () => {
        setAdding(true);
        setFormFridges([...fridgeRecaps]);
        openDialogAtTop(addItemDialogRef.current);
    };

    const [initialId, setInitialId] = useState<number>();
    const [hidden, setHidden] = useState(false);
    const [importError, setImportError] = useState("");
    const [processing, setProcessing] = useState(false);
    const suggestions = lists.filter((list) => list.suggest);
    const next = suggestions[0];

    const loadLists = async () => {
        setImportError("");
        await sync.refresh();
    };

    const ignoreList = async () => {
        if (
            !next ||
            processing ||
            !window.confirm(
                "Ignorer les articles restants de cette liste pour toute la maison ? Ils resteront accessibles par import manuel.",
            )
        )
            return;
        setProcessing(true);
        try {
            const { data } = await apiClient.get<{ shopping_list_item_id: number; ignored: boolean }[]>(
                `/fridge_imports/preview/${next.id}`,
            );
            const items = data
                .filter((row) => !row.ignored)
                .map((row) => ({
                    shopping_list_item_id: row.shopping_list_item_id,
                    action: "ignore",
                }));
            if (items.length)
                await apiClient.post("/fridge_imports/confirm", {
                    shopping_list_id: next.id,
                    items,
                });
            await loadLists();
        } catch {
            setImportError("Liste modifiée ou indisponible. Actualise les suggestions.");
        } finally {
            setProcessing(false);
        }
    };

    const handleImportFromShoppingList = (id?: number) => {
        setFormFridges([...fridgeRecaps]);
        setFormLists(lists);
        setInitialId(id);
        setImportRefreshToken((current) => current + 1);
        openDialogAtTop(importDialogRef.current);
    };

    const handleGlobalEditFridge = () => {
        setFormFridges([...fridgeRecaps]);
        openDialogAtTop(manageFridgesDialogRef.current);
    };

    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<number | null>(null);
    const location = useLocation();
    const action = location.state?.fridgeAction;
    const target = location.state?.notification;
    const [scope, setScope] = useState<Set<number> | null>(null);
    const [detail, setDetail] = useState<number | null>(null);
    const [notice, setNotice] = useState("");
    const [filter, setFilter] = useState<"all" | "soon" | "expired">(
        action === "soon" || action === "expired" ? action : "all",
    );
    const openedFromHome = useRef<string | null>(null);
    useEffect(() => {
        if (!inventory || openedFromHome.current === location.key) return;
        openedFromHome.current = location.key;
        setScope(null);
        setDetail(null);
        setNotice("");
        if (target) {
            setFilter("all");
            setQuery("");
            setSelected(null);
            if (target.stockAlert) return;
            if (Array.isArray(target.lotIds)) {
                const ids = new Set<number>(target.lotIds);
                setScope(ids);
                if (target.details && ids.size === 1) setDetail(target.lotIds[0]);
            } else if (lists.some(list => list.id === target.listId) && fridgeRecaps.length) {
                handleImportFromShoppingList(target.listId);
            } else {
                setNotice(fridgeRecaps.length ? "Cette liste n’est plus disponible à l’import." :
                    "Crée un frigo avant de lancer cet import.");
            }
            return;
        }
        if (action === "manage" && !fridgeRecaps.length) handleGlobalEditFridge();
        if (action === "add" && fridgeRecaps.length) handleGlobalAddArticle();
        if (action === "import" && fridgeRecaps.length && next) handleImportFromShoppingList(next.id);
    }, [inventory, action, next, fridgeRecaps.length, location.key, target]);
    const [today, setToday] = useState(() => calendarDay(new Date()));
    useEffect(() => {
        const update = () => setToday(calendarDay(new Date()));
        const timer = window.setInterval(update, 30000);
        document.addEventListener("visibilitychange", update);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", update);
        };
    }, []);
    const active = fridgeRecaps.some((f) => f.fridge_id === selected) ? selected : null;
    const scopedFridges = useMemo(() => scope ? fridgeRecaps.map(fridge => ({
        ...fridge, items: fridge.items.filter(lot => scope.has(lot.id)),
    })) : fridgeRecaps, [scope, fridgeRecaps]);
    const remaining = scopedFridges.reduce((n, fridge) => n + fridge.items.length, 0);
    const groups = useMemo(
        () => inventoryGroups(scopedFridges, active, query, today),
        [scopedFridges, active, query, today],
    );
    const sections = [
        { key: "soon", title: "À consommer en priorité", icon: Clock3, color: "text-warning" },
        { key: "expired", title: "Date dépassée", icon: CalendarX, color: "text-error" },
        { key: "stock", title: "Autres produits", icon: Package, color: "text-primary" },
        { key: "undated", title: "Sans date", icon: CalendarMinus, color: "text-base-content/60" },
    ] as const;
    const visible = (key: Category) => filter === "all" || filter === key;
    const counters = [
        { key: "all", label: "Produits", icon: Package },
        { key: "soon", label: "À consommer vite", icon: Clock3 },
        { key: "expired", label: "Date dépassée", icon: CalendarX },
    ] as const;

    return (
        <div className="mx-auto max-w-5xl space-y-4 py-4">
            {(notice || scope) && (
                <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                    <div className="min-w-0 flex-1 basis-56">
                        <h2 className="flex items-center gap-2 font-bold text-primary">
                            <ListFilter size={19} aria-hidden />
                            {scope ? "Filtre actif · Notification" : "Import indisponible"}
                        </h2>
                        <p className="mt-1 text-sm">
                            {notice || (remaining === 0
                                ? "Les lots de cette notification ne sont plus en stock. Les autres produits sont masqués."
                                : "Seuls les lots de cette notification sont affichés. Les autres produits sont masqués.")}
                        </p>
                        {scope && remaining > 0 && remaining < scope.size && (
                            <p className="mt-1 text-xs opacity-80">{remaining} sur {scope.size} encore en stock</p>
                        )}
                    </div>
                    <button className="btn btn-primary w-full sm:w-auto" onClick={() => {
                        setScope(null); setDetail(null); setNotice(""); setQuery(""); setSelected(null); setFilter("all");
                    }}>{scope && <X size={16} aria-hidden />} Voir tout le stock</button>
                </div>
            )}
            <div className="rounded-2xl bg-base-200 p-3 sm:p-5 shadow-md space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="mr-auto">
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Frigo</h1>
                        {fridgeRecapsStatus === "loaded" && (
                            <span className="flex items-center gap-1.5 text-xs text-base-content/70">
                                <span className="size-2 rounded-full bg-success" />
                                Synchronisé
                            </span>
                        )}
                    </div>
                    <button
                        className="btn btn-sm sm:btn-md min-h-10"
                        disabled={!fridgeRecaps.length}
                        onClick={() => handleImportFromShoppingList()}
                    >
                        <ShoppingBasket size={17} />
                        Importer
                    </button>
                    <button
                        className="btn btn-primary btn-sm sm:btn-md min-h-10"
                        disabled={!fridgeRecaps.length}
                        onClick={handleGlobalAddArticle}
                    >
                        <Plus size={17} />
                        Ajouter
                    </button>
                </div>
                {(fridgeRecapsStatus === "recovering" || fridgeRecapsStatus === "error") && (
                    <div role="status" className="alert alert-warning">
                        {inventory
                            ? "Connexion interrompue. Dernier stock connu affiché."
                            : "Synchronisation indisponible."}
                        <button className="btn btn-sm min-h-10" onClick={() => void sync.refresh()}>
                            Réessayer
                        </button>
                    </div>
                )}
                {importError && (
                    <div role="alert" className="alert alert-warning">
                        {importError}
                        <button className="btn btn-sm min-h-10" onClick={() => void loadLists()}>
                            Actualiser
                        </button>
                    </div>
                )}
                {next && fridgeRecaps.length > 0 && !hidden && (
                    <div className="relative flex flex-wrap gap-3 items-center p-4 sm:pr-14 bg-primary/5 border border-primary/15 rounded-box">
                        <ShoppingBag className="text-primary" />
                        <div className="flex-1 min-w-0 basis-48 pr-9 sm:pr-0">
                            <h2 className="font-bold">
                                {next.remaining} produit{next.remaining > 1 ? "s" : ""} à ranger
                            </h2>
                            <p className="text-sm">
                                Courses du {purchaseDate(next)}
                                {suggestions.length > 1 && ` · ${suggestions.length} listes en attente`}
                            </p>
                        </div>
                        <button
                            className="btn btn-primary btn-sm min-h-10"
                            disabled={processing}
                            onClick={() => handleImportFromShoppingList(next.id)}
                        >
                            Ranger mes courses
                        </button>
                        <button
                            className="btn btn-ghost btn-sm min-h-10"
                            disabled={processing}
                            onClick={() => void ignoreList()}
                        >
                            Ignorer
                        </button>
                        <button
                            className="btn btn-ghost btn-circle absolute top-1 right-1 size-11"
                            aria-label="Plus tard"
                            onClick={() => setHidden(true)}
                        >
                            <X size={18} />
                        </button>
                    </div>
                )}

                {fridgeRecapsStatus === "loading" && (
                    <p role="status">
                        <span className="loading loading-spinner loading-sm" /> Chargement des frigos…
                    </p>
                )}
                {inventory && fridgeRecaps.length > 0 && (
                    <div className="grid grid-cols-3 divide-x divide-base-content/10 overflow-hidden rounded-xl border border-base-content/10 bg-base-100">
                        {counters.map(({ key, label, icon: Icon }) => (
                            <button
                                key={key}
                                aria-pressed={filter === key}
                                onClick={() => setFilter(filter === key ? "all" : key)}
                                className="flex flex-col sm:flex-row gap-1 sm:gap-2 items-center justify-center px-1 py-3 text-xs sm:text-sm hover:bg-primary/5 aria-pressed:bg-primary/5 aria-pressed:shadow-[inset_0_-3px_var(--color-primary)] focus-visible:-outline-offset-2"
                            >
                                <Icon className="hidden sm:block text-primary" size={19} />
                                <strong className="text-xl">
                                    {key === "all"
                                        ? groups.length
                                        : groups.filter((g) => g.category === key).length}
                                </strong>
                                {label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {inventory && (
                <div className="rounded-2xl bg-base-200 p-3 sm:p-5 shadow-md space-y-5">
                    <div className="flex flex-wrap items-center gap-2">
                        {fridgeRecaps.length > 0 && (
                            <label className="input flex-auto w-full sm:w-56 min-w-0">
                                <Search size={17} className="opacity-60" />
                                <input
                                    type="search"
                                    aria-label="Rechercher un produit"
                                    placeholder={scope ? "Rechercher dans la notification…" : "Rechercher un produit…"}
                                    value={query}
                                    onChange={(event) => setQuery(event.target.value)}
                                />
                            </label>
                        )}
                        <FridgeHistory last={lastExit} dismiss={setLastExit} onRefresh={sync.refresh} />
                        {fridgeRecaps.length > 0 && (
                            <FridgeExport
                                key={location.key}
                                houseId={houseId}
                                fridges={scopedFridges}
                                active={active}
                                fromNotification={!!scope}
                                today={today}
                                offline={fridgeRecapsStatus === "recovering"}
                            />
                        )}
                        <button className="btn btn-sm min-h-10" onClick={handleGlobalEditFridge}>
                            <Settings2 size={16} />
                            {fridgeRecaps.length ? "Gérer mes frigos" : "Créer un frigo"}
                        </button>
                    </div>
                    {fridgeRecaps.length > 0 && (
                        <div role="group" aria-label="Filtrer par frigo" className="flex flex-wrap gap-2">
                            {[{ fridge_id: null, fridge_name: "Tous les frigos" }, ...fridgeRecaps].map(
                                (f) => (
                                    <button
                                        key={f.fridge_id ?? "all"}
                                        aria-pressed={active === f.fridge_id}
                                        className="btn btn-sm min-h-10 h-auto max-w-full break-all rounded-full aria-pressed:btn-primary"
                                        onClick={() => setSelected(f.fridge_id)}
                                    >
                                        {f.fridge_name}
                                    </button>
                                ),
                            )}
                        </div>
                    )}
                    {sections.map(({ key, title, icon: Icon, color }) => {
                        const rows = groups.filter((g) => g.category === key);
                        if (!visible(key) || !rows.length) return null;
                        return (
                            <section key={key} className="space-y-3">
                                <h2 className="flex items-center gap-2 font-bold">
                                    <Icon size={19} className={color} />
                                    {title}
                                    <span className="badge badge-sm">{rows.length}</span>
                                    <span className="h-px flex-1 bg-base-content/10" />
                                </h2>
                                <div className="grid items-stretch gap-3 md:grid-cols-2">
                                    {rows.map(({ fridge, lots }) => (
                                        <FridgeRecapCard
                                            openDetails={detail !== null && lots.some(lot => lot.id === detail)}
                                            onOpened={() => setDetail(null)}
                                            today={today}
                                            key={
                                                fridge.fridge_id +
                                                ":" +
                                                (lots[0].product_id ?? "lot-" + lots[0].id) +
                                                ":" +
                                                lots[0].tracking_mode
                                            }
                                            fridgeRecap={fridge}
                                            products={lots}
                                            loadProducts={sync.refresh}
                                            onEditProduct={onEditFridgeProduct}
                                            onDeleteProduct={onDeleteFridgeProduct}
                                            availableFridges={fridgeRecaps}
                                            onMoveProduct={handleMoveFridgeProduct}
                                            onExit={setLastExit}
                                        />
                                    ))}
                                </div>
                            </section>
                        );
                    })}
                    {(!scope || remaining > 0) && !groups.some((g) => visible(g.category)) && (
                        <div role="status" className="text-center py-6 space-y-3">
                            <p>
                                {!fridgeRecaps.length
                                    ? "Crée ton premier frigo pour commencer à ranger tes courses."
                                    : scope
                                      ? "Aucun lot de la notification ne correspond à cette sélection."
                                    : query || filter !== "all"
                                      ? "Aucun produit ne correspond à ces filtres."
                                      : active === null
                                        ? "Tes frigos sont vides."
                                        : "Ce frigo est vide."}
                            </p>
                            {(query || filter !== "all" || active !== null) && (
                                <button
                                    className="btn btn-sm"
                                    onClick={() => {
                                        setQuery("");
                                        setFilter("all");
                                        setSelected(null);
                                    }}
                                >
                                    Tout afficher
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            <FridgeDialog title="Gérer mes frigos" dialog={manageFridgesDialogRef}>
                <FormManageFridges
                    fridges={formFridges}
                    refreshFridgeRecaps={async () => {
                        await sync.refresh();
                        const current = sync.store.getState();
                        if (current.status !== "loaded" || !current.inventory) {
                            throw new Error("Impossible de synchroniser les frigos.");
                        }
                        return current.inventory.fridges;
                    }}
                    onCloseRequested={() => {
                        manageFridgesDialogRef.current?.close();
                    }}
                />
            </FridgeDialog>

            <FridgeDialog
                title="Ajouter un produit"
                dialog={addItemDialogRef}
                onClose={() => setAdding(false)}
            >
                {adding && (
                    <FormAddFridgeItem
                        fridges={formFridges}
                        onCreated={sync.refresh}
                        onCloseRequested={() => {
                            addItemDialogRef.current?.close();
                        }}
                    />
                )}
            </FridgeDialog>

            <FridgeDialog
                title="Ranger mes courses"
                dialog={importDialogRef}
                onClose={() => setImportRefreshToken(0)}
            >
                {importRefreshToken > 0 && (
                    <FormImportFromShoppingList
                        fridges={formFridges}
                        key={importRefreshToken}
                        initialId={initialId}
                        lists={formLists}
                        onImported={loadLists}
                        onCloseRequested={() => {
                            importDialogRef.current?.close();
                        }}
                    />
                )}
            </FridgeDialog>

            <FridgeDialog title="Modifier le lot" dialog={editDialogRef} onClose={handleEditDialogClose}>
                <FormEditFridgeItem item={selectedEditContext?.item ?? null} onSubmit={handleEditSubmit} />
            </FridgeDialog>

            <FridgeDialog
                title="Supprimer le lot ?"
                dialog={deleteDialogRef}
                onClose={handleDeleteDialogClose}
            >
                {selectedDeleteContext && (
                    <div className="rounded-2xl bg-base-100 p-4 space-y-1">
                        <p className="font-semibold">
                            {capitalizeAllWords(selectedDeleteContext.item.product_name)} × {selectedDeleteContext.item.quantity}
                        </p>
                        <p className="text-sm">
                            {selectedDeleteContext.item.expiration_date?.split("-").reverse().join("/") ??
                                "Sans date"}
                        </p>
                    </div>
                )}
                <p className="mt-3 text-sm">
                    Le lot entier sera retiré du frigo. Cette action est définitive.
                </p>
                {deleteError && (
                    <p role="alert" className="text-error text-sm">
                        {deleteError}
                    </p>
                )}
                <div aria-busy={deleting} className="mt-5 flex flex-wrap items-center justify-end gap-3">
                    <button
                        type="button"
                        disabled={deleting}
                        className="btn btn-ghost"
                        onClick={closeDeleteDialog}
                    >
                        Annuler
                    </button>
                    <button
                        type="button"
                        disabled={deleting}
                        className="btn btn-error"
                        onClick={() => void confirmDeleteFridgeProduct()}
                    >
                        {deleting ? "Suppression…" : "Supprimer le lot"}
                    </button>
                </div>
            </FridgeDialog>
        </div>
    );
}

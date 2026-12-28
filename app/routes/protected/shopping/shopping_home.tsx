import { FileUp } from "lucide-react";
import ShoppingExport from "~/components/shopping_components/export/ShoppingExport";
import { ErrorNotice } from "~/components/ErrorNotice";
import { useActionError } from "~/components/action-errors";
import { apiErrorMessage } from "~/api/errors";
import type { Route } from "./+types/shopping_home";
import { useShoppingListStore } from "../../../stores/shopping_list";
import ShoppingListInfo from "~/components/shopping_components/ShoppingListInfo";
import ShoppingListPreparationItemCard from "~/components/shopping_components/ShoppingListPreparationItemCard";
import LastShoppingListInfoCard from "~/components/shopping_components/LastShoppingListInfoCard";
import type { ShoppingListItemDetailed } from "~/stores/shopping_list";
import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { apiClient } from "~/api/apiClient";
import type { ShoppingListView } from "~/stores/shopping_list";
import FormAjoutArticle from "~/components/shopping_components/FormAjoutArticle";
import FormEditArticle from "~/components/shopping_components/FormEditArticle";
import ProductRedirectCard from "~/components/shopping_components/ProductRedirectCard";
import { useNavigate } from "react-router";
import type { MallBase } from "~/types/mall";
import { sortByCustomSortIndex } from "~/tools/formater";

export function meta({}: Route.MetaArgs) {
    return [
        { title: "NestBoard - Shopping" },
        { name: "description", content: "Page de shopping" },
    ];
}

export default function ShoppingHome() {
    const reportError = useActionError();
    const shoppingList = useShoppingListStore((state) => state.view);
    const shoppingListRefresh = useShoppingListStore((state) => state.forceSync);
    const navigate = useNavigate();

    const [lastList, setLastList] = useState<ShoppingListView | null>(null);
    const [lastRetry, setLastRetry] = useState(0);
    const [lastListStatus, setLastListStatus] = useState<
        "idle" | "loading" | "loaded" | "none" | "error"
    >("idle");

    const [malls, setMalls] = useState<MallBase[]>([]);
    const [mallRetry, setMallRetry] = useState(0);
    const [mallsStatus, setMallsStatus] = useState<
        "idle" | "loading" | "loaded" | "error"
    >("idle");

    const [selectedMallId, setSelectedMallId] = useState<number | null>(null);

    const addDialogRef = useRef<HTMLDialogElement | null>(null);
    const editDialogRef = useRef<HTMLDialogElement | null>(null);
    const [selectedItem, setSelectedItem] = useState<ShoppingListItemDetailed | null>(
        null,
    );

    const items = useMemo(() => {
        const list = shoppingList?.items;
        return Array.isArray(list) ? list : [];
    }, [shoppingList]);

    const sortedItems = useMemo(() => sortByCustomSortIndex(items), [items]);

    const checkShoppingListStatus = useEffect(() => {
        if (shoppingList?.status === "in_progress") {
            navigate("/shopping_in_progress");
        }
    }, [shoppingList, navigate]);

    const oldListid = useMemo(() => {
        return lastList?.id;
    }, [lastList]);

    const openDialogAtTop = (
        dlg: HTMLDialogElement | null,
        options?: { focusSelector?: string },
    ) => {
        if (!dlg) return;
        dlg.showModal();

        const focusSelector = options?.focusSelector;
        const run = () => {
            const box = dlg.querySelector<HTMLElement>(".modal-box");
            box?.scrollTo({ top: 0 });
            try {
                dlg.focus();
            } catch {
                // ignore
            }
            if (focusSelector) {
                const el = dlg.querySelector<HTMLElement>(focusSelector);
                try {
                    (el as any)?.focus?.({ preventScroll: true });
                } catch {
                    el?.focus();
                }
            }
            box?.scrollTo({ top: 0 });
        };

        requestAnimationFrame(() => {
            run();
            // iOS/Chrome: relayout après showModal + focus
            setTimeout(run, 50);
        });
    };

    const handleOpenAdd = () => {
        openDialogAtTop(addDialogRef.current, {
            focusSelector: "",
        });
    };

    const handleOpenEdit = (item: ShoppingListItemDetailed) => {
        setSelectedItem(item);
        openDialogAtTop(editDialogRef.current);
    };

    const handleDelete = (item: ShoppingListItemDetailed) => {
        const idToDelete = item.id;
        if (idToDelete === undefined) return;
        (async () => {
            try {
                await apiClient.delete(`/shopping_list_items/delete/${idToDelete}`);
                void shoppingListRefresh().catch(() => undefined);
            } catch (e) {
                reportError(apiErrorMessage(e, "Impossible de supprimer l’article."));
            }
        })();
    };

    const [starting, setStarting] = useState(false);
    const [startError, setStartError] = useState("");
    const startLock = useRef(false);

    const handleStartShopping = async () => {
        if (!shoppingList || startLock.current) return;
        startLock.current = true;
        setStarting(true);
        setStartError("");
        const id = shoppingList.id;
        try {
            // Le foyer peut avoir changé de liste pendant le compte à rebours.
            const current = await shoppingListRefresh();
            if (!current || current.id !== id || current.status === "completed") {
                setStartError("Cette liste est terminée. Vérifie la liste actuelle avant de démarrer.");
                return;
            }
            if (current.status === "in_progress") return;
            await apiClient.post(`/shopping_lists/set_in_progress/${id}`);
            // La redirection existante attend que le store confirme le statut.
            await shoppingListRefresh().catch(() => undefined);
        } catch (error) {
            const code = axios.isAxiosError(error) ? error.response?.status : undefined;
            if (code === 409 || code === 400 || code === 404) {
                setStartError("La liste a changé. Vérifie les courses en cours avant de réessayer.");
                await shoppingListRefresh().catch(() => undefined);
            } else {
                setStartError(apiErrorMessage(error, "Impossible de confirmer le démarrage. Vérifie les courses en cours."));
            }
        } finally {
            startLock.current = false;
            setStarting(false);
        }
    };

    const handleCreateFreshList = () => {
        if (!selectedMallId) {
            reportError("Choisis un magasin pour créer une liste.");
            return;
        }
        (async () => {
            try {
                const r = await apiClient.post<ShoppingListView>(
                    "/shopping_lists/create_fresh",
                    {
                        mall_id: selectedMallId,
                    },
                );
                const newList = r.data;
                setSelectedMallId(null);
                void shoppingListRefresh().catch(() => undefined);
            } catch (e) {
                reportError(apiErrorMessage(e, "Impossible de créer la liste de courses."));
            }
        })();
    };

    const handleCreateFromLast = () => {
        if (!selectedMallId) {
            reportError("Choisis un magasin pour reprendre la dernière liste.");
            return;
        }
        (async () => {
            try {
                const r = await apiClient.post<ShoppingListView>(
                    `/shopping_lists/create_from_old/${oldListid}`,
                    {
                        mall_id: selectedMallId,
                    },
                );
                const newList = r.data;
                setSelectedMallId(null);
                void shoppingListRefresh().catch(() => undefined);
            } catch (e) {
                reportError(apiErrorMessage(e, "Impossible de reprendre la dernière liste."));
            }
        })();
    };

    useEffect(() => {
        const controller = new AbortController();
        setLastListStatus("loading");

        (async () => {
            try {
                const r = await apiClient.get<ShoppingListView>(
                    "/shopping_list_view/shopping_list/last",
                    { signal: controller.signal },
                );
                setLastList(r.data);
                setLastListStatus("loaded");
            } catch (e) {
                if (axios.isAxiosError(e) && e.code === "ERR_CANCELED") return;

                const status = axios.isAxiosError(e) ? e.response?.status : undefined;
                if (status === 404) {
                    setLastList(null);
                    setLastListStatus("none");
                    return;
                }

                setLastList(null);
                setLastListStatus("error");
            }
        })();

        return () => controller.abort();
    }, [lastRetry]);

    useEffect(() => {
        const controller = new AbortController();
        setMallsStatus("loading");

        (async () => {
            try {
                const r = await apiClient.get<MallBase[]>("/malls/all", {
                    signal: controller.signal,
                });
                if (!Array.isArray(r.data)) throw new Error("Liste des magasins invalide");
                setMalls(r.data);
                setMallsStatus("loaded");
            } catch (e) {
                if (axios.isAxiosError(e) && e.code === "ERR_CANCELED") return;
                setMalls([]);
                setMallsStatus("error");
            }
        })();

        return () => controller.abort();
    }, [mallRetry]);

    const lastListCard =
        lastListStatus === "loading" ? (
            <div className="card w-full h-full bg-base-300 shadow-xl">
                <div className="card-body">
                    <h2 className="card-title">Dernière liste</h2>
                    <p className="text-sm opacity-70 flex items-center gap-2">
                        <span className="loading loading-spinner loading-xs" />
                        Chargement…
                    </p>
                </div>
            </div>
        ) : lastListStatus === "error" ? (
            <div className="card w-full h-full bg-base-300 shadow-xl">
                <div className="card-body">
                    <h2 className="card-title">Dernière liste</h2>
                    <ErrorNotice message="Impossible de charger la dernière liste." onRetry={() => setLastRetry(n => n + 1)} />
                </div>
            </div>
        ) : (
            <LastShoppingListInfoCard
                view={lastListStatus === "none" ? null : lastList}
            />
        );

    return (
        <div className="py-4 md:max-w-3/4 xxl:max-w-2/3 mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="flex flex-col gap-6 md:col-span-1">
                    {startError && <ErrorNotice message={startError} />}
                    <ShoppingListInfo
                        key={shoppingList?.id ?? "empty"}
                        starting={starting}
                        view={shoppingList}
                        onStartShopping={handleStartShopping}
                        onCreateFreshList={handleCreateFreshList}
                        onCreateFromLast={handleCreateFromLast}
                        selectedMallId={selectedMallId}
                        mallsList={malls}
                        mallsStatus={mallsStatus}
                        onRetryMalls={() => setMallRetry(n => n + 1)}
                        onMallCreated={mall => {
                            setMalls([mall]);
                            setSelectedMallId(mall.id);
                        }}
                        onMallChange={setSelectedMallId}
                    />
                    <ProductRedirectCard />
                    <div className="hidden md:block">{lastListCard}</div>
                </div>

                <div className="card bg-base-300 shadow-xl md:col-span-2">
                    <div className="card-body gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="card-title">Articles</h2>
                            <div className="flex flex-wrap gap-2 ml-auto">
                                <button
                                    type="button"
                                    className="btn btn-neutral btn-soft btn-sm"
                                    disabled={items.length < 2}
                                    onClick={() => {
                                        navigate("/shopping_sort");
                                    }}
                                >
                                    Trier la liste
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={!shoppingList}
                                    onClick={handleOpenAdd}
                                >
                                    Ajouter un article
                                </button>
                            </div>
                        </div>

                        <div className="divider my-0" />

                        {sortedItems.length === 0 ? (
                            <p className="text-sm opacity-70 text-center">
                                Aucun article pour le moment.
                            </p>
                        ) : (
                            <div className="flex flex-col gap-3 h-full">
                                {sortedItems.map((item) => (
                                    <ShoppingListPreparationItemCard
                                        key={item.id}
                                        item={item}
                                        onEdit={handleOpenEdit}
                                        onDelete={handleDelete}
                                    />
                                ))}
                            </div>
                        )}
                        <div className="divider mt-4"></div>
                        <div className="flex items-center justify-between gap-2">
                            <button
                                type="button"
                                className="btn btn-neutral btn-outline btn-sm min-h-10"
                                onClick={() => {
                                    navigate("/shopping_import");
                                }}
                            >
                                <FileUp size={16} />Importer
                            </button>
                            {shoppingList && <ShoppingExport key={shoppingList.id} list={shoppingList} />}
                        </div>
                    </div>
                </div>

                <div className="md:hidden">{lastListCard}</div>
            </div>

            <dialog ref={addDialogRef} className="modal" tabIndex={-1}>
                <div className="modal-box w-11/12 max-w-none sm:max-w-2xl max-h-[90dvh] sm:max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:pt-6 sm:pb-6 rounded-3xl">
                    <FormAjoutArticle />
                </div>
            </dialog>

            <dialog
                ref={editDialogRef}
                className="modal"
                onClose={() => setSelectedItem(null)}
                tabIndex={-1}
            >
                <div className="modal-box w-11/12 max-w-none sm:max-w-2xl max-h-[90dvh] sm:max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:pt-6 sm:pb-6">
                    <FormEditArticle item={selectedItem} />
                </div>
            </dialog>
        </div>
    );
}

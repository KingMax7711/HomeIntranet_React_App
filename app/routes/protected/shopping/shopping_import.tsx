import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import { resolveCategory, importMatch, normalizeSearchText } from "~/tools/catalogSearch";
import { parseImportText } from "~/tools/shoppingImport";
import { useEffect, useMemo, useState } from "react";
import { apiClient } from "~/api/apiClient";
import ImportedProductCard from "~/components/shopping_components/shopping_import_component/ImportedProductCard";
import { useShoppingListStore } from "~/stores/shopping_list";

type ProductLite = {
    id: number;
    name: string;
    default_price?: number | null;
    comment?: string | null;
    category?: string | null;
    fridge_product?: boolean;
};

type CategoryLite = {
    id: number;
    name: string;
};

type ImportedItem = {
    id: number;
    sourceLine: string;
    proposedName: string;
    normalizedName: string;
    matchedProduct: ProductLite | null;
    matchOrigin: "none" | "auto" | "suggestion" | "catalog";
    matchScore: number;
    suggestedProduct: ProductLite | null;
    suggestionScore: number;
    draft: {
        name: string;
        categoryName: string;
        defaultPrice: string;
        comment: string;
        fridgeProduct: boolean;
        quantity: number;
        articleComment: string;
        inPromotion: boolean;
        needCoupons: boolean;
    };
};

const endpointAllProducts = "/shopping_list_globals/all_products_lite";
const endpointAllCategories = "/shopping_list_globals/all_categories";
const endpointCreateProduct = "/shopping_list_globals/create_product_custom";
const endpointRegisterArticle = "/shopping_list_globals/register_article";

const MAX_IMPORT_CHARACTERS = 20000;
const MAX_IMPORT_ITEMS = 200;

const safeTrim = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const getValidProductId = (product: ProductLite | null) => {
    if (!product) return null;
    if (typeof product.id !== "number") return null;
    if (!Number.isInteger(product.id) || product.id <= 0) return null;
    return product.id;
};

export function meta() {
    return [
        { title: "NestBoard - Importations d'articles" },
        { name: "description", content: "Gestion des importations d'articles" },
    ];
}

function useImportOptions<T>(endpoint: string, errorMessage: string) {
    const [items, setItems] = useState<T[]>([]);
    const [revision, setRevision] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        async function load() {
            setLoading(true);
            setError(null);
            try {
                const { data } = await apiClient.get<T[]>(endpoint, { signal });
                if (!signal.aborted && Array.isArray(data)) setItems(data);
            } catch (error) {
                // Une relecture en échec ne doit pas effacer les suggestions déjà disponibles.
                if (!signal.aborted) setError(apiErrorMessage(error, errorMessage));
            } finally {
                if (!signal.aborted) setLoading(false);
            }
        }

        void load();
        return () => controller.abort();
    }, [endpoint, errorMessage, revision]);

    return { items, loading, error, reload: () => setRevision((value) => value + 1) };
}

export default function ShoppingImport() {
    const shoppingListId = useShoppingListStore((state) => state.view?.id);
    const forceSyncShoppingList = useShoppingListStore((state) => state.forceSync);

    const [importText, setImportText] = useState("");
    const products = useImportOptions<ProductLite>(endpointAllProducts, "Impossible de charger les produits.");
    const categories = useImportOptions<CategoryLite>(endpointAllCategories, "Impossible de charger les catégories.");
    const catalogLoading = products.loading || categories.loading;
    const [importedItems, setImportedItems] = useState<ImportedItem[]>([]);
    const [pendingByItemId, setPendingByItemId] = useState<
        Record<number, "catalog" | "list">
    >({});
    const [actionError, setActionError] = useState<string | null>(null);
    const [actionSuccess, setActionSuccess] = useState<string | null>(null);

    const hasContent = useMemo(() => importText.trim().length > 0, [importText]);

    const updateDraft = <K extends keyof ImportedItem["draft"]>(
        itemId: number,
        field: K,
        value: ImportedItem["draft"][K],
    ) => {
        setImportedItems((current) =>
            current.map((item) =>
                item.id === itemId
                    ? { ...item, draft: { ...item.draft, [field]: value } }
                    : item,
            ),
        );
    };

    const applySuggestedProduct = (itemId: number) => {
        setImportedItems((current) =>
            current.map((item) => {
                if (item.id !== itemId || !item.suggestedProduct) return item;

                return {
                    ...item,
                    matchedProduct: item.suggestedProduct,
                    matchOrigin: "suggestion",
                    matchScore: item.suggestionScore,
                    suggestedProduct: null,
                    suggestionScore: 0,
                };
            }),
        );
    };

    const rejectAutoMatchedProduct = (itemId: number) => {
        setImportedItems((current) =>
            current.map((item) => {
                if (item.id !== itemId || !item.matchedProduct) return item;

                return {
                    ...item,
                    matchedProduct: null,
                    matchOrigin: "none",
                    suggestedProduct: item.matchedProduct,
                    suggestionScore: item.matchScore,
                    matchScore: 0,
                };
            }),
        );
    };

    const ignoreSuggestedProduct = (itemId: number) => {
        setImportedItems((current) =>
            current.map((item) => {
                if (item.id !== itemId) return item;
                return {
                    ...item,
                    suggestedProduct: null,
                    suggestionScore: 0,
                };
            }),
        );
    };

    const handleAddToCatalog = async (item: ImportedItem) => {
        if (pendingByItemId[item.id]) return;

        setActionError(null);
        setActionSuccess(null);

        const name = safeTrim(item.draft.name) || safeTrim(item.proposedName);
        if (!name) {
            setActionError("Le nom du produit est requis.");
            return;
        }

        setPendingByItemId((current) => ({ ...current, [item.id]: "catalog" }));

        const categoryTrim = safeTrim(item.draft.categoryName);
        const categoryPayload = resolveCategory(categories.items, categoryTrim);

        const payload: Record<string, unknown> = {
            name,
            category_id: categoryPayload,
            comment: safeTrim(item.draft.comment),
            fridge_product: !!item.draft.fridgeProduct,
        };

        const parsedDefaultPrice = Number(item.draft.defaultPrice);
        if (Number.isFinite(parsedDefaultPrice) && parsedDefaultPrice >= 0) {
            payload.default_price = parsedDefaultPrice;
        }

        try {
            const response = await apiClient.post(endpointCreateProduct, payload);
            const responseData = response.data as ProductLite | null | undefined;
            const createdId =
                typeof responseData?.id === "number" ? responseData.id : null;

            setImportedItems((current) =>
                current.map((currentItem) => {
                    if (currentItem.id !== item.id) return currentItem;

                    return {
                        ...currentItem,
                        matchedProduct: {
                            id:
                                createdId ??
                                currentItem.matchedProduct?.id ??
                                -currentItem.id,
                            name,
                            category: categoryTrim || null,
                            default_price:
                                Number.isFinite(parsedDefaultPrice) &&
                                parsedDefaultPrice >= 0
                                    ? parsedDefaultPrice
                                    : null,
                            comment: safeTrim(item.draft.comment) || null,
                            fridge_product: !!item.draft.fridgeProduct,
                        },
                        matchOrigin: "catalog",
                        suggestedProduct: null,
                        suggestionScore: 0,
                    };
                }),
            );

            products.reload();
            if (categoryPayload && typeof categoryPayload === "object") categories.reload();
            setActionSuccess(`Produit “${name}” ajouté au catalogue.`);
        } catch (error) {
            setActionError(apiErrorMessage(error, "Impossible d’ajouter le produit au catalogue."));
        } finally {
            setPendingByItemId((current) => {
                const next = { ...current };
                delete next[item.id];
                return next;
            });
        }
    };

    const handleAddToList = async (item: ImportedItem) => {
        if (pendingByItemId[item.id]) return;

        setActionError(null);
        setActionSuccess(null);

        if (!shoppingListId) {
            setActionError("Aucune liste de courses active.");
            return;
        }

        const name =
            safeTrim(item.draft.name) ||
            safeTrim(item.proposedName) ||
            safeTrim(item.matchedProduct?.name);
        if (!name) {
            setActionError("Le nom du produit est requis pour l’ajouter à la liste.");
            return;
        }

        setPendingByItemId((current) => ({ ...current, [item.id]: "list" }));

        const categoryTrim = safeTrim(item.draft.categoryName);
        const categoryPayload = resolveCategory(categories.items, categoryTrim);

        const parsedDefaultPrice = Number(item.draft.defaultPrice);

        const matchedProductId = getValidProductId(item.matchedProduct);

        const productPayload = matchedProductId
            ? matchedProductId
            : {
                  name,
                  category_id: categoryPayload,
                  fridge_product: !!item.draft.fridgeProduct,
                  default_price:
                      Number.isFinite(parsedDefaultPrice) && parsedDefaultPrice >= 0
                          ? parsedDefaultPrice
                          : undefined,
                  comment: safeTrim(item.draft.comment) || undefined,
              };

        const payload = {
            shopping_list: shoppingListId,
            in_promotion: !!item.draft.inPromotion,
            need_coupons: !!item.draft.needCoupons,
            quantity:
                Number.isFinite(item.draft.quantity) && item.draft.quantity > 0
                    ? Math.trunc(item.draft.quantity)
                    : 1,
            product: productPayload,
            comment: safeTrim(item.draft.articleComment) || null,
        };

        try {
            await apiClient.post(endpointRegisterArticle, payload);
            if (!matchedProductId && categoryPayload && typeof categoryPayload === "object") {
                categories.reload();
            }
            setImportedItems((current) =>
                current.filter((currentItem) => currentItem.id !== item.id),
            );
            setActionSuccess(
                `Article “${name || item.matchedProduct?.name}” ajouté à la liste.`,
            );
            await forceSyncShoppingList().catch(() => null);
        } catch (error) {
            setActionError(apiErrorMessage(error, "Impossible d’ajouter l’article à la liste."));
        } finally {
            setPendingByItemId((current) => {
                const next = { ...current };
                delete next[item.id];
                return next;
            });
        }
    };

    const handleImport = () => {
        setActionError(null);
        setActionSuccess(null);

        if (importText.length > MAX_IMPORT_CHARACTERS) {
            setActionError(
                `Import trop volumineux (max ${MAX_IMPORT_CHARACTERS} caractères).`,
            );
            return;
        }

        const parsedLines = parseImportText(importText);

        if (parsedLines.length > MAX_IMPORT_ITEMS) {
            setActionError(`Import trop volumineux (max ${MAX_IMPORT_ITEMS} articles).`);
            return;
        }

        const nextItems: ImportedItem[] = parsedLines.map((entry, index) => {
            const normalizedName = normalizeSearchText(entry.cleanedName);
            const { product, matchOrigin, score, suggestedProduct, suggestionScore } =
                importMatch(products.items, normalizedName);

            return {
                id: Date.now() + index,
                sourceLine: entry.sourceLine,
                proposedName: entry.cleanedName,
                normalizedName,
                matchedProduct: product,
                matchOrigin,
                matchScore: score,
                suggestedProduct,
                suggestionScore,
                draft: {
                    name: entry.cleanedName,
                    categoryName: "",
                    defaultPrice: "",
                    comment: "",
                    fridgeProduct: false,
                    quantity: 1,
                    articleComment: entry.inferredArticleComment,
                    inPromotion: entry.inferredInPromotion,
                    needCoupons: entry.inferredNeedCoupons,
                },
            };
        });
        setImportedItems(nextItems);
    };

    const handlePasteFromClipboard = async () => {
        setActionError(null);
        setActionSuccess(null);

        if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
            setActionError("Collage non disponible dans ce navigateur.");
            return;
        }

        try {
            const clipboardText = await navigator.clipboard.readText();
            const nextText = clipboardText ?? "";
            setImportText(nextText);
            setActionSuccess("Contenu du presse-papiers collé.");
        } catch {
            setActionError(
                "Impossible d’accéder au presse-papiers. Vérifie les permissions du navigateur.",
            );
        }
    };

    const matchedCount = importedItems.filter((item) => item.matchedProduct).length;
    const newCount = importedItems.length - matchedCount;

    return (
        <div className="w-full flex flex-col gap-5 sm:px-3 md:px-4 md:max-w-3/4 mx-auto pt-5 items-center overflow-x-hidden">
            <div className="card w-full md:w-3/5 bg-base-300 shadow-xl">
                <div className="card-body gap-4">
                    <h2 className="card-title">Importer des articles</h2>
                    <p className="text-sm opacity-70">
                        Colle ta Liste Mémo E.Leclerc ou saisis un article par ligne.
                    </p>

                    <textarea
                        className="textarea textarea-bordered min-h-40 w-full"
                        placeholder="Exemple :&#10;Tomates&#10;Lait demi-écrémé&#10;Pain complet"
                        value={importText}
                        onChange={(event) => setImportText(event.target.value)}
                    />

                    <div className="card-actions justify-end gap-2">
                        <button
                            type="button"
                            className="btn w-full sm:w-auto"
                            disabled={catalogLoading}
                            onClick={() => {
                                void handlePasteFromClipboard();
                            }}
                        >
                            Coller
                        </button>

                        <button
                            type="button"
                            className="btn btn-primary w-full sm:w-auto"
                            disabled={!hasContent || catalogLoading}
                            onClick={handleImport}
                        >
                            {catalogLoading
                                ? "Chargement du catalogue..."
                                : "Importer les articles"}
                        </button>
                    </div>

                    <ErrorNotice message={products.error} onRetry={products.reload} className="mt-2" />
                    <ErrorNotice message={categories.error} onRetry={categories.reload} className="mt-2" />
                    {actionError ? (
                        <ErrorNotice message={actionError} className="mt-2" />
                    ) : null}

                    {actionSuccess ? (
                        <div className="alert alert-success mt-2">
                            <span>{actionSuccess}</span>
                        </div>
                    ) : null}
                </div>
            </div>

            {importedItems.length > 0 ? (
                <>
                    <div className="card w-full md:w-3/5 bg-base-300 shadow-xl">
                        <div className="card-body gap-2">
                            <h2 className="card-title">Résultat de l'import</h2>
                            <p className="text-sm opacity-70">
                                {importedItems.length} article(s) détecté(s) •{" "}
                                {matchedCount} lié(s) au catalogue • {newCount} à créer
                            </p>
                        </div>
                    </div>

                    <div className="w-full flex flex-col gap-6 md:w-3/5">
                        {importedItems.map((item) => {
                            return (
                                <ImportedProductCard
                                    key={item.id}
                                    item={item}
                                    categories={categories.items}
                                    showDivider={false}
                                    isLoading={!!pendingByItemId[item.id]}
                                    canRejectAutoMatch={
                                        !!item.matchedProduct &&
                                        item.matchOrigin === "auto"
                                    }
                                    onUseSuggestion={() => applySuggestedProduct(item.id)}
                                    onIgnoreSuggestion={() =>
                                        ignoreSuggestedProduct(item.id)
                                    }
                                    onRejectAutoMatch={() =>
                                        rejectAutoMatchedProduct(item.id)
                                    }
                                    onNameChange={(value) =>
                                        updateDraft(item.id, "name", value)
                                    }
                                    onCategoryChange={(value) =>
                                        updateDraft(item.id, "categoryName", value)
                                    }
                                    onDefaultPriceChange={(value) =>
                                        updateDraft(item.id, "defaultPrice", value)
                                    }
                                    onCommentChange={(value) =>
                                        updateDraft(item.id, "comment", value)
                                    }
                                    onFridgeProductChange={(checked) =>
                                        updateDraft(item.id, "fridgeProduct", checked)
                                    }
                                    onQuantityChange={(value) =>
                                        updateDraft(item.id, "quantity", value)
                                    }
                                    onArticleCommentChange={(value) =>
                                        updateDraft(item.id, "articleComment", value)
                                    }
                                    onInPromotionChange={(checked) =>
                                        updateDraft(item.id, "inPromotion", checked)
                                    }
                                    onNeedCouponsChange={(checked) =>
                                        updateDraft(item.id, "needCoupons", checked)
                                    }
                                    onAddToCatalog={() => {
                                        void handleAddToCatalog(item);
                                    }}
                                    onAddToList={() => {
                                        void handleAddToList(item);
                                    }}
                                />
                            );
                        })}
                    </div>
                </>
            ) : null}
        </div>
    );
}

import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import { apiClient } from "~/api/apiClient";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

export default function ProductRedirectCard() {
    const [totalProducts, setTotalProducts] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [refreshIndex, setRefreshIndex] = useState(0);

    const [totalCategories, setTotalCategories] = useState<number | null>(null);
    const [loadingCategories, setLoadingCategories] = useState(false);
    const [refreshCategoriesIndex, setRefreshCategoriesIndex] = useState(0);

    const [totalMalls, setTotalMalls] = useState<number | null>(null);
    const [loadingMalls, setLoadingMalls] = useState(false);
    const [refreshMallsIndex, setRefreshMallsIndex] = useState(0);

    const [totalRecurrences, setTotalRecurrences] = useState<number | null>(null);
    const [loadingRecurrences, setLoadingRecurrences] = useState(false);
    const [refreshRecurrencesIndex, setRefreshRecurrencesIndex] = useState(0);

    const [error, setError] = useState("");
    const navigate = useNavigate();

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadingCategories(true);
        setLoadingMalls(true);
        setLoadingRecurrences(true);

        (async () => {
            try {
                const r = await apiClient.get("/shopping_list_globals/catalogue_recap", {
                    signal: controller.signal,
                });
                setTotalProducts(r.data.products_total);
                setTotalCategories(r.data.categories_total);
                setTotalMalls(r.data.malls_total);
                setTotalRecurrences(r.data.recurrences_total);
                setError("");
            } catch (e) {
                if (controller.signal.aborted) return;
                setError(apiErrorMessage(e, "Impossible de charger le résumé du catalogue."));
                setTotalProducts(null);
                setTotalCategories(null);
                setTotalMalls(null);
                setTotalRecurrences(null);
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                    setLoadingCategories(false);
                    setLoadingMalls(false);
                    setLoadingRecurrences(false);
                }
            }
        })();

        return () => controller.abort();
    }, [
        refreshRecurrencesIndex,
        refreshCategoriesIndex,
        refreshMallsIndex,
        refreshIndex,
    ]);

    return (
        <>
        {totalProducts === 0 && (
            <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4">
                <h3 className="font-semibold">Prépare ton premier catalogue</h3>
                <p className="my-2 text-sm">Choisis des essentiels du quotidien ou commence avec tes propres articles. Seule ta maison les verra.</p>
                <button type="button" className="btn btn-primary" onClick={() => navigate("/shopping_products")}>
                    Découvrir le catalogue
                </button>
            </div>
        )}
        <div className="collapse collapse-arrow bg-base-300 shadow-xl rounded-box p-3">
            <input type="checkbox" />
            <div className="collapse-title text-lg font-semibold">Catalogues</div>
            <div className="collapse-content">
                <ErrorNotice message={error} className="mb-3" onRetry={() => setRefreshIndex(i => i + 1)} retrying={loading} />
                <h3 className="font-semibold">Produits</h3>
                <p className="text-sm opacity-80 mt-1">
                    {loading ? (
                        <span className="loading loading-spinner loading-xs" />
                    ) : totalProducts !== null ? (
                        `Le catalogue contient ${totalProducts} produit${totalProducts > 1 ? "s" : ""}.`
                    ) : (
                        <span aria-hidden="true">—</span>
                    )}
                </p>
                <div className="flex gap-2 mt-3">
                    <button
                        type="button"
                        className="btn btn-secondary w-1/2"
                        onClick={() => setRefreshIndex((i) => i + 1)}
                    >
                        Actualiser
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/shopping_products")}
                        className="btn btn-primary w-1/2"
                    >
                        Voir le catalogue
                    </button>
                </div>

                <div className="divider my-4" />

                <h3 className="font-semibold">Catégories</h3>
                <p className="text-sm opacity-80 mt-1">
                    {loadingCategories ? (
                        <span className="loading loading-spinner loading-xs" />
                    ) : totalCategories !== null ? (
                        `Le catalogue contient ${totalCategories} catégorie${totalCategories > 1 ? "s" : ""}.`
                    ) : (
                        <span aria-hidden="true">—</span>
                    )}
                </p>
                <div className="flex gap-2 mt-3">
                    <button
                        type="button"
                        className="btn btn-secondary w-1/2"
                        onClick={() => setRefreshCategoriesIndex((i) => i + 1)}
                    >
                        Actualiser
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/shopping_category")}
                        className="btn btn-primary w-1/2"
                    >
                        Voir les catégories
                    </button>
                </div>

                <div className="divider my-4" />

                <h3 className="font-semibold">Récurrences</h3>
                <p className="text-sm opacity-80 mt-1">
                    {loadingRecurrences ? (
                        <span className="loading loading-spinner loading-xs" />
                    ) : totalRecurrences !== null ? (
                        `Il y a actuellement ${totalRecurrences} récurrence${totalRecurrences > 1 ? "s" : ""}.`
                    ) : (
                        <span aria-hidden="true">—</span>
                    )}
                </p>
                <div className="flex gap-2 mt-3">
                    <button
                        type="button"
                        className="btn btn-secondary w-1/2"
                        onClick={() => setRefreshRecurrencesIndex((i) => i + 1)}
                    >
                        Actualiser
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/shopping_recurrences")}
                        className="btn btn-primary w-1/2"
                    >
                        Voir les récurrences
                    </button>
                </div>

                <div className="divider my-4" />

                <h3 className="font-semibold">Magasins</h3>
                <p className="text-sm opacity-80 mt-1">
                    {loadingMalls ? (
                        <span className="loading loading-spinner loading-xs" />
                    ) : totalMalls !== null ? (
                        `La liste contient ${totalMalls} magasin${totalMalls > 1 ? "s" : ""}.`
                    ) : (
                        <span aria-hidden="true">—</span>
                    )}
                </p>
                <div className="flex gap-2 mt-3">
                    <button
                        type="button"
                        className="btn btn-secondary w-1/2"
                        onClick={() => setRefreshMallsIndex((i) => i + 1)}
                    >
                        Actualiser
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/shopping_malls")}
                        className="btn btn-primary w-1/2"
                    >
                        Voir les magasins
                    </button>
                </div>
            </div>
        </div>
        </>
    );
}

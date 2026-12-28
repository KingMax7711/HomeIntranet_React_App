import { ErrorNotice } from "~/components/ErrorNotice";
import { ActionErrors } from "~/components/action-errors";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { useEffect } from "react";
import { useShoppingListStore } from "~/stores/shopping_list";

export default function ShoppingLayout() {
    const id = useLocation().state?.notification?.shoppingId;
    const status = useShoppingListStore(s => s.status);
    const currentId = useShoppingListStore(s => s.view?.id);
    const ensureSync = useShoppingListStore(s => s.ensureSync);
    const startSync = useShoppingListStore((s) => s.startSync);
    const stopSync = useShoppingListStore((s) => s.stopSync);

    useEffect(() => {
        void startSync();
        return () => {
            stopSync();
        };
    }, [startSync, stopSync]);

    // Une ancienne alerte ne doit jamais ouvrir une autre liste active.
    if (Number.isSafeInteger(id) && id > 0) {
        if (status === "no-list" || (status === "ready" && currentId !== id)) {
            return <Navigate replace to={"/shopping_history/" + id} />;
        }
        if (currentId !== id && (status === "error" || status === "recovering")) {
            return <ErrorNotice message="Liste indisponible." className="mx-auto my-6 max-w-md">
                <Link className="link" to="/shopping_home">Retour aux courses</Link>
            </ErrorNotice>;
        }
        if (status !== "ready" && currentId !== id) return <p role="status" className="m-auto">Chargement de la liste…</p>;
    }

    return (
        <div className="flex-1">
            {(status === "error" || status === "recovering") && (
                <ErrorNotice polite className="mx-auto mt-3 max-w-lg"
                    message={currentId ? "Synchronisation interrompue. La liste affichée peut avoir changé."
                        : "Impossible de vérifier la liste en cours."}
                    onRetry={() => void ensureSync().catch(() => undefined)} />
            )}
            <ActionErrors><Outlet /></ActionErrors>
        </div>
    );
}

import { Link, Navigate, Outlet, useLocation } from "react-router";
import { useEffect } from "react";
import { useShoppingListStore } from "~/stores/shopping_list";

export default function ShoppingLayout() {
    const id = useLocation().state?.notification?.shoppingId;
    const status = useShoppingListStore(s => s.status);
    const currentId = useShoppingListStore(s => s.view?.id);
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
        if (status === "error" || status === "recovering") {
            return <div role="alert" className="mx-auto my-6 flex-1">
                Liste indisponible. <Link className="link" to="/shopping_home">Retour aux courses</Link>
            </div>;
        }
        if (status !== "ready" && currentId !== id) return <p role="status" className="m-auto">Chargement de la liste…</p>;
    }

    return (
        <div className="flex-1">
            <Outlet />
        </div>
    );
}

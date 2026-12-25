import { NotificationProvider } from "~/components/notification-provider";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useEffect, useRef } from "react";
import Navbar from "~/components/navbar";
import Footer from "~/components/footer";

import { useAuthStore } from "../../stores/auth";

import { useShoppingListStore } from "~/stores/shopping_list";

export default function ProtectedLayout() {
    const scope = useAuthStore(s => [s.user?.id, s.user?.house_id].join("/"));
    useEffect(() => useAuthStore.subscribe((next, prev) => {
        if (next.user?.id !== prev.user?.id || next.user?.house_id !== prev.user?.house_id) {
            useShoppingListStore.getState().clear();
        }
    }), []);
    return (
        <div className="min-h-screen flex flex-col">
            <RequireAuth>
                <NotificationProvider key={scope}>
                    <Navbar />
                    <Outlet />
                    <Footer />
                </NotificationProvider>
            </RequireAuth>
        </div>
    );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
    const location = useLocation();
    const navigate = useNavigate();
    const status = useAuthStore((s) => s.status);
    const error = useAuthStore((s) => s.error);
    const forceReconnect = useAuthStore((s) => s.forceReconnect);

    const didRedirect = useRef(false);

    useEffect(() => {
        if (status !== "unauthenticated" && status !== "forced-logout") {
            didRedirect.current = false;
            return;
        }

        // Si jamais ce layout est monté sur une route d'auth, éviter une redirection en boucle.
        if (location.pathname === "/login" || location.pathname === "/register") return;
        if (didRedirect.current) return;
        didRedirect.current = true;

        const from = `${location.pathname}${location.search}${location.hash}`;
        navigate("/login", { replace: true, state: { from } });
    }, [location.hash, location.pathname, location.search, navigate, status]);

    if (status === "authenticated") return <>{children}</>;

    if (status === "unauthenticated" || status === "forced-logout") {
        return (
            <div className="flex flex-1 items-center justify-center bg-base-100">
                <div className="w-full max-w-md p-4 bg-base-200 rounded-lg shadow-md">
                    <div className="flex items-center gap-3">
                        <span className="loading loading-spinner loading-md" />
                        <h1 className="text-lg font-semibold">Redirection…</h1>
                    </div>
                </div>
            </div>
        );
    }

    // initializing | recovering
    return (
        <div className="flex flex-1 items-center justify-center bg-base-100">
            <div className="w-full max-w-md p-4 bg-base-200 rounded-lg shadow-md">
                <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                        <span className="loading loading-spinner loading-md" />
                        <h1 className="text-lg font-semibold">Chargement…</h1>
                    </div>

                    {error?.code === "NETWORK" ? (
                        <div className="alert alert-error">
                            <span className="italic text-center">
                                Nous semblons rencontrer des problèmes de connexion.
                                Veuillez vérifier votre réseau et réessayer.
                            </span>
                        </div>
                    ) : error ? (
                        <div className="alert alert-warning">
                            <span>{error.message}</span>
                        </div>
                    ) : null}

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                            forceReconnect().catch(() => {});
                        }}
                    >
                        Réessayer
                    </button>
                </div>
            </div>
        </div>
    );
}

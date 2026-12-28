import { ErrorNotice } from "~/components/ErrorNotice";
import { ReleaseProvider } from "~/components/releases/ReleaseProvider";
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
                    <ReleaseProvider>
                        <Navbar />
                        <Outlet />
                        <Footer />
                    </ReleaseProvider>
                </NotificationProvider>
            </RequireAuth>
        </div>
    );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
    const location = useLocation();
    const navigate = useNavigate();
    const status = useAuthStore((s) => s.status);
    const hasProfile = useAuthStore(s => !!s.user && !!s.token);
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

    // Une coupure après identification ne doit pas démonter les routes et leurs brouillons.
    // Le premier chargement et une révocation ne donnent jamais accès à cet arbre.
    if (hasProfile && (status === "authenticated" || status === "recovering")) {
        return <>
            <ErrorNotice polite className="mx-auto mt-3 max-w-lg"
                message={status !== "recovering" ? null : error?.code === "UNAVAILABLE"
                    ? error.message : "Connexion interrompue. Tes modifications ne sont pas forcément enregistrées."}
                onRetry={() => void forceReconnect().catch(() => undefined)} />
            {children}
        </>;
    }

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

                    <ErrorNotice message={error?.code === "NETWORK"
                        ? "Connexion interrompue. Vérifie ton réseau puis réessaie."
                        : error?.message} polite />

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

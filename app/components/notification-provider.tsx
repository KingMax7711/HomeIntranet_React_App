import { Link } from "react-router";
import { Bell, X } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiClient } from "~/api/apiClient";
import type { InboxItem, InboxPage } from "~/types/notifications";
import { useStore } from "zustand";
import { useAuthStore } from "~/stores/auth";
import { createNotificationStore, type NotificationState } from "~/stores/notifications";

const NotificationContext = createContext<ReturnType<typeof createNotificationStore> | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
    const userId = useAuthStore(s => s.user?.id);
    const houseId = useAuthStore(s => s.user?.house_id);
    const sync = useMemo(() => createNotificationStore(), [userId, houseId]);

    useEffect(() => {
        if (userId != null && houseId != null) return sync.start();
    }, [sync, userId, houseId]);

    return <NotificationContext.Provider value={sync}>{children}<NotificationToast /></NotificationContext.Provider>;
}

export function useNotificationActions() {
    const sync = useContext(NotificationContext);
    if (!sync) throw new Error("NotificationProvider absent");
    return sync;
}

export function useNotifications<T>(
    selector: (state: NotificationState) => T,
) {
    return useStore(useNotificationActions().store, selector);
}

function NotificationToast() {
    const id = useNotifications(s => s.toastId);
    const actions = useNotificationActions();
    const [item, setItem] = useState<InboxItem | null>();
    useEffect(() => {
        setItem(undefined);
        if (!id) return;
        const controller = new AbortController();
        const { signal } = controller;
        void apiClient.get<InboxPage>("/notifications", {
            params: { unread_only: true, limit: 1 }, signal, timeout: 5000,
        }).then(({ data }) => {
            if (!signal.aborted) setItem(data.items.find(n => n.id === id) ?? null);
        }).catch(() => { if (!signal.aborted) setItem(null); });
        return () => controller.abort();
    }, [id, actions]);
    useEffect(() => {
        if (!id) return;
        const timer = window.setTimeout(actions.closeToast, 6000);
        return () => window.clearTimeout(timer);
    }, [id, actions]);

    // La découverte a déjà son propre affichage sur l’accueil.
    if (!id || item === undefined || (item && (item.id !== id || item.module === "release"))) return null;
    return (
        <div className="toast toast-end toast-bottom z-50 max-w-full">
            <div role="status" className="flex items-center gap-2 rounded-xl border border-base-300 bg-base-100 p-3 text-base-content shadow-lg">
                <Bell size={18} className="text-primary" />
                <Link to="/notifications" onClick={actions.closeToast} className="text-sm font-semibold hover:underline">
                    {item?.id === id ? <>
                        {item.title}
                        <span className="block line-clamp-2 max-w-xs font-normal break-words">{item.message}</span>
                    </> : "Voir les notifications"}
                </Link>
                <button className="btn btn-ghost btn-circle btn-sm" aria-label="Fermer l’alerte"
                    onClick={actions.closeToast}><X size={16} /></button>
            </div>
        </div>
    );
}

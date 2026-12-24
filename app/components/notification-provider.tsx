import { Link } from "react-router";
import { Bell, X } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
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
    useEffect(() => {
        if (!id) return;
        const timer = window.setTimeout(actions.closeToast, 6000);
        return () => window.clearTimeout(timer);
    }, [id, actions]);

    if (!id) return null;
    return (
        <div className="toast toast-end toast-bottom z-50 max-w-full">
            <div role="status" className="flex items-center gap-2 rounded-xl border border-base-300 bg-base-100 p-3 text-base-content shadow-lg">
                <Bell size={18} className="text-primary" />
                <Link to="/notifications" onClick={actions.closeToast} className="text-sm font-semibold hover:underline">
                    Nouvelle notification
                </Link>
                <button className="btn btn-ghost btn-circle btn-sm" aria-label="Fermer l’alerte"
                    onClick={actions.closeToast}><X size={16} /></button>
            </div>
        </div>
    );
}

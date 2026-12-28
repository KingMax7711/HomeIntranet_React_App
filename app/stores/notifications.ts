import { createStore } from "zustand/vanilla";
import { apiClient } from "~/api/apiClient";
import type { InboxPage, InboxQuery, UnreadCount } from "~/types/notifications";

type View = "preview" | "history";
type Page = { query: InboxQuery; data: InboxPage | null };
export type NotificationState = {
    toastId: number | null;
    unreadCount: number | null;
    preview: Page | null;
    history: Page | null;
    refreshing: boolean;
    pending: number | "all" | null;
    error: string | null;
    actionError: string | null;
};

const initial: NotificationState = {
    toastId: null, unreadCount: null, preview: null, history: null, refreshing: false,
    pending: null, error: null, actionError: null,
};
const base = "/notifications";

// Une instance par session et foyer. Seules les vues montées sont actualisées.
export function createNotificationStore() {
    const store = createStore<NotificationState>(() => initial);
    const { getState, setState } = store;
    let latest: number | undefined;
    let active = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let read: AbortController | null = null;
    let write: AbortController | null = null;
    let delay = 30000;

    function clearIfDenied(error: unknown) {
        const status = (error as { response?: { status?: number } } | null)?.response?.status;
        if (status !== 401 && status !== 403) return;
        // Une coupure réseau peut conserver le dernier affichage, un refus d'accès doit l'effacer.
        latest = undefined;
        setState(({ preview, history }) => ({
            preview: preview && { ...preview, data: null },
            history: history && { ...history, data: null },
            unreadCount: null, toastId: null,
        }));
    }

    function pause() {
        clearTimeout(timer);
        read?.abort();
        read = null;
        setState({ refreshing: false });
    }

    async function refresh() {
        if (!active || read || write || document.hidden) return;
        clearTimeout(timer);
        if (navigator.onLine === false) {
            setState({ error: "Connexion interrompue. Reprise automatique au retour du réseau." });
            return;
        }
        const controller = new AbortController();
        read = controller;
        const config = { signal: controller.signal, timeout: 10000 };
        setState({ refreshing: true });
        try {
            const { preview, history } = getState();
            const fetchPage = async (page: Page): Promise<Page> => {
                const { data } = await apiClient.get<InboxPage>(base, { ...config, params: page.query });
                return { query: page.query, data };
            };
            const [small, full] = await Promise.all([
                preview && fetchPage(preview), history && fetchPage(history),
            ]);
            if (read !== controller) return;
            const summary = small?.data ?? full?.data ??
                (await apiClient.get<UnreadCount>(base + "/unread-count", config)).data;
            if (read !== controller) return;
            delay = 30000;
            // Une relecture ou le premier chargement ne déclenche jamais une alerte.
            const id = summary.latest_unread_id;
            const fresh = latest !== undefined && id != null && id > latest;
            latest = Math.max(latest ?? 0, summary.latest_id ?? 0);
            const current = getState().toastId;
            setState({
                preview: small, history: full, unreadCount: summary.unread_count, error: null,
                toastId: summary.toast_enabled && (fresh || current === id) ? id : null,
            });
        } catch (error) {
            if (read !== controller) return;
            clearIfDenied(error);
            controller.abort();
            delay = Math.min(delay * 2, 120000);
            setState({ error: "Impossible de synchroniser les notifications. Réessayez." });
        } finally {
            if (read === controller) {
                read = null;
                setState({ refreshing: false });
                timer = setTimeout(refresh, delay);
            }
        }
    }

    function watch(view: View, query: InboxQuery) {
        pause();
        setState({ [view]: { query, data: null } });
        void refresh();
        return () => {
            if (getState()[view]?.query !== query) return;
            const interrupted = !!read;
            if (interrupted) pause();
            setState({ [view]: null });
            if (interrupted) void refresh();
        };
    }

    async function mutate(id: number | "all", operation: "read" | "unread" | "dismiss" = "read"): Promise<boolean> {
        if (!active || write) return false;
        if (navigator.onLine === false) {
            setState({ actionError: "Reconnectez-vous au réseau avant de réessayer." });
            return false;
        }
        pause();
        const controller = new AbortController();
        write = controller;
        const config = { signal: controller.signal, timeout: 10000 };
        setState({ pending: id, actionError: null });
        try {
            if (operation === "dismiss") await apiClient.delete(base + "/" + id, config);
            else await apiClient.patch(base + (id === "all" ? "/read-all" : "/" + id + "/" + operation), null, config);
            return write === controller;
        } catch (error) {
            if (write === controller) {
                clearIfDenied(error);
                setState({ actionError: "Modification impossible. Réessayez." });
            }
            return false;
        } finally {
            if (write === controller) {
                write = null;
                setState({ pending: null });
                void refresh();
            }
        }
    }

    function start() {
        active = true;
        const visibility = () => document.hidden ? pause() : void refresh();
        const offline = () => { pause(); void refresh(); };
        document.addEventListener("visibilitychange", visibility);
        window.addEventListener("online", refresh);
        window.addEventListener("offline", offline);
        void refresh();
        return () => {
            latest = undefined;
            active = false;
            document.removeEventListener("visibilitychange", visibility);
            window.removeEventListener("online", refresh);
            window.removeEventListener("offline", offline);
            pause();
            write?.abort();
            write = null;
            setState(initial);
        };
    }

    return {
        store, start, refresh,
        closeToast: () => setState({ toastId: null }),
        preferencesChanged(enabled: boolean) {
            if (!enabled) setState({ toastId: null });
            pause();
            void refresh();
        },
        preview: () => watch("preview", { limit: 4, offset: 0, unread_only: false }),
        history: (query: InboxQuery) => watch("history", query),
        markRead: (id: number) => mutate(id),
        markUnread: (id: number) => mutate(id, "unread"),
        markAllRead: () => mutate("all"),
        dismiss: (id: number) => mutate(id, "dismiss"),
        clearActionError: () => setState({ actionError: null }),
    };
}

import { ErrorNotice } from "~/components/ErrorNotice";
import FridgeDigest from "~/components/fridge-digest";
import { CheckCheck, ChevronLeft, ChevronRight, SlidersHorizontal, Settings } from "lucide-react";
import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { apiClient } from "~/api/apiClient";
import type { InboxItem } from "~/types/notifications";
import { NotificationEntry } from "~/components/notification-bell";
import { useNotificationActions, useNotifications } from "~/components/notification-provider";
import { useAuthStore } from "~/stores/auth";
import { groupNotifications, notificationDestination } from "~/tools/notification-targets";

export const meta = () => [{ title: "NestBoard - Notifications" }];

const limit = 20;
export default function Notifications() {
    const [params, setParams] = useSearchParams();
    const actions = useNotificationActions();
    const { history, unreadCount, error, actionError, pending, refreshing } = useNotifications(s => s);
    const userId = useAuthStore(s => s.user?.id);
    const house = useAuthStore(s => s.user?.house_id);
    const navigate = useNavigate();
    const push = params.get("push");
    useEffect(() => {
        if (!push || !userId || !house || !/^[1-9]\d{0,9}$/.test(push)) return;
        const controller = new AbortController();
        const { signal } = controller;
        type Destination = Pick<InboxItem, "target" | "payload"> & { unreadId: number | null };
        void apiClient.get<Destination>("/notifications/push/" + push + "/destination", { signal, timeout: 8000 })
            .then(({ data }) => {
                if (signal.aborted) return;
                const destination = notificationDestination(data);
                if (!destination) throw new Error();
                if (data.unreadId) void actions.markRead(data.unreadId);
                navigate(destination.path, { replace: true, state: { notification: destination.state } });
            }).catch(() => {
                if (!signal.aborted) navigate("/notifications", { replace: true });
            });
        return () => controller.abort();
    }, [actions, push, userId, house, navigate]);

    const unread = params.get("vue") === "non-lues";
    const value = params.get("module");
    const module = value === "shopping" || value === "house" || value === "fridge" || value === "release" ? value : undefined;
    const requested = Number(params.get("page"));
    const page = Number.isInteger(requested) && requested > 0 && requested <= 100000000 ? requested : 1;
    const offset = (page - 1) * limit;
    const data = history?.query.offset === offset && history.query.module === module &&
        history.query.unread_only === unread ? history.data : null;

    useEffect(() => {
        if (house == null) return;
        return actions.history({ limit, offset, unread_only: unread, module });
    }, [actions, house, offset, unread, module]);

    function change(nextUnread: boolean, nextModule?: string, nextPage = 1) {
        const next = new URLSearchParams();
        if (nextUnread) next.set("vue", "non-lues");
        if (nextModule) next.set("module", nextModule);
        if (nextPage > 1) next.set("page", String(nextPage));
        setParams(next);
    }

    return (
        <main className="mx-auto my-8 w-[94%] max-w-5xl flex-1">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Notifications</h1>
                    <p className="mt-1 text-sm opacity-70">
                        {unreadCount !== null && (unreadCount ?
                            `${unreadCount} non lue${unreadCount > 1 ? "s" : ""} · ` : "Tout est lu · ")}
                        Historique de 90 jours
                    </p>
                </div>
                <button className="btn btn-ghost text-primary" disabled={!unreadCount || pending !== null}
                    onClick={actions.markAllRead}><CheckCheck size={18} /> Tout marquer comme lu</button>
            </header>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_302px]">
                <section className="min-w-0 rounded-2xl bg-base-200 p-3 shadow-md sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex rounded-xl bg-base-300 p-1">
                            {[false, true].map(flag => <button key={String(flag)} aria-pressed={unread === flag}
                                className="btn btn-sm btn-ghost aria-pressed:bg-base-100 aria-pressed:text-primary aria-pressed:shadow-sm"
                                onClick={() => change(flag, module)}>
                                {flag ? `Non lues · ${unreadCount ?? "…"}` : "Toutes"}
                            </button>)}
                        </div>
                        <select className="select select-sm w-full sm:w-auto" aria-label="Filtrer par module"
                            value={module ?? ""} onChange={event => change(unread, event.target.value)}>
                            <option value="">Tous les modules</option>
                            <option value="fridge">Frigo</option>
                            <option value="shopping">Courses</option>
                            <option value="house">Maison</option>
                            <option value="release">Nouveautés</option>
                        </select>
                    </div>
                    {error && <ErrorNotice message={error} onRetry={actions.refresh} retrying={refreshing} className="my-2" />}
                    {actionError && <ErrorNotice message={actionError} className="mt-3" />}
                    {house == null ? <p className="py-8 text-center">Rejoins une maison pour recevoir des notifications.</p>
                        : !data ? !error && <p role="status" className="py-8 text-center">Chargement…</p>
                        : data.items.length ? groupNotifications(data.items).map(([label, items]) =>
                            <div key={label}>
                                <h2 className="mt-5 mb-2 px-1 text-xs font-bold tracking-widest uppercase opacity-70">{label}</h2>
                                <ul className="divide-y divide-base-300 overflow-hidden rounded-2xl border border-base-300 bg-base-100">
                                    {items.map(item => <NotificationEntry item={item} key={item.id} />)}
                                </ul>
                            </div>)
                        : <div className="grid justify-items-center gap-2 py-10">
                            <CheckCheck className="text-primary" size={30} />
                            <h2 className="font-semibold">Aucune notification ici</h2>
                            {(unread || module || page > 1) && <button className="btn btn-ghost text-primary"
                                onClick={() => change(false)}>Voir tout</button>}
                        </div>}
                    {(page > 1 || data?.has_more) && <div className="mt-4 flex items-center justify-center gap-3">
                        <button className="btn btn-circle btn-sm" aria-label="Page précédente" disabled={page === 1}
                            onClick={() => change(unread, module, page - 1)}><ChevronLeft size={16} /></button>
                        <span className="text-sm">Page {page}</span>
                        <button className="btn btn-circle btn-sm" aria-label="Page suivante" disabled={!data?.has_more}
                            onClick={() => change(unread, module, page + 1)}><ChevronRight size={16} /></button>
                    </div>}
                </section>
                <aside className="space-y-4 rounded-2xl bg-base-200 p-5 shadow-md">
                    <h2 className="flex items-center gap-2 text-lg font-bold">
                        <SlidersHorizontal size={20} /> Mes préférences
                    </h2>
                    <FridgeDigest key={userId} />
                    <Link to="/settings?section=notifications" className="btn btn-primary h-auto w-full py-2">
                        <Settings size={17} /> Gérer mes notifications
                    </Link>
                </aside>
            </div>
        </main>
    );
}

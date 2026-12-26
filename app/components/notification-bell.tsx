import { ErrorNotice } from "~/components/ErrorNotice";
import { capitalizeFirstLetter } from "~/tools/formater";
import { notificationDestination } from "~/tools/notification-targets";
import { ArrowRight, Bell, BellOff, CheckCheck, House,
    MailOpen, Refrigerator, ShoppingBasket, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import type { InboxItem } from "~/types/notifications";
import { useNotificationActions, useNotifications } from "./notification-provider";

const modules = {
    fridge: [Refrigerator, "Frigo", "bg-[#fff0d6] text-[#994d00]"],
    shopping: [ShoppingBasket, "Courses", "bg-[#e9edff] text-[#263da3]"],
    house: [House, "Maison", "bg-[#dcf6e8] text-[#09734d]"],
    release: [Sparkles, "Nouveautés", "bg-[#e9edff] text-[#263da3]"],
    other: [Bell, "NestBoard", "bg-base-200 text-base-content"],
} as const;

function relativeTime(date: Date) {
    const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
    if (minutes < 1) return "À l’instant";
    if (minutes < 60) return `Il y a ${minutes} min`;
    if (minutes < 1440) return `Il y a ${Math.floor(minutes / 60)} h`;
    return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function NotificationEntry({ item, close }: { item: InboxItem; close?: () => void }) {
    const actions = useNotificationActions();
    const pending = useNotifications(s => s.pending);
    const navigate = useNavigate();
    const unread = !item.read_at;
    const date = new Date(item.created_at);
    const [Icon, label, colors] = modules[item.module === "fridge" || item.module === "shopping" ||
        item.module === "house" || item.module === "release" ? item.module : "other"];
    const toggle = unread ? "Marquer comme lu" : "Marquer comme non lu";

    function open() {
        if (unread) void actions.markRead(item.id);
        const destination = notificationDestination(item);
        if (!destination) return;
        navigate(destination.path, { state: { notification: destination.state } });
        close?.();
    }

    return (
        <li className="flex items-center gap-1 px-3 py-3 transition-colors hover:bg-primary/5 focus-within:bg-primary/5">
            <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left"
                disabled={pending !== null} onClick={open}>
                <span className={`grid size-[35px] shrink-0 place-items-center rounded-[11px] ${colors}`}>
                    <Icon size={21} aria-hidden />
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className={`block text-sm ${unread ? "font-bold" : "font-medium"}`}>{item.title}</span>
                    <span className="mt-1 mb-1.5 block text-xs leading-relaxed opacity-80">
                        {item.module === "house" || item.module === "shopping"
                            ? capitalizeFirstLetter(item.message)
                            : item.message}
                    </span>
                    <span className="block text-xs opacity-70">{label} · <time dateTime={item.created_at}
                        title={date.toLocaleString("fr-FR")}>{relativeTime(date)}</time></span>
                </span>
            </button>
            <button type="button" className="btn btn-circle btn-ghost shrink-0" title={toggle}
                aria-label={toggle + " · " + item.title} disabled={pending !== null}
                onClick={() => unread ? actions.markRead(item.id) : actions.markUnread(item.id)}>
                {pending === item.id ? <span className="loading loading-spinner loading-xs" /> :
                    unread ? <span className="size-[9px] rounded-full bg-primary" /> :
                        <MailOpen size={16} className="opacity-65" aria-hidden />}
            </button>
        </li>
    );
}

function Panel({ close }: { close: () => void }) {
    const actions = useNotificationActions();
    const { preview, unreadCount, error, actionError, pending, refreshing } = useNotifications(s => s);
    const navigate = useNavigate();
    const data = preview?.data;
    useEffect(() => {
        actions.clearActionError();
        return actions.preview();
    }, [actions]);

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-1 pb-2">
                <h2 className="text-lg font-bold tracking-tight">Notifications</h2>
                <button type="button" className="btn btn-ghost btn-xs text-primary px-1"
                    disabled={!unreadCount || pending !== null} onClick={actions.markAllRead}>
                    <CheckCheck size={16} aria-hidden /> Tout marquer comme lu
                </button>
            </div>
            {error && <ErrorNotice message={error} onRetry={actions.refresh} retrying={refreshing} className="my-2" />}
            {actionError && <ErrorNotice message={actionError} />}
            {!data && !error && <div role="status" className="py-6 text-center">
                <span className="loading loading-spinner loading-sm" /> Chargement…
            </div>}
            {data && (data.items.length ?
                <ul className="min-h-0 divide-y divide-base-300 overflow-y-auto overscroll-contain rounded-lg [&>li]:px-1">
                    {data.items.map(item => <NotificationEntry key={item.id} item={item} close={close} />)}
                </ul> :
                <div className="grid justify-items-center gap-2 py-7 text-sm opacity-75">
                    <BellOff aria-hidden /> Aucune notification pour le moment
                </div>)}
            <button type="button" className="btn btn-soft btn-primary mt-2 w-full shrink-0 text-sm"
                onClick={() => { close(); navigate("/notifications"); }}>
                Voir toutes les notifications <ArrowRight size={16} />
            </button>
        </>
    );
}

export default function NotificationBell() {
    const count = useNotifications(s => s.unreadCount);
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const id = useId();
    const location = useLocation();

    useEffect(() => { setOpen(false); }, [location.key]);
    useEffect(() => {
        if (!open) return;
        function outside(event: Event) {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        }
        function escape(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setOpen(false);
                trigger.current?.focus();
            }
        }
        document.addEventListener("pointerdown", outside);
        document.addEventListener("focusin", outside);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("focusin", outside);
            document.removeEventListener("keydown", escape);
        };
    }, [open]);

    return (
        <div ref={root}>
            <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? id : undefined}
                aria-label={count ? `Notifications · ${count} non lue${count > 1 ? "s" : ""}` : "Notifications"}
                className={`btn btn-circle relative max-sm:btn-sm ${open ? "btn-soft btn-primary" : "btn-ghost"}`}
                onClick={() => setOpen(value => !value)}>
                <Bell size={23} aria-hidden />
                {!!count && <span className="absolute -top-1 -right-1 min-w-5 rounded-full border-2 border-base-100 bg-[#e52c3b] px-1 text-[11px] leading-4 font-bold text-white">
                    {count > 99 ? "99+" : count}
                </span>}
            </button>
            {open && <section id={id} aria-label="Notifications"
                className="absolute top-full right-[2.5vw] z-50 flex max-h-[min(80dvh,calc(100dvh-5rem))] w-[min(410px,95vw)] flex-col overflow-y-auto rounded-[18px] border border-base-300 bg-base-100 p-3.5 text-base-content shadow-[0_14px_48px_#0f173330] sm:right-6">
                <Panel close={() => setOpen(false)} />
            </section>}
        </div>
    );
}

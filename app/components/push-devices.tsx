import { apiErrorMessage } from "~/api/errors";
import { ErrorNotice } from "~/components/ErrorNotice";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Bell, ChevronRight, MonitorSmartphone, Smartphone, Trash2 } from "lucide-react";
import { apiClient } from "~/api/apiClient";

type Device = {
    id: number;
    device_name: string;
    enabled: boolean;
    last_seen_at: string;
    expires_at: string | null;
};

const base = "/notifications/push";
const expired = (device: Device) => !!device.expires_at && Date.parse(device.expires_at) <= Date.now();

export default function PushDevices() {
    const [items, setItems] = useState<Device[] | null>(null);
    const [current, setCurrent] = useState<number | null>(null);
    const [selected, setSelected] = useState<Device | null>(null);
    const [name, setName] = useState("");
    const [enabled, setEnabled] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [refresh, setRefresh] = useState(0);
    const dialog = useRef<HTMLDialogElement>(null);
    const local = useRef<PushSubscription | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        const options = { signal: controller.signal, timeout: 10000 };
        async function identify() {
            const worker = await navigator.serviceWorker?.getRegistration("/");
            const sub = await worker?.pushManager?.getSubscription();
            if (!sub || options.signal.aborted) return null;
            local.current = sub;
            const { data } = await apiClient.post(base + "/current", sub.toJSON(), options);
            return data.id as number | null;
        }
        setError("");
        setItems(null);
        Promise.all([apiClient.get<Device[]>(base + "/subscriptions", options), identify().catch(() => null)])
            .then(([{ data }, id]) => {
                if (options.signal.aborted) return;
                setItems(data.sort((a, b) => Number(b.id === id) - Number(a.id === id)));
                setCurrent(id);
            })
            .catch((e) => {
                if (!options.signal.aborted) setError(apiErrorMessage(e, "Impossible de charger tes appareils."));
            });
        return () => controller.abort();
    }, [refresh]);

    function edit(device: Device) {
        setSelected(device);
        setName(device.device_name);
        setEnabled(device.enabled);
        setConfirm(false);
        setError("");
        setMessage("");
        dialog.current?.showModal();
    }

    async function apply() {
        if (!selected || busy) return;
        const path = base + "/subscriptions/" + selected.id;
        setBusy(true);
        setError("");
        try {
            if (confirm) {
                await apiClient.delete(path, { timeout: 10000 });
                setItems(old => old?.filter(d => d.id !== selected.id) ?? []);
                setMessage("Appareil retiré. Tes autres abonnements restent inchangés.");
                if (selected.id === current) {
                    setCurrent(null);
                    await local.current?.unsubscribe().catch(() => false);
                }
            } else {
                const changes = {
                    ...(name.trim() !== selected.device_name ? { device_name: name.trim() } : {}),
                    ...(enabled !== selected.enabled ? { enabled } : {}),
                };
                await apiClient.patch(path, changes, { timeout: 10000 });
                setItems(old => old?.map(d => d.id === selected.id ? { ...d, ...changes } : d) ?? []);
                setMessage("Appareil mis à jour.");
            }
            dialog.current?.close();
        } catch (e) {
            setError(apiErrorMessage(e, "Modification impossible. Actualise la liste et réessaie."));
        } finally {
            setBusy(false);
        }
    }

    return <>
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xl font-bold">
                <MonitorSmartphone size={21} className="text-primary" /> Mes appareils
                {items && <span className="badge badge-soft badge-primary">{items.length}</span>}
            </h2>
            <button type="button" className="btn btn-ghost btn-sm text-primary" disabled={busy}
                onClick={() => { setMessage(""); setRefresh(v => v + 1); }}>Actualiser</button>
        </div>
        <p className="text-sm opacity-75">Gère les appareils abonnés aux notifications de ton compte. Les mettre en pause ou les retirer ne déconnecte pas les sessions.</p>
        {!selected && error && <ErrorNotice message={error} onRetry={() => setRefresh(n => n + 1)} />}
        {message && <p role="status" className="text-sm font-semibold">{message}</p>}
        {!items && !error && <p role="status">Chargement des appareils…</p>}
        {items && <div className="divide-y divide-base-300 rounded-xl border border-base-300 bg-base-100 px-3 sm:px-4">
            {!items.length && <p className="py-5 text-sm">Aucun appareil abonné. Active les notifications sur chaque appareil de ton choix.</p>}
            {items.map(device => {
                const here = device.id === current;
                const Icon = here && /Android|iPhone|iPad/.test(navigator.userAgent) ? Smartphone : MonitorSmartphone;
                return <div key={device.id} className="flex items-center gap-2 py-4 sm:gap-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <Icon size={20} />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="font-semibold [overflow-wrap:anywhere]">{device.device_name}</h3>
                        <div className="flex flex-wrap items-center gap-1 text-xs">
                            {here && <span className="font-semibold text-primary">Cet appareil ·</span>}
                            {expired(device) ? "Expiré" : device.enabled ? "Actif" : "En pause"}
                        </div>
                        <p className="text-xs opacity-70">Abonné le {new Date(device.last_seen_at).toLocaleDateString("fr-FR")}</p>
                    </div>
                    <button type="button" className="btn btn-sm btn-soft btn-primary min-h-11"
                        aria-label={"Gérer " + device.device_name} onClick={() => edit(device)}>Gérer</button>
                </div>;
            })}
        </div>}
        <Link className="btn btn-primary h-auto min-h-11 py-2" to="/settings?section=notifications">
            <Bell size={17} /> {current ? "Mes notifications" : "Abonner cet appareil"} <ChevronRight size={17} />
        </Link>
        <dialog ref={dialog} className="modal" aria-labelledby="device-title"
            onCancel={event => { if (busy) event.preventDefault(); }}
            onClose={() => { setSelected(null); setError(""); }}>
            <form className="modal-box max-w-md space-y-4 rounded-2xl bg-base-100 p-5"
                onSubmit={event => { event.preventDefault(); void apply(); }}>
                <h3 className="text-lg font-bold" id="device-title">{confirm ? "Retirer cet appareil ?" : "Gérer l’appareil"}</h3>
                {confirm ? <p className="text-sm [overflow-wrap:anywhere]">
                    <b>{selected?.device_name}</b> ne recevra plus de notifications push. Pour le réabonner, ouvre NestBoard sur cet appareil.
                </p> : <>
                    <label className="block space-y-2 text-sm font-medium">Nom de l’appareil
                        <input required maxLength={80} className="input w-full rounded-xl" value={name}
                            disabled={busy} onChange={event => setName(event.target.value)} />
                    </label>
                    {selected && !expired(selected) && <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
                        Recevoir les notifications push
                        <input className="toggle toggle-primary" type="checkbox" role="switch" checked={enabled}
                            disabled={busy} onChange={event => setEnabled(event.target.checked)} />
                    </label>}
                    <button type="button" className="btn btn-ghost text-error" disabled={busy}
                        onClick={() => { setConfirm(true); setError(""); }}>
                        <Trash2 size={16} /> Retirer cet appareil
                    </button>
                </>}
                {error && <ErrorNotice message={error} />}
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className="btn btn-ghost" disabled={busy}
                        onClick={() => dialog.current?.close()}>Annuler</button>
                    <button type="submit" className={confirm ? "btn btn-error" : "btn btn-primary"}
                        disabled={busy || (!confirm && (!name.trim() ||
                            (name.trim() === selected?.device_name && enabled === selected?.enabled)))}>
                        {busy ? "En cours…" : confirm ? "Retirer" : "Enregistrer"}
                    </button>
                </div>
            </form>
        </dialog>
    </>;
}

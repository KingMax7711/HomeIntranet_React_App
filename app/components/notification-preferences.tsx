import { digestEndpoint, isDigestTime, type DigestSettings } from "~/types/notifications";
import { ArrowRight, Bell, Clock3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "~/api/apiClient";
import { Link } from "react-router";
import { useNotificationActions } from "./notification-provider";

const groups = [
    ["Frigo · récapitulatif quotidien", [
        ["fridge.expiry", "Produits à consommer bientôt"],
        ["fridge.expired", "Dates dépassées"],
    ]],
    ["Frigo · au fil de la journée", [["fridge.item", "Stock faible"]]],
    ["Courses", [
        ["shopping.created", "Nouvelle liste"],
        ["shopping.started", "Courses commencées"],
        ["shopping.completed", "Courses terminées et produits à ranger"],
    ]],
    ["Maison", [["house.joined", "Arrivée d’un membre"], ["house.left", "Départ d’un membre"]]],
    ["Affichage", [["display.toast", "Afficher une alerte temporaire"]]],
] as const;

type Key = typeof groups[number][1][number][0];
type Preferences = Record<Key, boolean> & DigestSettings;
const keys: Key[] = groups.flatMap(([, rows]) => rows.map(([key]) => key));
const fields: (keyof Preferences)[] = [...keys, "digest_time"];

export default function NotificationPreferences() {
    const actions = useNotificationActions();
    const [saved, setSaved] = useState<Preferences | null>(null);
    const [draft, setDraft] = useState<Preferences | null>(null);
    const [retry, setRetry] = useState(0);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [saving, setSaving] = useState(false);
    const request = useRef<AbortController | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        request.current = controller;
        setError("");
        apiClient.get<Preferences>(digestEndpoint, { signal: controller.signal, timeout: 10000 })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                if (!isDigestTime(data.digest_time) || !keys.every(k => typeof data[k] === "boolean")) throw new Error();
                setSaved(data);
                setDraft(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) setError("Impossible de charger tes préférences.");
            });
        return () => request.current?.abort();
    }, [retry]);

    const validTime = isDigestTime(draft?.digest_time);
    const changed = fields.filter(k => draft?.[k] !== saved?.[k]);
    async function save() {
        if (!draft || !validTime || saving || !changed.length) return;
        const controller = new AbortController();
        request.current = controller;
        setSaving(true);
        setError("");
        try {
            const changes = Object.fromEntries(changed.map(k => [k, draft[k]]));
            const { data } = await apiClient.patch<Preferences>(digestEndpoint, changes,
                { signal: controller.signal, timeout: 10000 });
            if (controller.signal.aborted) return;
            setSaved(data);
            setSuccess(true);
            setDraft(data);
            actions.preferencesChanged(data["display.toast"]);
        } catch {
            if (!controller.signal.aborted) setError("Enregistrement impossible. Réessaie.");
        } finally {
            if (!controller.signal.aborted) setSaving(false);
        }
    }

    if (!saved || !draft) {
        return error ? (
            <div role="alert" className="space-y-3">
                <p>{error}</p>
                <button className="btn btn-sm" onClick={() => setRetry(n => n + 1)}>Réessayer</button>
            </div>
        ) : <p role="status">Chargement des préférences…</p>;
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                    <Bell className="text-primary" size={21} /> Mes notifications
                </h2>
                <Link to="/notifications" className="btn btn-sm btn-ghost text-primary">
                    Historique <ArrowRight size={16} />
                </Link>
            </div>
            <div className="space-y-3 rounded-xl bg-primary/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 font-semibold" htmlFor="digest-time">
                        <Clock3 size={21} className="shrink-0 text-primary" /> Le point sur ton frigo
                    </label>
                    <input type="time" required step={60} id="digest-time" disabled={saving}
                        aria-describedby="digest-info" className="input w-36 rounded-xl text-lg font-bold tabular-nums"
                        value={draft.digest_time} onChange={event => {
                            setDraft({ ...draft, digest_time: event.target.value });
                            setSuccess(false);
                            setError("");
                        }} />
                </div>
                <p id="digest-info" className="text-sm opacity-80">
                    {!validTime ? "Choisis une heure valide." :
                        draft["fridge.expiry"] || draft["fridge.expired"]
                            ? "Heure de Paris. Un seul point par jour, uniquement si une échéance change."
                            : "Les deux alertes de péremption sont désactivées. Ton horaire reste enregistré."}
                </p>
            </div>
            {groups.map(([title, rows]) => (
                <fieldset key={title} disabled={saving} className="min-w-0">
                    <legend className="mb-2 text-xs font-bold tracking-wider uppercase opacity-70">{title}</legend>
                    <div className="divide-y divide-base-300 rounded-xl border border-base-300 bg-base-100">
                        {rows.map(([key, label]) => (
                            <label key={key} className="flex cursor-pointer items-center justify-between gap-3 p-3 text-sm sm:px-4">
                                {label}
                                <input type="checkbox" role="switch" className="toggle toggle-primary shrink-0"
                                    checked={draft[key]} onChange={event => {
                                        setDraft({ ...draft, [key]: event.target.checked });
                                        setSuccess(false);
                                        setError("");
                                    }} />
                            </label>
                        ))}
                    </div>
                </fieldset>
            ))}
            <p className="text-sm opacity-75">Les alertes sont silencieuses. La cloche reste à jour même si tu désactives les alertes temporaires.</p>
            {error && <p role="alert" className="text-sm text-error">{error}</p>}
            {success && <p role="status" className="text-sm font-semibold">Préférences enregistrées.</p>}
            <div className="flex flex-wrap justify-end gap-2">
                <button className="btn btn-ghost" disabled={saving || !changed.length}
                    onClick={() => { setDraft(saved); setError(""); }}>Annuler</button>
                <button className="btn btn-primary" disabled={saving || !validTime || !changed.length} onClick={save}>
                    {saving ? "Enregistrement…" : "Enregistrer"}
                </button>
            </div>
        </div>
    );
}

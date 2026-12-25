import { ErrorNotice, FieldError } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import { digestEndpoint, isDigestTime, type DigestSettings } from "~/types/notifications";
import { ArrowRight, Bell, Clock3, MonitorSmartphone, Moon, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "~/api/apiClient";
import { Link } from "react-router";
import { useNotificationActions } from "./notification-provider";
import PushPermission from "./push-permission";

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
] as const;

type Key = typeof groups[number][1][number][0];
type Flag = Key | `push.${Key}` | "display.toast" | "quiet_enabled" | "hide_content";
type Preferences = Record<Flag, boolean> & DigestSettings & { quiet_start: string; quiet_end: string };
const flags: Flag[] = ["display.toast", "quiet_enabled", "hide_content"];
for (const [, rows] of groups) {
    for (const [key] of rows) flags.push(key, `push.${key}`);
}
const fields: (keyof Preferences)[] = [...flags, "digest_time", "quiet_start", "quiet_end"];
const endpoint = digestEndpoint + "&include_push=true";

function validate(data: Preferences) {
    if (!isDigestTime(data.digest_time) || !isDigestTime(data.quiet_start) || !isDigestTime(data.quiet_end)
        || !flags.every(k => typeof data[k] === "boolean")) throw new Error("Préférences incomplètes");
}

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
        apiClient.get<Preferences>(endpoint, { signal: controller.signal, timeout: 10000 })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                validate(data);
                setSaved(data);
                setDraft(data);
            })
            .catch((error) => {
                if (!controller.signal.aborted) setError(apiErrorMessage(error, "Impossible de charger tes préférences."));
            });
        return () => request.current?.abort();
    }, [retry]);

    const validTime = isDigestTime(draft?.digest_time);
    const validQuiet = isDigestTime(draft?.quiet_start) && isDigestTime(draft?.quiet_end)
        && draft?.quiet_start !== draft?.quiet_end;
    const changed = fields.filter(k => draft?.[k] !== saved?.[k]);

    function update(values: Partial<Preferences>) {
        setDraft(old => old && { ...old, ...values });
        setSuccess(false);
        setError("");
    }

    async function save() {
        if (!draft || !validTime || !validQuiet || saving || !changed.length) return;
        const controller = new AbortController();
        request.current = controller;
        setSaving(true);
        setError("");
        try {
            const changes = Object.fromEntries(changed.map(k => [k, draft[k]]));
            if (changed.includes("quiet_start") || changed.includes("quiet_end")) {
                changes.quiet_start = draft.quiet_start;
                changes.quiet_end = draft.quiet_end;
            }
            const { data } = await apiClient.patch<Preferences>(endpoint, changes,
                { signal: controller.signal, timeout: 10000 });
            if (controller.signal.aborted) return;
            validate(data);
            setSaved(data);
            setSuccess(true);
            setDraft(data);
            actions.preferencesChanged(data["display.toast"]);
        } catch (error) {
            if (!controller.signal.aborted) setError(apiErrorMessage(error, "Enregistrement impossible. Réessaie."));
        } finally {
            if (!controller.signal.aborted) setSaving(false);
        }
    }

    if (!saved || !draft) {
        return error ? (
            <ErrorNotice message={error} onRetry={() => setRetry(n => n + 1)} />
        ) : <p role="status">Chargement des préférences…</p>;
    }

    const toggle = (key: Flag, label: string) => (
        <label className="grid min-h-11 cursor-pointer place-items-center">
            <input type="checkbox" role="switch" aria-label={label} className="toggle toggle-primary toggle-sm sm:toggle-md"
                checked={draft[key]} disabled={saving} onChange={event => update({ [key]: event.target.checked })} />
        </label>
    );
    const columns = "grid grid-cols-[minmax(0,1fr)_3.25rem_3.25rem] items-center gap-1 sm:grid-cols-[minmax(0,1fr)_5rem_5rem]";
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
            <PushPermission />
            <Link to="/settings?section=appareils" className="btn btn-soft btn-primary">
                <MonitorSmartphone size={17} /> Mes appareils <ArrowRight size={16} />
            </Link>
            <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-3 sm:p-4">
                <h3 className="flex items-center gap-2 font-semibold">
                    <SlidersHorizontal size={19} className="text-primary" /> Préférences de réception
                </h3>
                <p className="text-sm opacity-75">Interne pour la cloche de NestBoard, push pour tes appareils actifs. Tu peux choisir les deux. Tes propres actions ne déclenchent pas d’alerte pour toi.</p>
                {groups.map(([title, rows]) => (
                    <div key={title}>
                        <div className={columns + " text-center text-xs font-semibold text-primary"}>
                            <h4 className="py-2 text-left">{title}</h4>
                            <span>Interne</span><span>Push</span>
                        </div>
                        {rows.map(([key, label]) => (
                            <div key={key} className={columns + " border-t border-base-300 py-1 text-sm"}>
                                <span className="[overflow-wrap:anywhere]">{label}</span>
                                {toggle(key, label + " · Interne")}
                                {toggle(`push.${key}`, label + " · Push")}
                            </div>
                        ))}
                    </div>
                ))}
            </section>
            <section className="space-y-3 rounded-xl bg-primary/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 font-semibold" htmlFor="digest-time">
                        <Clock3 size={21} className="shrink-0 text-primary" /> Le point sur ton frigo
                    </label>
                    <input type="time" required step={60} id="digest-time" disabled={saving}
                        aria-describedby="digest-info" className="input w-36 rounded-xl text-lg font-bold tabular-nums"
                        value={draft.digest_time} onChange={event => update({ digest_time: event.target.value })} />
                </div>
                <p id="digest-info" className="text-sm opacity-80">
                    {!validTime ? "Choisis une heure valide." :
                        draft["fridge.expiry"] || draft["fridge.expired"] || draft["push.fridge.expiry"] || draft["push.fridge.expired"]
                            ? "Heure de Paris. Un seul point par jour, uniquement si une échéance change."
                            : "Les alertes de péremption sont désactivées. Ton horaire reste enregistré."}
                </p>
            </section>
            <section className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4">
                <h3 className="flex items-center gap-2 font-semibold">
                    <Moon size={19} className="shrink-0 text-primary" /> Tranquillité et confidentialité
                </h3>
                <div className="flex items-center justify-between gap-2">
                    <div><h4 className="text-sm font-semibold">Heures silencieuses</h4>
                        <p className="text-xs opacity-70">Suspendre les push automatiques sur tous tes appareils, sans modifier la cloche.</p></div>
                    {toggle("quiet_enabled", "Heures silencieuses")}
                </div>
                {(draft.quiet_enabled || !validQuiet) && <div className="space-y-2 rounded-xl bg-base-200 p-3 text-sm">
                    <div className="flex flex-wrap gap-3">
                        {(["quiet_start", "quiet_end"] as const).map(key =>
                            <label key={key} className="min-w-0 flex-1 font-medium">
                                {key === "quiet_start" ? "De" : "À"}
                                <input className="input mt-1 w-full min-w-24 rounded-xl" type="time" required
                                    disabled={saving} value={draft[key]} aria-invalid={!validQuiet}
                                    onChange={event => update({ [key]: event.target.value })} />
                            </label>)}
                    </div>
                    {validQuiet ? <p className="text-xs opacity-75">Heure de Paris{draft.quiet_start > draft.quiet_end ? " · Fin le lendemain" : ""}</p> :
                        <FieldError message="Choisis deux horaires valides et différents." />}
                </div>}
                <div className="flex items-center justify-between gap-2 border-t border-base-300 pt-3">
                    <div><h4 className="text-sm font-semibold">Toujours masquer le contenu</h4>
                        <p className="text-xs opacity-70">Affiche uniquement « Nouvelle notification », même sur un appareil déverrouillé. Sinon, les aperçus dépendent des réglages de l’appareil.</p></div>
                    {toggle("hide_content", "Toujours masquer le contenu")}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-base-300 pt-3">
                    <div><h4 className="text-sm font-semibold">Alertes temporaires</h4>
                        <p className="text-xs opacity-70">Afficher une alerte dans NestBoard, en plus de la cloche.</p></div>
                    {toggle("display.toast", "Afficher une alerte temporaire")}
                </div>
            </section>
            {success && <p role="status" className="text-sm font-semibold">Préférences enregistrées.</p>}
            {changed.length > 0 && <div className="sticky bottom-2 z-10 rounded-xl border border-base-300 bg-base-100 p-2 shadow-md">
                {error && <ErrorNotice message={error} />}
                <div className="flex flex-wrap justify-end gap-2">
                    <button className="btn btn-ghost" disabled={saving}
                        onClick={() => { setDraft(saved); setError(""); }}>Annuler</button>
                    <button className="btn btn-primary" disabled={saving || !validTime || !validQuiet} onClick={save}>
                        {saving ? "Enregistrement…" : "Enregistrer"}
                    </button>
                </div>
            </div>}
        </div>
    );
}

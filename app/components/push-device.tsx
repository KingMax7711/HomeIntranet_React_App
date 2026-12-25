import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { BellRing, BellOff, Send } from "lucide-react";
import { apiClient } from "~/api/apiClient";
import { isAppleMobile } from "~/tools/push-permission";

const base = "/notifications/push";

export default function PushDevice() {
    const [device, setDevice] = useState<number | null>(null);
    const [paused, setPaused] = useState(false);
    const [busy, setBusy] = useState(true);
    const [errorMessage, setErrorMessage] = useState("");
    const [message, setMessage] = useState("");
    const [retry, setRetry] = useState(0);
    const manager = useRef<PushManager | null>(null);
    const key = useRef<Uint8Array<ArrayBuffer> | null>(null);
    const sub = useRef<PushSubscription | null>(null);
    const active = useRef(false);

    useEffect(() => {
        active.current = true;
        const controller = new AbortController();
        const signal = controller.signal;
        async function init() {
            setBusy(true);
            setMessage("");
            setErrorMessage("");
            const { data } = await apiClient.get(base + "/config", { signal });
            if (!data.enabled) {
                setMessage("Les notifications push sont désactivées sur ce serveur.");
                return;
            }
            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.getSubscription();
            if (signal.aborted) return;
            const bytes = atob(data.public_key.replace(/-/g, "+").replace(/_/g, "/"));
            manager.current = registration.pushManager;
            sub.current = subscription;
            if (subscription) {
                const response = await apiClient.post(base + "/current", subscription.toJSON(), { signal });
                if (signal.aborted) return;
                setDevice(response.data.id);
                setPaused(!!response.data.id && response.data.enabled === false);
            }
            key.current = Uint8Array.from(bytes, c => c.charCodeAt(0));
        }
        init().catch((e) => {
            if (!signal.aborted) setErrorMessage(apiErrorMessage(e, "Vérification de l’abonnement impossible."));
        }).finally(() => { if (!signal.aborted) setBusy(false); });
        return () => { active.current = false; controller.abort(); };
    }, [retry]);

    async function run(action: "subscribe" | "remove" | "test") {
        if (busy || !manager.current || !key.current) return;
        setBusy(true);
        setMessage("");
        setErrorMessage("");
        try {
            if (action === "subscribe") {
                const subscription = sub.current ?? await manager.current.subscribe({
                    userVisibleOnly: true, applicationServerKey: key.current,
                });
                if (!active.current) return;
                sub.current = subscription;
                const { data } = await apiClient.post(base + "/subscriptions", {
                    subscription: subscription.toJSON(),
                    device_name: isAppleMobile() ? "iPhone / iPad" :
                        /android/i.test(navigator.userAgent) ? "Android" : "Navigateur",
                });
                setDevice(data.id);
                setPaused(false);
                setMessage("Cet appareil est abonné. Tu peux envoyer un test.");
            } else if (action === "test" && sub.current) {
                await apiClient.post(base + "/test", sub.current.toJSON(), { timeout: 20000 });
                setMessage("Test accepté par le service push. Vérifie les notifications de cet appareil.");
            } else if (action === "remove") {
                if (device) await apiClient.delete(base + "/subscriptions/" + device);
                setDevice(null);
                await sub.current?.unsubscribe();
                sub.current = null;
                setMessage("Abonnement retiré sur cet appareil.");
            }
        } catch (error) {
            const status = axios.isAxiosError(error) ? error.response?.status : undefined;
            if (status === 404 || status === 410) {
                setDevice(null);
                if (status === 410) {
                    await sub.current?.unsubscribe().catch(() => false);
                    sub.current = null;
                }
                setErrorMessage("L’abonnement n’est plus actif. Abonne à nouveau cet appareil.");
            } else if (status === 409) {
                setPaused(true);
                setErrorMessage("Appareil en pause. Réactive-le dans Mes appareils.");
            } else if (status === 429) setErrorMessage("Attends 30 secondes avant un autre test.");
            else if (status === 422) setErrorMessage("Abonnement non reconnu. Retire l’abonnement local et réessaie.");
            else setErrorMessage(apiErrorMessage(error, "Impossible de terminer cette action. Vérifie ta connexion et réessaie."));
        } finally {
            setBusy(false);
        }
    }

    return <div className="space-y-3">
        {errorMessage ? <ErrorNotice message={errorMessage} /> : <p role="status" className="text-sm">{busy ? "Vérification en cours…" : message ||
            (device && paused ? "En pause. Réactive les notifications dans Mes appareils." :
                device ? "Cet appareil est abonné." : "Abonne cet appareil pour recevoir un test.")}</p>}
        <div className="flex flex-wrap gap-2">
            {key.current ? <>
                {device ? <button type="button" className="btn btn-primary" disabled={busy || paused}
                    onClick={() => run("test")}><Send size={17} /> Envoyer un test</button> :
                    <button type="button" className="btn btn-primary h-auto min-h-11 py-2" disabled={busy}
                        onClick={() => run("subscribe")}><BellRing size={17} /> Abonner cet appareil</button>}
                {sub.current && <button type="button" className="btn btn-ghost h-auto min-h-11 py-2"
                    disabled={busy} onClick={() => run("remove")}>
                    <BellOff size={17} /> {device ? "Désabonner" : "Retirer l’abonnement local"}
                </button>}
            </> : !busy && <button type="button" className="btn btn-soft" onClick={() => setRetry(n => n + 1)}>
                Réessayer
            </button>}
        </div>
    </div>;
}

import { useEffect, useState } from "react";
import { Link } from "react-router";
import PushDevice from "./push-device";
import { BellRing, ChevronRight, RefreshCw, Smartphone } from "lucide-react";
import { isAppleMobile, prepareWorker, pushSupport, type PushState } from "~/tools/push-permission";

const labels: Record<PushState, [string, string]> = {
    loading: ["Vérification…", "Vérification de la compatibilité de cet appareil."],
    insecure: ["HTTPS requis", "Ouvre NestBoard avec une connexion HTTPS de confiance."],
    install: ["Écran d’accueil requis", "Ouvre NestBoard depuis son icône sur l’écran d’accueil de ton iPhone ou iPad. Si nécessaire, ajoute-la depuis Safari."],
    unsupported: ["Indisponible", "Ce navigateur ne prend pas en charge les notifications push dans ce contexte."],
    "worker-error": ["Indisponible", "Le service de notifications n’a pas pu démarrer. Vérifie ta connexion et réessaie."],
    "request-error": ["Erreur", "Impossible de demander l’autorisation. Vérifie les réglages de ton navigateur."],
    default: ["À autoriser", "Autorise les notifications, puis abonne cet appareil pour recevoir un test."],
    asking: ["En attente", "Confirme ton choix dans la fenêtre de ton appareil."],
    dismissed: ["Sans réponse", "Aucun choix enregistré. Tu peux réessayer plus tard."],
    denied: ["Bloquées", "Dans les paramètres de ton navigateur, autorise les notifications pour ce site. Vérifie aussi les autorisations du navigateur sur ton appareil."],
    granted: ["Autorisées", "Les tests sont envoyés uniquement à cet appareil."],
};

export default function PushPermission() {
    const [state, setState] = useState<PushState>("loading");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let disposed = false;
        let permission: PermissionStatus | undefined;
        function refresh() {
            if (disposed || document.hidden) return;
            const current = Notification.permission;
            setState(old => current === "default" && ["asking", "dismissed", "request-error"].includes(old)
                ? old : current);
        }
        async function init() {
            const issue = pushSupport();
            if (issue) return setState(issue);
            await prepareWorker();
            if (disposed) return;
            setState(Notification.permission);
            window.addEventListener("focus", refresh);
            window.addEventListener("pageshow", refresh);
            document.addEventListener("visibilitychange", refresh);
            try {
                permission = await navigator.permissions?.query({ name: "notifications" });
                if (!disposed) permission?.addEventListener("change", refresh);
            } catch {
                // Certains navigateurs exposent uniquement Notification.permission.
            }
        }
        init().catch(() => { if (!disposed) setState("worker-error"); });
        return () => {
            disposed = true;
            window.removeEventListener("focus", refresh);
            window.removeEventListener("pageshow", refresh);
            document.removeEventListener("visibilitychange", refresh);
            permission?.removeEventListener("change", refresh);
        };
    }, [attempt]);

    async function ask() {
        setState("asking");
        try {
            // Le geste utilisateur doit appeler directement l’API native, notamment sur iOS.
            const choice = await Notification.requestPermission();
            setState(choice === "default" ? "dismissed" : choice);
        } catch {
            setState("request-error");
        }
    }

    const [label, description] = labels[state];
    return <section aria-labelledby="push-title" className="space-y-3 rounded-xl border border-base-300 bg-base-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="push-title" className="flex items-center gap-2 font-semibold">
                <Smartphone size={20} className="text-primary" /> Notifications push
            </h3>
            <span className={"rounded-full px-3 py-1 text-xs font-semibold " +
                (state === "granted" ? "bg-success/15 text-base-content" : "bg-primary/10 text-primary")}>
                {label}
            </span>
        </div>
        <p role="status" className="text-sm opacity-80">
            {state === "denied" && isAppleMobile()
                ? "Dans Réglages → Notifications → NestBoard, active « Autoriser les notifications »."
                : description}
        </p>
        {state === "granted" && <PushDevice />}
        {["default", "dismissed"].includes(state) &&
            <button type="button" className="btn btn-primary h-auto min-h-11 py-2" onClick={ask}>
                <BellRing size={17} /> Autoriser les notifications
            </button>}
        {state === "install" && <Link className="btn btn-primary" to="/settings?section=installation">
            Guide d’installation <ChevronRight size={17} />
        </Link>}
        {["worker-error", "request-error", "denied"].includes(state) &&
            <button type="button" className="btn btn-soft btn-primary" onClick={() => {
                setState("loading");
                setAttempt(value => value + 1);
            }}>
                <RefreshCw size={16} /> {state === "denied" ? "Vérifier l’autorisation" : "Réessayer"}
            </button>}
    </section>;
}

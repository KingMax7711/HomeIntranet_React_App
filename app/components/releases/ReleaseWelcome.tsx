import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useNavigation } from "react-router";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { apiClient } from "~/api/apiClient";
import { apiErrorMessage } from "~/api/errors";
import { authSessionKey, useAuthStore } from "~/stores/auth";
import { discoverySteps } from "~/releases/discovery";
import { stepNumber, type Progress } from "~/releases/progress";
import { useDiscoveryProgress } from "~/releases/useDiscoveryProgress";
import { DiscoveryTour } from "./DiscoveryTour";
import { useRelease } from "./ReleaseProvider";
import styles from "../../routes/protected/whats_new.module.css";

type Opening = { opened: boolean; progress: Progress | null; notified: boolean };

function AutomaticTour({ initial }: { initial: Progress }) {
    const { release, status } = useRelease();
    const navigate = useNavigate();
    const requestedNotes = useRef(false);
    const { stepId, visit, finish, pause, tour, error, retry } = useDiscoveryProgress(initial.release_key, initial);
    const steps = discoverySteps(release);
    useEffect(() => {
        if (requestedNotes.current && tour === "finished" && status === "completed") {
            requestedNotes.current = false;
            void navigate("/whats_new");
        }
    }, [tour, status, navigate]);
    if (tour === "finished" || tour === "paused") return error ? (
        <div role="status" className={styles.reminder}>
            {error}<button onClick={retry}>Réessayer</button><Link to="/whats_new">Voir les nouveautés</Link>
        </div>
    ) : null;
    if (!release || !steps.length) return null;
    return (
        <div className={styles.page} style={{ display: "contents" }}>
            <DiscoveryTour open title={release.title} steps={steps} step={stepNumber(steps, stepId)}
                badge={initial.release_key === "preview" ? "Aperçu · Prochaine version" : "Version " + initial.release_key}
                onStep={visit} onPause={pause} onFinish={() => {
                    requestedNotes.current = true;
                    finish();
                }} />
        </div>
    );
}

export function ReleaseWelcome({ available }: { available: boolean }) {
    const { release, version, status, mode, record } = useRelease();
    const [opened, setOpened] = useState<Progress | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const location = useLocation();
    const navigation = useNavigation();
    const authenticated = useAuthStore(s => s.status === "authenticated");
    const touched = useRef(false);
    const home = location.pathname === "/" && !location.search && !location.hash && !location.state?.notification;
    const eligible = home && available && authenticated && navigation.state === "idle";

    useEffect(() => {
        const defer = () => { touched.current = true; };
        const events = ["pointerdown", "keydown", "input", "wheel", "touchstart", "scroll", "focusin"];
        for (const event of events) window.addEventListener(event, defer, { passive: true });
        return () => { for (const event of events) window.removeEventListener(event, defer); };
    }, []);

    useEffect(() => {
        if (!eligible || !version || mode !== "discovery" || status !== "new" || !discoverySteps(release).length) return;
        let cancelled = false;
        const safe = () => !cancelled && !touched.current && !document.hidden &&
            !document.querySelector('dialog[open], [aria-modal="true"], [aria-expanded="true"], .dropdown:focus-within') &&
            (!document.activeElement || document.activeElement === document.body);
        const timer = window.setTimeout(async () => {
            if (!safe()) return;
            try {
                const { data } = await apiClient.post<Opening>("/users/me/discovery/" + version + "/open", null, {
                    sessionKey: authSessionKey(), timeout: 5000,
                });
                if (cancelled || data?.progress?.release_key !== version) return;
                record(data.progress, data.notified);
                if (data.opened && safe()) setOpened(data.progress);
            } catch { /* En cas de doute, garder l’accès manuel et ne pas interrompre l’accueil. */ }
        }, 500);
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [eligible, mode, record, release, status, version]);

    async function dismiss() {
        setSaving(true);
        setError("");
        try {
            const { data } = await apiClient.put<Progress>("/users/me/discovery/" + version,
                { status: "seen" }, { sessionKey: authSessionKey(), timeout: 5000 });
            record(data);
        } catch (cause) {
            setError(apiErrorMessage(cause, "Impossible de fermer l’annonce pour le moment."));
        } finally {
            setSaving(false);
        }
    }

    if (opened && opened.release_key === version) {
        return <AutomaticTour initial={opened} />;
    }
    if (!eligible || !release || mode !== "banner" || status !== "new") return null;
    return (
        <aside className="relative mx-3 mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4 pr-12 md:mx-10">
            <Sparkles className="text-primary" size={22} />
            <div className="min-w-40 flex-1">
                <h2 className="font-bold text-primary">{release.title}</h2>
                <p className="text-sm">{release.summary}</p>
            </div>
            <Link to="/whats_new" className="btn btn-primary btn-sm">Voir les nouveautés <ArrowRight size={16} /></Link>
            <button type="button" className="btn btn-circle btn-ghost absolute top-1 right-1" aria-label="Fermer l’annonce"
                disabled={saving} onClick={dismiss}><X size={18} /></button>
            {error && <p className="basis-full text-sm text-error" role="status">{error}</p>}
        </aside>
    );
}

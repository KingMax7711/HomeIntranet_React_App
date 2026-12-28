import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck, Download, Globe, Monitor, Smartphone } from "lucide-react";

type InstallPrompt = Event & {
    prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
};

const guides = {
    ios: {
        label: "iPhone / iPad",
        steps: [
            "Ouvre NestBoard dans Safari et touche Partager.",
            "Choisis « Sur l’écran d’accueil » dans le menu.",
            "Si l’option apparaît, active « Ouvrir comme app web », puis touche Ajouter.",
        ],
    },
    android: {
        label: "Android",
        steps: [
            "Ouvre NestBoard dans Chrome et touche le menu ⋮.",
            "Choisis « Ajouter à l’écran d’accueil » ou « Installer l’application ».",
            "Si Chrome te propose un choix, sélectionne « Installer » pour ouvrir NestBoard dans sa propre fenêtre.",
        ],
    },
    desktop: {
        label: "Ordinateur",
        steps: [
            "Ouvre NestBoard dans Chrome ou Edge.",
            "Clique sur l’icône d’installation dans la barre d’adresse ou cherche Installer dans le menu du navigateur.",
            "Confirme l’installation pour ouvrir NestBoard dans sa propre fenêtre.",
        ],
    },
};

type Platform = keyof typeof guides;
const InstallContext = createContext({
    installed: false, available: false, secure: true, message: "", install: async () => {},
});

// Conserver l’invitation pendant la navigation, y compris avant la connexion.
export function InstallationProvider({ children }: { children: ReactNode }) {
    const prompt = useRef<InstallPrompt | null>(null);
    const [available, setAvailable] = useState(false);
    const [installed, setInstalled] = useState(false);
    const [secure, setSecure] = useState(true);
    const [message, setMessage] = useState("");

    useEffect(() => {
        setSecure(window.isSecureContext);
        const standalone = window.matchMedia("(display-mode: standalone)");
        function detect() {
            setInstalled(standalone.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone);
        }
        function ready(event: Event) {
            if (!("prompt" in event) || typeof event.prompt !== "function") return;
            event.preventDefault();
            prompt.current = event as InstallPrompt;
            setAvailable(true);
            setMessage("");
        }
        function done() {
            prompt.current = null;
            setAvailable(false);
            setInstalled(true);
            setMessage("");
        }
        detect();
        standalone.addEventListener("change", detect);
        window.addEventListener("beforeinstallprompt", ready);
        window.addEventListener("appinstalled", done);
        return () => {
            standalone.removeEventListener("change", detect);
            window.removeEventListener("beforeinstallprompt", ready);
            window.removeEventListener("appinstalled", done);
        };
    }, []);

    async function install() {
        const event = prompt.current;
        if (!event) return;
        prompt.current = null;
        setAvailable(false);
        try {
            const result = await event.prompt();
            setMessage(result?.outcome === "accepted"
                ? "Demande acceptée. Ton appareil finalise l’installation."
                : "Installation annulée. Tu peux toujours utiliser NestBoard ici.");
        } catch {
            setMessage("L’installation directe est indisponible. Suis les étapes ci-dessous.");
        }
    }

    return <InstallContext.Provider value={{ installed, available, secure, message, install }}>
        {children}
    </InstallContext.Provider>;
}

export function Installation() {
    const { installed, available, secure, message, install } = useContext(InstallContext);
    const [platform, setPlatform] = useState<Platform>("desktop");
    useEffect(() => {
        if (/android/i.test(navigator.userAgent)) setPlatform("android");
        else if (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) setPlatform("ios");
    }, []);

    return <>
        <h2 className="flex items-center gap-2 text-xl font-bold">
            <Download className="text-primary" size={21} /> Installation
        </h2>
        <div className="space-y-4 rounded-xl border border-base-300 bg-base-100 p-4">
            <div className="flex items-center gap-3">
                <img src="/nestboard-192.png" alt="" className="size-14 rounded-xl border border-base-300" />
                <div>
                    <h3 className="text-lg font-bold">NestBoard</h3>
                    <p role="status" className="flex items-center gap-1.5 text-sm">
                        {installed ? <><CircleCheck size={16} className="text-success" /> Application installée</>
                            : <><Globe size={16} /> Dans le navigateur</>}
                    </p>
                </div>
            </div>
            <p className="text-sm">{installed
                ? "Tu peux lancer NestBoard depuis son icône. Aucune réinstallation nécessaire."
                : "Retrouve ta maison, tes courses et ton frigo en ouvrant NestBoard depuis son icône, dans une fenêtre dédiée."}</p>
            {!installed && secure && available &&
                <button type="button" className="btn btn-primary" onClick={install}>
                    <Download size={18} /> Installer NestBoard
                </button>}
            {!installed && <p role="status" className="text-sm empty:hidden">{secure ? message :
                "Ouvre NestBoard via une connexion HTTPS de confiance pour l’installer."}</p>}
        </div>
        <details key={String(installed)} open={!installed} className="rounded-xl border border-base-300 bg-base-100 p-4">
            <summary className="cursor-pointer font-semibold">Comment installer NestBoard ?</summary>
            <div role="group" aria-label="Appareil" className="my-4 flex flex-wrap gap-1 rounded-xl bg-base-200 p-1">
                {(Object.keys(guides) as Platform[]).map(id => {
                    const Icon = id === "desktop" ? Monitor : Smartphone;
                    return <button key={id} type="button" aria-pressed={platform === id}
                        className="flex min-h-11 flex-auto items-center justify-center gap-1 rounded-lg px-2 text-sm font-medium hover:bg-base-100 aria-pressed:bg-base-100 aria-pressed:text-primary aria-pressed:shadow-sm"
                        onClick={() => setPlatform(id)}>
                        <Icon size={16} /> {guides[id].label}
                    </button>;
                })}
            </div>
            <ol className="space-y-3 text-sm">
                {guides[platform].steps.map((step, index) => <li key={step} className="flex items-start gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary">{index + 1}</span>
                    <span className="pt-1">{step}</span>
                </li>)}
            </ol>
        </details>
        <p className="text-sm opacity-75">L’installation est facultative. Tu peux continuer à utiliser NestBoard dans ton navigateur. Une connexion Internet reste nécessaire.</p>
    </>;
}

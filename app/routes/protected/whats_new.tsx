import {
    ArrowDown, ArrowRight, Bell, CheckCheck, ChevronDown, ChevronRight, CirclePlay, Clock3, Download,
    FileDown, History, House, PackageCheck, Refrigerator, Search, ShieldCheck, ShoppingBasket,
    Smartphone, Sparkles, WandSparkles, WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { categories, destinations, type Change, type Release, type ReleaseContent } from "~/releases/catalog";
import { published, releaseNotes } from "~/releases";
import { preview } from "~/components/releases/ReleaseProvider";
import { releaseKey } from "~/releases/version";
import { useAuthStore } from "~/stores/auth";
import { formatDate } from "~/tools/formater";
import { pictures } from "~/releases/pictures";
import { discoverySteps } from "~/releases/discovery";
import { stepNumber } from "~/releases/progress";
import { useDiscoveryProgress } from "~/releases/useDiscoveryProgress";
import { DiscoveryTour } from "~/components/releases/DiscoveryTour";
import styles from "./whats_new.module.css";

export const meta = () => [{ title: "Quoi de neuf ? · NestBoard" }];

const icons = { feature: Sparkles, improvement: WandSparkles, fix: CheckCheck, security: ShieldCheck };
const labels = { feature: "Nouveauté", improvement: "Amélioration", fix: "Correctif", security: "Sécurité" };
const specificIcons: Partial<Record<string, typeof Search>> = {
    "fridge-import": PackageCheck, restock: ShoppingBasket, inbox: Bell, "fridge-export": FileDown,
    "fridge-tracking": Refrigerator, "fridge-history": History, catalog: House, search: Search,
    mobile: Smartphone, installation: Download, connection: WifiOff,
};
const filters = Object.keys(categories) as (keyof typeof categories)[];

function ReleaseDate({ date }: { date: string }) {
    return <time dateTime={date}>{formatDate(date)}</time>;
}

function Action({ change, compact = false }: { change: Change; compact?: boolean }) {
    const hasHouse = useAuthStore(s => s.user?.house_id != null);
    const action = change.action;
    if (!action) return null;
    const path = destinations[action.destination];
    const join = !hasHouse && path.split("?")[0] !== destinations.settings;
    const label = join ? "Rejoindre une maison" : action.label;
    return (
        <Link to={join ? "/" : path} className={styles.action}
            aria-label={compact || join ? label + " · " + change.title : label}>
            {compact ? <ChevronRight size={18} /> : <>{label}<ArrowRight size={16} /></>}
        </Link>
    );
}

type Filter = Change["category"] | "all";

function Changes({ release, filter, setFilter }: { release: ReleaseContent; filter: Filter; setFilter: (filter: Filter) => void }) {
    const available = filters.filter(category => release.changes.some(c => c.category === category));
    const visible = release.changes.filter(c => filter === "all" || c.category === filter);
    const highlights = visible.filter(c => c.discovery !== undefined);
    const updates = visible.filter(c => !c.discovery);

    return (
        <section id="changes" className={styles.changes} aria-labelledby="changes-heading">
            <div className={styles.toolbar}>
                <h2 id="changes-heading">Dans cette version</h2>
                {available.length > 1 && (
                    <div className={styles.filters} role="group" aria-label="Filtrer les changements">
                        <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Tout</button>
                        {available.map(category => (
                            <button key={category} aria-pressed={filter === category} onClick={() => setFilter(category)}>
                                {categories[category]}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <span className="sr-only" role="status">{visible.length} changement{visible.length > 1 ? "s" : ""}</span>
            {highlights.length > 0 && (
                <div className={styles.cards}>
                    {highlights.map(change => change.discovery && (
                        <article className={styles.card} key={change.id}>
                            <div className={styles.visual} data-picture={change.discovery.illustration}>
                                <img src={pictures[change.discovery.illustration]} alt="" />
                            </div>
                            <div className={styles.words}>
                                <h3>{change.title}</h3>
                                <p>{change.description}</p>
                                <Action change={change} />
                            </div>
                        </article>
                    ))}
                </div>
            )}
            {updates.length > 0 && (
                <ul className={styles.panel}>
                    {updates.map(change => {
                        const Icon = specificIcons[change.id] ?? icons[change.category];
                        return (
                            <li className={styles.update} key={change.id} data-kind={change.category}>
                                <span className={styles.icon}><Icon size={20} /></span>
                                <div>
                                    <h3>{change.title}</h3>
                                    <p>{change.description}</p>
                                </div>
                                <span className={styles.tag}>{labels[change.category]}</span>
                                <Action change={change} compact />
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

function Archives({ history }: { history: readonly Release[] }) {
    const { hash } = useLocation();
    useEffect(() => {
        if (!hash.startsWith("#version-")) return;
        const entry = document.getElementById(hash.slice(1));
        if (entry instanceof HTMLDetailsElement) {
            entry.open = true;
            entry.scrollIntoView({ block: "start" });
        }
    }, [hash]);
    if (!history.length) return null;
    return (
        <section className={styles.history} aria-labelledby="history-heading" id="history">
            <h2 id="history-heading">Versions précédentes</h2>
            <div className={styles.panel}>
                {history.map(release => (
                    <details key={release.version} id={"version-" + release.version}>
                        <summary>
                            <strong>Version {release.version}</strong>
                            <span>{release.title}</span>
                            <ReleaseDate date={release.date} />
                            <ChevronDown size={18} aria-hidden="true" />
                        </summary>
                        <ul>
                            {release.changes.map(change => (
                                <li key={change.id} data-kind={change.category}>
                                    <span className={styles.tag}>{labels[change.category]}</span>
                                    <div><h3>{change.title}</h3><p>{change.description}</p></div>
                                </li>
                            ))}
                        </ul>
                    </details>
                ))}
            </div>
        </section>
    );
}


export default function WhatsNew() {
    const userId = useAuthStore(state => state.user?.id);
    const apiVersion = useAuthStore(state => state.user?.app_version);
    const { current, history } = releaseNotes(apiVersion);
    const release = preview ?? current;
    const previous = preview ? published : history;
    const version = releaseKey(apiVersion);
    return <ReleasePage key={userId + ":" + (preview ? "preview" : version)} release={release} previous={previous} version={version} />;
}

function ReleasePage({ release, previous, version }: {
    release: ReleaseContent | Release | undefined;
    previous: readonly Release[];
    version: string | null;
}) {
    const [filter, setFilter] = useState<Filter>("all");
    const key = preview ? "preview" : release ? version : null;
    const { tour, stepId, visit, pause, finish, loading, error, retry } = useDiscoveryProgress(key);
    const steps = discoverySteps(release);
    const trigger = useRef<HTMLButtonElement>(null);
    function start() {
        // Le bouton de reprise disparaît à l’ouverture. Le dialogue rend le focus au bouton permanent.
        trigger.current?.focus({ preventScroll: true });
        visit(steps[stepNumber(steps, stepId) - 1]?.id ?? null);
    }

    return (
        <main className={styles.page}>
            <div className={styles.wrap}>
                <section className={styles.hero} id={version && !preview ? "version-" + version : undefined} aria-labelledby="news-title">
                    <div className={styles.lead}>
                        <div className={styles.date}>
                            <span><Sparkles size={15} />{preview ? "Aperçu" : version ? "Version " + version : "NestBoard"}</span>
                            {preview ? "Prochaine version" : release && "date" in release && <ReleaseDate date={release.date} />}
                        </div>
                        <h1 id="news-title">Quoi de neuf ?</h1>
                        <p>{release?.summary ?? "Les notes de cette version ne sont pas encore disponibles."}</p>
                        {steps.length > 0 ? (
                            <button ref={trigger} className={styles.primary} aria-haspopup="dialog" disabled={loading} onClick={start}>
                                <CirclePlay size={18} />
                                {loading ? "Chargement de la découverte…" : tour === "paused" ? "Reprendre la découverte" : tour === "finished" ? "Revoir la découverte" : "Découvrir les nouveautés"}
                            </button>
                        ) : release ? (
                            <a className={styles.primary} href="#changes"><ArrowDown size={17} />Découvrir les nouveautés</a>
                        ) : previous.length > 0 && (
                            <a className={styles.primary} href="#history"><History size={17} />Voir l’historique</a>
                        )}
                    </div>
                    <img className={styles.house} src={pictures.house} alt="" />
                </section>
                {error && (
                    <div className={styles.reminder} role="status">
                        <p>Progression non synchronisée. {error}</p>
                        <button onClick={retry}>Réessayer</button>
                    </div>
                )}
                {steps.length > 0 && tour === "paused" && (
                    <div className={styles.reminder}>
                        <span><Clock3 size={17} />La découverte est en pause.</span>
                        <button onClick={start} aria-haspopup="dialog">Reprendre le tour <ArrowRight size={16} /></button>
                    </div>
                )}
                {release && steps.length > 0 && (tour === "open" || tour === "paused") && (
                    <DiscoveryTour open={tour === "open"} steps={steps} title={release.title}
                        badge={preview ? "Aperçu · Prochaine version" : "Version " + version}
                        step={stepNumber(steps, stepId)} onStep={visit} onPause={pause}
                        onFinish={() => { finish(); setFilter("all"); }} />
                )}
                {release && <Changes release={release} filter={filter} setFilter={setFilter} />}
                <Archives history={previous} />
            </div>
        </main>
    );
}

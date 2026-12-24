import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, CalendarX, ChevronRight, Clock3, ShoppingBasket } from "lucide-react";
import { apiClient } from "~/api/apiClient";
import { calendarDay } from "~/components/fridge_components/inventory";

type Summary = {
    house_id: number | null;
    fridges: number;
    products: number;
    soon: number;
    expired: number;
    pending_lists: number;
    expired_names?: string[];
    soon_names?: string[];
};

const plural = (count: number, noun: string) => `${count} ${noun}${count > 1 ? "s" : ""}`;

export default function FridgeHomeCard({ houseId }: { houseId: number | null }) {
    const [summary, setSummary] = useState<Summary | null>(null);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!houseId) return;
        const controller = new AbortController();
        let loading = false;
        async function refresh() {
            if (document.hidden || loading) return;
            loading = true;
            try {
                const today = new Date(calendarDay(new Date())).toISOString().slice(0, 10);
                const { data } = await apiClient.get<Summary>("/fridge_items_view/home_summary", {
                    signal: controller.signal,
                    timeout: 10000,
                    params: { today },
                });
                if (controller.signal.aborted) return;
                if (data.house_id !== houseId) throw new Error();
                setSummary(data);
                setError(false);
            } catch {
                if (!controller.signal.aborted) {
                    setSummary(null);
                    setError(true);
                }
            } finally {
                loading = false;
            }
        }
        void refresh();
        const timer = window.setInterval(refresh, 60000);
        document.addEventListener("visibilitychange", refresh);
        window.addEventListener("online", refresh);
        return () => {
            controller.abort();
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", refresh);
            window.removeEventListener("online", refresh);
        };
    }, [houseId, retry]);

    return (
        <section className="card bg-base-200 shadow h-fit min-w-0">
            <div className="card-body p-5 md:p-6 gap-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <h3 className="font-semibold leading-tight">Mes frigos</h3>
                        {summary && (
                            <span className="opacity-70 italic">
                                {plural(summary.products, "produit")} · {plural(summary.fridges, "frigo")}
                            </span>
                        )}
                    </div>
                    {summary &&
                        summary.products > 0 &&
                        (summary.expired ? (
                            <span className="badge badge-error badge-sm">À vérifier</span>
                        ) : summary.soon ? (
                            <span className="badge badge-warning badge-sm">À surveiller</span>
                        ) : (
                            <span className="badge badge-success badge-sm">Aucune urgence</span>
                        ))}
                </div>
                {!houseId ? (
                    <p className="opacity-70">Rejoins une maison pour partager son inventaire.</p>
                ) : error ? (
                    <div role="alert" className="flex flex-wrap items-center gap-2">
                        Inventaire indisponible.
                        <button
                            className="btn btn-sm"
                            onClick={() => {
                                setError(false);
                                setRetry((n) => n + 1);
                            }}
                        >
                            Réessayer
                        </button>
                    </div>
                ) : !summary ? (
                    <span role="status" className="opacity-70">
                        Chargement des frigos…
                    </span>
                ) : (
                    <FridgeSummary summary={summary} />
                )}
            </div>
        </section>
    );
}

export function FridgeSummary({ summary }: { summary: Summary }) {
    const { products, fridges, soon, expired, pending_lists } = summary;
    return (
        <>
            <div className="bg-base-100 rounded-3xl p-4 md:p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-50 mb-3">
                    Péremption
                </p>
                {!fridges ? (
                    <p>Crée ton premier frigo pour ranger tes courses.</p>
                ) : !products ? (
                    <p>Ton inventaire est vide. Ajoute tes premiers produits.</p>
                ) : !soon && !expired ? (
                    <p>Aucune date dépassée ou prévue dans les trois prochains jours.</p>
                ) : (
                    <div className="divide-y divide-base-content/10">
                        {[
                            {
                                key: "expired",
                                label: "Date dépassée",
                                value: expired,
                                names: summary.expired_names,
                                Icon: CalendarX,
                                tone: "bg-error/15",
                            },
                            {
                                key: "soon",
                                label: "À consommer vite",
                                value: soon,
                                names: summary.soon_names,
                                Icon: Clock3,
                                tone: "bg-warning/20",
                            },
                        ].map(
                            ({ key, label, value, names, Icon, tone }) =>
                                value > 0 && (
                                    <Link
                                        key={key}
                                        to="/fridge_home"
                                        state={{ fridgeAction: key }}
                                        className="flex items-center gap-2 min-h-12 py-2 hover:text-primary"
                                    >
                                        <span className={`rounded-xl p-2 ${tone}`}>
                                            <Icon size={17} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-medium">{label}</span>
                                            {names && names.length > 0 && (
                                                <span className="mt-1 block capitalize text-sm text-base-content/75 [overflow-wrap:anywhere]">
                                                    {names.slice(0, 3).join(", ")}{names.length > 3 && "…"}
                                                </span>
                                            )}
                                        </span>
                                        <strong>{value}</strong>
                                        <ChevronRight size={16} />
                                    </Link>
                                ),
                        )}
                    </div>
                )}
            </div>
            {pending_lists > 0 && (
                <Link
                    to="/fridge_home"
                    state={{ fridgeAction: fridges ? "import" : "manage" }}
                    className="flex items-center gap-3 rounded-2xl bg-base-100 p-4 font-medium hover:text-primary"
                >
                    <ShoppingBasket className="text-primary shrink-0" size={20} />
                    <span className="flex-1">{plural(pending_lists, "liste")} à ranger</span>
                    <ChevronRight size={16} />
                </Link>
            )}
            <Link
                to="/fridge_home"
                state={{ fridgeAction: !fridges ? "manage" : !products ? "add" : "all" }}
                className="btn btn-primary min-h-11 h-auto py-2"
            >
                {!fridges ? "Créer un frigo" : !products ? "Ajouter un produit" : "Voir mes frigos"}
                <ArrowRight size={16} />
            </Link>
        </>
    );
}

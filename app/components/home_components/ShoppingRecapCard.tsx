import { Link } from "react-router";
import { ArrowRight, ShoppingBasket, Store } from "lucide-react";
import type { shoppingRecap } from "~/types/shoppingRecap";
import {
    capitalizeAllWords,
    capitalizeFirstLetter,
    formatCurrencyEUR,
    formatDateTime,
} from "~/tools/formater";

function getStatusLabel(status: shoppingRecap["status"]) {
    switch (status) {
        case "preparation":
            return "En préparation";
        case "in_progress":
            return "En cours";
        case "completed":
            return "Terminée";
        default:
            return "—";
    }
}

function getStatusBadgeClass(status: shoppingRecap["status"]) {
    switch (status) {
        case "preparation":
            return "badge badge-warning badge-sm";
        case "in_progress":
            return "badge badge-info badge-sm";
        case "completed":
            return "badge badge-success badge-sm";
        default:
            return "badge badge-ghost badge-outline badge-sm";
    }
}

export default function ShoppingRecapCard({
    shoppingRecap,
}: {
    shoppingRecap: shoppingRecap | null;
}) {
    const list = shoppingRecap;
    const store = list && [capitalizeAllWords(list.mall_name?.trim() || ""),
        capitalizeFirstLetter(list.mall_location?.trim() || "")].filter(Boolean).join(" · ");

    return (
        <section className="card bg-base-200 shadow h-fit min-w-0">
            <div className="card-body p-5 md:p-6 gap-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                        <h3 className="font-semibold leading-tight">Liste de courses</h3>
                        {list && (
                            <span className="opacity-70 italic [overflow-wrap:anywhere]">
                                {capitalizeAllWords(list.house_name || "Maison")} · #{list.id}
                            </span>
                        )}
                    </div>
                    {list && <span className={getStatusBadgeClass(list.status)}>{getStatusLabel(list.status)}</span>}
                </div>
                {list ? (
                    <div className="bg-base-100 rounded-3xl p-4 md:p-5">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-50 mb-3">
                            Résumé
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-base-content/10">
                            <span className="flex items-center gap-2">
                                <span className="rounded-xl bg-primary/10 p-2 text-primary">
                                    <ShoppingBasket size={17} />
                                </span>
                                {list.number_of_items} article{list.number_of_items > 1 && "s"}
                            </span>
                            <strong className="text-lg tabular-nums">{formatCurrencyEUR(list.total)}</strong>
                        </div>
                        <p className="mt-3 flex items-center gap-2 font-medium [overflow-wrap:anywhere]">
                            <Store size={17} className="shrink-0 text-primary" />
                            {store || "Magasin non renseigné"}
                        </p>
                        <p className="mt-1 text-sm opacity-70">Créée le {formatDateTime(list.created_at)}</p>
                    </div>
                ) : (
                    <p className="opacity-70">Aucun récapitulatif disponible.</p>
                )}
                <Link to="/shopping_home" className="btn btn-primary min-h-11 h-auto py-2">
                    {list?.status === "in_progress" ? "Reprendre les courses" : "Voir ma liste de courses"}
                    <ArrowRight size={16} className="shrink-0" />
                </Link>
            </div>
        </section>
    );
}

import type { ShoppingListView } from "~/stores/shopping_list";
import type { ShoppingListRecapDetailed, ShoppingItemStatus } from "~/types/shoppingHistory";
import { capitalizeFirstLetter, formatCurrencyEUR, formatDate, sortByCustomSortIndex } from "~/tools/formater";

export type Source = ShoppingListView | ShoppingListRecapDetailed;
export type Options = {
    remaining: boolean;
    sort: "category" | "custom" | "name";
    quantity: boolean;
    prices: boolean;
    comments: boolean;
    deals: boolean;
};

export const defaults: Options = {
    remaining: true, sort: "category", quantity: true, prices: true, comments: true, deals: true,
};

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const clean = (value?: string | null) => value?.replace(/\s+/gu, " ").trim() ?? "";
const money = (cents: number) => formatCurrencyEUR(cents / 100).replace(/[\u00a0\u202f]/g, " ");
export const statuses = { preparation: "En préparation", in_progress: "En cours", completed: "Terminée" };
const states = { pending: "", found: "Pris", not_found: "Non trouvé", given_up: "Laissé" };
export const countLabel = (n: number) => n + (n > 1 ? " articles" : " article");

export function listLabel(list: Pick<Source, "id" | "mall_name" | "closed_at" | "created_at">) {
    const date = list.closed_at || list.created_at;
    return [capitalizeFirstLetter(clean(list.mall_name)) || "Liste n° " + list.id, date && formatDate(date)]
        .filter(Boolean).join(" · ");
}

export type Line = {
    name: string;
    quantity: number | null;
    status: ShoppingItemStatus;
    state: string;
    note: string;
    price: string;
    promo: boolean;
    coupon: boolean;
};

export function prepareShopping(source: Source, options: Options) {
    const remaining = source.status === "in_progress" && options.remaining;
    const complete = source.status === "completed";
    const description = remaining ? "Reste à acheter" : complete ? "Liste terminée"
        : source.status === "preparation" ? "En préparation" : "Liste complète";
    const items = sortByCustomSortIndex<NonNullable<Source["items"]>[number]>(source.items ?? []);
    const groups = new Map<string, Line[]>();
    let count = 0, missing = 0, priced = 0, cents = 0;
    for (const item of items) {
        if (remaining && item.status !== "pending") continue;
        count++;
        const category = options.sort === "category"
            ? capitalizeFirstLetter(clean(item.product?.category)) || "Sans catégorie"
            : options.sort === "name" ? "Articles de A à Z" : "Ma liste";
        const rows = groups.get(category) ?? [];
        // L'API renvoie le prix unitaire actuel du catalogue, même pour l'historique.
        const included = item.status === "found" || (!complete && item.status === "pending");
        let price = "";
        if (options.prices && included) {
            if (typeof item.price === "number" && Number.isFinite(item.price)) {
                const amount = Math.round(item.price * 100) * item.quantity;
                price = money(amount);
                cents += amount;
                priced++;
            } else missing++;
        }
        rows.push({
            name: capitalizeFirstLetter(clean(item.product?.name)) || "Produit indisponible",
            note: options.comments ? clean(item.product?.comment) : "",
            quantity: options.quantity ? item.quantity : null,
            promo: options.deals && !!item.in_promotion,
            coupon: options.deals && !!item.need_coupons,
            status: item.status,
            state: complete && item.status === "pending" ? "Non pris" : states[item.status],
            price,
        });
        groups.set(category, rows);
    }
    const sections = Array.from(groups, ([name, rows]) => ({ name, rows }));
    if (options.sort === "category") sections.sort((a, b) => collator.compare(a.name, b.name));
    if (options.sort === "name") sections[0]?.rows.sort((a, b) => collator.compare(a.name, b.name));
    return {
        label: listLabel(source), description, count, sections,
        showPrices: options.prices, showQuantity: options.quantity,
        totalLabel: missing ? "Estimation partielle" : complete ? "Achats estimés" : "Budget estimé",
        total: priced ? money(cents) : "—",
        footnote: options.prices ? [
            missing ? missing + (missing === 1 ? " prix manquant." : " prix manquants.") : "",
            "Prix actuels du catalogue par ligne, hors remises et coupons.",
        ].filter(Boolean).join(" ") : "",
    };
}

export type ShoppingReport = ReturnType<typeof prepareShopping>;

export function shoppingText(report: ShoppingReport) {
    const lines = ["🛒 Liste de courses", report.label, report.description + " · " + countLabel(report.count)];
    for (const section of report.sections) {
        lines.push("", section.name.toLocaleUpperCase("fr"));
        for (const item of section.rows) {
            const prefix = item.status === "found" ? "☑" : item.state ? "–" : "☐";
            const info = [prefix, item.quantity !== null && item.quantity + " ×", item.name,
                item.promo && "[Promo]", item.coupon && "[Coupon]",
                item.state && item.status !== "found" && "(" + item.state + ")", item.price && "· " + item.price];
            lines.push(info.filter(Boolean).join(" "));
            if (item.note) lines.push("    ↳ " + item.note);
        }
    }
    if (report.showPrices) lines.push("", report.totalLabel + " · " + report.total, report.footnote);
    return lines.join("\n");
}

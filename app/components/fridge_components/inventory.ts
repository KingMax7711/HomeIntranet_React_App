import type { FridgeItemLite, FridgeRecap } from "~/types/fridges";

export type Category = "soon" | "expired" | "stock" | "undated";

export function calendarDay(now: Date) {
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

export function expiryLabel(date: string | null, today: number) {
    if (!date) return "Sans date";
    const days = (Date.parse(date) - today) / 86400000;
    if (days < 0) return `Dépassée de ${-days} j`;
    if (days === 0) return "Aujourd’hui";
    if (days === 1) return "Demain";
    if (days <= 3) return `Dans ${days} jours`;
    return shortDate.format(Date.parse(date));
}

export function quickLot(lots: FridgeItemLite[], today: number) {
    if (lots.some((lot) => category(lot.expiration_date, today) === "expired")) return null;
    return lots.find((lot) => lot.consume_first) ?? (lots.length === 1 ? lots[0] : null);
}

export function category(date: string | null, today: number): Category {
    if (!date) return "undated";
    const days = (Date.parse(date) - today) / 86400000;
    return days < 0 ? "expired" : days <= 3 ? "soon" : "stock";
}

const normalize = (text: string) =>
    text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("œ", "oe").trim();

export function inventoryGroups(
    fridges: (FridgeRecap & { items: FridgeItemLite[] })[],
    selected: number | null,
    query: string,
    today: number,
) {
    const term = normalize(query);
    return fridges
        .filter((f) => selected === null || f.fridge_id === selected)
        .flatMap((fridge) =>
            groupLots(fridge.items)
                .filter(([first]) => normalize(first.product_name).includes(term))
                .map((lots) => ({ fridge, lots, category: category(lots[0].expiration_date, today) })),
        )
        .sort((a, b) => byDate(a.lots[0], b.lots[0]));
}

const byDate = (a: FridgeItemLite, b: FridgeItemLite) =>
    (a.expiration_date || "9999-12-31").localeCompare(b.expiration_date || "9999-12-31") ||
    (a.added_at || "").localeCompare(b.added_at || "") ||
    a.id - b.id;
function groupLots(products: FridgeItemLite[]) {
    const groups = new Map<string, FridgeItemLite[]>();
    for (const lot of [...products].sort(byDate)) {
        const key = `${lot.product_id || "lot-" + lot.id}:${lot.tracking_mode}`;
        const group = groups.get(key) ?? [];
        group.push(lot);
        groups.set(key, group);
    }
    return [...groups.values()];
}

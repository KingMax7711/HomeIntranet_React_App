import type { FridgeItemLite, FridgeRecap } from "~/types/fridges";
import { capitalizeAllWords, capitalizeFirstLetter } from "../../tools/formater";
import { category, groupLots } from "./inventory";

export type ExportFridge = FridgeRecap & { items: FridgeItemLite[] };
export type ExportOptions = {
    fromNotification: boolean;
    format: "detailed" | "compact";
    filter: "all" | "soon" | "expired";
    sort: "expiry" | "category" | "name";
    summary: boolean;
    lots: boolean;
    checks: boolean;
};

export function productCategories(
    products: { id: number; category_id: number | null }[],
    categories: { id: number; name: string }[],
) {
    const labels = new Map(categories.map(c => [c.id, capitalizeFirstLetter(c.name.trim())]));
    const result = new Map<number, string>();
    for (const product of products) {
        const label = product.category_id == null ? null : labels.get(product.category_id);
        if (label) result.set(product.id, label);
    }
    return result;
}

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
function compare(a: string | null, b: string | null) {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return collator.compare(a, b);
}

// groupLots places the earliest known date first and separates tracking modes.
function row(lots: FridgeItemLite[], labels: ReadonlyMap<number, string>, today: number) {
    const first = lots[0];
    const unit = first.tracking_mode === "unit";
    return {
        id: first.id,
        name: capitalizeAllWords(first.product_name.trim() || "Produit"),
        category: first.product_id == null ? null : labels.get(first.product_id) ?? null,
        expiry: first.expiration_date,
        urgency: category(first.expiration_date, today),
        lotCount: lots.length,
        quantity: lots.reduce((sum, lot) => sum + lot.quantity, 0),
        mode: first.tracking_mode,
        initial: unit ? lots.reduce((sum, lot) => sum + (lot.initial_quantity || lot.quantity), 0) : null,
        originRecorded: unit && lots.every(lot => lot.origin_recorded && lot.initial_quantity),
        state: unit ? null : lots.every(lot => lot.consumption_state === first.consumption_state)
            ? first.consumption_state : "mixed" as const,
    };
}

export function prepareInventory(
    fridges: ExportFridge[], options: ExportOptions, today: number, labels: ReadonlyMap<number, string>,
) {
    const products = new Set<number | string>();
    const alerts: { id: number; fridge: string; name: string; expiry: string; urgency: "soon" | "expired" }[] = [];
    let lotCount = 0;
    const sections = fridges.map(fridge => {
        const items = fridge.items.filter(lot => {
            const urgency = category(lot.expiration_date, today);
            if (options.filter !== "all" && options.filter !== urgency) return false;
            products.add(lot.product_id ?? "lot-" + lot.id);
            if (lot.expiration_date && (urgency === "soon" || urgency === "expired")) {
                alerts.push({
                    id: lot.id, fridge: fridge.fridge_name, name: capitalizeAllWords(lot.product_name),
                    expiry: lot.expiration_date, urgency,
                });
            }
            return true;
        });
        lotCount += items.length;
        const groups = options.lots ? items.map(item => [item]) : groupLots(items);
        const rows = groups.map(group => row(group, labels, today)).sort((a, b) => {
            const date = compare(a.expiry, b.expiry);
            const name = compare(a.name, b.name);
            const primary = options.sort === "category" ? compare(a.category, b.category)
                : options.sort === "expiry" ? date : name;
            return primary || name || date || a.id - b.id;
        });
        return { id: fridge.fridge_id, name: fridge.fridge_name, rows };
    }).filter(section => section.rows.length);
    alerts.sort((a, b) => compare(a.expiry, b.expiry) || compare(a.name, b.name) || a.id - b.id);
    return {
        options: { ...options }, today, sections,
        counts: {
            fridges: sections.length, products: products.size, lots: lotCount,
            rows: sections.reduce((sum, section) => sum + section.rows.length, 0),
            expired: alerts.filter(a => a.urgency === "expired").length,
            soon: alerts.filter(a => a.urgency === "soon").length,
        },
        alerts: options.summary ? alerts : [],
    };
}

export type FridgeExportData = ReturnType<typeof prepareInventory>;

export function inventoryFilename(data: FridgeExportData) {
    const name = data.sections.length === 1 ? data.sections[0].name : "Inventaire";
    const safe = name.normalize("NFC").replace(/[^\p{L}\p{N}-]+/gu, "_").replace(/^_+|_+$/g, "");
    const scope = data.options.fromNotification ? "Notification_" : "";
    return `NestBoard_${scope}${Array.from(safe).slice(0, 60).join("") || "Inventaire"}_${new Date(data.today).toISOString().slice(0, 10)}.pdf`;
}

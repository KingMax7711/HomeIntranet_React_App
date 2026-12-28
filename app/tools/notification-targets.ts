import type { InboxItem } from "~/types/notifications";

function validId(id: unknown): id is number {
    return typeof id === "number" && Number.isSafeInteger(id) && id > 0;
}

export function notificationDestination({ target, payload }: Pick<InboxItem, "target" | "payload">) {
    if (target === "release.notes") {
        const version = payload.version;
        const hash = Array.isArray(version) && version.length === 3 &&
            version.every(n => Number.isSafeInteger(n) && n >= 0) ? "#version-" + version.join(".") : "";
        return { path: "/whats_new" + hash, state: null };
    }
    if (target === "fridge.home") return { path: "/fridge_home", state: { stockAlert: true } };
    if (target === "shopping.active" && validId(payload.shopping_list_id)) {
        return { path: "/shopping_home", state: { shoppingId: payload.shopping_list_id } };
    }
    if (target === "shopping.history" && validId(payload.shopping_list_id)) {
        return { path: "/shopping_history/" + payload.shopping_list_id, state: null };
    }
    if (target === "house.members") return { path: "/#membres", state: null };
    if (target === "fridge.import" && validId(payload.shopping_list_id)) {
        return { path: "/fridge_home", state: { listId: payload.shopping_list_id } };
    }
    const ids = payload.item_ids;
    if ((target === "fridge.details" || target === "fridge.filtered") &&
        Array.isArray(ids) && ids.length && ids.every(validId) &&
        (target !== "fridge.details" || ids.length === 1)) {
        return { path: "/fridge_home", state: { lotIds: [...new Set(ids)], details: target === "fridge.details" } };
    }
    return null;
}

export function groupNotifications(items: InboxItem[], now = new Date()) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const groups = new Map<string, InboxItem[]>();
    for (const item of items) {
        const date = new Date(item.created_at);
        const day = date.toDateString();
        const label = day === now.toDateString() ? "Aujourd’hui" :
            day === yesterday.toDateString() ? "Hier" :
                date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
        const rows = groups.get(label) ?? [];
        rows.push(item);
        groups.set(label, rows);
    }
    return [...groups];
}

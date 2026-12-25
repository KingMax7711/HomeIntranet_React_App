// Libellés de secours pour les anciens push. Aucune URL provenant du message.
const labels = new Map([
    ["house.joined", "Un membre a rejoint ta maison."],
    ["house.left", "Un membre a quitté ta maison."],
    ["shopping.created", "Une nouvelle liste de courses est disponible."],
    ["shopping.started", "Les courses ont commencé."],
    ["shopping.completed", "Les courses sont terminées."],
    ["fridge.item", "Le stock d’un produit est faible."],
    ["fridge.expiry", "Le point sur ton frigo est prêt."],
    ["fridge.expired", "Le point sur ton frigo est prêt."],
]);

self.addEventListener("push", event => {
    let payload;
    try {
        payload = event.data?.json();
    } catch {
        // Garder le texte générique pour les messages sans JSON valide.
    }
    const type = payload?.type;
    const test = type === "test";
    const deliveryId = validDelivery(payload?.deliveryId) ? payload.deliveryId : null;
    const rich = deliveryId && labels.has(type);
    const text = (value, limit) => rich && typeof value === "string" &&
        Array.from(value).length <= limit && value.trim();
    event.waitUntil(self.registration.showNotification(text(payload?.title, 72) || "NestBoard", {
        body: test ? "Test réussi ! Cet appareil reçoit les notifications NestBoard."
            : text(payload?.body, 180) || labels.get(type) || "Nouvelle notification",
        icon: "/nestboard-192.png",
        tag: deliveryId ? "nestboard-" + deliveryId : undefined,
        data: { test, deliveryId },
    }));
});

function validDelivery(id) {
    return Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

self.addEventListener("notificationclick", event => {
    event.notification.close();
    const { test, deliveryId } = event.notification.data ?? {};
    event.waitUntil(self.clients.openWindow(test === true ? "/settings?section=notifications"
        : validDelivery(deliveryId) ? "/notifications?push=" + deliveryId : "/notifications"));
});

export type PushState = NotificationPermission | "insecure" | "install" | "unsupported"
    | "loading" | "worker-error" | "request-error" | "dismissed" | "asking";

export function isAppleMobile() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function pushSupport() {
    if (!window.isSecureContext) return "insecure";
    if (isAppleMobile() && !(navigator as Navigator & { standalone?: boolean }).standalone &&
        !window.matchMedia("(display-mode: standalone)").matches) return "install";
    if (!navigator.serviceWorker?.register || !window.PushManager ||
        typeof window.Notification?.requestPermission !== "function") return "unsupported";
    return null;
}

export async function prepareWorker() {
    const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/", updateViaCache: "none",
    });
    if (registration.active?.state === "activated") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        await Promise.race([
            navigator.serviceWorker.ready,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error("Activation du service worker expirée")), 15000);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

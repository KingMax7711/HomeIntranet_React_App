import { Clock3 } from "lucide-react";
import { useEffect, useState } from "react";
import { apiClient } from "~/api/apiClient";

import { digestEndpoint, isDigestTime, type DigestSettings } from "~/types/notifications";

export default function FridgeDigest() {
    const [settings, setSettings] = useState<DigestSettings | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        apiClient.get<DigestSettings>(digestEndpoint, {
            signal: controller.signal, timeout: 10000,
        }).then(({ data }) => {
            if (!isDigestTime(data.digest_time)) throw new Error();
            if (!controller.signal.aborted) setSettings(data);
        }).catch(() => {
            if (!controller.signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, []);

    return (
        <div className="space-y-1 rounded-xl bg-primary/10 p-4">
            <div className="mb-2 flex items-center gap-2 text-2xl font-bold text-primary">
                <Clock3 size={22} aria-hidden />
                {settings ? <time dateTime={settings.digest_time}>{settings.digest_time}</time> :
                    <span className="text-sm">{failed ? "Horaire indisponible" : "Chargement…"}</span>}
            </div>
            <strong>Le point sur ton frigo</strong>
            <p className="text-sm opacity-75">
                {settings && !settings["fridge.expiry"] && !settings["fridge.expired"] ? "Alertes de péremption désactivées." :
                    "Heure de Paris. Un seul récapitulatif par jour si une échéance change."}
            </p>
        </div>
    );
}

import axios from "axios";
import { useRelease } from "~/components/releases/ReleaseProvider";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "~/api/apiClient";
import { apiErrorMessage } from "~/api/errors";
import { authSessionKey } from "~/stores/auth";
import { createProgressSync, ProgressConflict, type Progress } from "./progress";

type Tour = "ready" | "open" | "paused" | "finished";

export function useDiscoveryProgress(key: string | null, initial?: Progress) {
    const { record } = useRelease();
    const [tour, setTour] = useState<Tour>(initial ? "open" : "ready");
    const [stepId, setStepId] = useState<string | null>(null);
    const [loading, setLoading] = useState(!!key && !initial);
    const [error, setError] = useState("");
    const sync = useRef<ReturnType<typeof createProgressSync> | null>(null);
    const active = useRef(!!initial);
    const deferred = useRef<Progress | null>(null);

    function restore(state: Progress) {
        setStepId(state.step_id);
        setTour(state.status === "completed" ? "finished" : state.status === "paused" ? "paused" : "ready");
    }

    useEffect(() => {
        if (!key) return;
        const sessionKey = authSessionKey();
        const controller = createProgressSync(async update => {
            try {
                const path = "/users/me/discovery/" + key;
                const config = { sessionKey, timeout: 5000 };
                const { data } = update.status === "read"
                    ? await apiClient.get<Progress | null>(path, config)
                    : await apiClient.put<Progress>(path, update, config);
                if (data?.release_key !== key || !Number.isSafeInteger(data.revision)) throw new Error();
                if (sync.current === controller) record(data, update.status === "seen" || update.status === "completed");
                return data;
            } catch (cause) {
                if (axios.isAxiosError(cause) && cause.response?.status === 409) throw new ProgressConflict();
                throw cause;
            }
        }, state => {
            if (sync.current !== controller) return;
            // Une visite en cours reste ouverte si un autre appareil termine ou avance entre-temps.
            if (active.current) deferred.current = state;
            else restore(state);
        }, cause => {
            if (sync.current !== controller) return;
            setLoading(false);
            setError(cause ? apiErrorMessage(cause, "La progression n’a pas pu être synchronisée.") : "");
        }, initial);
        sync.current = controller;
        const refresh = () => {
            if (!initial && !active.current && !document.hidden) void controller.refresh();
        };
        // Éviter la première requête si React démonte immédiatement la page en mode strict.
        if (!initial) queueMicrotask(() => { if (sync.current === controller) void controller.refresh(); });
        window.addEventListener("focus", refresh);
        window.addEventListener("online", refresh);
        document.addEventListener("visibilitychange", refresh);
        return () => {
            sync.current = null;
            window.removeEventListener("focus", refresh);
            window.removeEventListener("online", refresh);
            document.removeEventListener("visibilitychange", refresh);
        };
    }, [key, initial, record]);

    function visit(id: string | null) {
        active.current = true;
        if (deferred.current?.status !== "completed") deferred.current = null;
        setTour("open");
        setStepId(id);
        void sync.current?.save({ status: "paused", step_id: id });
    }
    function pause() {
        active.current = false;
        if (deferred.current) {
            restore(deferred.current);
            deferred.current = null;
        } else setTour("paused");
    }
    function finish() {
        deferred.current = null;
        active.current = false;
        setTour("finished");
        setStepId(null);
        void sync.current?.save({ status: "completed" });
    }
    return { tour, stepId, visit, pause, finish, loading, error, retry: () => void sync.current?.refresh() };
}

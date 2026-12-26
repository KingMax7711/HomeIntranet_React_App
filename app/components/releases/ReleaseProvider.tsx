import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { apiClient } from "~/api/apiClient";
import { authSessionKey, useAuthStore } from "~/stores/auth";
import { announcement, type ReleaseContent } from "~/releases/catalog";
import { releaseNotes } from "~/releases";
import { nextRelease } from "~/releases/next";
import type { Progress } from "~/releases/progress";
import { useNotificationActions } from "../notification-provider";

export const preview = import.meta.env.DEV ? nextRelease : null;

type ReleaseContextValue = {
    release: ReleaseContent | undefined;
    version: string | null;
    mode: ReturnType<typeof announcement>;
    status: Progress["status"] | "new" | undefined;
    record: (state: Progress, refreshInbox?: boolean) => void;
};

const ReleaseContext = createContext<ReleaseContextValue | null>(null);

export function useRelease() {
    const value = useContext(ReleaseContext);
    if (!value) throw new Error("ReleaseProvider absent");
    return value;
}

export function ReleaseProvider({ children }: { children: ReactNode }) {
    const apiVersion = useAuthStore(state => state.user?.app_version);
    const authenticated = useAuthStore(state => state.status === "authenticated");
    const { current } = releaseNotes(apiVersion);
    const release = preview ?? current;
    const version = preview ? "preview" : current?.version ?? null;
    const mode = announcement(release);
    const { pathname } = useLocation();
    const onPage = pathname === "/whats_new";
    const [result, setResult] = useState<{ key: string; status: ReleaseContextValue["status"]; revision: number }>();
    const inbox = useNotificationActions();
    const sequence = useRef(0);

    const record = useCallback((state: Progress, refreshInbox = false) => {
        if (state.release_key !== version) return;
        sequence.current++;
        setResult(old => old?.key === version && old.revision > state.revision ? old :
            { key: state.release_key, status: state.status, revision: state.revision });
        if (refreshInbox) void inbox.refresh();
    }, [inbox, version]);

    useEffect(() => {
        // La page elle-même enregistre la consultation. Ailleurs, lire sans acquitter.
        if (!authenticated || !version || mode === "none" || onPage) return;
        const sessionKey = authSessionKey();
        let pending: AbortController | undefined;
        function check() {
            if (document.hidden || pending || !version) return;
            const ticket = ++sequence.current;
            pending = new AbortController();
            void apiClient.get<Progress | null>("/users/me/discovery/" + version, {
                signal: pending.signal, timeout: 5000, sessionKey,
            }).then(({ data }) => {
                if (ticket !== sequence.current) return;
                if (data === null) setResult({ key: version, status: "new", revision: 0 });
                else if (data?.release_key === version) record(data);
            }).catch(() => { /* API ancienne ou indisponible : la page reste accessible par le menu. */ })
                .finally(() => { pending = undefined; });
        }
        check();
        window.addEventListener("focus", check);
        window.addEventListener("online", check);
        document.addEventListener("visibilitychange", check);
        return () => {
            sequence.current++;
            pending?.abort();
            window.removeEventListener("focus", check);
            window.removeEventListener("online", check);
            document.removeEventListener("visibilitychange", check);
        };
    }, [authenticated, version, mode, onPage, record]);

    const status = result?.key === version && mode !== "none" ? result?.status : undefined;
    return <ReleaseContext.Provider value={{ release, version, mode, status, record }}>{children}</ReleaseContext.Provider>;
}

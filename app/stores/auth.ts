import { create } from "zustand";
import axios from "axios";

import { apiClient } from "../api/apiClient";
import { setupApiInterceptors } from "../api/apiClient";
import type { User } from "../types/domain";

type AuthStatus =
    | "initializing"
    | "recovering"
    | "authenticated"
    | "unauthenticated"
    | "forced-logout";

export type AuthError = { code: string; message: string };
// Champ absent sur les versions de l’API antérieures à « Quoi de neuf ? ».
export type AuthUser = User & { app_version?: string | null };
type EndSessionReason =
    | "LOGOUT"
    | "FORCED"
    | "NO_REFRESH"
    | "TOKEN_VERSION"
    | (string & {});

type HeartbeatId = ReturnType<typeof setInterval>;

type AuthState = {
    token: string;
    user: AuthUser | null;
    status: AuthStatus;
    error: AuthError | null;
    lastEvent: string;
    _inFlight: Promise<AuthUser> | null;
    _heartbeatId: HeartbeatId | null;
    _heartbeatDelay: number;

    _setStatus: (status: AuthStatus) => void;
    _setError: (code: string | null, message: string) => void;
    _setEvent: (evt: string) => void;

    setToken: (token: string) => void;
    setUser: (user: AuthUser | null) => void;
    isAuthenticated: () => boolean;
    clearSession: () => void;

    endSession: (reason?: EndSessionReason) => Promise<void>;
    refreshAccess: () => Promise<string>;
    _fetchMe: (token: string) => Promise<AuthUser>;
    ensureSession: () => Promise<AuthUser>;

    _desiredHeartbeatDelay: () => number;
    _adjustHeartbeat: () => void;
    startHeartbeat: () => void;
    stopHeartbeat: () => void;
    forceReconnect: () => Promise<AuthUser | void>;
};

type LogLevel = "info" | "warn" | "error";
const log = (level: LogLevel, msg: string, meta?: unknown) => {
    const prefix = `[AUTH ${level.toUpperCase()}]`;
    const fn = console[level] ?? console.log;
    if (meta !== undefined) fn(`(${new Date().toLocaleTimeString()})`, prefix, msg, meta);
    else fn(`(${new Date().toLocaleTimeString()})`, prefix, msg);
};

const getHttpStatus = (e: unknown): number | undefined => {
    if (!axios.isAxiosError(e)) return undefined;
    return e.response?.status;
};

let sessionEpoch = 0;

// Révoquer localement même si le jeton est expiré. Ne jamais renouveler une session terminée.
async function detachPush(token: string, epoch: number) {
    if (typeof window === "undefined" || !navigator.serviceWorker) return;
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription || sessionEpoch !== epoch) return;
    const body = subscription.toJSON();
    const local = subscription.unsubscribe().catch(() => false);
    if (token) {
        const options = {
            headers: { Authorization: "Bearer " + token }, skipAuth: true, skipAuthRefresh: true, timeout: 5000,
        };
        const { data } = await apiClient.post("/notifications/push/current", body, options);
        if (data.id && sessionEpoch === epoch) {
            await apiClient.delete("/notifications/push/subscriptions/" + data.id, options);
        }
    }
    await local;
}
// Le contrôle périodique du profil et les intercepteurs partagent le même renouvellement.
let renewal: { epoch: number; promise: Promise<string> } | undefined;

export const useAuthStore = create<AuthState>((set, get) => ({
    token: "",
    user: null,
    status: "initializing",
    error: null,
    lastEvent: "",
    _inFlight: null,
    _heartbeatId: null,
    _heartbeatDelay: 30000,

    _setStatus: (status) => set({ status }),
    _setError: (code, message) => set({ error: code ? { code, message } : null }),
    _setEvent: (evt) => set({ lastEvent: evt }),

    setToken: (token) => {
        sessionEpoch++;
        set({ token, user: null, status: "initializing", error: null, _inFlight: null });
    },
    setUser: (user) => set({ user }),
    isAuthenticated: () => get().status === "authenticated" && !!get().user,
    clearSession: () => {
        sessionEpoch++;
        set({ token: "", user: null, _inFlight: null });
    },

    endSession: async (reason: EndSessionReason = "LOGOUT") => {
        log("info", `Fin de session (${reason})`);
        sessionEpoch++;
        if (get().user) void detachPush(get().token, sessionEpoch).catch(() => {});
        get().stopHeartbeat();
        set({ token: "", user: null, _inFlight: null });
        if (["FORCED", "TOKEN_VERSION"].includes(reason))
            get()._setStatus("forced-logout");
        else get()._setStatus("unauthenticated");

        // Best-effort côté serveur; on ne bloque pas l'UI/la redirection sur le réseau.
        void apiClient
            .post("/auth/logout", {}, { skipAuth: true, skipAuthRefresh: true })
            .catch(() => {});
    },

    refreshAccess: async () => {
        const epoch = sessionEpoch;
        if (renewal?.epoch === epoch) return renewal.promise;
        const promise = (async () => {
            log("info", "Refresh access token");
            try {
                const r = await apiClient.post(
                    "/auth/refresh",
                    {},
                    { skipAuth: true, skipAuthRefresh: true, timeout: 10000 },
                );
                const access = (r.data as { access_token?: unknown } | undefined)
                    ?.access_token;
                if (typeof access !== "string" || !access) {
                    throw new Error("Missing access token in refresh response");
                }
                if (epoch !== sessionEpoch) throw new axios.CanceledError("Session modifiée");
                set({ token: access });
                log("info", "Refresh OK");
                return access;
            } catch (e) {
                if (epoch !== sessionEpoch) throw e;
                const code = getHttpStatus(e);
                if (code === 403) {
                    log("warn", "Refresh 403 -> forced logout");
                    await get().endSession("FORCED");
                } else if (code === 401) {
                    log("warn", "Refresh 401 -> no valid refresh token");
                    await get().endSession("NO_REFRESH");
                } else {
                    log("error", "Refresh erreur réseau/serveur", code);
                }
                throw e;
            }
        })();
        renewal = { epoch, promise };
        try {
            return await promise;
        } finally {
            if (renewal?.promise === promise) renewal = undefined;
        }
    },

    _fetchMe: async (token: string) => {
        const r = await apiClient.get<AuthUser>("/users/me", {
            timeout: 10000,
            headers: { Authorization: `Bearer ${token}` },
            skipAuthRefresh: true,
        });
        return r.data;
    },

    ensureSession: async () => {
        const state = get();
        if (state._inFlight) return state._inFlight;

        const epoch = sessionEpoch;
        const promise = (async () => {
            const first = state.status === "initializing";
            log("info", first ? "Init session" : "Check session");
            if (state.status !== "recovering") set({ error: null });

            let token = get().token;
            try {
                if (!token) {
                    log("info", "Pas d'access token -> tentative de refresh");
                    token = await get().refreshAccess();
                }

                let me: AuthUser;
                try {
                    me = await get()._fetchMe(token);
                } catch (e) {
                    if (epoch !== sessionEpoch) throw e;
                    const code = getHttpStatus(e);
                    if (code === 401) {
                        log("warn", "/users/me 401 -> tentative refresh");
                        const current = get().token;
                        token = current && current !== token ? current : await get().refreshAccess();
                        me = await get()._fetchMe(token);
                    } else if (code === 403) {
                        log("warn", "/users/me 403 -> forced logout");
                        await get().endSession("FORCED");
                        throw e;
                    } else {
                        throw e;
                    }
                }

                if (epoch !== sessionEpoch) throw new axios.CanceledError("Session modifiée");
                set({ user: me, error: null });
                get()._setStatus("authenticated");
                get()._setEvent("session-ok");
                if (!get()._heartbeatId) get().startHeartbeat();
                else get()._adjustHeartbeat();
                return me;
            } catch (e) {
                if (epoch !== sessionEpoch || axios.isCancel(e)) throw e;
                if (["forced-logout", "unauthenticated"].includes(get().status)) {
                    get()._setEvent("session-ended");
                } else {
                    const code = getHttpStatus(e);
                    if (code === 401 || code === 403) {
                        // Le profil a encore été refusé après le renouvellement du jeton.
                        await get().endSession("FORCED");
                    } else if (!code || code === 408 || code === 429 || code >= 500) {
                        log("warn", "Vérification de session indisponible", code);
                        get()._setStatus(first ? "initializing" : "recovering");
                        if (!code) get()._setError("NETWORK", "API injoignable");
                        else get()._setError("UNAVAILABLE", code === 429
                            ? "Trop de demandes. Patiente un instant avant de réessayer."
                            : "NestBoard est momentanément indisponible. Réessaie dans un instant.");
                        if (!first) {
                            if (!get()._heartbeatId) get().startHeartbeat();
                            else get()._adjustHeartbeat();
                        }
                    } else {
                        get()._setError(`HTTP_${code ?? "UNKNOWN"}`, "Impossible de vérifier la session.");
                        get()._setStatus("unauthenticated");
                    }
                }
                throw e;
            }
        })();

        set({ _inFlight: promise });
        try {
            return await promise;
        } finally {
            if (get()._inFlight === promise) set({ _inFlight: null });
        }
    },

    _desiredHeartbeatDelay: () => (get().status === "recovering" ? 15000 : 30000),

    _adjustHeartbeat: () => {
        const { _heartbeatId, _heartbeatDelay } = get();
        if (!_heartbeatId) return;
        const desired = get()._desiredHeartbeatDelay();
        if (desired !== _heartbeatDelay) {
            clearInterval(_heartbeatId);
            const id = setInterval(() => {
                const st = get().status;
                if (st === "authenticated" || st === "recovering") {
                    get()
                        .ensureSession()
                        .catch(() => {});
                }
                get()._adjustHeartbeat();
            }, desired);
            set({ _heartbeatId: id, _heartbeatDelay: desired });
        }
    },

    startHeartbeat: () => {
        const { _heartbeatId } = get();
        if (_heartbeatId) return;
        const delay = get()._desiredHeartbeatDelay();
        const id = setInterval(() => {
            const st = get().status;
            if (st === "authenticated" || st === "recovering") {
                get()
                    .ensureSession()
                    .catch(() => {});
            }
            get()._adjustHeartbeat();
        }, delay);
        set({ _heartbeatId: id, _heartbeatDelay: delay });
    },

    stopHeartbeat: () => {
        const { _heartbeatId } = get();
        if (_heartbeatId) {
            clearInterval(_heartbeatId);
            set({ _heartbeatId: null });
        }
    },

    forceReconnect: () => {
        const { status, _inFlight } = get();
        if (_inFlight) return _inFlight;
        if (status === "unauthenticated" || status === "forced-logout") return Promise.resolve();
        return get()
            .ensureSession()
            .catch(() => {});
    },
}));

export function authSessionKey() {
    const { user } = useAuthStore.getState();
    return [sessionEpoch, user?.id, user?.house_id].join(":");
}

// Installer les interceptors Axios une seule fois au chargement du module.
setupApiInterceptors({
    sessionKey: authSessionKey,
    getAccessToken: () => useAuthStore.getState().token,
    refreshAccessToken: () => useAuthStore.getState().refreshAccess(),
    onForcedLogout: async () => {
        await useAuthStore.getState().endSession("FORCED");
    },
});

export const initializeSessionFromToken = async (accessToken: string) => {
    const { setToken, ensureSession } = useAuthStore.getState();
    if (!accessToken) throw new Error("Jeton absent");
    setToken(accessToken);
    await ensureSession();
};

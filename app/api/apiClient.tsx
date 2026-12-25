import axios from "axios";

declare module "axios" {
    export interface AxiosRequestConfig {
        sessionKey?: string;
        authRetried?: boolean;
        skipAuth?: boolean;
        skipAuthRefresh?: boolean;
    }
}

const apiClient = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
    allowAbsoluteUrls: false,
    withCredentials: true, // Inclure les cookies pour les requêtes cross-origin
});

type SetupInterceptorsOptions = {
    sessionKey: () => string;
    getAccessToken: () => string | undefined;
    refreshAccessToken: () => Promise<string>;
    onForcedLogout?: () => void | Promise<void>;
};

let installed = false;
let requestInterceptorId: number | null = null;
let responseInterceptorId: number | null = null;

const setAuthHeader = (headers: unknown, token: string) => {
    if (!headers) return;
    const anyHeaders = headers as any;
    if (typeof anyHeaders.set === "function") {
        anyHeaders.set("Authorization", `Bearer ${token}`);
    } else {
        anyHeaders.Authorization = `Bearer ${token}`;
    }
};

export const setupApiInterceptors = (options: SetupInterceptorsOptions) => {
    if (installed) return;
    installed = true;

    if (requestInterceptorId !== null)
        apiClient.interceptors.request.eject(requestInterceptorId);
    if (responseInterceptorId !== null)
        apiClient.interceptors.response.eject(responseInterceptorId);

    // Une session peut changer pendant qu'une requête attend le renouvellement.
    const renewing = new Map<string, Promise<string>>();
    function renew(key: string) {
        const pending = renewing.get(key);
        if (pending) return pending;
        const request = options.refreshAccessToken().finally(() => renewing.delete(key));
        renewing.set(key, request);
        return request;
    }

    requestInterceptorId = apiClient.interceptors.request.use(config => {
        if (config.skipAuth) return config;
        const key = options.sessionKey();
        if (config.sessionKey !== undefined && config.sessionKey !== key) {
            throw new axios.CanceledError("Session modifiée");
        }
        config.sessionKey = key;
        const token = options.getAccessToken();
        if (token) setAuthHeader(config.headers, token);
        return config;
    });

    responseInterceptorId = apiClient.interceptors.response.use(
        response => {
            const { sessionKey, skipAuth } = response.config;
            if (!skipAuth && sessionKey !== options.sessionKey()) {
                throw new axios.CanceledError("Session modifiée");
            }
            return response;
        },
        async error => {
            const config = error?.config;
            // Écarter aussi les refus tardifs d’une maison ou d’une session précédente.
            if (config && !config.skipAuth && config.sessionKey !== undefined &&
                config.sessionKey !== options.sessionKey()) {
                throw new axios.CanceledError("Session modifiée");
            }
            if (error?.response?.status !== 401 || !config || config.skipAuthRefresh ||
                config.skipAuth || config.signal?.aborted || config.sessionKey !== options.sessionKey()) {
                throw error;
            }
            if (config.authRetried) {
                await options.onForcedLogout?.();
                throw error;
            }
            config.authRetried = true;
            const current = options.getAccessToken();
            // Une autre requête a pu renouveler la session pendant le trajet.
            const sent = config.headers?.get?.("Authorization") ?? config.headers?.Authorization;
            if (!current || sent === "Bearer " + current) {
                // Le store d'authentification traite déjà les refus 401/403 du renouvellement.
                await renew(config.sessionKey);
            }
            if (config.signal?.aborted || config.sessionKey !== options.sessionKey()) {
                throw new axios.CanceledError("Session modifiée");
            }
            setAuthHeader(config.headers, options.getAccessToken() ?? "");
            return apiClient.request(config);
        },
    );
};

export { apiClient };

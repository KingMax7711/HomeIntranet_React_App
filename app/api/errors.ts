import axios from "axios";

// Lire l’erreur après le traitement de session, sans modifier l’objet Axios ni rejouer la requête.
const legacy = new Map([
    ["Identifiants invalides", "E-mail ou mot de passe incorrect."],
    ["Email déja utilisé", "Cette adresse e-mail est déjà utilisée."],
    ["Invalid invitation code", "Ce code est invalide, expiré ou déjà utilisé. Demande une nouvelle invitation."],
    ["Current password is incorrect", "Le mot de passe actuel est incorrect."],
    ["New password must be different from current password", "Choisis un mot de passe différent de l’actuel."],
    ["Category already exists", "Cette catégorie existe déjà."],
    ["Category with this name already exists", "Cette catégorie existe déjà."],
    ["Product already exists", "Ce produit existe déjà."],
    ["Stock modified. Refresh the fridge.", "Le stock a changé. Actualise le frigo."],
    ["Article déjà présent dans cette catégorie.", "Cet article existe déjà dans cette catégorie."],
    ["Ce produit est encore utilisé dans la maison.", "Ce produit est encore utilisé dans la maison."],
    ["Ce magasin est encore utilisé dans les courses.", "Ce magasin est encore utilisé dans les courses."],
]);

const defaults: Record<number, string> = {
    401: "Ta session a expiré. Reconnecte-toi.",
    403: "Tu n’as pas les droits nécessaires.",
    413: "L’envoi est trop volumineux. Réduis sa taille.",
    422: "Vérifie les informations saisies.",
    429: "Trop de demandes. Patiente un instant avant de réessayer.",
};

function record(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function publicMessage(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0 && value.length <= 240 &&
        !/[<>\r\n]/.test(value);
}

function contract(data: unknown): data is { code: string; message: string; detail: unknown } {
    return record(data) && typeof data.code === "string" && /^[a-z][a-z_]{1,63}$/.test(data.code) &&
        publicMessage(data.message) && (data.message === data.detail ||
            (data.code === "validation_error" && Array.isArray(data.detail)));
}

// Le formulaire choisit explicitement les champs modifiables. Ne jamais utiliser une clé reçue comme chemin libre.
export function apiFieldErrors<T extends string>(error: unknown, fields: readonly T[]): Map<T, string> {
    const result = new Map<T, string>();
    if (!axios.isAxiosError<unknown>(error) || error.response?.status !== 422) return result;
    const data = error.response.data;
    if (!contract(data) || data.code !== "validation_error" || !Array.isArray(data.detail)) return result;
    for (const issue of data.detail) {
        if (!record(issue) || !Array.isArray(issue.loc) || issue.loc.length !== 2 ||
            issue.loc[0] !== "body" || !publicMessage(issue.msg)) continue;
        const key: unknown = issue.loc[1];
        const field = fields.find(f => f === key);
        if (field && !result.has(field)) result.set(field, issue.msg);
    }
    return result;
}

// Pour les contrôles locaux sans échange HTTP, jamais pour une exception technique.
export class FormError extends Error {}

export function apiErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof FormError) return error.message;
    if (axios.isCancel(error)) return "";
    if (!axios.isAxiosError<unknown>(error)) return fallback;
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        return "Le serveur met trop de temps à répondre. Vérifie le résultat avant de réessayer.";
    }
    if (!error.response) {
        if (error.code !== "ERR_NETWORK" && !error.request) return fallback;
        return typeof navigator !== "undefined" && navigator.onLine === false
            ? "Tu es hors ligne. Vérifie le résultat au retour de la connexion avant de réessayer."
            : "NestBoard est injoignable. Vérifie le résultat avant de réessayer.";
    }

    const { status, data } = error.response;
    if (status >= 500) {
        const reference = record(data) && data.code === "server_error" && typeof data.reference === "string" &&
            /^[a-f0-9]{32}$/.test(data.reference) ? " Référence " + data.reference.slice(0, 10) + "." : "";
        return "NestBoard est momentanément indisponible. Vérifie le résultat avant de réessayer." + reference;
    }
    if (contract(data)) return data.message;
    if (record(data) && typeof data.detail === "string") {
        const translated = legacy.get(data.detail);
        if (translated) return translated;
    }
    return defaults[status] ?? fallback;
}

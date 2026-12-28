// La version publique peut être affichée même si elle n'a pas de notes (dev, préversion…).
function displayVersion(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const label = value.trim();
    if (!/^[a-z0-9][a-z0-9._+-]{0,63}$/i.test(label) || label.toLowerCase() === "unknown") return null;
    return label;
}

export function versionLabel(apiVersion: unknown, legacyVersion: unknown, development: boolean) {
    // Une ancienne API omet le champ. Une nouvelle API mal configurée renvoie explicitement null.
    return displayVersion(apiVersion === undefined ? legacyVersion : apiVersion)
        ?? (development ? "dev" : null);
}

// Seules les versions stables X.Y.Z peuvent identifier une publication.
export function releaseKey(apiVersion: unknown): string | null {
    const value = displayVersion(apiVersion)?.replace(/^v/i, "");
    if (!value || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) return null;
    return value.split(".").every(part => Number.isSafeInteger(Number(part))) ? value : null;
}

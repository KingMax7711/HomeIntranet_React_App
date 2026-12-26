import { releaseKey } from "./version";

export const categories = {
    feature: "Nouveautés",
    improvement: "Améliorations",
    fix: "Correctifs",
    security: "Sécurité",
} as const;

// Seules les destinations de l'application peuvent être proposées dans les notes.
export const destinations = {
    fridge: "/fridge_home",
    settings: "/settings",
    notificationSettings: "/settings?section=notifications",
    installation: "/settings?section=installation",
    notifications: "/notifications",
    shopping: "/shopping_home",
    products: "/shopping_products",
    history: "/shopping_history/all",
} as const;

export type Change = {
    id: string;
    category: keyof typeof categories;
    title: string;
    description: string;
    action?: { label: string; destination: keyof typeof destinations };
    // Les entrées illustrées composent le parcours, dans l'ordre de la publication.
    discovery?: {
        illustration: "fridge" | "phone" | "shopping";
        demo?: "stock" | "reminder" | "export";
        title: string;
        description: string;
    };
};

export type ReleaseContent = {
    title: string;
    summary: string;
    importance: "major" | "minor" | "patch";
    changes: readonly Change[];
};

export type Release = ReleaseContent & {
    version: string;
    date: string; // Date calendaire de publication, au format AAAA-MM-JJ.
};

function compareVersions(a: string, b: string) {
    const left = a.split(".").map(Number);
    const right = b.split(".").map(Number);
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

export function selectReleases(catalog: readonly Release[], apiVersion: unknown) {
    const key = releaseKey(apiVersion);
    const current = key ? catalog.find(release => release.version === key) : undefined;
    const history = key ? catalog
        .filter(release => compareVersions(release.version, key) < 0)
        .sort((a, b) => compareVersions(b.version, a.version)) : [];
    return { current, history };
}

export function announcement(release: ReleaseContent | undefined) {
    if (release?.importance === "major") return "discovery";
    if (release?.importance === "minor") return "banner";
    return "none";
}

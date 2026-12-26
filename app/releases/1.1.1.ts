import type { Release } from "./catalog";

export const release1_1_1 = {
    version: "1.1.1",
    date: "2026-03-18",
    title: "L’import des listes de courses",
    summary: "Prépare tes courses à partir d’une liste que tu as déjà sous la main.",
    importance: "minor",
    changes: [
        {
            id: "import",
            category: "feature",
            title: "Importer une liste",
            description: "Colle le texte de ta liste E.Leclerc, vérifie les articles proposés puis ajoute-les à tes courses.",
        },
    ],
} as const satisfies Release;

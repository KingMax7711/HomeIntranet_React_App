import type { Release } from "./catalog";

export const release1_0_1 = {
    version: "1.0.1",
    date: "2026-03-12",
    title: "Des courses plus pratiques sur mobile",
    summary: "Des corrections pour mieux gérer les produits et trier les articles.",
    importance: "patch",
    changes: [
        {
            id: "mobile",
            category: "fix",
            title: "Catalogue sur téléphone",
            description: "L’affichage des produits a été corrigé sur les petits écrans.",
        },
        {
            id: "sort",
            category: "fix",
            title: "Ordre des articles",
            description: "Le déplacement des articles par glisser-déposer a été corrigé.",
        },
    ],
} as const satisfies Release;

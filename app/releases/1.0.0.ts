import type { Release } from "./catalog";

export const release1_0_0 = {
    version: "1.0.0",
    date: "2026-03-11",
    title: "Les premières courses en famille",
    summary: "Prépare et suis les courses avec les membres de ta maison.",
    importance: "minor",
    changes: [
        {
            id: "shopping",
            category: "feature",
            title: "Une liste partagée",
            description: "Ajoute tes articles, trie-les et coche tes achats en magasin.",
        },
        {
            id: "recurrences",
            category: "feature",
            title: "Les achats réguliers",
            description: "Retrouve les produits que tu achètes régulièrement grâce aux récurrences.",
        },
    ],
} as const satisfies Release;

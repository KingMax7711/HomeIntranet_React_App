import type { Release } from "./catalog";

export const release1_1_3 = {
    version: "1.1.3",
    date: "2026-03-30",
    title: "Les détails qui facilitent les courses",
    summary: "Retrouve plus vite les derniers ajouts à ta liste et la personne qui les a proposés.",
    importance: "minor",
    changes: [
        {
            id: "added-by",
            category: "feature",
            title: "Qui a ajouté cet article ?",
            description: "Le prénom du membre qui a ajouté un article apparaît sur sa fiche.",
        },
        {
            id: "unsorted",
            category: "improvement",
            title: "Les articles à trier en premier",
            description: "Les articles sans position définie remontent en haut de la liste.",
        },
        {
            id: "comments",
            category: "fix",
            title: "Commentaires des produits",
            description: "Les cartes produits affichent à nouveau les commentaires enregistrés.",
        },
    ],
} as const satisfies Release;

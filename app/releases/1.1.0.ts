import type { Release } from "./catalog";

export const release1_1_0 = {
    version: "1.1.0",
    date: "2026-03-17",
    title: "L’historique des courses",
    summary: "Retrouve tes achats précédents et organise ton catalogue.",
    importance: "minor",
    changes: [
        {
            id: "history",
            category: "feature",
            title: "Tes anciennes listes",
            description: "Consulte les articles et le magasin d’une liste terminée.",
        },
        {
            id: "categories",
            category: "feature",
            title: "Tes propres catégories",
            description: "Crée et modifie les catégories qui te permettent de ranger tes produits.",
        },
        {
            id: "comments",
            category: "improvement",
            title: "Des notes pour chaque achat",
            description: "Précise une consigne pour cette liste tout en conservant le commentaire habituel du produit.",
        },
        {
            id: "profile",
            category: "feature",
            title: "Les paramètres du compte",
            description: "Modifie ton profil et ton mot de passe depuis les paramètres.",
        },
    ],
} as const satisfies Release;

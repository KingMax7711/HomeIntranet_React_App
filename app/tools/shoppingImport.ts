import { importLineKey } from "./catalogSearch";

export type ParsedImportLine = {
    sourceLine: string;
    cleanedName: string;
    inferredInPromotion: boolean;
    inferredNeedCoupons: boolean;
    inferredArticleComment: string;
};

// L'ancien partage ajoutait des précisions après le nom, séparées par des tirets.
// Seuls les suffixes explicites comptent. « Bon » peut aussi faire partie d'une marque.
const metadataSeparator = /\s-\s*(?=(?:catalogue|promo(?:tion)?|bons?|jusqu['’]au)\b)/i;

function parseArticle(sourceLine: string): ParsedImportLine {
    const [name, ...metadata] = sourceLine.split(metadataSeparator);
    const comments = metadata.map(part => part.trim()).filter(part => !/^jusqu['’]au\b/i.test(part));

    return {
        sourceLine,
        cleanedName: name.trim(),
        inferredInPromotion: comments.some(part => /^(?:catalogue|promo(?:tion)?)\b/i.test(part)),
        inferredNeedCoupons: comments.some(part => /^bons?\b/i.test(part)),
        inferredArticleComment: comments.join(" • "),
    };
}

export function parseImportText(input: string): ParsedImportLine[] {
    const seen = new Set<string>();
    const items: ParsedImportLine[] = [];

    // La Liste Mémo peut juxtaposer toutes les puces, même directement après l'en-tête.
    for (const raw of input.split(/[\r\n•●]/)) {
        const sourceLine = raw.trim().replace(/^-\s*/, "");
        if (!sourceLine || /^voici\s+le\s+contenu\b/i.test(sourceLine)) continue;

        const item = parseArticle(sourceLine);
        const key = importLineKey(item.cleanedName);
        if (!key || seen.has(key)) continue;

        seen.add(key);
        items.push(item);
    }
    return items;
}

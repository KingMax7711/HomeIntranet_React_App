// Equality for form values is intentionally stricter than approximate search.
export const foldText = (value: string) => value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export const normalizeSearchText = (value: string) =>
    foldText(value)
        .replaceAll("œ", "oe")
        .replaceAll("æ", "ae")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();

const singular = (word: string) =>
    (word.length > 3 && word.endsWith("s")) || (word.length > 4 && word.endsWith("x"))
        ? word.slice(0, -1)
        : word;

export const importLineKey = (line: string) => normalizeSearchText(line).split(" ").map(singular).join(" ");

// Bounded optimal string alignment: insert, remove, substitute or swap neighbours.
// Avoid fuzzy matching short words, sizes and long pasted strings.
function closeWord(a: string, b: string) {
    const limit = a.length >= 7 ? 2 : 1;
    if (
        a.length < 4 ||
        b.length < 3 ||
        a.length > 48 ||
        Math.abs(a.length - b.length) > limit ||
        /\d/.test(a) ||
        /\d/.test(b)
    )
        return false;
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    let older = previous;
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        let best = i;
        for (let j = 1; j <= b.length; j++) {
            row[j] = Math.min(
                previous[j] + 1,
                row[j - 1] + 1,
                previous[j - 1] + Number(a[i - 1] !== b[j - 1]),
            );
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                row[j] = Math.min(row[j], older[j - 2] + 1);
            }
            best = Math.min(best, row[j]);
        }
        if (best > limit) return false;
        older = previous;
        previous = row;
    }
    return previous[b.length] <= limit;
}

const connectors = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "au", "aux", "a", "en"]);
function matcher(query: string) {
    const phrase = normalizeSearchText(query);
    const compact = phrase.replaceAll(" ", "");
    const tokens = phrase.split(" ");
    const keywords = tokens.filter((t) => !connectors.has(t));
    const terms = keywords.length ? keywords : tokens;
    return (value: string) => {
        const name = normalizeSearchText(value);
        if (!phrase || !name) return 0;
        if (name === phrase) return 1;
        if (name.replaceAll(" ", "") === compact) return 0.97;
        if (name.startsWith(phrase + " ")) return 0.94;
        const words = name.split(" ");
        if (terms.length > words.length) return 0;
        let rank = 0.9;
        for (const term of terms) {
            if (words.includes(term)) continue;
            if (/^\d+$/.test(term) && !words.some((w) => w.startsWith(term) && !/\d/.test(w[term.length])))
                return 0;
            if (words.some((w) => singular(w) === singular(term))) rank = Math.min(rank, 0.87);
            else if (words.some((w) => w.startsWith(term))) rank = Math.min(rank, 0.8);
            else if (term.length >= 3 && words.some((w) => w.includes(term))) rank = Math.min(rank, 0.7);
            else if (
                words.some((w) => closeWord(term, w) || (singular(w) !== w && closeWord(term, singular(w))))
            )
                rank = Math.min(rank, 0.6);
            else return 0;
        }
        return rank;
    };
}

export function searchCatalog<T>(items: T[], query: string, fields: (item: T) => string | string[]) {
    if (!normalizeSearchText(query)) return items;
    const score = matcher(query);
    return items
        .map((item) => {
            const labels = fields(item);
            return { item, score: Array.isArray(labels) ? Math.max(...labels.map(score)) : score(labels) };
        })
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((hit) => hit.item);
}

export function smartNameSearch<T extends { name: string }>(
    items: T[],
    query: string,
    options?: { limit?: number },
): T[] {
    if (!normalizeSearchText(query)) return [];
    return searchCatalog(items, query, (item) => item.name).slice(0, options?.limit ?? 8);
}

export function importMatch<T extends { name: string }>(items: T[], query: string) {
    const score = matcher(query);
    let product: T | null = null;
    let best = 0;
    let ambiguous = false;
    for (const item of items) {
        const current = score(item.name);
        if (current > best) {
            product = item;
            best = current;
            ambiguous = false;
        } else if (current === best) ambiguous = true;
    }
    // Never auto-select a typo, a partial match or an ambiguous catalog entry.
    const automatic = best === 1 && !ambiguous;
    return {
        product: automatic ? product : null,
        matchOrigin: automatic ? ("auto" as const) : ("none" as const),
        score: best,
        suggestedProduct: automatic ? null : product,
        suggestionScore: automatic ? 0 : best,
    };
}

type ProductOption = { name: string; category?: string | null };

export function searchProducts<T extends ProductOption>(items: T[], query: string, limit?: number) {
    if (!normalizeSearchText(query)) return limit === undefined ? items : [];
    const score = matcher(query);
    return items
        .map((item) => {
            const name = score(item.name);
            const category = item.category ? score(item.category) : 0;
            const combined = !name && !category && item.category ? score(item.name + " " + item.category) : 0;
            return { item, rank: Math.max(name, category * 0.85, combined * 0.8) };
        })
        .filter((hit) => hit.rank > 0)
        .sort((a, b) => b.rank - a.rank)
        .slice(0, limit)
        .map((hit) => hit.item);
}

// Fuzzy suggestions require an explicit choice before they can become a category ID.
export function resolveCategory(categories: { id: number; name: string }[], value: string) {
    const name = value.trim();
    if (!name) return null;
    const exact = categories.find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
    if (exact) return exact.id;
    const key = normalizeSearchText(name);
    const matches = categories.filter((c) => key && normalizeSearchText(c.name) === key);
    return matches.length === 1 ? matches[0].id : { name };
}

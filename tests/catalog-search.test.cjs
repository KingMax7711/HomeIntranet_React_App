const test = require("node:test");
const assert = require("node:assert/strict");
const { smartNameSearch, searchCatalog, importMatch, normalizeSearchText } = require("./load-search.cjs");

const products = [
    "Crème fraîche",
    "Yaourt",
    "Pommes de terre",
    "Coca-Cola",
    "Œufs",
    "Lait demi-écrémé",
    "Huile d’olive",
    "Lait entier",
].map((name, id) => ({ id, name }));
for (const [query, id] of [
    ["creme", 0],
    ["creme fraiche", 0],
    ["crem fraich", 0],
    ["crème fraihce", 0],
    ["yhaourt", 1],
    ["yauort", 1],
    ["yaourts", 1],
    ["pomme terre", 2],
    ["terre pomme", 2],
    ["coca cola", 3],
    ["cocacola", 3],
    ["oeuf", 4],
    ["lait demi", 5],
    ["huile d'olive", 6],
    ["  LAIT    entier ", 7],
])
    test(query, () => assert.equal(smartNameSearch(products, query)[0], products[id]));

test("Priorité au nom exact puis aux mots entiers, avant les préfixes", () => {
    const names = ["Laitue", "Chocolat au lait", "Lait entier", "Lait", "Lait de coco"];
    assert.deepEqual(
        searchCatalog(names, "lait", (n) => n),
        ["Lait", "Lait entier", "Lait de coco", "Chocolat au lait", "Laitue"],
    );
    assert.equal(names[0], "Laitue");
});
test("Requêtes courtes, mots absents et formats numériques", () => {
    assert.deepEqual(smartNameSearch(products, "lait banane"), []);
    assert.deepEqual(smartNameSearch(products, "xyz"), []);
    assert.deepEqual(
        searchCatalog(["Lait 10 L", "Lait 1L"], "lait 1", (n) => n),
        ["Lait 1L"],
    );
    assert.equal(smartNameSearch(products, "lait", { limit: 1 }).length, 1);
    assert.deepEqual(smartNameSearch(products, "   "), []);
    assert.equal(
        searchCatalog(products, " ", (p) => p.name),
        products,
    );
});
test("Une suggestion ne lie pas automatiquement un achat", () => {
    assert.equal(importMatch(products, "creme fraiche").product, products[0]);
    assert.equal(importMatch(products, "yauort").suggestedProduct, products[1]);
    assert.equal(importMatch(products, "yauort").product, null);
    assert.equal(importMatch(products, "lait").product, null);
    assert.equal(importMatch([...products, { id: 20, name: "Yaourt" }], "yaourt").product, null);
});
test("Recherche sur plusieurs champs indépendants", () => {
    const rows = [{ product: "Yaourt", house: "Chez Léa" }];
    assert.deepEqual(
        searchCatalog(rows, "lea", (r) => [r.product, r.house]),
        rows,
    );
    assert.equal(normalizeSearchText("ŒUFS — À LA COQUE"), "oeufs a la coque");
});

test("Les catégories retrouvent les articles, avec faute et en recherche combinée", () => {
    const { searchProducts } = require("./load-search.cjs");
    const rows = [
        { name: "Yaourt", category: "Produits laitiers" },
        { name: "Lait", category: "Produits laitiers" },
        { name: "Pâtes", category: "Épicerie" },
        { name: "Laitue", category: null },
    ];
    assert.deepEqual(searchProducts(rows, "laiters"), rows.slice(0, 2));
    assert.deepEqual(searchProducts(rows, "epicrie"), [rows[2]]);
    assert.deepEqual(searchProducts(rows, "laitiers yaourt"), [rows[0]]);
    assert.equal(searchProducts(rows, "lait", 1)[0], rows[1]);
    assert.deepEqual(searchProducts(rows, "", 10), []);
});
test("Une faute ne doit pas affecter silencieusement une catégorie", () => {
    const { resolveCategory } = require("./load-search.cjs");
    const rows = [{ id: 2, name: "Œufs et crémerie" }];
    assert.equal(resolveCategory(rows, "oeufs et cremerie"), 2);
    assert.deepEqual(resolveCategory(rows, "cremrie"), { name: "cremrie" });
    assert.equal(resolveCategory(rows, ""), null);
});

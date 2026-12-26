const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");

function load(path, imports = {}) {
    const source = fs.readFileSync(require.resolve(path), "utf8");
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const mod = {};
    new Function("exports", "require", outputText)(mod, name => imports[name] ?? require(name));
    return mod;
}

const { defaults, prepareShopping, shoppingText } = load(
    "../app/components/shopping_components/export/prepareShopping.ts",
    { "~/tools/formater": load("../app/tools/formater.ts") },
);
function item(name, status, price, index) {
    return {
        product: { name, category: "crèmerie", comment: "  Nature\nsans sucre " },
        status, quantity: 3, price, custom_sort_index: index, in_promotion: true, need_coupons: true,
        added_by_user: { first_name: "Privé" }, affected_user: { first_name: "Privé" },
    };
}
const items = [
    item("yaourt", "pending", 1.45, 2), item("lait", "found", 1.20, 1),
    item("œufs", "given_up", 12, 4), item("beurre", "not_found", 30, 3),
];
const list = { id: 8, mall_name: "marché", status: "in_progress", created_at: "2026-03-29", items };
const report = (options = {}, data = list) => prepareShopping(data, { ...defaults, ...options });

test("En magasin seuls les articles en attente sont proposés par défaut", () => {
    const result = report();
    assert.equal(result.count, 1);
    assert.equal(result.total, "4,35 €");
    assert.equal(result.label, "Marché · 29 mars 2026");
    const text = shoppingText(result);
    assert.match(text, /☐ 3 × Yaourt \[Promo\] \[Coupon\] · 4,35 €/);
    assert.match(text, /↳ Nature sans sucre/);
    assert.doesNotMatch(text, /Privé|Lait|Beurre/);
});

test("Le budget exclut les articles abandonnés et distingue les prix manquants de zéro", () => {
    const full = report({ remaining: false });
    assert.equal(full.count, 4);
    assert.equal(full.total, "7,95 €");
    assert.match(shoppingText(full), /Non trouvé/);
    assert.match(shoppingText(full), /Laissé/);
    const partial = report({}, { ...list, items: [item("eau", "pending", 0), item("lait", "pending", null)] });
    assert.equal(partial.total, "0,00 €");
    assert.equal(partial.totalLabel, "Estimation partielle");
    assert.match(partial.footnote, /1 prix manquant/);
    assert.equal(report({}, { ...list, items: [item("lait", "pending", null)] }).total, "—");
});

test("Historique, seuls les achats figurent dans le montant estimé, même si le total enregistré diffère", () => {
    const result = report({}, { ...list, status: "completed", closed_at: "2026-10-25", total: 999 });
    assert.equal(result.count, 4);
    assert.equal(result.total, "3,60 €");
    assert.match(result.label, /25 octobre/);
    assert.match(shoppingText(result), /☑ 3 × Lait/);
    assert.match(shoppingText(result), /Non pris/);
});

test("Les options masquées ne sont transmises ni au PDF ni au texte", () => {
    const result = report({ prices: false, quantity: false, comments: false, deals: false });
    assert.doesNotMatch(JSON.stringify(result) + shoppingText(result), /Nature|€|×|Privé|Promo|Coupon|4,35/);
    assert.equal(result.sections[0].rows[0].quantity, null);
});

test("Tri personnalisé et alphabétique sans mutation, catégories et produits manquants", () => {
    const data = structuredClone({ ...list, status: "preparation" });
    const before = structuredClone(data);
    assert.equal(report({ sort: "custom" }, data).sections[0].rows[0].name, "Lait");
    assert.equal(report({ sort: "name" }, data).sections[0].rows[0].name, "Beurre");
    assert.deepEqual(data, before);
    data.items[0].product = null;
    const sections = report({}, data).sections;
    assert.equal(sections.length, 2);
    assert.equal(sections[1].name, "Sans catégorie");
    assert.equal(sections[1].rows[0].name, "Produit indisponible");
});

test("Aucune ligne inventée quand tout est traité ou que la liste est vide", () => {
    assert.equal(report({}, { ...list, items: items.slice(1) }).count, 0);
    assert.deepEqual(report({ sort: "name" }, { ...list, items: null }).sections, []);
});

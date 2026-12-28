const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync(require.resolve("../app/tools/shoppingImport.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const parser = {};
new Function("exports", "require", outputText)(parser, name => {
    assert.equal(name, "./catalogSearch");
    return require("./load-search.cjs");
});
const { parseImportText } = parser;
const names = text => parseImportText(text).map(item => item.cleanedName);
const header = "Voici le contenu de ma Liste Mémo de l'Appli Mon E.Leclerc";

test("Liste Mémo sur une ligne : conserver chaque libellé et une seule fiche par produit", () => {
    const articles = ["CAFÉ BRÉSIL X10", "9 Mini pizzas", "JUS,PACK,12X33CL", "Capsules (X50)",
        "Thé - Jour de Fêtes - Boîte", "GAMME : Biscuits", "TEE-SHIRT", "Bon goût"];
    const items = parseImportText(header + "\n• " + articles.join("• ") + "• CAFÉ BRÉSIL X10");
    assert.deepEqual(items.map(item => item.cleanedName), articles);
    assert.deepEqual(items.map(item => item.sourceLine), articles);
    for (const item of items) {
        assert.equal(item.inferredInPromotion, false);
        assert.equal(item.inferredNeedCoupons, false);
        assert.equal(item.inferredArticleComment, "");
    }
});

test("Les puces collées à l’en-tête, les espaces insécables et les retours à la ligne se combinent", () => {
    assert.deepEqual(names(header + "•\u00a0Lait••Pain\r\n● Œufs\r•Sel\n•  "), ["Lait", "Pain", "Œufs", "Sel"]);
    assert.deepEqual(names("•Pommes•Poires•Bananes"), ["Pommes", "Poires", "Bananes"]);
    assert.deepEqual(names(header + "\n• •\n- "), []);
});

test("Bon et Bons dans le nom ne créent pas de coupon et ne fusionnent pas deux articles", () => {
    const labels = ["Camembert - Bons Mayennais", "Camembert", "Biscuits - Bon Goût", "Pain - Bon de campagne"];
    const items = parseImportText(header + "\n• " + labels.join("• "));
    assert.deepEqual(items.map(item => item.cleanedName), labels);
    for (const item of items) {
        assert.equal(item.inferredNeedCoupons, false);
        assert.equal(item.inferredInPromotion, false);
        assert.equal(item.inferredArticleComment, "");
    }
});

test("Une marque contenant Bons peut aussi être suivie d’une vraie offre", () => {
    const [item] = parseImportText("Camembert - Bons Mayennais - Catalogue - Bon de 0,50\u00a0€ - Jusqu’au 12/01");
    assert.equal(item.cleanedName, "Camembert - Bons Mayennais");
    assert.equal(item.inferredNeedCoupons, true);
    assert.equal(item.inferredInPromotion, true);
    assert.equal(item.inferredArticleComment, "Catalogue • Bon de 0,50\u00a0€");
});

test("Reconnaître les mentions explicites de bons avec ou sans accents", () => {
    for (const label of ["Bon de réduction", "BONS DE REDUCTION", "Bon de 1 €", "Bon de 10%", "Bon d’achat"]) {
        const [item] = parseImportText("Pain - " + label);
        assert.equal(item.cleanedName, "Pain");
        assert.equal(item.inferredNeedCoupons, true);
        assert.equal(item.inferredArticleComment, label);
    }
});

test("Ancien partage : rattacher les offres au seul article concerné", () => {
    const items = parseImportText(header + "\r\n- Lait - Catalogue - Bon de réduction - Jusqu’au 12/01\r\n" +
        "• Pain - Bon de 1 €• Fruits - Catalogue de saison - Jusqu'au 23/03•Sel");
    assert.deepEqual(items.map(i => [i.cleanedName, i.inferredInPromotion, i.inferredNeedCoupons, i.inferredArticleComment]), [
        ["Lait", true, true, "Catalogue • Bon de réduction"],
        ["Pain", false, true, "Bon de 1 €"],
        ["Fruits", true, false, "Catalogue de saison"],
        ["Sel", false, false, ""],
    ]);
});

test("Texte libre : préserver les lignes, les conditionnements et le dédoublonnage du catalogue", () => {
    assert.deepEqual(names(" - Café\nCAFES\n\nLait demi-écrémé\nEau 1L\nEau 2L\nSel - fin"),
        ["Café", "Lait demi-écrémé", "Eau 1L", "Eau 2L", "Sel - fin"]);
});

test("Une seule ligne de puces ne contourne pas le décompte des 200 articles", () => {
    const text = Array.from({ length: 201 }, (_, i) => "• Produit " + i).join("");
    assert.equal(parseImportText(text).length, 201);
});

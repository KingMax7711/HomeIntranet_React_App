const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync(require.resolve("../app/components/fridge_components/inventory.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const inventory = {};
new Function("exports", "require", outputText)(inventory, () => require("./load-search.cjs"));
const { calendarDay, inventoryGroups } = inventory;
const lot = (id, expiration_date, product_id = 1) => ({
    id, expiration_date, product_id, product_name: "Œufs frais", tracking_mode: "unit",
});
const fridges = [
    { fridge_id: 1, items: [lot(1, null), lot(2, "2026-03-31"), lot(3, "2026-04-01", 2)] },
    { fridge_id: 2, items: [lot(4, "2026-03-27"), lot(5, null, 3)] },
];
const day = calendarDay(new Date(2026, 2, 28, 23, 59));
test("Tri global, limites des trois jours et lots sans date", () => {
    const groups = inventoryGroups(fridges, null, "", day);
    assert.deepEqual(groups.map(g => g.category), ["expired", "soon", "stock", "undated"]);
    assert.deepEqual(groups[1].lots.map(l => l.id), [2, 1]);
});
test("Recherche et sélection du frigo se combinent", () => {
    assert.equal(inventoryGroups(fridges, 2, " OEUFS ", day).length, 2);
    assert.equal(inventoryGroups(fridges, null, "lait", day).length, 0);
    const items = [{...lot(6, null), product_name: "Crème"}];
    assert.equal(inventoryGroups([{fridge_id: 1, items}], 1, "creme", day).length, 1);
});
test("Minuit local et passage à l’heure d’été", () => {
    const next = calendarDay(new Date(2026, 2, 29, 0, 0));
    assert.equal(inventoryGroups(fridges, 1, "", next)[1].category, "soon");
    const groups = inventoryGroups([{fridge_id:1, items:[lot(7,"2026-03-29")]}], null, "", next);
    assert.equal(groups[0].category, "soon");
    assert.equal(calendarDay(new Date(2026, 2, 30)) - next, 86400000);
});

test("Les badges suivent les jours calendaires et les dates manquantes", () => {
    const label = date => inventory.expiryLabel(date, day);
    assert.equal(label(null), "Sans date");
    assert.equal(label("2026-03-26"), "Dépassée de 2 j");
    assert.equal(label("2026-03-28"), "Aujourd’hui");
    assert.equal(label("2026-03-29"), "Demain");
    assert.equal(label("2026-03-31"), "Dans 3 jours");
    assert.match(label("2026-04-01"), /avr/);
});
test("Action rapide sur le lot indiqué par le serveur uniquement, vérification si dépassé", () => {
    const opened = {...lot(2, "2026-03-29"), consume_first:true};
    const full = lot(1, "2026-03-29");
    assert.equal(inventory.quickLot([full, opened], day), opened);
    assert.equal(inventory.quickLot([lot(3, "2026-03-27"), opened], day), null);
    assert.equal(inventory.quickLot([full, lot(4, null)], day), null);
    assert.equal(inventory.quickLot([full], day), full);
});

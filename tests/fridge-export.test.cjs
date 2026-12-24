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

const inventory = load("../app/components/fridge_components/inventory.ts", {
    "../../tools/catalogSearch": require("./load-search.cjs"),
});
const { inventoryFilename, prepareInventory, productCategories } = load("../app/components/fridge_components/prepareInventory.ts", {
    "./inventory": inventory,
    "../../tools/formater": load("../app/tools/formater.ts"),
});
const today = inventory.calendarDay(new Date(2026, 2, 29, 23, 59));
const labels = productCategories([{ id: 1, category_id: 8 }, { id: 2, category_id: 9 }],
    [{ id: 8, name: "crèmerie" }, { id: 9, name: "boissons" }]);
const lot = (id, expiration_date, product_id = 1, product_name = "beurre doux") => ({
    id, expiration_date, product_id, product_name, quantity: 2, initial_quantity: 6,
    origin_recorded: true, tracking_mode: "unit", comment: "privé",
});
const fridge = (fridge_id, ...items) => ({ fridge_id, fridge_name: "Frigo " + fridge_id, items });
const stock = [
    fridge(1, lot(1, null), lot(2, "2026-04-01"), lot(3, "2026-03-28", 2, "jus")),
    fridge(2, lot(4, "2026-04-02")),
];
function prepare(options = {}, fridges = stock) {
    return prepareInventory(fridges, {
        fromNotification: false, format: "detailed", lots: true, checks: false, summary: true, filter: "all", sort: "expiry", ...options,
    }, today, labels);
}

test("Dates absentes en dernier, alertes chronologiques et inventaire intact", () => {
    const before = JSON.stringify(stock);
    const report = prepare();
    assert.deepEqual(report.sections[0].rows.map(r => r.id), [3, 2, 1]);
    assert.deepEqual(report.alerts.map(a => a.id), [3, 2]);
    assert.equal(JSON.stringify(stock), before);
    assert.ok(!JSON.stringify(report).includes("privé"));
});

test("Regroupement par frigo, prochaine échéance et stock initial cumulé", () => {
    const report = prepare({ lots: false });
    assert.deepEqual(report.counts, { fridges: 2, products: 2, lots: 4, rows: 3, expired: 1, soon: 1 });
    const row = report.sections[0].rows[1];
    assert.equal(row.name, "Beurre Doux");
    assert.equal(row.quantity, 4);
    assert.equal(row.initial, 12);
    assert.equal(row.expiry, "2026-04-01");
});

test("Filtrage avant regroupement, limite J+3 et exclusion des frigos sans résultat", () => {
    const report = prepare({ lots: false, filter: "soon" });
    assert.equal(report.sections.length, 1);
    assert.equal(report.sections[0].rows[0].quantity, 2);
    assert.equal(report.counts.lots, 1);
    assert.deepEqual(prepare({ filter: "expired" }).alerts.map(a => a.id), [3]);
    assert.equal(prepare({}, []).counts.rows, 0);
});

test("Tri français, catégorie manquante en dernier et résumé facultatif", () => {
    const data = [fridge(3, ...stock[0].items, lot(7, null, 3, "abricot"))];
    const ids = sort => prepare({ sort }, data).sections[0].rows.map(r => r.id);
    assert.deepEqual(ids("category"), [3, 2, 1, 7]);
    assert.deepEqual(ids("name"), [7, 2, 1, 3]);
    assert.deepEqual(prepare({ summary: false }).alerts, []);
});

test("Les modes restent distincts et les états visuels différents ne sont pas écrasés", () => {
    const visual = (id, consumption_state) => ({ ...lot(id, null), tracking_mode: "visual", consumption_state });
    const data = [fridge(1, lot(1, null), visual(2, "low"), visual(3, "full"))];
    const rows = prepare({ lots: false }, data).sections[0].rows;
    assert.equal(rows.length, 2);
    assert.equal(rows[1].state, "mixed");
    assert.equal(rows[1].initial, null);
});

test("Les lots sans identifiant produit restent séparés et les relevés sont distingués", () => {
    const data = [fridge(1, { ...lot(1, null, null), origin_recorded: false }, lot(2, null, null))];
    const rows = prepare({ lots: false }, data).sections[0].rows;
    assert.equal(rows.length, 2);
    assert.equal(rows[0].originRecorded, false);
});

const { inventoryPages, contentHeight } = load("../app/components/fridge_components/inventoryPages.ts");
const measure = (text, size) => text.length * size * 0.6;

test("Pagination A4 : aucun lot perdu, en-têtes répétés et place pour le pied de page", () => {
    const lots = Array.from({ length: 95 }, (_, i) =>
        lot(i + 1, "2026-03-29", i + 1, "Produit " + i + " " + "É".repeat(75)));
    for (const format of ["detailed", "compact"]) {
        const report = prepare({ format, checks: true }, [fridge(1, ...lots)]);
        const pages = inventoryPages(report, measure);
        assert.ok(pages.length > 2);
        for (const blocks of pages) {
            assert.ok(blocks.reduce((sum, block) => sum + block.height, 0) <= contentHeight);
            const first = blocks.findIndex(b => b.kind === "row");
            if (first >= 0) assert.equal(blocks[first - 1].kind, "heading");
            assert.ok(["row", "alert"].includes(blocks.at(-1).kind));
        }
        const all = pages.flat();
        assert.equal(all.filter(b => b.kind === "alert").length, 95);
        assert.deepEqual(all.filter(b => b.kind === "row").map(b => b.row.id), lots.map(l => l.id));
    }
});

test("Une page sans résumé ne réserve aucun bloc d’alertes", () => {
    const pages = inventoryPages(prepare({ summary: false, lots: false }), measure);
    assert.equal(pages.length, 1);
    assert.deepEqual(pages[0].map(b => b.kind), ["intro", "heading", "row", "row", "heading", "row"]);
});

test("Nom du téléchargement avec date calendaire et nom de frigo sûr", () => {
    assert.equal(inventoryFilename(prepare()), "NestBoard_Inventaire_2026-03-29.pdf");
    const single = { ...stock[0], fridge_name: " / Congélateur : garage ? " };
    assert.equal(inventoryFilename(prepare({}, [single])), "NestBoard_Congélateur_garage_2026-03-29.pdf");
    assert.equal(inventoryFilename(prepare({}, [{ ...single, fridge_name: ".." }])), "NestBoard_Inventaire_2026-03-29.pdf");
});

test("Impression compacte : un deuxième frigo ne commence pas par une ligne isolée", () => {
    const lots = Array.from({ length: 28 }, (_, i) => lot(i + 1, null, i + 1));
    const data = prepare({ format: "compact", checks: true, summary: false }, [
        fridge(1, ...lots.slice(0, 24)), fridge(2, ...lots.slice(24)),
    ]);
    const pages = inventoryPages(data, measure);
    assert.equal(pages.length, 2);
    assert.equal(pages[0].filter(b => b.kind === "heading").length, 1);
    assert.deepEqual(pages[1][0].lines, ["Frigo 2"]);
    assert.equal(pages[1].filter(b => b.kind === "row").length, 4);
});

test("Une notification ne devient pas un inventaire complet au téléchargement", () => {
    const report = prepare({ fromNotification: true }, [fridge(1, stock[0].items[1])]);
    assert.equal(inventoryFilename(report), "NestBoard_Notification_Frigo_1_2026-03-29.pdf");
    assert.deepEqual(report.sections[0].rows.map(row => row.id), [2]);
    assert.deepEqual(report.alerts.map(alert => alert.id), [2]);
});

test("Les données du catalogue et les annotations privées ne sont pas transmises au PDF", () => {
    const item = { ...lot(12, "2026-03-29"), source: "source privée", author: "auteur privé" };
    const catalog = productCategories([{ id: 1, category_id: 8, comment: "note privée" },
        { id: 2, category_id: 9 }], [{ id: 8, name: "Frais" }, { id: 9, name: "catégorie privée" }]);
    const report = prepareInventory([fridge(1, item)], prepare().options, today, catalog);
    assert.equal(report.sections[0].rows[0].category, "Frais");
    assert.doesNotMatch(JSON.stringify(report), /privé/);
});

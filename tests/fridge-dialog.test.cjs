const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { createElement: h } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");

// Render local components without a browser session or API access.
function component(name, exportName = "default") {
    const source = fs.readFileSync(require.resolve(`../app/components/fridge_components/${name}.tsx`), "utf8");
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const output = {};
    const load = id => {
        if (id === "~/components/ErrorNotice") return require("./load-error-notice.cjs");
        if (id === "~/api/errors") return require("./load-errors.cjs");
        if (id === "~/api/apiClient") return {};
        if (id === "~/tools/catalogSearch") return require("./load-search.cjs");
        if (id === "~/tools/formater") return { capitalizeAllWords: x => x, capitalizeFirstLetter: x => x, formatDate: x => x };
        return require(id);
    };
    new Function("exports", "require", outputText)(output, load);
    return output[exportName];
}
const Dialog = component("FridgeDialog");
const fridges = [{ fridge_id: 1, fridge_name: "Cuisine", fridge_main: true, number_of_items: 1 }];
const item = { id: 1, product_name: "Lait", quantity: 1, tracking_mode: "unit", expiration_date: null };
test("Chaque fenêtre possède son propre titre accessible et une commande de fermeture", () => {
    const html = render(h("div", null, ...["Modifier le lot", "Ajouter un produit"].map(title =>
        h(Dialog, {title, dialog: {current: null}}, "Contenu"))));
    const ids = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, 2);
    for (const id of ids) assert.ok(html.includes(`<h2 id="${id}"`));
    assert.equal(html.match(/aria-label="Fermer"/g).length, 2);
});
for (const name of ["FormAddFridgeItem", "FormEditFridgeItem"]) {
    test(name + " relie les champs aux libellés, même sans échéance", () => {
        const html = render(h(component(name), {fridges, item}));
        const ids = [...html.matchAll(/for="([^"]+)"/g)].map(m => m[1]);
        assert.ok(ids.length >= 3);
        for (const id of ids) assert.ok(html.includes(`id="${id}"`));
        assert.match(html, /type="date"/);
    });
}
test("L’import vide affiche une explication sans validation possible", () => {
    const html = render(h(component("FormImportFromShoppingList"), {fridges, lists: []}));
    assert.match(html, /Aucun achat à ranger/);
    assert.doesNotMatch(html, /type="submit"/);
});

const controls = component("LotControls", "LotControls");
test("Chaque niveau visuel active un seul segment avec son libellé", () => {
    for (const [state, label] of [["full", "Neuf"], ["opened", "Entamé"], ["low", "Presque fini"]]) {
        const html = render(h(controls, {lot: {...item, tracking_mode:"visual", consumption_state:state}}));
        assert.equal(html.match(/aria-pressed="true"/g).length, 1);
        assert.ok(html.split('aria-pressed="true"')[1].split("</button>")[0].includes(label));
        assert.doesNotMatch(html, /<progress/);
    }
});
test("La jauge affiche le stock initial et signale les anciens lots", () => {
    const lot = {...item, quantity: 3, initial_quantity: 6, origin_recorded: true};
    const html = render(h(controls, {lot}));
    assert.match(html, /<progress[^>]*value="3"[^>]*max="6"/);
    assert.doesNotMatch(html, /premier relevé/);
    assert.match(render(h(controls, {lot:item})), /premier relevé/);
});

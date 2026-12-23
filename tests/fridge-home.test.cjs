const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const {createElement: h} = require("react");
const {renderToStaticMarkup} = require("react-dom/server");
const {MemoryRouter} = require("react-router");

const source = fs.readFileSync(require.resolve("../app/components/home_components/FridgeHomeCard.tsx"), "utf8");
const {outputText} = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX},
});
const components = {};
new Function("exports", "require", outputText)(components, id => id.startsWith("~/") ? {} : require(id));

function render(summary) {
    return renderToStaticMarkup(h(MemoryRouter, null, h(components.FridgeSummary, {summary})));
}

test("Accueil sans frigo ou sans produit", () => {
    assert.match(render({fridges:0, products:0}), /Créer un frigo/);
    assert.match(render({fridges:1, products:0}), /Ajouter un produit/);
});
test("Les raccourcis correspondent aux urgences et aux listes suggérées", () => {
    const html = render({fridges:2, products:5, soon:1, expired:0, pending_lists:2});
    assert.match(html, /À consommer vite/);
    assert.doesNotMatch(html, /Date dépassée/);
    assert.match(html, /2 listes à ranger/);
    assert.equal(html.match(/href="\/fridge_home"/g).length, 3);
});

test("Les alertes montrent les noms et limitent les longues listes", () => {
    const html = render({fridges:1, products:5, soon:4, expired:1, pending_lists:0,
        expired_names:["Lait"], soon_names:["Yaourt","Beurre","Crème","Jambon"]});
    assert.match(html, /Lait/);
    assert.match(html, /Yaourt, Beurre, Crème…/);
    assert.doesNotMatch(html, /Jambon/);
});

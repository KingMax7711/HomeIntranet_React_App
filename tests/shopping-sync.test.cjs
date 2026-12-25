const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

test("Une actualisation forcée après une lecture en cours récupère la nouvelle liste à version égale", async () => {
    const source = fs.readFileSync(require.resolve("../app/stores/shopping_list.ts"), "utf8");
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
    });
    const calls = [];
    const get = (_, options) => new Promise(resolve => calls.push({ options, resolve }));
    const mod = {};
    new Function("exports", "require", outputText)(mod, name => {
        if (name === "../api/apiClient") return { apiClient: { get } };
        if (name === "./auth") return {};
        return require(name);
    });
    const store = mod.useShoppingListStore;
    store.setState({ enabled: true, view: { id: 34, version: 3 }, etag: '"34-3"' });
    const pending = store.getState().ensureSync();
    const reload = store.getState().forceSync();
    assert.equal(calls[0].options.headers["If-None-Match"], '"34-3"');
    calls[0].resolve({ status: 304, headers: {} });
    await pending;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 2);
    assert.equal(calls[1].options.headers["If-None-Match"], undefined);
    calls[1].resolve({ status: 200, headers: { etag: '"35-3"' }, data: { id: 35, version: 3 } });
    assert.equal((await reload).id, 35);
    assert.equal(store.getState().etag, '"35-3"');

    const stale = store.getState().ensureSync();
    store.getState().clear();
    calls[2].resolve({ status: 200, headers: {}, data: { id: 35, version: 4 } });
    assert.equal(await stale, null);
    assert.equal(store.getState().view, null);
    assert.equal(store.getState().etag, null);
});

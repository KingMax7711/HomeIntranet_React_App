// Run with node --test tests/fridge-sync.test.cjs. No API or browser required.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../app/stores/fridge.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function setup() {
    const document = new EventTarget();
    const window = new EventTarget();
    const calls = [];
    const exports = {};
    let timer;
    function get(url, options) {
        return new Promise((resolve, reject) => calls.push({ options, resolve, reject }));
    }
    const dependencies = name => name === "~/api/apiClient" ? { apiClient: { get } } : require(name);
    new Function("exports", "require", "document", "window", "setTimeout", "clearTimeout", outputText)(
        exports, dependencies, document, window, (fn, delay) => timer = { fn, delay }, () => timer = null,
    );
    const sync = exports.createFridgeStore(1);
    const stop = sync.start();
    return { calls, document, window, timer: () => timer, stop, sync, state: sync.store.getState };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const snapshot = { status: 200, headers: { etag: '"a"' }, data: { house_id: 1, fridges: [], pending: [] } };

test("conditional polling, pause in background, resume and cleanup", async () => {
    const t = setup();
    t.calls[0].resolve(snapshot);
    await tick();
    assert.equal(t.timer().delay, 3000);
    t.timer().fn();
    assert.equal(t.calls[1].options.headers["If-None-Match"], '"a"');
    t.calls[1].resolve({ status: 304 });
    await tick();
    assert.equal(t.state().inventory, snapshot.data);
    t.document.hidden = true;
    t.document.dispatchEvent(new Event("visibilitychange"));
    assert.equal(t.timer(), null);
    t.document.hidden = false;
    t.document.dispatchEvent(new Event("visibilitychange"));
    assert.equal(t.calls.length, 3);
    t.stop();
    assert.ok(t.calls[2].options.signal.aborted);
    t.calls[2].resolve(snapshot);
    await tick();
    assert.equal(t.timer(), null);
});

test("writes during an older read queue a single fresh read", async () => {
    const t = setup();
    const pending = t.sync.refresh();
    t.sync.refresh();
    assert.equal(t.calls.length, 1);
    t.calls[0].resolve(snapshot);
    await tick();
    assert.equal(t.calls.length, 2);
    t.calls[1].resolve({ ...snapshot, data: { ...snapshot.data, pending: [{ id: 8 }] } });
    await pending;
    assert.equal(t.state().inventory.pending[0].id, 8);
    t.stop();
});

test("offline recovery and isolation after a house change", async () => {
    const t = setup();
    t.calls[0].resolve(snapshot);
    await tick();
    t.timer().fn();
    t.calls[1].reject(new Error("offline"));
    await tick();
    assert.equal(t.state().status, "recovering");
    assert.equal(t.state().inventory, snapshot.data);
    assert.equal(t.timer().delay, 15000);
    t.window.dispatchEvent(new Event("online"));
    t.calls[2].resolve({ status: 304 });
    await tick();
    assert.equal(t.state().status, "loaded");
    t.timer().fn();
    t.calls[3].resolve({ ...snapshot, data: { house_id: 2, fridges: [] } });
    await tick();
    assert.equal(t.state().inventory, null);
    t.stop();
});

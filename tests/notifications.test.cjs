const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../app/stores/notifications.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const tick = () => new Promise(resolve => setImmediate(resolve));

async function setup() {
    const document = new EventTarget();
    const window = new EventTarget();
    const navigator = { onLine: true };
    const calls = [];
    let timer;
    const apiClient = {};
    for (const method of ["get", "patch", "delete"]) {
        apiClient[method] = (url, ...args) => new Promise((resolve, reject) => {
            calls.push({ method, url, config: args.at(-1), resolve: data => resolve({ data }), reject });
        });
    }
    const exports = {};
    const deps = name => name === "~/api/apiClient" ? { apiClient } : require(name);
    new Function("exports", "require", "document", "window", "navigator", "setTimeout", "clearTimeout", outputText)(
        exports, deps, document, window, navigator, (fn, delay) => timer = { fn, delay }, () => timer = null,
    );
    const sync = exports.createNotificationStore();
    const stop = sync.start();
    await tick();
    return { sync, stop, calls, state: sync.store.getState, document, window, navigator, timer: () => timer };
}

test("single counter, pause, offline recovery and session cleanup", async () => {
    const t = await setup();
    t.sync.refresh();
    assert.equal(t.calls[0].url, "/notifications/unread-count");
    t.calls[0].resolve({ unread_count: 7 });
    await tick();
    assert.equal(t.calls.length, 1);
    assert.equal(t.timer().delay, 30000);
    t.document.hidden = true;
    t.document.dispatchEvent(new Event("visibilitychange"));
    assert.equal(t.timer(), null);
    t.navigator.onLine = false;
    t.document.hidden = false;
    t.document.dispatchEvent(new Event("visibilitychange"));
    assert.ok(t.state().error);
    assert.equal(t.state().unreadCount, 7);
    t.navigator.onLine = true;
    t.window.dispatchEvent(new Event("online"));
    await tick();
    t.stop();
    assert.ok(t.calls[1].config.signal.aborted);
    t.calls[1].resolve({ unread_count: 42 });
    t.window.dispatchEvent(new Event("online"));
    await tick();
    assert.equal(t.calls.length, 2);
    assert.equal(t.state().unreadCount, null);
    assert.equal(t.timer(), null);
});

test("preview and paginated history replace counter requests, stale results ignored", async () => {
    const t = await setup();
    const close = t.sync.preview();
    assert.equal(t.calls[1].config.params.limit, 4);
    t.calls[1].resolve({ unread_count: 2, items: [{ id: 8 }], has_more: true });
    await tick();
    t.calls[0].resolve({ unread_count: 9 });
    await tick();
    assert.equal(t.state().unreadCount, 2);
    assert.equal(t.state().preview.data.items[0].id, 8);
    close();
    const query = { limit: 30, offset: 30, unread_only: true };
    const leave = t.sync.history(query);
    assert.equal(t.calls[2].url, "/notifications");
    assert.deepEqual(t.calls[2].config.params, query);
    t.calls[2].resolve({ unread_count: 0, items: [], has_more: false });
    await tick();
    assert.equal(t.state().history.data.has_more, false);
    assert.equal(t.calls.length, 3);
    leave();
    t.stop();
});

test("writes prevent double submission and reload authoritative count", async () => {
    const t = await setup();
    const action = t.sync.markRead(3);
    assert.equal(await t.sync.markRead(3), false);
    assert.equal(t.calls[1].url, "/notifications/3/read");
    assert.equal(t.calls[1].method, "patch");
    t.calls[1].resolve();
    assert.equal(await action, true);
    await tick();
    t.calls[2].resolve({ unread_count: 1 });
    await tick();
    assert.equal(t.state().unreadCount, 1);
    const all = t.sync.markAllRead();
    assert.equal(t.calls[3].url, "/notifications/read-all");
    t.calls[3].reject();
    assert.equal(await all, false);
    assert.ok(t.state().actionError);
    await tick();
    const hide = t.sync.dismiss(7);
    assert.equal(t.calls[5].method, "delete");
    assert.equal(t.calls[5].url, "/notifications/7");
    t.stop();
    t.calls[5].resolve();
    assert.equal(await hide, false);
    assert.equal(t.state().pending, null);
});

test("temporary failure preserves count and backs off", async () => {
    const t = await setup();
    t.calls[0].resolve({ unread_count: 4 });
    await tick();
    t.timer().fn();
    await tick();
    t.calls[1].reject();
    await tick();
    assert.equal(t.state().unreadCount, 4);
    assert.equal(t.timer().delay, 60000);
    t.timer().fn();
    await tick();
    t.calls[2].resolve({ unread_count: 0 });
    await tick();
    assert.equal(t.state().error, null);
    assert.equal(t.timer().delay, 30000);
    t.stop();
});

test("mark unread refreshes the preview without a second counter request", async () => {
    const t = await setup();
    t.sync.preview();
    const update = t.sync.markUnread(8);
    assert.equal(t.calls[2].url, "/notifications/8/unread");
    assert.equal(t.calls[2].method, "patch");
    t.calls[2].resolve();
    assert.equal(await update, true);
    t.calls[3].resolve({ unread_count: 1, items: [{ id: 8, read_at: null }], has_more: false });
    await tick();
    assert.equal(t.state().unreadCount, 1);
    assert.equal(t.calls.length, 4);
    t.stop();
});

const targets = {};
const helpers = fs.readFileSync(require.resolve("../app/tools/notification-targets.ts"), "utf8");
new Function("exports", ts.transpileModule(helpers, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(targets);

test("only known destinations and positive integer IDs are accepted", () => {
    const link = (target, payload = {}) => targets.notificationDestination({ target, payload });
    assert.equal(link("https://example.invalid"), null);
    assert.equal(link("fridge.details", { item_ids: [1, 2] }), null);
    assert.equal(link("fridge.filtered", { item_ids: [1, -3] }), null);
    assert.equal(link("fridge.import", { shopping_list_id: "6" }), null);
    assert.equal(link("house.members").path, "/#membres");
    assert.equal(link("fridge.import", { shopping_list_id: 6 }).state.listId, 6);
    assert.deepEqual(link("fridge.details", { item_ids: [2] }).state, { lotIds: [2], details: true });
    assert.deepEqual(link("fridge.filtered", { item_ids: [3, 5, 3] }).state.lotIds, [3, 5]);
});

test("groups use local calendar days across a year boundary", () => {
    const rows = [0, -1, -2].map(day => ({ created_at: new Date(2026, 0, 1 + day, 23).toISOString() }));
    const groups = targets.groupNotifications(rows, new Date(2026, 0, 1, 23, 45));
    assert.deepEqual(groups.map(([label]) => label), ["Aujourd’hui", "Hier", "30 décembre 2025"]);
});

test("history filters survive a concurrent preview and out-of-order replies", async () => {
    const t = await setup();
    const query = { module: "shopping", unread_only: true, offset: 20, limit: 20 };
    const leave = t.sync.history(query);
    const close = t.sync.preview();
    assert.equal(t.calls[1].config.signal.aborted, true);
    assert.deepEqual(t.calls[3].config.params, query);
    t.calls[2].resolve({ unread_count: 21, items: [{ id: 8 }] });
    t.calls[3].resolve({ unread_count: 21, items: [{ id: 1 }] });
    await tick();
    close();
    t.calls[1].resolve({ unread_count: 4, items: [] });
    await tick();
    assert.equal(t.state().preview, null);
    assert.equal(t.state().history.data.items[0].id, 1);
    assert.equal(t.state().unreadCount, 21);
    leave();
    t.stop();
});

test("temporary alerts ignore old messages, re-reading and muted arrivals", async () => {
    const t = await setup();
    async function receive(id, unread, enabled) {
        t.calls.at(-1).resolve({
            unread_count: unread ? 1 : 0, latest_id: id,
            latest_unread_id: unread ? id : null, toast_enabled: enabled,
        });
        await tick();
    }
    await receive(10, true, true);
    assert.equal(t.state().toastId, null);
    t.timer().fn();
    await tick();
    await receive(11, true, true);
    assert.equal(t.state().toastId, 11);
    t.sync.closeToast();
    t.timer().fn();
    await tick();
    await receive(11, false, true);
    t.timer().fn();
    await tick();
    await receive(11, true, true);
    assert.equal(t.state().toastId, null);
    t.sync.preferencesChanged(false);
    await tick();
    await receive(12, true, false);
    assert.equal(t.state().toastId, null);
    assert.equal(t.state().unreadCount, 1);
    t.sync.preferencesChanged(true);
    await tick();
    await receive(12, true, true);
    assert.equal(t.state().toastId, null);
    t.stop();
});

test("no alert on login with empty history but the first new arrival is announced", async () => {
    const t = await setup();
    t.calls[0].resolve({ unread_count: 0, latest_id: null, latest_unread_id: null, toast_enabled: true });
    await tick();
    assert.equal(t.state().toastId, null);
    t.timer().fn();
    await tick();
    t.calls[1].resolve({ unread_count: 1, latest_id: 1, latest_unread_id: 1, toast_enabled: true });
    await tick();
    assert.equal(t.state().toastId, 1);
    t.stop();
    assert.equal(t.state().toastId, null);
});

test("Une annonce ouvre uniquement les notes internes et peut cibler une archive", () => {
    const link = version => targets.notificationDestination({ target: "release.notes", payload: { version } });
    assert.deepEqual(link([1, 2, 0]), { path: "/whats_new#version-1.2.0", state: null });
    for (const version of [undefined, "/login", [1, 2, "../"], [-1, 2, 0], [1, 2]]) {
        assert.equal(link(version).path, "/whats_new");
    }
});

test("shopping and empty stock events use internal destinations only", () => {
    const link = (target, id) => targets.notificationDestination({target, payload: {shopping_list_id: id}});
    assert.deepEqual(link("shopping.active", 4), {path: "/shopping_home", state: {shoppingId: 4}});
    assert.equal(link("shopping.history", 4).path, "/shopping_history/4");
    assert.equal(link("shopping.history", "../4"), null);
    assert.equal(link("shopping.active", 0), null);
    assert.equal(link("fridge.home").path, "/fridge_home");
});

test("access denial clears personal data while keeping the active filter for recovery", async () => {
    const t = await setup();
    const query = {limit: 20, offset: 0, unread_only: true};
    t.sync.history(query);
    t.calls.at(-1).resolve({items: [{id: 5}], unread_count: 1});
    await tick();
    assert.equal(t.state().history.data.items.length, 1);
    t.timer().fn();
    t.calls.at(-1).reject({response: {status: 403}});
    await tick();
    assert.equal(t.state().history.data, null);
    assert.equal(t.state().unreadCount, null);
    assert.deepEqual(t.state().history.query, query);
    t.sync.refresh();
    t.calls.at(-1).resolve({items: [], unread_count: 0});
    await tick();
    assert.deepEqual(t.state().history.data.items, []);
    t.stop();
});

test("rejected mutations clear stale preview before reloading", async () => {
    const t = await setup();
    t.sync.preview();
    t.calls.at(-1).resolve({items: [{id: 8}], unread_count: 1});
    await tick();
    const action = t.sync.markRead(8);
    t.calls.at(-1).reject({response: {status: 401}});
    assert.equal(await action, false);
    assert.equal(t.state().preview.data, null);
    assert.equal(t.state().unreadCount, null);
    t.stop();
});

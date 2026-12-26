const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../app/api/apiClient.tsx"), "utf8")
    .replace("import.meta.env.VITE_API_URL", "undefined");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
});

// Capture the interceptors without making network calls or loading application credentials.
function setup() {
    let reject, prepare, release;
    let key = "session1";
    let token = "old";
    const calls = { refresh: 0, logout: 0, sent: 0 };
    const wait = new Promise(resolve => { release = resolve; });
    const exports = {};
    const client = {
        interceptors: {
            request: { use(fn) { prepare = fn; } },
            response: { use(_, fn) { reject = fn; } },
        },
        async request(config) {
            calls.sent++;
            if (config.signal?.aborted) throw new Error("cancelled");
            if (config.failure) throw new Error("offline");
            return config.headers.Authorization;
        },
    };
    new Function("exports", "require", outputText)(exports, name =>
        name === "axios" ? { create: () => client, CanceledError: require("axios").CanceledError } : require(name));
    exports.setupApiInterceptors({
        sessionKey: () => key,
        getAccessToken: () => token,
        refreshAccessToken: async () => { calls.refresh++; await wait; token = "new"; return token; },
        onForcedLogout: () => { calls.logout++; },
    });
    function expired(config = {}) {
        return reject({ response: {status: 401}, config: prepare({headers: {}, ...config}) });
    }
    return { expired, release, calls, change: () => { key = "session2"; } };
}

test("closing the notification panel during renewal does not log the user out", async () => {
    const t = setup();
    const controller = new AbortController();
    const request = t.expired({ signal: controller.signal });
    controller.abort();
    t.release();
    await assert.rejects(request, require("axios").isCancel);
    assert.equal(t.calls.logout, 0);
    assert.equal(t.calls.sent, 0);
});

test("inbox and counter share a single renewal", async () => {
    const t = setup();
    const requests = [t.expired(), t.expired()];
    t.release();
    assert.deepEqual(await Promise.all(requests), ["Bearer new", "Bearer new"]);
    assert.equal(t.calls.refresh, 1);
});

test("a network error after renewal does not invalidate a valid session", async () => {
    const t = setup();
    t.release();
    await assert.rejects(t.expired({failure:true}));
    assert.equal(t.calls.logout, 0);
});

test("requests awaiting renewal never replay after a session change", async () => {
    const t = setup();
    const pending = t.expired();
    t.change();
    t.release();
    await assert.rejects(pending, require("axios").isCancel);
    assert.equal(t.calls.sent, 0);
    assert.equal(t.calls.logout, 0);
});

function sessionFixture() {
    const auth = fs.readFileSync(require.resolve("../app/stores/auth.ts"), "utf8");
    const result = ts.transpileModule(auth, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    let resolveMe;
    const me = new Promise(resolve => { resolveMe = resolve; });
    const exports = {};
    const apiClient = { get: () => me, post: async () => ({}) };
    new Function("exports", "require", "console", "setInterval", "clearInterval", result.outputText)(
        exports, name => name === "../api/apiClient" ? { apiClient, setupApiInterceptors() {} } : require(name),
        {info() {}, warn() {}, error() {}}, () => 1, () => {},
    );
    return { state: exports.useAuthStore.getState, resolveMe, apiClient };
}

test("a late profile response cannot sign a user back in after logout", async () => {
    const { state, resolveMe } = sessionFixture();
    state().setToken("first");
    const pending = state().ensureSession();
    await state().endSession();
    resolveMe({ data: { id: 1, house_id: 1 } });
    await pending.catch(() => {});
    assert.equal(state().user, null);
    assert.equal(state().status, "unauthenticated");
});

test("renewal from a previous login cannot overwrite a new account", async () => {
    const { state, apiClient } = sessionFixture();
    state().setToken("first");
    apiClient.post = async () => ({ data: { access_token: "stale" } });
    const pending = state().refreshAccess();
    state().setToken("second");
    await assert.rejects(pending);
    assert.equal(state().token, "second");
});

test("a new login loads its own profile while an older profile request is pending", async () => {
    const { state, resolveMe, apiClient } = sessionFixture();
    state().setToken("first");
    const previous = state().ensureSession();
    state().setToken("second");
    apiClient.get = async () => ({ data: { id: 2, house_id: 7 } });
    const current = state().ensureSession();
    resolveMe({ data: { id: 1, house_id: 1 } });
    await assert.rejects(previous);
    await current;
    assert.equal(state().user.id, 2);
    assert.equal(state().user.house_id, 7);
    assert.equal(state().status, "authenticated");
});

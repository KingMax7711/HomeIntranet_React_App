const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const axios = require("axios");

function compile(file) {
    const source = fs.readFileSync(require.resolve(file), "utf8")
        .replace("import.meta.env.VITE_API_URL", '"https://api.example.invalid"');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    return new Function("exports", "require", "console", "setInterval", "clearInterval", outputText);
}
const clientModule = compile("../app/api/apiClient.tsx");
const authModule = compile("../app/stores/auth.ts");
const profile = { id: 1, house_id: 7 };
const paths = ["/fridge_items_view/synchronize", "/shopping_list_view/shopping_list/synchronize",
    "/notifications/unread-count"];
const tick = () => new Promise(resolve => setImmediate(resolve));

// Keep the real Axios transforms, headers and interceptors. Only the transport is simulated.
function fixture(reply) {
    const client = {}, auth = {}, calls = [], logs = [];
    const record = (...args) => logs.push(args);
    const logger = { info: record, warn: record, error: record };
    clientModule(client, require, logger);
    const api = client.apiClient;
    api.defaults.adapter = async config => {
        calls.push(config);
        const [status, data] = await reply(config);
        const response = { status, config, data, headers: {}, statusText: "" };
        if (!config.validateStatus(status)) throw new axios.AxiosError("HTTP", "ERR_BAD_REQUEST", config, {}, response);
        return response;
    };
    authModule(auth, id => id === "../api/apiClient" ? client : require(id), logger, () => 1, () => {});
    const state = auth.useAuthStore.getState;
    state().setToken("first");
    state().setUser(profile);
    return { api, calls, state, logs };
}

test("Login, refresh et logout utilisent les cookies sans envoyer le jeton d’accès", async () => {
    const { api, calls, state } = fixture(() => [200, { access_token: "next" }]);
    await api.post("/auth/token", new URLSearchParams({ username: "test@example.invalid", password: "a+b" }),
        { skipAuth: true, skipAuthRefresh: true });
    await state().refreshAccess();
    await state().endSession();
    await tick();
    assert.deepEqual(calls.map(c => c.url), ["/auth/token", "/auth/refresh", "/auth/logout"]);
    assert.equal(calls[0].data, "username=test%40example.invalid&password=a%2Bb");
    assert.ok(calls.every(c => c.withCredentials && !c.headers.has("Authorization")));
});

test("Profil, frigo, courses et notifications partagent le renouvellement et conservent les ETags", async () => {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    const { api, calls, state } = fixture(async c => {
        if (c.url === "/auth/refresh") return pending;
        if (c.headers.get("Authorization") === "Bearer first") return [401];
        return c.url === "/users/me" ? [200, profile] : [304];
    });
    const requests = [state().ensureSession(), ...paths.map(url => api.get(url, {
        headers: { "If-None-Match": '"v1"' }, validateStatus: s => s === 304,
    }))];
    await tick();
    release([200, { access_token: "next" }]);
    await Promise.all(requests);
    assert.equal(calls.filter(c => c.url === "/auth/refresh").length, 1);
    for (const url of paths) {
        const sent = calls.filter(c => c.url === url);
        assert.equal(sent.length, 2);
        assert.equal(sent[1].headers.get("Authorization"), "Bearer next");
        assert.equal(sent[1].headers.get("If-None-Match"), '"v1"');
    }
    assert.equal(state().status, "authenticated");
});

test("Un second 401 arrête la boucle et déconnecte une seule fois", async () => {
    const { api, calls, state } = fixture(c => c.url === "/auth/refresh" ? [200, { access_token: "next" }] : [401]);
    await assert.rejects(api.get(paths[0]));
    await tick();
    assert.deepEqual(calls.map(c => c.url), [paths[0], "/auth/refresh", paths[0], "/auth/logout"]);
    assert.equal(state().status, "forced-logout");
});

test("Une réponse tardive de l’ancien foyer est écartée, même avec HTTP 200", async () => {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    const { api, state } = fixture(() => pending);
    const request = api.get(paths[1]);
    await tick();
    state().setUser({ ...profile, house_id: 8 });
    release([200, { id: 42 }]);
    await assert.rejects(request, axios.isCancel);
});

test("Un échec de renouvellement réseau ne journalise pas la configuration Axios", async () => {
    const { api, state, logs, calls } = fixture(c => c.url === "/auth/refresh" ? [503] : [401]);
    await assert.rejects(api.get(paths[2]));
    assert.equal(state().token, "first");
    assert.equal(calls.length, 2);
    assert.ok(logs.flat().every(item => !axios.isAxiosError(item)));
});

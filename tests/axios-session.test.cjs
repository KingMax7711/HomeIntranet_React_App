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
function fixture(reply, { fresh = false } = {}) {
    const client = {}, auth = {}, calls = [], logs = [];
    const record = (...args) => logs.push(args);
    const logger = { info: record, warn: record, error: record };
    clientModule(client, require, logger);
    const api = client.apiClient;
    api.defaults.adapter = async config => {
        // L’intercepteur modifie les en-têtes avant une reprise. Garder la valeur au départ.
        calls.push({ ...config, headers: new axios.AxiosHeaders(config.headers) });
        const [status, data] = await reply(config);
        const response = { status, config, data, headers: {}, statusText: "" };
        if (!config.validateStatus(status)) throw new axios.AxiosError("HTTP", "ERR_BAD_REQUEST", config, {}, response);
        return response;
    };
    // Horloge pilotée par les tests, sans attente réelle ni minuteur résiduel.
    const timers = new Map();
    let nextId = 0;
    function schedule(run, delay) {
        const id = ++nextId;
        timers.set(id, { run, delay });
        return id;
    }
    authModule(auth, id => id === "../api/apiClient" ? client : require(id), logger, schedule, id => timers.delete(id));
    const state = auth.useAuthStore.getState;
    if (!fresh) {
        state().setToken("first");
        state().setUser(profile);
    }
    return { api, calls, state, logs, timers, login: auth.initializeSessionFromToken };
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

test("La version suit les lectures du profil sans requête supplémentaire et disparaît à la déconnexion", async () => {
    let version = "1.1.3";
    const { state, calls } = fixture(() => [200, { ...profile, app_version: version }]);
    await state().ensureSession();
    assert.equal(state().user.app_version, "1.1.3");
    version = "1.2.0";
    await state().ensureSession();
    assert.equal(state().user.app_version, version);
    assert.deepEqual(calls.map(c => c.url), ["/users/me", "/users/me"]);
    state().clearSession();
    assert.equal(state().user, null);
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
    assert.ok(calls.filter(c => c.url === "/users/me" || c.url === "/auth/refresh").every(c => c.timeout === 10000));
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

test("Une erreur métier tardive reste silencieuse après un changement de maison", async () => {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    const { api, state } = fixture(() => pending);
    const request = api.get(paths[0]);
    await tick();
    state().setUser({ ...profile, house_id: 8 });
    release([409, { detail: "Ancienne maison" }]);
    await assert.rejects(request, axios.isCancel);
});

test("Une limitation ou une panne temporaire ne vaut pas une déconnexion", async () => {
    for (const status of [429, 503]) {
        let unavailable = true;
        const { state, calls } = fixture(() => unavailable ? [status] : [200, profile]);
        state()._setStatus("authenticated");
        await assert.rejects(state().ensureSession());
        assert.equal(state().status, "recovering");
        assert.equal(state().token, "first");
        assert.equal(state().error.code, "UNAVAILABLE");
        unavailable = false;
        await state().ensureSession();
        assert.equal(state().status, "authenticated");
        assert.equal(state().error, null);
        assert.equal(calls.length, 2);
    }
});

test("Une panne réseau ne remplace pas le profil et ne relance pas une écriture", async () => {
    const { state, api, calls } = fixture(() => { throw new axios.AxiosError("offline", "ERR_NETWORK"); });
    state()._setStatus("authenticated");
    await assert.rejects(api.post("/shopping_list_items/create", { quantity: 1 }));
    await assert.rejects(state().ensureSession());
    assert.equal(state().status, "recovering");
    assert.equal(state().user.id, profile.id);
    assert.equal(state().token, "first");
    assert.equal(state().error.code, "NETWORK");
    assert.deepEqual(calls.map(c => c.method), ["post", "get"]);
});

test("Un profil encore refusé après renouvellement ferme la session et efface les données", async () => {
    for (const status of [401, 403]) {
        const { state, calls } = fixture(c => {
            if (c.url === "/auth/refresh") return [200, { access_token: "next" }];
            if (c.url === "/auth/logout") return [200];
            return c.headers.get("Authorization") === "Bearer first" ? [401] : [status];
        });
        state()._setStatus("authenticated");
        await assert.rejects(state().ensureSession());
        await state().forceReconnect();
        await tick();
        assert.equal(state().status, "forced-logout");
        assert.equal(state().user, null);
        assert.equal(state().token, "");
        assert.deepEqual(calls.map(c => c.url), ["/users/me", "/auth/refresh", "/users/me", "/auth/logout"]);
    }
});

test("Un premier chargement interrompu ne donne pas accès à la maison", async () => {
    const { state } = fixture(() => [503]);
    state().setToken("new");
    await assert.rejects(state().ensureSession());
    assert.equal(state().status, "initializing");
    assert.equal(state().user, null);
    assert.equal(state().isAuthenticated(), false);
});

function deferred() {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    return { pending, release };
}

test("Après actualisation, 40 initialisations partagent un renouvellement, un profil et un minuteur", async () => {
    const { state, calls, timers } = fixture(c => c.url === "/auth/refresh"
        ? [200, { access_token: "restored" }] : [200, profile], { fresh: true });
    assert.equal(state().isAuthenticated(), false);
    const results = await Promise.all(Array.from({ length: 40 }, () => state().ensureSession()));
    assert.ok(results.every(me => me.id === profile.id));
    assert.deepEqual(calls.map(c => c.url), ["/auth/refresh", "/users/me"]);
    assert.ok(calls[0].withCredentials && !calls[0].headers.has("Authorization"));
    assert.equal(calls[1].headers.get("Authorization"), "Bearer restored");
    assert.equal(state().isAuthenticated(), true);
    assert.equal(state()._inFlight, null);
    assert.equal(timers.size, 1);
});

test("100 requêtes expirées dont 25 annulées, sans double envoi après renouvellement", async () => {
    const renewal = deferred();
    const { api, calls, state } = fixture(c => {
        if (c.url === "/auth/refresh") return renewal.pending;
        if (c.headers.get("Authorization") === "Bearer first") return [401];
        return [200, c.params.index];
    });
    const controllers = Array.from({ length: 100 }, () => new AbortController());
    const all = Promise.allSettled(controllers.map(({ signal }, index) =>
        api.get(paths[index % paths.length], { signal, params: { index } })));
    await tick();
    assert.equal(calls.length, 101);
    controllers.slice(0, 25).forEach(controller => controller.abort());
    renewal.release([200, { access_token: "renewed" }]);
    const results = await all;
    for (const [index, result] of results.entries()) {
        if (index < 25) {
            assert.equal(result.status, "rejected");
            assert.ok(axios.isCancel(result.reason));
        } else {
            assert.equal(result.status, "fulfilled");
            assert.equal(result.value.data, index);
        }
    }
    const retries = calls.filter(c => c.headers.get("Authorization") === "Bearer renewed");
    assert.equal(calls.filter(c => c.headers.get("Authorization") === "Bearer first").length, 100);
    assert.equal(retries.length, 75);
    assert.equal(new Set(retries.map(c => c.params.index)).size, 75);
    assert.equal(calls.filter(c => c.url === "/auth/refresh").length, 1);
    assert.equal(calls.length, 176);
    assert.equal(state().user.id, profile.id);
});

test("Un 401 tardif réutilise le jeton déjà renouvelé sans relancer le renouvellement", async () => {
    const slow = deferred();
    const { api, calls } = fixture(c => {
        if (c.url === "/auth/refresh") return [200, { access_token: "next" }];
        if (c.headers.get("Authorization") === "Bearer next") return [200];
        return c.url === paths[0] ? slow.pending : [401];
    });
    const first = api.get(paths[0]);
    await api.get(paths[1]);
    slow.release([401]);
    await first;
    assert.deepEqual(calls.map(c => c.url), [paths[0], paths[1], "/auth/refresh", paths[1], paths[0]]);
});

for (const [code, status] of [[401, "unauthenticated"], [403, "forced-logout"]]) {
    test("Refus " + code + " du renouvellement partagé, une seule déconnexion pour 32 requêtes", async () => {
        const renewal = deferred();
        const { api, state, calls, timers } = fixture(c => {
            if (c.url === "/auth/refresh") return renewal.pending;
            if (c.url === "/auth/logout") return [200];
            return [401];
        });
        state().startHeartbeat();
        const requests = Promise.allSettled([state().ensureSession(),
            ...Array.from({ length: 31 }, () => api.get(paths[0]))]);
        await tick();
        renewal.release([code]);
        assert.ok((await requests).every(r => r.status === "rejected"));
        await state().forceReconnect();
        await tick();
        assert.equal(state().status, status);
        assert.equal(state().token, "");
        assert.equal(state().user, null);
        assert.equal(timers.size, 0);
        assert.equal(calls.filter(c => c.url === "/auth/refresh").length, 1);
        assert.equal(calls.filter(c => c.url === "/auth/logout").length, 1);
        assert.equal(calls.length, 34);
    });
}

test("Une déconnexion pendant le renouvellement annule la reprise de l’écriture", async () => {
    const renewal = deferred();
    const { api, state, calls } = fixture(c => {
        if (c.url === "/auth/refresh") return renewal.pending;
        if (c.url === "/auth/logout") throw new axios.AxiosError("offline", "ERR_NETWORK");
        return [401];
    });
    const pending = api.post("/shopping_list_items/create", { quantity: 1 });
    await tick();
    await state().endSession();
    renewal.release([200, { access_token: "late" }]);
    await assert.rejects(pending, axios.isCancel);
    await state().forceReconnect();
    await tick();
    assert.deepEqual(calls.map(c => c.url), ["/shopping_list_items/create", "/auth/refresh", "/auth/logout"]);
    assert.equal(state().status, "unauthenticated");
    assert.equal(state().token, "");
    assert.equal(state().user, null);
});

test("Le refus tardif de l’ancien compte ne déconnecte pas le nouveau", async () => {
    const renewal = deferred();
    const next = { id: 2, house_id: 8 };
    const { api, state, calls, login } = fixture(c => {
        if (c.url === "/auth/refresh") return renewal.pending;
        if (c.url === "/users/me") return [200, next];
        return [401];
    });
    const pending = api.get(paths[0]);
    await tick();
    await login("second");
    renewal.release([403]);
    await assert.rejects(pending);
    await tick();
    assert.equal(state().isAuthenticated(), true);
    assert.deepEqual(state().user, next);
    assert.equal(state().token, "second");
    assert.deepEqual(calls.map(c => c.url), [paths[0], "/auth/refresh", "/users/me"]);
});

test("Le contrôle périodique récupère après une panne et s’arrête à la déconnexion", async () => {
    let offline = false;
    const { login, state, timers, calls } = fixture(() => offline ? [503] : [200, profile], { fresh: true });
    await login("first");
    const heartbeat = () => {
        assert.equal(timers.size, 1);
        return timers.get(state()._heartbeatId);
    };
    assert.equal(heartbeat().delay, 30000);
    offline = true;
    heartbeat().run();
    await tick();
    assert.equal(state().status, "recovering");
    assert.equal(heartbeat().delay, 15000);
    offline = false;
    heartbeat().run();
    await tick();
    assert.equal(state().status, "authenticated");
    assert.equal(heartbeat().delay, 30000);
    await state().endSession();
    await tick();
    assert.equal(timers.size, 0);
    assert.deepEqual(calls.map(c => c.url), ["/users/me", "/users/me", "/users/me", "/auth/logout"]);
});

test("Un 403 métier préserve la session, un 403 du profil l’arrête", async () => {
    const { state, api, calls } = fixture(c => c.url === "/auth/logout" ? [200] : [403]);
    state()._setStatus("authenticated");
    await assert.rejects(api.get(paths[1]));
    assert.equal(state().isAuthenticated(), true);
    await assert.rejects(state().ensureSession());
    await tick();
    assert.equal(state().status, "forced-logout");
    assert.equal(state().user, null);
    assert.deepEqual(calls.map(c => c.url), [paths[1], "/users/me", "/auth/logout"]);
});

test("Un renouvellement temporairement indisponible ne rejoue pas une écriture et permet de réessayer", async () => {
    for (const failure of [[429], [503], [200, {}]]) {
        let available = false;
        const { state, api, calls } = fixture(c => {
            if (c.url === "/auth/refresh") return available ? [200, { access_token: "next" }] : failure;
            if (c.headers.get("Authorization") === "Bearer first") return [401];
            return [200, profile];
        });
        state()._setStatus("authenticated");
        await assert.rejects(api.post("/shopping_list_items/create", { quantity: 1 }));
        assert.equal(state().token, "first");
        assert.equal(state().user.id, profile.id);
        available = true;
        await state().ensureSession();
        assert.equal(state().isAuthenticated(), true);
        assert.equal(state().token, "next");
        assert.deepEqual(calls.map(c => c.url), [
            "/shopping_list_items/create", "/auth/refresh", "/users/me", "/auth/refresh", "/users/me",
        ]);
    }
});

test("Au retour d’une mise en veille, le profil et les synchronisations se partagent la reprise", async () => {
    const renewal = deferred();
    let awake = false;
    const { state, api, login, calls, timers } = fixture(c => {
        if (c.url === "/auth/refresh") return renewal.pending;
        if (awake && c.headers.get("Authorization") === "Bearer first") return [401];
        return [200, profile];
    }, { fresh: true });
    await login("first");
    awake = true;
    timers.get(state()._heartbeatId).run();
    const requests = [state().forceReconnect(), ...paths.map(url => api.get(url))];
    await tick();
    renewal.release([200, { access_token: "new" }]);
    await Promise.all(requests);
    assert.equal(state().isAuthenticated(), true);
    assert.equal(calls.filter(c => c.url === "/auth/refresh").length, 1);
    assert.equal(calls.filter(c => c.url === "/users/me").length, 3);
    assert.equal(timers.size, 1);
    assert.equal(state()._inFlight, null);
});

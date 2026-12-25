const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync(require.resolve("../app/tools/push-permission.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function browser() {
    const window = {
        isSecureContext: true,
        PushManager: class {},
        Notification: { requestPermission: () => assert.fail("Aucune demande automatique") },
        matchMedia: () => ({ matches: false }),
    };
    const navigator = {
        userAgent: "Android",
        serviceWorker: { register: async () => ({ active: { state: "activated" } }) },
    };
    const api = {};
    vm.runInNewContext(outputText, { exports: api, window, navigator, setTimeout, clearTimeout });
    return { window, navigator, api };
}

test("Le push nécessite un contexte sécurisé et les API du navigateur", () => {
    const { window, navigator, api } = browser();
    assert.equal(api.pushSupport(), null);
    window.isSecureContext = false;
    assert.equal(api.pushSupport(), "insecure");
    window.isSecureContext = true;
    delete window.PushManager;
    assert.equal(api.pushSupport(), "unsupported");
    window.PushManager = class {};
    delete navigator.serviceWorker;
    assert.equal(api.pushSupport(), "unsupported");
});

test("Sur iOS et iPadOS, proposer le guide avant la demande native", () => {
    const { window, navigator, api } = browser();
    navigator.userAgent = "iPhone";
    assert.equal(api.pushSupport(), "install");
    navigator.standalone = true;
    assert.equal(api.pushSupport(), null);
    Object.assign(navigator, { userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 5, standalone: false });
    assert.equal(api.pushSupport(), "install");
    window.matchMedia = () => ({ matches: true });
    assert.equal(api.pushSupport(), null);
});

test("Enregistrement à la racine sans permission ni abonnement implicite", async () => {
    const { navigator, api } = browser();
    navigator.serviceWorker.register = async (url, options) => {
        assert.equal(url, "/sw.js");
        assert.equal(options.scope, "/");
        assert.equal(options.updateViaCache, "none");
        return { active: null };
    };
    navigator.serviceWorker.ready = Promise.resolve({});
    await api.prepareWorker();
    navigator.serviceWorker.register = async () => { throw new Error("offline"); };
    await assert.rejects(api.prepareWorker(), /offline/);
});

test("Le worker ne gère aucun fetch et ignore les destinations et données externes", async () => {
    const handlers = {};
    const calls = [];
    const self = {
        addEventListener(name, fn) { handlers[name] = fn; },
        registration: { showNotification: async (title, options) => calls.push(title, options.body) },
        clients: { openWindow: async url => calls.push(url) },
    };
    vm.runInNewContext(fs.readFileSync(require.resolve("../public/sw.js"), "utf8"), { self });
    assert.deepEqual(Object.keys(handlers).sort(), ["notificationclick", "push"]);
    const payload = { deliveryId: 37, type: "fridge.expiry", title: "Frigo", body: "Lait · demain" };
    for (const type of ["fridge.expiry", "notification"]) {
        handlers.push({ data: { json: () => ({ ...payload, type }) }, waitUntil() {} });
    }
    for (const deliveryId of [37, "https://example.invalid", -1]) {
        handlers.notificationclick({ notification: { data: { deliveryId }, close() {} }, waitUntil() {} });
    }
    assert.deepEqual(calls, ["Frigo", "Lait · demain", "NestBoard", "Nouvelle notification",
        "/notifications?push=37", "/notifications", "/notifications"]);
    calls.length = 0;
    const jobs = [];
    const event = {
        waitUntil: promise => jobs.push(promise),
        notification: { close: () => calls.push("closed"), data: { url: "https://example.invalid" } },
        data: { json: () => ({ body: "privé" }) },
    };
    handlers.push(event);
    handlers.notificationclick(event);
    await Promise.all(jobs);
    assert.equal(jobs.length, 2);
    assert.deepEqual(calls, ["NestBoard", "Nouvelle notification", "closed", "/notifications"]);
    calls.length = 0;
    handlers.push({ ...event, data: { json: () => ({ type: "test", body: "privé" }) } });
    handlers.notificationclick({ ...event, notification: {
        ...event.notification, data: { test: true, url: "https://example.invalid" },
    } });
    await Promise.all(jobs);
    assert.deepEqual(calls, ["NestBoard", "Test réussi ! Cet appareil reçoit les notifications NestBoard.",
        "closed", "/settings?section=notifications"]);
    calls.length = 0;
    for (const type of ["house.joined", "shopping.started", "fridge.expiry", "notification", "inconnu"]) {
        handlers.push({ ...event, data: { json: () => ({ type, body: "privé" }) } });
    }
    await Promise.all(jobs);
    assert.deepEqual(calls.filter((_, i) => i % 2), [
        "Un membre a rejoint ta maison.", "Les courses ont commencé.", "Le point sur ton frigo est prêt.",
        "Nouvelle notification", "Nouvelle notification",
    ]);
});

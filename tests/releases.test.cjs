const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(name, imports = {}) {
    const source = fs.readFileSync(require.resolve("../app/releases/" + name + ".ts"), "utf8");
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const mod = {};
    new Function("exports", "require", outputText)(mod, id => {
        if (/^\.\/\d+\.\d+\.\d+$/.test(id)) return load(id.slice(2));
        return imports[id] ?? require(id);
    });
    return mod;
}

const version = load("version");
const catalog = load("catalog", { "./version": version });
const { published, releaseNotes } = load("index", { "./catalog": catalog });
const { nextRelease } = load("next");
const { current: fridgeRelease, history: fridgeHistory } = releaseNotes("1.2.0");

test("La 1.2.0 déclenche sa propre visite et conserve les cinq versions précédentes", () => {
    assert.equal(fridgeRelease?.version, "1.2.0");
    assert.equal(catalog.announcement(fridgeRelease), "discovery");
    assert.deepEqual(fridgeHistory.map(item => item.version),
        ["1.1.3", "1.1.1", "1.1.0", "1.0.1", "1.0.0"]);
    assert.ok(fridgeRelease.changes.some(change => change.id === "leclerc-import"));
    assert.deepEqual(releaseNotes("1.2.0-rc.1"), { current: undefined, history: [] });
});

if (process.env.NESTBOARD_RELEASE !== undefined) {
    test("La version prévue pour le déploiement possède une fiche publiée", () => {
        const target = process.env.NESTBOARD_RELEASE;
        assert.ok(target && version.releaseKey(target) === target, "Numéro attendu au format X.Y.Z");
        const { current } = releaseNotes(target);
        assert.equal(current?.version, target, "Fiche absente du catalogue publié pour " + target);
        assert.notEqual(current, nextRelease);
    });
}
const sample = (version, importance = "major") => ({ version, importance, date: "2026-03-29" });
const examples = [sample("1.2.0"), sample("2.0.0"), sample("1.10.0"), sample("1.9.9")];

test("Le footer suit la version de session et ne consulte Vite que pour une ancienne API", () => {
    assert.equal(version.versionLabel(" 1.10.0 ", "1.2.0", false), "1.10.0");
    assert.equal(version.versionLabel(undefined, "1.2.0", false), "1.2.0");
    assert.equal(version.versionLabel(null, "1.2.0", false), null);
    assert.equal(version.versionLabel("Unknown", undefined, true), "dev");
    assert.equal(version.versionLabel(undefined, undefined, false), null);
    assert.equal(version.versionLabel("1.2.0-rc.3", undefined, false), "1.2.0-rc.3");
});

test("Dev, préversion et valeurs invalides ne peuvent pas déclencher une annonce", () => {
    for (const value of [undefined, null, "", 42, "dev", "1.10.0-rc.1", "1.10", "01.10.0",
        "1.10.0+build", "1.10.0 (prod)", "2.0.0\n1.2.0", "9007199254740992.0.0"]) {
        assert.deepEqual(catalog.selectReleases(examples, value), { current: undefined, history: [] });
    }
});

test("Une correspondance exacte est requise et un retour arrière masque les versions futures", () => {
    const before = structuredClone(examples);
    const result = catalog.selectReleases(examples, "v1.10.0");
    assert.equal(result.current.version, "1.10.0");
    assert.deepEqual(result.history.map(item => item.version), ["1.9.9", "1.2.0"]);
    const rollback = catalog.selectReleases(examples, "1.2.0");
    assert.equal(rollback.current.version, "1.2.0");
    assert.deepEqual(rollback.history, []);
    const unknown = catalog.selectReleases(examples, "1.3.0");
    assert.equal(unknown.current, undefined);
    assert.deepEqual(unknown.history.map(item => item.version), ["1.2.0"]);
    assert.deepEqual(examples, before);
});

test("Une mise à jour majeure propose le tour, une mineure un encart et un correctif reste discret", () => {
    assert.equal(catalog.announcement(sample("2.0.0")), "discovery");
    assert.equal(catalog.announcement(sample("1.3.0", "minor")), "banner");
    assert.equal(catalog.announcement(sample("1.3.1", "patch")), "none");
    assert.equal(catalog.announcement(undefined), "none");
});

test("Les archives du frontend suivent les tags stables et restent limitées à la version déployée", () => {
    const current = releaseNotes("v1.1.3");
    assert.equal(current.current.version, "1.1.3");
    assert.deepEqual(current.history.map(item => item.version), ["1.1.1", "1.1.0", "1.0.1", "1.0.0"]);
    const rollback = releaseNotes("1.1.2");
    assert.equal(rollback.current, undefined);
    assert.deepEqual(rollback.history, current.history);
    assert.deepEqual(releaseNotes("1.0.0").history, []);
});

test("Les versions publiées sont uniques, datées et séparées du brouillon", () => {
    assert.equal(new Set(published.map(r => r.version)).size, published.length);
    assert.ok(!published.includes(nextRelease));
    assert.deepEqual(published, [published[0], ...releaseNotes(published[0].version).history]);
    for (const entry of published) {
        assert.equal(version.releaseKey(entry.version), entry.version);
        assert.equal(new Date(entry.date + "T00:00:00Z").toISOString().slice(0, 10), entry.date);
        assert.equal(releaseNotes(entry.version).current, entry);
    }
    assert.equal(releaseNotes(undefined).current, undefined);
});

test("Tous les liens des notes restent internes et les étapes du tour ont des identifiants uniques", () => {
    const routes = fs.readFileSync(require.resolve("../app/routes.ts"), "utf8");
    for (const entry of [...published, nextRelease].filter(Boolean)) {
        assert.ok(entry.title.trim() && entry.summary.trim() && entry.changes.length);
        const ids = new Set();
        for (const change of entry.changes) {
            assert.match(change.id, /^[a-z0-9][a-z0-9-]{0,63}$/);
            assert.ok(!ids.has(change.id));
            ids.add(change.id);
            assert.ok(change.title.trim() && change.description.trim());
            assert.ok(Object.hasOwn(catalog.categories, change.category));
            if (change.action) {
                const path = catalog.destinations[change.action.destination];
                assert.match(path, /^\/(?:[a-z_]+(?:\/all)?|settings\?section=(?:notifications|installation))$/);
                const route = path.split("?")[0].slice(1).replace(/\/all$/, "/:id");
                assert.ok(routes.includes('"' + route + '"'));
            }
        }
        if (entry.importance === "major") assert.ok(entry.changes.some(c => c.discovery));
    }
});

const { discoverySteps, shoppingSample, swipeDirection } = load("discovery");

test("La découverte suit les étapes illustrées du catalogue, même si leur ordre change", () => {
    const steps = discoverySteps(fridgeRelease);
    assert.deepEqual(steps.map(step => step.discovery.demo), ["stock", "reminder", "export"]);
    assert.deepEqual(steps.map(step => step.id), ["shared-fridge", "push", "shopping-export"]);
    assert.equal(catalog.destinations[steps[1].action.destination], "/settings?section=notifications");
    assert.deepEqual(discoverySteps({ ...fridgeRelease, changes: [...fridgeRelease.changes].reverse() }),
        [...steps].reverse());
    assert.deepEqual(discoverySteps(undefined), []);
    for (const step of steps) {
        assert.ok(step.discovery.title.trim() && step.discovery.description.trim());
        assert.ok(fs.existsSync(require.resolve("../app/resources/releases/" + step.discovery.illustration + ".svg")));
    }
    assert.deepEqual(discoverySteps(releaseNotes("1.1.3").current), []);
});

test("Seul un geste horizontal marqué sur une illustration fait changer d’étape", () => {
    assert.equal(swipeDirection(-56, 1), 1);
    assert.equal(swipeDirection(90, -15), -1);
    assert.equal(swipeDirection(55, 0), 0);
    assert.equal(swipeDirection(-90, -91), 0);
    assert.equal(swipeDirection(80, 80), 0);
});

test("L’export de démonstration exclut l’article coché en mode restants", () => {
    assert.equal(shoppingSample(true), "☐ 2 × Bananes\n☐ 1 × Lait demi-écrémé");
    assert.equal(shoppingSample(false), shoppingSample(true) + "\n☑ 1 × Pain de mie");
});

const { createProgressSync, ProgressConflict, stepNumber } = load("progress");
const seen = { release_key: "preview", status: "seen", step_id: null, revision: 1 };

test("L’ouverture automatique garde la révision réservée sans marquer l’annonce comme lue", async () => {
    const initial = { ...seen, status: "paused" };
    const requests = [];
    const sync = createProgressSync(async change => {
        requests.push(change);
        return { ...initial, ...change, revision: 2 };
    }, () => {}, error => assert.equal(error, null), initial);
    await sync.save({ status: "paused", step_id: null });
    await sync.save({ status: "paused", step_id: "push" });
    assert.deepEqual(requests, [{ status: "paused", step_id: "push", revision: 1 }]);
});

test("La reprise suit un identifiant stable ou revient au sommaire si une étape disparaît", () => {
    const steps = discoverySteps(fridgeRelease);
    assert.equal(stepNumber(steps, "push"), 2);
    assert.equal(stepNumber([steps[1], steps[0]], "push"), 1);
    assert.equal(stepNumber(steps, "removed"), 0);
    assert.equal(stepNumber(steps, null), 0);
});

test("Une avancée rapide regroupe les étapes et conserve la fin du tour", async () => {
    const writes = [];
    let release;
    const sync = createProgressSync(async change => {
        if (change.status === "seen") return seen;
        writes.push(change);
        if (writes.length === 1) await new Promise(resolve => { release = resolve; });
        return { ...seen, ...change, revision: change.revision + 1 };
    }, () => {}, error => assert.equal(error, null));
    await sync.refresh();
    const first = sync.save({ status: "paused", step_id: "shared-fridge" });
    sync.save({ status: "paused", step_id: "push" });
    sync.save({ status: "completed" });
    release();
    await first;
    await sync.save({ status: "paused", step_id: null });
    assert.deepEqual(writes, [
        { status: "paused", step_id: "shared-fridge", revision: 1 },
        { status: "completed", revision: 2 },
    ]);
});

test("La nouvelle tentative reprend le dernier choix après une coupure", async () => {
    const requests = [];
    const errors = [];
    const sync = createProgressSync(async change => {
        requests.push(change);
        if (requests.length === 2) throw new Error("offline");
        return change.status === "seen" ? seen : { ...seen, ...change, revision: 2 };
    }, () => {}, error => errors.push(error));
    await sync.refresh();
    await sync.save({ status: "paused", step_id: "push" });
    assert.equal(errors.at(-1).message, "offline");
    await sync.refresh();
    assert.deepEqual(requests[2], requests[1]);
    assert.equal(errors.at(-1), null);
});

test("Une fin enregistrée depuis un autre appareil est reconnue même pendant la visite", async () => {
    const completed = { ...seen, status: "completed", revision: 3 };
    const restored = [];
    const sync = createProgressSync(async change => change.status === "seen" ? seen : completed,
        state => restored.push(state), error => assert.equal(error, null));
    await sync.refresh();
    await sync.save({ status: "paused", step_id: "push" });
    assert.deepEqual(restored, [seen, completed]);
});

test("Revenir sur l’onglet relit la progression sans acquitter de nouveau l’annonce", async () => {
    const calls = [];
    const sync = createProgressSync(async change => {
        calls.push(change.status);
        return seen;
    }, () => {}, error => assert.equal(error, null));
    await sync.refresh();
    await sync.refresh();
    assert.deepEqual(calls, ["seen", "read"]);
});

test("Terminer pendant une écriture en conflit conserve la validation explicite", async () => {
    const calls = [];
    const sync = createProgressSync(async change => {
        calls.push(change);
        if (change.status === "paused") throw new ProgressConflict();
        if (change.status === "read") return { ...seen, status: "paused", step_id: "push", revision: 3 };
        return { ...seen, status: "completed", revision: 4 };
    }, () => assert.fail("La validation est en attente"), error => assert.equal(error, null), seen);
    const first = sync.save({ status: "paused", step_id: "shared-fridge" });
    sync.save({ status: "completed" });
    await first;
    assert.deepEqual(calls, [
        { status: "paused", step_id: "shared-fridge", revision: 1 },
        { status: "read" },
        { status: "completed", revision: 3 },
    ]);
});

test("Une validation en conflit réessaie une seule fois puis attend la demande de l’utilisateur", async () => {
    let writes = 0;
    const errors = [];
    const sync = createProgressSync(async change => {
        if (change.status === "read") return { ...seen, status: "paused", revision: writes + 1 };
        if (++writes <= 2) throw new ProgressConflict();
        return { ...seen, status: "completed", revision: 4 };
    }, () => {}, error => errors.push(error), seen);
    await sync.save({ status: "completed" });
    assert.equal(writes, 2);
    assert.ok(errors.at(-1) instanceof ProgressConflict);
    await sync.refresh();
    assert.equal(writes, 3);
    assert.equal(errors.at(-1), null);
});

test("Une révision obsolète relit le choix de l’autre appareil sans le remplacer", async () => {
    const completed = { ...seen, status: "completed", revision: 3 };
    let current = seen;
    const restored = [];
    const sync = createProgressSync(async change => {
        if (change.status === "seen" || change.status === "read") return current;
        throw new ProgressConflict();
    }, state => restored.push(state), error => assert.equal(error, null));
    await sync.refresh();
    current = completed;
    await sync.save({ status: "paused", step_id: "push" });
    assert.deepEqual(restored, [seen, completed]);
});

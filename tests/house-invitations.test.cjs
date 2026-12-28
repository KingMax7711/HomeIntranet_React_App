const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const {createElement: h} = require("react");
const {renderToStaticMarkup} = require("react-dom/server");

function load(file, apiClient) {
    const source = fs.readFileSync(require.resolve(file), "utf8");
    const {outputText} = ts.transpileModule(source, {
        compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX},
    });
    const exports = {};
    new Function("exports", "require", outputText)(exports, id => id.startsWith("~/") ? {apiClient} : require(id));
    return exports;
}

const code = "Ab12Cd34X";
const invitation = {invitation_code: code, expires_at: "2030-01-02T18:00:00Z"};

test("Invitation envoyée uniquement dans le corps, sans modifier la casse", async () => {
    const calls = [];
    const api = load("../app/api/houseInvitations.ts", {
        post: async (...args) => { calls.push(args); return { data: invitation }; }
    });
    assert.ok(api.validInvitation(" " + code + "\n"));
    for (const bad of ["", "abc", code + "A", "Aé12Cd34X", "A/12Cd34X"]) {
        assert.equal(api.validInvitation(bad), false);
    }
    await api.joinHouse(" " + code + " ");
    assert.deepEqual(await api.generateInvitation(), invitation);
    assert.deepEqual(calls, [
        ["/houses/join", {invitation_code: code}],
        ["/houses/generate_invitation_code"],
    ]);
});

test("Un code sans échéance ne peut pas être partagé", async () => {
    const api = load("../app/api/houseInvitations.ts", {
        post: async () => ({data: {invitation_code: code}}),
    });
    await assert.rejects(api.generateInvitation(), /indisponible/);
});

test("L’invitation affiche le code, l’échéance et son usage unique", () => {
    const {InvitationPanel} = load("../app/components/home_components/HouseCard.tsx");
    const html = renderToStaticMarkup(h(InvitationPanel, {invitation}));
    assert.ok(html.includes(code));
    assert.ok(html.includes(invitation.expires_at));
    assert.match(html, /une seule fois/);
    assert.match(html, /Copier/);
});

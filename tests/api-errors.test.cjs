const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const { apiErrorMessage, apiFieldErrors } = require("./load-errors.cjs");

const error = (status, data) => new axios.AxiosError("private", "ERR_BAD_REQUEST", {}, {}, { status, data });
const message = (status, data) => apiErrorMessage(error(status, data), "Message local");

test("Les réponses métier et les anciens mots de passe restent distincts", () => {
    const text = "Choisis un autre mot de passe.";
    assert.equal(message(400, { code: "password_unchanged", message: text, detail: text }), text);
    assert.match(message(400, { detail: "Current password is incorrect" }), /actuel est incorrect/);
    assert.match(message(400, { detail: "New password must be different from current password" }), /différent/);
});

test("Validation des champs publics et repli pour une ancienne réponse FastAPI", () => {
    const detail = [
        { loc: ["body", "email"], msg: "E-mail obligatoire." },
        { loc: ["query", "password"], msg: "Autre erreur." },
        { loc: ["body", "__proto__"], msg: "Autre erreur." },
    ];
    const e = error(422, { code: "validation_error", message: detail[0].msg, detail });
    assert.deepEqual([...apiFieldErrors(e, ["email", "password"])], [["email", "E-mail obligatoire."]]);
    assert.equal(apiErrorMessage(e, "Erreur"), detail[0].msg);
    assert.equal(message(422, { detail: [{ msg: "secret", input: "secret" }] }), "Vérifie les informations saisies.");
});

test("Les pages du proxy et les détails techniques ne sont pas affichés", () => {
    for (const data of ["<html>private</html>", null, { detail: "SQL private" },
        { code: "private", message: "<html>private</html>", detail: "<html>private</html>" }]) {
        assert.equal(message(400, data), "Message local");
        assert.match(message(429, data), /Patiente/);
        assert.doesNotMatch(message(502, data), /private/);
    }
    assert.equal(apiErrorMessage(new Error("secret"), "Action impossible"), "Action impossible");
    assert.match(message(500, { code: "server_error", reference: "a".repeat(32) }), /Référence a{10}\./);
});

test("Une requête annulée ne déclenche aucune alerte", () => {
    const cancelled = new axios.CanceledError("Session modifiée");
    assert.equal(apiErrorMessage(cancelled, "Erreur"), "");
});

test("Le serveur inaccessible et le délai dépassé ne suggèrent pas de renvoyer à l’aveugle", () => {
    for (const code of ["ERR_NETWORK", "ETIMEDOUT", "ECONNABORTED"]) {
        assert.match(apiErrorMessage(new axios.AxiosError("secret", code), "Erreur"), /Vérifie le résultat/);
    }
});

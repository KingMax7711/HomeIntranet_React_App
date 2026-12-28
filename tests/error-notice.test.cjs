const test = require("node:test");
const assert = require("node:assert/strict");
const { createElement: h } = require("react");
const { renderToStaticMarkup: render } = require("react-dom/server");
const { ErrorNotice, FieldError } = require("./load-error-notice.cjs");

test("Une erreur annulée ne produit ni bandeau ni annonce", () => {
    for (const message of [null, undefined, ""]) {
        assert.equal(render(h(ErrorNotice, { message, onRetry() {} })), "");
    }
});

test("Une erreur de formulaire n’ajoute pas de bouton de renvoi", () => {
    const html = render(h(ErrorNotice, { message: "Vérifie <cette valeur>." }));
    assert.match(html, /role="alert"/);
    assert.match(html, /&lt;cette valeur&gt;/);
    assert.doesNotMatch(html, /button/);
});

test("Les contrôles de relecture et de fermeture ne soumettent pas le formulaire", () => {
    const html = render(h(ErrorNotice, {
        message: "Synchronisation interrompue.", polite: true, retrying: true, onRetry() {}, onDismiss() {},
    }));
    assert.match(html, /role="status"/);
    assert.match(html, /Réessayer/);
    assert.match(html, /disabled/);
    assert.equal(html.match(/type="button"/g).length, 2);
    assert.match(html, /aria-label="Fermer le message d’erreur"/);
});

test("Le champ conserve la cible de sa description avant et après validation", () => {
    for (const message of [undefined, "Adresse invalide."]) {
        const html = render(h(FieldError, { id: "email-error", message }));
        assert.match(html, /id="email-error"/);
        assert.match(html, /role="status"/);
        if (message) assert.ok(html.includes(message));
    }
});

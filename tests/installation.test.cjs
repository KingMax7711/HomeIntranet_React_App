const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const publicDir = path.resolve(__dirname, "../public");
const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, "manifest.webmanifest"), "utf8"));

test("Installation indépendante du domaine et de la session du foyer", () => {
    assert.equal(manifest.id, "/");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.name, "NestBoard");
});

test("Les icônes Android et Apple existent aux dimensions annoncées", () => {
    function checkPng(src, size) {
        const png = fs.readFileSync(path.join(publicDir, src));
        assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
        assert.equal(png.readUInt32BE(16), size);
        assert.equal(png.readUInt32BE(20), size);
    }
    for (const size of [192, 512]) {
        const icon = manifest.icons.find(i => i.sizes === size + "x" + size);
        assert.equal(icon.type, "image/png");
        assert.ok(icon.purpose.split(" ").includes("any"));
        checkPng(icon.src, size);
    }
    checkPng("nestboard-180.png", 180);
});

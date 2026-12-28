const ts = require("typescript");
const source = require("node:fs").readFileSync(require.resolve("../app/tools/catalogSearch.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
new Function("exports", outputText)(module.exports);

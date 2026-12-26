const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../app/api/errors.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
});
new Function("exports", "require", outputText)(module.exports, require);

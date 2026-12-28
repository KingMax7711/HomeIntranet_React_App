const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../app/components/ErrorNotice.tsx"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
});
new Function("exports", "require", outputText)(module.exports, require);

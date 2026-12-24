import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const TOOL_COMMENT = /^\s*(glsl\s*$|eslint-|@ts-|prettier-ignore|webpack|[#@]__PURE__|\/\s*<reference)/;

const noComments = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: { found: "No comments in src/. Put the reason in docs/notes/ instead." },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!TOOL_COMMENT.test(comment.value)) context.report({ loc: comment.loc, messageId: "found" });
        }
      },
    };
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { local: { rules: { "no-comments": noComments } } },
    rules: { "local/no-comments": "error" },
  },
  globalIgnores([
    "node_modules/**",
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;

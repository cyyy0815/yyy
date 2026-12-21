import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".app-runtime/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // 本地工具产物、下载的浏览器配置与打包材料不是项目源码
    ".tools/**",
    ".screenshots/**",
    "提交材料/**",
    "pptwork/**",
  ]),
]);

export default eslintConfig;

import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
	globalIgnores(["build/", "dist/", "NetscriptDefinitions.d.ts"]),
	js.configs.recommended,
	tseslint.configs.recommended,
	{
		languageOptions: {
			globals: {
				Blob: "readonly",
				setTimeout: "readonly",
				URL: "readonly",
				Worker: "readonly",
			},
		},
		rules: {
			"no-constant-condition": "off",
			"@typescript-eslint/no-unused-vars": "warn",
		},
	},
);

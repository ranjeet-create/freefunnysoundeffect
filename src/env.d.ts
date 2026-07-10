/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
	readonly ADMIN_PASSWORD: string;
	readonly ADMIN_SESSION_SECRET: string;
	readonly GITHUB_TOKEN: string;
	readonly GITHUB_REPO: string;
	readonly GITHUB_BRANCH: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}

import { createRequire } from "node:module";

const pkg = createRequire(import.meta.url)("../package.json") as { version: string };

/** Version reported to MCP clients and in the User-Agent, read from package.json so it cannot drift. */
export const VERSION: string = pkg.version;

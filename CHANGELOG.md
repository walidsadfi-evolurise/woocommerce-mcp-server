# Changelog

## 0.2.2 — 2026-12-02

- Published on npm as `@evolurise/woocommerce-mcp-server`: `npx -y @evolurise/woocommerce-mcp-server`. README install instructions and MCP client configuration updated accordingly; running from GitHub or Docker still works.

## 0.2.1 — 2026-11-30

- Proposals now live in `~/.woocommerce-mcp-server/proposals.json` by default instead of `.woo-proposals.json` in the working directory. The server started by an MCP client and the terminal where a human approves rarely share a working directory, so they could miss each other's file, or fail to write it. A `.woo-proposals.json` already present in the working directory keeps being used, and `WOO_PROPOSALS_FILE` still overrides everything.
- `proposals`, `approve` and `reject` no longer ask for the store credentials: they only read the proposals file.
- The server reports its real version to MCP clients and in the `User-Agent` (it was stuck at 0.1.0).
- `server.json`: dropped `registryBaseUrl`, which the MCP Registry rejects for OCI packages. 0.2.1 is the first version listed there.
- Runs straight from GitHub: `npx -y github:walidsadfi-evolurise/woocommerce-mcp-server` (the package now builds on `prepare`).
- Docker image built for `linux/amd64` and `linux/arm64`.
- `.env.example`: comments moved to their own lines, because `docker run --env-file` kept them as part of the values.
- README: install instructions corrected (the package is not on npm yet), tool counts updated.
- npm package renamed to `@evolurise/woocommerce-mcp-server` ahead of its first publication; the command stays `woocommerce-mcp-server`. The release workflow publishes through npm trusted publishing (OIDC) instead of a stored token (see `RELEASING.md`).

## 0.2.0 — 2026-11-13

- `list_coupons` read tool with `expired` / `exhausted` flags.
- `npm run check` script (typecheck + lint + tests), which the release workflow already called.
- Explicit `stdio` command (same as no command), so container runners can pick the transport.
- Prepared for the official MCP Registry as `io.github.walidsadfi-evolurise/woocommerce-mcp-server`: OCI image on ghcr.io, `server.json`, OIDC publish step in the release workflow. The registry rejected the 0.2.0 manifest; see 0.2.1.

## 0.1.0 — 2026-11-04

- 8 read tools: store_info, list_products, get_product, low_stock_products, list_orders, get_order, search_customers, sales_summary.
- Proposal gate for writes: propose_order_note / order_status / stock_update / price_update / refund, list_proposals, apply_proposal.
- Approvals from the CLI (`approve`, `reject`, `proposals`) or the admin HTTP endpoints with a separate token.
- PII redaction on by default; read-only by default.
- stdio and Streamable HTTP transports; Docker image.

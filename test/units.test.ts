import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { configFromEnv, defaultProposalsFile, proposalsFileFromEnv } from "../src/config.js";
import { ProposalStore } from "../src/proposals.js";
import { maskEmail, maskPhone, redact } from "../src/redact.js";
import { WooClient, WooError } from "../src/woo-client.js";
import { startMockWoo, type MockWoo } from "./mock-woo.js";

describe("redact", () => {
  it("masks emails, phones and names, drops street lines", () => {
    expect(maskEmail("marie.dupont@example.com")).toBe("m***@example.com");
    expect(maskEmail("garbage")).toBe("***");
    expect(maskPhone("+33 6 12 34 56 78")).toBe("***78");
    const out = redact({ billing: { email: "a@b.c", address_1: "x", city: "Lyon", first_name: "Marie" }, line_items: [{ name: "Cap" }] });
    expect(out).toEqual({ billing: { email: "a***@b.c", city: "Lyon", first_name: "M." }, line_items: [{ name: "Cap" }] });
  });
});

describe("config", () => {
  const env = { WOO_URL: "https://shop.test", WOO_CONSUMER_KEY: "ck", WOO_CONSUMER_SECRET: "cs" };
  it("defaults to read-only with PII masked", () => {
    const c = configFromEnv(env);
    expect(c.allowWrites).toBe(false);
    expect(c.redactPii).toBe(true);
    expect(configFromEnv({ ...env, WOO_ALLOW_WRITES: "true", WOO_REDACT_PII: "0" })).toMatchObject({ allowWrites: true, redactPii: false });
  });
  it("names the missing variables", () => {
    expect(() => configFromEnv({})).toThrow(/WOO_URL/);
  });
  it("refuses identical agent and admin tokens", () => {
    expect(() => configFromEnv({ ...env, MCP_HTTP_TOKEN: "same", MCP_ADMIN_TOKEN: "same" })).toThrow(/must differ/);
  });
});

describe("proposals file location", () => {
  it("defaults to a fixed place in the home directory, whatever the working directory", () => {
    const home = mkdtempSync(join(tmpdir(), "home-"));
    const cwd = mkdtempSync(join(tmpdir(), "cwd-"));
    expect(defaultProposalsFile(cwd, home)).toBe(join(home, ".woocommerce-mcp-server", "proposals.json"));
    expect(defaultProposalsFile("/", home)).toBe(join(home, ".woocommerce-mcp-server", "proposals.json"));
  });
  it("keeps using a .woo-proposals.json already present in the working directory", () => {
    const home = mkdtempSync(join(tmpdir(), "home-"));
    const cwd = mkdtempSync(join(tmpdir(), "cwd-"));
    writeFileSync(join(cwd, ".woo-proposals.json"), "[]");
    expect(defaultProposalsFile(cwd, home)).toBe(join(cwd, ".woo-proposals.json"));
  });
  it("lets WOO_PROPOSALS_FILE override the default", () => {
    expect(proposalsFileFromEnv({ WOO_PROPOSALS_FILE: "/data/p.json" })).toBe("/data/p.json");
    expect(configFromEnv({ WOO_URL: "https://shop.test", WOO_CONSUMER_KEY: "ck", WOO_CONSUMER_SECRET: "cs", WOO_PROPOSALS_FILE: "/data/p.json" }).proposalsFile).toBe("/data/p.json");
  });
});

describe("approver commands", () => {
  const cli = (args: string[], env: Record<string, string>) =>
    execFileSync(process.execPath, ["--import", "tsx", "src/cli.ts", ...args], { env: { PATH: process.env.PATH ?? "", ...env }, encoding: "utf8" });

  it("list, approve and reject without any store credentials", () => {
    const file = join(mkdtempSync(join(tmpdir(), "approver-")), "p.json");
    const p = new ProposalStore(file).create({ kind: "refund", summary: "Refund 19.00 on order #500", reason: "damaged", payload: {} });
    expect(cli(["proposals"], { WOO_PROPOSALS_FILE: file })).toContain("Refund 19.00 on order #500");
    expect(cli(["approve", p.id.slice(0, 8)], { WOO_PROPOSALS_FILE: file })).toContain("approved: Refund 19.00 on order #500");
    expect(new ProposalStore(file).get(p.id)?.status).toBe("approved");
  });
});

describe("ProposalStore", () => {
  const file = join(mkdtempSync(join(tmpdir(), "props-")), "p.json");
  it("persists across instances and resolves id prefixes", () => {
    const a = new ProposalStore(file);
    const p = a.create({ kind: "order_note", summary: "s", reason: "r", payload: {} });
    const b = new ProposalStore(file);
    expect(b.get(p.id.slice(0, 8))?.id).toBe(p.id);
    b.decide(p.id.slice(0, 8), "approved", "me");
    expect(a.get(p.id)?.status).toBe("approved");
    expect(() => a.decide(p.id, "rejected", "me")).toThrow(/already approved/);
    expect(() => a.decide("nope", "approved", "me")).toThrow(/Unknown/);
  });
  it("creates the missing parent directory on first write", () => {
    const nested = join(mkdtempSync(join(tmpdir(), "props-")), "not", "there", "yet", "p.json");
    const p = new ProposalStore(nested).create({ kind: "order_note", summary: "s", reason: "r", payload: {} });
    expect(new ProposalStore(nested).get(p.id)?.id).toBe(p.id);
  });
});

describe("WooClient", () => {
  let woo: MockWoo;
  beforeAll(async () => {
    woo = await startMockWoo({ requireAuth: true });
  });
  afterAll(() => woo.close());

  it("uses query-string auth over plain http and reads pagination headers", async () => {
    const c = new WooClient({ url: woo.url + "/", consumerKey: "ck", consumerSecret: "cs" });
    const page = await c.getPage("products", { per_page: 2 });
    expect(page.total).toBe(3);
    expect(page.totalPages).toBe(2);
    expect(woo.authSeen.query).toBe(true);
    expect(woo.authSeen.basic).toBe(false);
  });

  it("turns WooCommerce error payloads into WooError with code and status", async () => {
    const c = new WooClient({ url: woo.url, consumerKey: "ck", consumerSecret: "cs" });
    const err = await c.get("orders/1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WooError);
    expect((err as WooError).status).toBe(404);
    expect((err as WooError).code).toBe("woocommerce_rest_shop_order_invalid_id");
  });

  it("explains non-JSON responses and network failures", async () => {
    const c = new WooClient({ url: woo.url, consumerKey: "ck", consumerSecret: "cs" });
    await expect(c.get("broken")).rejects.toThrow(/Is this a WooCommerce site/);
    const dead = new WooClient({ url: "http://127.0.0.1:9", consumerKey: "ck", consumerSecret: "cs", timeoutMs: 2000 });
    await expect(dead.get("products")).rejects.toThrow(/Network error/);
  });

  it("sends Basic auth over https", async () => {
    let seen = "";
    const fetchImpl: typeof fetch = async (input, init) => {
      seen = String((init?.headers as Record<string, string>).authorization);
      return new Response("[]", { headers: { "content-type": "application/json" } });
    };
    const c = new WooClient({ url: "https://shop.test", consumerKey: "ck", consumerSecret: "cs", fetchImpl });
    await c.get("products");
    expect(seen).toBe("Basic " + Buffer.from("ck:cs").toString("base64"));
  });
});

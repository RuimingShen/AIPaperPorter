import { handler, rows } from "./stubs.ts";

function assert(value: unknown): asserts value {
  if (!value) throw new Error("Assertion failed");
}

async function run(key: string, status: number, data: unknown) {
  const env: Record<string, string> = {
    TWITTERAPI_IO_KEY: "legacy",
    PAPER_BLIPBIRD_KEY: key,
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "mock",
  };
  const { get } = Deno.env;
  const original = globalThis.fetch;
  const calls: Request[] = [];
  rows.length = 0;
  try {
    Deno.env.get = (name) => env[name];
    globalThis.fetch = (url, init) => {
      calls.push(new Request(url, init));
      return Promise.resolve(Response.json(data, { status }));
    };
    await import("../functions/fetch-papers/index.ts?" + crypto.randomUUID());
    const response = await handler(new Request("https://local.invalid", { method: "POST", body: "{}" }));
    assert(calls.length === 1);
    return { req: calls[0], body: await response.json() };
  } finally {
    globalThis.fetch = original;
    Deno.env.get = get;
  }
}

Deno.test("both entity spellings preserve allowlisted links and Top order", async () => {
  const tweets = [
    { expanded_url: "https://arxiv.org/abs/2501.00001" },
    { expandedUrl: "https://openreview.net/forum?id=2" },
    { expanded_url: "https://example.org/spam" },
  ].map((link, id) => ({ id: String(id), text: "Paper: AI", likeCount: 120, entities: { urls: [link] } }));
  const { req, body } = await run("separate", 200, { tweets, has_next_page: true });
  assert(new URL(req.url).origin === "https://api.blipbird.com");
  assert(req.headers.get("x-api-key") === "separate" && req.redirect === "error");
  assert(new URL(req.url).searchParams.get("queryType") === "Top");
  assert(body.success && rows.length === 2 && rows[0].paper_url === "https://arxiv.org/abs/2501.00001");
});

Deno.test("legacy shutdown does not expose the provider response", async () => {
  const { req, body } = await run("", 410, { message: "private detail" });
  assert(req.headers.get("x-api-key") === "legacy");
  assert(new URL(req.url).origin === "https://api.twitterapi.io");
  assert(!body.success && body.error.includes("410") && !body.error.includes("private detail"));
  assert(rows.length === 0);
});

Deno.test("an error envelope is not a successful empty search", async () => {
  const { body } = await run("separate", 200, { status: "error", tweets: [] });
  assert(!body.success && rows.length === 0);
});

Deno.test("a valid empty list is still a successful search", async () => {
  const { body } = await run("separate", 200, { tweets: [] });
  assert(body.success && body.meta.total === 0 && rows.length === 0);
});

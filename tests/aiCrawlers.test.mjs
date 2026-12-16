// tests/aiCrawlers.test.mjs
//
// The crawler policy exists in three places — config/ai-crawlers.json,
// public/robots.txt and the Cloudflare firewall rule generated from the
// config. These tests keep them in step, and above all make sure no block
// token can ever catch a search engine: Cloudflare's own category rule did
// exactly that to Googlebot in 2026-11.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  botToken,
  decisionFor,
  decisionTokens,
  findUnreviewed,
  blockListExpression,
  unverifiedBotExpression,
  unverifiedExceptions,
  BOT_WORDS,
  RULE_EXPRESSION_LIMIT,
  suggest,
  caughtByRule1,
  rightNow,
} from "../scripts/lib/aiCrawlers.mjs";

const decisions = JSON.parse(
  readFileSync(new URL("../config/ai-crawlers.json", import.meta.url), "utf8"),
);
const robots = readFileSync(
  new URL("../public/robots.txt", import.meta.url),
  "utf8",
);

// Real user agents of crawlers that must never be blocked.
const MUST_PASS = {
  "Googlebot Smartphone":
    "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.8010.52 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Googlebot Desktop":
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Googlebot Images": "Googlebot-Image/1.0",
  Bingbot:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36",
  Applebot:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
  DuckDuckBot: "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)",
  "Internet Archive":
    "Mozilla/5.0 (compatible; archive.org_bot +http://archive.org/details/archive.org_bot)",
  "Facebook link preview":
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  Twitterbot: "Twitterbot/1.0",
  Bravebot:
    "Mozilla/5.0 (compatible; Bravebot/1.0; +https://search.brave.com/help/brave-search-crawler)",
};

const blockTokens = Object.keys(decisions.block).map((t) => t.toLowerCase());

test("no block token matches a search engine, archive or link preview", () => {
  for (const [who, ua] of Object.entries(MUST_PASS)) {
    const hit = blockTokens.find((t) => ua.toLowerCase().includes(t));
    assert.equal(hit, undefined, `${who} would be blocked by "${hit}"`);
  }
});

test("each must-pass crawler is covered by an allow or ignore decision", () => {
  const tokens = decisionTokens(decisions);
  for (const [who, ua] of Object.entries(MUST_PASS)) {
    const d = decisionFor(ua, tokens);
    assert.ok(
      d && d.verdict !== "block",
      `${who} has no allow/ignore decision`,
    );
  }
});

test("no token is listed under two verdicts", () => {
  const seen = new Map();
  for (const { token, verdict } of decisionTokens(decisions)) {
    assert.ok(
      !seen.has(token),
      `"${token}" is both ${seen.get(token)} and ${verdict}`,
    );
    seen.set(token, verdict);
  }
});

test("every blockable token is disallowed in robots.txt", () => {
  const disallowed = new Set();
  let agents = [];
  let inAgents = false;
  for (const raw of robots.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^(user-agent|disallow|allow):\s*(.*)$/i);
    if (!m) continue;
    if (m[1].toLowerCase() === "user-agent") {
      if (!inAgents) agents = [];
      inAgents = true;
      agents.push(m[2].toLowerCase());
    } else {
      inAgents = false;
      if (m[1].toLowerCase() === "disallow" && m[2] === "/")
        agents.forEach((a) => disallowed.add(a));
    }
  }
  // robots.txt tokens cannot contain spaces ("Anchor Browser" is firewall-only).
  for (const t of blockTokens.filter((t) => !t.includes(" "))) {
    assert.ok(disallowed.has(t), `robots.txt does not disallow "${t}"`);
  }
  for (const t of Object.keys(decisions.allow)) {
    assert.ok(
      !disallowed.has(t.toLowerCase()),
      `robots.txt disallows allowed "${t}"`,
    );
  }
});

test("the firewall expression covers every block token and fits Cloudflare's limit", () => {
  const expr = blockListExpression(decisions);
  assert.ok(expr.length < 4096, `expression is ${expr.length} characters`);
  for (const t of blockTokens)
    assert.ok(expr.includes(`contains "${t}"`), `missing ${t}`);
});

test("botToken names bots the way a person would, and ignores browsers", () => {
  const cases = {
    "Mozilla/5.0 (compatible; FontScanBot/2.0; +https://fontscan.net/fontscanbot)":
      "FontScanBot",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot":
      "ChatGPT-User",
    "RecordedFuture Global Inventory Crawler": "RecordedFuture",
    "NetAPI/1.1 (+https://netapi.com/bot.html)": "NetAPI",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15":
      null,
  };
  for (const [ua, name] of Object.entries(cases))
    assert.equal(botToken(ua), name, ua);
});

test("findUnreviewed reports only undecided bots, merged, skipping tooling and browsers", () => {
  const row = (count, userAgent, verifiedBotCategory = "") => ({
    count,
    dimensions: { userAgent, verifiedBotCategory },
  });
  const rows = [
    row(100, MUST_PASS["Googlebot Smartphone"], "Search Engine Crawler"), // allowed
    row(20, "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)"), // blocked
    row(
      30,
      "Mozilla/5.0 (compatible; AhrefsBot/7.0)",
      "Search Engine Optimization",
    ), // tooling
    row(
      50,
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150.0 Safari/537.36",
    ), // browser
    row(7, "Mozilla/5.0 (compatible; NewAIBot/1.0; +https://example.ai/bot)"),
    row(3, "Mozilla/5.0 (compatible; NewAIBot/1.1; +https://example.ai/bot)"),
    row(4, "Mozilla/5.0 (compatible; PromoBot/1.0)"),
  ];
  const directory = [
    {
      slug: "promo",
      name: "PromoBot",
      operator: "Ads Inc",
      categories: ["ADVERTISING_AND_MARKETING"],
      userAgentPatterns: ["PromoBot"],
    },
  ];
  const out = findUnreviewed(rows, decisions, directory);
  assert.deepEqual(
    out.map((b) => [b.name, b.requests]),
    [["NewAIBot", 10]],
  );
});

test("report cells cannot be broken out of by a crafted user agent", async () => {
  const { mdCell, renderReport } =
    await import("../scripts/lib/aiCrawlers.mjs");
  assert.equal(mdCell("a|b"), "a\\|b");
  assert.equal(mdCell("a\\|b"), "a\\\\\\|b"); // backslash escaped before the pipe
  assert.equal(mdCell("x`y<z>\nw"), "xyz w");
  const report = renderReport(
    [
      {
        name: "Evil|Bot",
        operator: "",
        category: "unverified",
        requests: 1,
        userAgent: "x\\| injected | `code` <b>",
      },
    ],
    "2026-11-12",
    7,
  );
  const line = report.split("\n").find((l) => l.includes("injected"));
  // Seven columns → eight segments around the unescaped pipes.
  assert.equal(
    line.split(/(?<!\\)\|/).length,
    8,
    "the user-agent row keeps exactly its seven cells",
  );
});

// --- Rule "Block unverified bots" -----------------------------------------

/** What Cloudflare does with the rule, for a request with this user agent. */
function blockedByUnverifiedRule(
  ua,
  { verified, host = "abstractaltitudes.com", path = "/" },
) {
  const u = ua.toLowerCase();
  if (host !== "abstractaltitudes.com" || verified) return false;
  if (path === "/robots.txt" || path.startsWith("/.well-known/")) return false;
  if (!BOT_WORDS.some((w) => u.includes(w))) return false;
  return !unverifiedExceptions(decisions).some((t) =>
    u.includes(t.toLowerCase()),
  );
}

const VERIFIED = new Set(
  decisions.verifiedByCloudflare.map((t) => t.toLowerCase()),
);
const isVerifiedEngine = (ua) =>
  [...VERIFIED].some((t) => ua.toLowerCase().includes(t));

test("unverified-bot rule: real search engines, archives and previews get through", () => {
  for (const [who, ua] of Object.entries(MUST_PASS)) {
    // Cloudflare marks the big engines verified only from their own addresses.
    const verified = isVerifiedEngine(ua);
    assert.equal(
      blockedByUnverifiedRule(ua, { verified }),
      false,
      `${who} would be blocked`,
    );
  }
});

test("unverified-bot rule: fake Googlebot, new crawlers and scanners are blocked", () => {
  const fakes = [
    MUST_PASS["Googlebot Smartphone"], // right name, wrong origin
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "Mozilla/5.0 (compatible; DeepSeekBot/1.0; +https://www.deepseek.com/bot)",
    "SomeNewCrawler/0.1",
    "Mozilla/5.0 (compatible; FontScanBot/2.0)",
  ];
  for (const ua of fakes)
    assert.equal(blockedByUnverifiedRule(ua, { verified: false }), true, ua);
});

test("unverified-bot rule leaves browsers, robots.txt, certificates and media alone", () => {
  const browser =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
  assert.equal(blockedByUnverifiedRule(browser, { verified: false }), false);
  const crawler = "SomeNewCrawler/0.1";
  assert.equal(
    blockedByUnverifiedRule(crawler, { verified: false, path: "/robots.txt" }),
    false,
  );
  assert.equal(
    blockedByUnverifiedRule(crawler, {
      verified: false,
      path: "/.well-known/acme-challenge/x",
    }),
    false,
  );
  assert.equal(
    blockedByUnverifiedRule(crawler, {
      verified: false,
      host: "media.abstractaltitudes.com",
    }),
    false,
  );
});

test("the big search engines are never exceptions, so their names cannot be faked", () => {
  const exceptions = unverifiedExceptions(decisions).map((t) =>
    t.toLowerCase(),
  );
  for (const t of VERIFIED)
    assert.ok(!exceptions.includes(t), `${t} must not be an exception`);
  const allow = Object.keys(decisions.allow).map((t) => t.toLowerCase());
  for (const t of VERIFIED)
    assert.ok(allow.includes(t), `${t} is verified but not allowed`);
});

test("the unverified-bot expression is what the simulation assumes", () => {
  const expr = unverifiedBotExpression(decisions);
  assert.ok(expr.startsWith('(http.host eq "abstractaltitudes.com"'));
  assert.ok(!expr.includes("media."));
  assert.ok(expr.includes("not cf.client.bot"));
  assert.ok(expr.includes('http.request.uri.path ne "/robots.txt"'));
  assert.ok(
    expr.includes('not starts_with(http.request.uri.path, "/.well-known/")'),
  );
  for (const w of BOT_WORDS) assert.ok(expr.includes(`contains "${w}"`), w);
  for (const t of unverifiedExceptions(decisions))
    assert.ok(expr.includes(`contains "${t.toLowerCase()}"`), t);
  for (const t of VERIFIED)
    assert.ok(!expr.includes(`"${t}"`), `${t} leaked into the exceptions`);
  assert.ok(expr.length < 4096, `${expr.length} characters`);
  assert.equal(
    (expr.match(/\(/g) || []).length,
    (expr.match(/\)/g) || []).length,
    "parentheses balance",
  );
});

test("rule 2 stays well inside Cloudflare's expression limit", () => {
  const decisions = JSON.parse(readFileSync("config/ai-crawlers.json", "utf8"));
  const length = blockListExpression(decisions).length;
  // 90% of the limit: room for a few more before Cloudflare refuses to save.
  assert.ok(
    length < RULE_EXPRESSION_LIMIT * 0.9,
    `rule 2 is ${length} characters (limit ${RULE_EXPRESSION_LIMIT}) — move unverified entries from block to ignore`,
  );
});

test("suggestions: unverified unknowns are ignored, AI is blocked", () => {
  const bot = (name, userAgent, verified = false, category = "unverified") => ({
    name,
    userAgent,
    verified,
    category,
  });
  assert.match(
    suggest(bot("Kaupr", "Mozilla/5.0 (compatible; Kaupr/1.0; +https://kaupr.com/about/crawler)")),
    /^probably ignore/,
  );
  assert.match(
    suggest(
      bot("AgentTrustBot", "AgentTrustBot/1.0 (purpose=AI agent directory)"),
    ),
    /^probably block — calls itself AI/,
  );
  assert.match(
    suggest(bot("KeenableBot", "KeenableBot/1.0; +https://keenable.ai/bot")),
    /^probably block/,
  );
  assert.match(
    suggest(bot("SomeBot", "SomeBot/1.0", true, "AI_CRAWLER")),
    /^probably block/,
  );
  assert.match(
    suggest(bot("NewSearch", "NewSearch/1.0", true, "SEARCH_ENGINE_CRAWLER")),
    /^probably allow/,
  );
  // "maintain" contains "ai" — only a whole word or ".ai" counts.
  assert.match(
    suggest(bot("MaintainBot", "MaintainBot/1.0")),
    /^probably ignore/,
  );
});

test("right now: only unverified crawlers with a bot word are blocked by rule 1", () => {
  const bot = (userAgent, verified = false) => ({ name: "x", userAgent, verified, category: "unverified" });
  // Real user agents from the weekly checks.
  assert.equal(caughtByRule1(bot("Sogou web spider/4.0(+http://www.sogou.com/docs/help/webmasters.htm#07)")), true);
  assert.equal(caughtByRule1(bot("BigCrawl/0.1 (public website catalog)")), true);
  assert.equal(caughtByRule1(bot("bozzy-financeagent/1.0 (agent@bozzy.ai)")), false);
  assert.equal(caughtByRule1(bot("Mozilla/5.0 (compatible; Dataprovider.com)")), false);
  // Verified bots pass rule 1 whatever their name.
  assert.equal(caughtByRule1(bot("SomeBot/1.0", true)), false);

  assert.equal(rightNow(bot("ShopCheckBot/1.0")), "blocked (unverified)");
  assert.match(rightNow(bot("bozzy-financeagent/1.0 (agent@bozzy.ai)")), /^\*\*allowed\*\* \(no bot word/);
  assert.equal(rightNow(bot("SomeBot/1.0", true)), "**allowed** (verified)");

  const s = (ua) => suggest({ name: "x", userAgent: ua, verified: false, category: "unverified" });
  assert.match(s("bozzy-financeagent/1.0 (agent@bozzy.ai)"), /^block — calls itself AI or agent, and rule 1 does not catch it/);
  assert.match(s("Mozilla/5.0 (compatible; Somefetch/1.0)"), /^your call — rule 1 does not catch it/);
});

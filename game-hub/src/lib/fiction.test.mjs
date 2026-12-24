// Run with: npm test
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Next resolves extensionless imports and "server-only"; plain node needs a hand.
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (spec.startsWith(".") && !/\.\w+$/.test(spec)) {
      for (const tail of [".ts", "/index.ts"]) {
        const url = new URL(spec + tail, ctx.parentURL);
        if (existsSync(fileURLToPath(url))) return next(url.href, ctx);
      }
    }
    return next(spec, ctx);
  },
});

const F = await import("./fiction.ts");
const E = await import("./engine.ts");

const room = (fiction, extra = {}, players = 3) => {
  const members = Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: "", color: "#fff" }));
  const settings = E.sanitizeSettings({ topic: "fiction", fiction, ...extra }, E.DEFAULT_SETTINGS);
  const r = { code: "TEST", hostId: "p0", members, phase: "lobby", settings, pool: [], poolMeta: null, draft: null, results: null, error: null, chat: [] };
  E.beginDraft(r);
  return r;
};
const full = (r) => Object.values(r.draft.teams).every((t) => t.every(Boolean) && new Set(t.map((p) => p.itemId)).size === t.length);

test("every character row is complete and in range", () => {
  assert.equal(new Set(F.FIGHTERS.map((f) => f.id)).size, F.FIGHTERS.length, "duplicate character ids");
  for (const f of F.FIGHTERS) {
    const v = F.VERSE_BY_ID.get(f.verse);
    assert.ok(f.name && f.title, f.id);
    assert.equal(f.base.length, v.kind === "football" ? 12 : 8, `${f.id} base stats`);
    assert.equal(f.powers.length, v.powers.length, `${f.id} powers`);
    for (const n of [...f.base, ...f.powers]) assert.ok(Number.isInteger(n) && n >= 0 && n <= 100, `${f.id}: ${n}`);
  }
});

test("verse powers only exist in single-verse drafts, and Blue Lock never mixes", () => {
  const one = F.categories(F.sanitizeFiction({ verses: ["naruto"] })).map((c) => c.label);
  assert.ok(one.includes("Clan") && one.includes("Power / hax"));
  const two = F.categories(F.sanitizeFiction({ verses: ["naruto", "marvel"] })).map((c) => c.label);
  assert.deepEqual(two, ["Captain", "Strength", "Speed", "Durability", "IQ", "Battle IQ", "Power / hax", "Support 1", "Support 2"]);
  assert.deepEqual(F.sanitizeFiction({ verses: ["marvel", "bluelock"] }).verses, ["bluelock"]);
  assert.deepEqual(F.sanitizeFiction({ verses: ["made-up"], off: ["nope"] }).off, []);
});

test("having a verse's power is what scores in its category", () => {
  const score = (verse, name, label) => {
    const cat = F.allCategories([verse]).find((c) => c.label === label);
    return F.statOf(F.FIGHTERS.find((f) => f.verse === verse && f.name === name), cat.key, false);
  };
  assert.equal(score("bleach", "Ulquiorra Cifer", "Bankai"), 0);
  assert.ok(score("bleach", "Ulquiorra Cifer", "Resurrección") > 7000);
  assert.equal(score("demonslayer", "Doma", "Hashira"), 0);
  assert.ok(score("jjk", "Yuji Itadori", "Black Flash") > score("jjk", "Satoru Gojo", "Black Flash"));
  assert.equal(score("hxh", "Isaac Netero", "Specialization"), 0);
  assert.equal(score("onepiece", "Roronoa Zoro", "Devil Fruit"), 0);
  assert.ok(score("dc", "Batman", "Prep time") > 9000 && score("marvel", "Captain America", "Worthiness") > 9000);
});

test("every verse can fill a full table without repeats", () => {
  for (const v of F.VERSES) {
    const s = F.sanitizeFiction({ verses: [v.id] });
    assert.ok(F.fighterPool(s).length >= 8 * F.categories(s).length, `${v.id} has ${F.fighterPool(s).length}`);
  }
});

const pick = (verse, name) => F.FIGHTERS.find((f) => f.verse === verse && f.name === name);

test("scores run 0 to 9999 and never reorder the ratings behind them", () => {
  for (const f of F.FIGHTERS.filter((f) => f.verse !== "bluelock"))
    for (const scaled of [false, true]) {
      const v = F.statOf(f, "strength", scaled);
      assert.ok(Number.isInteger(v) && v >= 0 && v <= 9999, `${f.id} ${v}`);
    }
  assert.equal(F.statOf(pick("bleach", "Soul King"), "hax", false), 9999);
  const sorted = F.fighterPool(F.sanitizeFiction({ verses: ["dc"] })).sort((a, b) => a.base[1] - b.base[1]);
  for (let i = 1; i < sorted.length; i++) assert.ok(F.statOf(sorted[i], "strength", false) >= F.statOf(sorted[i - 1], "strength", false) || sorted[i].base[1] === sorted[i - 1].base[1]);
});

test("scaled mixes rank verses against each other, own-verse mixes don't", () => {
  const s = (verse, name, key) => F.statOf(pick(verse, name), key, true);
  const strongestHunter = Math.max(...F.FIGHTERS.filter((f) => f.verse === "hxh").map((f) => F.statOf(f, "strength", true)));
  assert.ok(s("dragonball", "Piccolo (Saiyan Saga)", "strength") > strongestHunter);
  const [renji, goku, phoenix] = [s("bleach", "Renji Abarai", "hax"), s("dragonball", "Son Goku", "hax"), s("marvel", "White Phoenix of the Crown", "hax")];
  assert.ok(renji > 1000 && renji < 1500 && goku > 6000 && goku < 7000 && phoenix > 9900, `${renji} ${goku} ${phoenix}`);
  const slot = { role: "strength" };
  const id = pick("hxh", "Meruem").id;
  assert.equal(F.slotValue(id, slot, F.sanitizeFiction({ verses: ["hxh", "dragonball"], mix: "own" })), 9999);
  assert.ok(F.slotValue(id, slot, F.sanitizeFiction({ verses: ["hxh", "dragonball"], mix: "scaled" })) < 700);
});

test("rerolls go from 0 to 15 and nothing else", () => {
  const n = (rerolls) => F.sanitizeFiction({ rerolls }).rerolls;
  assert.deepEqual([n(0), n(7), n(15), n(16), n(-1), n(2.5), n("x")], [0, 7, 15, 3, 3, 3, 3]);
});

test("every portrait belongs to a character", async () => {
  const { FACES } = await import("./data/fiction-faces.ts");
  for (const [id, url] of FACES) assert.ok(F.fighterById(id) && url.startsWith("https://"), id);
});

test("team ratings fold verse powers into power / hax", () => {
  const s = F.sanitizeFiction({ verses: ["naruto"] });
  const rows = F.teamStats(s);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.find((r) => r.key === "hax").keys, ["hax", ...F.VERSE_BY_ID.get("naruto").powers.map((_, i) => `p${i}`)]);
});

test("the two scoring rules can crown different winners", () => {
  const cell = (a, b) => ({ a: { value: a }, b: { value: b } });
  const rows = [cell(51, 50), cell(51, 50), cell(0, 100)].map((cells, i) => ({ key: `${i}`, label: `${i}`, cells, winners: [] }));
  assert.equal(F.settle(rows, ["a", "b"], "points", false).ranking[0], "a");
  assert.equal(F.settle(rows, ["a", "b"], "total", false).ranking[0], "b");
  assert.deepEqual(F.settle([rows[0], { ...rows[1], cells: cell(9, 9) }], ["a", "b"], "points", false).points, { a: 2, b: 1 });
  assert.deepEqual(F.settle([{ ...rows[0], cells: cell(0, 0) }], ["a", "b"], "points", false).points, { a: 0, b: 0 });
});

test("snake: dealt characters, limited rerolls, final placements", () => {
  const r = room({ verses: ["jojo"], rerolls: 1 });
  const d = r.draft;
  const first = d.order[0];
  const dealt = d.roll.itemId;
  assert.throws(() => E.snakePick(r, first, "jojo-kars-x", 0), /no longer on the table/);
  assert.throws(() => E.reroll(r, d.order[1]), /Not your turn/);
  E.reroll(r, first);
  assert.notEqual(d.roll.itemId, dealt);
  assert.throws(() => E.reroll(r, first), /No rerolls left/);
  E.snakePick(r, first, d.roll.itemId, 2);
  assert.ok(d.teams[first][2]);
  assert.throws(() => E.swapSlots(r, first, 2, 0), /final/);
  while (r.phase === "drafting") E.forceAdvance(r);
  assert.ok(full(r));
});

test("every verse, mode and a full table can finish a draft and be scored", () => {
  for (const v of F.VERSES)
    for (const mode of ["snake", "auction", "teams"]) {
      const r = room({ verses: [v.id], teamSize: 8, scoring: "points" }, { mode, maxPlayers: 8 }, 8);
      for (let i = 0; r.phase === "drafting"; i++) {
        assert.ok(i < 500, `${v.id} ${mode} never ends`);
        E.forceAdvance(r);
      }
      assert.ok(full(r), `${v.id} ${mode} left a hole or a repeat`);
      const res = F.fightResult(r, { by: "stats", rows: F.statRows(r) });
      assert.equal(res.ranking.length, 8);
      for (const row of res.fight.rows) {
        const values = Object.values(row.cells).map((c) => c.value);
        assert.ok(values.every(Number.isFinite) && row.winners.length > 0 === values.some((v) => v > 0));
      };
    }
});

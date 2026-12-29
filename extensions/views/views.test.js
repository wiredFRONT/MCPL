// Run: node --test extensions/views/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compose, load, ID } from "./lib/compose.js";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const registry = read("./registry.json");
const samples = read("./samples/samples.json");
const of = (kind) => registry.parts.filter((p) => p.kind === kind).map((p) => p.id);
const combos = of("layout").flatMap((l) => of("wording").flatMap((w) => of("actions").map((a) => [l, w, a])));

test("every registered id is canonical", () => registry.parts.forEach((p) => assert.match(p.id, ID)));

test("every combination renders every sample", async () => {
  assert.ok(combos.length >= 8 && samples.length >= 15);
  for (const ids of combos) {
    const parts = await load(ids);
    for (const { id, record } of samples) {
      const out = compose(parts, record);
      assert.deepEqual(out.parts, ids, id);
      assert.match(out.html, /data-mcpl-action="/, `${ids} ${id}: no control`);
      assert.ok(out.css.length > 100);
    }
  }
});

test("text from outside is shown as text, never as markup", async () => {
  const hostile = samples.find((s) => s.id.startsWith("hostile/")).record;
  for (const ids of combos) {
    const { html } = compose(await load(ids), hostile);
    assert.ok(!/<script|<img|<b>/i.test(html), ids.join(" "));
    assert.ok(html.includes("&lt;script&gt;"));
  }
});

test("plain wording never shows the schema error; detail wording does", async () => {
  const record = samples.find((s) => s.id === "firewall/rejected-schema-admin").record;
  const html = async (w) => compose(await load(["layout.card.v1", w, "actions.buttons.v1"]), record).html;
  assert.ok(!(await html("wording.plain.v1")).includes(record.technical.slice(0, 12)));
  assert.ok((await html("wording.detail.v1")).includes("Schema said"));
});

test("the countdown appears only for a reversible change with an undo and no served-page approval", async () => {
  const parts = await load(["layout.sheet.v1", "wording.plain.v1", "actions.review-window.v1"]);
  for (const { id, record } of samples) {
    const expected = record.outcome === "accepted" && record.consequence === "reversible" && record.undo && record.approval !== "served-page";
    assert.equal(compose(parts, record).html.includes("data-mcpl-countdown"), expected, id);
  }
  assert.ok(samples.some((s) => compose(parts, s.record).html.includes("data-mcpl-countdown")));
});

test("a denied or unavailable action offers no link into the application", async () => {
  const parts = await load(["layout.card.v1", "wording.detail.v1", "actions.buttons.v1"]);
  for (const { record } of samples.filter((s) => ["denied", "unavailable"].includes(s.record.outcome))) {
    assert.ok(!compose(parts, record).html.includes('data-mcpl-action="open"'));
  }
});

test("load refuses a non-canonical id, a missing kind and two of one kind", async () => {
  await assert.rejects(load(["layout.card", "wording.plain.v1", "actions.buttons.v1"]));
  await assert.rejects(load(["layout.card.v1", "wording.plain.v1"]));
  await assert.rejects(load(["layout.card.v1", "layout.sheet.v1", "wording.plain.v1", "actions.buttons.v1"]));
});

test("a staff record is marked on screen in every combination; a user record never is", async () => {
  const user = samples.find((s) => s.id === "app-config/accepted-plain-setting").record;
  for (const ids of combos) {
    const parts = await load(ids);
    const staff = compose(parts, { ...user, audience: "staff" });
    assert.equal(staff.audience, "staff");
    assert.ok(staff.html.includes("Staff only") && staff.html.includes('data-mcpl-audience="staff"'), ids.join(" "));
    const plain = compose(parts, user);
    assert.equal(plain.audience, "user");
    assert.ok(!plain.html.includes("mcpl-staff"));
  }
});

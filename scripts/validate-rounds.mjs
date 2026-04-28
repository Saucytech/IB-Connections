import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const roundsPath = join(process.cwd(), "src", "data", "rounds.json");
const rounds = JSON.parse(readFileSync(roundsPath, "utf8"));
const difficulties = ["Yellow", "Green", "Blue", "Purple"];

assert.ok(Array.isArray(rounds), "rounds must be an array");
assert.ok(rounds.length > 0, "at least one round is required");

for (const [roundIndex, round] of rounds.entries()) {
  const label = `round ${roundIndex + 1}`;
  assert.equal(typeof round.title, "string", `${label} title must be a string`);
  assert.ok(round.title.trim(), `${label} title is required`);
  assert.equal(typeof round.subtitle, "string", `${label} subtitle must be a string`);
  assert.ok(round.subtitle.trim(), `${label} subtitle is required`);
  assert.ok(Array.isArray(round.groups), `${label} groups must be an array`);
  assert.equal(round.groups.length, 4, `${label} must have exactly 4 groups`);

  const seenGroupTitles = new Set();
  const seenTerms = new Set();

  for (const difficulty of difficulties) {
    assert.equal(
      round.groups.filter((group) => group.difficulty === difficulty).length,
      1,
      `${label} must have one ${difficulty} group`,
    );
  }

  for (const [groupIndex, group] of round.groups.entries()) {
    const groupLabel = `${label}, group ${groupIndex + 1}`;
    assert.ok(difficulties.includes(group.difficulty), `${groupLabel} has invalid difficulty`);
    assert.equal(typeof group.title, "string", `${groupLabel} title must be a string`);
    assert.ok(group.title.trim(), `${groupLabel} title is required`);
    assert.ok(!seenGroupTitles.has(group.title), `${label} has duplicate group title: ${group.title}`);
    seenGroupTitles.add(group.title);

    assert.ok(Array.isArray(group.terms), `${groupLabel} terms must be an array`);
    assert.equal(group.terms.length, 4, `${groupLabel} must have exactly 4 terms`);
    assert.equal(typeof group.rationale, "string", `${groupLabel} rationale must be a string`);
    assert.ok(group.rationale.trim(), `${groupLabel} rationale is required`);

    for (const term of group.terms) {
      assert.equal(typeof term, "string", `${groupLabel} term must be a string`);
      assert.ok(term.trim(), `${groupLabel} term cannot be empty`);
      assert.ok(!seenTerms.has(term), `${label} has duplicate term: ${term}`);
      seenTerms.add(term);
    }

    const selectedTiles = group.terms.map((term) => ({ term, groupTitle: group.title }));
    assert.ok(
      selectedTiles.every((tile) => tile.groupTitle === group.title),
      `${groupLabel} should be solvable by selecting its 4 terms`,
    );
  }

  assert.equal(seenTerms.size, 16, `${label} must expose 16 unique term options`);
}

console.log(`Validated ${rounds.length} rounds, ${rounds.length * 4} groups, ${rounds.length * 16} terms.`);

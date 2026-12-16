import assert from "node:assert/strict";
import test from "node:test";
import { attackBonus } from "../src/pf2Data.js";

const character = {
  level: 1,
  abilities: { STR: 10, DEX: 12 },
  proficiency: { Weapon: "trained" },
  equipment: [],
};

test("melee attacks use Strength by default", () => {
  assert.equal(attackBonus(character, { type: "melee", otherBonus: 0 }), 3);
});

test("ranged attacks use Dexterity regardless of an ability override", () => {
  assert.equal(attackBonus(character, { type: "ranged", ability: "STR", otherBonus: 0 }), 4);
});

test("finesse weapons use Strength by default and allow Dexterity", () => {
  const weapon = {
    id: "finesse-weapon",
    category: "Weapon",
    equipped: true,
    importedFields: { Traits: "Finesse, Sweep", Type: "Melee" },
  };
  const data = { ...character, equipment: [weapon] };
  assert.equal(attackBonus(data, { weaponId: weapon.id, otherBonus: 0 }), 3);
  assert.equal(attackBonus(data, { weaponId: weapon.id, ability: "DEX", otherBonus: 0 }), 4);
});

test("attack modifiers include weapon bonuses and signed other modifiers", () => {
  const weapon = {
    id: "ranged-weapon",
    category: "Weapon",
    equipped: true,
    attackBonus: 1,
    attackBonusType: "item",
    importedFields: { Type: "Ranged" },
  };
  const data = { ...character, equipment: [weapon] };
  assert.equal(attackBonus(data, { weaponId: weapon.id, otherBonus: -2 }), 3);
});

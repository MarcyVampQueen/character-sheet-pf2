import assert from "node:assert/strict";
import test from "node:test";
import { abilityComponentFields, abilityResistance, calculateAbility } from "../src/abilityScaling.js";
import {
  armorClass,
  actionCost,
  attackBonus,
  attackBonuses,
  attackDamage,
  attackDamageResult,
  baseMaximumHP,
  calculatedAttackDamage,
  classDC,
  catalogDescription,
  catalogDetailFields,
  clampEffectMaximumHP,
  createDefaultPanels,
  DATA_GROUPS,
  defaultWidget,
  defenseBonus,
  equippedResistances,
  getGroup,
  GRID_COLUMNS,
  GRID_ROW_HEIGHT,
  initiativeBonus,
  linkedActionFeat,
  maximumHP,
  normalizeCharacter,
  orderedCardEntries,
  prepareActionFields,
  prepareAbilityFields,
  prepareAttackMapFields,
  prepareAttackDamageFields,
  prepareClassDCField,
  prepareDeityField,
  prepareEquipmentIds,
  prepareInitiativeFields,
  prepareResistanceFields,
  prepareSkills,
  readFieldValue,
  reorderCards,
  skillBonus,
  weaponDamage,
  withConditions,
} from "../src/pf2Data.js";

const character = {
  level: 1,
  abilities: { STR: 10, DEX: 12 },
  proficiency: { Weapon: "trained" },
  equipment: [],
};

test("impulses scale independently at character-level intervals and resistance stays linked", () => {
  const definition = { mode: "impulse", base: 1, duration: "1 minute", components: [
    { id: "healing", label: "Healing", kind: "value", base: "1d8", interval: "2", increment: "1d8", changes: [] },
    { id: "fire", label: "fire", kind: "resistance", base: "2", interval: "2", increment: "1", changes: [] },
  ] };
  const impulse = { id: "balm", name: "Balm", catalogId: "feat" };
  const effect = { id: "effect", name: "Balm: fire", active: true, abilitySource: { collection: "impulses", abilityId: "balm", componentId: "fire" } };
  const data = { level: 5, impulses: [impulse], effects: [effect], abilityCatalog: [{ id: "feat", ability: definition }] };
  assert.deepEqual(calculateAbility(data, impulse).components.map((item) => item.value), ["3d8", "4"]);
  assert.equal(abilityResistance(data, effect).value, "4");
  assert.equal(equippedResistances({ ...data, level: 7 })[0].value, "5");
  assert.deepEqual(equippedResistances({ ...data, effects: [{ ...effect, active: false }] }), []);
  assert.match(abilityResistance({ ...data, impulses: [] }, effect).error, /unavailable/);
  const override = { ...impulse, scalingOverride: { ...definition, components: [{ ...definition.components[1], base: "10" }] } };
  assert.equal(calculateAbility(data, override).components[0].value, "12");
  assert.match(abilityResistance({ ...data, abilityCatalog: [{ id: "feat" }] }, effect).error, /Configure/);
  const column = { scalingOverride: { mode: "impulse", base: 1, components: [
    { id: "initial", label: "Initial", kind: "value", base: "1d6", interval: "3", increment: "1d6", changes: [] },
    { id: "terrain", label: "Terrain", kind: "value", base: "1", interval: "3", increment: "2", changes: [] },
  ] } };
  assert.deepEqual(calculateAbility({ level: 7 }, column).components.map((item) => item.value), ["3d6", "5"]);
});

test("ability fields migrate once and scaled entries can be selected independently", () => {
  const data = { dashboardPanels: [{ widgets: [
    { source: "spells", fields: ["name"] }, { source: "impulses", fields: ["name"] }, { source: "health", fields: ["current"] },
  ] }] };
  const prepared = prepareAbilityFields(data);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[0].fields,
    ["name", "abilityActionCost", "abilityDuration", "abilityLevel", "abilityValues"]);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[1].fields, prepared.dashboardPanels[0].widgets[0].fields);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[2].fields, ["current"]);
  const customized = { ...prepared, dashboardPanels: [{ widgets: [{ source: "spells", fields: ["name"] }] }] };
  assert.equal(prepareAbilityFields(customized), customized);
  const components = abilityComponentFields({ impulses: [{
    id: "balm", name: "Balm", scalingOverride: { components: [{ id: "heal", label: "Healing" }, { id: "fire", label: "Fire" }] },
  }] }, "impulses");
  assert.deepEqual(components.map((entry) => entry.id), ["abilityValue:balm:heal", "abilityValue:balm:fire"]);
  assert.deepEqual(components.map((entry) => entry.valueLabel), ["Healing", "Fire"]);
});

test("spell ranks and fixed changes combine with repeating increases without guessing", () => {
  const component = { id: "damage", label: "Damage", kind: "value", base: "1d6", interval: "1", increment: "1d6",
    changes: [{ id: "fixed", at: "4", value: "5d6" }] };
  const spell = { castRank: 5, scalingOverride: { mode: "spell", base: 1, components: [component] } };
  assert.equal(calculateAbility({ level: 1 }, spell).components[0].value, "6d6");
  assert.match(calculateAbility({}, { ...spell, castRank: 0 }).error, /rank/);
  assert.equal(calculateAbility({ level: 7 }, { ...spell, scalingOverride: { ...spell.scalingOverride, mode: "cantrip" } }).level, 4);
  assert.equal(calculateAbility({ level: 8 }, { ...spell, scalingOverride: { ...spell.scalingOverride, mode: "focus" } }).level, 4);
  const bad = { ...spell, scalingOverride: { ...spell.scalingOverride, components: [{ ...component, increment: "1d8" }] } };
  assert.match(calculateAbility({}, bad).components[0].error, /Incompatible/);
});

test("deity appears in new and existing identity panels without overwriting customization", () => {
  const identity = getGroup("identity");
  const deity = identity.fields.find((field) => field.id === "deity");
  assert.equal(readFieldValue(identity, deity, { deity: "Desna" }), "Desna");
  assert.ok(defaultWidget("identity").fields.includes("deity"));
  assert.ok(createDefaultPanels().find((panel) => panel.id === "basic").widgets[0].fields.includes("deity"));
  const data = { dashboardPanels: [{ widgets: [{ source: "identity", fields: ["name"] }] }] };
  const prepared = prepareDeityField(data);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[0].fields, ["name", "deity"]);
  assert.deepEqual(data.dashboardPanels[0].widgets[0].fields, ["name"]);
  const customized = { ...prepared, dashboardPanels: [{ widgets: [{ source: "identity", fields: ["name"] }] }] };
  assert.equal(prepareDeityField(customized), customized);
});

test("class DC uses Constitution and Class DC proficiency and appears once in identity panels", () => {
  const identity = getGroup("identity");
  const field = identity.fields.find((entry) => entry.id === "classDC");
  const data = {
    level: 5,
    abilities: { CON: 14 },
    proficiency: { ClassDC: "expert" },
  };
  assert.equal(classDC(data), 21);
  assert.equal(classDC({ ...data, proficiency: { ClassDC: "untrained" } }), 12);
  assert.equal(readFieldValue(identity, field, data), 21);
  assert.ok(defaultWidget("identity").fields.includes("classDC"));

  const customized = {
    dashboardPanels: [{
      widgets: [
        { source: "identity", fields: ["name"] },
        { source: "health", fields: ["current"] },
      ],
    }],
  };
  const prepared = prepareClassDCField(customized);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[0].fields, ["name", "classDC"]);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[1].fields, ["current"]);
  assert.deepEqual(customized.dashboardPanels[0].widgets[0].fields, ["name"]);
  assert.equal(prepareClassDCField(prepared), prepared);
});

test("health lists each resistance from equipped equipment and tracks equipment changes", () => {
  const armor = { name: "Armor", equipped: true, resistances: [
    { id: "physical", type: "bludgeoning", value: 3 },
    { id: "energy", type: "fire (except magical)", value: 2 },
  ] };
  const shield = { name: "Shield", equipped: false, resistances: [{ id: "shield", type: "bludgeoning", value: 5 }] };
  const data = { ...character, equipment: [armor, shield] };
  assert.deepEqual(equippedResistances(data), [
    { id: "physical", type: "bludgeoning", value: 3, source: "Armor" },
    { id: "energy", type: "fire (except magical)", value: 2, source: "Armor" },
  ]);
  assert.deepEqual(equippedResistances({ ...data, equipment: [{ ...armor, equipped: false }, { ...shield, equipped: true }] }),
    [{ id: "shield", type: "bludgeoning", value: 5, source: "Shield" }]);
  assert.deepEqual(equippedResistances({ equipment: [{ equipped: true }] }), []);
  assert.equal(armor.resistances[0].source, undefined);
});

test("resistance fields are added once to existing health and equipment views", () => {
  const data = { dashboardPanels: [{ widgets: [
    { source: "health", fields: ["current"] },
    { source: "equipment", fields: ["name"] },
    { source: "skills", fields: ["name"] },
  ] }] };
  const prepared = prepareResistanceFields(data);
  assert.deepEqual(prepared.dashboardPanels[0].widgets.map((widget) => widget.fields),
    [["current", "resistances"], ["name", "resistances"], ["name"]]);
  assert.deepEqual(data.dashboardPanels[0].widgets[0].fields, ["current"]);
  const customized = { ...prepared, dashboardPanels: [{ widgets: [{ source: "health", fields: ["current"] }] }] };
  assert.equal(prepareResistanceFields(customized), customized);
  assert.ok(defaultWidget("health").fields.includes("resistances"));
  assert.ok(defaultWidget("equipment").fields.includes("resistances"));
});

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

test("attacks can use Intelligence regardless of type or finesse", () => {
  const data = { ...character, abilities: { STR: 10, DEX: 12, INT: 18 } };
  const abilityField = getGroup("attacks").fields.find((field) => field.id === "ability");
  for (const type of ["melee", "ranged"]) {
    const attack = { type, ability: "INT", finesse: "no", otherBonus: 0 };
    assert.ok(abilityField.options(data, attack).some((option) => option.value === "INT"));
    assert.equal(attackBonus(data, attack), 7);
    assert.deepEqual(attackBonuses({ ...data, conditions: ["Stupefied 2"] }, { ...attack, agile: "yes" }), [5, 1, -3]);
  }
  assert.equal(attackBonus(data, { type: "melee", ability: "DEX", finesse: "no", otherBonus: 0 }), 3);
  assert.equal(attackBonus(data, { type: "ranged", otherBonus: 0 }), 4);
});

test("attacks can use Constitution regardless of type or finesse", () => {
  const data = { ...character, abilities: { STR: 10, DEX: 12, CON: 18, INT: 10 } };
  const abilityField = getGroup("attacks").fields.find((field) => field.id === "ability");
  for (const type of ["melee", "ranged"]) {
    const attack = { type, ability: "CON", finesse: "no", otherBonus: 0 };
    assert.ok(abilityField.options(data, attack).some((option) => option.value === "CON"));
    assert.equal(attackBonus(data, attack), 7);
    assert.deepEqual(attackBonuses({ ...data, conditions: ["Drained 2", "Stupefied 3"] }, { ...attack, agile: "yes" }), [5, 1, -3]);
  }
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

test("multiple attack penalties use linked agile traits and manual overrides", () => {
  const weapon = {
    id: "agile-weapon", category: "Weapon", equipped: true, attackBonus: 1,
    importedFields: { Traits: "Finesse, aGiLe, Sweep" },
  };
  const data = { ...character, conditions: ["Frightened 1"], equipment: [weapon] };
  const attack = { weaponId: weapon.id, type: "melee", otherBonus: 2 };
  assert.deepEqual(attackBonuses(data, attack), [5, 1, -3]);
  assert.deepEqual(attackBonuses(data, { ...attack, agile: "no" }), [5, 0, -5]);
  assert.deepEqual(attackBonuses(data, { ...attack, weaponId: "", agile: "yes" }), [4, 0, -4]);
  assert.deepEqual(attackBonuses(data, { ...attack, weaponId: "" }), [4, -1, -6]);
  assert.deepEqual(attackBonuses({ ...data, equipment: [{ ...weapon, equipped: false }] }, attack), [4, 0, -4]);
  assert.deepEqual(attackBonuses(data, { attackBonus: 8, agile: "yes" }), [7, 3, -1]);
  assert.deepEqual(attackBonuses({ ...data, equipment: [{ ...weapon, importedFields: { Traits: "NotAgile" } }] }, attack), [5, 0, -5]);
});

test("existing attack panels gain MAP fields once while retaining customization", () => {
  const data = {
    dashboardPanels: [{ widgets: [
      { source: "attacks", fields: ["name", "bonus"], collapsedFields: ["name", "bonus"] },
      { source: "attacks", fields: ["name"] },
      { source: "actions", fields: ["name", "bonus"] },
    ] }],
  };
  const prepared = prepareAttackMapFields(data);
  const [attack, custom, action] = prepared.dashboardPanels[0].widgets;
  assert.deepEqual(attack.fields, ["name", "bonus", "agile", "bonus2", "bonus3"]);
  assert.deepEqual(attack.collapsedFields, ["name", "bonus", "bonus2", "bonus3"]);
  assert.deepEqual(custom.fields, ["name"]);
  assert.deepEqual(action.fields, ["name", "bonus"]);
  const edited = { ...prepared, dashboardPanels: [{ widgets: [{ ...attack, fields: ["name", "bonus"] }] }] };
  assert.equal(prepareAttackMapFields(edited), edited);
  assert.deepEqual(data.dashboardPanels[0].widgets[0].fields, ["name", "bonus"]);
  assert.ok(getGroup("attacks").defaultFields.includes("bonus2"));
  assert.ok(getGroup("attacks").defaultFields.includes("bonus3"));
});

test("attacks inherit linked weapon damage without changing manual overrides", () => {
  const data = {
    ...character,
    equipment: [
      { id: "whip", category: "Weapon", equipped: true, importedFields: { Damage: "1d4 S" } },
      { id: "axe", category: "Weapon", equipped: false, damage: "1d8 S" },
    ],
  };
  assert.equal(attackDamage(data, { weaponId: "whip", damage: "" }), "1d4 S");
  assert.equal(attackDamage(data, { weaponId: "axe", damage: "" }), "1d8 S");
  assert.equal(attackDamage(data, { weaponId: "axe", damage: "2d6" }), "2d6");
  assert.equal(attackDamage(data, { weaponId: "missing", damage: "" }), "");
  const changed = { ...data, equipment: [{ ...data.equipment[0], damage: "2d4 S" }] };
  assert.equal(attackDamage(changed, { weaponId: "whip", damage: "" }), "2d4 S");
  assert.equal(weaponDamage(changed, { weaponId: "whip" }), "2d4 S");
});

test("calculated weapon damage follows attack type and weapon traits", () => {
  const data = {
    ...character,
    abilities: { STR: 16 },
    equipment: [
      { id: "thrown", category: "Weapon", importedFields: { Traits: "Thrown 20 feet", Damage: "1d6 P" } },
      { id: "bow", category: "Weapon", importedFields: { Traits: "Propulsive", Damage: "1d8 P" } },
      { id: "crossbow", category: "Weapon", importedFields: { Damage: "1d8 P" } },
    ],
  };
  assert.equal(calculatedAttackDamage(data, { damage: "1d6", damageRule: "weapon", type: "melee" }), "1d6 +3 (Strength)");
  assert.equal(calculatedAttackDamage(data, { weaponId: "thrown", damageRule: "weapon", type: "ranged" }), "1d6 P +3 (Strength)");
  assert.equal(calculatedAttackDamage(data, { weaponId: "bow", damageRule: "weapon", type: "ranged" }), "1d8 P +1 (Strength, propulsive)");
  assert.equal(calculatedAttackDamage({ ...data, abilities: { STR: 8 } }, { weaponId: "bow", damageRule: "weapon", type: "ranged" }), "1d8 P -1 (Strength, propulsive)");
  assert.equal(calculatedAttackDamage(data, { weaponId: "crossbow", damageRule: "weapon", type: "ranged" }), "1d8 P");
  assert.equal(calculatedAttackDamage({ ...data, conditions: ["Enfeebled 1"] }, { weaponId: "thrown", damageRule: "weapon", type: "ranged" }), "1d6 P +3 (Strength) -1 (Enfeebled status)");
  assert.equal(calculatedAttackDamage({ ...data, conditions: ["Enfeebled 1"] }, { weaponId: "crossbow", damageRule: "weapon", type: "ranged" }), "1d8 P");
  assert.equal(calculatedAttackDamage(data, { damage: "1d6" }), "");
  assert.equal(calculatedAttackDamage(data, { damageRule: "weapon" }), "Enter base damage");
  const boosted = { ...data, effects: [{ active: true, modifiers: [{ target: "weapon-damage:thrown", value: 8 }] }] };
  assert.equal(calculatedAttackDamage(boosted, { weaponId: "thrown", damageRule: "weapon", type: "ranged" }), "1d8 P +3 (Strength)");
  boosted.effects.push({ active: true, modifiers: [{ target: "weapon-damage:thrown", value: 10 }] });
  assert.match(calculatedAttackDamage(boosted, { weaponId: "thrown", damageRule: "weapon", type: "ranged" }), /Conflicting active damage dice/);
});

test("Elemental Blast damage uses attack type and selected action count", () => {
  const data = { ...character, abilities: { STR: 14, CON: 18 }, conditions: ["Enfeebled 1", "Frightened 2"] };
  const blast = { damage: "1d8 fire", damageRule: "elemental-blast" };
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "melee" }), "1d8 fire +2 (Strength) -1 (Enfeebled status)");
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "melee", blastActions: "2" }), "1d8 fire +2 (Strength) -1 (Enfeebled status) +4 (Constitution status)");
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "ranged" }), "1d8 fire");
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "ranged", blastActions: "2" }), "1d8 fire +4 (Constitution status)");
  assert.equal(calculatedAttackDamage({ ...data, abilities: { STR: 14, CON: 8 } }, { ...blast, type: "ranged", blastActions: "2" }), "1d8 fire +0 (Constitution status)");
});

test("Elemental Blast displays modifiers without base damage", () => {
  const data = { ...character, abilities: { STR: 14, CON: 18 } };
  const blast = { damageRule: "elemental-blast", damage: "" };
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "melee" }), "+2 (Strength)");
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "melee", blastActions: "2" }), "+2 (Strength) +4 (Constitution status)");
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "ranged" }), "+0 (no attribute modifier)");
  assert.equal(calculatedAttackDamage(data, { ...blast, type: "ranged", blastActions: "2" }), "+4 (Constitution status)");
  assert.equal(calculatedAttackDamage({ ...data, abilities: { STR: 8, CON: 16 }, conditions: ["Enfeebled 1"] }, { ...blast, type: "melee", blastActions: "2" }), "-1 (Strength) -1 (Enfeebled status) +3 (Constitution status)");
});

test("existing attack panels gain damage calculation fields once without changing attacks", () => {
  const data = {
    attacks: [{ damage: "1d6+3" }],
    dashboardPanels: [{ widgets: [
      { source: "attacks", fields: ["name", "damage"] },
      { source: "attacks", fields: ["name"] },
      { source: "equipment", fields: ["damage"] },
    ] }],
  };
  const prepared = prepareAttackDamageFields(data);
  assert.deepEqual(prepared.dashboardPanels[0].widgets.map((widget) => widget.fields), [
    ["name", "damage", "damageRule", "blastActions", "calculatedDamage"], ["name"], ["damage"],
  ]);
  assert.deepEqual(prepared.attacks, data.attacks);
  assert.equal(calculatedAttackDamage(prepared, prepared.attacks[0]), "");
  const customized = { ...prepared, dashboardPanels: [{ widgets: [{ source: "attacks", fields: ["damage"] }] }] };
  assert.equal(prepareAttackDamageFields(customized), customized);
});

test("active weapon damage die effects change only the selected weapon's base die", () => {
  const data = {
    equipment: [
      { id: "sword", category: "Weapon", importedFields: { Damage: "2d6+1d4 fire S" } },
      { id: "axe", category: "Weapon", damage: "1d8 S" },
    ],
    effects: [{ active: true, modifiers: [{ target: "weapon-damage:sword", value: 8 }] }],
  };
  assert.equal(attackDamage(data, { weaponId: "sword" }), "2d8+1d4 fire S");
  assert.equal(attackDamage(data, { weaponId: "sword", damage: "3d6 P" }), "3d8 P");
  assert.equal(attackDamage(data, { weaponId: "axe" }), "1d8 S");
  assert.equal(attackDamage(data, { damage: "1d6" }), "1d6");
  assert.equal(attackDamage({ ...data, effects: [{ ...data.effects[0], active: false }] }, { weaponId: "sword" }), "2d6+1d4 fire S");
  assert.equal(data.equipment[0].importedFields.Damage, "2d6+1d4 fire S");
  assert.match(attackDamageResult(data, { weaponId: "sword", damage: "special" }).warning, /Cannot change/);
});

test("conflicting active weapon die effects warn and leave damage unchanged", () => {
  const data = {
    equipment: [{ id: "sword", category: "Weapon", damage: "1d6" }],
    effects: [
      { active: true, modifiers: [{ target: "weapon-damage:sword", value: 8 }] },
      { active: true, modifiers: [{ target: "weapon-damage:sword", value: 10 }] },
    ],
  };
  assert.deepEqual(attackDamageResult(data, { weaponId: "sword" }), {
    damage: "1d6", warning: "Conflicting active damage dice; damage is unchanged.",
  });
  data.effects[1].modifiers[0].value = 8;
  assert.equal(attackDamage(data, { weaponId: "sword" }), "1d8");
  data.effects[1].modifiers[0].value = "";
  assert.equal(attackDamage(data, { weaponId: "sword" }), "1d8");
});

test("legacy equipment receives stable identifiers without breaking linked attacks", () => {
  const data = { equipment: [{ name: "Sword", category: "Weapon" }], attacks: [{ weaponId: "equipment-0" }] };
  const prepared = prepareEquipmentIds(data);
  assert.ok(prepared.equipment[0].id);
  assert.equal(prepared.attacks[0].weaponId, prepared.equipment[0].id);
  assert.equal(prepareEquipmentIds(prepared), prepared);
  assert.equal(data.attacks[0].weaponId, "equipment-0");
});

test("linked feats supply action costs without overwriting custom values", () => {
  const feat = { id: "feat-1", name: "Scuttle", importedFields: { "Action Cost": "Reaction", Trigger: "Ally moves" } };
  const data = { ...character, feats: [feat] };
  assert.equal(linkedActionFeat(data, { featId: "feat-1" }), feat);
  assert.equal(actionCost(data, { featId: "feat-1", actionCost: "" }), "Reaction");
  assert.equal(actionCost(data, { featId: "feat-1", actionCost: "1 action" }), "1 action");
  assert.equal(actionCost(data, { featId: "missing", actionCost: "" }), "");
  const group = getGroup("actions");
  const options = group.fields.find((field) => field.id === "featId").options(data, { featId: "missing" });
  assert.ok(options.some((option) => option.value === "missing" && option.label === "Linked feat unavailable"));
});

test("catalog details refresh only descriptions without modifying character copies", () => {
  const feat = { catalogId: "feat", description: "Personal notes", importedFields: { Description: "Old text", "Action Cost": "1 action" } };
  const entries = [{ id: "feat", fields: { Description: "New text", "Action Cost": "Reaction", New: "Ignored" } }];
  assert.equal(catalogDescription(feat, entries), "New text");
  assert.deepEqual(catalogDetailFields(feat, entries), { "Action Cost": "1 action", Description: "New text" });
  assert.equal(feat.description, "Personal notes");
  assert.deepEqual(feat.importedFields, { Description: "Old text", "Action Cost": "1 action" });
  assert.deepEqual(catalogDetailFields(feat, []), feat.importedFields);
  assert.equal(catalogDescription(feat, []), undefined);
  assert.deepEqual(catalogDetailFields(feat, [{ id: "feat", fields: {} }]), { "Action Cost": "1 action" });
  assert.deepEqual(catalogDetailFields({ catalogId: "feat", importedFields: { description: "Old" } },
    [{ id: "feat", fields: { description: "Fresh" } }]), { description: "Fresh" });
});

test("existing action panels gain new fields once and legacy feats get stable identifiers", () => {
  const data = {
    feats: [{ name: "Legacy feat" }],
    dashboardPanels: [{ id: "actions", widgets: [{ source: "actions", fields: ["name", "description"] }] }],
  };
  const prepared = prepareActionFields(data);
  assert.ok(prepared.feats[0].id);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[0].fields, ["name", "description", "featId", "actionCost"]);
  const customized = {
    ...prepared,
    dashboardPanels: [{ id: "actions", widgets: [{ source: "actions", fields: ["name"] }] }],
  };
  const reopened = prepareActionFields(customized);
  assert.equal(reopened.feats[0].id, prepared.feats[0].id);
  assert.deepEqual(reopened.dashboardPanels[0].widgets[0].fields, ["name"]);
  assert.equal(data.feats[0].id, undefined);
});

test("card ordering is independent per widget and leaves collection order unchanged", () => {
  const data = {
    attacks: [{ id: "a", name: "First" }, { name: "Legacy" }, { id: "c", name: "Last" }],
    dashboardPanels: [
      { id: "one", widgets: [{ id: "w1", source: "attacks" }] },
      { id: "two", widgets: [{ id: "w2", source: "attacks" }] },
    ],
  };
  const result = reorderCards(data, "one", "w1", "legacy:1", "id:a");
  assert.deepEqual(result.attacks.map((entry) => entry.name), ["First", "Legacy", "Last"]);
  assert.ok(result.attacks[1].id);
  assert.equal(result.dashboardPanels[1].widgets[0].cardOrder, undefined);
  const order = result.dashboardPanels[0].widgets[0].cardOrder;
  assert.deepEqual(orderedCardEntries(result.attacks, order).map(({ item }) => item.name), ["Legacy", "First", "Last"]);
  const changed = [result.attacks[1], result.attacks[2], { id: "new", name: "New" }];
  assert.deepEqual(orderedCardEntries(changed, order).map(({ item }) => item.name), ["Legacy", "Last", "New"]);
  assert.equal(data.attacks[1].id, undefined);
});

test("reordering legacy condition cards preserves condition effects", () => {
  const data = {
    ...character,
    conditions: ["Frightened 2", "Prone"],
    dashboardPanels: [{ id: "p", widgets: [{ id: "w", source: "conditions" }] }],
  };
  const result = reorderCards(data, "p", "w", "legacy:1", "legacy:0");
  assert.deepEqual(result.conditions.map((condition) => condition.name), data.conditions);
  assert.equal(attackBonus(result, { type: "melee" }), attackBonus(data, { type: "melee" }));
  assert.deepEqual(orderedCardEntries(result.conditions, result.dashboardPanels[0].widgets[0].cardOrder)
    .map(({ item }) => item.name), ["Prone", "Frightened 2"]);
});

test("skills initialize once without replacing existing entries or custom panels", () => {
  const existing = { id: "athletics", name: "Athletics", ability: "STR", proficiency: "master" };
  const lore = { id: "lore", name: "Farming Lore", ability: "INT", proficiency: "trained" };
  const panel = { id: "skills", title: "Custom", widgets: [] };
  const data = { skills: [existing, lore], dashboardPanels: [panel] };
  const prepared = prepareSkills(data);
  assert.equal(prepared.skills.length, 17);
  assert.deepEqual(prepared.skills.slice(0, 2), [existing, lore]);
  assert.equal(prepared.skills.find((skill) => skill.name === "Medicine").ability, "WIS");
  assert.equal(prepared.skills.find((skill) => skill.name === "Thievery").ability, "DEX");
  assert.equal(prepared.dashboardPanels[0], panel);
  assert.notEqual(prepared.dashboardPanels[1].id, panel.id);
  assert.equal(prepared.dashboardPanels[1].widgets[0].source, "skills");
  const edited = { ...prepared, skills: [lore], dashboardPanels: [panel] };
  assert.equal(prepareSkills(edited), edited);
  const withSkillsPanel = prepareSkills({ skills: [], dashboardPanels: [{ id: "custom", widgets: [{ source: "skills" }] }] });
  assert.equal(withSkillsPanel.dashboardPanels.length, 1);
});

test("skill totals combine proficiency, conditions and equipped typed modifiers", () => {
  const data = {
    ...character,
    level: 5,
    abilities: { STR: 16, DEX: 14, WIS: 18, INT: 12 },
    conditions: ["Frightened 2", "Enfeebled 1"],
    equipment: [
      { equipped: true, skillBonuses: [
        { skill: "Athletics", value: 2, type: "item" },
        { skill: "*", value: 1, type: "status" },
      ] },
      { equipped: true, skillBonuses: [
        { skill: "athletics", value: 1, type: "item" },
        { skill: "Athletics", value: -1, type: "item" },
        { skill: "Athletics", value: 2, type: "circumstance" },
      ] },
      { equipped: false, skillBonuses: [{ skill: "Athletics", value: 9, type: "item" }] },
    ],
  };
  assert.equal(skillBonus(data, { name: "Athletics", proficiency: "expert", otherBonus: 1 }), 15);
  assert.equal(skillBonus(data, { name: "Medicine", proficiency: "untrained" }), 3);
  assert.equal(skillBonus(data, { name: "Farming Lore", ability: "INT", proficiency: "trained" }), 7);
  assert.equal(skillBonus({ ...data, conditions: ["Enfeebled 3"] }, { name: "Athletics", proficiency: "untrained" }), 4);
});

test("initiative defaults to Perception and stacks typed bonuses with initiative penalties", () => {
  const data = {
    ...character,
    level: 5,
    abilities: { WIS: 14 },
    proficiency: { Perception: "trained" },
    conditions: ["Deafened", "Frightened 1"],
    effects: [{ active: true, modifiers: [
      { target: "perception", value: 2, type: "status" },
      { target: "initiative", value: 1, type: "circumstance" },
    ] }],
  };
  assert.equal(defenseBonus(data, "Perception"), 10);
  assert.equal(initiativeBonus(data), 10);
  assert.equal(initiativeBonus({ ...data, conditions: ["Deafened"] }), 10);
  assert.equal(initiativeBonus({ ...data, initiative: { baseOverride: 0, modifiers: [
    { value: 3, type: "status" }, { value: 1, type: "item" }, { value: 1, type: "status" },
  ] } }), 3);
  assert.equal(initiativeBonus({ ...data, initiative: { baseOverride: -4 } }), -3);
});

test("skill initiative applies skill modifiers and initiative modifiers together without double stacking", () => {
  const skill = { id: "stealth", name: "Stealth", ability: "DEX", proficiency: "expert", otherBonus: -1 };
  const data = {
    ...character,
    level: 5,
    abilities: { DEX: 16 },
    skills: [skill],
    conditions: ["Frightened 2", "Deafened"],
    equipment: [{ equipped: true, skillBonuses: [{ skill: "Stealth", value: 2, type: "item" }] }],
    effects: [{ active: true, modifiers: [
      { target: "skills", value: 1, type: "status" },
      { target: "initiative", value: 2, type: "status" },
      { target: "initiative", value: 1, type: "circumstance" },
    ] }, { active: false, modifiers: [{ target: "initiative", value: 99, type: "status" }] }],
    initiative: { source: "skill:stealth", modifiers: [
      { value: 3, type: "status" }, { value: 1, type: "item" },
    ] },
  };
  assert.equal(skillBonus(data, skill), 12);
  assert.equal(initiativeBonus(data), 15);
  assert.equal(initiativeBonus({ ...data, initiative: { ...data.initiative, baseOverride: 0 } }), 3);
  assert.equal(initiativeBonus({ ...data, skills: [] }), null);
  assert.equal(initiativeBonus({ ...data, initiative: { source: "skill:missing", baseOverride: 5 } }), null);
});

test("initiative fields are added once to existing defense panels", () => {
  const data = { dashboardPanels: [{ widgets: [
    { source: "defenses", fields: ["Perception"], collapsedFields: ["Perception"] },
    { source: "skills", fields: ["name"] },
  ] }] };
  const prepared = prepareInitiativeFields(data);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[0].fields,
    ["Perception", "initiative", "initiativeSource", "initiativeBaseOverride", "initiativeModifiers"]);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[0].collapsedFields, ["Perception", "initiative"]);
  assert.deepEqual(prepared.dashboardPanels[0].widgets[1].fields, ["name"]);
  const edited = { ...prepared, dashboardPanels: [{ widgets: [{ source: "defenses", fields: ["AC"] }] }] };
  assert.equal(prepareInitiativeFields(edited), edited);
  assert.deepEqual(data.dashboardPanels[0].widgets[0].fields, ["Perception"]);
});

test("active effects apply typed modifiers to broad and individual targets", () => {
  const attack = { id: "sword", type: "melee", otherBonus: 0, weaponId: "weapon" };
  const skill = { id: "athletics", name: "Athletics", proficiency: "trained" };
  const base = {
    ...character,
    conditions: ["Frightened 2", "Prone"],
    equipment: [
      { id: "weapon", category: "Weapon", equipped: true, attackBonus: 2, attackBonusType: "item" },
      { category: "Other", equipped: true, acBonus: 1, acBonusType: "item",
        skillBonuses: [{ skill: "Athletics", value: 2, type: "item" }] },
    ],
  };
  const data = { ...base, effects: [
    { active: true, modifiers: [
      { target: "ac", value: 2, type: "item" },
      { target: "ac", value: -1, type: "status" },
      { target: "saves", value: 1, type: "status" },
      { target: "save:Reflex", value: 2, type: "circumstance" },
      { target: "perception", value: 3, type: "status" },
      { target: "attacks", value: 1, type: "item" },
      { target: "attack:sword", value: 3, type: "circumstance" },
      { target: "skills", value: 1, type: "status" },
      { target: "skill:athletics", value: 3, type: "item" },
    ] },
    { active: true, modifiers: [
      { target: "ac", value: 1, type: "item" },
      { target: "ac", value: -3, type: "status" },
      { target: "attacks", value: -1, type: "circumstance" },
    ] },
    { active: false, modifiers: [{ target: "ac", value: 99, type: "status" }] },
  ] };
  assert.equal(armorClass(data), armorClass(base));
  assert.equal(defenseBonus(data, "Reflex"), defenseBonus(base, "Reflex") + 3);
  assert.equal(defenseBonus(data, "Will"), defenseBonus(base, "Will") + 1);
  assert.equal(defenseBonus(data, "Perception"), defenseBonus(base, "Perception") + 3);
  assert.equal(attackBonus(data, attack), attackBonus(base, attack) + 3);
  assert.equal(attackBonus(data, { ...attack, id: "other" }), attackBonus(base, attack));
  assert.equal(skillBonus(data, { ...skill, name: "Renamed" }), skillBonus(base, { ...skill, name: "Renamed" }) + 4);
  assert.equal(skillBonus(data, skill), skillBonus(base, skill) + 2);
  assert.equal(skillBonus(data, { ...skill, id: "other" }), skillBonus(base, skill) + 1);
  assert.equal(armorClass({ ...data, effects: data.effects.map((effect) => ({ ...effect, active: false })) }), armorClass(base));
});

test("valued conditions affect only the appropriate checks and stack by penalty type", () => {
  const data = {
    ...character,
    level: 3,
    abilities: { STR: 14, DEX: 16, CON: 12, INT: 14, WIS: 12, CHA: 10 },
    proficiency: { Weapon: "trained", AC: "trained", Reflex: "trained", Fortitude: "trained", Will: "trained", Perception: "trained" },
    conditions: ["Clumsy 2", "Frightened 1", "Sickened 3", "Enfeebled 1", "Stupified 2"],
  };
  assert.equal(armorClass(data), 15);
  assert.equal(defenseBonus(data, "Reflex"), 5);
  assert.equal(defenseBonus(data, "Fortitude"), 3);
  assert.equal(defenseBonus(data, "Perception"), 3);
  assert.equal(skillBonus(data, { ability: "INT", proficiency: "trained" }), 4);
  assert.equal(attackBonus(data, { type: "melee", otherBonus: 0 }), 4);
  assert.equal(attackBonus(data, { type: "ranged", otherBonus: 0 }), 5);
});

test("off-guard and prone effects combine with status penalties and do not duplicate each other", () => {
  const data = {
    ...character,
    proficiency: { Weapon: "trained", AC: "trained", Reflex: "trained", Perception: "trained" },
    conditions: ["Flat-Footed", "Grabbed", "Prone", "Fatigued", "Frightened 2"],
  };
  assert.equal(armorClass(data), 10);
  assert.equal(attackBonus(data, { type: "melee", otherBonus: 0 }), -1);
  assert.equal(defenseBonus(data, "Reflex"), 2);
});

test("condition penalties stack with bonuses but not same-type equipment penalties", () => {
  const data = {
    ...character,
    conditions: ["Frightened 2", "Prone"],
    equipment: [
      { id: "weapon", category: "Weapon", equipped: true, attackBonus: -3, attackBonusType: "circumstance" },
      { category: "Armor", equipped: true, acBonus: 1, acBonusType: "status" },
      { category: "Other", equipped: true, acBonus: -3, acBonusType: "circumstance" },
    ],
  };
  assert.equal(attackBonus(data, { type: "melee", weaponId: "weapon", otherBonus: 0 }), -2);
  assert.equal(armorClass(data), 10);
});

test("drained reduces maximum and current HP on increases, without restoring current HP on recovery", () => {
  const data = { ...character, level: 3, health: { maximum: 30, current: 25 }, conditions: [] };
  const drained1 = withConditions(data, ["Drained 1"]);
  assert.equal(baseMaximumHP(drained1), 30);
  assert.equal(maximumHP(drained1), 27);
  assert.equal(drained1.health.current, 22);
  const drained2 = withConditions(drained1, ["Drained 2", "drained 1"]);
  assert.equal(maximumHP(drained2), 24);
  assert.equal(drained2.health.current, 19);
  const recovered = withConditions(drained2, []);
  assert.equal(maximumHP(recovered), 30);
  assert.equal(recovered.health.current, 19);
  assert.equal(data.health.current, 25);
});

test("maximum HP effects support flat and per-level untyped and typed adjustments", () => {
  const data = {
    ...character, level: 5, health: { maximum: 30, current: 25, temporary: 4 },
    conditions: ["Drained 1"],
    effects: [
      { active: true, modifiers: [{ target: "maximum-hp", value: 1, scale: "per-level", type: "untyped" }] },
      { active: true, modifiers: [{ target: "maximum-hp", value: 2, type: "untyped" }] },
      { active: true, modifiers: [
        { target: "maximum-hp", value: 3, type: "status" }, { target: "maximum-hp", value: 2, type: "status" },
        { target: "maximum-hp", value: -1, type: "status" }, { target: "maximum-hp", value: 1, type: "item" },
      ] },
      { active: false, modifiers: [{ target: "maximum-hp", value: 100 }] },
    ],
  };
  assert.equal(baseMaximumHP(data), 30);
  assert.equal(maximumHP(data), 35);
  assert.equal(maximumHP({ ...data, level: 6 }), 35);
  assert.equal(maximumHP({ ...data, effects: [] }), 25);
  assert.equal(maximumHP({ ...data, effects: [{ active: true, modifiers: [{ target: "maximum-hp", value: -100 }] }] }), 0);
});

test("maximum HP effect reductions cap current HP without healing or changing temporary HP", () => {
  const base = { ...character, level: 5, health: { maximum: 30, current: 30, temporary: 4 }, effects: [] };
  const active = { ...base, effects: [{ active: true, modifiers: [{ target: "maximum-hp", value: 1, scale: "per-level" }] }] };
  assert.equal(clampEffectMaximumHP(base, active), active);
  const full = { ...active, health: { ...active.health, current: 35 } };
  const deactivated = { ...full, effects: [{ ...full.effects[0], active: false }] };
  assert.deepEqual(clampEffectMaximumHP(full, deactivated).health, { maximum: 30, current: 30, temporary: 4 });
  const injured = { ...full, health: { ...full.health, current: 20 } };
  const injuredDeactivated = { ...injured, effects: [] };
  assert.equal(clampEffectMaximumHP(injured, injuredDeactivated), injuredDeactivated);
  const levelDown = { ...full, level: 4 };
  assert.equal(clampEffectMaximumHP(full, levelDown).health.current, 34);
});

test("unconscious and petrified effects use spreadsheet rules and missing values do not guess a penalty", () => {
  const data = { ...character, proficiency: { AC: "trained", Reflex: "trained", Perception: "trained" } };
  assert.equal(armorClass({ ...data, conditions: ["Unconcious"] }), 8);
  assert.equal(defenseBonus({ ...data, conditions: ["Unconcious"] }, "Reflex"), 0);
  assert.equal(defenseBonus({ ...data, conditions: ["Blinded (vision only)"] }, "Perception"), -1);
  assert.equal(defenseBonus({ ...data, conditions: ["Blinded"] }, "Perception"), 3);
  assert.equal(armorClass({ ...data, conditions: ["Petrified", "Frightened 3"] }), 9);
  assert.equal(armorClass({ ...data, conditions: ["Frightened"] }), armorClass(data));
});

test("catalog conditions calculate and display alongside existing text conditions", () => {
  const data = {
    ...character,
    conditions: ["Frightened 1", { id: "condition-1", name: "Clumsy 2", importedFields: { Description: "Details" } }],
  };
  const group = getGroup("conditions");
  assert.equal(armorClass(data), 12);
  assert.equal(readFieldValue(group, group.fields[0], data, data.conditions[0]), "Frightened 1");
  assert.equal(readFieldValue(group, group.fields[0], data, data.conditions[1]), "Clumsy 2");
});

test("catalog drained conditions update HP without losing attached details", () => {
  const data = { ...character, level: 2, health: { maximum: 20, current: 18 }, conditions: [] };
  const entry = { id: "condition-2", name: "Drained 1", catalogId: "drained", importedFields: { Description: "Details" } };
  const affected = withConditions(data, [entry]);
  assert.equal(maximumHP(affected), 18);
  assert.equal(affected.health.current, 16);
  assert.equal(affected.conditions[0].importedFields.Description, "Details");
  const recovered = withConditions(affected, []);
  assert.equal(maximumHP(recovered), 20);
  assert.equal(recovered.health.current, 16);
});

test("grid migration preserves panel geometry and constraints exactly once", () => {
  const data = { dashboardPanels: [{ id: "p", widgets: [] }] };
  const old = { i: "p", x: 2, y: 3, w: 4, h: 5, minW: 2, minH: 3, maxW: 8, maxH: 10 };
  const migrated = normalizeCharacter({ data, layout: [old] });
  assert.deepEqual(migrated.layout[0], { i: "p", x: 4, y: 6, w: 8, h: 10, minW: 4, minH: 6, maxW: 16, maxH: 20 });
  assert.equal(migrated.data.layoutGridVersion, 2);
  assert.equal(GRID_COLUMNS, 24);
  assert.equal(GRID_ROW_HEIGHT, 70);
  assert.equal((old.h * (150 + 10)) - 10, (migrated.layout[0].h * (GRID_ROW_HEIGHT + 10)) - 10);
  assert.deepEqual(normalizeCharacter(migrated).layout, migrated.layout);
  assert.deepEqual(old, { i: "p", x: 2, y: 3, w: 4, h: 5, minW: 2, minH: 3, maxW: 8, maxH: 10 });
  const finer = { ...migrated, layout: [{ ...migrated.layout[0], w: 7, h: 9 }] };
  assert.deepEqual(normalizeCharacter(finer).layout, finer.layout);
});

test("default panels include a full-width notes panel at the bottom", () => {
  const panels = createDefaultPanels();
  const normalized = normalizeCharacter({
    data: { dashboardPanels: panels },
    layout: [],
  });

  assert.equal(panels.find((panel) => panel.id === "notes").widgets[0].source, "notes");
  assert.deepEqual(
    panels.find((panel) => panel.id === "attacks").widgets[0].collapsedFields,
    ["name"],
  );
  assert.equal(
    normalized.layout.find((item) => item.i === "notes").w,
    24,
  );
  assert.equal(
    normalized.layout.find((item) => item.i === "notes").h,
    20,
  );
  assert.equal(normalized.layout.find((item) => item.i === "notes").minH, undefined);
});

test("notes panels discard old minimum heights and preserve smaller saved sizes", () => {
  const data = {
    layoutGridVersion: 2,
    dashboardPanels: [
      { id: "custom-notes", widgets: [{ source: "notes" }] },
      { id: "other", widgets: [] },
    ],
  };
  const character = {
    data,
    layout: [
      { i: "custom-notes", x: 0, y: 0, w: 12, h: 4, minH: 20 },
      { i: "other", x: 12, y: 0, w: 12, h: 4, minH: 2 },
    ],
  };
  const normalized = normalizeCharacter(character);
  assert.deepEqual(normalized.layout[0], { i: "custom-notes", x: 0, y: 0, w: 12, h: 4 });
  assert.equal(normalized.layout[1].minH, 2);
  assert.deepEqual(normalizeCharacter(normalized).layout, normalized.layout);
  assert.equal(character.layout[0].minH, 20);
  const legacy = normalizeCharacter({
    data: { dashboardPanels: data.dashboardPanels },
    layout: [{ i: "custom-notes", x: 0, y: 0, w: 6, h: 10, minH: 10 }],
  });
  assert.equal(legacy.layout[0].h, 20);
  assert.equal(legacy.layout[0].minH, undefined);
});

test("tactics provide card-ready name, action cost, and description fields", () => {
  const tactics = DATA_GROUPS.find((group) => group.id === "tactics");

  assert.equal(tactics.collection, "tactics");
  assert.equal(tactics.defaultStyle, "cards");
  assert.deepEqual(tactics.defaultFields, ["name", "selectedToday", "actionCost", "description"]);
  assert.deepEqual(defaultWidget("tactics").collapsedFields, ["name", "selectedToday"]);
});

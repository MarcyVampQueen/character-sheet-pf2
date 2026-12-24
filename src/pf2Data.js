import { abilityResistance } from "./abilityScaling.js";

export const PROFICIENCY_RANKS = ["untrained", "trained", "expert", "master", "legendary"];
export const BONUS_TYPES = ["item", "status", "circumstance"];
export const ABILITIES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
export const FEAT_CATEGORIES = ["Class", "Ancestry", "Archetype", "Background", "General"];
export const EQUIPMENT_CATEGORIES = ["Weapon", "Armor", "Shield", "Other"];
export const DISPLAY_STYLES = [
  ["grid", "Grid"],
  ["rows", "Rows"],
  ["compact", "Compact"],
  ["cards", "Cards"],
  ["table", "Table"],
];
export const GRID_COLUMNS = 24;
export const GRID_ROW_HEIGHT = 70;
export const DAMAGE_DICE = [4, 6, 8, 10, 12];

const rankBonus = { untrained: 0, trained: 2, expert: 4, master: 6, legendary: 8 };
const abilityForDefense = { Fortitude: "CON", Reflex: "DEX", Will: "WIS", Perception: "WIS" };
export const SKILL_ABILITIES = {
  Acrobatics: "DEX", Arcana: "INT", Athletics: "STR", Crafting: "INT", Deception: "CHA",
  Diplomacy: "CHA", Intimidation: "CHA", Medicine: "WIS", Nature: "WIS", Occultism: "INT",
  Performance: "CHA", Religion: "WIS", Society: "INT", Stealth: "DEX", Survival: "WIS",
  Thievery: "DEX",
};

export function createId(prefix = "id") {
  const suffix = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

export function abilityModifier(score) {
  return Math.floor((Number(score || 10) - 10) / 2);
}

export function proficiencyBonus(level, rank) {
  return rank === "untrained" ? 0 : Number(level || 0) + (rankBonus[rank] || 0);
}

export function signed(value) {
  const number = Number(value) || 0;
  return number >= 0 ? `+${number}` : `${number}`;
}

export function baseMaximumHP(data) {
  const health = data.health || {};
  const hasAncestryHP = health.ancestryHp !== null && health.ancestryHp !== undefined && health.ancestryHp !== "";
  const hasClassHP = health.classHpPerLevel !== null && health.classHpPerLevel !== undefined && health.classHpPerLevel !== "";
  if (!hasAncestryHP && !hasClassHP) return Number(health.maximum) || 0;

  const ancestryHP = Number(health.ancestryHp) || 0;
  const classHPPerLevel = Number(health.classHpPerLevel) || 0;
  const constitutionModifier = abilityModifier(data.abilities?.CON);
  return ancestryHP + (classHPPerLevel + constitutionModifier) * (Number(data.level) || 1);
}

function conditionValues(data) {
  const conditions = {};
  for (const entry of data.conditions || []) {
    const condition = typeof entry === "string" ? entry : entry?.name;
    if (typeof condition !== "string") continue;
    const text = condition.trim().toLowerCase().replace(/^blinded\s*\(vision only\)$/, "blinded-vision-only");
    const match = text.match(/^([a-z]+(?:[- ][a-z]+)*?)(?:\s+(\d+))?$/);
    if (!match) continue;
    const name = {
      "flat-footed": "off-guard",
      "flat footed": "off-guard",
      "off guard": "off-guard",
      stupified: "stupefied",
      unconcious: "unconscious",
    }[match[1]] || match[1];
    const value = match[2] === undefined ? 0 : Number(match[2]);
    conditions[name] = Math.max(conditions[name] ?? 0, value);
  }
  return conditions;
}

function conditionPenalties(data, target, ability) {
  const conditions = conditionValues(data);
  const has = (name) => Object.hasOwn(conditions, name);
  const penalties = [conditions.frightened || 0, conditions.sickened || 0];
  if (ability === "DEX" || target === "ac") penalties.push(conditions.clumsy || 0);
  if (ability === "STR") penalties.push(conditions.enfeebled || 0);
  if (ability === "CON") penalties.push(conditions.drained || 0);
  if (["INT", "WIS", "CHA"].includes(ability)) penalties.push(conditions.stupefied || 0);
  if ((target === "ac" || target === "save") && has("fatigued")) penalties.push(1);
  if ((target === "perception" || target === "skill") && has("fascinated")) penalties.push(2);
  if (target === "perception" && has("blinded-vision-only")) penalties.push(4);
  if (["ac", "perception"].includes(target) || (target === "save" && ability === "DEX")) {
    if (has("unconscious") || has("dying")) penalties.push(4);
  }
  const offGuard = ["off-guard", "confused", "grabbed", "paralyzed", "prone", "restrained", "unconscious", "dying"]
    .some(has);
  return {
    status: -Math.max(...penalties),
    circumstance: (target === "ac" && offGuard) || (target === "attack" && has("prone")) ? -2 : 0,
  };
}

function drainedReduction(data) {
  return (conditionValues(data).drained || 0) * Math.max(1, Number(data.level) || 1);
}

export function maximumHP(data) {
  return Math.max(0, baseMaximumHP(data) - drainedReduction(data) + maximumHPEffectBonus(data));
}

export function maximumHPEffectBonus(data) {
  const modifiers = effectModifiers(data, ["maximum-hp"]).map((modifier) => ({
    value: (Number(modifier.value) || 0) * (modifier.scale === "per-level" ? Math.max(1, Number(data.level) || 1) : 1),
    type: modifier.type || "untyped",
  }));
  const untyped = modifiers.filter((modifier) => modifier.type === "untyped")
    .reduce((sum, modifier) => sum + modifier.value, 0);
  return untyped + stackingBonus(modifiers.filter((modifier) => modifier.type !== "untyped"), "value", "type");
}

export function clampEffectMaximumHP(previous, next) {
  if (maximumHPEffectBonus(previous) === maximumHPEffectBonus(next) || maximumHP(next) >= maximumHP(previous)) return next;
  const current = next.health?.current;
  if (current === "" || current == null || !Number.isFinite(Number(current)) || Number(current) <= maximumHP(next)) return next;
  return { ...next, health: { ...next.health, current: maximumHP(next) } };
}

export function equippedResistances(data) {
  const equipment = (data.equipment || [])
    .filter((item) => item.equipped)
    .flatMap((item) => (item.resistances || []).map((resistance) => ({
      ...resistance,
      source: item.name || "Unnamed equipment",
    })));
  const effects = (data.effects || []).filter((effect) => effect.active && effect.abilitySource)
    .map((effect) => ({ effect, resistance: abilityResistance(data, effect) }))
    .map(({ effect, resistance }) => resistance.error
      ? { id: effect.id, type: "Unavailable resistance", value: "", source: `${effect.name}: ${resistance.error}` }
      : resistance);
  return [...equipment, ...effects];
}

export function withConditions(data, conditions) {
  const previousReduction = drainedReduction(data);
  const next = { ...data, conditions };
  const additionalLoss = Math.max(0, drainedReduction(next) - previousReduction);
  if (!additionalLoss) return next;
  return {
    ...next,
    health: { ...data.health, current: Math.max(0, (Number(data.health?.current) || 0) - additionalLoss) },
  };
}

export function stackingBonus(entries, valueKey, typeKey) {
  const byType = {};
  entries.forEach((entry) => {
    const type = entry[typeKey] || "item";
    const value = Number(entry[valueKey]) || 0;
    const current = byType[type] || { bonus: 0, penalty: 0 };
    current.bonus = Math.max(current.bonus, value);
    current.penalty = Math.min(current.penalty, value);
    byType[type] = current;
  });
  return Object.values(byType).reduce((total, { bonus, penalty }) => total + bonus + penalty, 0);
}

function effectModifiers(data, targets) {
  return (data.effects || [])
    .filter((effect) => effect.active)
    .flatMap((effect) => (effect.modifiers || []).filter((modifier) => targets.includes(modifier.target)));
}

export function armorClass(data) {
  if (Object.hasOwn(conditionValues(data), "petrified")) return 9;
  const equipped = (data.equipment || []).filter((entry) => entry.equipped);
  const armor = equipped.find((entry) => entry.category === "Armor");
  const dexterity = abilityModifier(data.abilities?.DEX);
  const dexterityWithCap = armor && armor.dexCap !== "" && armor.dexCap != null
    ? Math.min(dexterity, Number(armor.dexCap))
    : dexterity;
  const penalties = conditionPenalties(data, "ac", "DEX");
  const modifiers = [
    ...equipped,
    { acBonus: penalties.status, acBonusType: "status" },
    { acBonus: penalties.circumstance, acBonusType: "circumstance" },
    ...effectModifiers(data, ["ac"]).map(({ value, type }) => ({ acBonus: value, acBonusType: type })),
  ];
  return 10 + dexterityWithCap + proficiencyBonus(data.level, data.proficiency?.AC || "trained")
    + stackingBonus(modifiers, "acBonus", "acBonusType");
}

function defenseComponents(data, defense) {
  const ability = abilityForDefense[defense];
  const target = defense === "Perception" ? "perception" : "save";
  const targets = defense === "Perception" ? ["perception"] : ["saves", `save:${defense}`];
  return {
    base: abilityModifier(data.abilities?.[ability]) + proficiencyBonus(data.level, data.proficiency?.[defense] || "untrained"),
    modifiers: [
      { value: conditionPenalties(data, target, ability).status, type: "status" },
      ...effectModifiers(data, targets),
    ],
  };
}

export function defenseBonus(data, defense) {
  const { base, modifiers } = defenseComponents(data, defense);
  return base + stackingBonus(modifiers, "value", "type");
}

export function classDC(data) {
  return 10 + abilityModifier(data.abilities?.CON)
    + proficiencyBonus(data.level, data.proficiency?.ClassDC || "untrained");
}

function linkedWeapon(data, attack) {
  return (data.equipment || []).find((item, index) =>
    (item.id || `equipment-${index}`) === attack.weaponId && item.category === "Weapon");
}

function equippedWeapon(data, attack) {
  const weapon = linkedWeapon(data, attack);
  return weapon?.equipped ? weapon : undefined;
}

export function weaponDamage(data, attack) {
  const weapon = linkedWeapon(data, attack);
  return weapon?.damage ?? weapon?.importedFields?.Damage ?? "";
}

export function weaponDamageDie(data, weaponId) {
  const dice = [...new Set(effectModifiers(data, [`weapon-damage:${weaponId}`])
    .map((modifier) => Number(modifier.value))
    .filter((die) => DAMAGE_DICE.includes(die)))];
  if (dice.length > 1) return { warning: "Conflicting active damage dice; damage is unchanged." };
  return { die: dice[0] };
}

export function attackDamageResult(data, attack) {
  const damage = attack.damage || weaponDamage(data, attack);
  if (!linkedWeapon(data, attack)) return { damage };
  const { die, warning } = weaponDamageDie(data, attack.weaponId);
  if (warning || !die) return { damage, warning };
  if (typeof damage !== "string" || !/^\s*\d*[dD]\d+\b/.test(damage)) {
    return { damage, warning: "Cannot change the damage die: enter damage starting with dice, such as 1d6." };
  }
  return { damage: damage.replace(/^(\s*\d*[dD])\d+\b/, `$1${die}`) };
}

export function attackDamage(data, attack) {
  return attackDamageResult(data, attack).damage;
}

export function prepareEquipmentIds(data) {
  const replacements = new Map();
  const equipment = (data.equipment || []).map((item, index) => {
    if (item.id) return item;
    const id = createId("equipment");
    replacements.set(`equipment-${index}`, id);
    return { ...item, id };
  });
  if (!replacements.size) return data;
  return {
    ...data,
    equipment,
    attacks: (data.attacks || []).map((attack) => replacements.has(attack.weaponId)
      ? { ...attack, weaponId: replacements.get(attack.weaponId) }
      : attack),
  };
}

function attackType(attack, weapon) {
  if (attack.type === "melee" || attack.type === "ranged") return attack.type;
  const fields = weapon?.importedFields || {};
  const weaponType = `${fields.Type || ""} ${fields.Category || ""}`.toLowerCase();
  if (weaponType.includes("ranged")) return "ranged";
  if (weaponType.includes("melee")) return "melee";
  if (fields.Range) return "ranged";
  return "melee";
}

function weaponHasTrait(weapon, trait) {
  const fields = weapon?.importedFields || {};
  const traits = String(fields.Traits || "").split(/[,\s]+/);
  return Boolean(fields[trait]) || traits.some((value) => value.toLowerCase() === trait.toLowerCase());
}

export function calculatedAttackDamage(data, attack) {
  if (!attack.damageRule) return "";
  if (!["weapon", "elemental-blast"].includes(attack.damageRule)) return "Unknown damage calculation";
  const { damage, warning } = attackDamageResult(data, attack);
  if (!damage && attack.damageRule !== "elemental-blast") return warning || "Enter base damage";

  const weapon = linkedWeapon(data, attack);
  const type = attackType(attack, weapon);
  const strength = abilityModifier(data.abilities?.STR);
  const thrown = attack.damageRule === "weapon" && weaponHasTrait(weapon, "Thrown");
  const propulsive = attack.damageRule === "weapon" && weaponHasTrait(weapon, "Propulsive");
  const strengthBased = type === "melee" || thrown || propulsive;
  const modifiers = [];
  if (strengthBased) {
    const value = type === "ranged" && !thrown && propulsive && strength > 0
      ? Math.floor(strength / 2) : strength;
    modifiers.push(`${signed(value)} (Strength${type === "ranged" && !thrown && propulsive ? ", propulsive" : ""})`);
    const enfeebled = conditionValues(data).enfeebled || 0;
    if (enfeebled) modifiers.push(`${signed(-enfeebled)} (Enfeebled status)`);
  }
  if (attack.damageRule === "elemental-blast" && attack.blastActions === "2") {
    const constitution = Math.max(0, abilityModifier(data.abilities?.CON));
    modifiers.push(`${signed(constitution)} (Constitution status)`);
  }
  if (!damage && !modifiers.length) modifiers.push("+0 (no attribute modifier)");
  return [damage, ...modifiers, warning].filter(Boolean).join(" ");
}

function isFinesseAttack(attack, weapon) {
  if (attack.finesse === "yes") return true;
  if (attack.finesse === "no") return false;
  return weaponHasTrait(weapon, "Finesse");
}

export function attackBonus(data, attack) {
  const weapon = equippedWeapon(data, attack);
  const totalModifiers = (penalties) => stackingBonus([
    ...(weapon ? [weapon] : []),
    { attackBonus: penalties.status, attackBonusType: "status" },
    { attackBonus: penalties.circumstance, attackBonusType: "circumstance" },
    ...effectModifiers(data, ["attacks", ...(attack.id ? [`attack:${attack.id}`] : [])])
      .map(({ value, type }) => ({ attackBonus: value, attackBonusType: type })),
  ], "attackBonus", "attackBonusType");
  if (!attack.ability && !attack.proficiency && attack.otherBonus === undefined && !attack.type && !attack.finesse) {
    const penalties = conditionPenalties(data, "attack");
    return Number(attack.attackBonus) + totalModifiers(penalties);
  }
  const type = attackType(attack, weapon);
  const finesse = isFinesseAttack(attack, weapon);
  const ability = ["CON", "INT"].includes(attack.ability)
    ? attack.ability
    : type === "ranged" ? "DEX" : attack.ability === "DEX" && finesse ? "DEX" : "STR";
  const penalties = conditionPenalties(data, "attack", ability);
  return abilityModifier(data.abilities?.[ability])
    + proficiencyBonus(data.level, attack.proficiency || data.proficiency?.Weapon || data.proficiency?.Attack || "trained")
    + totalModifiers(penalties)
    + Number(attack.otherBonus || 0);
}

export function attackBonuses(data, attack) {
  const agile = attack.agile === "yes" || (attack.agile !== "no" && weaponHasTrait(linkedWeapon(data, attack), "Agile"));
  const base = attackBonus(data, attack);
  const penalty = agile ? 4 : 5;
  return [base, base - penalty, base - penalty * 2];
}

function skillComponents(data, item) {
  const ability = item.ability || SKILL_ABILITIES[item.name] || "INT";
  const name = (item.name || "").trim().toLowerCase();
  const modifiers = (data.equipment || [])
    .filter((entry) => entry.equipped)
    .flatMap((entry) => (entry.skillBonuses || [])
      .filter((bonus) => bonus.skill === "*" || (name && bonus.skill?.trim().toLowerCase() === name)));
  const penalties = conditionPenalties(data, "skill", ability);
  return {
    base: abilityModifier(data.abilities?.[ability]) + proficiencyBonus(data.level, item.proficiency || "untrained"),
    modifiers: [
      ...modifiers,
      { value: penalties.status, type: "status" },
      ...effectModifiers(data, ["skills", ...(item.id ? [`skill:${item.id}`] : [])]),
    ],
    otherBonus: Number(item.otherBonus || 0),
  };
}

export function skillBonus(data, item) {
  const { base, modifiers, otherBonus } = skillComponents(data, item);
  return base + stackingBonus(modifiers, "value", "type") + otherBonus;
}

export function initiativeBonus(data) {
  const initiative = data.initiative || {};
  const source = initiative.source || "perception";
  const skill = source.startsWith("skill:")
    ? (data.skills || []).find((entry) => entry.id === source.slice(6))
    : undefined;
  if (source !== "perception" && !skill) return null;
  const components = skill ? skillComponents(data, skill) : defenseComponents(data, "Perception");
  const override = initiative.baseOverride;
  const hasOverride = override !== "" && override !== null && override !== undefined;
  const base = hasOverride ? Number(override) : components.base;
  if (!Number.isFinite(base)) return null;
  const deafened = source === "perception" && Object.hasOwn(conditionValues(data), "deafened") ? -2 : 0;
  return base + (components.otherBonus || 0) + stackingBonus([
    ...components.modifiers,
    { value: deafened, type: "status" },
    ...(initiative.modifiers || []),
    ...effectModifiers(data, ["initiative"]),
  ], "value", "type");
}

export function linkedActionFeat(data, action) {
  if (!action?.featId) return undefined;
  return (data.feats || []).find((feat) => feat?.id === action.featId);
}

export function catalogDescription(item, entries) {
  if (!item?.catalogId) return undefined;
  const entry = entries.find((candidate) => candidate.id === item.catalogId);
  if (!entry) return undefined;
  const description = Object.entries(entry.fields || {})
    .find(([label]) => label.trim().toLowerCase() === "description");
  return description ? description[1] : "";
}

export function catalogDetailFields(item, entries) {
  const fields = { ...(item?.importedFields || {}) };
  const description = catalogDescription(item, entries);
  if (description === undefined) return fields;
  const descriptionKeys = Object.keys(fields).filter((label) => label.trim().toLowerCase() === "description");
  descriptionKeys.forEach((label) => delete fields[label]);
  if (description !== "") fields[descriptionKeys[0] || "Description"] = description;
  return fields;
}

export function linkedFeatActionCost(data, action) {
  return linkedActionFeat(data, action)?.importedFields?.["Action Cost"] || "";
}

export function actionCost(data, action) {
  return action?.actionCost || linkedFeatActionCost(data, action);
}

function field(id, label, options = {}) {
  return { id, label, ...options };
}

const proficiencyOptions = PROFICIENCY_RANKS.map((rank) => ({ value: rank, label: rank }));
const attackProficiencyOptions = [
  { value: "", label: "Character weapon proficiency" },
  ...proficiencyOptions,
];
const attackTypeOptions = [
  { value: "", label: "Use weapon type (default melee)" },
  { value: "melee", label: "Melee" },
  { value: "ranged", label: "Ranged" },
];
const finesseOptions = [
  { value: "", label: "Use weapon traits" },
  { value: "yes", label: "Finesse" },
  { value: "no", label: "Not finesse" },
];
const agileOptions = [
  { value: "", label: "Use weapon traits" },
  { value: "yes", label: "Agile" },
  { value: "no", label: "Not agile" },
];
const attackAbilityOptions = (data, attack) => {
  const weapon = equippedWeapon(data, attack || {});
  const type = attackType(attack || {}, weapon);
  if (type === "ranged") return [
    { value: "", label: "Dexterity (ranged)" },
    { value: "CON", label: "Constitution" },
    { value: "INT", label: "Intelligence" },
  ];
  const options = [
    { value: "", label: "Strength (default)" },
    { value: "STR", label: "Strength" },
  ];
  if (isFinesseAttack(attack || {}, weapon)) {
    options.push({ value: "DEX", label: "Dexterity (finesse)" });
  }
  options.push({ value: "CON", label: "Constitution" }, { value: "INT", label: "Intelligence" });
  return options;
};
const abilityOptions = ABILITIES.map((ability) => ({ value: ability, label: ability }));
const featOptions = (data, action) => {
  const options = [
    { value: "", label: "No linked feat" },
    ...(data.feats || []).filter((feat) => feat?.id).map((feat) => ({
      value: feat.id,
      label: `${feat.name || "Unnamed feat"}${feat.category ? ` (${feat.category})` : ""}`,
    })),
  ];
  if (action?.featId && !options.some((option) => option.value === action.featId)) {
    options.push({ value: action.featId, label: "Linked feat unavailable" });
  }
  return options;
};
const equipmentOptions = (data) => (data.equipment || [])
  .map((item, index) => ({ item, id: item.id || `equipment-${index}` }))
  .filter(({ item }) => item.equipped && item.category === "Weapon")
  .map(({ item, id }) => ({ value: id, label: item.name || "Unnamed weapon" }))
  .concat([{ value: "", label: "No linked weapon" }]);
const initiativeSourceOptions = (data) => {
  const options = [
    { value: "perception", label: "Perception" },
    ...(data.skills || []).filter((skill) => skill.id).map((skill) => ({
      value: `skill:${skill.id}`, label: skill.name || "Unnamed skill",
    })),
  ];
  const source = data.initiative?.source;
  if (source && !options.some((option) => option.value === source)) {
    options.push({ value: source, label: "Selected skill unavailable" });
  }
  return options;
};

export const DATA_GROUPS = [
  {
    id: "identity",
    label: "Character identity",
    kind: "scalar",
    defaultStyle: "grid",
    defaultFields: ["class", "classDC", "ancestry", "heritage", "background", "archetype", "deity", "level", "speed"],
    fields: [
      field("name", "Character name", { path: "name", editor: "text" }),
      field("class", "Class", { path: "class", editor: "text" }),
      field("classDC", "Class DC", { read: classDC }),
      field("ancestry", "Ancestry", { path: "ancestry", editor: "text" }),
      field("heritage", "Heritage", { path: "heritage", editor: "text" }),
      field("background", "Background", { path: "background", editor: "text" }),
      field("archetype", "Archetype", { path: "archetype", editor: "text" }),
      field("deity", "Deity", { path: "deity", editor: "text" }),
      field("level", "Level", { path: "level", editor: "number" }),
      field("speed", "Speed", { path: "speed", editor: "number", suffix: " ft." }),
      field("languages", "Languages", { path: "languages", editor: "text-list" }),
    ],
  },
  {
    id: "abilities",
    label: "Ability scores",
    kind: "scalar",
    defaultStyle: "grid",
    defaultFields: ABILITIES.flatMap((ability) => [ability, `${ability}-modifier`]),
    fields: ABILITIES.flatMap((ability) => [
      field(ability, ability, { path: `abilities.${ability}`, editor: "number" }),
      field(`${ability}-modifier`, `${ability} modifier`, {
        read: (data) => abilityModifier(data.abilities?.[ability]),
        format: signed,
      }),
    ]),
  },
  {
    id: "health",
    label: "Health",
    kind: "scalar",
    defaultStyle: "grid",
    defaultFields: ["current", "maximum", "temporary", "ancestryHp", "classHpPerLevel", "resistances"],
    fields: [
      field("current", "Current HP", { path: "health.current", editor: "number" }),
      field("maximum", "Maximum HP (calculated)", { read: maximumHP }),
      field("ancestryHp", "Ancestry HP", { path: "health.ancestryHp", editor: "number" }),
      field("classHpPerLevel", "Class HP / level", { path: "health.classHpPerLevel", editor: "number" }),
      field("temporary", "Temporary HP", { path: "health.temporary", editor: "number" }),
      field("resistances", "Resistances", { read: equippedResistances, editor: "resistance-display" }),
    ],
  },
  {
    id: "defenses",
    label: "Defenses and saves",
    kind: "scalar",
    defaultStyle: "rows",
    defaultFields: ["AC", "AC-proficiency", "Fortitude", "Reflex", "Will", "Perception", "initiative", "initiativeSource", "initiativeBaseOverride", "initiativeModifiers"],
    fields: [
      field("AC", "Armor Class", { read: armorClass }),
      field("AC-proficiency", "AC proficiency", { path: "proficiency.AC", editor: "select", options: proficiencyOptions }),
      ...["Fortitude", "Reflex", "Will", "Perception"].map((defense) => field(defense, defense, {
        read: (data) => defenseBonus(data, defense),
        format: signed,
      })),
      field("initiative", "Initiative modifier", { read: initiativeBonus, format: (value) => value === null ? "Unavailable: check the initiative basis and base override" : signed(value) }),
      field("initiativeSource", "Initiative basis", { path: "initiative.source", editor: "select", options: initiativeSourceOptions }),
      field("initiativeBaseOverride", "Initiative base override (ability + proficiency)", { path: "initiative.baseOverride", editor: "number" }),
      field("initiativeModifiers", "Initiative modifiers", { path: "initiative.modifiers", editor: "initiative-modifiers" }),
      ...["Fortitude", "Reflex", "Will", "Perception"].map((defense) => field(`${defense}-proficiency`, `${defense} proficiency`, {
        path: `proficiency.${defense}`, editor: "select", options: proficiencyOptions,
      })),
    ],
  },
  {
    id: "proficiencies",
    label: "Proficiency ranks",
    kind: "scalar",
    defaultStyle: "rows",
    defaultFields: ["Fortitude", "Reflex", "Will", "Perception", "AC", "ClassDC", "Spell", "Weapon"],
    fields: [
      ...["Fortitude", "Reflex", "Will", "Perception", "AC"].map((rank) => field(rank, `${rank} proficiency`, {
        path: `proficiency.${rank}`, editor: "select", options: proficiencyOptions,
      })),
      field("ClassDC", "Class DC proficiency", { path: "proficiency.ClassDC", editor: "select", options: proficiencyOptions }),
      field("Spell", "Spellcasting proficiency", { path: "proficiency.Spell", editor: "select", options: proficiencyOptions }),
      field("Weapon", "Default weapon proficiency", { path: "proficiency.Weapon", editor: "select", options: proficiencyOptions }),
    ],
  },
  {
    id: "conditions",
    label: "Conditions",
    kind: "collection",
    collection: "conditions",
    defaultStyle: "compact",
    defaultFields: ["name"],
    fields: [field("name", "Condition", { read: (_data, item) => typeof item === "string" ? item : item?.name, editor: "text" })],
  },
  {
    id: "attacks",
    label: "Attacks",
    kind: "collection",
    collection: "attacks",
    defaultStyle: "cards",
    defaultFields: ["name", "type", "weaponId", "ability", "finesse", "agile", "proficiency", "bonus", "bonus2", "bonus3", "otherBonus", "damage", "damageRule", "blastActions", "calculatedDamage"],
    fields: [
      field("name", "Attack", { editor: "text" }),
      field("type", "Attack type", { editor: "select", options: attackTypeOptions }),
      field("weaponId", "Weapon", { editor: "select", options: equipmentOptions }),
      field("ability", "Attribute modifier", { editor: "select", options: attackAbilityOptions }),
      field("finesse", "Finesse trait", { editor: "select", options: finesseOptions }),
      field("agile", "Agile trait", { editor: "select", options: agileOptions }),
      field("proficiency", "Proficiency override", { editor: "select", options: attackProficiencyOptions }),
      field("bonus", "First attack modifier", { read: (data, item) => attackBonuses(data, item)[0], format: signed }),
      field("bonus2", "Second attack modifier", { read: (data, item) => attackBonuses(data, item)[1], format: signed }),
      field("bonus3", "Third and later attack modifier", { read: (data, item) => attackBonuses(data, item)[2], format: signed }),
      field("otherBonus", "Other bonuses / penalties", { editor: "number" }),
      field("damage", "Damage", { editor: "text", read: attackDamage }),
      field("damageRule", "Damage calculation", { editor: "select", options: [
        { value: "", label: "Manual damage only" },
        { value: "weapon", label: "Weapon or unarmed attack" },
        { value: "elemental-blast", label: "Elemental Blast" },
      ] }),
      field("blastActions", "Elemental Blast actions", { editor: "select", options: [
        { value: "", label: "1 action" },
        { value: "2", label: "2 actions" },
      ] }),
      field("calculatedDamage", "Calculated damage", { read: calculatedAttackDamage }),
    ],
  },
  {
    id: "actions",
    label: "Actions",
    kind: "collection",
    collection: "actions",
    defaultStyle: "rows",
    defaultFields: ["name", "featId", "actionCost", "description"],
    fields: [
      field("name", "Action", { editor: "text" }),
      field("featId", "Linked feat", { editor: "select", options: featOptions }),
      field("actionCost", "Action cost", { editor: "text", read: actionCost }),
      field("description", "Details", { editor: "text" }),
    ],
  },
  {
    id: "tactics",
    label: "Tactics",
    kind: "collection",
    collection: "tactics",
    defaultStyle: "cards",
    defaultFields: ["name", "selectedToday", "actionCost", "description"],
    fields: [
      field("selectedToday", "Selected today", { editor: "checkbox" }),
      field("name", "Tactic", { editor: "text" }),
      field("actionCost", "Action cost", { editor: "text" }),
      field("description", "Description", { editor: "textarea" }),
    ],
  },
  {
    id: "effects",
    label: "Effects",
    kind: "collection",
    collection: "effects",
    defaultStyle: "rows",
    defaultFields: ["name", "active", "catalogId", "description", "duration", "modifiers"],
    fields: [
      field("name", "Effect", { editor: "text" }),
      field("active", "Active", { editor: "checkbox" }),
      field("catalogId", "Catalog source", { editor: "effect-catalog" }),
      field("description", "Description", { editor: "textarea" }),
      field("duration", "Duration", { editor: "text" }),
      field("modifiers", "Modifiers", { editor: "effect-modifiers" }),
    ],
  },
  {
    id: "feats",
    label: "Feats",
    kind: "collection",
    collection: "feats",
    defaultStyle: "table",
    defaultFields: ["name", "category", "level"],
    fields: [
      field("name", "Feat", { editor: "text" }),
      field("category", "Category", { editor: "select", options: FEAT_CATEGORIES.map((value) => ({ value, label: value })) }),
      field("level", "Level", { editor: "number" }),
      field("description", "Notes", { editor: "text" }),
    ],
  },
  {
    id: "equipment",
    label: "Equipment",
    kind: "collection",
    collection: "equipment",
    defaultStyle: "table",
    defaultFields: ["name", "category", "equipped", "damage", "attackBonus", "acBonus", "skillBonuses", "resistances"],
    fields: [
      field("name", "Equipment", { editor: "text" }),
      field("category", "Category", { editor: "select", options: EQUIPMENT_CATEGORIES.map((value) => ({ value, label: value })) }),
      field("equipped", "Equipped", { editor: "checkbox" }),
      field("damage", "Weapon damage", {
        editor: "text",
        read: (_data, item) => item?.damage ?? item?.importedFields?.Damage ?? "",
      }),
      field("attackBonus", "Attack bonus", { editor: "number" }),
      field("attackBonusType", "Attack bonus type", { editor: "select", options: BONUS_TYPES.map((value) => ({ value, label: value })) }),
      field("acBonus", "AC bonus", { editor: "number" }),
      field("acBonusType", "AC bonus type", { editor: "select", options: BONUS_TYPES.map((value) => ({ value, label: value })) }),
      field("dexCap", "Armor DEX cap", { editor: "number" }),
      field("skillBonuses", "Skill modifiers", { editor: "skill-bonuses" }),
      field("resistances", "Resistances", { editor: "resistances" }),
      field("notes", "Notes", { editor: "text" }),
    ],
  },
  {
    id: "spells",
    label: "Spells",
    kind: "collection",
    collection: "spells",
    defaultStyle: "cards",
    defaultFields: ["name", "description", "abilityActionCost", "abilityDuration", "abilityLevel", "abilityValues"],
    fields: [
      field("name", "Spell", { editor: "text" }), field("description", "Details", { editor: "textarea" }),
      field("abilityActionCost", "Action cost"), field("abilityDuration", "Duration"),
      field("abilityLevel", "Rank or level"), field("abilityValues", "Calculated values"),
    ],
  },
  {
    id: "impulses",
    label: "Impulses",
    kind: "collection",
    collection: "impulses",
    defaultStyle: "cards",
    defaultFields: ["name", "description", "abilityActionCost", "abilityDuration", "abilityLevel", "abilityValues"],
    fields: [
      field("name", "Impulse", { editor: "text" }), field("description", "Details", { editor: "textarea" }),
      field("abilityActionCost", "Action cost"), field("abilityDuration", "Duration"),
      field("abilityLevel", "Rank or level"), field("abilityValues", "Calculated values"),
    ],
  },
  {
    id: "items",
    label: "Items",
    kind: "collection",
    collection: "items",
    defaultStyle: "rows",
    defaultFields: ["name", "description"],
    fields: [field("name", "Item", { editor: "text" }), field("description", "Details", { editor: "text" })],
  },
  {
    id: "skills",
    label: "Skills",
    kind: "collection",
    collection: "skills",
    defaultStyle: "table",
    defaultFields: ["name", "ability", "proficiency", "otherBonus", "bonus"],
    fields: [
      field("name", "Skill", { editor: "text" }),
      field("ability", "Ability", { editor: "select", options: abilityOptions }),
      field("proficiency", "Proficiency", { editor: "select", options: proficiencyOptions }),
      field("otherBonus", "Other modifier", { editor: "number" }),
      field("bonus", "Total", {
        read: skillBonus,
        format: signed,
      }),
    ],
  },
  {
    id: "resources",
    label: "Class resources",
    kind: "collection",
    collection: "classResources",
    defaultStyle: "rows",
    defaultFields: ["name", "current", "maximum", "notes"],
    fields: [
      field("name", "Resource", { editor: "text" }),
      field("current", "Current", { editor: "number" }),
      field("maximum", "Maximum", { editor: "number" }),
      field("notes", "Notes", { editor: "text" }),
    ],
  },
  {
    id: "notes",
    label: "Character notes",
    kind: "scalar",
    defaultStyle: "rows",
    defaultFields: ["notes"],
    fields: [field("notes", "Notes", { path: "notes", editor: "markdown" })],
  },
];

export const DEFAULT_LAYOUT = [
  { i: "basic", x: 0, y: 0, w: 8, h: 10 },
  { i: "health", x: 8, y: 0, w: 8, h: 6 },
  { i: "defenses", x: 16, y: 0, w: 8, h: 10 },
  { i: "conditions", x: 8, y: 6, w: 8, h: 4 },
  { i: "attacks", x: 0, y: 10, w: 12, h: 10 },
  { i: "actions", x: 12, y: 10, w: 12, h: 10 },
  { i: "feats", x: 0, y: 20, w: 12, h: 8 },
  { i: "equipment", x: 12, y: 20, w: 12, h: 8 },
  { i: "skills", x: 0, y: 28, w: 24, h: 16 },
  { i: "notes", x: 0, y: 44, w: 24, h: 20 },
];

function widget(source, display, fields) {
  return {
    id: createId("widget"),
    source,
    display,
    fields,
    ...(display === "cards" && fields.length > 0
      ? { collapsedFields: source === "tactics" ? fields.slice(0, 2) : [fields[0]] }
      : {}),
  };
}

export function defaultWidget(source) {
  const group = DATA_GROUPS.find((item) => item.id === source) || DATA_GROUPS[0];
  return widget(group.id, group.defaultStyle, [...group.defaultFields]);
}

export function createDefaultPanels(legacyConfig = {}) {
  const defaults = [
    { id: "basic", title: "Basic", widgets: [defaultWidget("identity"), widget("abilities", "grid", [...DATA_GROUPS.find((item) => item.id === "abilities").defaultFields])] },
    { id: "health", title: "Health", widgets: [defaultWidget("health")] },
    { id: "defenses", title: "Defenses", widgets: [defaultWidget("defenses")] },
    { id: "conditions", title: "Conditions", widgets: [defaultWidget("conditions")] },
    { id: "attacks", title: "Attacks", widgets: [defaultWidget("attacks")] },
    { id: "actions", title: "Actions", widgets: [defaultWidget("actions")] },
    { id: "feats", title: "Feats", widgets: [defaultWidget("feats")] },
    { id: "equipment", title: "Equipment", widgets: [defaultWidget("equipment")] },
    { id: "skills", title: "Skills", widgets: [defaultWidget("skills")] },
    { id: "notes", title: "Notes", widgets: [defaultWidget("notes")] },
  ];

  return defaults.map((panel) => {
    const old = legacyConfig[panel.id];
    if (!old) return panel;
    if (old.type === "basic") return { ...panel, title: old.title || panel.title };
    const oldSource = old.type;
    const group = DATA_GROUPS.find((item) => item.id === oldSource);
    return {
      ...panel,
      title: old.title || panel.title,
      widgets: group ? [defaultWidget(group.id)] : panel.widgets,
    };
  });
}

export function getGroup(sourceId) {
  return DATA_GROUPS.find((group) => group.id === sourceId) || DATA_GROUPS[0];
}

export function readFieldValue(group, descriptor, data, item) {
  if (descriptor.read) return descriptor.read(data, item);
  if (group.kind === "collection") {
    if (group.collection === "conditions" && descriptor.id === "name") return item;
    return item?.[descriptor.id];
  }
  return descriptor.path.split(".").reduce((value, part) => value?.[part], data);
}

export function orderedCardEntries(entries, cardOrder = []) {
  const positions = new Map(cardOrder.map((id, index) => [id, index]));
  return entries.map((item, index) => ({
    item,
    index,
    key: item?.id ? `id:${item.id}` : `legacy:${index}`,
  })).sort((a, b) => (positions.get(a.item?.id) ?? Infinity) - (positions.get(b.item?.id) ?? Infinity)
    || a.index - b.index);
}

export function reorderCards(data, panelId, widgetId, activeKey, targetKey) {
  const panel = data.dashboardPanels.find((entry) => entry.id === panelId);
  const widget = panel?.widgets.find((entry) => entry.id === widgetId);
  const group = DATA_GROUPS.find((entry) => entry.id === widget?.source && entry.kind === "collection");
  if (!group || activeKey === targetKey) return data;
  const entries = data[group.collection] || [];
  const ordered = orderedCardEntries(entries, widget.cardOrder);
  const from = ordered.findIndex((entry) => entry.key === activeKey);
  const to = ordered.findIndex((entry) => entry.key === targetKey);
  if (from < 0 || to < 0) return data;
  const identified = entries.map((entry) => {
    if (entry?.id) return entry;
    if (group.collection === "conditions" && typeof entry === "string") {
      return { id: createId("condition"), name: entry };
    }
    return { ...entry, id: createId(group.collection) };
  });
  const [moved] = ordered.splice(from, 1);
  ordered.splice(to, 0, moved);
  const cardOrder = ordered.map(({ index }) => identified[index].id);
  return {
    ...data,
    [group.collection]: identified,
    dashboardPanels: data.dashboardPanels.map((entry) => entry.id === panelId
      ? { ...entry, widgets: entry.widgets.map((item) => item.id === widgetId ? { ...item, cardOrder } : item) }
      : entry),
  };
}

export function prepareActionFields(data) {
  const feats = (data.feats || []).map((feat) =>
    feat && typeof feat === "object" && !feat.id ? { ...feat, id: createId("feat") } : feat);
  if (data.actionFieldsAdded) return { ...data, feats };
  const dashboardPanels = (data.dashboardPanels || []).map((panel) => ({
    ...panel,
    widgets: (panel.widgets || []).map((widget) => widget.source === "actions"
      ? { ...widget, fields: [...new Set([...(widget.fields || []), "featId", "actionCost"])] }
      : widget),
  }));
  return { ...data, feats, dashboardPanels, actionFieldsAdded: true };
}

export function prepareAttackMapFields(data) {
  if (data.attackMapFieldsAdded) return data;
  const dashboardPanels = (data.dashboardPanels || []).map((panel) => ({
    ...panel,
    widgets: (panel.widgets || []).map((widget) => {
      if (widget.source !== "attacks" || !widget.fields?.includes("bonus")) return widget;
      return {
        ...widget,
        fields: [...new Set([...widget.fields, "agile", "bonus2", "bonus3"])],
        ...(widget.collapsedFields?.includes("bonus")
          ? { collapsedFields: [...new Set([...widget.collapsedFields, "bonus2", "bonus3"])] }
          : {}),
      };
    }),
  }));
  return { ...data, dashboardPanels, attackMapFieldsAdded: true };
}

export function prepareAttackDamageFields(data) {
  if (data.attackDamageFieldsAdded) return data;
  const dashboardPanels = (data.dashboardPanels || []).map((panel) => ({
    ...panel,
    widgets: (panel.widgets || []).map((widget) => widget.source === "attacks" && widget.fields?.includes("damage")
      ? { ...widget, fields: [...new Set([...widget.fields, "damageRule", "blastActions", "calculatedDamage"])] }
      : widget),
  }));
  return { ...data, dashboardPanels, attackDamageFieldsAdded: true };
}

export function prepareInitiativeFields(data) {
  if (data.initiativeFieldsAdded) return data;
  const fields = ["initiative", "initiativeSource", "initiativeBaseOverride", "initiativeModifiers"];
  return {
    ...data,
    dashboardPanels: (data.dashboardPanels || []).map((panel) => ({
      ...panel,
      widgets: (panel.widgets || []).map((widget) => widget.source === "defenses"
        ? {
          ...widget,
          fields: [...new Set([...(widget.fields || []), ...fields])],
          ...(widget.collapsedFields?.includes("Perception")
            ? { collapsedFields: [...new Set([...widget.collapsedFields, "initiative"])] }
            : {}),
        }
        : widget),
    })),
    initiativeFieldsAdded: true,
  };
}

export function prepareResistanceFields(data) {
  if (data.resistanceFieldsAdded) return data;
  return {
    ...data,
    dashboardPanels: (data.dashboardPanels || []).map((panel) => ({
      ...panel,
      widgets: (panel.widgets || []).map((widget) => ["health", "equipment"].includes(widget.source)
        ? { ...widget, fields: [...new Set([...(widget.fields || []), "resistances"])] }
        : widget),
    })),
    resistanceFieldsAdded: true,
  };
}

export function prepareDeityField(data) {
  if (data.deityFieldAdded) return data;
  return {
    ...data,
    dashboardPanels: (data.dashboardPanels || []).map((panel) => ({
      ...panel,
      widgets: (panel.widgets || []).map((widget) => widget.source === "identity"
        ? { ...widget, fields: [...new Set([...(widget.fields || []), "deity"])] }
        : widget),
    })),
    deityFieldAdded: true,
  };
}

export function prepareClassDCField(data) {
  if (data.classDCFieldAdded) return data;
  return {
    ...data,
    dashboardPanels: (data.dashboardPanels || []).map((panel) => ({
      ...panel,
      widgets: (panel.widgets || []).map((widget) => widget.source === "identity"
        ? { ...widget, fields: [...new Set([...(widget.fields || []), "classDC"])] }
        : widget),
    })),
    classDCFieldAdded: true,
  };
}

export function prepareAbilityFields(data) {
  if (data.abilityFieldsAdded) return data;
  const fields = ["abilityActionCost", "abilityDuration", "abilityLevel", "abilityValues"];
  return {
    ...data,
    dashboardPanels: (data.dashboardPanels || []).map((panel) => ({
      ...panel,
      widgets: (panel.widgets || []).map((widget) => ["spells", "impulses"].includes(widget.source)
        ? { ...widget, fields: [...new Set([...(widget.fields || []), ...fields])] }
        : widget),
    })),
    abilityFieldsAdded: true,
  };
}

export function prepareSkills(data) {
  if (data.skillsInitialized) return data;
  const skills = [...(data.skills || [])];
  const names = new Set(skills.map((skill) => skill.name?.trim().toLowerCase()));
  for (const [name, ability] of Object.entries(SKILL_ABILITIES)) {
    if (!names.has(name.toLowerCase())) {
      skills.push({ id: createId("skill"), name, ability, proficiency: "untrained" });
    }
  }
  let dashboardPanels = data.dashboardPanels || [];
  if (!dashboardPanels.some((panel) => panel.widgets?.some((widget) => widget.source === "skills"))) {
    const id = dashboardPanels.some((panel) => panel.id === "skills") ? createId("panel") : "skills";
    dashboardPanels = [...dashboardPanels, { id, title: "Skills", widgets: [defaultWidget("skills")] }];
  }
  return { ...data, skills, dashboardPanels, skillsInitialized: true };
}

export function normalizeCharacter(character) {
  const data = character.data || {};
  const layout = (character.layout || []).map((item) => {
    if (data.layoutGridVersion === 2) return item;
    const scaled = { ...item };
    for (const key of ["x", "y", "w", "h", "minW", "minH", "maxW", "maxH"]) {
      if (typeof item[key] === "number" && Number.isFinite(item[key])) scaled[key] = item[key] * 2;
    }
    return scaled;
  });
  const panels = data.dashboardPanels || createDefaultPanels(data.panelConfig);
  const validIds = new Set(panels.map((panel) => panel.id));
  const notesPanelIds = new Set(panels
    .filter((panel) => panel.widgets?.some((widget) => widget.source === "notes"))
    .map((panel) => panel.id));
  const nextLayout = layout
    .filter((item) => validIds.has(item.i))
    .map((item) => {
      if (!notesPanelIds.has(item.i)) return item;
      const updated = { ...item };
      delete updated.minH;
      return updated;
    });
  let nextY = nextLayout.reduce((maxY, item) => Math.max(maxY, item.y + item.h), 0);

  panels.forEach((panel, index) => {
    if (nextLayout.some((item) => item.i === panel.id)) return;
    const isNotes = panel.widgets?.some((widget) => widget.source === "notes");
    const height = isNotes ? 20 : 8;
    nextLayout.push({
      i: panel.id,
      x: isNotes ? 0 : (index % 2) * 12,
      y: nextY,
      w: isNotes ? GRID_COLUMNS : 12,
      h: height,
    });
    if (isNotes || index % 2 === 1) nextY += height;
  });

  return {
    ...character,
    data: { ...data, dashboardPanels: panels, layoutGridVersion: 2 },
    layout: nextLayout,
  };
}

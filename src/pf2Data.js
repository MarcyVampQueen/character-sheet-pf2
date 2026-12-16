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

const rankBonus = { untrained: 0, trained: 2, expert: 4, master: 6, legendary: 8 };
const abilityForDefense = { Fortitude: "CON", Reflex: "DEX", Will: "WIS", Perception: "WIS" };
const skillAbility = {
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

export function maximumHP(data) {
  const health = data.health || {};
  const hasAncestryHP = health.ancestryHp !== null && health.ancestryHp !== undefined && health.ancestryHp !== "";
  const hasClassHP = health.classHpPerLevel !== null && health.classHpPerLevel !== undefined && health.classHpPerLevel !== "";
  if (!hasAncestryHP && !hasClassHP) return Number(health.maximum) || 0;

  const ancestryHP = Number(health.ancestryHp) || 0;
  const classHPPerLevel = Number(health.classHpPerLevel) || 0;
  const constitutionModifier = abilityModifier(data.abilities?.CON);
  return ancestryHP + (classHPPerLevel + constitutionModifier) * (Number(data.level) || 1);
}

export function stackingBonus(entries, valueKey, typeKey) {
  const highestByType = {};
  entries.forEach((entry) => {
    const type = entry[typeKey] || "item";
    highestByType[type] = Math.max(highestByType[type] || 0, Number(entry[valueKey]) || 0);
  });
  return Object.values(highestByType).reduce((total, bonus) => total + bonus, 0);
}

export function armorClass(data) {
  const equipped = (data.equipment || []).filter((entry) => entry.equipped);
  const armor = equipped.find((entry) => entry.category === "Armor");
  const dexterity = abilityModifier(data.abilities?.DEX);
  const dexterityWithCap = armor && armor.dexCap !== "" && armor.dexCap != null
    ? Math.min(dexterity, Number(armor.dexCap))
    : dexterity;
  const acBonus = stackingBonus(equipped, "acBonus", "acBonusType");
  return 10 + dexterityWithCap + proficiencyBonus(data.level, data.proficiency?.AC || "trained") + acBonus;
}

export function defenseBonus(data, defense) {
  const ability = abilityForDefense[defense];
  return abilityModifier(data.abilities?.[ability]) + proficiencyBonus(data.level, data.proficiency?.[defense] || "untrained");
}

function equippedWeapon(data, attack) {
  const weapons = (data.equipment || [])
    .map((item, index) => ({ item, id: item.id || `equipment-${index}` }))
    .filter(({ item }) => item.equipped && item.category === "Weapon");
  return weapons.find(({ id }) => id === attack.weaponId)?.item;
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

function isFinesseAttack(attack, weapon) {
  if (attack.finesse === "yes") return true;
  if (attack.finesse === "no") return false;
  const fields = weapon?.importedFields || {};
  const traits = String(fields.Traits || "").split(/[,\s]+/);
  return Boolean(fields.Finesse) || traits.some((trait) => trait.toLowerCase() === "finesse");
}

export function attackBonus(data, attack) {
  const weapon = equippedWeapon(data, attack);
  const itemBonus = weapon ? stackingBonus([weapon], "attackBonus", "attackBonusType") : 0;
  if (!attack.ability && !attack.proficiency && attack.otherBonus === undefined && !attack.type && !attack.finesse) {
    return Number(attack.attackBonus) + itemBonus;
  }
  const type = attackType(attack, weapon);
  const finesse = isFinesseAttack(attack, weapon);
  const ability = type === "ranged"
    ? "DEX"
    : attack.ability === "DEX" && finesse ? "DEX" : "STR";
  return abilityModifier(data.abilities?.[ability])
    + proficiencyBonus(data.level, attack.proficiency || data.proficiency?.Weapon || data.proficiency?.Attack || "trained")
    + itemBonus
    + Number(attack.otherBonus || 0);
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
const attackAbilityOptions = (data, attack) => {
  const weapon = equippedWeapon(data, attack || {});
  const type = attackType(attack || {}, weapon);
  if (type === "ranged") return [{ value: "", label: "Dexterity (ranged)" }];
  const options = [
    { value: "", label: "Strength (default)" },
    { value: "STR", label: "Strength" },
  ];
  if (isFinesseAttack(attack || {}, weapon)) {
    options.push({ value: "DEX", label: "Dexterity (finesse)" });
  }
  return options;
};
const abilityOptions = ABILITIES.map((ability) => ({ value: ability, label: ability }));
const equipmentOptions = (data) => (data.equipment || [])
  .map((item, index) => ({ item, id: item.id || `equipment-${index}` }))
  .filter(({ item }) => item.equipped && item.category === "Weapon")
  .map(({ item, id }) => ({ value: id, label: item.name || "Unnamed weapon" }))
  .concat([{ value: "", label: "No linked weapon" }]);

export const DATA_GROUPS = [
  {
    id: "identity",
    label: "Character identity",
    kind: "scalar",
    defaultStyle: "grid",
    defaultFields: ["class", "ancestry", "heritage", "background", "archetype", "level", "speed"],
    fields: [
      field("name", "Character name", { path: "name", editor: "text" }),
      field("class", "Class", { path: "class", editor: "text" }),
      field("ancestry", "Ancestry", { path: "ancestry", editor: "text" }),
      field("heritage", "Heritage", { path: "heritage", editor: "text" }),
      field("background", "Background", { path: "background", editor: "text" }),
      field("archetype", "Archetype", { path: "archetype", editor: "text" }),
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
    defaultFields: ["current", "maximum", "temporary", "ancestryHp", "classHpPerLevel"],
    fields: [
      field("current", "Current HP", { path: "health.current", editor: "number" }),
      field("maximum", "Maximum HP (calculated)", { read: maximumHP }),
      field("ancestryHp", "Ancestry HP", { path: "health.ancestryHp", editor: "number" }),
      field("classHpPerLevel", "Class HP / level", { path: "health.classHpPerLevel", editor: "number" }),
      field("temporary", "Temporary HP", { path: "health.temporary", editor: "number" }),
    ],
  },
  {
    id: "defenses",
    label: "Defenses and saves",
    kind: "scalar",
    defaultStyle: "rows",
    defaultFields: ["AC", "AC-proficiency", "Fortitude", "Reflex", "Will", "Perception"],
    fields: [
      field("AC", "Armor Class", { read: armorClass }),
      field("AC-proficiency", "AC proficiency", { path: "proficiency.AC", editor: "select", options: proficiencyOptions }),
      ...["Fortitude", "Reflex", "Will", "Perception"].map((defense) => field(defense, defense, {
        read: (data) => defenseBonus(data, defense),
        format: signed,
      })),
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
    fields: [field("name", "Condition", { read: (_data, item) => item, editor: "text" })],
  },
  {
    id: "attacks",
    label: "Attacks",
    kind: "collection",
    collection: "attacks",
    defaultStyle: "cards",
    defaultFields: ["name", "type", "weaponId", "ability", "finesse", "proficiency", "bonus", "otherBonus", "damage"],
    fields: [
      field("name", "Attack", { editor: "text" }),
      field("type", "Attack type", { editor: "select", options: attackTypeOptions }),
      field("weaponId", "Weapon", { editor: "select", options: equipmentOptions }),
      field("ability", "Attribute modifier", { editor: "select", options: attackAbilityOptions }),
      field("finesse", "Finesse trait", { editor: "select", options: finesseOptions }),
      field("proficiency", "Proficiency override", { editor: "select", options: attackProficiencyOptions }),
      field("bonus", "Attack modifier (before d20)", { read: (data, item) => attackBonus(data, item), format: signed }),
      field("otherBonus", "Other bonuses / penalties", { editor: "number" }),
      field("damage", "Damage", { editor: "text" }),
    ],
  },
  {
    id: "actions",
    label: "Actions",
    kind: "collection",
    collection: "actions",
    defaultStyle: "rows",
    defaultFields: ["name", "description"],
    fields: [field("name", "Action", { editor: "text" }), field("description", "Details", { editor: "text" })],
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
    defaultFields: ["name", "category", "equipped", "attackBonus", "acBonus"],
    fields: [
      field("name", "Equipment", { editor: "text" }),
      field("category", "Category", { editor: "select", options: EQUIPMENT_CATEGORIES.map((value) => ({ value, label: value })) }),
      field("equipped", "Equipped", { editor: "checkbox" }),
      field("attackBonus", "Attack bonus", { editor: "number" }),
      field("attackBonusType", "Attack bonus type", { editor: "select", options: BONUS_TYPES.map((value) => ({ value, label: value })) }),
      field("acBonus", "AC bonus", { editor: "number" }),
      field("acBonusType", "AC bonus type", { editor: "select", options: BONUS_TYPES.map((value) => ({ value, label: value })) }),
      field("dexCap", "Armor DEX cap", { editor: "number" }),
      field("notes", "Notes", { editor: "text" }),
    ],
  },
  {
    id: "spells",
    label: "Spells",
    kind: "collection",
    collection: "spells",
    defaultStyle: "cards",
    defaultFields: ["name", "description"],
    fields: [field("name", "Spell", { editor: "text" }), field("description", "Details", { editor: "textarea" })],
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
    defaultFields: ["name", "ability", "proficiency", "bonus"],
    fields: [
      field("name", "Skill", { editor: "text" }),
      field("ability", "Ability", { editor: "select", options: abilityOptions }),
      field("proficiency", "Proficiency", { editor: "select", options: proficiencyOptions }),
      field("bonus", "Total", {
        read: (data, item) => abilityModifier(data.abilities?.[item.ability || "INT"])
          + proficiencyBonus(data.level, item.proficiency || "untrained"),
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
    fields: [field("notes", "Notes", { path: "notes", editor: "textarea" })],
  },
];

export const DEFAULT_LAYOUT = [
  { i: "basic", x: 0, y: 0, w: 4, h: 5 },
  { i: "health", x: 4, y: 0, w: 4, h: 3 },
  { i: "defenses", x: 8, y: 0, w: 4, h: 5 },
  { i: "conditions", x: 4, y: 3, w: 4, h: 2 },
  { i: "attacks", x: 0, y: 5, w: 6, h: 5 },
  { i: "actions", x: 6, y: 5, w: 6, h: 5 },
  { i: "feats", x: 0, y: 10, w: 6, h: 4 },
  { i: "equipment", x: 6, y: 10, w: 6, h: 4 },
];

function widget(source, display, fields) {
  return { id: createId("widget"), source, display, fields };
}

export function defaultWidget(source) {
  const group = DATA_GROUPS.find((item) => item.id === source) || DATA_GROUPS[0];
  return widget(group.id, group.defaultStyle, [...group.defaultFields]);
}

export function createDefaultPanels(legacyConfig = {}) {
  const defaults = [
    { id: "basic", title: "Basic", widgets: [widget("identity", "grid", ["class", "ancestry", "heritage", "background", "archetype", "level", "speed"]), widget("abilities", "grid", [...DATA_GROUPS.find((item) => item.id === "abilities").defaultFields])] },
    { id: "health", title: "Health", widgets: [defaultWidget("health")] },
    { id: "defenses", title: "Defenses", widgets: [defaultWidget("defenses")] },
    { id: "conditions", title: "Conditions", widgets: [defaultWidget("conditions")] },
    { id: "attacks", title: "Attacks", widgets: [defaultWidget("attacks")] },
    { id: "actions", title: "Actions", widgets: [defaultWidget("actions")] },
    { id: "feats", title: "Feats", widgets: [defaultWidget("feats")] },
    { id: "equipment", title: "Equipment", widgets: [defaultWidget("equipment")] },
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

export function normalizeCharacter(character) {
  const data = character.data || {};
  const layout = character.layout || [];
  const panels = data.dashboardPanels || createDefaultPanels(data.panelConfig);
  const validIds = new Set(panels.map((panel) => panel.id));
  const nextLayout = layout.filter((item) => validIds.has(item.i));
  let nextY = nextLayout.reduce((maxY, item) => Math.max(maxY, item.y + item.h), 0);

  panels.forEach((panel, index) => {
    if (nextLayout.some((item) => item.i === panel.id)) return;
    nextLayout.push({ i: panel.id, x: (index % 2) * 6, y: nextY, w: 6, h: 4 });
    if (index % 2 === 1) nextY += 4;
  });

  return {
    ...character,
    data: { ...data, dashboardPanels: panels },
    layout: nextLayout,
  };
}

export function abilityDefinition(data, ability) {
  if (ability.scalingOverride) return ability.scalingOverride;
  const catalog = (data.abilityCatalog || []).find((entry) => entry.id === ability.catalogId);
  return catalog ? catalog.ability ?? null : ability.scalingSnapshot ?? null;
}

export function abilityComponentFields(data, collection) {
  return (data[collection] || []).flatMap((ability) =>
    (abilityDefinition(data, ability)?.components || []).map((component) => ({
      id: `abilityValue:${ability.id}:${component.id}`,
      label: `${ability.name || "Unnamed ability"}: ${component.label || "Unnamed entry"}`,
      valueLabel: component.label || "Unnamed entry",
      abilityId: ability.id,
      componentId: component.id,
    })));
}

export function abilityLevel(data, ability, definition) {
  const level = Number(data.level);
  if (definition.mode === "impulse") return Number.isInteger(level) && level >= 1 ? level : null;
  if (definition.mode === "cantrip" || definition.mode === "focus") {
    return Number.isInteger(level) && level >= 1 ? Math.ceil(level / 2) : null;
  }
  const rank = Number(ability.castRank);
  return Number.isInteger(rank) && rank >= 1 && rank <= 10 ? rank : null;
}

function scaledValue(value, increment, steps) {
  if (!steps || !increment) return value;
  const baseDice = String(value).match(/^(\d+)d(\d+)(.*)$/i);
  const addedDice = String(increment).match(/^(\d+)d(\d+)$/i);
  if (baseDice && addedDice && baseDice[2] === addedDice[2]) {
    return `${Number(baseDice[1]) + steps * Number(addedDice[1])}d${baseDice[2]}${baseDice[3]}`;
  }
  if (String(value).trim() !== "" && String(increment).trim() !== ""
    && Number.isFinite(Number(value)) && Number.isFinite(Number(increment))) {
    return String(Number(value) + steps * Number(increment));
  }
  return null;
}

export function calculateAbility(data, ability) {
  const definition = abilityDefinition(data, ability);
  if (!definition) return { error: "Configure scaling for this ability." };
  const level = abilityLevel(data, ability, definition);
  const base = Number(definition.base);
  if (!Number.isInteger(base) || base < 1) return { error: "Enter a valid base level or rank." };
  if (level === null) return { error: "Choose a valid casting rank or character level." };
  if (level < base) return { level, error: "Current level or rank is below this ability’s base." };
  const components = (definition.components || []).map((component) => {
    const intervalText = String(component.interval ?? "").trim();
    const incrementText = String(component.increment ?? "").trim();
    const changesList = component.changes || [];
    if (!component.label?.trim() || !String(component.base ?? "").trim()
      || Boolean(intervalText) !== Boolean(incrementText)
      || (intervalText && (!Number.isInteger(Number(intervalText)) || Number(intervalText) < 1))
      || changesList.some((change) => !String(change.at ?? "").trim() || !Number.isInteger(Number(change.at))
        || Number(change.at) < base || !String(change.value ?? "").trim())
      || new Set(changesList.map((change) => Number(change.at))).size !== changesList.length) {
      return { ...component, value: null, error: "Complete the label, base value, and valid scaling settings." };
    }
    const changes = (component.changes || [])
      .filter((change) => Number.isInteger(Number(change.at)) && Number(change.at) >= base && Number(change.at) <= level)
      .sort((a, b) => Number(b.at) - Number(a.at));
    const start = changes[0] ? Number(changes[0].at) : base;
    const initial = changes[0] ? changes[0].value : component.base;
    const interval = Number(component.interval);
    const steps = Number.isInteger(interval) && interval > 0 ? Math.floor((level - start) / interval) : 0;
    const value = scaledValue(initial, component.increment, steps);
    const validIncrement = !incrementText || scaledValue(initial, component.increment, 1) !== null;
    const invalidResistance = component.kind === "resistance" && (!Number.isInteger(Number(value)) || Number(value) < 0);
    return {
      ...component, value,
      error: value === null || !validIncrement ? "Incompatible base and increase values."
        : invalidResistance ? "Resistance must be a nonnegative whole number." : "",
    };
  });
  return { definition, level, components };
}

export function abilityResistance(data, effect) {
  const source = effect.abilitySource;
  if (!source) return null;
  const ability = (data[source.collection] || []).find((item) => item.id === source.abilityId);
  if (!ability) return { error: "Source ability is unavailable." };
  const result = calculateAbility(data, ability);
  if (result.error) return { error: result.error };
  const component = result.components.find((item) => item.id === source.componentId && item.kind === "resistance");
  if (!component || component.error || component.value === "" || !Number.isFinite(Number(component.value)) || Number(component.value) < 0) {
    return { error: component?.error || "Source resistance is unavailable or invalid." };
  }
  return { id: effect.id, type: component.label, value: component.value, source: effect.name };
}

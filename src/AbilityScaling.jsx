import React from "react";
import { abilityDefinition, calculateAbility } from "./abilityScaling.js";
import { createId } from "./pf2Data";

export function newAbility(mode = "spell", fields = {}) {
  return {
    mode, base: 1, actionCost: fields["Action Cost"] || "", duration: fields.Duration || "", components: [],
  };
}

export function AbilityEditor({ value, onChange }) {
  const update = (patch) => onChange({ ...value, ...patch });
  const updateComponent = (index, patch) => update({
    components: value.components.map((component, i) => i === index ? { ...component, ...patch } : component),
  });
  return (
    <div className="ability-editor">
      <div className="form-grid">
        <label>Scaling basis
          <select aria-label="Scaling basis" value={value.mode} onChange={(event) => update({ mode: event.target.value })}>
            <option value="spell">Spell: selected rank</option>
            <option value="cantrip">Cantrip: automatic rank</option>
            <option value="focus">Focus spell: automatic rank</option>
            <option value="impulse">Impulse: character level</option>
          </select>
        </label>
        <label>Base level or rank
          <input aria-label="Base level or rank" type="number" min="1" value={value.base}
            onChange={(event) => update({ base: event.target.value })} />
        </label>
        <label>Action cost
          <input aria-label="Ability action cost" value={value.actionCost || ""} onChange={(event) => update({ actionCost: event.target.value })} />
        </label>
        <label>Duration
          <input aria-label="Ability duration" value={value.duration || ""} onChange={(event) => update({ duration: event.target.value })} />
        </label>
      </div>
      {(value.components || []).map((component, index) => (
        <fieldset key={component.id}>
          <legend>Scaling entry {index + 1}</legend>
          <div className="form-grid">
            <label>Label <input aria-label={`Scaling entry ${index + 1} label`} value={component.label}
              onChange={(event) => updateComponent(index, { label: event.target.value })} placeholder="e.g. Healing or fire" /></label>
            <label>Kind <select aria-label={`Scaling entry ${index + 1} kind`} value={component.kind}
              onChange={(event) => updateComponent(index, { kind: event.target.value })}>
              <option value="value">Damage, healing, or other value</option>
              <option value="resistance">Resistance</option>
            </select></label>
            <label>Base value <input aria-label={`Scaling entry ${index + 1} base value`} value={component.base}
              onChange={(event) => updateComponent(index, { base: event.target.value })} placeholder="e.g. 1d8 or 2" /></label>
            <label>Increase every <input aria-label={`Scaling entry ${index + 1} interval`} type="number" min="1" value={component.interval}
              onChange={(event) => updateComponent(index, { interval: event.target.value })} placeholder="Levels or ranks" /></label>
            <label>Increase by <input aria-label={`Scaling entry ${index + 1} increase`} value={component.increment}
              onChange={(event) => updateComponent(index, { increment: event.target.value })} placeholder="e.g. 1d8 or 1" /></label>
          </div>
          {(component.changes || []).map((change, changeIndex) => (
            <div className="ability-change" key={change.id}>
              <label>At level/rank <input aria-label={`Entry ${index + 1} change ${changeIndex + 1} level`} type="number" min="1" value={change.at}
                onChange={(event) => updateComponent(index, { changes: component.changes.map((item, i) => i === changeIndex ? { ...item, at: event.target.value } : item) })} /></label>
              <label>Set value to <input aria-label={`Entry ${index + 1} change ${changeIndex + 1} value`} value={change.value}
                onChange={(event) => updateComponent(index, { changes: component.changes.map((item, i) => i === changeIndex ? { ...item, value: event.target.value } : item) })} /></label>
              <button type="button" className="remove-entry" aria-label={`Remove entry ${index + 1} change ${changeIndex + 1}`}
                onClick={() => updateComponent(index, { changes: component.changes.filter((_, i) => i !== changeIndex) })}>×</button>
            </div>
          ))}
          <button type="button" className="text-button" onClick={() => updateComponent(index, {
            changes: [...(component.changes || []), { id: createId("change"), at: "", value: "" }],
          })}>+ Add fixed-rank/level change</button>
          <button type="button" className="remove-entry" onClick={() => update({ components: value.components.filter((_, i) => i !== index) })}>Remove entry</button>
        </fieldset>
      ))}
      <button type="button" className="text-button" onClick={() => update({
        components: [...(value.components || []), { id: createId("scaling"), label: "", kind: "value", base: "", interval: "", increment: "", changes: [] }],
      })}>+ Add scaling entry</button>
      <p className="helper">Use a number or dice such as 1d8. Fixed changes replace the value at that level or rank; repeating increases restart there.</p>
    </div>
  );
}

export function AbilityPanel({ data, ability, collection, onChange }) {
  const definition = abilityDefinition(data, ability);
  const result = calculateAbility(data, ability);
  return (
    <div className="ability-panel">
      {definition && result.error && <p className="error" role="alert">{result.error}</p>}
      {!definition && <p className="helper">No scaling configured.</p>}
      {ability.scalingOverride ? (
        <details>
          <summary>Character scaling override</summary>
          <AbilityEditor value={ability.scalingOverride} onChange={(next) => onChange({ scalingOverride: next })} />
          <button type="button" className="secondary" onClick={() => onChange({ scalingOverride: null })}>Use catalog scaling</button>
        </details>
      ) : (
        <button type="button" className="text-button" onClick={() => onChange({
          scalingOverride: structuredClone(definition || newAbility(collection === "impulses" ? "impulse" : "spell", ability.importedFields)),
        })}>{definition ? "Customize scaling for this character" : "Configure scaling for this character"}</button>
      )}
    </div>
  );
}

import React, { useCallback, useEffect, useRef, useState } from "react";
import { defaultSchema } from "hast-util-sanitize";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, pointerWithin, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import GridLayout from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { AbilityEditor, AbilityPanel, newAbility } from "./AbilityScaling.jsx";
import { abilityComponentFields, abilityDefinition, abilityResistance, calculateAbility } from "./abilityScaling.js";
import {
  ABILITIES,
  DATA_GROUPS,
  DISPLAY_STYLES,
  BONUS_TYPES,
  DAMAGE_DICE,
  EQUIPMENT_CATEGORIES,
  FEAT_CATEGORIES,
  GRID_COLUMNS,
  GRID_ROW_HEIGHT,
  PROFICIENCY_RANKS,
  abilityModifier,
  attackDamageResult,
  baseMaximumHP,
  catalogDescription,
  catalogDetailFields,
  clampEffectMaximumHP,
  createId,
  createDefaultPanels,
  defaultWidget,
  getGroup,
  linkedActionFeat,
  linkedFeatActionCost,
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
  signed,
  weaponDamage,
  weaponDamageDie,
  withConditions,
} from "./pf2Data";

function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function CommaListInput({ label, value, placeholder, onCommit }) {
  const text = Array.isArray(value) ? value.join(", ") : value || "";
  const [draft, setDraft] = useState(text);

  useEffect(() => setDraft(text), [text]);

  return (
    <input
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => onCommit(draft.split(",").map((part) => part.trim()).filter(Boolean))}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function MarkdownNotes({ label, value, onChange }) {
  const [mode, setMode] = useState("split");
  const editorRef = useRef(null);
  const previewSchema = {
    ...defaultSchema,
    tagNames: [...(defaultSchema.tagNames || []), "details", "summary"],
    attributes: {
      ...defaultSchema.attributes,
      details: ["open"],
      summary: [],
    },
  };

  function insertMarkdown(snippet, selectionStartOffset = 0, selectionEndOffset = selectionStartOffset) {
    const editor = editorRef.current;
    const currentValue = value || "";
    const start = editor?.selectionStart ?? currentValue.length;
    const end = editor?.selectionEnd ?? currentValue.length;
    const nextValue = `${currentValue.slice(0, start)}${snippet}${currentValue.slice(end)}`;
    onChange(nextValue);
    setMode((current) => current === "preview" ? "split" : current);
    window.requestAnimationFrame(() => {
      editorRef.current?.focus();
      editorRef.current?.setSelectionRange(
        start + selectionStartOffset,
        start + selectionEndOffset,
      );
    });
  }

  function addCollapsibleSection() {
    const selected = editorRef.current?.value.slice(
      editorRef.current.selectionStart,
      editorRef.current.selectionEnd,
    ) || "Section content";
    const snippet = `<details>\n<summary>Section title</summary>\n\n${selected}\n\n</details>\n`;
    const titleStart = snippet.indexOf("Section title");
    insertMarkdown(snippet, titleStart, titleStart + "Section title".length);
  }

  return (
    <div className={`markdown-notes markdown-notes-${mode}`}>
      <div className="markdown-toolbar">
        <div className="markdown-view-modes" aria-label="Notes view">
          {[
            ["edit", "Write"],
            ["split", "Split"],
            ["preview", "Preview"],
          ].map(([nextMode, text]) => (
            <button
              type="button"
              className={mode === nextMode ? "active" : ""}
              aria-pressed={mode === nextMode}
              onClick={() => setMode(nextMode)}
              onMouseDown={(event) => event.stopPropagation()}
              key={nextMode}
            >
              {text}
            </button>
          ))}
        </div>
        <div className="markdown-insert-tools" aria-label="Insert Markdown">
          <button
            type="button"
            title="Insert table"
            onClick={() => insertMarkdown(
              "\n| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n",
              3,
              11,
            )}
            onMouseDown={(event) => event.stopPropagation()}
          >
            Table
          </button>
          <button
            type="button"
            title="Insert collapsible section"
            onClick={addCollapsibleSection}
            onMouseDown={(event) => event.stopPropagation()}
          >
            Collapse
          </button>
          <button
            type="button"
            title="Insert hard line break"
            onClick={() => insertMarkdown("  \n", 3)}
            onMouseDown={(event) => event.stopPropagation()}
          >
            Line break
          </button>
          <button
            type="button"
            title="Insert horizontal divider"
            onClick={() => insertMarkdown("\n\n---\n\n", 5)}
            onMouseDown={(event) => event.stopPropagation()}
          >
            Divider
          </button>
        </div>
      </div>
      <div className="markdown-content">
        {mode !== "preview" && (
          <textarea
            aria-label={label}
            className="markdown-editor"
            ref={editorRef}
            value={value || ""}
            placeholder="Write notes with Markdown…"
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {mode !== "edit" && (
          <div className="markdown-preview">
            {value
              ? (
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeRaw, [rehypeSanitize, previewSchema]]}
                >
                  {value}
                </ReactMarkdown>
              )
              : <p className="markdown-placeholder">Your Markdown preview will appear here.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function ConditionInput({ value, onCommit }) {
  const [draft, setDraft] = useState(value || "");
  useEffect(() => setDraft(value || ""), [value]);

  return (
    <div>
      <input
        aria-label="Condition"
        placeholder="e.g. Frightened 2"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          const condition = draft.trim();
          if (condition !== value) onCommit(condition);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      {/^(clumsy|drained|enfeebled|frightened|sickened|stupefied|stupified)$/i.test(draft.trim()) && (
        <p className="error">Add a condition value to apply its penalty.</p>
      )}
    </div>
  );
}

function InheritedTextInput({ label, value, inheritedValue, displayValue, warning, source, onChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  return (
    <div>
      <input
        aria-label={label}
        value={editing ? draft : displayValue ?? (value || inheritedValue)}
        onFocus={() => {
          setDraft(value || inheritedValue);
          setEditing(true);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
        onBlur={() => setEditing(false)}
      />
      {inheritedValue && <small className="damage-source">{value ? `Custom value; clear to use ${source}` : `From linked ${source}`}</small>}
      {warning && <small className="error" role="alert">{warning}</small>}
    </div>
  );
}

function SkillBonusEditor({ value, skills, onChange }) {
  const bonuses = value || [];
  const names = [...new Set(skills.map((skill) => skill.name?.trim()).filter(Boolean))];
  const update = (index, patch) => onChange(bonuses.map((bonus, i) => i === index ? { ...bonus, ...patch } : bonus));
  return (
    <details className="skill-bonuses">
      <summary>Skill modifiers ({bonuses.length})</summary>
      {bonuses.map((bonus, index) => (
        <div className="skill-bonus-row" key={bonus.id}>
          <select aria-label={`Skill modifier ${index + 1} target`} value={bonus.skill || ""}
            onChange={(event) => update(index, { skill: event.target.value })}>
            <option value="">Choose skill</option>
            <option value="*">All skills</option>
            {bonus.skill && bonus.skill !== "*" && !names.includes(bonus.skill)
              && <option value={bonus.skill}>{bonus.skill} (unavailable)</option>}
            {names.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <input type="number" aria-label={`Skill modifier ${index + 1} value`} value={bonus.value ?? ""}
            onChange={(event) => update(index, { value: event.target.value === "" ? "" : Number(event.target.value) })} />
          <select aria-label={`Skill modifier ${index + 1} type`} value={bonus.type || "item"}
            onChange={(event) => update(index, { type: event.target.value })}>
            {BONUS_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          <button type="button" className="remove-entry" aria-label={`Remove skill modifier ${index + 1}`}
            onClick={() => onChange(bonuses.filter((_, i) => i !== index))}>×</button>
        </div>
      ))}
      <button type="button" className="text-button"
        onClick={() => onChange([...bonuses, { id: createId("skill-bonus"), skill: "", value: 0, type: "item" }])}>
        + Add skill modifier
      </button>
    </details>
  );
}

function ResistanceEditor({ value, onChange }) {
  const resistances = value || [];
  const update = (index, patch) => onChange(resistances.map((resistance, i) =>
    i === index ? { ...resistance, ...patch } : resistance));
  return (
    <details className="skill-bonuses">
      <summary>Resistances ({resistances.length})</summary>
      {resistances.map((resistance, index) => (
        <div className="resistance-row" key={resistance.id}>
          <input aria-label={`Resistance ${index + 1} damage type`} value={resistance.type || ""}
            placeholder="Damage type / exceptions" onChange={(event) => update(index, { type: event.target.value })} />
          <input type="number" min="0" step="1" aria-label={`Resistance ${index + 1} value`}
            value={resistance.value ?? ""}
            onChange={(event) => update(index, { value: event.target.value === "" ? "" : Number(event.target.value) })} />
          <button type="button" className="remove-entry" aria-label={`Remove resistance ${index + 1}`}
            onClick={() => onChange(resistances.filter((_, i) => i !== index))}>×</button>
        </div>
      ))}
      <button type="button" className="text-button"
        onClick={() => onChange([...resistances, { id: createId("resistance"), type: "", value: "" }])}>
        + Add resistance
      </button>
    </details>
  );
}

function ResistanceDisplay({ value }) {
  if (!value.length) return <span className="widget-value">None from equipped items</span>;
  return (
    <div className="resistance-list">
      {value.map((resistance, index) => {
        const valid = resistance.value !== "" && resistance.value != null
          && Number.isInteger(Number(resistance.value)) && Number(resistance.value) >= 0;
        return (
          <div key={`${resistance.id || "resistance"}-${index}`}>
            {resistance.type?.trim() || "Unspecified damage type"}: {valid ? resistance.value : "enter a nonnegative whole-number value"}
            {" "}({resistance.source})
          </div>
        );
      })}
    </div>
  );
}

function InitiativeModifierEditor({ value, onChange }) {
  const modifiers = value || [];
  const update = (index, patch) => onChange(modifiers.map((modifier, i) => i === index ? { ...modifier, ...patch } : modifier));
  return (
    <details className="skill-bonuses">
      <summary>Initiative modifiers ({modifiers.length})</summary>
      {modifiers.map((modifier, index) => (
        <div className="skill-bonus-row" key={modifier.id}>
          <input aria-label={`Initiative modifier ${index + 1} source`} value={modifier.name || ""}
            placeholder="Source, e.g. feat" onChange={(event) => update(index, { name: event.target.value })} />
          <input type="number" aria-label={`Initiative modifier ${index + 1} value`} value={modifier.value ?? ""}
            onChange={(event) => update(index, { value: event.target.value === "" ? "" : Number(event.target.value) })} />
          <select aria-label={`Initiative modifier ${index + 1} type`} value={modifier.type || "status"}
            onChange={(event) => update(index, { type: event.target.value })}>
            {BONUS_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          <button type="button" className="remove-entry" aria-label={`Remove initiative modifier ${index + 1}`}
            onClick={() => onChange(modifiers.filter((_, i) => i !== index))}>×</button>
        </div>
      ))}
      <button type="button" className="text-button"
        onClick={() => onChange([...modifiers, { id: createId("initiative-modifier"), name: "", value: 0, type: "status" }])}>
        + Add initiative modifier
      </button>
    </details>
  );
}

function EffectModifierEditor({ value, data, onChange }) {
  const modifiers = value || [];
  const options = [
    { value: "", label: "Choose target" },
    { value: "ac", label: "Armor Class" },
    { value: "maximum-hp", label: "Maximum HP" },
    { value: "saves", label: "All saves" },
    ...["Fortitude", "Reflex", "Will"].map((name) => ({ value: `save:${name}`, label: `${name} save` })),
    { value: "perception", label: "Perception" },
    { value: "initiative", label: "Initiative" },
    { value: "attacks", label: "All attacks" },
    ...(data.attacks || []).filter((attack) => attack.id).map((attack) => ({
      value: `attack:${attack.id}`, label: `Attack: ${attack.name || "Unnamed attack"}`,
    })),
    ...(data.equipment || []).filter((item) => item.category === "Weapon" && item.id).map((item) => ({
      value: `weapon-damage:${item.id}`, label: `Weapon damage die: ${item.name || "Unnamed weapon"}`,
    })),
    { value: "skills", label: "All skills" },
    ...(data.skills || []).filter((skill) => skill.id).map((skill) => ({
      value: `skill:${skill.id}`, label: `Skill: ${skill.name || "Unnamed skill"}`,
    })),
  ];
  const update = (index, patch) => onChange(modifiers.map((modifier, i) => i === index ? { ...modifier, ...patch } : modifier));
  const hasDieConflict = modifiers.some((modifier) => (modifier.target || "").startsWith("weapon-damage:")
    && weaponDamageDie(data, modifier.target.slice("weapon-damage:".length)).warning);
  return (
    <details className="skill-bonuses">
      <summary>
        Effect modifiers ({modifiers.length})
        {hasDieConflict && <span className="error" role="alert"> — Conflicting active damage dice; damage is unchanged.</span>}
      </summary>
      {modifiers.map((modifier, index) => (
        <div className={`skill-bonus-row${modifier.target === "maximum-hp" ? " hp-effect-row" : ""}`} key={modifier.id}>
          <select aria-label={`Effect modifier ${index + 1} target`} value={modifier.target || ""}
            onChange={(event) => {
              const target = event.target.value;
              const previousTarget = modifier.target || "";
              const changingDie = target.startsWith("weapon-damage:") !== previousTarget.startsWith("weapon-damage:");
              const changingHP = (target === "maximum-hp") !== (previousTarget === "maximum-hp");
              update(index, {
                target,
                ...(changingDie ? { value: "" } : {}),
                ...(changingDie || changingHP ? { type: target === "maximum-hp" ? "untyped" : "status", scale: "flat" } : {}),
              });
            }}>
            {modifier.target && !options.some((option) => option.value === modifier.target)
              && <option value={modifier.target}>Target unavailable</option>}
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          {(modifier.target || "").startsWith("weapon-damage:") ? (
            <>
              <select aria-label={`Effect modifier ${index + 1} damage die`} value={modifier.value ?? ""}
                onChange={(event) => update(index, { value: event.target.value === "" ? "" : Number(event.target.value) })}>
                <option value="">Choose die</option>
                {DAMAGE_DICE.map((die) => <option key={die} value={die}>d{die}</option>)}
              </select>
              <span>Damage die</span>
            </>
          ) : (
            <>
              <input type="number" aria-label={`Effect modifier ${index + 1} value`} value={modifier.value ?? ""}
                onChange={(event) => update(index, { value: event.target.value === "" ? "" : Number(event.target.value) })} />
              {modifier.target === "maximum-hp" && (
                <select aria-label={`Effect modifier ${index + 1} scaling`} value={modifier.scale || "flat"}
                  onChange={(event) => update(index, { scale: event.target.value })}>
                  <option value="flat">Flat</option>
                  <option value="per-level">Per level</option>
                </select>
              )}
              <select aria-label={`Effect modifier ${index + 1} type`} value={modifier.type || (modifier.target === "maximum-hp" ? "untyped" : "status")}
                onChange={(event) => update(index, { type: event.target.value })}>
                {modifier.target === "maximum-hp" && <option value="untyped">untyped</option>}
                {BONUS_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </>
          )}
          <button type="button" className="remove-entry" aria-label={`Remove effect modifier ${index + 1}`}
            onClick={() => onChange(modifiers.filter((_, i) => i !== index))}>×</button>
        </div>
      ))}
      <button type="button" className="text-button"
        onClick={() => onChange([...modifiers, { id: createId("effect-modifier"), target: "", value: 0, type: "status" }])}>
        + Add effect modifier
      </button>
    </details>
  );
}

function Panel({ panel, onEdit, children }) {
  return (
    <section className="panel">
      <header className="panel-header">
        <div>
          <h2>{panel.title}</h2>
          {panel.widgets?.length > 0 && (
            <p>{panel.widgets.map((widget) => getGroup(widget.source).label).join(" · ")}</p>
          )}
        </div>
        <div className="panel-tools">
          <button className="panel-edit" onClick={onEdit} onMouseDown={(event) => event.stopPropagation()}>Edit</button>
          <span className="drag-handle" title="Drag panel">::</span>
        </div>
      </header>
      <div className="panel-body" onMouseDown={(event) => event.stopPropagation()}>{children}</div>
    </section>
  );
}

function CollapsibleCard({ className = "", collapsedFields, expandedFields, expandedContent, actions, label }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={`${className}${collapsed ? " collapsed-card" : ""}`}>
      <div className="collapsible-card-fields">
        {collapsedFields}
        {!collapsed && expandedFields}
      </div>
      {!collapsed && expandedContent}
      <div className="collapsible-card-actions">
        <button
          type="button"
          className="card-collapse"
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Expand" : "Collapse"} ${label}`}
          title={`${collapsed ? "Expand" : "Collapse"} card`}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={() => setCollapsed((current) => !current)}
        >
          {collapsed ? "▸" : "▾"}
        </button>
        {actions}
      </div>
    </div>
  );
}

function SortableCard({ itemKey, label, children }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: itemKey });
  return (
    <div ref={setNodeRef} className={isDragging ? "sortable-card dragging-card" : "sortable-card"}
      style={{ transform: CSS.Transform.toString(transform), transition }}>
      {children(
        <button type="button" className="card-drag-handle" ref={setActivatorNodeRef}
          aria-label={`Reorder ${label}`} title="Drag to reorder; or use Space and arrow keys"
          {...attributes} {...listeners}>⋮⋮</button>
      )}
    </div>
  );
}

function SortableCardList({ entries, onReorder, children }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext sensors={sensors} collisionDetection={(args) => {
      const pointed = pointerWithin(args);
      return pointed.length ? pointed : closestCenter(args);
    }}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id) onReorder(active.id, over.id);
      }}>
      <SortableContext items={entries.map((entry) => entry.key)} strategy={rectSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

function initialCharacterData() {
  return {
    name: "Unknown",
    level: 1,
    ancestry: "",
    heritage: "",
    background: "",
    archetype: "",
    deity: "",
    class: "",
    speed: 25,
    languages: [],
    abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
    proficiency: {
      Fortitude: "trained",
      Reflex: "trained",
      Will: "trained",
      Perception: "trained",
      AC: "trained",
      Attack: "trained",
      ClassDC: "trained",
      Spell: "trained",
      Weapon: "trained",
    },
    health: { current: 10, temporary: 0, maximum: 10, ancestryHp: null, classHpPerLevel: null },
    initiative: { source: "perception", baseOverride: "", modifiers: [] },
    conditions: [],
    attacks: [],
    actions: [],
    tactics: [],
    feats: [],
    spells: [],
    impulses: [],
    items: [],
    equipment: [],
    skills: [],
    classResources: [],
    effects: [],
    notes: "",
  };
}

function hydrateCharacter(character) {
  const defaults = initialCharacterData();
  const rawData = character.data || {};
  const data = {
    ...defaults,
    ...rawData,
    abilities: { ...defaults.abilities, ...rawData.abilities },
    proficiency: { ...defaults.proficiency, ...rawData.proficiency },
    health: { ...defaults.health, ...rawData.health },
    initiative: { ...defaults.initiative, ...rawData.initiative },
  };
  data.name = data.name || character.name || "Unknown";
  for (const key of ["conditions", "attacks", "actions", "tactics", "feats", "spells", "impulses", "items", "equipment", "skills", "classResources", "effects"]) {
    if (!Array.isArray(data[key])) data[key] = [];
  }
  data.tactics = data.tactics.map((tactic) => ({
    ...tactic,
    selectedToday: Boolean(tactic.selectedToday),
  }));
  for (const key of ["attacks", "skills", "spells", "impulses"]) {
    data[key] = data[key].map((item) => item.id ? item : { ...item, id: createId(key.slice(0, -1)) });
  }
  data.dashboardPanels = data.dashboardPanels || createDefaultPanels(data.panelConfig);
  data.dashboardPanels = data.dashboardPanels.map((panel) => ({
    ...panel,
    widgets: (panel.widgets || []).map((widget) => widget.source === "tactics"
      ? {
        ...widget,
        fields: [...new Set(["selectedToday", ...(widget.fields || [])])],
        ...(widget.display === "cards"
          ? { collapsedFields: [...new Set([...(widget.collapsedFields || []), "selectedToday"])] }
          : {}),
      }
      : widget),
  }));
  if (!data.notesPanelAdded && !data.dashboardPanels.some((panel) =>
    panel.widgets?.some((widget) => widget.source === "notes"))) {
    const notesPanel = createDefaultPanels().find((panel) => panel.id === "notes");
    if (notesPanel) data.dashboardPanels = [...data.dashboardPanels, notesPanel];
  }
  data.notesPanelAdded = true;
  return normalizeCharacter({ ...character, name: data.name, data: prepareAbilityFields(prepareEquipmentIds(prepareSkills(prepareClassDCField(prepareDeityField(prepareResistanceFields(prepareInitiativeFields(prepareAttackDamageFields(prepareAttackMapFields(prepareActionFields(data)))))))))) });
}

function displayValue(descriptor, value) {
  if (descriptor.format) return descriptor.format(value);
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return `${value}${descriptor.suffix || ""}`;
}

function catalogDetails(item, entries, catalogReady) {
  const fields = catalogDetailFields(item, entries);
  const unavailable = catalogReady && item.catalogId && !entries.some((entry) => entry.id === item.catalogId);
  const sourceUrl = /^https?:\/\//i.test(item?.sourceUrl || "") ? item.sourceUrl : "";
  if (Object.keys(fields).length === 0 && !unavailable && !sourceUrl) return null;
  return (
    <details className="catalog-entry-details">
      <summary>Imported catalog details</summary>
      {unavailable && <p>Catalog entry unavailable; showing saved character details.</p>}
      {sourceUrl && <p><a href={sourceUrl} target="_blank" rel="noopener noreferrer">Read the source</a></p>}
      <dl>
        {Object.entries(fields).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function actionFeatDetails(data, action, entries, catalogReady) {
  if (!action?.featId) return null;
  const feat = linkedActionFeat(data, action);
  if (!feat) return <p className="helper catalog-entry-details">Linked feat is unavailable. Choose another feat or clear the link.</p>;
  const description = catalogDescription(feat, entries);
  const originalDescription = Object.entries(feat.importedFields || {})
    .find(([label]) => label.trim().toLowerCase() === "description")?.[1];
  const shownDescription = description === undefined ? feat.description : description;
  const characterNotes = description !== undefined && feat.description && feat.description !== originalDescription
    ? feat.description : "";
  const fields = Object.entries(feat.importedFields || {})
    .filter(([label, value]) => label.trim().toLowerCase() !== "description" || (description === undefined && value !== feat.description));
  const unavailable = catalogReady && feat.catalogId && description === undefined;
  return (
    <details className="catalog-entry-details">
      <summary>Feat details: {feat.name || "Unnamed feat"}</summary>
      {unavailable && <p>Catalog entry unavailable; showing saved character details.</p>}
      {shownDescription && <p>{shownDescription}</p>}
      {characterNotes && <p><strong>Character notes:</strong> {characterNotes}</p>}
      {fields.length > 0 ? (
        <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
      ) : !shownDescription && !characterNotes && <p>No feat details recorded.</p>}
    </details>
  );
}

function CatalogManager({ entries, onEntriesChange, onLoadError, onJumpToTop }) {
  const [draft, setDraft] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [editError, setEditError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const editorNameRef = useRef(null);

  useEffect(() => {
    if (draft?.id) editorNameRef.current?.focus();
  }, [draft?.id]);

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        const response = await fetch("/api/catalog");
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load the catalog.");
        if (active) {
          onEntriesChange(result);
          onLoadError("");
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadCatalog();
    return () => { active = false; };
  }, [onEntriesChange, onLoadError]);

  function editEntry(entry) {
    setError("");
    setEditError("");
    setSaveMessage("");
    setDeletingId(null);
    setDraft({
      ...entry,
      fields: Object.entries(entry.fields || {}).map(([label, value]) => ({ label, value })),
    });
  }

  function updateField(index, key, value) {
    setDraft((current) => ({
      ...current,
      fields: current.fields.map((field, fieldIndex) => fieldIndex === index ? { ...field, [key]: value } : field),
    }));
  }

  async function catalogResponseError(response, action) {
    if (response.status === 405) {
      return "The running server does not support catalog changes. Restart the local app and try again.";
    }
    if (response.headers.get("content-type")?.includes("application/json")) {
      const result = await response.json();
      if (result.error) return result.error;
    }
    return `Could not ${action} the catalog entry (HTTP ${response.status}).`;
  }

  async function saveEntry(event) {
    event.preventDefault();
    const labels = draft.fields.map((field) => field.label.trim());
    if (labels.some((label) => !label) || new Set(labels).size !== labels.length) {
      setEditError("Each field needs a unique, non-empty label.");
      return;
    }
    setBusy(true);
    setEditError("");
    try {
      const response = await fetch(`/api/catalog/${encodeURIComponent(draft.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          category: draft.category,
          sourceUrl: draft.sourceUrl || null,
          fields: Object.fromEntries(draft.fields.map((field, index) => [labels[index], field.value])),
          ability: draft.ability ?? null,
        }),
      });
      if (!response.ok) throw new Error(await catalogResponseError(response, "update"));
      const result = await response.json();
      onEntriesChange((current) => current.map((entry) => entry.id === result.id ? result : entry));
      setDraft(null);
      setSaveMessage(`Saved "${result.name}" to the catalog. Linked descriptions update; other character fields stay unchanged.`);
    } catch (saveError) {
      setEditError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntry(id) {
    setBusy(true);
    setError("");
    setSaveMessage("");
    try {
      const response = await fetch(`/api/catalog/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(await catalogResponseError(response, "delete"));
      }
      onEntriesChange((current) => current.filter((entry) => entry.id !== id));
      setDeletingId(null);
      if (draft?.id === id) setDraft(null);
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="catalog-manager" aria-labelledby="catalog-heading">
      <h2 id="catalog-heading">Content catalog</h2>
      <p className="helper">Linked descriptions update automatically. Other character fields stay unchanged.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {loading ? <p>Loading catalog…</p> : entries.length === 0 && !error ? <p>No saved entries yet.</p> : null}
      {!loading && (
        <div className="catalog-list">
          {entries.map((entry) => (
            <article className="catalog-list-item" key={entry.id}>
              <div>
                <strong>{entry.name}</strong>
                <span>{entry.category} · {entry.id}</span>
                {entry.sourceUrl && <span>{entry.sourceUrl}</span>}
              </div>
              {deletingId === entry.id ? (
                <div className="catalog-actions">
                  <span>Delete this entry?</span>
                  <button type="button" className="secondary" disabled={busy} onClick={() => setDeletingId(null)}>Cancel</button>
                  <button type="button" className="danger-button" disabled={busy} onClick={() => deleteEntry(entry.id)}>Confirm delete</button>
                </div>
              ) : (
                <div className="catalog-actions">
                  <button type="button" className="secondary" disabled={busy} aria-label={`Edit ${entry.name} (${entry.id})`} onClick={() => editEntry(entry)}>Edit</button>
                  <button type="button" className="danger-button" disabled={busy} aria-label={`Delete ${entry.name} (${entry.id})`} onClick={() => { setError(""); setDeletingId(entry.id); }}>Delete</button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {draft && (
        <form className="catalog-editor" onSubmit={saveEntry}>
          <h3>Edit catalog entry</h3>
          <div className="form-grid">
            <Field label="Name">
              <input ref={editorNameRef} required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </Field>
            <Field label="Category">
              <select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                {["item", "spell", "impulse", "feat", "action", "tactic", "condition"].map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Source URL">
            <input value={draft.sourceUrl || ""} onChange={(event) => setDraft({ ...draft, sourceUrl: event.target.value })} />
          </Field>
          <div className="field-editor">
            {draft.fields.map((field, index) => (
              <div className="field-editor-row" key={index}>
                <input aria-label={`Field ${index + 1} label`} value={field.label} onChange={(event) => updateField(index, "label", event.target.value)} placeholder="Label" />
                <textarea aria-label={`Field ${index + 1} value`} value={field.value} onChange={(event) => updateField(index, "value", event.target.value)} />
                <button className="icon-button" type="button" aria-label={`Remove field ${index + 1}`} onClick={() => setDraft({ ...draft, fields: draft.fields.filter((_, fieldIndex) => fieldIndex !== index) })}>×</button>
              </div>
            ))}
          </div>
          {["spell", "impulse", "feat"].includes(draft.category) && (
            <section>
              <h4>Spell or impulse scaling</h4>
              {draft.ability ? (
                <>
                  <AbilityEditor value={draft.ability} onChange={(ability) => setDraft({ ...draft, ability })} />
                  <button type="button" className="secondary" onClick={() => setDraft({ ...draft, ability: null })}>Remove scaling</button>
                </>
              ) : (
                <button type="button" className="secondary" onClick={() => setDraft({
                  ...draft,
                  ability: newAbility(draft.category === "spell" ? "spell" : "impulse", Object.fromEntries(draft.fields.map((field) => [field.label, field.value]))),
                })}>Configure scaling</button>
              )}
            </section>
          )}
          {editError && <p className="error" role="alert">{editError}</p>}
          <div className="catalog-actions">
            <button type="button" className="secondary" onClick={() => setDraft({ ...draft, fields: [...draft.fields, { label: "", value: "" }] })}>+ Add field</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
            <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      )}
      {saveMessage && <p className="catalog-save-message" role="status">{saveMessage}</p>}
      <button type="button" className="primary catalog-top-button" onClick={onJumpToTop}>Jump to top</button>
    </section>
  );
}

export default function App() {
  const [characters, setCharacters] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogLoadError, setCatalogLoadError] = useState("");
  const [character, setCharacterState] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [editingPanelId, setEditingPanelId] = useState(null);
  const [panelDraft, setPanelDraft] = useState(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importUrl, setImportUrl] = useState("");
  const [importCategory, setImportCategory] = useState("item");
  const [importError, setImportError] = useState("");
  const catalogRequest = useRef(0);
  const homeHeadingRef = useRef(null);

  function setCharacter(update) {
    setCharacterState((current) => {
      const next = typeof update === "function" ? update(current) : update;
      if (!current || !next || current.id !== next.id) return next;
      const nextData = clampEffectMaximumHP(current.data, next.data);
      return nextData === next.data ? next : { ...next, data: nextData };
    });
  }

  const refreshCatalog = useCallback(async () => {
    const request = ++catalogRequest.current;
    try {
      const response = await fetch("/api/catalog");
      if (!response.ok) throw new Error("Could not load the content catalog.");
      const entries = await response.json();
      if (request === catalogRequest.current) {
        setCatalogEntries(entries);
        setCatalogLoadError("");
      }
    } catch (error) {
      if (request === catalogRequest.current) setCatalogLoadError(error.message);
    } finally {
      if (request === catalogRequest.current) setCatalogReady(true);
    }
  }, []);

  useEffect(() => {
    fetch("/api/characters")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load characters.");
        return response.json();
      })
      .then(setCharacters)
      .catch(() => setCharacters([]));
    refreshCatalog();
    window.addEventListener("focus", refreshCatalog);
    return () => window.removeEventListener("focus", refreshCatalog);
  }, [refreshCatalog]);

  useEffect(() => {
    if (!character) return undefined;
    setSaving(true);
    setSaveError("");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/characters/${character.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: character.name, data: character.data, layout: character.layout }),
        });
        if (!response.ok) throw new Error("Could not save this character.");
        setCharacters((current) =>
          current.map((item) => (item.id === character.id
            ? { ...item, name: character.name, updatedAt: new Date().toISOString() }
            : item)),
        );
        setSaving(false);
      } catch (error) {
        setSaveError(error instanceof TypeError
          ? "Can't reach the local app. Make sure `python app.py` is running."
          : error.message);
        setSaving(false);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [character]);

  const data = character ? { ...character.data, abilityCatalog: catalogEntries } : null;
  const panels = data?.dashboardPanels || [];
  const layout = character?.layout || [];
  const level = Number(data?.level || 1);

  async function createCharacter() {
    const response = await fetch("/api/characters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Unknown" }),
    });
    if (!response.ok) throw new Error("Could not create a character.");
    const created = hydrateCharacter(await response.json());
    setCharacters((current) => [created, ...current]);
    setCharacter(created);
  }

  async function openCharacter(id) {
    refreshCatalog();
    const response = await fetch(`/api/characters/${id}`);
    if (!response.ok) throw new Error("Could not load this character.");
    setCharacter(hydrateCharacter(await response.json()));
  }

  function updateData(path, value) {
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const parts = path.split(".");
      let target = next.data;
      for (let index = 0; index < parts.length - 1; index += 1) {
        target[parts[index]] ??= {};
        target = target[parts[index]];
      }
      target[parts.at(-1)] = value;
      if (path === "level" || path === "abilities.CON" || path === "health.ancestryHp" || path === "health.classHpPerLevel") {
        next.data.health.maximum = baseMaximumHP(next.data);
      }
      if (path === "name") next.name = value || "Unknown";
      return next;
    });
  }

  function addCatalogSpell(entryId) {
    const entry = catalogEntries.find((item) => item.id === entryId);
    if (!entry || entry.category !== "spell") return;
    const importedFields = entry.fields || {};
    const spell = {
      id: createId("spell"),
      name: entry.name,
      description: importedFields.Description || "",
      catalogId: entry.id,
      sourceUrl: entry.sourceUrl,
      importedFields,
      scalingSnapshot: entry.ability || null,
    };
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      next.data.spells = [...(next.data.spells || []), spell];
      return next;
    });
  }

  function addImpulse(entry) {
    const importedFields = entry.fields || {};
    const impulse = {
      id: createId("impulse"), name: entry.name, description: importedFields.Description || entry.description || "",
      catalogId: entry.id, sourceUrl: entry.sourceUrl, importedFields, scalingSnapshot: entry.ability || null,
    };
    setCharacter((current) => current && ({
      ...current, data: { ...current.data, impulses: [...(current.data.impulses || []), impulse] },
    }));
  }

  function updateAbility(collection, index, patch) {
    setCharacter((current) => {
      if (!current) return current;
      const entries = current.data[collection].map((item, i) => i === index ? { ...item, ...patch } : item);
      return { ...current, data: { ...current.data, [collection]: entries } };
    });
  }

  function applyAbilityResistance(collection, ability, component, definition) {
    setCharacter((current) => {
      if (!current) return current;
      const source = { collection, abilityId: ability.id, componentId: component.id };
      const existing = (current.data.effects || []).find((effect) =>
        effect.abilitySource?.collection === collection && effect.abilitySource?.abilityId === ability.id
        && effect.abilitySource?.componentId === component.id);
      const effect = {
        ...existing, id: existing?.id || createId("effect"), name: `${ability.name || "Ability"}: ${component.label}`,
        active: true, duration: definition.duration || "", abilitySource: source,
      };
      const effects = existing
        ? current.data.effects.map((item) => item.id === existing.id ? effect : item)
        : [...(current.data.effects || []), effect];
      return { ...current, data: { ...current.data, effects } };
    });
  }

  function addCatalogEntry(entryId, collection) {
    const entry = catalogEntries.find((item) => item.id === entryId);
    const expectedCategory = {
      feats: "feat",
      equipment: "item",
      conditions: "condition",
      tactics: "tactic",
    }[collection];
    if (!expectedCategory || !entry || entry.category !== expectedCategory) return;

    const importedFields = entry.fields || {};
    const getField = (...labels) => {
      const labelSet = new Set(labels.map((label) => label.toLowerCase()));
      const match = Object.entries(importedFields).find(([label]) => labelSet.has(label.toLowerCase()));
      return String(match?.[1] ?? "");
    };
    const getNumber = (...labels) => getField(...labels).match(/-?\d+(?:\.\d+)?/)?.[0];
    let characterEntry;

    if (collection === "conditions") {
      characterEntry = { id: createId("condition"), name: entry.name };
    } else if (collection === "tactics") {
      characterEntry = {
        id: createId("tactic"),
        name: entry.name,
        selectedToday: false,
        actionCost: getField("Action Cost", "Actions", "Action"),
        description: getField("Description"),
      };
    } else if (collection === "feats") {
      const categoryCandidates = [
        getField("Category", "Feat Category", "Feat Type", "Type"),
        getField("Traits"),
      ].flatMap((value) => value.split(/[,\s]+/));
      const category = categoryCandidates
        .map((value) => FEAT_CATEGORIES.find((candidate) => candidate.toLowerCase() === value.toLowerCase()))
        .find(Boolean) || "Class";
      const levelText = getField("Level").match(/\d+/)?.[0];
      characterEntry = {
        id: createId("feat"),
        name: entry.name,
        category,
        level: levelText ? Number(levelText) : "",
        description: getField("Description"),
      };
    } else {
      const type = getField("Category", "Item Category", "Item Type", "Type").toLowerCase();
      const category = EQUIPMENT_CATEGORIES.find((candidate) => type.includes(candidate.toLowerCase())) || "Other";
      characterEntry = {
        id: createId("equipment"),
        name: entry.name,
        category,
        equipped: true,
        damage: getField("Damage"),
        attackBonus: Number(getNumber("Attack Bonus")) || 0,
        attackBonusType: "item",
        acBonus: Number(getNumber("AC Bonus", "Armor Class Bonus")) || 0,
        acBonusType: "item",
        dexCap: getNumber("DEX Cap", "Dex Cap", "Dexterity Cap") || "",
        notes: getField("Description"),
      };
    }

    characterEntry.catalogId = entry.id;
    characterEntry.sourceUrl = entry.sourceUrl;
    characterEntry.importedFields = importedFields;
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const entries = [...(next.data[collection] || []), characterEntry];
      if (collection === "conditions") next.data = withConditions(next.data, entries);
      else next.data[collection] = entries;
      return next;
    });
  }

  function updateCollection(source, index, fieldId, value) {
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const entries = [...(next.data[source] || [])];
      if (source === "conditions") {
        entries[index] = typeof entries[index] === "string" ? value : { ...entries[index], name: value };
      }
      else if (source === "spells" && fieldId === "description" && entries[index].importedFields?.Description !== undefined) {
        entries[index] = {
          ...entries[index],
          description: value,
          importedFields: { ...entries[index].importedFields, Description: value },
        };
      } else {
        entries[index] = { ...entries[index], [fieldId]: value };
        if (source === "attacks" && ["type", "weaponId", "finesse"].includes(fieldId) && !["CON", "INT"].includes(entries[index].ability)) {
          entries[index].ability = "";
        }
      }
      if (source === "conditions") next.data = withConditions(next.data, entries);
      else next.data[source] = entries;
      return next;
    });
  }

  function updateImportedSpellField(index, fieldName, value) {
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const spells = [...(next.data.spells || [])];
      const spell = spells[index];
      spell.importedFields = { ...spell.importedFields, [fieldName]: value };
      spells[index] = spell;
      next.data.spells = spells;
      return next;
    });
  }

  function addCollectionItem(source) {
    const item = {
      conditions: "",
      attacks: { id: createId("attack"), name: "", type: "", weaponId: "", ability: "", finesse: "", agile: "", proficiency: "", damage: "", otherBonus: 0 },
      actions: { id: createId("action"), name: "", featId: "", actionCost: "", description: "" },
      tactics: { id: createId("tactic"), name: "", selectedToday: false, actionCost: "", description: "" },
      feats: { id: createId("feat"), name: "", category: "Class", level, description: "" },
      equipment: { id: createId("equipment"), name: "", category: "Other", equipped: true, damage: "", attackBonus: 0, attackBonusType: "item", acBonus: 0, acBonusType: "item", dexCap: "", notes: "" },
      spells: { id: createId("spell"), name: "", description: "" },
      impulses: { id: createId("impulse"), name: "", description: "" },
      items: { id: createId("item"), name: "", description: "" },
      skills: { id: createId("skill"), name: "", ability: "INT", proficiency: "untrained" },
      classResources: { id: createId("resource"), name: "", current: 0, maximum: 0, notes: "" },
      effects: { id: createId("effect"), name: "", active: false, catalogId: "", description: "", duration: "", modifiers: [] },
    }[source];
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      next.data[source] = [...(next.data[source] || []), item];
      return next;
    });
  }

  function removeCollectionItem(source, index) {
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const entries = (next.data[source] || []).filter((_, itemIndex) => itemIndex !== index);
      if (source === "conditions") next.data = withConditions(next.data, entries);
      else next.data[source] = entries;
      return next;
    });
  }

  function openPanelEditor(panel) {
    setEditingPanelId(panel.id);
    setPanelDraft(structuredClone(panel));
  }

  function updatePanelDraft(patch) {
    setPanelDraft((current) => ({ ...current, ...patch }));
  }

  function updateDraftWidget(index, patch) {
    setPanelDraft((current) => ({
      ...current,
      widgets: current.widgets.map((widget, widgetIndex) => widgetIndex === index
        ? { ...widget, ...patch }
        : widget),
    }));
  }

  function updateDraftWidgetFields(index, fields) {
    setPanelDraft((current) => ({
      ...current,
      widgets: current.widgets.map((widget, widgetIndex) => {
        if (widgetIndex !== index) return widget;
        const selectedCollapsedFields = widget.collapsedFields?.filter((fieldId) =>
          fields.includes(fieldId) || (fieldId.startsWith("abilityValue:") && fields.includes("abilityValues")));
        return {
          ...widget,
          fields,
          ...(widget.collapsedFields
            ? { collapsedFields: selectedCollapsedFields?.length ? selectedCollapsedFields : fields.slice(0, 1) }
            : {}),
        };
      }),
    }));
  }

  function changeDraftWidgetSource(index, source) {
    const nextWidget = defaultWidget(source);
    updateDraftWidget(index, { ...nextWidget, id: panelDraft.widgets[index].id, cardOrder: undefined, hiddenAbilityFields: undefined });
  }

  function addWidgetToDraft() {
    setPanelDraft((current) => ({
      ...current,
      widgets: [...current.widgets, defaultWidget(DATA_GROUPS[0].id)],
    }));
  }

  function removeDraftWidget(index) {
    setPanelDraft((current) => ({
      ...current,
      widgets: current.widgets.filter((_, widgetIndex) => widgetIndex !== index),
    }));
  }

  function savePanelEditor() {
    setCharacter((current) => ({
      ...current,
      data: {
        ...current.data,
        dashboardPanels: current.data.dashboardPanels.map((panel) => panel.id === editingPanelId
          ? { ...panelDraft, title: panelDraft.title.trim() || "Untitled panel" }
          : panel),
      },
    }));
    setEditingPanelId(null);
    setPanelDraft(null);
  }

  function removePanel() {
    setCharacter((current) => ({
      ...current,
      data: {
        ...current.data,
        dashboardPanels: current.data.dashboardPanels.filter((panel) => panel.id !== editingPanelId),
      },
      layout: current.layout.filter((item) => item.i !== editingPanelId),
    }));
    setEditingPanelId(null);
    setPanelDraft(null);
  }

  function addPanel() {
    const panel = { id: createId("panel"), title: "New panel", widgets: [] };
    setCharacter((current) => {
      const bottom = current.layout.reduce((maxY, item) => Math.max(maxY, item.y + item.h), 0);
      return {
        ...current,
        data: { ...current.data, dashboardPanels: [...current.data.dashboardPanels, panel] },
        layout: [...current.layout, { i: panel.id, x: 0, y: bottom, w: 12, h: 8 }],
      };
    });
    setEditingPanelId(panel.id);
    setPanelDraft(panel);
  }

  function onLayoutChange(nextLayout) {
    setCharacter((current) => current ? { ...current, layout: nextLayout } : current);
  }

  function updateField(group, descriptor, item, index, value) {
    if (group.kind === "collection") {
      updateCollection(group.collection, index, descriptor.id, value);
    } else {
      updateData(descriptor.path, value);
    }
  }

  function renderFieldEditor(group, descriptor, item, index) {
    const value = readFieldValue(group, descriptor, data, item);
    if (["spells", "impulses"].includes(group.collection) && descriptor.id.startsWith("ability")) {
      const definition = abilityDefinition(data, item);
      if (descriptor.id === "abilityActionCost") return <span className="widget-value">{definition?.actionCost || item.importedFields?.["Action Cost"] || "—"}</span>;
      if (descriptor.id === "abilityDuration") return <span className="widget-value">{definition?.duration || item.importedFields?.Duration || "—"}</span>;
      const result = calculateAbility(data, item);
      if (descriptor.id === "abilityLevel") {
        if (!definition && group.collection === "impulses") return <span className="widget-value">{data.level || "—"}</span>;
        return definition?.mode === "spell" ? (
          <input aria-label={`Casting rank for ${item.name || "spell"}`} type="number" min="1" max="10"
            value={item.castRank ?? ""} onChange={(event) => updateAbility(group.collection, index, { castRank: event.target.value })} />
        ) : <span className="widget-value">{result.level ?? "—"}</span>;
      }
      if (descriptor.abilityId) {
        if (descriptor.abilityId !== item.id) return null;
        const component = result.components?.find((entry) => entry.id === descriptor.componentId);
        return (
          <div className="ability-result">
            <span>{component?.error || component?.value || result.error || "—"}</span>
            {component?.kind === "resistance" && !component.error && component.value !== ""
              && Number.isInteger(Number(component.value)) && Number(component.value) >= 0 && (
              <button type="button" className="text-button"
                onClick={() => applyAbilityResistance(group.collection, item, component, definition)}>Apply to character</button>
            )}
          </div>
        );
      }
    }
    if (descriptor.editor === "effect-catalog") {
      const entries = catalogEntries.filter((entry) => ["feat", "item", "spell"].includes(entry.category));
      return (
        <select aria-label={descriptor.label} value={value || ""}
          onChange={(event) => {
            const catalogId = event.target.value;
            const entry = entries.find((candidate) => candidate.id === catalogId);
            setCharacter((current) => {
              if (!current) return current;
              const next = structuredClone(current);
              next.data.effects[index] = {
                ...next.data.effects[index],
                catalogId,
                importedFields: entry ? { ...entry.fields } : {},
              };
              return next;
            });
          }}>
          <option value="">No catalog source</option>
          {value && !entries.some((entry) => entry.id === value)
            && <option value={value}>Linked catalog entry unavailable</option>}
          {entries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({entry.category})</option>)}
        </select>
      );
    }
    if (descriptor.editor === "effect-modifiers") {
      return <EffectModifierEditor value={value} data={data}
        onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)} />;
    }
    if (descriptor.editor === "initiative-modifiers") {
      return <InitiativeModifierEditor value={value}
        onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)} />;
    }
    if (descriptor.editor === "resistances") {
      return <ResistanceEditor value={value}
        onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)} />;
    }
    if (descriptor.editor === "resistance-display") {
      return <ResistanceDisplay value={value} />;
    }
    if (group.collection === "attacks" && descriptor.id === "damage") {
      const result = attackDamageResult(data, item);
      return (
        <InheritedTextInput
          label="Damage"
          value={item.damage || ""}
          inheritedValue={weaponDamage(data, item)}
          displayValue={result.damage}
          warning={result.warning}
          source="weapon"
          onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)}
        />
      );
    }
    if (group.collection === "attacks" && descriptor.id === "blastActions" && item.damageRule !== "elemental-blast") {
      return <span className="widget-value">—</span>;
    }
    if (group.collection === "actions" && descriptor.id === "actionCost") {
      return (
        <InheritedTextInput
          label="Action cost"
          value={item.actionCost || ""}
          inheritedValue={linkedFeatActionCost(data, item)}
          source="feat"
          onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)}
        />
      );
    }
    if (group.collection === "conditions" && descriptor.id === "name") {
      return <ConditionInput value={value} onCommit={(nextValue) => updateField(group, descriptor, item, index, nextValue)} />;
    }
    if (descriptor.editor === "skill-bonuses") {
      return <SkillBonusEditor value={value} skills={data.skills}
        onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)} />;
    }
    if (descriptor.editor === "text-list") {
      return (
        <CommaListInput
          label={descriptor.label}
          value={value}
          onCommit={(nextValue) => updateField(group, descriptor, item, index, nextValue)}
        />
      );
    }

    const onChange = (event) => {
      let nextValue = event.target.value;
      if (descriptor.editor === "number") nextValue = nextValue === "" ? "" : Number(nextValue);
      if (descriptor.editor === "checkbox") nextValue = event.target.checked;
      updateField(group, descriptor, item, index, nextValue);
    };

    if (!descriptor.editor) return <span className="widget-value">{displayValue(descriptor, value)}</span>;
    if (descriptor.editor === "select") {
      const options = typeof descriptor.options === "function" ? descriptor.options(data, item) : descriptor.options || [];
      return (
        <select aria-label={descriptor.label} value={value ?? ""} onChange={onChange}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      );
    }
    if (descriptor.editor === "checkbox") {
      return <input aria-label={descriptor.label} type="checkbox" checked={Boolean(value)} onChange={onChange} />;
    }
    if (descriptor.editor === "markdown") {
      return (
        <MarkdownNotes
          label={descriptor.label}
          value={value}
          onChange={(nextValue) => updateField(group, descriptor, item, index, nextValue)}
        />
      );
    }
    if (descriptor.editor === "textarea") {
      return <textarea aria-label={descriptor.label} value={value || ""} onChange={onChange} />;
    }
    return (
      <input
        aria-label={descriptor.label}
        type={descriptor.editor === "number" ? "number" : "text"}
        value={value ?? ""}
        onChange={onChange}
      />
    );
  }

  function renderWidgetField(group, descriptor, item, index, layoutStyle) {
    return (
      <div className={`widget-field widget-field-${layoutStyle}`} key={`${descriptor.id}-${index ?? "scalar"}`}>
        <span className="widget-field-label">{descriptor.valueLabel || descriptor.label}</span>
        {renderFieldEditor(group, descriptor, item, index)}
      </div>
    );
  }

  function renderAbilityPanel(collection, item, index) {
    return <AbilityPanel data={data} ability={item} collection={collection}
      onChange={(patch) => updateAbility(collection, index, patch)} />;
  }

  function selectedWidgetFields(group, widget) {
    return group.fields.flatMap((descriptor) => {
      if (!widget.fields.includes(descriptor.id)) return [];
      if (descriptor.id !== "abilityValues") return [descriptor];
      return abilityComponentFields(data, group.collection)
        .filter((entry) => !(widget.hiddenAbilityFields || []).includes(entry.id));
    });
  }

  function renderWidget(widget, panelId) {
    const group = getGroup(widget.source);
    const selectedFields = selectedWidgetFields(group, widget);
    const isMarkdownWidget = selectedFields.some((descriptor) => descriptor.editor === "markdown");
    const configuredCollapsedFields = widget.collapsedFields?.filter((fieldId) =>
      selectedFields.some((descriptor) => descriptor.id === fieldId));
    const collapsedFieldIds = configuredCollapsedFields?.length
      ? configuredCollapsedFields
      : selectedFields.slice(0, 1).map((descriptor) => descriptor.id);
    if (group.kind === "collection") {
      const entries = data[group.collection] || [];
      const cardEntries = widget.display === "cards" ? orderedCardEntries(entries, widget.cardOrder) : [];
      const isTable = widget.display === "table";
      const listEntries = widget.display === "cards" ? cardEntries : entries.map((item, index) => ({ item, index, key: item?.id || `${group.collection}-${index}` }));
      return (
        <section className={`data-widget collection-widget display-${widget.display}`} key={widget.id}>
          {entries.length === 0 && <p className="empty">No {group.label.toLowerCase()} yet</p>}
          {group.collection === "conditions" && (
            <p className="helper">Enter a condition and value, e.g. Frightened 2 or Drained 1. Press Enter or leave the field to apply. Only some condition effects are calculated automatically.</p>
          )}
          {isTable ? (
            <div className="widget-table-scroll">
              <table className="widget-table">
                <thead>
                  <tr>{selectedFields.map((descriptor) => <th key={descriptor.id}>{descriptor.label}</th>)}<th aria-label="Actions" /></tr>
                </thead>
                <tbody>
                  {entries.map((item, index) => (
                    <React.Fragment key={item?.id || `${group.collection}-${index}`}>
                      <tr>
                        {selectedFields.map((descriptor) => (
                          <td key={descriptor.id}>{renderFieldEditor(group, descriptor, item, index)}</td>
                        ))}
                        <td><button className="remove-entry" aria-label={`Remove ${group.label} entry`} onClick={() => removeCollectionItem(group.collection, index)}>×</button></td>
                      </tr>
                      {(item?.importedFields || item?.catalogId) && (
                        <tr className="catalog-entry-details-row">
                          <td colSpan={selectedFields.length + 1}>{catalogDetails(item, catalogEntries, catalogReady)}</td>
                        </tr>
                      )}
                      {["spells", "impulses"].includes(group.collection) && (
                        <tr><td colSpan={selectedFields.length + 1}>{renderAbilityPanel(group.collection, item, index)}</td></tr>
                      )}
                      {group.collection === "actions" && widget.fields.includes("featId") && item.featId && (
                        <tr className="catalog-entry-details-row">
                          <td colSpan={selectedFields.length + 1}>{actionFeatDetails(data, item, catalogEntries, catalogReady)}</td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <SortableCardList entries={cardEntries} onReorder={(activeKey, targetKey) => {
              setCharacter((current) => current && ({
                ...current,
                data: reorderCards(current.data, panelId, widget.id, activeKey, targetKey),
              }));
            }}>
            <div className={`collection-list list-${widget.display}`}>
              {listEntries.map(({ item, index, key }) => {
                const itemFields = selectedFields.filter((descriptor) => !descriptor.abilityId || descriptor.abilityId === item?.id);
                const fields = itemFields.map((descriptor) =>
                  renderWidgetField(group, descriptor, item, index, widget.display));
                const itemCollapsedIds = itemFields.some((descriptor) => collapsedFieldIds.includes(descriptor.id))
                  ? collapsedFieldIds : itemFields.slice(0, 1).map((descriptor) => descriptor.id);
                const collapsedFields = itemFields
                  .filter((descriptor) => itemCollapsedIds.includes(descriptor.id))
                  .map((descriptor) => fields[itemFields.indexOf(descriptor)]);
                const expandedFields = itemFields
                  .filter((descriptor) => !itemCollapsedIds.includes(descriptor.id))
                  .map((descriptor) => fields[itemFields.indexOf(descriptor)]);
                const className = `collection-item${(group.collection === "conditions" && item?.importedFields)
                  || (group.collection === "actions" && widget.fields.includes("featId") && item?.featId)
                  ? " catalog-condition" : ""}`;
                const expandedContent = (
                  <>
                    {["spells", "impulses"].includes(group.collection) && renderAbilityPanel(group.collection, item, index)}
                    {group.collection === "effects" && item.abilitySource && (
                      <p className={abilityResistance(data, item)?.error ? "error" : "helper"}>
                        {abilityResistance(data, item)?.error || "Resistance is linked to its source ability and updates with its level or rank."}
                      </p>
                    )}
                    {group.collection === "spells" && item.importedFields && (
                      <div className="imported-spell-fields">
                        {Object.entries(item.importedFields)
                          .filter(([label]) => label.toLowerCase() !== "description")
                          .map(([label, value]) => (
                            <label className="imported-spell-field" key={label}>
                              <span>{label}</span>
                              <textarea
                                aria-label={`Imported ${label}`}
                                value={value ?? ""}
                                onChange={(event) => updateImportedSpellField(index, label, event.target.value)}
                                placeholder={label.toLowerCase().includes("damage")
                                  ? "e.g. 4d6 fire; heightened +1: +1d6"
                                  : ""}
                              />
                            </label>
                          ))}
                      </div>
                    )}
                    {group.collection === "spells" && item.catalogId && catalogDetails({
                      ...item,
                      importedFields: Object.fromEntries(Object.entries(item.importedFields || {})
                        .filter(([label]) => label.trim().toLowerCase() === "description")),
                    }, catalogEntries, catalogReady)}
                    {["conditions", "feats", "equipment", "items", "actions", "tactics", "effects", "impulses"].includes(group.collection)
                      && catalogDetails(item, catalogEntries, catalogReady)}
                    {group.collection === "actions" && widget.fields.includes("featId")
                      && actionFeatDetails(data, item, catalogEntries, catalogReady)}
                  </>
                );
                const removeButton = (
                  <button
                    className="remove-entry"
                    aria-label={`Remove ${group.label} entry`}
                    onClick={() => removeCollectionItem(group.collection, index)}
                  >
                    ×
                  </button>
                );

                if (widget.display === "cards") {
                  return (
                    <SortableCard itemKey={key} label={`${(typeof item === "string" ? item : item?.name) || group.label} card`} key={key}>
                      {(handle) => (
                        <CollapsibleCard
                          className={className}
                          collapsedFields={<div className={`widget-fields display-${widget.display}`}>{collapsedFields}</div>}
                          expandedFields={<div className={`widget-fields display-${widget.display}`}>{expandedFields}</div>}
                          expandedContent={expandedContent}
                          actions={<>{handle}{removeButton}</>}
                          label={`${group.label} entry ${index + 1}`}
                        />
                      )}
                    </SortableCard>
                  );
                }

                return (
                  <article className={className} key={key}>
                    <div className={`widget-fields display-${widget.display}`}>{fields}</div>
                    {expandedContent}
                    {removeButton}
                  </article>
                );
              })}
            </div>
            </SortableCardList>
          )}
          {group.collection === "spells" && catalogEntries.some((entry) => entry.category === "spell") && (
            <label className="catalog-picker">
              <span>Add saved spell</span>
              <select
                aria-label="Add saved spell"
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) addCatalogSpell(event.target.value);
                  event.target.value = "";
                }}
              >
                <option value="">Choose from catalog…</option>
                {catalogEntries
                  .filter((entry) => entry.category === "spell")
                  .map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          )}
          {group.collection === "impulses" && (
            <label className="catalog-picker">
              <span>Add saved impulse</span>
              <select aria-label="Add saved impulse" defaultValue=""
                disabled={!catalogEntries.some((entry) => entry.category === "impulse")}
                onChange={(event) => {
                  const entry = catalogEntries.find((item) => item.id === event.target.value && item.category === "impulse");
                  if (entry) addImpulse(entry);
                  event.target.value = "";
                }}>
                <option value="">{catalogEntries.some((entry) => entry.category === "impulse")
                  ? "Choose from catalog…" : "Import an impulse to the catalog first"}</option>
                {catalogEntries.filter((entry) => entry.category === "impulse")
                  .map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          )}
          {group.collection === "conditions" && (
            <label className="catalog-picker">
              <span>Add saved condition</span>
              <select
                aria-label="Add saved condition"
                defaultValue=""
                disabled={!catalogEntries.some((entry) => entry.category === "condition")}
                onChange={(event) => {
                  if (event.target.value) addCatalogEntry(event.target.value, "conditions");
                  event.target.value = "";
                }}
              >
                <option value="">
                  {catalogEntries.some((entry) => entry.category === "condition")
                    ? "Choose from catalog…" : "Import a condition to the catalog first"}
                </option>
                {catalogEntries
                  .filter((entry) => entry.category === "condition")
                  .map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          )}
          {group.collection === "feats" && catalogEntries.some((entry) => entry.category === "feat") && (
            <label className="catalog-picker">
              <span>Add saved feat</span>
              <select
                aria-label="Add saved feat"
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) addCatalogEntry(event.target.value, "feats");
                  event.target.value = "";
                }}
              >
                <option value="">Choose from catalog…</option>
                {catalogEntries
                  .filter((entry) => entry.category === "feat")
                  .map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          )}
          {group.collection === "equipment" && catalogEntries.some((entry) => entry.category === "item") && (
            <label className="catalog-picker">
              <span>Add saved item</span>
              <select
                aria-label="Add saved item"
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) addCatalogEntry(event.target.value, "equipment");
                  event.target.value = "";
                }}
              >
                <option value="">Choose from catalog…</option>
                {catalogEntries
                  .filter((entry) => entry.category === "item")
                  .map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          )}
          {group.collection === "tactics" && (
            <label className="catalog-picker">
              <span>Add saved tactic</span>
              <select
                aria-label="Add saved tactic"
                defaultValue=""
                disabled={!catalogEntries.some((entry) => entry.category === "tactic")}
                onChange={(event) => {
                  if (event.target.value) addCatalogEntry(event.target.value, "tactics");
                  event.target.value = "";
                }}
              >
                <option value="">
                  {catalogEntries.some((entry) => entry.category === "tactic")
                    ? "Choose from catalog…" : "Import a tactic to the catalog first"}
                </option>
                {catalogEntries
                  .filter((entry) => entry.category === "tactic")
                  .map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
          )}
          <button className="text-button" onMouseDown={(event) => event.stopPropagation()} onClick={() => addCollectionItem(group.collection)}>
            + Add {{ classResources: "resource", equipment: "equipment", conditions: "condition" }[group.collection] || group.label.slice(0, -1) || "entry"}
          </button>
        </section>
      );
    }

    return (
      <section className={`data-widget scalar-widget display-${widget.display}${isMarkdownWidget ? " markdown-widget" : ""}`} key={widget.id}>
        {widget.display === "cards" && selectedFields.length > 0
          ? (
            <CollapsibleCard
              className="scalar-card"
              collapsedFields={(
                <div className={`widget-fields display-${widget.display}`}>
                  {selectedFields
                    .filter((descriptor) => collapsedFieldIds.includes(descriptor.id))
                    .map((descriptor) => renderWidgetField(group, descriptor, undefined, undefined, widget.display))}
                </div>
              )}
              expandedFields={(
                <div className={`widget-fields display-${widget.display}`}>
                  {selectedFields
                    .filter((descriptor) => !collapsedFieldIds.includes(descriptor.id))
                    .map((descriptor) => renderWidgetField(group, descriptor, undefined, undefined, widget.display))}
                </div>
              )}
              label={group.label}
            />
          ) : (
            <div className={`widget-fields display-${widget.display}`}>
              {selectedFields.map((descriptor) => renderWidgetField(group, descriptor, undefined, undefined, widget.display))}
            </div>
          )}
        {selectedFields.length === 0 && <p className="empty">Choose fields in the panel editor.</p>}
      </section>
    );
  }

  function renderConfiguredPanel(panel) {
    return (
      <div key={panel.id}>
        <Panel panel={panel} onEdit={() => openPanelEditor(panel)}>
          {panel.widgets.length === 0
            ? <p className="empty">Edit this panel to add data groups.</p>
            : panel.widgets.map((widget) => renderWidget(widget, panel.id))}
        </Panel>
      </div>
    );
  }

  async function runImport(event) {
    event.preventDefault();
    setImportError("");
    setImportResult(null);
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl, category: importCategory }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Import failed.");
      setImportResult(result);
    } catch (error) {
      setImportError(error.message);
    }
  }

  function updateImportedField(index, key, value) {
    setImportResult((current) => {
      const next = structuredClone(current);
      next.fields[index][key] = value;
      return next;
    });
  }

  async function saveImportedEntry() {
    if (!importResult) return;
    const fields = {};
    importResult.fields.forEach((field, index) => {
      fields[field.label?.trim() || `field-${index + 1}`] = field.value;
    });
    setImportError("");
    try {
      const response = await fetch("/api/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: importResult.title || "Imported entry",
          category: importResult.category,
          fields,
          sourceUrl: importResult.sourceUrl,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save the imported entry.");
      setCatalogEntries((current) => [result, ...current]);
      setImportOpen(false);
    } catch (error) {
      setImportError(error.message);
    }
  }

  function renderImportDialog() {
    if (!importOpen) return null;
    return (
      <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setImportOpen(false);
      }}>
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
          <header className="modal-header">
            <div>
              <span className="eyebrow">Content catalog</span>
              <h2 id="import-title">Import from URL</h2>
            </div>
            <button className="icon-button" onClick={() => setImportOpen(false)}>×</button>
          </header>
          <form onSubmit={runImport}>
            <div className="import-controls">
              <Field label="Category">
                <select value={importCategory} onChange={(event) => setImportCategory(event.target.value)}>
                  <option value="item">Item</option>
                  <option value="spell">Spell</option>
                  <option value="impulse">Impulse</option>
                  <option value="feat">Feat</option>
                  <option value="action">Action</option>
                  <option value="tactic">Tactic</option>
                  <option value="condition">Condition</option>
                </select>
              </Field>
              <Field label="Webpage URL">
                <input type="url" required value={importUrl} onChange={(event) => setImportUrl(event.target.value)} placeholder="https://2e.aonprd.com/..." />
              </Field>
              <button className="primary" type="submit">Fetch</button>
            </div>
          </form>
          {importError && <p className="error">{importError}</p>}
          {importResult && (
            <div className="import-result">
              <h3>{importResult.title || "Imported page"}</h3>
              <p className="helper">{importResult.sourceUrl}</p>
              <div className="field-editor">
                {importResult.fields.map((field, index) => (
                  <div className="field-editor-row" key={index}>
                    <input aria-label="Field label" value={field.label} onChange={(event) => updateImportedField(index, "label", event.target.value)} placeholder="Label" />
                    <textarea
                      aria-label="Field value"
                      value={field.value}
                      onChange={(event) => updateImportedField(index, "value", event.target.value)}
                      placeholder={field.label.trim().toLowerCase().includes("damage")
                        ? "e.g. 4d6 fire; heightened +1: +1d6"
                        : ""}
                    />
                    <button className="icon-button" type="button" onClick={() => setImportResult((current) => ({ ...current, fields: current.fields.filter((_, fieldIndex) => fieldIndex !== index) }))}>×</button>
                  </div>
                ))}
              </div>
              <button
                className="secondary add-import-field"
                type="button"
                onClick={() => setImportResult((current) => ({
                  ...current,
                  fields: [...current.fields, { label: "Damage", value: "" }],
                }))}
              >
                + Add field
              </button>
              <button className="primary" onClick={saveImportedEntry}>Save to catalog</button>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (!character || !data) {
    return (
      <main className="app">
        <header className="topbar">
          <div>
            <span className="eyebrow">Pathfinder 2e</span>
            <h1 ref={homeHeadingRef} tabIndex={-1}>Character Sheet</h1>
          </div>
          <button className="primary" onClick={createCharacter}>+ New character</button>
        </header>
        <section className="character-grid">
          {characters.map((item) => (
            <button className="character-card" key={item.id} onClick={() => openCharacter(item.id)}>
              <strong>{item.name}</strong>
              <span>Level {item.data?.level || 1} · {item.data?.class || "No class"}</span>
            </button>
          ))}
          {characters.length === 0 && (
            <button className="empty-card" onClick={createCharacter}>Create your first character</button>
          )}
        </section>
        <div className="catalog-home">
          <button className="secondary" aria-expanded={catalogOpen} onClick={() => setCatalogOpen(!catalogOpen)}>
            {catalogOpen ? "Close catalog" : "Manage catalog"}
          </button>
          <button className="secondary" onClick={() => setImportOpen(true)}>Import entry</button>
          {catalogLoadError && <p className="error" role="alert">{catalogLoadError}</p>}
          {catalogOpen && <CatalogManager entries={catalogEntries} onEntriesChange={setCatalogEntries} onLoadError={setCatalogLoadError}
            onJumpToTop={() => {
              homeHeadingRef.current?.focus({ preventScroll: true });
              window.scrollTo({ top: 0 });
            }} />}
        </div>
        {renderImportDialog()}
      </main>
    );
  }

  return (
    <main className="app sheet-app" style={{ "--accent": data.themeColor || "#a4003f" }}>
      <header className="topbar">
        <button className="back" onClick={() => setCharacter(null)}>← Characters</button>
        <input className="name-input" value={data.name || ""} aria-label="Character name" onChange={(event) => updateData("name", event.target.value)} />
        <button className="secondary builder-button" onClick={() => setBuilderOpen(true)}>Character builder</button>
        <button className="primary add-panel-button" onClick={addPanel}>+ Add panel</button>
        <label className="theme-picker" title="Change sheet color">
          <span>Color</span>
          <input type="color" aria-label="Sheet color" value={data.themeColor || "#a4003f"} onChange={(event) => updateData("themeColor", event.target.value)} />
        </label>
        <span className="save-status">{saving ? "Saving…" : saveError || "Saved"}</span>
        <button className="secondary" onClick={() => setImportOpen(true)}>Import entry</button>
      </header>

      {catalogLoadError && <p className="error" role="alert">{catalogLoadError}</p>}
      <GridLayout
        className="character-layout"
        layout={layout}
        width={typeof window === "undefined" ? 1200 : window.innerWidth - 32}
        gridConfig={{ cols: GRID_COLUMNS, rowHeight: GRID_ROW_HEIGHT, margin: [10, 10], containerPadding: [10, 10] }}
        dragConfig={{ handle: ".drag-handle" }}
        resizeConfig={{ handles: ["s", "e", "se"] }}
        onLayoutChange={onLayoutChange}
      >
        {panels.map((panel) => renderConfiguredPanel(panel))}
      </GridLayout>

      {builderOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setBuilderOpen(false);
        }}>
          <section className="modal builder-modal" role="dialog" aria-modal="true" aria-labelledby="builder-title">
            <header className="modal-header">
              <div>
                <span className="eyebrow">Character setup</span>
                <h2 id="builder-title">Character builder</h2>
              </div>
              <button className="icon-button" onClick={() => setBuilderOpen(false)}>×</button>
            </header>
            <div className="builder-content">
              <section>
                <h3>Identity</h3>
                <div className="form-grid">
                  {[
                    ["name", "Character name"],
                    ["class", "Class"],
                    ["ancestry", "Ancestry"],
                    ["heritage", "Heritage"],
                    ["background", "Background"],
                    ["archetype", "Archetype"],
                    ["deity", "Deity"],
                    ["level", "Level"],
                    ["speed", "Speed (feet)"],
                  ].map(([key, label]) => (
                    <Field label={label} key={key}>
                      <input
                        type={["level", "speed"].includes(key) ? "number" : "text"}
                        value={data[key] ?? ""}
                        onChange={(event) => updateData(
                          key,
                          ["level", "speed"].includes(key) && event.target.value !== ""
                            ? Number(event.target.value)
                            : event.target.value,
                        )}
                      />
                    </Field>
                  ))}
                  <Field label="Languages">
                    <CommaListInput
                      label="Languages"
                      value={data.languages}
                      placeholder="e.g. Common, Goblin"
                      onCommit={(languages) => updateData("languages", languages)}
                    />
                  </Field>
                </div>
              </section>
              <section className="builder-section">
                <h3>Ability scores</h3>
                <p>Modifiers are calculated automatically from each score.</p>
                <div className="ability-grid builder-ability-grid">
                  {ABILITIES.map((ability) => (
                    <label className="ability" key={ability}>
                      <span>{ability}</span>
                      <input
                        aria-label={`${ability} score`}
                        type="number"
                        value={data.abilities[ability] ?? 10}
                        onChange={(event) => updateData(
                          `abilities.${ability}`,
                          event.target.value === "" ? "" : Number(event.target.value),
                        )}
                      />
                      <b>{signed(abilityModifier(data.abilities[ability]))}</b>
                    </label>
                  ))}
                </div>
              </section>
              <section className="builder-section">
                <h3>Proficiency ranks</h3>
                <p>Class DC and spellcasting have their own ranks. Attacks use the default weapon rank unless overridden individually.</p>
                <div className="form-grid">
                  {[
                    ["Fortitude", "Fortitude"],
                    ["Reflex", "Reflex"],
                    ["Will", "Will"],
                    ["Perception", "Perception"],
                    ["AC", "Armor Class"],
                    ["ClassDC", "Class DC"],
                    ["Spell", "Spellcasting"],
                    ["Weapon", "Default weapon"],
                  ].map(([key, label]) => (
                    <Field label={`${label} proficiency`} key={key}>
                      <select
                        value={data.proficiency[key] || "untrained"}
                        onChange={(event) => updateData(`proficiency.${key}`, event.target.value)}
                      >
                        {PROFICIENCY_RANKS.map((rank) => <option key={rank} value={rank}>{rank}</option>)}
                      </select>
                    </Field>
                  ))}
                </div>
              </section>
              <section className="builder-section">
                <h3>Maximum HP</h3>
                <p>Calculated as ancestry HP + (class HP per level + Constitution modifier) × character level.</p>
                <div className="form-grid">
                  <Field label="Ancestry HP">
                    <input
                      type="number"
                      min="0"
                      value={data.health.ancestryHp ?? ""}
                      onChange={(event) => updateData("health.ancestryHp", event.target.value === "" ? "" : Number(event.target.value))}
                    />
                  </Field>
                  <Field label="Class HP per level">
                    <input
                      type="number"
                      min="0"
                      value={data.health.classHpPerLevel ?? ""}
                      onChange={(event) => updateData("health.classHpPerLevel", event.target.value === "" ? "" : Number(event.target.value))}
                    />
                  </Field>
                  <Field label="Calculated maximum HP">
                    <output className="calculated-value">{maximumHP(data)}</output>
                  </Field>
                </div>
              </section>
              {["feats", "equipment"].map((source) => {
                const widget = { ...defaultWidget(source), id: `builder-${source}` };
                return (
                  <section className="builder-section" key={source}>
                    <h3>{getGroup(source).label}</h3>
                    <p>{source === "feats"
                      ? "Record class, ancestry, archetype, background, or general feats."
                      : "Record gear, mark what is equipped, and enter relevant typed bonuses."}</p>
                    {renderWidget(widget)}
                  </section>
                );
              })}
            </div>
            <footer className="builder-footer">
              <button className="primary" onClick={() => setBuilderOpen(false)}>Done</button>
            </footer>
          </section>
        </div>
      )}

      {panelDraft && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setEditingPanelId(null);
            setPanelDraft(null);
          }
        }}>
          <section className="modal panel-modal" role="dialog" aria-modal="true" aria-labelledby="panel-edit-title">
            <header className="modal-header">
              <div>
                <span className="eyebrow">Customize dashboard</span>
                <h2 id="panel-edit-title">Edit panel</h2>
              </div>
              <button className="icon-button" onClick={() => { setEditingPanelId(null); setPanelDraft(null); }}>×</button>
            </header>
            <div className="panel-editor">
              <Field label="Panel name">
                <input value={panelDraft.title} onChange={(event) => updatePanelDraft({ title: event.target.value })} autoFocus />
              </Field>
              <div className="widget-config-list">
                {panelDraft.widgets.map((widget, index) => {
                  const group = getGroup(widget.source);
                  const availableFields = selectedWidgetFields(group, widget);
                  const collapsedFields = widget.collapsedFields?.filter((fieldId) => availableFields.some((field) => field.id === fieldId));
                  const effectiveCollapsedFields = collapsedFields?.length
                    ? collapsedFields
                    : availableFields.slice(0, 1).map((field) => field.id);
                  return (
                    <section className="widget-config" key={widget.id}>
                      <header>
                        <strong>Data group {index + 1}</strong>
                        <button className="remove-entry" aria-label={`Remove data group ${index + 1}`} onClick={() => removeDraftWidget(index)}>×</button>
                      </header>
                      <Field label="Data source">
                        <select value={widget.source} onChange={(event) => changeDraftWidgetSource(index, event.target.value)}>
                          {DATA_GROUPS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                        </select>
                      </Field>
                      <fieldset className="field-picker">
                        <legend>Fields to show</legend>
                        {group.fields.map((descriptor) => (
                          <label key={descriptor.id}>
                            <input
                              type="checkbox"
                              checked={widget.fields.includes(descriptor.id)}
                              onChange={(event) => {
                                const fields = event.target.checked
                                  ? [...widget.fields, descriptor.id]
                                  : widget.fields.filter((fieldId) => fieldId !== descriptor.id);
                                updateDraftWidgetFields(index, fields);
                              }}
                            />
                            {descriptor.label}
                          </label>
                        ))}
                        {widget.fields.includes("abilityValues") && abilityComponentFields(data, group.collection).map((descriptor) => (
                          <label key={descriptor.id}>
                            <input type="checkbox" checked={!(widget.hiddenAbilityFields || []).includes(descriptor.id)}
                              onChange={(event) => {
                                const hidden = widget.hiddenAbilityFields || [];
                                updateDraftWidget(index, {
                                  hiddenAbilityFields: event.target.checked
                                    ? hidden.filter((fieldId) => fieldId !== descriptor.id)
                                    : [...hidden, descriptor.id],
                                });
                              }} />
                            {descriptor.label}
                          </label>
                        ))}
                      </fieldset>
                      <Field label="Display style">
                        <select value={widget.display} onChange={(event) => updateDraftWidget(index, { display: event.target.value })}>
                          {DISPLAY_STYLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </Field>
                      {widget.display === "cards" && (
                        <fieldset className="field-picker collapsed-field-picker">
                          <legend>Fields shown when collapsed</legend>
                          {availableFields.map((descriptor) => (
                            <label key={descriptor.id}>
                              <input
                                type="checkbox"
                                checked={effectiveCollapsedFields.includes(descriptor.id)}
                                disabled={effectiveCollapsedFields.length === 1
                                  && effectiveCollapsedFields.includes(descriptor.id)}
                                onChange={(event) => {
                                  const nextCollapsedFields = event.target.checked
                                    ? [...effectiveCollapsedFields, descriptor.id]
                                    : effectiveCollapsedFields.filter((fieldId) => fieldId !== descriptor.id);
                                  updateDraftWidget(index, { collapsedFields: nextCollapsedFields });
                                }}
                              />
                              {descriptor.label}
                            </label>
                          ))}
                        </fieldset>
                      )}
                    </section>
                  );
                })}
              </div>
              <button className="secondary add-widget-button" onClick={addWidgetToDraft}>+ Add data group</button>
              <div className="panel-editor-actions">
                <button className="danger-button" onClick={removePanel}>Remove panel</button>
                <span />
                <button className="secondary" onClick={() => { setEditingPanelId(null); setPanelDraft(null); }}>Cancel</button>
                <button className="primary" onClick={savePanelEditor}>Save panel</button>
              </div>
            </div>
          </section>
        </div>
      )}

      {renderImportDialog()}
    </main>
  );
}

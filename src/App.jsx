import React, { useEffect, useState } from "react";
import GridLayout from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import {
  DATA_GROUPS,
  DISPLAY_STYLES,
  EQUIPMENT_CATEGORIES,
  FEAT_CATEGORIES,
  PROFICIENCY_RANKS,
  createId,
  createDefaultPanels,
  defaultWidget,
  getGroup,
  maximumHP,
  normalizeCharacter,
  readFieldValue,
  signed,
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

function initialCharacterData() {
  return {
    name: "Unknown",
    level: 1,
    ancestry: "",
    heritage: "",
    background: "",
    archetype: "",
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
    conditions: [],
    attacks: [],
    actions: [],
    feats: [],
    spells: [],
    items: [],
    equipment: [],
    skills: [],
    classResources: [],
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
  };
  data.name = data.name || character.name || "Unknown";
  for (const key of ["conditions", "attacks", "actions", "feats", "spells", "items", "equipment", "skills", "classResources"]) {
    if (!Array.isArray(data[key])) data[key] = [];
  }
  data.dashboardPanels = data.dashboardPanels || createDefaultPanels(data.panelConfig);
  return normalizeCharacter({ ...character, name: data.name, data });
}

function displayValue(descriptor, value) {
  if (descriptor.format) return descriptor.format(value);
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return `${value}${descriptor.suffix || ""}`;
}

function catalogDetails(item) {
  if (!item.importedFields || Object.keys(item.importedFields).length === 0) return null;
  return (
    <details className="catalog-entry-details">
      <summary>Imported catalog details</summary>
      <dl>
        {Object.entries(item.importedFields).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export default function App() {
  const [characters, setCharacters] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [character, setCharacter] = useState(null);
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

  useEffect(() => {
    fetch("/api/characters")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load characters.");
        return response.json();
      })
      .then(setCharacters)
      .catch(() => setCharacters([]));
    fetch("/api/catalog")
      .then((response) => {
        if (!response.ok) throw new Error("Could not load the content catalog.");
        return response.json();
      })
      .then(setCatalogEntries)
      .catch(() => setCatalogEntries([]));
  }, []);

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

  const data = character?.data;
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
        next.data.health.maximum = maximumHP(next.data);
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
    };
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      next.data.spells = [...(next.data.spells || []), spell];
      return next;
    });
  }

  function addCatalogEntry(entryId, collection) {
    const entry = catalogEntries.find((item) => item.id === entryId);
    const expectedCategory = collection === "feats" ? "feat" : "item";
    if (!entry || entry.category !== expectedCategory) return;

    const importedFields = entry.fields || {};
    const getField = (...labels) => {
      const labelSet = new Set(labels.map((label) => label.toLowerCase()));
      const match = Object.entries(importedFields).find(([label]) => labelSet.has(label.toLowerCase()));
      return String(match?.[1] ?? "");
    };
    const getNumber = (...labels) => getField(...labels).match(/-?\d+(?:\.\d+)?/)?.[0];
    let characterEntry;

    if (collection === "feats") {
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
      next.data[collection] = [...(next.data[collection] || []), characterEntry];
      return next;
    });
  }

  function updateCollection(source, index, fieldId, value) {
    setCharacter((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const entries = [...(next.data[source] || [])];
      if (source === "conditions") entries[index] = value;
      else if (source === "spells" && fieldId === "description" && entries[index].importedFields?.Description !== undefined) {
        entries[index] = {
          ...entries[index],
          description: value,
          importedFields: { ...entries[index].importedFields, Description: value },
        };
      } else {
        entries[index] = { ...entries[index], [fieldId]: value };
        if (source === "attacks" && ["type", "weaponId", "finesse"].includes(fieldId)) {
          entries[index].ability = "";
        }
      }
      next.data[source] = entries;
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
      attacks: { id: createId("attack"), name: "", type: "", weaponId: "", ability: "", finesse: "", proficiency: "", damage: "", otherBonus: 0 },
      actions: { id: createId("action"), name: "", description: "" },
      feats: { id: createId("feat"), name: "", category: "Class", level, description: "" },
      equipment: { id: createId("equipment"), name: "", category: "Other", equipped: true, attackBonus: 0, attackBonusType: "item", acBonus: 0, acBonusType: "item", dexCap: "", notes: "" },
      spells: { id: createId("spell"), name: "", description: "" },
      items: { id: createId("item"), name: "", description: "" },
      skills: { id: createId("skill"), name: "", ability: "INT", proficiency: "untrained" },
      classResources: { id: createId("resource"), name: "", current: 0, maximum: 0, notes: "" },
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
      next.data[source] = (next.data[source] || []).filter((_, itemIndex) => itemIndex !== index);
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

  function changeDraftWidgetSource(index, source) {
    const nextWidget = defaultWidget(source);
    updateDraftWidget(index, { ...nextWidget, id: panelDraft.widgets[index].id });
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
        layout: [...current.layout, { i: panel.id, x: 0, y: bottom, w: 6, h: 4 }],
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
        <span className="widget-field-label">{descriptor.label}</span>
        {renderFieldEditor(group, descriptor, item, index)}
      </div>
    );
  }

  function renderWidget(widget) {
    const group = getGroup(widget.source);
    const selectedFields = group.fields.filter((descriptor) => widget.fields.includes(descriptor.id));
    if (group.kind === "collection") {
      const entries = data[group.collection] || [];
      const isTable = widget.display === "table";
      return (
        <section className={`data-widget collection-widget display-${widget.display}`} key={widget.id}>
          {entries.length === 0 && <p className="empty">No {group.label.toLowerCase()} yet</p>}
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
                      {item.importedFields && (
                        <tr className="catalog-entry-details-row">
                          <td colSpan={selectedFields.length + 1}>{catalogDetails(item)}</td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={`collection-list list-${widget.display}`}>
              {entries.map((item, index) => (
                <article className="collection-item" key={item?.id || `${group.collection}-${index}`}>
                  <div className={`widget-fields display-${widget.display}`}>
                    {selectedFields.map((descriptor) => renderWidgetField(group, descriptor, item, index, widget.display))}
                  </div>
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
                  {["feats", "equipment"].includes(group.collection) && catalogDetails(item)}
                  <button className="remove-entry" aria-label={`Remove ${group.label} entry`} onClick={() => removeCollectionItem(group.collection, index)}>×</button>
                </article>
              ))}
            </div>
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
          <button className="text-button" onMouseDown={(event) => event.stopPropagation()} onClick={() => addCollectionItem(group.collection)}>
            + Add {{ classResources: "resource", equipment: "equipment", conditions: "condition" }[group.collection] || group.label.slice(0, -1) || "entry"}
          </button>
        </section>
      );
    }

    return (
      <section className={`data-widget scalar-widget display-${widget.display}`} key={widget.id}>
        <div className={`widget-fields display-${widget.display}`}>
          {selectedFields.map((descriptor) => renderWidgetField(group, descriptor, undefined, undefined, widget.display))}
        </div>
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
            : panel.widgets.map((widget) => renderWidget(widget))}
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
    if (!response.ok) throw new Error("Could not save the imported entry.");
    const savedEntry = await response.json();
    setCatalogEntries((current) => [savedEntry, ...current]);
    setImportOpen(false);
  }

  if (!character || !data) {
    return (
      <main className="app">
        <header className="topbar">
          <div>
            <span className="eyebrow">Pathfinder 2e</span>
            <h1>Character Sheet</h1>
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

      <GridLayout
        className="character-layout"
        layout={layout}
        cols={12}
        rowHeight={58}
        width={typeof window === "undefined" ? 1200 : window.innerWidth - 32}
        margin={[12, 12]}
        containerPadding={[0, 0]}
        draggableHandle=".drag-handle"
        resizeHandles={["s", "e", "se"]}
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
                  {["class", "ancestry", "heritage", "background", "archetype", "level"].map((key) => (
                    <Field label={key[0].toUpperCase() + key.slice(1)} key={key}>
                      <input
                        type={key === "level" ? "number" : "text"}
                        value={data[key] ?? ""}
                        onChange={(event) => updateData(key, key === "level" ? Number(event.target.value) : event.target.value)}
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
                                updateDraftWidget(index, { fields });
                              }}
                            />
                            {descriptor.label}
                          </label>
                        ))}
                      </fieldset>
                      <Field label="Display style">
                        <select value={widget.display} onChange={(event) => updateDraftWidget(index, { display: event.target.value })}>
                          {DISPLAY_STYLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </Field>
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

      {importOpen && (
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
                    <option value="feat">Feat</option>
                    <option value="action">Action</option>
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
      )}
    </main>
  );
}

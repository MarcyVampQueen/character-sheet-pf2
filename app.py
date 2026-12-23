import json
import os
import re
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlparse
from uuid import uuid4

import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, request, send_from_directory
app = Flask(__name__, static_folder="dist", static_url_path="")
DATA_DIR = Path(os.getenv("DATA_DIR", "data"))
CHARACTER_DIR = DATA_DIR / "characters"
CATALOG_FILE = DATA_DIR / "catalog.json"
CHARACTER_DIR.mkdir(parents=True, exist_ok=True)


def atomic_json_write(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
    temporary.replace(path)


def timestamp():
    return datetime.now(timezone.utc).isoformat()


def slugify(value):
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "character"


def default_character_data():
    return {
        "id": "",
        "name": "",
        "level": 1,
        "ancestry": "",
        "heritage": "",
        "background": "",
        "archetype": "",
        "deity": "",
        "class": "",
        "speed": 25,
        "languages": [],
        "abilities": {"STR": 10, "DEX": 10, "CON": 10, "INT": 10, "WIS": 10, "CHA": 10},
        "proficiency": {
            "Fortitude": "trained",
            "Reflex": "trained",
            "Will": "trained",
            "Perception": "trained",
            "AC": "trained",
            "Attack": "trained",
            "ClassDC": "trained",
            "Spell": "trained",
            "Weapon": "trained",
        },
        "health": {
            "current": 10,
            "temporary": 0,
            "maximum": 10,
            "ancestryHp": None,
            "classHpPerLevel": None,
        },
        "initiative": {"source": "perception", "baseOverride": "", "modifiers": []},
        "conditions": [],
        "attacks": [],
        "actions": [],
        "tactics": [],
        "feats": [],
        "spells": [],
        "impulses": [],
        "items": [],
        "equipment": [],
        "skills": [],
        "classResources": [],
        "effects": [],
        "notes": "",
    }


def read_character_file(path):
    try:
        payload = json.loads(path.read_text())
    except (json.JSONDecodeError, OSError):
        return None
    return payload


def default_layout():
    return [
        {"i": "basic", "x": 0, "y": 0, "w": 4, "h": 5},
        {"i": "health", "x": 4, "y": 0, "w": 4, "h": 3},
        {"i": "defenses", "x": 8, "y": 0, "w": 4, "h": 5},
        {"i": "conditions", "x": 4, "y": 3, "w": 4, "h": 2},
        {"i": "attacks", "x": 0, "y": 5, "w": 6, "h": 5},
        {"i": "actions", "x": 6, "y": 5, "w": 6, "h": 5},
        {"i": "feats", "x": 0, "y": 10, "w": 6, "h": 4},
        {"i": "equipment", "x": 6, "y": 10, "w": 6, "h": 4},
        {"i": "skills", "x": 0, "y": 14, "w": 12, "h": 8},
        {"i": "notes", "x": 0, "y": 22, "w": 12, "h": 10},
    ]


@app.get("/api/characters")
def list_characters():
    characters = []
    for path in CHARACTER_DIR.glob("*.json"):
        payload = read_character_file(path)
        if payload:
            characters.append(payload)
    characters.sort(key=lambda item: item.get("updatedAt", ""), reverse=True)
    return jsonify(characters)


@app.post("/api/characters")
def create_character():
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "Unknown").strip() or "Unknown"
    base = payload.get("data") or {}
    data = {**default_character_data(), **base, "name": name}
    now = timestamp()

    base_id = slugify(name)
    character_id = base_id
    counter = 2
    while (CHARACTER_DIR / f"{character_id}.json").exists():
        character_id = f"{base_id}-{counter}"
        counter += 1

    character = {
        "id": character_id,
        "name": name,
        "data": data,
        "layout": payload.get("layout") or default_layout(),
        "createdAt": now,
        "updatedAt": now,
    }
    atomic_json_write(CHARACTER_DIR / f"{character_id}.json", character)
    return jsonify(character), 201


@app.get("/api/characters/<character_id>")
def get_character(character_id):
    path = CHARACTER_DIR / f"{slugify(character_id)}.json"
    character = read_character_file(path)
    if not character:
        return jsonify({"error": "Character not found."}), 404
    return jsonify(character)


@app.put("/api/characters/<character_id>")
def update_character(character_id):
    character_id = slugify(character_id)
    path = CHARACTER_DIR / f"{character_id}.json"
    character = read_character_file(path)
    if not character:
        return jsonify({"error": "Character not found."}), 404
    payload = request.get_json(silent=True) or {}
    if "name" in payload:
        character["name"] = (payload["name"] or "").strip() or "Unknown"
        character["data"]["name"] = character["name"]
    if "data" in payload:
        character["data"] = payload["data"]
    if "layout" in payload:
        character["layout"] = payload["layout"]
    character["updatedAt"] = timestamp()
    atomic_json_write(path, character)
    return jsonify(character)


@app.delete("/api/characters/<character_id>")
def delete_character(character_id):
    path = CHARACTER_DIR / f"{slugify(character_id)}.json"
    if not path.exists():
        return jsonify({"error": "Character not found."}), 404
    path.unlink()
    return "", 204


def parse_aon_entry(html, category, source_url):
    soup = BeautifulSoup(html, "html.parser")
    main = soup.select_one("#main")
    title_heading = main.select_one("h1.title") if main else None
    if not title_heading:
        raise ValueError("This URL does not appear to be a specific Archives of Nethys entry page.")

    page_title = soup.title.get_text(" ", strip=True) if soup.title else ""
    title = page_title.split(" - ", 1)[0].strip()
    if not title:
        title = title_heading.get_text(" ", strip=True)
    entry = soup.new_tag("div")
    content_siblings = list(title_heading.next_siblings) + list(title_heading.parent.next_siblings)
    for sibling in content_siblings:
        if getattr(sibling, "name", None) == "div" and (
            "clear" in sibling.get("class", []) or "footer" in sibling.get("class", [])
        ):
            break
        entry.append(sibling.extract())
    fields = []
    seen_labels = set()

    traits = [element.get_text(" ", strip=True) for element in entry.select(".trait")]
    traits = [trait for trait in traits if trait]
    if traits:
        fields.append({"label": "Traits", "value": ", ".join(traits)})

    action_elements = title_heading.select(".action") + entry.select(".action")
    action_costs = []
    for element in action_elements:
        cost = element.get("aria-label") or element.get("title") or element.get_text(" ", strip=True)
        cost = cost.strip().strip("[]")
        if cost and cost not in action_costs:
            action_costs.append(cost)
    if action_costs:
        fields.append({"label": "Action Cost", "value": ", ".join(action_costs)})

    for label_element in entry.select("b"):
        label = label_element.get_text(" ", strip=True).rstrip(":")
        value_parts = []
        for sibling in label_element.next_siblings:
            if getattr(sibling, "name", None) in ("br", "hr", "b"):
                break
            text = sibling.get_text(" ", strip=True) if hasattr(sibling, "get_text") else str(sibling).strip()
            if text:
                value_parts.append(text)
        value = re.sub(r"\s+", " ", " ".join(value_parts)).strip()
        value = re.sub(r"\s+([,;:])", r"\1", value)
        if label and value and label not in seen_labels:
            seen_labels.add(label)
            fields.append({"label": label, "value": value})

    description = soup.select_one('meta[name="description"]')
    description_text = description.get("content", "").strip() if description else ""
    if not description_text:
        description_text = re.sub(r"\s+", " ", entry.get_text(" ", strip=True)).strip()
        heading_text = title_heading.get_text(" ", strip=True)
        if description_text.startswith(heading_text):
            description_text = description_text[len(heading_text):].strip()
    if description_text:
        fields.append({"label": "Description", "value": description_text})
    if not fields:
        raise ValueError("No entry details were found on this Archives of Nethys page.")

    return {
        "title": title,
        "sourceUrl": source_url,
        "category": category,
        "fields": fields,
    }


@app.post("/api/import")
def import_url():
    payload = request.get_json(silent=True) or {}
    url = (payload.get("url") or "").strip()
    if not url:
        return jsonify({"error": "A URL is required."}), 400
    parsed_url = urlparse(url)
    if parsed_url.scheme not in ("http", "https") or parsed_url.hostname not in ("2e.aonprd.com", "aonprd.com"):
        return jsonify({"error": "Only Archives of Nethys (2e.aonprd.com) URLs are supported."}), 400

    try:
        response = requests.get(
            url,
            timeout=15,
            allow_redirects=False,
            headers={"User-Agent": "PF2 Character Sheet"},
        )
        response.raise_for_status()
    except requests.RequestException as exc:
        return jsonify({"error": f"Could not fetch that URL: {exc}"}), 502

    try:
        entry = parse_aon_entry(response.text, payload.get("category", "item"), url)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 422
    return jsonify(entry)


@app.post("/api/catalog")
def create_catalog_entry():
    payload = request.get_json(silent=True) or {}
    error = validate_catalog_payload(payload)
    if error:
        return jsonify({"error": error}), 400
    try:
        entries = read_catalog()
    except (OSError, ValueError):
        app.logger.exception("Could not read the catalog")
        return jsonify({"error": "Could not read the catalog; no changes were saved."}), 500
    name = payload["name"].strip()
    base_id = slugify(name)
    existing_ids = {entry.get("id") for entry in entries}
    entry_id = f"{base_id}-{uuid4().hex}"
    while entry_id in existing_ids:
        entry_id = f"{base_id}-{uuid4().hex}"
    entry = {
        "id": entry_id,
        "category": payload.get("category", "item"),
        "name": name,
        "fields": payload.get("fields", {}),
        "sourceUrl": payload.get("sourceUrl"),
        "createdAt": timestamp(),
    }
    if "ability" in payload:
        entry["ability"] = payload["ability"]
    entries.insert(0, entry)
    atomic_json_write(CATALOG_FILE, entries)
    return jsonify(entry), 201


@app.get("/api/catalog")
def list_catalog():
    try:
        return jsonify(read_catalog())
    except (OSError, ValueError):
        app.logger.exception("Could not read the catalog")
        return jsonify({"error": "Could not read the content catalog."}), 500


def read_catalog():
    if not CATALOG_FILE.exists():
        return []
    entries = json.loads(CATALOG_FILE.read_text())
    if not isinstance(entries, list) or not all(isinstance(entry, dict) for entry in entries):
        raise ValueError("Catalog must be a list of entries")
    return entries


def validate_catalog_payload(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("name"), str) or not payload["name"].strip():
        return "A name is required."
    if not isinstance(payload.get("category", "item"), str) or payload.get("category", "item") not in {"item", "spell", "impulse", "feat", "action", "tactic", "condition"}:
        return "Choose a valid category."
    fields = payload.get("fields", {})
    if not isinstance(fields, dict) or any(
        not isinstance(label, str) or not label.strip() or not isinstance(value, str)
        for label, value in fields.items()
    ):
        return "Each field must have a label and a text value."
    source_url = payload.get("sourceUrl")
    if source_url is not None and not isinstance(source_url, str):
        return "The source URL must be text."
    ability = payload.get("ability")
    if ability is not None:
        if not isinstance(ability, dict) or ability.get("mode") not in {"spell", "cantrip", "focus", "impulse"}:
            return "Choose a valid ability scaling basis."
        if not isinstance(ability.get("components"), list) or not all(
            isinstance(component, dict)
            and all(isinstance(component.get(key), str) for key in ("id", "label", "kind", "base", "interval", "increment"))
            and component["kind"] in {"value", "resistance"}
            and isinstance(component.get("changes"), list)
            and all(isinstance(change, dict) and all(isinstance(change.get(key), str) for key in ("id", "at", "value"))
                    for change in component["changes"])
            for component in ability["components"]
        ):
            return "Ability scaling entries are invalid."
        if not isinstance(ability.get("base"), (str, int)) or not all(
            isinstance(ability.get(key, ""), str) for key in ("actionCost", "duration")
        ):
            return "Ability scaling settings are invalid."
    return None


@app.route("/api/catalog/<entry_id>", methods=["PUT", "DELETE"])
def manage_catalog_entry(entry_id):
    try:
        entries = read_catalog()
    except (OSError, ValueError):
        app.logger.exception("Could not read the catalog")
        return jsonify({"error": "Could not read the catalog; no changes were saved."}), 500

    matches = [index for index, entry in enumerate(entries) if entry.get("id") == entry_id]
    if not matches:
        return jsonify({"error": "Catalog entry not found."}), 404
    if len(matches) != 1:
        return jsonify({"error": "Catalog entry ID is duplicated; no changes were saved."}), 409
    index = matches[0]
    if request.method == "DELETE":
        entries.pop(index)
        atomic_json_write(CATALOG_FILE, entries)
        return "", 204

    payload = request.get_json(silent=True) or {}
    error = validate_catalog_payload(payload)
    if error:
        return jsonify({"error": error}), 400
    updated = {
        **entries[index],
        "name": payload["name"].strip(),
        "category": payload.get("category", "item"),
        "fields": payload.get("fields", {}),
        "sourceUrl": payload.get("sourceUrl"),
    }
    if "ability" in payload:
        updated["ability"] = payload["ability"]
    entries[index] = updated
    atomic_json_write(CATALOG_FILE, entries)
    return jsonify(updated)


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_frontend(path):
    if path and app.static_folder and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    if app.static_folder and os.path.exists(os.path.join(app.static_folder, "index.html")):
        return send_from_directory(app.static_folder, "index.html")
    return jsonify({"error": "Frontend build not found. Run npm run build."}), 404


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG") == "1",
    )

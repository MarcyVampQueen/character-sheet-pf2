import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import app


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.catalog = Path(self.directory.name) / "catalog.json"
        self.catalog_patch = patch("app.CATALOG_FILE", self.catalog)
        self.catalog_patch.start()
        self.addCleanup(self.catalog_patch.stop)
        self.client = app.test_client()

    def test_edit_and_delete_preserve_other_entries_and_metadata(self):
        entries = [
            {"id": "feat-1", "name": "Feat", "category": "feat", "fields": {"Old": "value"}, "sourceUrl": None, "createdAt": "then"},
            {"id": "feat-2", "name": "Feat", "category": "feat", "fields": {}, "createdAt": "later"},
        ]
        self.catalog.write_text(json.dumps(entries))
        response = self.client.put("/api/catalog/feat-1", json={
            "name": "Fixed feat", "category": "feat", "fields": {"New": "updated"}, "sourceUrl": "https://example.test",
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["id"], "feat-1")
        self.assertEqual(response.json["createdAt"], "then")
        self.assertEqual(response.json["fields"], {"New": "updated"})
        self.assertEqual(json.loads(self.catalog.read_text())[1], entries[1])
        self.assertEqual(self.client.delete("/api/catalog/feat-1").status_code, 204)
        self.assertEqual(json.loads(self.catalog.read_text()), [entries[1]])
        self.assertEqual(self.client.delete("/api/catalog/feat-1").status_code, 404)

    def test_create_after_deletion_avoids_existing_ids(self):
        self.catalog.write_text(json.dumps([{"id": "feat-2", "name": "Feat"}]))
        response = self.client.post("/api/catalog", json={"name": "Feat", "category": "feat", "fields": {}})
        self.assertEqual(response.status_code, 201)
        self.assertNotEqual(response.json["id"], "feat-2")
        self.assertEqual(len(json.loads(self.catalog.read_text())), 2)

    def test_tactics_are_valid_catalog_entries(self):
        response = self.client.post("/api/catalog", json={
            "name": "Defensive Retreat",
            "category": "tactic",
            "fields": {
                "Action Cost": "Two Actions",
                "Description": "You call for a careful retreat.",
            },
        })
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["category"], "tactic")

    def test_impulses_are_independent_catalog_entries(self):
        response = self.client.post("/api/catalog", json={"name": "Test impulse", "category": "impulse", "fields": {}})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["category"], "impulse")
        entry_id = response.json["id"]
        response = self.client.put(f"/api/catalog/{entry_id}", json={"name": "Test impulse", "category": "impulse", "fields": {}})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/catalog").json[0]["category"], "impulse")

    def test_ability_scaling_round_trips_and_invalid_data_is_rejected(self):
        ability = {
            "mode": "impulse", "base": 1, "actionCost": "1 action", "duration": "1 minute",
            "components": [{"id": "fire", "label": "fire", "kind": "resistance", "base": "2",
                            "interval": "2", "increment": "1", "changes": []}],
        }
        created = self.client.post("/api/catalog", json={"name": "Balm", "category": "feat", "ability": ability})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json["ability"], ability)
        entry_id = created.json["id"]
        updated = self.client.put(f"/api/catalog/{entry_id}", json={
            "name": "Balm", "category": "feat", "fields": {}, "ability": ability,
        })
        self.assertEqual(updated.json["ability"], ability)
        self.assertEqual(self.client.put(f"/api/catalog/{entry_id}", json={
            "name": "Balm", "category": "feat", "ability": {"mode": "impulse", "components": [None]},
        }).status_code, 400)
        self.assertEqual(self.client.get("/api/catalog").json[0]["ability"], ability)

    def test_invalid_edits_and_duplicate_ids_do_not_modify_catalog(self):
        entries = [{"id": "same", "name": "One"}, {"id": "same", "name": "Two"}]
        self.catalog.write_text(json.dumps(entries))
        self.assertEqual(self.client.delete("/api/catalog/same").status_code, 409)
        self.assertEqual(self.client.put("/api/catalog/same", json={"name": "Changed"}).status_code, 409)
        self.assertEqual(json.loads(self.catalog.read_text()), entries)
        self.assertEqual(self.client.post("/api/catalog", json={"name": "New", "fields": {"": "x"}}).status_code, 400)
        self.assertEqual(self.client.post("/api/catalog", json={"name": "New", "category": []}).status_code, 400)
        self.assertEqual(json.loads(self.catalog.read_text()), entries)

    def test_invalid_update_leaves_entry_unchanged(self):
        entries = [{"id": "feat-1", "name": "Feat", "category": "feat", "fields": {"Damage": "1d6"}}]
        self.catalog.write_text(json.dumps(entries))
        self.assertEqual(self.client.put("/api/catalog/feat-1", json={"name": " ", "fields": {}}).status_code, 400)
        self.assertEqual(self.client.put("/api/catalog/feat-1", json={"name": "Feat", "fields": {"Damage": 12}}).status_code, 400)
        self.assertEqual(self.client.put("/api/catalog/missing", json={"name": "Feat"}).status_code, 404)
        self.assertEqual(json.loads(self.catalog.read_text()), entries)

    def test_malformed_catalog_is_never_overwritten(self):
        self.catalog.write_text("{broken")
        with self.assertLogs(app.logger, level="ERROR"):
            self.assertEqual(self.client.get("/api/catalog").status_code, 500)
            self.assertEqual(self.client.post("/api/catalog", json={"name": "New"}).status_code, 500)
            self.assertEqual(self.client.delete("/api/catalog/id").status_code, 500)
        self.assertEqual(self.catalog.read_text(), "{broken")


if __name__ == "__main__":
    unittest.main()

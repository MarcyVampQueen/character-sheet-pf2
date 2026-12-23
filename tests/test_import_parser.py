import unittest

from app import parse_aon_entry


class AonImportParserTests(unittest.TestCase):
    def test_extracts_entry_details_without_site_navigation(self):
        html = """
        <html>
          <head>
            <title>Sample Spell - Spells - Archives of Nethys</title>
            <meta name="description" content="A useful spell description." />
          </head>
          <body>
            <div id="main">
              <a href="/Spells.aspx">All Spells</a>
              <span>
                <h1 class="title">Sample Spell <span class="action" aria-label="Two Actions">[two-actions]</span></h1>
                <span class="trait">Cantrip</span>
                <br />
                <b>Traditions</b> arcane, occult<br />
                <b>Range</b> 30 feet<br />
                <hr />
                Full spell text.
              </span>
            </div>
          </body>
        </html>
        """

        result = parse_aon_entry(html, "spell", "https://2e.aonprd.com/Spells.aspx?ID=1")

        self.assertEqual(result["title"], "Sample Spell")
        self.assertEqual(
            result["fields"],
            [
                {"label": "Traits", "value": "Cantrip"},
                {"label": "Action Cost", "value": "Two Actions"},
                {"label": "Traditions", "value": "arcane, occult"},
                {"label": "Range", "value": "30 feet"},
                {"label": "Description", "value": "A useful spell description."},
            ],
        )
        self.assertNotIn("All Spells", str(result["fields"]))

    def test_rejects_non_entry_pages_instead_of_importing_navigation(self):
        with self.assertRaisesRegex(ValueError, "specific.*entry"):
            parse_aon_entry(
                '<html><head><title>Spells</title></head><body><div id="main">Spells menu</div></body></html>',
                "spell",
                "https://2e.aonprd.com/Spells.aspx",
            )

    def test_extracts_tactic_action_cost_and_description(self):
        html = """
        <html>
          <head>
            <title>Defensive Retreat - Tactics - Archives of Nethys</title>
            <meta name="description" content="You call for a careful retreat." />
          </head>
          <body>
            <div id="main">
              <span>
                <h1 class="title">
                  Defensive Retreat
                  <span class="action" title="Two Actions">[two-actions]</span>
                </h1>
                <p>Additional tactic text.</p>
              </span>
            </div>
          </body>
        </html>
        """

        result = parse_aon_entry(html, "tactic", "https://2e.aonprd.com/Tactics.aspx?ID=1")

        self.assertEqual(result["title"], "Defensive Retreat")
        self.assertEqual(result["category"], "tactic")
        self.assertIn({"label": "Action Cost", "value": "Two Actions"}, result["fields"])
        self.assertIn({"label": "Description", "value": "You call for a careful retreat."}, result["fields"])

    def test_impulse_import_preserves_its_own_category(self):
        html = '<html><head><title>Test Impulse - Archives</title></head><body><div id="main"><h1 class="title">Test Impulse</h1><p>Details.</p></div></body></html>'
        result = parse_aon_entry(html, "impulse", "https://2e.aonprd.com/Feats.aspx?ID=1")
        self.assertEqual(result["category"], "impulse")
        self.assertEqual(result["title"], "Test Impulse")


if __name__ == "__main__":
    unittest.main()

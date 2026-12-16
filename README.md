# PF2 Character Sheet

A local Flask and React character-sheet application for Pathfinder 2e.

## Run locally

Install Python 3.8 or newer and Node.js (20.19+ or 22.12+, including npm) first. From the project folder, run:

```bash
sh start.sh
```

The script creates `.venv` if needed, installs Python and JavaScript dependencies, builds the frontend, and starts the app. Open `http://127.0.0.1:5000` and leave the terminal running; press **Ctrl+C** to stop. It checks/installs dependencies and rebuilds on each start. To use another port, run `PORT=5001 sh start.sh`.

For frontend development with live reload, run `npm run dev` in one terminal and `.venv/bin/python app.py` in another after running the setup above.

## Character synchronization

Characters are stored as Git-trackable JSON files in `data/characters/`. Pull or push the repository on another device to synchronize characters, layouts, character-builder data, and equipment.

Use **Add panel** to create blocks, then select one or more data groups, choose their fields and display styles, and rename the panel. Each panel can be edited or removed; the grid can still be rearranged and resized. Existing characters are migrated to an editable default dashboard when opened.

The **Character builder** remains a shortcut for identity, feats, and equipment. Attack modifiers use Strength for melee and Dexterity for ranged attacks; finesse melee attacks can optionally use Dexterity. The displayed attack modifier is before the d20 roll and includes proficiency, applicable weapon bonuses, and the signed other-bonuses/penalties field. Equipped weapon bonuses can be assigned to attacks, and typed equipment bonuses contribute to the initial attack/AC calculations. The color picker changes the sheet theme.

Enter ancestry HP and class HP per level in **Character builder → Maximum HP**. Maximum HP is calculated as `ancestry HP + (class HP per level + Constitution modifier) × character level`; existing characters retain their current maximum until either value is entered.

Set Fortitude, Reflex, Will, Perception, AC, Class DC, spellcasting, and default weapon proficiency in **Character builder → Proficiency ranks**. Weapon attacks use the default weapon rank unless an attack has its own override.

The AoN importer is for individual entry pages, not category/list pages. It imports the page description, action cost, and labeled details from the entry itself. **Save to catalog** preserves these as separate fields; in a panel displaying Spells, Feats, or Equipment, choose a saved spell, feat, or item to add it to the character. Feat and item details remain attached to the character entry, while core fields such as feat level and equipment category can be edited in the panel. Imported spell fields stay separate and editable on the spell. Damage dice and heightened scaling are not guessed from prose; use **+ Add field** in the import panel to enter structured `Damage` or `Heightened` values. Manual entry remains available. Keep `python app.py` running while using the sheet; a local API connection error means the app server is unavailable.

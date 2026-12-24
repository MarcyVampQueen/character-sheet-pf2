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

On the home page, use **Manage catalog** to edit or delete shared catalog entries, or **Import entry** to add one without opening a character. Editing supports the name, category, source URL, and individual fields. Deletion requires confirmation. Linked entries show the current catalog description in their expandable details, including feats linked to actions; the catalog reloads when opening a character or returning focus to the app. Character notes, other imported fields, and calculations remain independent copies. If the catalog entry is unavailable, the saved character details are shown instead. The catalog is stored in `data/catalog.json` and can be synchronized with Git as well.
Use **Jump to top** in the catalog to return to the character list.

Use **Add panel** to create blocks, then select one or more data groups, choose their fields and display styles, and rename the panel. Each panel can be edited or removed; the grid can still be rearranged and resized. Existing characters are migrated to an editable default dashboard when opened.
The dashboard uses half-width and half-height grid steps for finer panel resizing. Existing layouts are converted when opened.
For data groups displayed as **Cards**, use **Fields shown when collapsed** in the panel editor to choose which fields remain visible when a card is collapsed.
The **Notes** panel supports live Markdown preview plus quick insertion of tables, collapsible sections, line breaks, and horizontal dividers.

The **Character builder** captures every character identity field, including deity, ability scores, feats, and equipment. Attack modifiers use Strength for melee and Dexterity for ranged attacks; finesse melee attacks can optionally use Dexterity. Select Constitution or Intelligence as an attack's attribute modifier when a rule allows it, including for melee or ranged attacks. The attack modifiers are before the d20 roll and include proficiency, applicable weapon bonuses, and the signed other-bonuses/penalties field. The first, second, and third-or-later modifiers include multiple attack penalties of 0, -5, and -10, or 0, -4, and -8 for agile attacks. Agile is read from the linked weapon's imported traits unless overridden with the attack's **Agile trait** field. Existing attack panels displaying the first modifier gain the other modifiers and override once; they can be customized afterward. The sheet does not track attacks or turns. Equipped weapon bonuses can be assigned to attacks, and typed equipment bonuses contribute to the initial attack/AC calculations. The color picker changes the sheet theme.

An attack with a linked weapon displays that weapon's damage unless the attack has its own damage entered. Clear a custom attack damage value to use the linked weapon again. Weapon damage can be imported from the catalog or entered in the equipment's **Weapon damage** field; add that field in the panel editor if it isn't shown.

To display attribute modifiers alongside the damage text, choose **Weapon or unarmed attack** or **Elemental Blast** under **Damage calculation**. Use base damage without those attribute modifiers to avoid counting them twice; existing attacks default to manual damage and are not changed. Weapon calculations add Strength for melee and thrown attacks, or half positive Strength (rounded down) for propulsive ranged weapons; thrown and propulsive traits are read from the linked weapon. Elemental Blast displays its modifiers even without base damage: Strength for melee and, when **2 actions** is selected, a Constitution status bonus for melee or ranged. Enter the blast's base damage dice separately. Enfeebled applies its status penalty to Strength-based damage. Other damage bonuses, penalties, status stacking, damage dice scaling, and critical hits are not calculated; account for them separately. The calculated display does not roll damage or change the saved damage text.

Actions can be linked to a feat on the character; expand **Feat details** to see its current catalog description, character-specific notes, and copied imported fields. Action cost can be entered manually (for example, `1 action` or `Reaction`); when blank, it uses the linked feat's copied Action Cost, if available. Clear a custom cost to use the feat's value again. Existing action panels gain these fields once and can still be customized in the panel editor.

In a collection displayed as **Cards**, drag the handle on a card to reorder it within that data group. You can also focus the handle, press Space, move with the arrow keys, and press Space again. Each panel's card order is saved independently; other views and the underlying character list are unchanged.

Enter ancestry HP and class HP per level in **Character builder → Maximum HP**. Maximum HP is calculated as `ancestry HP + (class HP per level + Constitution modifier) × character level`; existing characters retain their current maximum until either value is entered.

For resistance, open **Character builder → Equipment → Resistances**, then add a damage type and value to the item. Include any exceptions in the damage type text. Health lists resistances from equipped items with their sources; unequipping an item removes its entries from the list. Enter these values manually even for imported items. Resistances are informational: the sheet does not apply damage or combine overlapping resistances.

Set Fortitude, Reflex, Will, Perception, AC, Class DC, spellcasting, and default weapon proficiency in **Character builder → Proficiency ranks**. Weapon attacks use the default weapon rank unless an attack has its own override.

## Initiative

The **Defenses and saves** data source includes Initiative. It defaults to Perception; select a character skill as the basis when appropriate. A base override replaces the selected check's ability modifier plus proficiency, while its other adjustments, conditions, and effects still apply. Clear the override to return to the calculated base. If the selected skill is removed, Initiative is unavailable until another basis is selected.

Enter feat or other bonuses under **Initiative modifiers**, or target Initiative with an active Effect. Typed bonuses and penalties stack with those affecting the selected Perception or skill check. The Perception-based initiative calculation also includes the Deafened status penalty. Feat descriptions are not interpreted automatically, and the sheet does not roll initiative.

## Skills

The Skills panel includes the standard skills with their usual abilities. Set each proficiency rank; use **+ Add Skill** for additional skills such as a named Lore. The modifier is the ability modifier plus proficiency (level + 2/4/6/8 for trained through legendary; zero if untrained), applicable conditions and equipped modifiers, plus **Other modifier** for manual adjustments.

To apply an item's effects, open **Character builder → Equipment → Skill modifiers** and add a skill-specific or all-skills modifier, value, and type. Only equipped items apply. The greatest bonus and worst penalty of each type apply, including condition penalties; different types stack. Modifier targets use the skill's name, so reselect the target if that skill is renamed. Item descriptions, situational effects, armor check penalties, and feat effects are not automatically interpreted; enter applicable adjustments manually.

## Conditions

In the Conditions panel, enter one condition per row, such as `Frightened 2`, or choose an imported condition from **Add saved condition**. Import and save entries under the **Condition** category to make them available. Add a value to the condition name when needed, then press Enter or leave the field to apply it. Values are required for Clumsy, Drained, Enfeebled, Frightened, Sickened, and Stupefied. Imported details stay with the condition, and existing free-text conditions remain editable.

The catalog includes summaries of the Player Core conditions with links to their full Archives of Nethys rules. Off-Guard is the remastered name for the spreadsheet's Flat-Footed condition. Cataloging a condition does not automatically implement all of its effects; see the calculation coverage below.

The sheet applies the spreadsheet's applicable numerical penalties to AC, saves, Perception, skill checks, and attacks. It handles Fatigued, Fascinated, Prone, Off-guard (also called Flat-Footed), Confused, Grabbed, Paralyzed, Restrained, Unconscious, Dying, and Petrified, as well as the valued conditions above. Enter `Blinded (vision only)` to apply its Perception penalty when vision is your only precise sense. Same-type penalties don't stack; the largest applies, and status and circumstance penalties combine. The attack's untyped **Other bonuses / penalties** field is added separately.

Increasing Drained immediately reduces current and maximum HP by the increase times your level (minimum 1). Reducing or removing it restores maximum HP but does not heal current HP. Edit condition values yourself as they change; the sheet does not advance turns, perform recovery checks, or automate situational effects such as deafened initiative, spell disruption, action restrictions, or target-specific Off-guard. Other condition names can be recorded as notes but don't affect calculations. Class and spell DCs aren't calculated yet.

## Effects

Add the **Effects** data source to a panel to track ongoing abilities. Each effect has an active toggle, description, duration, and optional link to a feat, item, or spell in the shared catalog. Linked descriptions refresh from the catalog; the effect's own description remains editable. Duration is informational: activate and deactivate effects yourself.

Add one or more typed modifiers to an effect, choosing AC, Perception, all or individual saves, attacks, or skills. Only active effects modify this character's calculations. They stack with each other, conditions, and equipment using the greatest bonus and worst penalty of each type. Individual attack and skill targets follow that entry if renamed; removing the entry leaves the target unavailable. Effect descriptions and catalog entries are not interpreted automatically, and effects on other characters must be tracked separately.

For an effect such as Toughness, choose **Maximum HP**, enter `1`, select **Per level**, and leave the type as **untyped**. Flat adjustments are also available. Untyped maximum HP adjustments add together; typed adjustments use the usual stacking rules. These effects do not heal current HP when activated or increased; if an effect reduces maximum HP, current HP is capped at the new maximum. Temporary HP is unchanged. Toughness's recovery-check benefit is not automated.

For a weapon damage die change, add an effect modifier and select **Weapon damage die** for the weapon and the desired die size. While active, it replaces the first die size in damage on attacks linked to that weapon, including custom attack damage, without changing the saved damage text. For example, `2d6+1d4` becomes `2d8+1d4` with a d8 effect. Enter damage beginning with dice such as `1d6`; unsupported damage text is left unchanged with a warning. Different active die settings for the same weapon conflict and leave damage unchanged until resolved. Toggle the effect manually for situations such as wielding a two-handed weapon.

The AoN importer is for individual entry pages, not category/list pages. It imports the page description, action cost, and labeled details from the entry itself. **Save to catalog** preserves these as separate fields; in a panel displaying Spells, Feats, or Equipment, choose a saved spell, feat, or item to add it to the character. Feat and item details remain attached to the character entry, while core fields such as feat level and equipment category can be edited in the panel. Imported spell fields stay separate and editable on the spell. Imported text is not automatically converted to scaling rules; configure those in the catalog as described below. Keep `python app.py` running while using the sheet; a local API connection error means the app server is unavailable.

## Spells and impulses

Add a **Spells** or **Impulses** data source to a panel. Import new impulses using the **Impulse** category, then add them from the catalog; previously imported feat entries and existing feat-linked impulses remain unchanged. In **Manage catalog**, edit a spell or impulse and choose **Configure scaling**. Set its scaling basis, base rank or level, action cost, duration, and individual scaling entries. A character can customize its own copy without changing the catalog. Linked abilities use catalog scaling until customized; a saved snapshot is used if the catalog entry is unavailable. The existing Ocean's Balm and Scorching Column feat entries have example scaling configured.

Action cost, duration, rank or level, and each calculated value appear as separate panel fields. Use **Edit** on the panel to show or hide individual calculated values and choose which fields appear on collapsed cards. Scaling configuration remains in the expanded ability.

For each entry, enter a base number, dice such as `1d8`, or text. Optionally enter an interval and increase (both numbers, or matching dice such as `1d8` and `1d8`). Fixed-rank/level changes replace the value at that point; repeating increases restart from that point. Use separate entries for independently scaling damage, healing, resistance, conditions, duration, or other values. Ordinary spells use the selected casting rank; cantrips and focus spells use half the character level rounded up, and impulses use character level. Scaling is configured manually, not inferred from descriptions.

Calculated healing and damage are informational. **Apply to character** on a resistance creates or reactivates a linked effect; its value follows the ability's current scaling, and active effects appear in Health resistances. Toggle it off manually when it expires. Removing the source ability or its resistance produces a warning instead of retaining a stale value. Durations are informational and the sheet does not track turns, roll dice, apply damage or healing, or apply effects to other characters.
Select **Tactic** when importing a page such as `Tactics.aspx?ID=1`, then add a Tactics data group to a panel and choose saved tactics from its catalog picker. Imported tactics include their action cost and description.

# Objective
Create an app that can be run locally in a browser for using as a character sheet for Pathfinder 2e campaigns. It should be able to scrape the information and text off a webpage so that new feats, items, and spells can easily be added. It does not need to support every kind of character, I will add to this app as I create different kinds of characters.

# Problem Statement
Right now I operate off a Google Spreadsheet with Google script to calculate and adjust my stats. This works really well,  but I have to recreate and rearrage the sheet every time I need a new character and manually enter all the feats and spells and such which takes a lot of time. I would like a way to easily import information for my character and rearrange the main sheet as needed.

# Desired Technology
I'm open to ideas. I am familiar with HTML, CSS, Javascript, Astro, Python, Flask, Pandas, SQLAlchemy and a variety of databases if that becomes necessary. Again, this should be able to run locally with very little setup, i.e. clone the repo and run a command or two to launch it. If that won't be possible consider how we could use CloudFlare or Sanity Studio on a free plan to host online.

# Requirements

## 1: Follow exact Pathfinder 2e calculations
Items, conditions, and feats can all affect the stats your character has for skills, saves, and attacks. These should be calculated in accordance with the Pathfinder second edition rulebook, with no exceptions. For example, here is how to calculate damage: https://2e.aonprd.com/Rules.aspx?ID=2189. I have included my spreadsheet and app script in the docs folder for your reference.

## 2: Import new information
I should have an interface where I can provide a URL, the app will scrape the information off the site into different sections which I can then choose what those sections detail. For example, this entry for a spell: https://2e.aonprd.com/Spells.aspx?ID=1549. This has information about what it does, its range, number of actions, duration, and other things. Similar entries exist for items and feats. The app does not need to be able to parse and identify the text, just parse it and I can identify it. On the example entry it would find 11 fields: name, number of actions, traits, source, tradition, mystery, range, duration, target, description, level. Other spells may have different fields. I should be able to edit the information imported, label it (name, actions, range, etc.), and categorize it (item, spell, feat, etc.).

## 3: Flexible, draggable, resizeable interface
The app interface should be a dynamic grid so that I can resize stat blocks and drag them around to different locations. The content in them should also be gridded so it can adjust dynamically.

## 4: Ability to support multiple characters
You may notice that my spreadsheet conditions aren't very friendly to having more than one character. Most calculations are not. This app needs to be able to support multiple characters. It's likely I would only have one character open at a time, but I may end up with minions I want to open at the same time as a character.

# Layout
I know I will want stat blocks like I have today for any character I create:
- Basic, rarely accessed information like ancestry, level, speed, languages, ability scores etc
- Conditions
- Saving Throws
- DCs, Initiative, Health
- Attacks (could be martial, ranged, or a spell list)
- Actions (this would need to be a list I can optionally add things to)
Not everything needs to be on one page, but I'd like to get as much on one page as possible. Consider clickable items, spells, feats that give me more info when I click or hover over them.

## What I'll be building this time
A Kinetiscist and a Commander
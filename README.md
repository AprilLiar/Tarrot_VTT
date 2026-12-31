# Tarrot VTT

Virtual tabletop and rules engine for **Tarrot**, a custom TTRPG inspired by D&D and DC20 with a
Zodiac and Tarrot-card magic system. The VTT is the definitive place to run the system and houses
all mechanics.

This README is the **living design document**. It is updated in the same commit as every change.
Everything described here is built unless it says otherwise; "(decided)" marks a rule the user chose. A version in brackets (0.2.51) says when
something arrived or last changed.

## Contents

1. [Stack and workflow](#stack-and-workflow)
2. [Local development](#local-development)
3. [Deploying](#deploying)
4. [Roles and access model](#roles-and-access-model)
5. [Experience variants](#experience-variants)
6. [Game rules](#game-rules)
7. [Feature design](#feature-design) (including [Settings and languages](#settings-and-languages))
8. [Data model](#data-model)
9. [Real-time events](#real-time-events)
10. [History](#history)
11. [Open questions](#open-questions)

## Stack and workflow

- **Client:** React 18 + Vite + Tailwind 4, plain JavaScript. (decided)
- **Server:** Node 22 + Express 4 + Socket.io 4, serves the built client. (decided)
- **Database:** Turso / libSQL in production, local `local.db` file in development. (decided)
- **Hosting:** Render free tier (sleeps when idle, about 30-60s wake-up; no persistent disk). Keep
  boot and reads light. (decided)
- **Loading (0.2.48, decided: faster first load):** the first download is only the picker (about 250 kB instead of 1.3 MB). The top
  bar and each page (roster, sheet, scene, Arcane, events, music bar) are fetched when first needed, the top bar already in the
  background while the picker shows; a page on its way shows "Loading...". The Russian table (`LOCALIZATION.md`) is fetched only when
  the language is Russian (the page waits that moment so it never flashes English), and the rune drawings only when a rune is first
  drawn. Built files are named by their content and cached for good; `index.html` is always checked again, so a deploy shows at
  once. A page opened before a deploy that asks for a file the new build no longer has reloads itself once.
- **Reading less (0.2.61):** the database is far from the server, so every question to it costs a wait. `server/dbCache.js` remembers
  answers for up to 60 seconds (2 seconds during the first 2 minutes after a start, while an older instance may still be writing) and
  forgets those that a write touches (by table, and by row or column where it can tell). Only the server writes to the database: a row
  changed by hand elsewhere shows after at most a minute.
- **Tests:** Vitest for server logic, Playwright with a mobile viewport for flows. E2e tests run one at a time because they share one stage. (decided) A test that measures a dialog's layout first waits for its opening animation to finish (it scales the dialog).
- **Reference:** `AprilLiar/Custom-VTT` (Dogfight) for Scene, Music player, image pipeline, socket
  patterns. Tarrot is a rewrite from scratch, not a copy. (decided)
- **Workflow (decided, changed on 30 Oct 2026):** work **directly on `main`**: no feature branches and no pull requests; each change is
  committed and pushed to `main` at once, without asking first. A push to `main` = deploy, so the checks (lint, unit tests, the e2e specs
  that cover the change) are run before pushing. README (and `LOCALIZATION.md`) updated in the same commit; the CI job `readme-updated` still
  guards any pull request that is opened. No GitHub polling.

Repository layout:

| Path | Purpose |
|---|---|
| `server/app.js` | `createServer({ db })`: Express routes, Socket.io, static client. |
| `server/handlers.js` | Per-socket handlers: identity and roster events, permission checks. |
| `server/roster.js` | Roster schema and logic: characters and folders, validation, cycle checks. |
| `server/sheet.js` | Sheet model: defaults, normalisation, field and list edits, item moves, per-character lock. |
| `server/rolls.js` | Roll engine: builds a roll and its breakdown from a stored sheet. |
| `server/chat.js` | In-memory chat log. |
| `server/errors.js` | `AppError`, the error type whose message is safe to show users. |
| `server/scenes.js`, `server/sceneHandlers.js`, `server/images.js`, `server/folders.js` | Scenes, stage, temp NPCs, pictures, image storage, generic folder trees. |
| `server/audio.js`, `server/audioHandlers.js` | Playlists, the anchored player state, YouTube link parsing, socket events. |
| `shared/rules-data.js` | Rules data used by server and client: stats, skills, damage types, statuses. |
| `shared/locks.js`, `server/locks.js`, `server/lockHandlers.js` | The locks of the Arcane tab: keys, what each covers, emptying a sheet for players, the table and the socket events. |
| `shared/manifest.js`, `server/manifestHandlers.js`, `server/casting.js` | Tarot Cards and Manifestations of a character, the events that change them, and casting a Manifestation over Turns. |
| `shared/races.js` | Races of NPCs: Elf and Iarch. |
| `shared/progress.js`, `server/progress.js`, `server/progressHandlers.js` | Progress of player characters: the bars, granting points, custom bars, socket events. |
| `shared/stances.js`, `server/stances.js`, `server/stanceHandlers.js` | Stances: bands and tables, the tree in the database, visibility per viewer, socket events. |
| `shared/spells.js`, `server/spellHandlers.js` | Spell Stones, scheme rules (`validateScheme`, `layoutScheme`), drafts and finished spells, crafting, spell events. |
| `shared/effects.js`, `server/effectRuntime.js`, `server/effectHandlers.js` | Effects: parts and levers, scopes, durations and ticking, what they do to rolls, Defence, stats, damage and resistances; the global library, putting an Effect on, spending uses; socket events. |
| `shared/basicActions.js`, `server/basicActions.js`, `server/basicHandlers.js`, `server/defaults.js` | Basic Actions (the DC20 list), their table, the shipped defaults (seeded once) and `basic:use`. |
| `shared/arcane.js`, `server/arcane.js` | Weapons and Enhancements: normalising, `planAttack` (what a drafted attack costs and does), token distance, the global Enhancements table. |
| `shared/presets.js` | Attack Presets: normalising, saving a drafted attack by names (`presetFromDraft`), finding the parts again by name (`resolvePreset`), the key that tells two presets apart. |
| `LOCALIZATION.md` | The Localization Mapping: every text of the app in English and Russian (a table to read and fix by hand). |
| `shared/localization.js`, `server/i18n.js`, `client/src/i18n.jsx` | Reading the table, translating with `{placeholders}`, the per-socket language on the server, the language context on the client. |
| `scripts/i18n-keys.mjs`, `scripts/i18n-sync.mjs` | Find every text the code asks to translate; `npm run i18n` keeps `LOCALIZATION.md` in step. |
| `server/db.js` | libSQL client, `initSchema` (idempotent, one batch). |
| `server/dbCache.js` | The read cache in front of the database (see Reading less, under Loading). |
| `server/fights.js` | The fights of every scene and everybody's targets: saved, read back after a restart, waiting with their scene; what costs AP; one action at a time per character. |
| `server/unseen.js`, `shared/names.js` | Which names players must not read ("Someone unseen", "???") and changing them in chat messages and prompts. |
| `server/undo.js`, `server/rewind.js` | GM Rewind: the saved steps, and what a Rewind does to chat cards and to waiting prompts. |
| `server/itemUse.js` | Using an item and handing one over, as chat cards with Revert. |
| `server/index.js` | Boot: connect DB, init schema, listen on `$PORT` (default 3001). |
| `server/test/` | Vitest tests (in-memory DB, ephemeral port). |
| `client/src/` | React app. `socket.js` shared socket; `AppContext.jsx` identity, PC list, roster state. |
| `client/src/components/` | `Picker`, `Shell` (top bar, toasts, trade offers), `Roster` (GM), `ChatPanel`, `Dialog`, `Confirm` (asks before something is deleted). |
| `client/src/lib/` | Small shared parts, among them `useEscape` (the Escape key), `useOnce` (a double click acts once), `useFighting` (whether AP counts now), `outcome` (the pop-ups' words), `names`. |
| `client/src/music/` | `useMusic` (the synced YouTube player), `MusicContext`, `MusicBar`, `MusicPanel`, `youtube` (API loader). |
| `client/src/components/scene/` | `ScenePage` (stage, zoom, drag, token menu), `SceneDrawers` (Cast and Scenes), `LibraryTree`, `Pictures`. |
| `client/src/components/arcane/` | `ArcanePage` (the tabs, General, the footer, the GM's general tab), `Magic` (stones, editor, drafts, spells), `SchemeView` (the scheme drawing), `SpellZoom` (a draft shown large), `Stances` (signs, tree, band table, GM editor), `Manifest` (Tarot Cards, Manifestations), `Locks` (context, blur, lock tiles), `DamageIcon`, `editors` (weapon and Enhancement forms), `summaries`, `useStances`, `useGlobalEnhancements`, `AttackPresets` (the star and the preset list), `useAttackRunner` (Help Dice question, `attack:roll`, range warning; shared by Done and the presets), `attackDraft` (the draft as an `attack:roll` body). |
| `client/src/components/effects/` | `EffectEditor` (the Effect dialog), `EffectRefs` (pick Effects in a weapon, Enhancement or band), `EffectsLibrary`, `ActiveEffects` (sheet list), `BasicActions`, `ActionIcon` and `basicActionIconData` (the Basic Actions' icons), `effectText`, `useEffectLibrary`. |
| `client/src/components/sheet/` | `SheetPage` (vitals, stats, masteries, skills), `SheetLists` (features, inventory), `SheetDefences` (resistances, statuses), `fields` (number field, roll button). |
| `e2e/` | Playwright specs (Pixel 7 viewport). |
| `render.yaml` | Render blueprint. |
| `.github/workflows/ci.yml` | lint, unit tests, e2e, README check. |

## Local development

```bash
npm install
npm install --prefix client
npm run dev          # server :3001 + Vite :5173 (proxies /api and /socket.io)
npm test             # Vitest
npm run lint
npm run e2e          # builds, starts on :3100, runs Playwright
```

Without Turso credentials the server uses `local.db`. To use a preinstalled Chromium for e2e, set
`PW_CHROMIUM_PATH=/path/to/chrome`.

## Deploying

1. Create a Turso database; note its `libsql://` URL and an auth token.
2. Create a Render Web Service from this repo (`render.yaml` preconfigures build/start). The blueprint also sets `branch: main` and
   `autoDeployTrigger: commit`, so **every commit pushed to `main` deploys by itself** (the same switch is the service's **Settings >
   Build & Deploy > Auto-Deploy: On Commit** in the Render dashboard; the Render GitHub app must be allowed to read this repository, and an
   existing service picks the blueprint change up when its Blueprint is synced).
3. Set env vars `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

Health check: `GET /api/health` returns `{ ok, db }`.

## Roles and access model

- No login. On opening the site a person picks **GM**, the **Display Screen**, or any created **PC**.
  NPCs are never selectable by players.
- The choice is remembered on that device (browser storage) and a menu item switches identity.
- GM role is open and trust-based: anyone with the link can pick it. No passphrase.
- The GM creates all PCs and NPCs. They share one character sheet. PCs are controllable by the GM
  or the player who picked them; NPCs by the GM only. Enforced server-side.
- Several devices may control the same PC at once; last write wins.

- The picker shows a Game Master card and one card per PC (name with a colored initial, or the PC's **Portrait** when it has one,
  see Portraits below). NPCs are never listed. (decided)
- Identity is stored in `localStorage` key `tarrot.identity` (`{ role: 'gm' }` or
  `{ role: 'player', characterId }`) and re-validated by the server on every (re)connect. A saved
  identity that no longer exists returns the device to the picker with a notice. (decided)
- A socket's identity lives on the server (`socket.data.identity`). Every permission check uses it,
  never a value in a payload. A socket that switches from GM to player loses GM rights and leaves
  the `gm` room.
- When the GM deletes a character, every socket playing it is sent `identity:revoked` and returns
  to the picker with a notice. (decided)
- **Display Screen** is a third identity (`{ role: 'display' }`), meant for the desktop that faces
  the table. It shows only the active scene: no top bar, no chat, no sheets, no roster. It can zoom
  and pan its own view and drag characters anywhere for everyone, but cannot summon,
  dismiss, hide or change anything else. A faint "Switch" button in the corner returns to the
  picker. (decided)

## Experience variants

Decided. The same identity behaves differently by device.

| Variant | Gets |
|---|---|
| Display Screen | Desktop only. The active scene (Scene or Battle mode) with hidden things left out. Zoom, pan, drag figures. No menus. Plays the music and has a volume control. |
| Mobile Player | No music. Controls only: sheet, D-pad "TV remote", targeting, ability use. Never renders Scenes. Can put their own PC on the stage or take it off from the sheet. |
| Desktop Player | The sheet and a Scene tab (view only, own zoom and pan). Hidden things stay hidden. No music. |
| Mobile GM | No music. Sees the scene too, can move figures, hide, reveal and summon, and can open any character's sheet to play as an NPC. |
| Desktop GM | Full power: create and change scenes, characters, Hidden flags, all tools, and the music player (the GM hears it here). |

- The scene fills the screen under the top bar. The GM's tools are two side drawers (Cast on the left, Scenes on the right); the Display Screen has none.
- **Hidden:** the GM clicks (since 0.2.13 a left click; a right click targets) a token or object to open a Foundry-style context menu of
  half-transparent circles at its side: **Token Settings** and **Hide/Reveal**. Hide makes the token
  fully disappear for players and the Display, including its name plaque; the GM still sees it,
  half-transparent. Reveal undoes it. On a touch screen a tap on a character opens the circles.
  (decided)
- The character sheet was designed for the phone first; a computer has its own three-column layout (see Character sheet).

## Game rules

Source of truth for mechanics. Base is DC20 (as implemented in the official Foundry system); only
the differences below are Tarrot-specific. Every value on a sheet can be edited by hand at any
time (no character creator, no level-ups); anything calculated from it recalculates. (decided)

### Rounding
Anything that ends in .5 rounds up. Everything else uses standard rounding to the nearest whole
number. (decided)

### Rolls
- Every roll is d20 + modifiers. (decided)
- **Attribute Roll:** d20 + stat + custom modifiers.
- **Save Roll:** d20 + stat + that stat's "X Defence" + custom modifiers. X Defence (for example
  Strength Defence) is a hand-entered number per stat, default 0.
- **Physical Save:** uses the higher of Strength or Dexterity. **Mental Save:** the higher of
  Intelligence or Spirit.
- **Skill Roll:** d20 + scaling stat + Mastery tier + custom modifiers.
- **Attack and combat rolls:** also add the Experience Modifier (see below). Attribute, Save and
  Skill rolls do not.
- Natural 1: automatic Critical Failure. On an **attack roll, and only there** (decided, for good), the roller also gains **Exposed**
  (Advantage on the first Attack roll made against them, then it disappears), and the attack **always misses** (0.2.61, decided), whatever
  its total; the GM can still change the roll on its card.
- Natural 20 (threshold can be changed by effects): Critical Hit, +2 damage by default. **The roll of a Stance has no critical** (0.2.63, decided): a
  20 there is just a 20, and only the total picks the band.
- **Automatic Critical Hit (0.2.63, decided):** a switch on a **Weapon** (an item, the Unarmed Attack, a spell, a Manifestation), an **Enhancement**, a
  **Stance band**, a **Basic Action**, an **Improvised Action** and the Rolls part of an **Effect**. The action rolls no d20: it **is a 20** (a Critical Hit).
  Bonuses and dice still add; Advantage and Disadvantage do nothing (the chat names the source instead of the dice), and AP cannot be spent on an
  Advantage that would change nothing (an Enhancement that gives nothing else is refused). In a Stance band it counts for the attack, never for the
  Stance's own roll, which is always rolled.

### Distance
1 Space = 1 square on the battle map. Rule text saying "Space" (for example within 1 Space) uses
this unit, and **everything in the system is measured in Spaces** (decided); where
something is not, ask. (decided)
**Between two tokens (0.2.61, decided)** a distance is counted from their **nearest squares**, so standing beside any side of a large creature
is 1 Space from it. Range, reach, Flanking and the melee Critical Hit all use it; for 1x1 tokens nothing changes.

### Items
Using an item reduces its uses. Items in the base rules cannot be rolled. (decided) Items can also be equipped on the body and be
armor; see "Body, equipment and armor".

**Uses are optional (0.2.8, decided):** the item editor has a **"Has uses"** switch. With it off the item has no uses
counter, no **Use** button and no on-Use Effects (that section is hidden and cleared); it is simply carried, worn or held, and its Effects
while equipped still work. **A new item starts with it off**; items saved before 0.2.8 keep their uses (an item with no `uses` key reads
as 1 / 1; `uses: null` is an item without uses). Turning it on gives full uses (Max uses, 1 by default). An Enhancement's item cost can
only point at an item with uses ("Arrows has no uses." otherwise), and the cost picker lists only those.

### Magic
Zodiac magic (Spell Stones, Spells, Stances) and Tarot Cards live in the [Arcane tab](#arcane-tab). Tarot Cards are text only, with no
mechanics. (decided)

### Stats
- Five stats: **Strength, Dexterity, Intelligence, Spirit, Luck**. Range -2 to 7. The stat value
  is the modifier it adds to rolls.
- Spirit replaces DC20's Charisma. Luck is a plain stat: it has no Save, no X Defence and no
  Skills. It can be rolled as an Attribute Roll and Arcane abilities may reference it.
- **A Luck roll is always pure (decided):** d20 plus the Luck stat and nothing else. Statuses, Effects, Advantage or
  Disadvantage, a custom modifier and Help Dice never change it, and it never spends a Help Die or an Effect use. The
  Luck button has no roll options (any press rolls at once) and does not ask for Help Dice. `planRoll` returns the pure
  plan for it, so the server and the preview agree.
- No class, ancestry or background.
- **Experience Modifier:** replaces DC20's Combat Modifier. Range 1-10, hand-entered, can be
  improved at any time.

### Combat Masteries
Three pseudo-stats, range 1-10, used for Combat rolls made from the Arcane tab:
**Magic** (blue glow), **Stances** (red glow), **Manifest** (gold glow). "Manifest" is the shortened name of the third one so the nameplate fits on a phone. (decided)

### Skills
Each skill scales off a stat. Mastery has 10 tiers, +1 per tier, cumulative (Astrology at Mastery 3
with Intelligence 2 rolls d20 + 2 + 3). Any skill can hold any tier. (decided) **A Mastery can be negative (0.2.62, decided):** from -10 to
10; below 0 it is taken off the roll (at -3: d20 + 2 - 3), and a full Progress bar raises it like any other number.

| Skill | Scaling stat |
|---|---|
| Awareness | Prime (the highest of all stats) |
| Weight Manipulation | Strength |
| Stamina | Strength |
| Body Movement | Max of Strength or Dexterity |
| Speed | Dexterity |
| Fine Motor Skills | Dexterity |
| Concealment | Max of Dexterity or Spirit |
| Soul Control | Spirit |
| Emotional Stability | Spirit |
| Likability | Max of Spirit or Intelligence |
| Astrology | Intelligence |
| Symbolism | Intelligence |

The order is the sheet's order (decided): Body Movement sits between Stamina and Speed (between its two stats' skills), Concealment under
Fine Motor Skills, and Emotional Stability and then Likability under Soul Control. **Concealment and Emotional Stability** came in 0.2.62
(decided): the Basic Action Hide rolls Concealment; no shipped action rolls Emotional Stability or lets a target defend with it (Taunt and
Intimidate still ask for a Mental Save), the GM can choose it in an action's editor. **Mental Resolve was removed** as a skill (a tier a sheet held in it is dropped).

### Hit severity and damage
Damage is not rolled. It is calculated from the Hit Severity: attack total minus the target's
defence value. Which defence (Physical or Mental) is chosen by the ability or item being used. (decided)

| Result | Severity | Damage |
|---|---|---|
| below 0 | Miss | nothing (a natural 20 still hits) |
| 0 to 4 | Hit | base |
| 5 to 9 | Heavy Hit | base + 1 |
| 10 or more | Brutal Hit | base + 2 |
| Natural 20 | Critical Hit | +2, added on top of the severity bonus (Brutal + Crit = base + 4) |

Base damage and damage type are numbers carried by the ability or item being used. The GM can
change them on the attack's chat card (see Revert and Change).

### Action Points
Every PC has 4 AP. NPCs have 4 AP, with an optional "Minion" checkbox that makes max AP 2. AP is
required to take any action in combat. (decided)

**AP is shown as cubes** (decided): 4 cubes (2 for a Minion), each drawn as a wire-frame
cube with all its corners; an **empty** cube is an AP the character does not have and a cube **filled with the UI
colour** is one it has, filled from left to right. On the sheet, small arrow buttons beside the cubes lower and raise
the amount; the Battle remote shows the cubes without arrows. **Tapping a cube fills the AP up to it, including it**
(an alternative to the arrows, on the sheet and on the Battle remote, where tapping is the way to edit the AP there); it can
never set 0, the arrows on the sheet still do.

### Resources and defences
Each character has current and max HP, Physical Defence and Mental Defence. All hand-entered.
(decided)

**HP and Temp HP on the sheet (decided):** HP is a **red bar** with `current / max` written over it that
empties in proportion; to its right is a faint **blue Temp HP bar**, half as wide, with the Temp HP value over it
(filled while above 0). Temp HP has **no maximum**, just a value, and works like a shield: **all damage hits Temp
HP first** and only the overkill reaches HP (attacks, Enhancement damage costs, Bleeding and Burning at turn start;
healing never touches it). **Temp HP cannot stack**: gaining Temp HP keeps the larger of what you had and what you
gain (5 Temp HP and gaining 7 gives 7; 5 and gaining 2 stays 5). The GM or the owner can also set the number by hand.
The chat says when Temp HP absorbs damage ("Temp HP absorbs N").

**Rest Points and rests (decided):** a character has **Rest Points (RP)** up to its **Strength score** (at least 1), full at first; the
GM or the owner can type the number. Only two rests exist: a **Short Rest** spends RP to heal, **1 RP for 1 HP** (never past the maximum
HP); a **Long Rest** does the same and **gives back 1 RP at its end** (never past the maximum). Nothing else happens on its own (the GM
handles the rest). A rest is taken by the character's player or the GM, **not during combat** (while the character is in a running
combat the button is greyed out). The chat says what the rest did. Raising Strength also gives the added RP (0.2.61, decided; lowering it
only caps them).

**Vitals layout (decided):** three bars from top to bottom: **HP** (with Temp HP), **Rest Points** (teal, `current / max`) and **Blood
Oxidization** (`Ox / limit`, red when over the limit, with a line saying what it does now). Each row has a **small square** on the right
for its button: Rest Points opens the **rest menu** (Short or Long, how many RP to spend, what it heals); Blood Oxidization's is **Let
blood** (shown only from 1 Ox; its tooltip says what it does and for how much); HP has none yet.

### Zodiac sign (0.2.65, decided)
Every character, PC or NPC, can have **one Zodiac sign of its own**, or none. A gilded **crest** beside the name on the sheet shows its glyph and name, with a
light at its place on a small ring of the zodiac; tapping it opens the twelve signs and **No sign**. The **player picks and changes it** for their own
character, the GM for anyone. Other players see it nowhere. (`ZodiacCrest.jsx`; sheet field `zodiac`, set with `sheet:set`.)
- On that character's **wheel of Stances** the sign is marked **while no other sign is hovered or tapped**, and the centre tells about it ("Own sign").
  It looks different from a chosen sign: a turning ring of gold dashes, no growth, no colour glow, and **no red opposites**.
- It has no rule of its own, except for an **Iarch** (below).

### Races (0.2.54, decided)
Only **NPCs** have a race, picked by the GM on the NPC's sheet beside its name; players never see it. **Human** (the default), **Dwarf** and
**Other** do nothing for now. (`shared/races.js`; sheet field `race`.)
- **Elf:** beside Let blood it has a second, teal button: **1 Rest Point removes 1 Blood Oxidization**, without AP, also in combat. The usual
  way (3 HP, 1 AP in combat) stays.
- **Iarch:** its one **Zodiac** is its **own sign** (below; one field since 0.2.65, decided; the crest is amber until the GM picks it). It can use the base Stance and **every variation** of it, also ones made later, and **no other
  Zodiac's Stances** (Learned marks do not count for it). It makes **no Stance roll**: the last band (30 or more) always applies, and the
  chat and the attack card say "always band 30 or more". It still pays the Stance's Cost, and the attack roll is made as usual.

### Progress (0.2.54, decided)
Points a **player character** collects toward raising a number of its sheet, on the sheet's **Progress** tab (Sheet | Arcane | Relations |
Progress; PCs only). (`shared/progress.js`, `server/progress.js`, `server/progressHandlers.js`, `Progress.jsx`; table `progress`.)
- **Bars:** the 5 Stats, the 4 Stat Defences (Strength Defence and so on; since 0.2.58, up to 20), 10 Skills, 3 Combat Masteries and the
  Experience Modifier (25), each with its points, its **size** (10 until the GM
  changes it) and its **growth** (0 until changed), set per character by the GM.
- **Full bar:** the number goes up by 1, the size grows by the growth, and points left over carry on (a big grant can raise it more than
  once). At the number's maximum the bar takes no points and what was left over is dropped.
- **Custom bars:** the GM adds them to one character (name, size, optional description; at most 50). A full one stays **Filled** until the GM
  resets or deletes it, and takes no more points.
- **The player** sees only bars with **at least 1 point** ("Awareness 3", the bar, "4 / 10"), so a bar that fills exactly disappears; with none,
  "No progress yet". Only the GM changes anything.
- **Granting:** **Grant points** in the GM Tools (Scene and Battle modes) picks one PC; the same window opens from the PC's Progress tab. Points
  go to as many values as wanted at once (all or nothing).
- **Notices:** the player and the GM get a notice for the points and one for each raised number or filled bar; other players do not, and
  nobody gets it later.
- **By hand (0.2.58, decided):** the GM types the points of any bar. The typed number replaces the points there; as much as fills the bar or more
  **raises the number**, as often as it allows, and the rest is kept on the next bar (27 typed on a bar of 10 that grows by 5: +2, and 2 / 20).
  A custom bar is simply filled. A raised number or a filled bar gives the usual notice; other typed points give none. A **size** alone
  never raises a number (it must stay above the points).
- **Mistakes:** the GM types the right points; a number already raised is lowered on the
  sheet. A GM Rewind does not take a raised number back.

### Blood Oxidization (decided)
Blood Oxidization is a stackable status and also a meter on the sheet: its stacks are the character's **Oxidization (Ox)**. Casting a
**Learned Spell** adds Ox equal to the spell's Circles. The **Oxidization Limit** is the **Strength score** (at least 1).
- **1 Ox:** Disadvantage on **Checks**: Skill rolls, Attribute rolls (not Luck, which stays pure), **Magic rolls** and **Stance rolls**
  (not Saves, not Manifest rolls). This is the one thing that changes a Magic roll (statuses never do).
- **2 Ox:** also **Slowed** (put on by itself, taken off by itself when Ox drops below 2; Slowed the character had anyway is left
  alone) and **Disadvantage on Attacks**.
- **3 Ox and more:** Disadvantage **Ox - 1** on Checks and on Attacks (3 Ox: 2 levels; 4 Ox: 3 levels; within the usual cap of 10).
- **Over the limit:** a deep **coma**: Unconscious, put on and taken off by itself; the chat says "<name> falls into a deep coma" and,
  when Ox drops back, "<name> wakes from the coma". **Over double the limit:** the character **dies, dissolving in acid** (a chat line;
  the sheet shows Dead). The GM decides what happens next.
- **Letting blood:** the square button beside the meter removes **1 Ox for 3 HP** per press (an Elf may pay 1 Rest Point instead, see Races); it is refused when it would take HP to 0
  or below, and **in combat it costs 1 AP** (while the character is in a running combat). A chat line says it.

### Help Dice
A general mechanic (decided). Every character has a **track of up to 5 Help Dice**, each a d4, d6, d8, d10 or d12,
drawn as small vector pictures of dice (my own artwork) under HP on the sheet; the GM or the owner can add one
(picker) or remove one (tap). **Before every roll** made for a character that holds at least one (attribute, save,
skill, Combat Mastery, the attack in the Arcane footer, initiative, an Improvised Action's roll), a dialog shows the
row of dice: a tap selects, a second tap unselects, and **Proceed** with nothing selected uses none (Cancel makes no roll).
Each chosen die is **rolled with the d20 and added like a Dice Roll Bonus** (the same mechanism as a weapon's bonus die)
and is **used up** (one use). Automatic rolls (the Stance roll, durability checks, crafting) and the GM's "roll all NPCs"
do not ask. Gaining a die with a **full track** (5): a die larger than the smallest one held replaces the smallest,
otherwise the new die is lost (decided).

#### Help Dice afterwards (0.2.26, decided)
A Help Die can also be added **after** a roll, to one of the **last 5 d20 rolls in the chat** (anyone's roll).
- **Who:** a **Help** button on each of those roll cards. A player spends **their own character's** dice; the GM first sees every
  character that holds dice and spends any of them. Any number of dice can go on one roll, one press at a time.
- **What happens:** the die is rolled and added to the roll as a term ("Help Die (d6) +4"); the roll card shows the new total, and a
  chat line says who added which die and the new total. Then **whatever the roll decided follows as if it had been rolled that way
  from the start** (decided):
  - **An attack roll** (or the Stance roll of an attack): the attack is **redone**: its card is taken back (marked
    Replaced) and made again with the new total (and, with a new Stance band, the new parts), keeping what the GM changed on the card (the total they typed moves by the die; base damage, damage type, statuses).
    A miss can become a hit, a hit can get heavier.
  - **A Save** a player answered: its card is redone (a fail can become a pass: the status does not land). A Save a non-player character
    rolled inside a card (an attack, an action Stance, a Basic Action) redoes that card.
  - **The Stance roll of an action Stance:** its card is redone; a higher band gives that band.
  - **A spell's Stabilization roll:** the attack card is redone; a spell that faltered can hold.
  - **Initiative:** the combatant's Initiative goes up by the die (the order follows as when the GM sets it).
  - **A Repeated Save at the end of a turn** (a non-player character's): when the die makes a failed Save pass, the status ends then,
    in a small card of its own.
  - **A Basic Action's own roll** (0.2.60): a contest or a DC is judged again.
  - Every other roll (attributes, skills, Saves rolled from the sheet, crafting) only gets the new number.
- **The same dice (decided):** a redone card uses **exactly the dice it rolled the first time** for everything else (where a generic hit
  landed, wound dice, Stabilization, the Saves the targets rolled); a player who has answered a Save is not asked again: the answer counts again with
  the same dice (see Revert and Change).
  Only something that was never rolled before (a hit that now opens a wound) rolls new dice. The rolls already posted keep their cards,
  updated in place.
- **How it is built:** every action that rolls runs on a **tape** (`server/tape.js`): each random number is written down under a
  label saying what it was for ("hit:7/save:apply:12:burning"), so a second run gets the same numbers for the same labels; a Help Die
  added afterwards is an extra term on one roll's key. `server/retro.js` keeps, per roll card, what to do when its total goes up, and
  per redoable card the work that made it, its tape and its roll cards (in memory, like the chat). A card the GM already reverted, or
  that has left the chat, is not redone (the roll still gets the die).

### Improvised Action
A core rule (decided): a one-time action made up on the spot, stored nowhere. Called **Spontaneous Action** until 0.2.27, when it was
renamed everywhere a person sees it (decided); the code still calls it `spontaneous` (`spontaneous:do`, `Spontaneous.jsx`). A
button **Improvised Action** in the **General tab** of a character's Arcane tab, and on the combat card above the Attack Presets, opens
the menu. Since 0.2.25 **players** have it too, for their own character (decided), and it works exactly as the GM's (a Help Die or Temp
HP alone is given at once; Damage or a Status is rolled and applied like an attack). The menu: **1 or 2 AP**; there is **no
setting for the number of targets**: it goes to **all the selected targets** (chosen in the Targets list of the General
tab; see below for none selected); any
combination of the effects **Damage** (value and type), **Help** (a Help Die of a chosen size), **Status** (any
status, with stacks where it stacks, a Duration and the DC of its Save), **Heal** and **Temp HP** (each as in "Heal and Temp HP"
below: on the targets or the user, a fixed amount or a roll against a DC) and an **Effect** (any Effect of the library, put on the targets or on the user, see Effects); and, when Damage or Status is chosen, the **roll**
(Weapon attack: Prime + Experience, Magic, Stances or Manifest) and the **Defence** it is rolled against (Physical or
Mental), set apart by a thin divider line and an "Against" label from what is rolled. Damage or Status goes through that roll and is applied at once like an attack (the GM can Change it on its card); a Help Die
or Temp HP alone is given at once without a roll. **Everything goes to the selected targets.** With none selected, **Damage or a Status
is refused** ("Select a target first"; 0.2.61, decided: it used to hit the actor), while Help, Heal, Temp HP and an Effect go to the
actor; one's own token can be targeted on purpose. Help Dice and Temp HP are given to every target, hit or not, after the damage. The
menu opens on the Weapon attack.

### Heal and Temp HP (0.2.27, decided)
A **Heal** or **Temp HP** can be part of an **Improvised Action**, an **action Stance's band** (and an attack Stance's band), an
**Enhancement** and a **weapon** (`shared/restore.js`, editor `RestoreFields.jsx`). Each says:
- **Who:** **on the targets** or **on the user** (a switch); with no target selected, "on the targets" goes to the user.
- **How much:** a **fixed amount**, or a **roll** (an Attribute, a Skill, a Combat Mastery or the weapon roll, the same picker as a Basic
  Action) against a **DC** (a number, or **Automatic** = the user's own Automatic DC) with three numbers: what a **fail** gives, what a
  **pass** gives, and what **every full 5 over the DC** adds. The user rolls it **once for everyone** it goes to; the roll is posted in
  the chat (and a Help Die can be added to it afterwards, which redoes the card).
- **On an attack** (a weapon, an Enhancement or a Stance band): it happens **whether or not the attack hits** (decided), per its switch.
- **Heal** raises HP up to the maximum (and into the HP max-HP wounds hold) and goes through the usual healing: the healed points open
  the healing popup to place on parts and wounds. **Temp HP** does not stack (the higher stays).
- The card shows "Heals 5." or "Temp HP: 6." per character, with the roll and its DC when there was one.

### Resistances
Per damage type, with any combination of: (decided)
- **Resistance (X)** with X positive: takes X less damage per instance. Negative X: takes more.
- **Half** (x0.5) and **Double** (x2).
- **Immunity:** takes 0 damage.
- **Consumption:** takes 0 damage and heals for half of the raw damage attempted.
- Order: flat (X) modifiers first, then Half/Double.
- Sheet shows a table: icon and damage type, then value. Both kinds shown together, for example
  `Cold | Resistance (3), Resistance (Half)`.

Damage types: Fire, Cold, Acid, Poison, Lightning, Sound, Bludgeoning, Slashing, Piercing, Soul,
Decay, Psychic.

**Damage type icons (0.2.57, picked by the user):** each type has one icon in its own colour, used everywhere a type is shown by a sign
(weapon cards, the Action Builder, spells, the Resistances list): flames, a snowflake, a dripping test tube, a skull and crossbones, three
lightning bolts, a ringing bell, a hammer, a slash, an arrowhead, a spectre, a half-decayed face and a brain, in the order above. They are
[game-icons.net](https://game-icons.net) glyphs (CC BY 3.0; Lorc, Delapouite and other authors, so this credit must stay), in
`damageIconData.js`, drawn by `DamageIcon.jsx`; none is also the icon of a status. True damage has no icon.

### Statuses
All statuses from the DC20 Foundry system are used, remapped to Tarrot stats: Might is Strength,
Agility is Dexterity, Charisma is Spirit. (decided) They are **automated** (decided, 0.2.37): on rolls (see Character sheet), on attacks
(see Targeting and attacks) and in everything else ("Statuses beyond the roll" below).

**Statuses beyond the roll (0.2.37, decided; `shared/status-rules.js`, `server/statusGate.js`):**
- **Cannot act:** Incapacitated, Paralyzed, Unconscious, Petrified, Fully Stunned and Stunned 4 or more refuse every attack,
  Improvised Action, Basic Action, Stance and move of that character, **for everyone, the GM included** (`incapacitated`).
  **Terrified:** only the Basic Actions Move and Dodge (`terrified`), and moves must end **farther** from its source.
- **Physical contests are lost on their own (0.2.61, decided):** the same helpless characters (next line) cannot defend with a physical roll
  (Body Movement, Weight Manipulation, Fine Motor Skills, Concealment and the other Strength and Dexterity skills, Physical Saves): a contest that allows nothing else is lost with no roll and no
  prompt, by a margin of 0 (a Shove pushes 1 Space); a mental defence it allows is still rolled.
- **Physical Saves fail on their own** (Physical, Strength or Dexterity) under Paralyzed, Unconscious, Petrified, Fully Stunned and
  Stunned 4+: **no roll** and no prompt; the card says "fails on its own (Paralyzed)". This covers Saves against statuses, wounds and
  Repeated Saves (plain sheet rolls have no DC and are not touched).
- **Moving on its own turn** (D-pad steps, the Free checkbox, and a player dragging their own token; the GM's drag stays free):
  Immobilized, Grappled, Restrained and every "cannot act" status refuse any step (`cannot_move`); each Space costs **+X for Slowed X,
  +1 for Prone, +1 for Blinded** unless the GM ticks **Guided** on its Blinded row; **Tethered** refuses going beyond its tether
  (set when the status is added: *where it stands now* or a token in the scene, and a distance in Spaces; a new tether replaces the old);
  **Frightened** refuses a move that ends closer to its source, **Terrified** one that does not end farther away.
- **Stand up:** a Prone row (sheet and combat card) has **Stand up**: 2 Movement on its own turn, paid like a step (banked Movement,
  then AP after a confirmation), free otherwise; Prone is taken off (`status:stand { characterId, confirmAp? }`).
- **Escape (0.2.61, decided):** a Grappled row has **Escape**: 1 AP (free outside a fight), the character's Body Movement against the
  grappler's Weight Manipulation, as a contest; winning ends Grappled. It needs a known grappler (the one whose action did it, or "Put on
  by" when added by hand); otherwise it is taken off by hand (`status:escape`).
- **Stunned X and Surprised (0.2.61, decided)** lower the **maximum AP** by X and by 2 for as long as they last: at once, off every
  refill, and given back when they end (the AP cubes show the lower maximum).
- **Exhaustion X:** Movement -X and every automatic Save DC the character sets -X; at **6 the character dies**: the chat says so once
  and its Exhaustion row says "Dead".
- **Sources:** Terrified and Grappled join Taunted, Frightened, Intimidated and Charmed in asking who put it on, and gives Disadvantage on attacks
  against its source like Frightened.
- **Doomed X (0.2.38):** current and maximum HP -X at once (0.2.61, decided: the current HP stays lost when Doomed ends, to be healed normally), and every healing received is X less (Heal, a rest, a Consumption heal).
- **Healing ends Bleeding (decided):** any healing of more than 0 HP removes it.
- **Petrified (0.2.38):** Bludgeoning hurts double, every other damage type half; it takes **no new statuses** (adding one by hand is
  refused, one from an attack or a Basic Action does not land); its other statuses do nothing while it lasts (rolls, attacks,
  movement costs, Bleeding and Burning ticks, Stunned AP).
- **Checks against someone (decided: a check made with targets selected counts against each target):** a Basic Action's roll with
  targets gets Disadvantage when the roller is Frightened, Intimidated or Terrified by one of them; the one who charmed a target has
  Advantage on Spirit checks against it; an Awareness check against a Partially Concealed target has Disadvantage; a Charmed character
  cannot use one on its charmer (`charmed`).
- **Flanking (0.2.38, decided: PCs against NPCs):** on a melee attack, the attacker flanks a target when it and another character of
  its side (PCs, or NPCs and temporary NPCs; one that cannot act does not count), both within 1 Space of the target (its nearest square), stand on opposite
  sides of it (at least 135 degrees apart, seen from the target). Then a Deafened target gives the attacker Advantage ("Flanked and
  Deafened"), and an Unheard or Hidden attacker has Advantage ("Unheard while flanking"). With several targets it must hold for all.
- Left to the GM (decided): Awareness auto-fails by sight or hearing.

Rule text below was summarised from the Foundry system's `status-config.mjs`
(`pazindorb/dc20rpg`) and adjusted by the user. **Reviewed with the user in 0.2.45:** 17 texts now say what the app does
(e.g. Frightened, Intimidated and Terrified also give Disadvantage on attacks against the source; Movement, not Speed). Decided in
that review: Burning's "nearby" creature is one **within 1 Space**; Terrified may **Dodge at any time** (not only when cornered).
"X" is the stack count.

For status wording: **physical** means Strength and Dexterity, **mental** means Intelligence and
Spirit. "Using an item" in rule text is wording only: items in the base rules cannot be rolled.
(decided)

| Status | Stacks | Draft rule |
|---|---|---|
| Blood Oxidization | yes | The blood becomes acidic (from casting Learned Spells). 1: Disadvantage on Checks. 2: also Slowed and Disadvantage on Attacks. 3 or more: Disadvantage X-1 on both. Over the Oxidization Limit (Strength, at least 1): a deep coma. Over double the limit: death. |
| Bleeding | yes | X true damage at the start of your turn. Any healing ends it; so does a helpful item used for 1 AP (the GM removes it then). |
| Blinded | no | Cannot see. Each Space of movement costs 1 more unless someone guides you. Auto-fail Awareness by sight. Your attacks have Disadvantage; attacks against you have Advantage. |
| Burning | yes | X Fire damage at the start of your turn. Ends when doused; a creature within 1 Space can spend 1 AP to remove 1 stack. |
| Charmed | no | The charmer has Advantage on Spirit checks against you. You cannot target the charmer with harmful attacks, Effects or Basic Actions. |
| Dazed | yes | Disadvantage X on mental checks (Intelligence, Spirit). |
| Deafened | no | Cannot hear. Auto-fail Awareness by hearing. Melee attackers who flank you have Advantage. |
| Disoriented | yes | Disadvantage X on mental saves (Intelligence, Spirit). |
| Doomed | yes | Current and max HP -X. Every healing you receive is X less. |
| Exhaustion | yes | Penalty X on all checks and saves. Movement and the Save DCs you set -X. Death at 6 stacks. |
| Exposed | yes | Attacks against you have Advantage X. (A natural 1 on your attack gives one stack that ends after the next Attack roll against you.) |
| Frightened | no | Cannot willingly move closer to the source. Disadvantage on checks and attacks against the source. |
| Fully Concealed | no | Others cannot see you, as if they were Blinded. Attacks against you have Disadvantage; your attacks have Advantage. Auto-fail Awareness to see you. |
| Fully Stunned | no | Incapacitated. Attacks against you have Advantage. Auto-fail Physical Saves (except poison/disease). Cannot go below 0 AP. |
| Grappled | no | Immobilized, Disadvantage on Dexterity Saves. Escape with a Body Movement roll against the grappler's Weight Manipulation, 1 AP. |
| Half Cover | no | All Attacks and Spell Checks against you have -2. |
| Hidden | no | Unseen and Unheard: attacks against you have Disadvantage, your attacks have Advantage, and you have Advantage on melee attacks while flanking. |
| Hindered | yes | Disadvantage X on attacks. |
| Immobilized | no | Cannot move. Disadvantage on Dexterity Saves. |
| Impaired | yes | Disadvantage X on physical checks (Strength, Dexterity). |
| Incapacitated | no | Cannot move, speak, attack or take any Action (Improvised Actions, Basic Actions, Stances). Movement 0. |
| Intimidated | no | Disadvantage on checks and attacks against the source. |
| Invisible | no | Creatures cannot see you unless they perceive invisibility. You have Advantage on attacks; attackers have Disadvantage. |
| Paralyzed | no | Incapacitated. Auto-fail Physical Saves. Attacks against you have Advantage. Melee attacks within 1 Space are critical hits. |
| Partially Concealed | no | Creatures have Disadvantage on Awareness to see you. |
| Petrified | no | Incapacitated, 10x heavier, unaware. Auto-fail Physical Saves. Vulnerable to bludgeoning, resistant to other damage. Other statuses suspended; immune to new ones. |
| Prone | no | Disadvantage on attacks. Ranged attacks against you have Disadvantage; melee attacks have Advantage. Each Space of movement costs 1 more. Standing up costs 2 Movement (Stand up on its row). |
| Restrained | no | Immobilized, Disadvantage on Dexterity Saves. Attacks by you have Disadvantage; attackers have Advantage. |
| Slowed | yes | Each space of movement costs X additional spaces. |
| Stunned | yes | Current and max AP reduced by X. At 4 or more: Incapacitated, attacks against you have Advantage, auto-fail Physical Saves. |
| Surprised | no | Current and max AP reduced by 2. |
| Taunted | no | Disadvantage on attacks against targets other than the source. |
| Terrified | no | Only Move and Dodge; every move must end farther from the source. Disadvantage on checks and attacks against the source. |
| Tethered | no | Cannot move farther than a set number of Spaces from the tether: a place or a token, chosen when it is put on. |
| 3/4 Cover | no | All Attacks and Spell Checks against you have -5. |
| Unconscious | no | Incapacitated and Prone. Unaware. Auto-fail Physical Saves. Attacks against you have Advantage; melee within 1 Space are critical hits. |
| Unheard | no | Advantage on melee attacks against flanked enemies who cannot hear you. |
| Unseen | no | Advantage on your attacks; attackers have Disadvantage. |
| Weakened | yes | Disadvantage X on physical saves (Strength, Dexterity). |

### Status icons on tokens (decided)
Every status has an icon, drawn black with a white outline (`client/src/components/scene/statusIconData.js`; the glyphs are from
[game-icons.net](https://game-icons.net), licence CC BY 3.0, authors Lorc, Delapouite and others, so this credit must stay).
In Battle a character's token shows **icons only** for all the statuses it has, **no text**: filled from the **top-left going down**,
then the next column to the right, in the order the statuses were **first applied** (the order of the sheet's groups). A status that
**stacks** shows its total as a small **red number with a black outline** in the bottom-right quarter of its icon (also at 1). An
icon's side is the **Status icon size** setting (a share of one grid square, so a 2x2 token has the same icons in a bigger space).
Icons never leave the token's square: the column holds as many whole icons as fit, then the next column starts; when they cannot
all fit, **only the first applied that fit are shown** (nothing is cut). Everyone who sees the token sees its icons (hidden tokens
are not sent to players at all); temporary NPCs have no statuses. The server adds `statuses: [{ key, stacks }]` to each token
and sends the stage again whenever a character's statuses change.

### Status Saves and Durations (decided)
**Which Save a status asks for.** A status needs a **Mental Save** when it is Dazed, Charmed, Disoriented, Doomed,
Frightened, Intimidated, Taunted or Terrified; **no Save** when it is Blood Oxidization (renamed from "Oxydization"
everywhere; stored sheets are converted), Fully Concealed, Half Cover, Hidden, Invisible, Partially Concealed, Surprised, 3/4
Cover, Unheard or Unseen; **every other status needs a Physical Save** (`shared/statuses.js`).

**When a Save happens.** Whenever a status would be put on a character by an attack card or an Improvised Action and it has a
Save, the character first makes that Save (d20 + the stat and X Defence as for any Save, plus whatever statuses already change
it) against a **Difficulty Class**. The Save **passes when its total equals or beats the DC** (no special treatment for a natural
20 or 1): a pass means the status does not land, a failure means it does. Where a status is set up (attack card, Improvised
Action, the status lists of weapons and Enhancements) there are two DC options: **Automatic** (the default: 8 + the attacker's
Experience Modifier + the attacker's Prime, its highest stat) or **Manual** (a number, 1 to 99). The statuses a character puts
on **itself** (an Enhancement's cost, Exposed from a natural 1, Blood Oxidization from a Learned Spell) and statuses **added by
hand on a sheet** need **no Save**.
- **Non-player characters** (NPC sheets) always roll at once, with no AP, and the result is applied or not. A hidden creature's Save is
  shown to players without its name (see Hidden creatures and names).
- **Players** get a **prompt** on their own device: the status, the Save, the DC, the modifiers the character already has
  (every Advantage or Disadvantage from effects and conditions listed with its source) and an **AP stepper, 0 by default**:
  **1 AP buys 1 level of Advantage** (at most the AP they have, up to 10; only offered in a fight, 0.2.61). The AP is spent when they roll. If they close the
  prompt a **Saves waiting** badge brings it back, also after a reload.
- **The flow:** the attack puts the damage in at once; the status row of the chat card says "waiting for {name}", and the roll and the
  result arrive as their own **effect card** (kind Save, revertible) when the player answers. If the player is not there the GM
  sees the same waiting Saves and can press **Roll for them** (rolled for them, no AP spent). The Save
  **belongs to the attack that asked for it** (0.2.60): it goes, and comes back, with it (see Revert and Change).
- **Temporary NPCs** have no sheet and no statuses (as before: applied by hand).

**Duration.** Chosen next to every status that is set up (default **Long**):
- **1 Round:** removed when the character the status is on ends their turn (so a status put on during their own turn ends at the
  end of that turn).
- **1 Minute:** 5 rounds, counted the same way: one round is counted off at the end of each of the character's turns and the
  status ends with the fifth. Durations count turns, so they only run while a combat is running. **End combat ends the 1 Round and 1
  Minute ones** (0.2.61, decided; see the Combat tracker); given outside combat they stay until removed by hand.
- **Long:** lasts until it is removed by hand.
- **Repeated:** at the end of each of the character's turns they make the Save against the status; **passing it removes the
  status**. Only a status that has a Save can be Repeated (and a Repeated status added by hand on a sheet asks for the DC to
  use). An NPC rolls at once; a player is asked (same prompt, AP for Advantage) while the next turn starts at once.

**Stacks of one status are grouped by Duration.** There is **one Save per status** however many stacks it has: Bleeding (2)
Repeated and Bleeding (3) Repeated are one **Bleeding (5), Repeated**, which makes **one** Save at the end of the turn, against
the **highest DC** of its applications, and a pass removes all 5. Stacks of the same Duration merge (Long, Round, Repeated);
**1 Minute applications stay separate, each with its own timer**, and stacks of different Durations are remembered apart but
their effects are **added together** (a status's total is what every rule uses: Bleeding 2 for a minute and Bleeding 3 Repeated
are 5 true damage at the start of the turn, while a passed Repeated Save removes only the Repeated part). A status that does not
stack counts as 1 however many groups hold it. The sheet shows each group as a small tag ("2x 1 Round": stacks, the Duration, "5 rounds left"
or the DC). A **manual change of a status's number** on the sheet works on the Long group; lowering it takes from Long first,
then Repeated, then 1 Minute, then 1 Round. Statuses that existed before are Long. **Revert** on a card takes back exactly the
stacks of the Duration it gave (and brings back a status an end of turn removed). The sheet keeps the totals as `statuses` and the
groups as `statusGroups` (`{ id, key, stacks, duration, rounds?, dc? }`).

### Effects (decided)
An **Effect** is a named bundle of modifiers a character has for a while (a Dodge, a blessing, a curse): like a status, but made
of **parts** that the GM and the players compose freely (the "monolith" system, `shared/effects.js`; the levers follow the DC20
Foundry system's effect keys). **Definition:** name, description, an **icon** for the token, a **Duration**, optional **Uses**
and up to 20 parts. A part that changes nothing is dropped. **Parts (levers):**
- **Rolls:** Advantage levels, a flat bonus, Dice Roll Bonuses and the Automatic Critical Hit on a **scope**: all rolls; all Attribute rolls, all Saves,
  all Skill rolls, all Combat Mastery rolls, all attacks, Weapon / Magic / Manifest attacks, Initiative; or one stat, one Save
  (a stat or Physical / Mental), one skill, one Combat Mastery. They show as terms and sources in the roll breakdown. An Effect on one
  stat's Saves also counts on a Physical or Mental Save made with that stat (0.2.61, decided).
- **Against the bearer:** Advantage / Disadvantage levels and a bonus on the **attack rolls made against** whoever has the Effect.
  An attack is one roll against all targets, so the roll takes **only what every selected target shares** (the smallest in size,
  same sign); the chat names the Effects of the other targets that were not applied so the GM can use Edit. (decided)
- **Defence:** flat change of Physical / Mental Defence (never below 0): used by attacks and shown on the sheet ("With Effects").
- **Movement, AP and HP:** flat change of Movement (squares per AP), maximum AP and maximum HP (healing caps at the new maximum).
- **Damage, Crit and DC:** damage the bearer deals (added to the base damage of its attacks, noted on the card), damage it takes
  (flat, after resistances, never below 0), the natural roll that is a Critical Hit (negative lowers it from 20) and the DC of
  the Saves its statuses ask for (Automatic DC).
- **Resistance:** a temporary flat X, Half, Double or Immunity to a damage type, laid over the sheet's resistances.
- **Starts with:** statuses put on the bearer when the Effect starts (no Save, lasting as the Effect does: Until end of turn and
  Until start of next turn count as 1 Round) and Temp HP.
- **Saves against a status (0.2.63, decided):** Advantage levels and a bonus on the Saves against **one chosen status**, or **Immunity** to it. Immune, the
  status is kept off whatever puts it on (an attack, a wound, an Effect, a player's tap), the chat says "Immune to ...", and one that is there goes when the
  Effect starts. The GM can still set it by hand on the sheet, and then it stays (`sheet.forced`).
- **Note:** free text for the table, never automated.

**Duration:** *Until end of turn* (ends when the bearer ends their turn), *Until start of next turn* (ends when the bearer's next
turn starts: a Dodge; **put on somebody else, it ends when its maker's next turn starts**, 0.2.61, decided; if the maker is not in the fight,
the bearer's), *1 Minute* (5 rounds, counted at the end of each of the bearer's turns) and *Long* (until removed by hand,
the default). Durations count turns, so they only run in combat, and all but Long end with it. **Uses** (optional, 1 to 10): the Effect ends after that many
**attacks**: for a roll part, rolls it changed (spent when the roll is made, contests, action Stances and Heal rolls included); for an
against part, attacks rolled against the bearer (spent when the attack is rolled). A **Revert** of the action gives the uses back, and
making it again spends them again (0.2.61, decided). An Effect with no uses left ends. **The same Effect put on again refreshes**
the running one (duration and uses start over); it never stacks, different Effects add up. (decided)

**Where Effects live:** (a **player** does not see the Effects library in the General tab, it is the GM's view: a player puts an Effect on through a Basic Action, an Enhancement or an item; the sheet still lists the running Effects) a **global library** the GM edits (Arcane > General without a character) and each character's **own
library** (the sheet's `effectDefs`, edited by the GM or the owner in the General tab). A running Effect (`sheet.effects`) is a
**copy** of the definition, so editing the library never changes what is running. The sheet lists the running Effects (what each
does, how long, remove button) under the Statuses; the General tab can **Put on** any Effect on its character; an Effect shows as
an **icon on the token** (the Effect's own icon, a sparkle by default; game-icons.net, see Status icons), after the statuses. A **Stance's table shows the Effects of each band** (by name, with where they go) next to its other effects.
**Sources:** a Basic Action, a weapon, an Enhancement (a Manifestation's or a spell's too), a Stance band and an Improvised Action can **put Effects on** the user or
the selected targets (`effects: [{ id, to: 'self' | 'target' }]`, references into the library); they **land whether or not the
attack hits**. Every change goes through the journal, so a chat card's **Revert** removes what it added and brings back what it
removed (including spent uses). A card line shows "Gains / Refreshes {effect}" and "{effect} ends".
An **item** can carry Effects too (`item.effects`, on its user only): using the item (the Use button) puts them on, as one card with Revert.

### Basic Actions (decided)
**Icons (decided):** every Basic Action has an **icon** (`icon`, one of `ACTION_ICON_KEYS`, or none) and shows it to the left of its name in the list: the
**same icons the Foundry DC20 system assigns to its Basic Actions** (read from its `packs/system-items`: Attack is the sword, Move the winged foot,
Spell the explosion, Dodge and Full Dodge the paralysis figure, Disengage and Full Disengage the crossed swords and shield, Hide the cowled head,
Help the die target, Object the chest, Feint the ice aura, Taunt the eye, Intimidate the screaming face, Grapple the DC20 system's grappled grip,
Shove the thrust, Tackle the falling figure, Throw the acid splash, Disarm the lever, Analyze Creature the book, Calm Animal the paw print, Combat Insight the
light bulb, Conceal the bag, Investigate the village, Search the cave, Medicine the health cross, Pass Through the exit door and Extend Jump the
upgrade arrows; `DEFAULT_ACTION_ICONS`). Foundry's core icons are the **game-icons.net** glyphs (CC BY 3.0; Lorc, Delapouite and other authors;
https://game-icons.net, so this credit must stay) under other file names; they are drawn in the text colour (`basicActionIconData.js`, 27 icons:
the 25 the shipped actions use plus Foundry's Mounted Defense and Sustained Action ones, `shield` and `clockwork`). An action stored before icons existed gets
its shipped icon the first time it is listed; one the GM saved with **no icon** keeps none. The GM chooses the icon in the edit dialog (**Icon**), for
a shipped action or a new one.
The things anybody can do on their turn, from DC20's Basic Actions, in the **General tab**: a **Basic Actions** button opens a small, compact list (**closed at first**, so it does not take room; tap a name to read its text, **Use** beside it; on a PC the list breaks into **three columns** like the other sections, two on a tablet and one on a phone) (`shared/basicActions.js`).
Shipped with the app (the GM can edit, delete and add actions; a deleted one stays deleted): Attack, Move, Spell (text only: they
point to the footer attack, the D-pad and the Magic tab), Dodge (1 AP: Effect *Dodge*, Disadvantage on the next attack against
you, Until start of next turn, 1 use), Full Dodge (2 AP, all attacks), Disengage, Full Disengage, Hide, Help (1 AP: a d8 Help
Die to the selected targets), Object, Feint, Taunt, Intimidate, Grapple, Shove, Tackle, Throw, Disarm, Analyze Creature, Calm
Animal, Combat Insight, Conceal, Investigate, Search, Medicine, Pass Through and Extend Jump. Not included: the weapon styles,
Martial Enhancements, the MP/SP converters, Opportunity Attack, Spell Duel and Sustained Action. Attack, Move and Spell have no Use
button (their text says where to go). An action has a name, text, an
**AP cost**, an optional **roll** (a Tarrot roll: Athletics became Weight Manipulation, Acrobatics Body Movement, Stealth Concealment (Body
Movement until 0.2.62; a Hide that still had that roll was changed once),
Insight and Awareness Awareness, Trickery Fine Motor Skills, Influence and Intimidation Likability, Knowledge and Medicine
Symbolism; the GM can change each), **Effects** and **statuses (conditions)** it puts on the user or the selected targets, and an optional **Help Die**. A status goes through the same rule as an attack's statuses (see Status Saves and Durations): one with a Save is only put on after that Save fails, with its Duration and DC (Automatic DC is the user's).
**Using an action** (the GM, or the player of the character) is **instant**: it spends the AP (in a fight only), posts
the roll, puts the Effects on and gives the Help Die, and posts **one chat card** the GM can Revert or Change.
**Contests and DCs (0.2.47, decided; replaces "judged by the GM" and Open question 16; `server/contests.js`):**
- A **contested** action (`contest.against`: the rolls a target may defend with) makes **each selected target defend**: a PC's
  player gets a prompt (the user's total, and one button per allowed roll with its modifier; the GM can roll for an absent player),
  the GM's characters defend at once with their **best** roll. The user must **beat** the defence: **a tie goes to the defender**.
  The card shows both totals and who won; the defender's roll is posted in the chat.
- A **DC** action is judged against its DC (meeting it is a success), and "each 5 over" counts for its steps and Temp HP.
- On a **success** the action's statuses land **with no Save** (the contest took its place; a status from a contest is marked as put on
  by the user), its Effects go on, and its extras happen; on a failure nothing does.
- The shipped ones: **Feint** (vs Awareness: the target gets *Feinted*, the next attack against it has Advantage and +1 damage),
  **Taunt** and **Calm Animal** (vs Mental Save: Taunted for 1 Round / 1 Minute), **Intimidate** (vs Mental Save: Intimidated 1
  Round), **Grapple** (vs Body Movement or Weight Manipulation: Grappled), **Shove** (the same: the user first picks **Push**, "pushed
  1 Space and 1 more for every 5 over: move the token", or **Knock Prone**), **Tackle** (Grappled and Prone on the target, Prone on the
  user), **Disarm** (vs Body Movement, Weight Manipulation or Fine Motor Skills; dropping the item is for the table), **Combat
  Insight** (vs Likability or Fine Motor Skills), **Pass Through** (vs Body Movement or Weight Manipulation); **Analyze Creature**
  (DC 10: statistics learned, 1 and 1 more per 5 over), **Medicine** (DC 10 on the selected target, or the user: ends Bleeding, 1 Temp
  HP per 5 over) and **Extend Jump** (DC 10: +1 Space on a failure, +2 and 1 more per 5 over on a success). Hide, Search, Conceal,
  Investigate, Object and Throw stay for the GM (against creatures nobody selects, or a ranged attack).
- The GM's editor has **The roll is judged**: by the GM, in a contest (pick the rolls the targets defend with), or against a DC.
  A database made before 0.2.47 gets the shipped contests once, on the shipped actions still in its list.
- Events: `basic:use { ..., option }`, `contest:ask` (to the defender's player), `contest:pending` (to the GM), `contest:answer
  { id, choice }`, `contest:resolved`, `contest:list`. An action that aims at others needs a selected target. The shipped Dodge, Full Dodge, Disengage and
Full Disengage Effects are global Effects of their own (`default:*`).

## Feature design

### Character sheet
Fields are hard-coded in the repo as a schema. Characters are stored permanently in Turso. PCs and
NPCs share one sheet. (decided)

What it holds:
1. **AP** (Minion checkbox for NPCs) and HP.
2. **Stats:** each a big number. Under each, two small rectangular buttons, each half the stat
   box width: left rolls the Attribute Roll, right rolls the Save Roll. Luck has no Save button.
   Physical Save and Mental Save shown as the two special saves.
3. **Combat Masteries:** Magic, Stances and Manifest, three in a row, each with its colored glow.
4. **Skills** with Mastery tier.
5. **Features:** free-form list, each with name and description.
6. **Inventory:** each item has name, description, optional uses (max 1 to 100) and a State chosen from a
   drop-down whose options are defined per item. Names need not be unique; same-named items are
   distinct. Items can be copied (full copy, same name). Trading between PCs needs the receiving
   player to accept a confirmation dialog: decline does nothing, accept moves the item. The GM can
   move items between any PCs and NPCs without confirmation.
7. **Resistances, Statuses and Effects.**

Experience Modifier, Physical/Mental Defence, X Defences and max HP are editable fields.

**Layout (decided):** the interface fills the whole width of the screen, and the same
goes for every page: unused space is filled, not left empty.
- **Sheet on a PC (1024 px and wider):** **three equal columns** (0.2.25, decided, to make them about as long as each other). Left:
  the Portrait, the vitals (AP cubes, HP, Rest Points, Blood Oxidization, Help Dice, Physical and Mental Defence, Movement, Size,
  Experience Modifier, Height), the Battle remote and, at the end of the column, the **Attack Presets** (with the **Action Builder**
  button). Middle: Stats, the **Combat Masteries** (three in a row), Skills, then **Resistances, Statuses and Effects**. Right: Features,
  Body, Inventory, Counters, Scene, Pictures and Token. Measured on an empty sheet the columns were about 1205, 910 and 1400 px before
  and about 1070, 1350 and 1000 px after; the right column grows with features and items, so it evens out in play. The name, the
  Back link and the Sheet | Arcane switch share one row. On a phone it stays one column, in the old order (vitals, Combat Masteries,
  attacks, Stats, Skills, Features, Body, Inventory, Resistances, Statuses, Effects, Counters, appearance).
- **Defences:** Physical Defence has a faint shield and Mental Defence a faint brain drawn behind the value.
- **Tints (20% transparent):** every Stat card and every Skill row is tinted by its stat: Strength red, Dexterity
  green, Intelligence blue, Spirit purple, Luck yellow. A skill that takes the better of two stats has a gradient from
  one colour to the other (Body Movement red to green, Likability purple to blue...); the Prime skill (Awareness) has a
  gradient through all five colours (decided).
- **Scroll bars** everywhere are thin and in the interface's violet and dark colours.
- **Card grids:** Stances (in the order of the zodiac), Spell Drafts, Created Spells, Tarot Cards, Manifestations,
  Weapons and Enhancements are grids: 3 cards per row on a PC, 2 on a tablet, 1 on a phone (decided). The mini picture
  of a spell scheme on a draft is larger. The spell editor and a Stance's tree with its table sit side by side on a PC.

Decided for the sheet:
- **Item uses:** a Use button subtracts 1; the number can also be typed. At 0 the item stays,
  marked empty, and can be refilled.
- **Item State:** the drop-down starts empty; options are created per item.
- **Edit rights:** the owner and the GM edit everything on a PC; only the GM edits an NPC.
  Enforced server-side.
- **Roll results:** go to the global chat log (next section), not a private popup.

Behaviour:
- **Editing:** number fields save when they lose focus or on Enter; invalid or out-of-range input
  reverts. Edits from any device appear live on the others (last write wins per field; each
  character's writes are serialised on the server, so two devices editing at once never overwrite
  each other's fields).
- **Rolling:** on a touch screen a tap on any roll button always opens the roll dialog (long-press
  was unreliable on iOS). With a mouse, a click rolls at once and a right-click opens the dialog. The
  dialog shows one live formula about to be rolled, with the dice count and every bonus and its
  source (the same plan the server uses, `shared/roll-plan.js`), for example `1d20 + 3(Dexterity)
  - 2(Custom)`; when statuses or extra levels add dice it also says why (`3d20, keep the lowest:
  Disadvantage 2 (Dazed 2)`). Below it are a stepper for extra Advantage levels (up to 10 either
  way; negative for Disadvantage) and a custom modifier (-99 to 99, labelled Custom); the formula
  updates as you edit. The total of all levels (statuses plus manual) is capped at 10, so a roll
  never exceeds 11 dice. The result goes to the chat and the
  roller's chat panel opens. (decided)
- **Negative numbers:** iOS digit pads have no minus key, so every field that can be negative
  (stats, X Defence, HP, resistance value, custom modifier) opens the full keyboard and the minus
  is typed. Only a whole number (optionally negative) within range is saved; anything else reverts.
  (decided, replaces the earlier +/- button)
- **Advantage levels** work as in DC20: each level adds one d20; the roll keeps the highest (net
  Advantage) or the lowest (net Disadvantage); Advantage and Disadvantage levels cancel. Dazed (2)
  means 2 levels of Disadvantage, so 3d20 keep the lowest. (decided)
- **Statuses apply to rolls automatically**, including quick rolls (`shared/status-effects.js`):
  Dazed X, Impaired X (Disadvantage X on mental / physical checks: Attribute and Skill rolls whose
  stat is Intelligence or Spirit / Strength or Dexterity), Disoriented X and Weakened X
  (Disadvantage X on mental / physical saves), Grappled, Immobilized, Restrained (Disadvantage on
  Dexterity saves), Exhaustion X (-X on every check and save). The roll dialog shows them and the
  roller can add more levels on top. **Combat Mastery rolls (decided):**
  Impaired X and Hindered X (Disadvantage X) change a **Stance roll**, Dazed X (Disadvantage X) a
  **Manifest roll**, and Exhaustion X (-X) both of them; **no status changes a Magic roll** (so not
  the spell's attack, its durability check or the crafting roll either) except Blood Oxidization. For attack rolls see "Statuses on
  attacks". (decided)
- **Combat Mastery rolls:** each Combat Mastery nameplate is a button, all three in the standard UI
  colour (the coloured glow stays behind the box). A Mastery roll is
  d20 + the Mastery + the Experience Modifier, shown as `1d20 + 4(Mastery: Magic) + 3(Experience
  Modifier)`. (confirmed)
- **Group saves:** Physical Save is the better of (Strength + Strength Defence) and (Dexterity +
  Dexterity Defence); Mental Save likewise for Intelligence and Spirit. (decided)
- **Awareness** scales from the highest of all five stats, Luck included. (confirmed in playtest)
- **Minion** can only be set on NPCs; it lowers max AP to 2 and clamps current AP.
- **Resistances:** each damage type has a flat X, Half, Double, Immunity and Consumption. Empty rows
  are dropped. Each row starts with its damage type icon.
- **Statuses:** all 39 are addable; stackable ones have a +/- counter, and rule text shows "X"
  replaced by the stack count. The text lives in
  `shared/rules-data.js` and a test fails if it drifts from the table above.
- **Item State options** are added after the item is created (Edit). The chosen State shows on the
  item's row in a tag in the standard UI colour (never colour-coded per state) before the uses: fixed size, room for 7 characters on each of 2 lines,
  the rest cut off with an ellipsis. (decided)
- **Status list:** each status shows at most 2 lines of its description in the add list and on the
  sheet; tapping an active status shows its full text.
- **Who can see a sheet:** the GM and the PC's own player only. Other players cannot open or
  receive updates for it. (confirmed in playtest)
- **Trading:** a player offers an item to another PC; the recipient gets a confirm dialog on any of
  their devices. Accept moves the item (it arrives as a distinct copy with a new id); decline does
  nothing. Pending offers are held in server memory (a reload shows them again, a restart loses them). The GM's Send moves
  an item between any two characters at once, with no confirmation. The Effects that item had on its giver while equipped go off.
- **Using an item (0.2.61, decided)** posts one card, "Ivar uses Healing Potion (2 left).", with Revert (its use and its Effects come back).

### Body, equipment and armor (0.2.4 to 0.2.7)
A character's body has six parts: **Head, Chest, Left Hand, Right Hand, Left Leg, Right Leg** (`shared/body.js`). It is drawn on the
sheet as a **body figure**: since 0.2.12 it is **the user's own puppet picture** (a bald man in a grey tunic with a belt, dark trousers
with knee patches and brown boots, drawn in a bold flat style), used as it is (`client/src/assets/body-puppet.webp`; its white background
was made transparent and it was cropped and halved to 353 x 738). Before that (0.2.5-0.2.11) it was an SVG drawing after the same picture.
- The six parts are **regions traced on the picture** (`client/src/components/body/BodyFigure.jsx`, in the 1024 x 1536 coordinates of the
  original): Head (with the neck), Chest (tunic, belt and skirt), each Hand (sleeve, arm and hand), each Leg (trouser leg and boot); the
  left side is the right side mirrored. A region takes taps and hovers.
- The state is laid over the part **cut to the picture's own shape** (an SVG alpha mask of the picture), so only the drawing is tinted:
  violet when hovered or picked, gold when armored, red by how hurt it is, darkened when dimmed (the healing popup's unhurt parts).

The character's left is on the viewer's right. There is **one figure for every character** (the male and female variants and the GM's
switch of 0.2.4 were dropped in 0.2.5). Temp NPCs have no body.

**Body section:** in the sheet's right column, above the Inventory.
- Hovering a part lights it up. Tapping it shows its details: Physical and Mental armor, its **damage bar** (one segment per open wound,
  coloured by how bad it is, and one grey segment of plain damage), its **wounds** (tap one for what it does, with how much of it is
  healed), what is worn there, what is held (Hands) and No-slot items.
- With no part picked, it lists everything equipped.
- **What an item does (0.2.60, decided):** every worn or held item shows it under its name, in the list and in a part's details: a weapon's
  damage with its type's icon, the Defence it is rolled against, AP, Range, dice, statuses and Unique Effects; armor's scores; the Effects
  it gives while equipped; its uses and State (`ItemFacts.jsx`).
- Armored parts are outlined and shaded gold; parts are tinted red by their damage (twice the damage over max HP, capped).
- A wound's penalties also show among the running Effects with a "Wound" tag; they cannot be removed by hand ("A wound ends when its
  damage is healed.").

**Equipping:**
- An item may say where it **equips to** (the item editor's "Equips to"):
  - **Worn** on a fixed set of parts (a full suit takes Chest, both Hands and both Legs).
  - **Held** in one hand or both hands.
  - **No slot** (rings, gloves, an undershirt): equipped without taking a slot, sitting on the parts ticked, which its armor covers.
- Each part holds **one worn item** and each Hand also **one held item**.
- A **one-handed** item is held in the hand picked when it is equipped (the item card has "Hold in left hand" and "Hold in right
  hand").
- The owner or the GM equips and unequips any time, for free.
- **A slot that is taken refuses** ("Take off Breastplate first."); nothing is swapped on its own.
- Changing where an item equips takes it off. So do giving it away, copying it and deleting it.
- **Weapons must be held** to attack: a weapon item always equips as Held (one hand, or both for a two-handed weapon).
  - In the Arcane tab, a weapon item that is not held is **greyed out** ("Not held") and cannot be picked; it is held from the
    Inventory.
  - Unarmed is always available.
  - An attack with an unheld weapon is refused ("Hold Bow to attack with it.").

**Armor:**
- The item editor has an **Armor** switch with two scores, **Physical and Mental**, each from -2 up.
- Armor counts only **while equipped**, on the parts it is equipped to. On a part, **every equipped armor covering it adds its score**,
  No-slot items included.
- An attack on a part rolls against **Defence + that part's armor score of the same kind**. Example: a Mental called shot to a Head
  wearing a hood of Mental 3, against Mental Defence 15, must beat 18. The roll card shows that number; the GM card shows "armor +3" by
  the Defence and a chat row "Armor on the Head: +3 (in the Defence)".

**Effects while equipped:** any equippable item can list Effects (from the global library or the character's own), each
with a **trigger**:
- **Constant:** on while the item is equipped. It shows among the running Effects; only its ongoing parts count (its "Starts with"
  statuses and Temp HP are not handed out, so re-equipping gives nothing).
- **On attacks against the holder:** counts only for an attack against the holder.
- **On attacks to its parts:** counts only for an attack on a part the item sits on.

Mechanically, equipping puts on an instance of each Effect, tagged with its item and trigger. It goes when the item comes off or stops
listing it, and an instance whose uses run out comes back only when the item is put on again. The two on-attack triggers change only
that attack: against-bearer Advantage and bonus, Defence, resistances, damage taken, and their "Starts with"
statuses (no Save, lasting as the Effect does) and Temp HP given on every hit.

**Called shots and hit location (0.2.6):**
- **One target with a body:** after the setup and the Help Dice prompt, the attacker gets a popup with the target's figure ("Where do you
  strike X?"). Players see which parts are armored but no numbers; the GM also sees each part's P/M armor. The attacker taps a part and
  **Strike** (a **called shot, -2 to hit**), picks **Generic attack (no bonus)**, or Cancel (no attack). (Until 0.2.31 a called shot was +0 and a
  generic attack +2; changed by decision.) This is asked by `body:aim` before the roll.
- **Two or more targets, an area, a temporary NPC, or an Improvised Action:** no popup; every target is a generic attack.
- **What a hand holds shows on the figure (0.2.31):** a small badge by the palm of each hand: amber with a blade when it holds
  something, blue with a ring when something is only worn there (gloves, a ring); hovering it names the items. On the sheet and the
  combat card.
- A generic attack still lands on a **weighted random part, rolled per target** (Head 1, Chest 5, each Hand 3, each Leg 2). That
  part's armor raises the Defence just like a called shot. A called shot's -2 is a roll term labelled "Called shot".
- The GM's Change window shows each target's part, with a picker to change it and a "Called shot" box. Changing the part asks the server
  for that part's Defence again; switching a target between called and generic moves that target's total by 2 ("Total 22"). A hit that
  will open a wound says "(opens a wound)".
- A temporary NPC has no body: no part, no armor, no wounds.
- **Hand wounds** weigh on attacks with the item held in that hand (their bonus is a roll term, their Disadvantage a roll level, both
  labelled with the wound's name). Unarmed and spells are not tied to a hand.

**Damage, wounds and healing (0.2.6, 0.2.7):**
- Only HP damage is recorded (what Temp HP absorbs leaves no mark). Every HP loss lands on a part:
  - an attack: its part;
  - Bleeding and Burning: the part of the attack that gave the status;
  - anything else (a cost, letting blood, typing a lower HP, a status put on by hand or by an Effect): a weighted random part.
  - How: every sheet change goes through one place (`updateSheet`, `recordUnplaced` in `shared/body.js`). An HP drop that the change did
    not record on a part itself, that is not HP pushed into the held HP, and that is not just the maximum falling, lands on a random part.
  - A status group remembers the part of the **latest hit** that added to it (`statusGroups[].part`); Bleeding and Burning hurt that
    part, or a random one when no hit gave them (decided).
- **The Save against a wound (0.2.9, decided):** a Heavy Hit or better (a Critical too) that takes HP first records that
  damage as plain damage on the part; then the target makes a **Save against the wound**, so a light Heavy Hit rarely causes heavy
  trauma:
  - **Mental Save** against **Psychic, Soul, Sound and Decay** damage; **Physical Save** against every other type (True included).
  - **DC 10 + twice the HP the hit took** (after Temp HP): 5 HP is DC 20.
  - Rolled like a status's Save: a non-player character rolls at once; a player gets the Save prompt ("Save against a wound", may spend
    AP for Advantage); the GM can roll for a player who is away (`save:answer`). The attack card says "waiting for X" meanwhile, and the
    answer posts its own card (its Revert takes the wound back).
  - **Pass:** no wound; the damage stays plain damage ("No wound: the damage stays plain damage on the Chest."). **Fail:** the wound roll
    below is made and that damage moves from plain damage into the wound (less if some was healed in between).
- **Wounds** open on a **failed Save after a Heavy Hit or better, on any part**. The wound index is rolled:
  - Heavy Hit: d10.
  - Brutal Hit: two d10, keeping the worse.
  - Critical: a d3 among 8, 9 and 10 (whatever the severity).
  - The roll is shown on the card ("Wound roll 2d10, the worse counts: 3 and 8, so 8."), then "Wound on the Head: Concussion (5
    damage). ..." with what it does.
  - A hit whose damage all went into Temp HP (no HP lost) opens no wound and records nothing.
- Wounds 1-5 depend on the **body part** (the Hand list serves both Hands, the Leg list both Legs). Wounds 6-10 depend on the **damage
  type**; **True damage uses the Bludgeoning list** (decided).
- A wound holds the HP damage of the hit that opened it, and stays open until that damage is healed. A second copy is a separate
  instance; their penalties add up.
- Wound penalties are automated, built from Effect parts. Its "Starts with" statuses are put on once, when it opens, **with no Save**
  (decided), and carry the wound's part.
- A wound that disables a hand (Shattered Arm) makes it let go of what it holds; the hand holds nothing until the wound closes. Broken
  Fingers stops the hand helping to hold a two-handed item (`body.disabledHands`, `body.noTwoHands`, worked out from the open wounds).
- **Healing (0.2.7):** HP rises at once, and the healed points wait in `body.heal` ("N healing to place") and open a
  **healing popup** with the figure: for a PC on the player's devices, for an NPC on the GM's screen (the server's `body:heal_pending`).
  The sheet's Body section shows the green badge "N healing to place", which reopens it; the owner or the GM can place points, and
  "Later" closes it. The points never exceed what is recorded on the body (plain damage plus what each wound still needs).
  - Any HP rise counts (a rest, a GM typing a higher HP, Consumption), except healing that only undoes recorded damage (a Revert of an
    attack card): every change goes through `settleHealing` in `shared/body.js`.
  - **The popup (redone in 0.2.29, decided):**
    - **HP** now ("HP 10 / 20", and "+n held by wounds"), on a bar with a **faint glow** up to the HP once every waiting point is placed
      and a **bright glow** for the point being picked (a wound that lowers the maximum raises it again when it closes, and held HP
      flows back); the texts "All placed: x / y" and "This point: x / y" give the numbers. The bar marks the maximum now and where it goes.
    - The **figure** with each hurt part's damage as a number on it.
    - **Beside it, every wound and each part's plain damage** in one list: name, part, healed / needed, the max-HP penalty; the picked
      one also shows what it does. Hovering (a mouse) or a first tap (a touch screen) **draws a line from it to its part** and lights the
      part and the preview; a click, or a second tap, places 1 point there (`body:heal`). Tapping a part on the figure picks its first
      entry the same way.
    - **Place all** (`body:heal_all`) places every waiting point by the usual rule: the worst open wound first (the highest index, then
      the most left), then plain damage part by part (`placeAllHeal` in `shared/body.js`).
    - **Undo last point** (`body:heal_undo`) takes the last placing (one point, or a Place all) back: the server remembers the HP and
      body before and after each placing (in memory, the last 20) and refuses once anything else has changed them.
    - The popup no longer closes by itself when the last point is placed (so it can still be undone); its button reads Done then.
    - **The bar fills as points are placed (0.2.31, decided by the user's report):** HP rises at once when healed, but the bar (and "HP
      x / y") counts only what is placed so far: HP less the points still waiting. Each point placed fills it by one; the faint glow runs
      to where it ends once all are placed, the bright one to where this point takes it.
  - A wound closes when all it needs is healed; the chat says "X: the wound Y is healed." A hurt part is tinted red; an unhurt one is dimmed
    in the popup.
  - The combat card shows the same Body section, smaller, with the figure tinted by damage.
- The **Wounds library** is on the GM's Arcane page under the Effects for everyone: **80 fixed slots** (decided), a list
  picker (Head, Chest, Hand, Leg 1-5; each damage type 6-10) and 5 cards per list. The GM edits a slot's name, text, penalties (the Effect
  parts), statuses it starts with, the hand levers (Hand slots) and "needs twice its damage healed"; an edited slot is marked and has
  **Reset to default**. No adding or removing. The tables below are the defaults (`shared/wounds.js`); an opened wound keeps a copy of
  its slot as it was.
- Revert and Change on an attack card undo its part damage and wounds.

#### Balance rules (the user's)
- **Disadvantage on Attacks is a severe effect.** It appears only at 5 in the part lists and at 9-10 in the type lists.
- **Max AP -1 is even worse.** It is the *only* effect of Chest 5, appears nowhere else in the part lists, and appears in the type lists
  only at 10, twice (Cold, Lightning).
- **Legs** follow a ladder in half steps, with "Dis 1 on Dexterity rolls" as the half step. The worst leg wound is Movement -3 and nothing
  else.
- **Hand wounds affect only that hand**, through attacks made with what that hand holds (Unarmed is not tied to a hand). Hand 5 drops
  what the hand holds and makes it unusable; the other hand is untouched.
- **Max HP reductions** follow the held-HP rule below, so healing is never lost.

#### Wounds 1-5: by body part
| # | Head | Chest | Hand (each, only that hand) | Leg (each) |
|---|---|---|---|---|
| 1 | Ringing Ears: Dis 1 Awareness | Bruised Ribs: Dis 1 Stamina | Jammed Fingers: -1 to attacks with what this hand holds | Twisted Ankle: Movement -1 |
| 2 | Split Brow: Dis 1 Awareness and Symbolism | Cracked Ribs: Dis 1 Strength rolls | Sprained Wrist: -2 to attacks with what this hand holds | Torn Calf: Movement -1, Dis 1 Dexterity rolls |
| 3 | Concussion: Dis 1 Intelligence and Spirit rolls; starts Dazed 1 | Torn Muscles: Dis 1 Strength rolls and Weight Manipulation, Physical Defence -1 | Deep Gash: -2 to attacks with this hand; starts Bleeding 1 | Deep Thigh Cut: Movement -2 |
| 4 | Cracked Jaw: Dis 1 Likability, Mental Defence -1; starts Dazed 1 | Punctured Lung: Dis 1 Stamina and Physical Saves; starts Bleeding 1 | Broken Fingers: Dis 1 on attacks with this hand; it cannot help hold a two-handed item | Dislocated Knee: Movement -2, Dis 1 Dexterity rolls |
| 5 | Skull Fracture: Dis 1 on all Attacks, Dis 1 Mental Saves; starts Dazed 2 | Crushed Chest: max AP -1 (nothing else) | Shattered Arm: drops what it holds; the hand cannot hold anything until healed (worn items stay) | Shattered Leg: Movement -3 (nothing else) |

"Dexterity rolls" means Dexterity Attribute rolls and Dexterity Saves. "Strength rolls" works the same way.

#### Wounds 6-10: by damage type
| Type | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Fire | Scorched Skin: Fire vulnerability 1 | Blistered Burns: Dis 1 Stamina; starts Burning 1 | Charred Flesh: Physical Defence -1, max HP -2 | Seared Nerves: Dis 1 on all Attacks; starts Burning 2 | Immolated: max HP -5; starts Burning 3, Exhaustion 1 |
| Cold | Frostnip: Dis 1 Fine Motor Skills | Numb Limbs: Movement -1 | Frostbite: max HP -2; starts Slowed 1 | Frozen Blood: Dis 1 Physical Saves and Speed | Deep Freeze: max AP -1; starts Immobilized (1 Minute) |
| Acid | Etched Skin: Acid vulnerability 1 | Corroded Gear: Physical Defence -1 | Melting Flesh: Dis 1 Stamina; starts Bleeding 1 | Burned Eyes: Dis 1 Awareness; starts Blinded (1 Minute) | Dissolving: max HP -4, Physical Defence -2; starts Blood Oxidization 1 |
| Poison | Nausea: Dis 1 Stamina | Tainted Blood: starts Weakened 1 | Fever: Dis 1 Intelligence and Spirit rolls | Toxic Shock: Dis 1 Physical Saves; starts Dazed 1 | Lethal Dose: max HP -3; starts Doomed 1, Weakened 2 |
| Lightning | Static Jolt: Dis 1 Initiative | Twitching Muscles: Dis 1 Fine Motor Skills and Speed | Arc Burns: Lightning vulnerability 1, max HP -2 | Seizure: starts Stunned 1 | Arrhythmia: max AP -1; starts Stunned 2 |
| Sound | Ringing: Dis 1 Awareness | Burst Eardrum: starts Deafened | Rattled Bones: Dis 1 Physical Saves | Disorientation: Dis 1 on all Attacks; starts Disoriented 1 | Shattered Resonance: max HP -3; starts Deafened, Stunned 1 |
| Bludgeoning | Bruise: Dis 1 Stamina | Deep Bruise: Movement -1 | Fractured Bone: Dis 1 Strength rolls, Physical Defence -1 | Dazing Blow: starts Dazed 2 | Crushed: max HP -3; starts Prone, Impaired 2 |
| Slashing | Shallow Cut: starts Bleeding 1 | Gash: starts Bleeding 2 | Torn Muscle: Dis 1 Strength rolls; starts Bleeding 1 | Severed Tendon: Movement -2, Dis 2 Speed; starts Bleeding 2 | Mangled: max HP -4; starts Bleeding 3, Impaired 1 |
| Piercing | Puncture: starts Bleeding 1 | Embedded Shard: Dis 1 Speed and Body Movement | Deep Puncture: Physical Defence -1; starts Bleeding 2 | Pierced Organ: Dis 1 Stamina and Physical Saves; starts Bleeding 2 | Impaled: max HP -3; starts Immobilized (1 Minute), Bleeding 3 |
| Soul | Faded Spirit: Dis 1 Soul Control | Hollow Echo: Dis 1 Spirit rolls | Withering: max HP -3; starts Weakened 1 | Soul Tear: Mental Defence -1, Dis 1 on Magic and Manifest attacks | Soul Rend: Mental Defence -2, Dis 2 Spirit rolls; starts Doomed 1 |
| Decay | Grey Patches: Dis 1 Likability | Rot: Decay vulnerability 1, max HP -1 | Necrosis: needs **twice its damage** healed to close; max HP -2 | Wasting: Dis 1 Stamina; starts Exhaustion 1 | Decomposing: max HP -5, needs twice its damage healed; starts Doomed 1, Weakened 1 |
| Psychic | Headache: Dis 1 Intelligence rolls | Intrusive Thoughts: Dis 1 Astrology and Symbolism | Paranoia: Mental Defence -1; starts Frightened (1 Minute) | Fractured Mind: Dis 1 Mental Saves; starts Dazed 1 | Mind Break: Dis 2 Intelligence and Spirit rolls, Mental Defence -2; starts Terrified (1 Minute) |

#### Max HP wounds: the held-HP rule (so no HP or healing is ever lost)
Terms:
- **Base max (M):** the sheet's max HP with Effects.
- **Wound reduction (R):** the sum of the open wounds' "max HP -r".
- **Effective max (E):** M - R.
- **Held HP (H):** one number on the body, never more than R.

The rules:
1. **A wound opens (changed in 0.2.28, decided):** the maximum falls first and takes the same HP with it, then the hit's damage counts:
   HP drops by r as E drops by r. Example: 10/10, a hit for 3 opens "max HP -2": 5/8. Healing those 3 closes the wound: 8/10. The r is
   not damage on a part (it is not healed back). (Before 0.2.28 only HP above the new maximum moved into the held HP, so the
   wound's damage could look healed while HP was already full.)
2. **Healing:** HP rises, but never past E. Healing that would go past E moves into **H** (up to R). Only what exceeds even that is
   discarded, exactly as healing past a normal maximum is. The healing popup counts the **whole** healing, so all points can still be
   placed on parts and wounds.
3. **A wound closes** (its damage fully healed): E rises by r, and up to r of **H** flows back into HP (never past the new E). H can
   never be larger than the reductions still open.
4. **Revert** of the card that opened the wound reverses steps 1 and 3 exactly; the journal records H.
5. The sheet shows "+5 held by wounds" in the HP bar (and the combat card next to its HP), so the held part is visible.
6. A rest can spend Rest Points up to the maximum and on into the held HP (`healRoom`). Healing that clamps at the maximum by itself
   (Consumption, Burning on a Fire-consuming character) is not carried into the held HP.

Two worked examples:
- **A wound that lowers the maximum:** HP 20/20. A hit for 1 opens "max HP -5": 14/15. Healed for 3: HP 15 (the cap) and 2 held. The
  point placed on the wound closes it: max 20, and the 2 held flow back: 17/20.
- **Held HP from healing:** HP 12 / 18 (base 20, Charred Flesh -2, wound damage 6). Healed for 8: HP rises to 18 (the cap) and 2 is
  held. All 8 points are placed. Once the wound's 6 are placed it closes: max 20, and the 2 held flow back, so HP is 20.

This rule applies only to wound reductions. Max HP changes from Effects keep today's behaviour.

Wound penalties use the Effect levers (roll parts with scopes, Movement, max AP and max HP, Defence, resistance (a negative flat
value is a vulnerability) and "Starts with") and three of their own:
- a **hand-scoped attack penalty**, for attacks with an item held in the wound's hand;
- **disabling a hand**;
- a **heal factor** (Decay's "needs twice its damage healed").

### Small interface rules (decided)
- **No text selection on a double click (decided, 0.2.8):** a double or triple click never selects text anywhere in the app, except inside
  text fields (`client/src/main.jsx`); dragging to select text still works. Opening the combat card also lets go of any selection. (A
  double-click on a token used to open the card with the whole page selected.)
- **Pop-ups close on an outside tap (decided, 0.2.16; replaces "close only with their own buttons"):** a tap or click on the empty
  space around a dialog, a modal drawer (Scenes) or the Music panel closes it, on phones and computers. Only a clean one counts: the
  press must start on that space and end there without dragging, so selecting text inside a window and letting go outside it never
  closes it (`client/src/lib/outsideClose.js`). Dialogs are drawn above everything else (a portal into the page body), so the Chat
  button, the Hide interface eye and the GM Tools never cover them. The Cast drawer is not modal (the map stays usable) and keeps its
  Close button.
- **Escape (0.2.61, decided)** closes the topmost window: a dialog, the combat card, a drawer. In a number or text field that keeps an old
  value, the first press only puts that value back (`client/src/lib/useEscape.js`).
- **Asking before deleting (0.2.61, decided):** a picture, a feature, an event note, a relationship card and an arrow ask first, naming what
  goes (`Confirm.jsx`).
- **Double clicks (0.2.61):** a button that acts on the game (Attack, Use, Done, Escape) acts once: another press while it works, or
  within half a second after, does nothing (`useOnce.js`).
- **Parameter icons:** Movement, Size and Experience Modifier on the sheet have a faint drawing behind their value (footsteps,
  a growing square, a star), large, semi-transparent and on the right, exactly like the shield and the brain behind the
  Defences.
- **Notes on stones** (in the Spell Drafts and in the editor) are shown in the interface's standard text size.
- **Icon:** the web service has an icon (a wooden box of Tarrot cards): `client/public/favicon-32.png`, `icon-192.png`
  and `apple-touch-icon.png` (on the interface's dark colour), linked from `client/index.html`.
- **Drop-down menus** are dark with light text, in the interface's colours (`color-scheme: dark` and styled options), not
  the browser's light list.
- **Buttons on a PC:** the Improvised Action button is compact (full width only on a phone); the target pickers lay the
  characters or areas out **three per row** on a PC.

### UX pass (0.2.15, decided)
An audit against common interface practice (touch targets, feedback states, content not covered, short pages); the user chose which
findings to fix and how.
- **Chat button:** the round floating Chat button slides away while the page is scrolled **down** and comes back on any scroll **up**,
  when a new message arrives, at the top and at the very bottom of the page (pages leave room for it there), so it never sits on what is being read. In the Arcane
  tab it stays in the footer row, as before.
- **Arcane footer:** the footer's height is measured (CSS variable `--footer-h`); the tab leaves that much room plus a margin at its
  bottom, so no card is hidden behind it, and the chat panel and chat pop-ups open above it.
- **Sheet frame (phone and tablet, 0.2.43, decided):** the **Sheet | Arcane | Relations** switch is a bar of its own under the name and
  **stays pinned** under the top bar while the page scrolls (only the switch: the name is not repeated). On the Sheet the section rail
  sits on a **gilded spine** along the right edge that hangs from the bar's right end (its top follows the bar's bottom edge as the bar
  scrolls up and pins), so the bar and the spine make one **L-shaped frame**, joined by a gold gem where they meet: plum with a gold
  edge, a second faint gold hairline. The sheet's columns keep clear of the spine (the frames' corner flourishes no longer run under
  it), and the floating Chat button stands left of it. The rail's oval is a plum plaque with a gold ring (like the open nav plaque),
  the icons are gold, and the bubble with the section's name is a plaque too.
- **Section rail (phone and tablet sheet; reworked in 0.2.16):** where the sheet is one column (narrower than 1024 px), a vertical row
  of 11 Lucide icons stands on the right edge (on the spine of the Sheet frame, since 0.2.43), and **replaces the page's scroll bar** (hidden
  while the rail is shown): Vitals, Combat Masteries, Attacks (Battle remote and Attack Presets), Stats, Skills, Features, Body,
  Inventory, Defences (Resistances, Statuses, Effects), Counters, Appearance (Stage, Pictures, Token).
  - A **glass oval** marks the section in view. It is placed before the page is first drawn and stays on the tapped icon while the page
    glides there, so it never flashes the first icon or the sections in between.
  - **Tap** an icon: the page glides to that section.
  - **Slide a finger** along the rail (since 0.2.18 like the **A-Z index of an iPhone's Contacts**, the user's choice): the oval follows
    the finger exactly (a little larger), and each time it comes nearest to another icon the page **jumps to the start of that
    section**. It never scrolls in between, so how fast the page moves never depends on how long a section is (before, every icon had
    equal rail space, so long sections like Skills raced past and short ones crawled). The section's name shows in a bubble beside the
    finger. Each new icon gives a **haptic tick** on Android (vibration). An iPhone has no vibration for web pages: Safari (iOS 18 and
    later) only gives the system tick of a switch inside a real tap, so there the **release** of the finger (and a tap on an icon)
    ticks; ticks while sliding are tried but Safari may not give them. Elsewhere nothing.
  - On release the **oval snaps** (with a little spring) to the icon whose section is shown.
  - Scrolled by hand, the oval lights the last section whose start has been reached.
  - **Steady while dragging (0.2.17):** the rail is measured once when the finger lands (a phone's browser bar folding while the page
    scrolls moves the rail, and measuring it again pointed the finger at another icon); only the finger that started the drag moves
    the oval (a resting thumb or palm is ignored); the page's own scrolling never moves the oval during a drag or just after it; the
    page jumps at most once per frame.
  - The sheet keeps a strip free on the right for it. Also in a narrow pop-out window.
- **Map tool bar on a phone:** narrower than 640 px, the tool bar folds into one button showing "Tools" and the tool in use; tapping it
  unfolds the column (its first button becomes Close), and picking a tool folds it again. Wider screens are unchanged.
- **Hover and keyboard focus:** every button and link brightens under a mouse (only on devices that can hover), and keyboard focus (Tab)
  draws a violet ring; a tap or click shows no ring.
- **Touch targets:** on a touch screen every small button (under 44 px) gets an invisible margin that also takes taps, so fingers hit it
  reliably; it looks the same.
- **Loading placeholders:** sheets, the combat card, the roster, the Scenes and Cast drawers, picture lists, playlists and Stances show
  soft shimmering blocks in the shape of what is loading instead of a line of text (still for people who ask for less motion).
- **Help on demand:** the long help lines under section headings (Stats, Combat Masteries, Weapons, Enhancements for everyone, Spell
  Stones, Spell Fine Tuning, Effects, Wounds) are behind a small **(i)** beside the heading: it shows on hover with a mouse, and a
  tap opens it on a phone (a tap elsewhere or Escape closes it). Short hints inside dialogs and empty-list messages stay where they are.
- **One style for headings and labels:** section headings are small, upper case and spaced; labels inside the vitals tiles (Action
  Points, Hit Points, Temp HP, Rest Points, Blood Oxidization, Help Dice, the Defences) are small, normal case and a little brighter
  than before, all the same. "Back to roster" is a button with a back arrow, not an underlined link.
- **Roster (reworked in 0.2.16):** characters are **square cards** in a grid (2 across on a phone, up to 8 on a wide screen), each
  filled by the character's **Portrait** (or its coloured initial), with the name and PC/NPC over a dark fade at the bottom. **One tap
  opens the sheet**; the **"..."** in the card's corner holds Rename, Move and Delete. **Folders** are rows with a folder icon, the
  number of characters inside (subfolders included) and a turning chevron; a tap opens or closes one (its contents are indented under
  it with a line), and its "..." holds Add character, Add subfolder, Rename, Move and Delete. **Every folder starts closed on every
  visit** (nothing is remembered). On top: New character, New folder, **Search characters** (with a magnifier) and an **All / PCs /
  NPCs** segmented switch; searching or filtering shows one flat grid of the matches, each card with its folder's name.

### Applies Once (0.2.23, decided)
Any Effect (the Custom Effect editor, and Effects made in a Stance band) can be marked **Applies Once**: besides its duration it ends after
the first attack that involves it. On its own maker, or put on by hand, it ends after the **next attack against its bearer** (a defensive
reaction: "+2 Physical Defence against the next attack"); put on another character by someone (an attack, a Basic Action, a Stance), it
ends after **that someone's next attack on the bearer** (others' attacks leave it). It ends with the attack (like an Effect's
Uses), with a line "{Effect} ends (applied once)." on its card, and comes back when that attack is reverted (0.2.61). Effect summaries say "Applies Once". The instance keeps `once: { by }` (`by` = who put
it on, or null).

### Phone polish (0.2.16, decided)
- **Icons (Lucide, ISC licence, `lucide-react`):** section headings on the sheet and in the Arcane tab carry an icon in the accent
  colour (Stats: dice, Skills: checklist, Combat Masteries: sparkles, Battle: swords, Features: award, Body: figure, Inventory:
  backpack, Resistances: half shield, Statuses: pulse, Effects: wand, Counters: hash, Pictures, Token, Scene, Weapons: sword,
  Enhancements: bolt, Spell Stones: gem, Spell Fine Tuning: sliders, Wounds: broken heart). The top bar's sections have icons (on a
  phone only the icon; the name stays for screen readers), as do Settings, Switch, the Chat button, the map tools and the roster.
- **Phone sheet look** (the user chose all four):
  - **System font:** the phone's own (SF Pro on an iPhone, Roboto on Android), smoothed; no grey flash on a tap.
  - **Glass top bar:** translucent and blurred; the page scrolls under it.
  - **Large title:** the character's name is large (34 px, bold) under a "< Back to roster" link. (The compact strip with the name that
    showed once it scrolled away was replaced by the pinned switch bar in 0.2.43, see Sheet frame.)
  - **Inset grouped cards:** every card (`group-card`) has larger rounding, a hairline edge and a soft lift; Sheet | Arcane | Relations
    is a **segmented control** with icons and a sliding lifted pill; on a touch screen every button gives way slightly when pressed and
    springs back. Pop-ups rise into place with a short spring and have a grab handle on a phone.
- **AP cubes** share the room their tile gives them (at most 34 px each) and shrink rather than leave it or wrap.
- **The (i) help** is drawn above the page, centred under the (i) but kept inside the screen near an edge (above the (i) when there is
  no room below); it follows the (i) on a scroll and closes once the (i) leaves the screen.
- **Areas on a phone:** the Area options have a **Place on the map** button. It hides every control (top bar, tool bar, chat, the
  eye, GM Tools) so the whole map is free; a hint, **Cancel** (top left) and **Done** (top right) stay. Press and drag to draw the
  area (the Deadzone works as usual); once drawn it is only on this screen and **dragging anywhere moves it** (the characters inside
  light up). **Done** sends it to everyone and brings the controls back; Cancel drops it. On a computer areas work as before.

### Settings and languages
Decided:
- **Settings** are local to the device (browser storage, like the remembered identity) and reached with
  a **Settings** button on the picker (the login screen), before anyone is chosen. On the Display the
  way there is Switch, then Settings. The GM also has a **Settings** button in the top bar (a dialog with the same
  settings). They hold the **language**, the **Deadzone** of the Area tool, the **Status icon size** in Battle and **Animations** (below), and
  the **Accent colour** and **Your colour** (see Built from the Custom-VTT review and User colours).
- **Apply to everyone (decided):** next to every setting the GM (and only the GM, never on the picker) has an **Apply to
  everyone** button: a **one-time push** of the GM's current value to every connected device (the server relays it,
  `settings:force`; it is validated). Each device stores it like a value it had chosen itself and can change it again
  afterwards; devices that are offline do not get it. Every setting, now and later, is wrapped in the same row component
  (`SettingRow`), which carries the button; `shared/settings.js` lists the settings the server accepts.
- **Deadzone of the Area tool:** 1.1x to 3x in steps of 0.1, default 1.5x (`tarrot.deadzone`).
- **Status icon size in Battle (decided):** 10% to 50% of one grid square, default 25% (`tarrot.statusIconSize`); see Status icons on tokens.
- **Animations (0.2.41, decided):** Off, Subtle (default) or Theatrical (`tarrot.motion`; a device that asks for reduced motion starts
  at Off). The page carries it as `<html data-motion>`, and the stylesheet tones the board animations down or up (see Board animations).
- **Languages:** English and Russian. A first visit uses the browser's language (Russian if it starts
  with "ru", otherwise English); the choice is then remembered (`tarrot.lang`). Everything a person
  reads is translated: the interface, the game terms (stats, skills, statuses and their rule text,
  damage types, roll titles), server error messages and the Combat and attack lines in the chat, each
  shown in the language of whoever reads it (the client tells the server its language with `lang:set`;
  chat lines travel as `{ key, params }`). Not translated: names typed by people (characters, items,
  scenes, tracks) and this README.
- **The Localization Mapping** is `LOCALIZATION.md` in the repository: a Markdown table `English |
  Russian`, grouped by part of the app. The English text is the row's key. It is the only source of the
  Russian text: the page is built with it and the server reads it at start, so a fix made on GitHub
  goes live with the next deploy (a fetch from GitHub at run time was considered and not chosen).
  A missing translation shows the English text.
  An English word with two meanings gets a note in brackets, `Save [roll]` (a saving throw) next to `Save` (a file): its own row, and the note
  is never shown.
- **Keeping it complete:** whenever something visible is added, both languages are added in the same
  change (rule in `CLAUDE.md`). `npm run i18n` adds rows for new texts; `server/test/localization.test.js`
  fails when a text has no Russian row, a row is empty, or the `{placeholders}` differ, and checks that
  every roll title and formula term is covered. Russian terms used (for example Сила,
  Ловкость, Интеллект, Дух, Удача; ОД for AP, ОЗ for HP, "Преимущество" and "Помеха" for Advantage and
  Disadvantage); fix them in the table.

### Chat log
- A global log every identified person can read and write to. Every roll from any sheet is posted.
- Held in server memory only: it clears itself whenever the server instance restarts. Only the GM
  can clear it by hand (with a confirmation). Capped at 300 messages; text messages at 500
  characters. (decided)
- No hidden rolls, no whispers. (decided)
- **Roll card:** the roll type is at the top, the result as a big number under it, and the
  breakdown beneath in the form `1d20 + 3(Dexterity) + 1(Mastery: Fine Motor Skills)`. Zero
  bonuses are left out, except the stat itself. With more than one die the card also shows
  the dice as `kept|other|other`, for example `12|1|20`: the die that counts comes first and is
  prominent, the others follow greyed out and semi-transparent. A natural 20 is tinted green and
  a natural 1 red, in the kept die and in the others, and the card and total are tinted the same
  way when the kept die is a 20 or a 1. A natural 20 shows "Critical" and a natural 1 shows "Critical
  Failure" on every d20 roll; only an attack's natural 1 also gives Exposed. (decided)
- Roll cards keep the English names in the data; each reader sees them translated (see Settings and languages).
- **Popups:** while the chat is closed, every new message (text or roll, one line) rises from the
  bottom right corner above the Chat button, stays for two seconds and fades out by itself.
  Several messages stack upwards and never overlap. With the chat open there are no popups.
  (decided) **They say what came of it (0.2.61, decided):** "Ada attacks. Orc: Heavy Hit, 5 damage", who won a contest, whether a Save held;
  from three targets on the rest is counted ("1 more"). What the GM hides from players is not in their popup either.
- Author names come from the server-side identity: a player's messages carry the PC's name, the
  GM's carry "GM". A GM rolling for an NPC posts as the GM with the NPC's name on the card.
- **Effect cards (decided):** everything that changes sheets is one card, not a pile of lines: an applied attack
  or Improvised Action, the start of a turn (Bleeding, Burning, Stunned, Surprised) and a crafted spell. The card
  has a title and one **block per character** (a hidden creature's has no name for players) with one row per fact: the roll against
  the Defence and its result, Damage with its type, After resistances, HP before and after, Temp HP absorbing,
  statuses added, the attacker's AP and costs, Help Dice, spell durability. **Keywords are bold and coloured by
  category:** damage red, healing green, Temp HP light blue, HP rose, statuses amber, AP violet, Help Dice indigo,
  Hit green, Miss grey, Critical gold, resistance steps teal, item uses orange, spells fuchsia; numbers white.
  (The server tags each value with its category; the words stay translatable.)
- **Revert and Change (decided; reworked in 0.2.60: nothing waits for the GM any more).** Every action is **applied at once**, a player's too; the
  GM corrects it afterwards on its chat card, with two buttons nobody else sees.
  - **Revert** takes away exactly what the card did: it subtracts the card's own changes (HP, Temp HP, AP, statuses, item uses, spell
    durability, Help Dice, and for crafting the stones and the spell), so anything that happened to the characters afterwards stays and
    several cards can be reverted. Newest first is exact; in another order a limit in between (HP at its maximum, Temp HP that does not
    stack) can leave a small difference. The Help Dice spent on the roll, the Effect uses and Applies Once Effects it used up (0.2.61), an action Stance's numbers kept for that attack and a
    stored action come back too. **AP comes back only within the same turn (0.2.61, decided):** once the character's AP has been filled again
    (its turn ended), Revert and Change leave its AP alone. The card stays, dimmed, with a **Reverted** tag. Crafting cannot be reverted once the spell has been used.
  - **Change** opens a window with the action's numbers as they stand; nothing happens before **Apply**. Then the card is taken back
    (**Replaced**) and made again with the new numbers. A **reverted** card keeps Change, so it can be **applied again**.
    - An **attack** (and an Improvised Action that rolls): Advantage levels, Total, Base damage, damage type, AP cost, statuses (stacks,
      Duration, DC) and, per target, the body part and called or generic. Each target's outcome is shown as it will be.
    - **Every other action** (a Basic Action, an action Stance, an instant Improvised Action, a Save, a contest answer): its roll's Total and
      Advantage levels, and the AP it cost. A contest or a DC is judged again, a Stance finds its band again.
    - The start and end of a turn, crafting and an Effect put on by hand have Revert only.
    - What the GM set shows on the roll card ("Set by the GM").
  - **The dice are remembered (decided):** a card made again uses exactly the dice it rolled the first time. **Advantage** given by the GM keeps
    the d20 that counted and adds d20s to it (everything earlier that changed the dice is forgotten); the added d20s are fixed too: the same
    levels always give the same dice, and 0 levels give the roll back. And **after a Revert, the same action made next by the same character
    rolls the same dice again** (the same weapon, Basic Action, Stance, or an Improvised Action; its d20s, Help Dice, body part, wound dice and
    Saves), so a Revert is never a free re-roll. This is used up once, and another action in between forgets it.
  - **Saves follow (decided):** the Saves (and contest answers) an action asked players for belong to it. A prompt still waiting disappears with a
    Revert, and an answered one is taken back with it. Made again and still needing it, the answer already given (its AP too) counts again
    with the same dice; no longer needed (the attack now misses), it goes.
  - There is no extra Combat line about it; the tag is the record. Cards live in server memory with the chat.
  - **How it is built:** `server/retro.js` keeps a chain per action (its work, tape, card, prompts, and what the roll spent), `server/tune.js`
    what the GM changed about a roll, `ChangeCard.jsx` the windows.

### Scene mode
Light-novel style: a fullscreen background with character art standing along the bottom. Decided:
- **Placement:** every figure is free. Nobody has to arrange
  a lineup: a newly summoned figure stands in the visible part of the picture (PCs from the left,
  NPCs and temp NPCs from the right, one slot after another) until someone drags it. The GM, the
  Display, and a player (their own PC only, on a desktop) drag a figure anywhere, including partly or
  fully off the picture (up to one picture width or height beyond each edge). A dragged figure
  comes to the front. Positions are the middle of the figure's feet as fractions of the **background
  picture** (which is scaled to cover the screen), so the spot sticks to the picture. **Reset position**
  (Token Settings) takes the spot away so the figure returns to its entry slot; use
  it when a figure has been dragged out of reach. A figure keeps its size wherever it stands: it is
  **not squeezed smaller near the right end** of the picture (it is as wide as its picture, not as wide as the room
  left beside it). The GM sets a figure's size (0.3 to 2) in Token Settings, see **Size belongs to the picture**.
- **Size belongs to the picture (decided):** the size of a figure on the Scene is **one value kept on its picture** (`pictures.scale`, 1 by default), not on the
  figure. Setting it in Token Settings changes **every figure that shows that picture**, in any scene, and a figure summoned later (or after a Remove) with that picture
  is that big at once. Each picture has its own size: another picture of the same character, or another character, is not affected, and changing a figure's
  picture on the stage shows the size of the new one. Only the size is shared (not the spot, Hide or anything else). Battle tokens are sized by the grid and are not
  affected. A database from before this took each picture's size from the latest figure that used it (the others start at 1).
- **Who is on the stage:** real characters (PC and NPC) and lightweight **temp NPCs**. A temp NPC
  is just a name and pictures, kept in its own folder tree, for narrative extras.
- **Pictures:** each character or temp NPC has one collection of pictures (up to 20), used as Scene
  art; the Battle token is cut from them (see Token pictures). A picture is chosen at summon and can be swapped in Token Settings.
  Deleting a picture that is on stage swaps to another, or removes the character from the stage if
  none is left.
- **Portrait (decided):** every character, PC or NPC, can have **one Portrait**, kept apart from its Pictures. It is the **first thing on the character sheet**: at the top of
  the left column (the first block on a phone), above Action Points, shown **whole (proportions kept, nothing cropped) and about 12rem tall**, with **one small button over
  its bottom-right corner** (Set Portrait, or Change Portrait once there is one) to upload or replace it. With no Portrait the block is a short placeholder with the same
  button. There is **no remove button** in the interface (a decision: it can only be replaced; the `portrait:clear` event still exists on the server). It is set by the GM
  or by the owner of a PC, not from the roster. The browser prepares it like character art (fits 1200x1400, proportions kept, transparency kept; see Images). It is also
  shown: in the **list of characters** (the roster, a 48 px round thumbnail on each card since 0.2.15, the coloured initial for a character with none); on the **picker's cards** (PCs); and in the
  **combat order** (in place of the token's picture; a character without a Portrait, and a temp NPC, keep the token's picture). Round pictures are cropped to the top of
  the image. The sheet's header shows only the name (the small round Portrait beside it was dropped once the big one came).
  **Copy from Portrait** is a button beside Add pictures in the **sheet's Pictures section** (not in the Cast drawer's Pictures dialog): it adds the Portrait as a new
  Picture named **Portrait** (named in the language of whoever pressed). It adds it **once per Portrait image**: when the Portrait is already one of the Pictures a second
  press only says so (a changed Portrait is a new image and can be copied again); with no Portrait the button is disabled. The Picture shares the Portrait's image, so
  deleting either one leaves the other; an image is deleted only when no Portrait, Picture or scene uses it. Replacing a Portrait never touches the Pictures.
- **Cast list rows (decided, second version):** a **PC's or NPC's row has no buttons**: the row itself is the button. In Scene mode a tap opens the **Summon dialog**;
  in Battle mode a tap **places the token, and a tap on a row whose token is on the map takes it off** (the row says "on map" / "on stage"). Their pictures are added on
  the **character sheet** (Pictures section, by the GM or the PC's owner). A **temp NPC's row** keeps Summon (Place token / Remove token in Battle mode), its token size,
  Rename, Move and Delete; its pictures are added and deleted **inside its Summon dialog** (Add pictures, and an x on each picture), as it has no sheet. The old
  Pictures, Remove and Reset spot buttons are gone for everyone: a figure is taken off, or put back on its entry spot, from its own menu on the stage (Remove; Token
  Settings, Reset position).
- **Open folders are tinted (decided):** an open folder is slightly violet (with [-] instead of [+]) in the Cast list, the temp NPCs, the Scenes list and on the
  Characters page, so it is obvious which one is open.
- **Clickable area of a figure (decided):** cut-out PNGs have wide transparent edges, so only the **rectangle around the visible character** (its non-transparent
  pixels, worked out in the browser once per picture) takes clicks, drags and the menu; a click beside the character reaches the scene, or a figure behind it. The
  picture, the name plaque and the feet are drawn exactly as before (the plaque does not take clicks).
- **Summon dialog (decided):** in the **Cast list** (Scene mode) Summon (a character's row, or a temp NPC's Summon button) is **always active**. It opens a dialog with the
  character's pictures: tapping one **summons** the character with it, or, when the character is already on the stage, **swaps** the figure's picture for it (same spot,
  same Hide; the size becomes that picture's own). The dialog is shown **also for a character with only one picture** (so the Silhouette switch is always within
  reach). A figure is taken off with its menu's Remove on the stage.
- **Silhouette (decided):** the dialog has a **Silhouette** switch, **off every time it opens** (it is never remembered). Chosen on, the figure is summoned or swapped as a
  silhouette: **the picture is drawn fully black** (its shape and transparency stay) and **the name plaque reads "???"** (no Tarot star), **for everyone, the GM included**.
  The state **stays on the figure** (stored with it, so it survives a reload or restart and is shown on every screen) until it is changed: opening Summon again, leaving
  the switch off and tapping a picture (the shown one too) **reveals** it. The server never sends the real name to anyone but the GM (the Display and players get "???"; the GM's
  Cast list, Token Settings and menus keep the real name). Only the GM can make or lift a silhouette. The picture itself is still sent to the screens (it is only drawn black).
- **Hidden creatures and names (0.2.61, decided; `server/unseen.js`):**
  - A **hidden** creature is **"Someone unseen"** to players: they see every roll and result it is part of (attacks by it and on it, its Saves,
    Opportunity Attack questions), only without the name. What would only give it away goes to the GM alone: its turn announcements, its
    initiative, its Bleeding card, a card that only says what ran out.
  - A creature shown as a **silhouette** or with its name **in a race's script** keeps its name secret **everywhere** for players and the
    Display: the stage, the battle token, the turn order and banner, target lists, prompts and the chat. In plain text it reads **"???"**.
  - The GM always reads the real name. A player character is never renamed in the chat. A chat line keeps the name it had when it was
    written: revealing the creature later does not rename old lines.
- **Race scripts for names (0.2.11, decided):** under the Silhouette switch the Summon dialog has **"Name written in"**: **Regular** (the
  name as typed, the default), **Human**, **Elven** and **Dwarven**. Like the switch it is **Regular every time the dialog opens** (choosing a picture with
  Regular shows the name again); the choice stays on the figure (`stage_summons.script`) and only the GM sets it. With a script chosen, the figure's name
  plaque **and the character's battle token label** (while its figure on this scene's stage has that script) show the name in that script on every
  screen; the GM's screen shows the same script **followed by the real name in brackets** ("<glyphs> (Ivar)"). A silhouette's "???" wins over a
  script.
  - Nothing is translated: each **Russian letter** has its own glyph (names are almost always Russian); any other character (a Latin letter, a digit,
    a dash) gets a made-up glyph of its own, the same every time; spaces stay spaces.
  - **Human script (approved by the user):** humans write by scratching paper with an iron claw on the thumb, no ink (the metal marks the paper),
    so every glyph is **3 or 4 straight strokes**, some bent at a sharp angle (35-100 degrees), never a curve, crossing each other 2 to 4 times at
    clear angles away from the line ends; strokes that do not cross stay well apart, and every stroke crosses another. The 33 letters were
    generated once by those rules and frozen in `shared/scripts.js` (`HUMAN_GLYPHS`, a 10 x 16 grid); made-up glyphs use the same rules,
    seeded by the character. Drawn as inline SVG at 1.6 times the text height, in the text's colour.
  - **Elven and Dwarven** use odd ASCII symbols, one per letter (decided: they stay so for now).
  - The real name still travels to the screens (the client draws the script from it); only the drawing hides it.
- **Cast list while open (decided):** it does not dim or cover the stage beside it, so figures can still be dragged while it is open (the Scenes list still dims the
  stage). On a phone the Cast list is **about 60% of the width**, leaving part of the stage visible.
- **Summoning:** the GM can summon or dismiss anyone; a player can summon or dismiss only their own
  PC (from the sheet, on any device). Summons belong to a scene: each scene keeps its own cast, and
  the GM can only summon into the active scene.
- **Fit (decided):** a Scene picture or Battle map whose shape differs from the screen is shown by its **fit**, chosen when it is
  uploaded and changed at any time in the Scenes list: **Best Fit** (the default for every scene, old ones too: the whole picture is
  visible, black bars fill the leftover sides), **Fill** (covers the screen, the parts that stick out are cut off; what Scenes did
  before) and **Stretch** (the screen's shape; Scene pictures only, as it would make a battle grid's squares into rectangles). Each
  screen fits the picture to its own shape; figures, tokens and the grid stay on the picture.
- **Scenes list follows the mode (decided):** a scene's row shows only the settings of the mode the table is in: in Scene mode the
  Background (with its fit) and the Scene music, in Battle mode the Battle map (with its fit) and the Battle music. The mode itself is changed only with the Scene / Battle switch
  at the top (GM). In Battle mode a scene with no battle map shows a **Set battle map** button in the middle of the screen (GM).
- **Scene change fade (decided):** activating another scene, or switching between Scene and Battle, fades the picture through black in
  **1 second** (half to black, still showing the old scene; half out of it, showing the new one), on every screen.
- **Scenes** are foldered (nested folders, like the roster) and each has a background picture. The
  GM activates one at a time; the Display and desktop players see the change live. Nobody is
  force-navigated. With no active scene the Display shows a waiting message.
- **Name plaque** above each character (it was below until the first playtest); it is hidden with the character.
- **Hidden** characters are filtered out on the server: they are never sent to players or the
  Display, so they cannot be found by inspecting the page. The GM sees them half-transparent.
- **Zoom and pan** are local to each screen (wheel, drag, pinch, buttons); the zoomed view is never
  shared. Overlays stay fixed.
- **Motion:** characters slide in from their side when they appear.

### Battle mode
Decided:
- The GM (desktop) toggles **Scene / Battle** in the scene chrome; the mode is shared, so the Display
  and desktop players follow it. Each scene has a Scene picture and a separate **Battle map** picture
  (uploaded from the Scenes list in Battle mode, or with Set battle map on the empty Battle view). The mode outlives scene changes.
- The map is shown by its fit (Best Fit: whole, as large as fits; or Fill), with the same local zoom and pan as the Scene.
- **Grid:** square. Each scene stores the cell size and offset as fractions of the picture (default
  cell 1/20 of the width). The GM sets it live over the map in the Grid panel, **in pixels of the battle
  picture itself** (decided): the side of a square, and the shift right and down, each with - and +
  buttons and a number field; **Ctrl + mouse wheel** changes the square size by 1 pixel while the panel is
  open. The grid may **extend beyond the picture** (decided): a square that only partly fits at the right
  or bottom edge still counts (and tokens may stand on it), and a negative shift starts the grid before the
  picture's corner; only the grid lines over the picture are drawn. The squares counted across and down are
  shown. Hidden tokens are never sent to players or the Display.
- **Grid on/off is a setting of the scene** (decided), saved for everybody watching until it is changed; the
  GM and the Display can switch it (it used to be local to each screen).
- **Free movement with the grid off (decided):** while the grid is **off**, the squares are only a guide that is hidden and
  **tokens move freely**: a dragged token stays **exactly where it is dropped** (its centre under the pointer), to a hundredth of a square,
  for everyone, still kept on the map. With the grid **on** a token snaps to a whole square as before. **Switching the grid back on moves
  nobody**: a token that stands between squares stays there until it is moved (the next drag or D-pad step lands on a square). The same
  switch changes five more things, all described where they live: the **phone D-pad** steps one full square **from where the token stands**
  (it keeps its offset); **distance** (the attack's out-of-range check and the Ruler) is the **straight line, rounded to a whole Space**,
  where with the grid on it is counted in squares (a token left between squares then counts as standing on its nearest square); **Areas** are
  placed exactly where they are pressed (not snapped to half a square) and **the Ruler's ends are free points**; an area **made from a token**
  and **who is inside an area** need no change (they use the token's centre).
- The **Cast drawer** lists the characters in their folders, as on the Characters page: folders are
  **collapsed by default** and open with a tap (a search opens the folders that hold a match); a folder shows
  how many characters it holds.
- **Token pictures (decided):** tokens and Scene pictures are separate. A token is round, with the ring of its kind. By default it is
  **cut from the character's picture**: the picture it shows on **this scene's stage**, or its **first picture** when it is not on the
  stage; the cut is the **top square of the visible character** (its non-transparent part: a square as wide as the character, from its
  highest visible pixel; head and shoulders), and it changes when the figure's picture changes. A PC or NPC (not a temp NPC) can have a
  **custom token**, uploaded in the **Token** section of its sheet (GM or the PC's owner; prepared like character art), shown filling the
  circle; **Use default** goes back to the cut. A character with a custom token can be placed without any picture. The token's own
  picture choice in Token Settings is gone (`battle_tokens.picture_id` is no longer read). Data: `characters.token_image_id`; events
  `token:set` `{ characterId, data }` and `token:clear` `{ characterId }` (answer and broadcast like `portrait:set`); tokens in `battle`
  carry `imageId` (the picture the default is cut from) and `tokenImageId` (the custom one or null).
- **Placing a token (decided):** two taps. A tap on a character's row in the Cast list ("Place token" for a temp NPC) arms it: the row
  says "tap the map" and a banner over the map says "Tap a square to place <name>" (Cancel, or Esc, gives up; tapping the row again
  too). The next tap on the map places the token **centred on that spot**, snapped to the squares (with the grid off, exactly there),
  kept on the map. The Cast list stays open; it covers the left of the screen, so tap a square beside it or close it first. A tap on the
  row of a token already on the map takes it off. (`battle:add` takes `u`, `v`: the tapped point as fractions of the picture; without them
  the token goes to the first free square.) Before this the token was dropped silently on the first free square, the map's top-left
  corner, which the open Cast list covered.
- **Tokens:** the GM places a character or temp NPC as a token from the Cast list (see Placing a token); tokens occupy whole squares. Size comes from the
  character's sheet (**Size**, 1 to 6 = 1x1 up to 6x6 squares; a temp NPC has its own size).
  Temp NPCs can be marked a **prop** (terrain or object; no sheet). Right-click (tap on touch) a
  token for its circles, standing on the two sides of the token (up to two per side, each column
  centred on the middle of the token; next to a screen edge the column moves beside the other one):
  **Token Settings**, **Hide/Reveal**, **Set Height** and **Remove** (takes the token off the map).
  **Reading a token (0.2.60, decided):** a **click on any token, by anybody** (the Display and players too, also on an enemy's), lists what is on it
  at the **top right of the map**: a column of small squares with their icons, one per status (with its stacks), running Effect, Effect of an
  equipped item and open wound (their edges amber, green, blue and red). **Hovering** a square, or a click or tap that keeps it open, shows its
  text, what it does and how long it lasts. During combat the column stands beside the turn order. A click on the map closes it. Hidden tokens
  are the GM's only; props and temporary NPCs have nothing to list. (`TokenInfo.jsx`; event `token:info` `{ tokenId }` -> `{ info: { statuses,
  effects } }`.)
  **Conditions (decided):** while the GM has a character's token menu open, its active conditions (statuses) show as icons in a strip
  under the token, with their stacks. A tap on one takes **one stack off** (a condition without stacks, or the last stack, goes away),
  exactly as on the sheet; the menu stays open for more taps. Temp NPCs have no conditions; the Display and players do not see the strip.
  **Set Height** is the number of Spaces the character is in the air (0 to 99), changed with **Up**,
  **Down** and **Reset** buttons (no typing; every press is saved at once; Up and Down are steps the server adds, so a quick run of taps loses none); it shows as "+X sp." above
  the token for everyone and counts in the distance of an attack (see Range check). The same buttons sit on the character
  sheet next to Movement and Size while the character has a token on the active Battle map.
  **Who:** the GM and the **Display Screen** get every circle (in Scene mode: Token Settings,
  Hide/Reveal and Remove); a desktop player gets only **Set Height** and only for their own
  character. Controls on the Display and in Scene and Battle are meant to be usable with the mouse
  alone. (decided) A token or figure the Display hides is gone from the Display too, so only the
  GM can reveal it again.
- **Dragging** a token (GM, Display, and a player for their own character) is free and snaps to a square for everyone while the grid is
  on, and lands anywhere while it is off (see Free movement); it costs no movement.
- **Tools** (GM and Display): Move, Draw, Ping, Ruler, Area, Erase, on a **static bar** on the left
  (it never moves or changes size). Picking a tool opens its options in a separate panel to the right
  of the bar. Pings show a ring for a few seconds on every map. At most 300 marks.
  - **Draw:** a freehand Pen (colours, three widths) or an **Eraser** (three sizes) that rubs out just
    the part of a drawing under it, splitting the drawing where it is cut; **Clean** removes all
    drawings.
  - **Area:** circle, cone (90 degrees), **arc** (a 180 degree cone), line and square templates sized
    in squares (with up and down arrows to the right of the number field, usable on a touch
    screen) and rotated by dragging; **Clean** removes all areas.
  - **Deadzone (decided):** while an area is dragged, everything farther than the **Deadzone factor** (setting, default
    1.5, 1.1 to 3) times the area's size in squares from where the drag began is drawn **striped and half transparent**
    (the same circle for every shape, measured from the area's origin: the centre of a circle or square, the tip of a
    cone, arc or line). **Letting go inside the Deadzone cancels** the area; the area is drawn faded while the pointer
    is in it.
  - **Names (decided):** every area gets a static name when it is created, **Type (Number)**, for example `Arc (3)`: the
    shape (Circle, Cone, Arc, Line, Square) and a number per shape on that Battle map. The first of a shape is (1); a
    new one is the **largest number of that shape still on the map plus 1**. A name never changes: with every other Arc
    deleted, Arc (7) stays Arc (7). Clean (all areas deleted) starts again at 1. The name is written on the map at the
    area's origin, for everyone. (Areas drawn before names existed were numbered once, in the order they were drawn.)
  - **Move (decided):** a **Move** button in the Area tool's options switches it to moving areas: dragging an area moves it
    (snapped to half a square like a new one, while the grid is on) and selects it (drawn with a white outline); a press on the empty map drops
    the selection. **With an area selected, Ctrl + mouse wheel turns it by 1 degree and Shift + mouse wheel by 15**
    (Ctrl is the fine one, Shift the fast one; wheel down turns clockwise); the wheel does not zoom the map then. The
    GM and the Display can do it; the name never changes. Turning has no touch control. (`mark:update`)
  - **From Token, Include Self and Follow Token (decided):** three toggles in the Area tool's options, **only on the Battle screen**
    (nowhere else). **From Token** is **on** by default: when the press that starts an area is **inside the bounds of any token**, the
    area is **locked to that token**: it starts exactly at the **centre of the token**, the token becomes that area's **self** (for this
    area only), and the area is **bigger by (token size - 1) squares** (nothing for a 1x1 token, +1 for 2x2, and so on; at most 60).
    **Cone, Arc and Line** start at the token's centre and protrude from there in the dragged direction (measured from the token's
    centre); **Circle and Square** are **auras** centred on the token. A press that is not on a token makes an area as before; with From
    Token off every area is made as before. The Deadzone works as before, measured from the token's centre. **Include Self** is **off** by
    default: the area's self (the token it was made from) is **not among the area's characters**, so it is not lit while drawing, not listed
    in the picker and not picked with the area; on, it counts like anybody else. It is saved with the area (`includeSelf`) and means nothing
    for an area with no self. **Follow Token** is **off** by default: on, the area **moves with its token** whenever the token moves
    (dragging, the D-pad, the grid being changed), always staying at the token's centre (`follow`); off, it stays where it was made.
  - **Highlight while drawing (decided):** while an area is being dragged, the characters that would be inside it get a
    noticeable cyan glow; it disappears when the area is created (or cancelled).
  - **Erase:** click any drawing or area to remove it whole.
  - Drawings and areas are shared and stay until removed. Clean is available to the GM and the
    Display alike. **Player tools (decided):** desktop players watching the map have
    the same tool bar on the left (Move for their own token, Draw, Ping, Ruler, Area, Erase, Clean), but not the grid buttons (Grid on/off,
    Set grid); the bar also holds the **pop-out** button (see Pop-out).
- **Ruler:** with the grid on it counts squares with diagonals alternating 1 and 2 (its ends are squares); with the grid off its ends are the
  exact points pressed and it shows the straight-line distance, rounded to a whole Space.
- **Movement (phone D-pad):** each sheet has **Movement** (squares per AP, default 5, 0 to 99).
  On the character's own turn every square costs from the Movement bank; when the bank is empty
  the next step needs 1 AP and banks a fresh Movement (the phone asks to confirm spending AP; how a step pays is read again when it is
  confirmed).
  Diagonal steps alternate cost 1 and 2. A **Free Movement** checkbox lets a step cost nothing. A step is one full square from where
  the token stands: with the grid off a token that stands between squares keeps its offset; with the grid on a token left between squares
  first counts as standing on its nearest square, so the step snaps it back.
  Outside the character's own turn (and before combat) steps are free.
- **Targeting:** from the phone a player selects any number of visible tokens as targets (tap to
  select, tap again to deselect). Targets are saved with the fights (see the Combat tracker), so a restart keeps them. Attacks use them (see Targeting and attacks).
- **Whose targets (decided, 0.2.13):** a target list belongs to a **user**: each PC's player (`pc:<id>`) and the GM (`gm`). **The GM has one
  list of their own**, used by every NPC attack the GM makes (an NPC's sheet shows and changes the GM's list). **Targets follow who
  acts (0.2.49, decided; replaces "the GM changing a PC's targets from its sheet changes that PC's list"):** it is the list of whoever
  presses the button, so the GM using a **PC's** action, attack or Stance (from its sheet, combat card or Arcane tab) uses the **GM's**
  own triangles, and the target picker the GM sees on a PC's sheet edits the GM's list. Only targets on the map of the active scene count
  (fixed in 0.2.51: ones left on another scene's map were still used).
- **Token names (0.2.55, decided):** where the name under a token would run into the name of a token beside it, it goes on up to
  two lines, **in the largest letters with which it still fits whole** (0.22 down to 0.15 of a square; 0.2.58), and is cut with "..." only
  if it does not fit in the smallest. The two share the space between them, and a short name leaves more to its
  long neighbour. A name in a race script takes two rows of glyphs, on the
  GM's screen one row above the real name. With a mouse over the token its whole name shows, in full size, on top (`lib/tokenNames.js`).
- **Dropping a token (fixed in 0.2.14):** a dragged token stays where it was dropped while the move goes to the server (it used to jump back
  to its old square for a moment and only then glide to the new one); a refused move takes it back.
- **Targeting from the map (decided, 0.2.13):** on a computer, for the GM and players (not the Display), any token, one's own included:
  - **Right click** selects a token as a target, and again deselects it: any number. (The token menu moved to a left click.)
  - **T** targets the token under the mouse **alone**, deselecting every other target of that user.
  - **Shift+T** adds or removes the token under the mouse, like a right click.
- **Target markers (decided, 0.2.13):** every target is shown **to everyone**: four small triangles, one on each side of the token, pointing
  at it, in the targeting user's colour, gently moving towards the token and back (2.4 s, calm; still with reduced motion). A token targeted
  by several users shows on each side **a row** of triangles, **in the order they targeted it**, centred on that side so none overlap; the
  name label moves down below the bottom row. They replace the old amber ring and dashed pulse.
- **User colours (decided, 0.2.13):** every user (the GM, and each PC's player) has a colour, **random at first** (a bright hue far from those
  taken; `user_colors`, `server/colors.js`). It colours their **name in the chat** and their **target markers**. Each user changes **only their
  own**, in Settings ("Your colour"); players now have the Settings button in the top bar too. Lines from the game itself (Rest, Combat...)
  keep the old violet.
- Turn order, initiative, rounds and turn-start effects: see the Combat tracker below.

#### Combat tracker
Decided:
- **Who fights:** Start combat (GM) enrols every character token on the map (PCs, NPCs, temp NPCs;
  props never). Hidden tokens are enrolled too, but they are left out of what players and the
  Display see, and the tracker's chat lines about them go to the GM alone. The GM can add a late arrival,
  remove someone, reorder, and edit any initiative number.
- **Initiative:** players roll their own from the phone (**Roll Initiative** on the Battle remote):
  a Speed skill roll, shown in the chat like any roll, once per player (the GM can fix it). The GM
  rolls the NPCs with one button (**Roll for NPCs**): a Speed roll for an NPC with a sheet, a plain
  d20 for a temp NPC (it has no sheet). Combat begins when the GM presses **Begin combat**, which **fills everyone's AP** (so does joining
  a fight that runs).
- **AP only counts in a fight (0.2.61, decided):** an action costs AP only while turns are running in the open scene and its character is in
  the order. Everywhere else attacks, Improvised and Basic Actions, Stances, stored actions and Escape are free, and are not refused for
  lack of AP.
- **One sorted list**, highest first; ties keep their current order (the GM can reorder); anyone
  who has not rolled goes last. Shown as a list on the right of the Battle map for the GM, the
  Display and desktop players, with the round counter, portraits and the active turn highlighted.
- **Turns:** **Next turn** by the GM, or **End turn** by the player whose turn it is (phone). After
  the last combatant a new round starts. Only the active character pays for Movement (see Movement
  above); everyone else, and everyone outside combat, moves free.
- **Turn start (automatic, with a chat line naming the numbers and the source):** Bleeding X does X
  true damage; Burning X does X fire damage through the character's fire resistance (flat first,
  then Half/Double; Immunity 0; Consumption heals half). Effects this character put on others "until start of next turn" end. (Stunned
  and Surprised lower the maximum AP at any time, see Statuses beyond the roll.) HP never goes
  below 0; at 0 the token shows as Down (see Board animations) and the GM decides what it means.
- **Turn end:** unspent Movement is lost, AP is refilled to the maximum, and Surprised is removed.
- **A fight belongs to its scene and waits with it (0.2.61, decided; replaces "it ends when another scene is activated").** Opening another
  scene freezes the fight; opening its scene again goes on where it stopped. Only the open scene's fight counts (AP, turns, rests). It
  ends when the GM presses **End combat** (or Cancel combat before it began), when everyone leaves the map, or when its scene is deleted.
- **A reminder for forgotten fights (decided):** in the GM's list of Scenes, every scene with a fight has a small **red "C"** beside its name
  and an **End combat** button in its row, so it can be closed without opening it.
- **End combat ends what counts turns (decided):** statuses of 1 Round and 1 Minute, and Effects until end of turn, until start of next turn
  and 1 Minute end for everyone in the fight, on one chat card with Revert. Long and Repeated ones stay.
- **A restart does not end a fight (decided):** the order, the round, whose turn it is and everybody's targets are saved
  (`battle_state`) and come back. The chat, Saves and contests being asked and the Rewind steps do not.
- Temp NPCs have no sheet, so they take no turn-start effects.

### Targeting and attacks
Decided:
- **Attack data:** an attack is drafted in the Arcane tab (see there): a Weapon plus Enhancements.
  Their damage, damage type, statuses and AP cost are what is applied; the GM can Change them afterwards.
- **Flow:** on the Battle remote (phone, or the GM on an NPC's sheet) the player first selects the
  targets (see Targets), then taps **Attack**, which opens the character's **Arcane tab** (the old
  Mastery / Defence / AP dialog is gone: those choices are now part of the weapon). There the attack
  is drafted and rolled with the footer's **Done** button (see Arcane tab). **AP is checked:** the Attack
  button is greyed out with no AP (in a fight) or no target (the only text under it is "No AP left to attack."; there is no
  "select a target" hint, so choosing a target never shifts the layout), Done is greyed out when the AP cost of the weapon and its
  Enhancements is more than the character has (the server refuses it too). The server rolls it (d20 + the
  Prime stat + Experience Modifier for basic weapons, plus status effects, Advantage and the Dice Roll
  Bonuses) and posts the roll in the chat, and **applies it at once** (0.2.60, decided; until then the GM confirmed each attack on a card).
- **Automatic:** the natural roll, the critical range (natural 20), Exposed on a natural 1, the targets and each target's Defence. The numbers
  the GM can change are in **Revert and Change** (Chat log). A natural 1 always misses (0.2.61). The statuses are added to every target that is hit, after that target's Save (see
  Status Saves and Durations).
- **Targets:** the player chooses them. On the Battle remote a tap on a character selects it and a
  second tap deselects it, so any number of characters can be selected (each shows a pulsing ring on
  the map); "Clear targets" deselects all. The GM cannot change the targets on the card. Wherever a
  character picker is shown (the Battle remote, the Targets of the Arcane tab) it has a **two-halved switch,
  Individual | Area**: pressing anywhere on it switches; the chosen half is in the interface colour, the other half is
  white. **Individual** works as described above. **Area** lists the areas drawn on the map by name, each with the names
  of the characters inside it now. **Pressing an area is a one-time pick (decided):** it selects, as individual targets, everyone inside it
  **at that moment** (an area is not a standing target any more: someone walking in later is not added). Those targets can then be added or
  removed by hand in the Individual tab. **Pressing the same area again refreshes its part:** whoever it added last time is taken off,
  whoever is inside now is added; picks made by hand stay (one removed by hand comes back if it is still inside). Several areas and
  individual picks can be mixed and a character counts once. A
  In the list, one's own token is the last one, marked "Self". A
  character is in an area when the **centre of its token** is inside it, with a small bias towards including more:
  the centre may be up to **0.25 of a square outside the edge** (`shared/templates.js`). Hidden tokens are never listed
  for players but the server includes them (the chat calls them "Someone unseen"). Props are not characters. The rings on the map show the selected targets. A temp NPC has no sheet, so
  its Defence is a fixed **10** (decided).
- **The roll card in the chat** shows a roll made against something as two large numbers: the
  **Attack Value** and the **Target Value** (the Defence being rolled against; with several
  targets, one Target Value per target, named).
- **Damage per target:** Hit Severity (see Hit severity and damage; below the Defence is a Miss, a
  natural 20 always hits, a natural 1 always misses) gives the bonus; damage is base + severity bonus + 2 for a critical, then
  the target's resistance for that damage type (flat, then Half/Double; Immunity 0; Consumption heals
  half). HP never goes below 0 or above max.
- **What it does:** subtracts the damage from each target's HP, adds the statuses to targets that were
  hit, spends the attacker's AP, gives the attacker Exposed 1 on a natural 1, and posts **one effect card** in the chat (see Effect
  cards in the Chat log section; players read a hidden token's block without its name). A temp NPC has no sheet: its block
  says so and the GM applies it by hand. A miss changes nothing but the AP.
- **Exposed on the target (0.2.31):** an attack against a character with **Exposed X** has **Advantage X** (a roll level labelled
  "Exposed X", from `againstMods` in `shared/effects.js`). The Exposed a natural 1 gives is a status group marked `once`: it ends after
  the first attack roll made against that character (with the Applies Once Effects; a Revert brings it back); Exposed put on any other way
  lasts as its Duration says.
- **Statuses on attacks (0.2.32, decided; `shared/status-effects.js`):** each status is one level of Advantage or Disadvantage (a
  stackable one with its stacks), and levels from several statuses **add up**.
  - **The attacker's own** (on its attack rolls, the Arcane footer shows them too): Blinded, Hindered X, Prone, Restrained:
    Disadvantage; Hidden, Invisible, Unseen, Fully Concealed: Advantage.
  - **The target's** (on attacks against it, shared like the targets' Effects when there are several): Exposed X, Blinded, Restrained,
    Fully Stunned, Paralyzed, Unconscious and Stunned 4 or more: Advantage; Hidden, Invisible, Unseen, Fully Concealed: Disadvantage;
    Half Cover -2 and 3/4 Cover -5 as roll terms. **Prone:** a melee attack has Advantage, a ranged one Disadvantage, told by **the
    weapon's Range** (Range 1 is melee, longer is ranged; an Unarmed Attack with no Range is melee; decided).
  - **No Range (0.2.33, decided):** a weapon with no Range, or an Improvised Action with damage or a status, **asks the attacker
    "Melee or ranged?"** before rolling, only when a target is Prone, Paralyzed or Unconscious (`attack:roll` / `spontaneous:do`
    answer `{ needsMelee: true }` and are sent again with `melee: true|false`). The answer also decides the melee Critical Hit below.
  - **Paralyzed or Unconscious:** a hit from a melee weapon with the attacker's token within 1 Space (nearest squares) is a **Critical Hit** (the card
    says so); a miss stays a miss.
  - **Who put it on (decided):** a status put on by a character's attack, Stance or Basic Action remembers them (`by` on its status
    group; stacks from different sources stay apart). **Taunted:** Disadvantage on attacks when any target is not the one who taunted;
    **Frightened** and **Intimidated:** Disadvantage on attacks against their source; **Charmed:** an attack on the charmer is refused
    (`charmed`). This counts on Improvised Actions too. **A status added by hand (0.2.33, decided):** Taunted, Frightened,
    Intimidated and Charmed ask **"Put on by"**: the characters with a token in the scene, or Nobody (`status:add` takes `by`, a
    character id or null). Nobody means no source, so none of this applies; the other statuses do not ask.
- **Reactions (0.2.39, decided; `server/reactions.js`, `client/src/components/ReactionPrompt.jsx`):**
  - **Any action outside one's own turn** in combat (an attack, an Improvised Action, a Basic Action or a Stance) works as before and
    is **marked "Reaction"** on its roll in the chat (`roll.reactionKind`).
  - **Opportunity Attack:** when a character moves on its own turn (a D-pad step, the Free checkbox, or a player's drag) out of the
    **reach (1 Space)** of a character of the other side (PCs against NPCs) that can act and has AP, **each of them is asked** (the
    player of a PC, the GM for NPCs; the GM sees every prompt and can **Pass** for a player who is away). The move **waits until
    everyone answered** (`{ moved: false, waiting: { id, names } }`; the D-pad shows "Waiting for Opportunity Attacks", then sends the
    same step again with `reactionId`). **Attack** aims the reactor at the one leaving and opens the Action Builder; the attack
    (`attack:roll` with `reaction: id`) answers the prompt and is marked "Opportunity Attack". **Disengage** on the mover gives those
    attacks Disadvantage; **Full Disengage**: nobody is asked. The questions go away with the turn or the fight they belong to. Events: `reaction:offer`, `reaction:done`, `reaction:answer { id,
    characterId }` (Pass), `reaction:list`.
- **Casting a Manifestation (0.2.63, decided; `shared/manifest.js`, `server/casting.js`, `client/src/components/arcane/Casting.jsx`):** in a fight a
  Manifestation takes whole **Turns** (1 to 10, set by the GM), not AP.
  - **Start (Cast it):** on one's own turn, not while Dazed. It takes **all AP**: 4 (a Minion 2). With 1 AP less, for whatever reason, the roll at the release has
    Disadvantage 1, with 2 less Disadvantage 2; never with less than 1 AP. The targets, Enhancements and a Stance are not chosen yet.
  - **A cast of several Turns** takes all AP again at the start of each of the next turns; what is missing adds up, and a turn with too little AP breaks it.
  - **Release:** it is **ready at the start of the turn after its last Turn**. **Release it** opens the Action Builder with the Manifestation chosen: the targets are
    picked and the attack rolled then, for no AP; that turn's AP is there for everything else (Advantage, a Stance, Enhancements, other actions). Not released by
    the end of that turn, it is **lost**; End turn asks first.
  - **While casting:** no action, no Reaction (Opportunity Attacks and stored actions included). Movement already banked still works; for anything else the GM
    drags the token. Being pushed does not break it. **Stop casting** ends it. The AP refills at the end of the turn as always, and none is given back.
  - **It breaks** when its caster becomes **Dazed**, **Unconscious** or gets any status that keeps from acting.
  - **Hurt on the Head:** when the caster really loses HP on the Head, from anything, a **Spirit Save against 10 + twice the HP lost** follows, treated as a Save
    against Dazed (its Advantage, bonus and Immunity count). Failed: Dazed for 1 round, so the cast breaks. An NPC rolls at once, a player is asked, and a release
    waits for the answer. The Save against a wound is separate.
  - **What is seen:** a **gold magic circle turning slowly under the token** for the whole cast (it stands still with animations off), "Casting 1/2" or "Manifestation
    ready" in the turn order, and lines in the chat. Of an NPC, players see that it casts and for how many Turns, **not what** (the GM does); of a hidden one nothing.
  - **Outside a fight** a Manifestation is used at once. End combat ends a cast; a fight that waits with its scene keeps it.
  - Events: `manifest:cast { characterId, manifestationId }` -> `{ sheet }`, or `{ now: true }` outside a fight (then `attack:roll`); `manifest:stop { characterId }`; the
    release is `attack:roll` with `release: true`; `combat:next` answers `{ needsConfirm: { manifestation } }` until it is sent with `confirmLost: true`.
    `sheet.cast = { id, name, turns, done, short, ready } | null`.
- **Stored actions (0.2.40, decided; `server/stored.js`, `client/src/components/arcane/Stored.jsx`):** a character prepares an
  attack, an Improvised Action, a Basic Action or an action Stance with a **trigger text** and **Store**s it: a Store button beside
  Done in the Arcane footer and beside Attack/Use in the Action Builder, a Store button on each Basic Action and action Stance, and
  "Store it for later" in the Improvised Action dialog. **Its AP is paid at once** (in a fight). **One at a time** (a new one replaces the old,
  whose AP is not given back). It waits on the sheet's Battle section and the combat card with **Release now** (done then, **at
  whoever is targeted at that moment**, with no AP to pay again; other costs such as a Stance's damage are paid then) and **Cancel**
  (the AP stays spent). Unused, it **ends at the start of the character's next turn** (a line on the turn card). The released roll is
  marked "Stored action" in the chat. `sheet.stored = { kind, request, name, trigger, ap } | null`; events `stored:set { characterId,
  kind, request, name, trigger }`, `stored:cancel`, and each action's own event with `fromStore: true`. A Manifestation cannot be stored (0.2.63).

### Mobile remote
Phones do not render the Scene. On the character sheet a **Battle remote** shows when the character
has a token on the active Battle map: an eight-way D-pad (one square per tap, counted against
Movement as described under Battle mode), the Movement bank and AP, the Free Movement checkbox and
the target list. A step that needs AP asks for confirmation. (decided)

### Music player
Decided:
- **Who hears it:** only the GM on a desktop screen and the Display Screen. Phones, and players on
  any device, get no music, no sound and no controls at all (the server refuses to let them
  listen). (decided)
- **Source:** YouTube links only, never uploaded audio, so the database stays small. Links in the
  usual shapes are accepted (watch, youtu.be, embed, shorts, live, music.youtube.com). The title is
  looked up through YouTube's oEmbed endpoint on the server and only pre-fills the name; if the
  lookup fails the GM types a name. (decided)
- **The bar:** a slim bar with a spinning record and the first 15 characters of the song name
  (an ellipsis is added when the name is longer). It is only as wide as its content; the rest of
  the row is fully transparent and never blocks the screen. The record spins while playing. On the
  GM's desktop it sits in the top bar; on the Display it sits at the top right (the Display's
  "Switch" button moved to the top left). **The bar is always shown** (decided after the second
  playtest), on the Display too and whether or not a scene is on screen; with nothing playing it just says "Music".
- **GM:** clicking the bar opens the full player (a panel as tall as the screen; it is drawn into the page, not into the top bar, whose
  blur would squeeze it to the bar's height): now playing with a seek slider, Previous,
  Play/Pause, Next, Stop, Repeat (off, one, playlist), Shuffle, volume; and named playlists with
  tracks that can be added, renamed, deleted and moved up or down. Playlists live in the database.
  (decided)
- **Display:** a click or right-click on the bar opens a volume slider and a mute switch. Volume
  and mute are remembered on that screen. (decided)
- **Sound needs one tap:** browsers block sound until the page has been touched. If that happens
  the bar shows "Click for sound"; the next click anywhere starts the music.

Behaviour:
- **Sync:** the server keeps an anchor (position, playing or not, server time) rather than a
  running position. Each screen measures its clock offset with a few pings and works out where the
  music should be, seeks if it is more than 1.5 seconds off, and re-checks every 5 seconds and when
  the tab becomes visible. A screen that opens late starts at the right second. Pausing anchors
  where the music really was, so Resume is exact.
- **What is playing is held in server memory:** it stops when the server restarts. Playlists stay.
- **Fades (decided):** when one track takes over from another, every screen fades the old one out over **1 second**, then the new one
  in over 1 second (the server starts the new track a second later, so all screens do it together). Stopping fades out over 1 second.
  Pause and seek are immediate.
- **Scene music (decided):** in the Scenes list a scene can be given a **Scene music** track (in Scene mode) and a **Battle music**
  track (in Battle mode), chosen from the player's playlists (or No music). Scene tracks **always loop**.
  - **Activating a scene** plays its track for the current mode, replacing what was playing (with the fade). Switching to **Battle**
    plays the battle track; a scene without one keeps its Scene track; back in Scene mode its Scene track returns.
  - A scene (or mode) **with no track leaves whatever is playing alone**, and so does deactivating the scene.
  - **Music started by hand** in the player (Play, Next, Previous), in Scene or Battle mode, **wins**: scene and mode changes leave it
    alone until it is **stopped**, or **runs out** (the end of its playlist with Repeat off); then the active scene's track starts
    again **from the beginning**. Stopping a scene's own track is silence until the scene or the mode changes.
  - A deleted track is no longer any scene's music. A scene track YouTube cannot play is stopped, not looped.
  - Data: `scenes.music_track_id`, `scenes.battle_music_track_id`; event `scene:set_music` `{ id, which: 'scene' | 'battle', trackId | null }`
    (GM); `audio:state` carries `source` ('manual', 'scene' or null).
- **End of a track:** every listener reports it; only the first report for the current anchor
  moves on, so two listeners never skip two songs. Previous restarts the track after 3 seconds.
  Next always leaves the track, even under Repeat one. Shuffle picks a different random track.
- **Videos that cannot play** (YouTube errors 2, 100, 101, 150) are skipped on the first report and
  the GM is told which one. If every track in a playlist fails in a row the music stops instead of
  looping. Reported durations under 5 seconds (an advert) are ignored and the largest is kept.
- Deleting the playing track or playlist stops the music.
- The GM's browser tab must stay open for the GM to hear it; nothing else depends on it.
- The end-to-end tests block YouTube (they use made-up video ids, which the real player rightly rejects and skips), so they check the
  server, the bar and the controls, not sound: that can only be heard on the real site.

### Arcane tab
The Arcane tab is a major part of Combat. Header: **General** (grey, the narrowest: 2 parts of 11) and three
sub-tabs sharing the rest: **Magic**, **Stances**, **Manifest** (same colours as the sheet's
Combat Masteries).

**The Grimoire look (0.2.35, decided with the user; `client/src/grimoire.css`).** The whole Arcane tab is dressed like an old
spellbook: gilded hairline frames with a double rule and a flourish in each corner, engraved **Cormorant** lettering (Cormorant SC for
headings, Cormorant Garamond for names; bundled with the app, both have Cyrillic for Russian; numbers use lining figures), gold headings
with a gem and a fading rule, and a faint glow of the open sub-tab's colour behind everything. Each sub-tab keeps its colour and has a
flourish of its own in the card corners: General a dot, Magic a star, Stances a sun, Manifest a diamond. The sub-tabs are engraved plaques
(the open one ringed in gold). Per sub-tab:
- **General:** Improvised Action, Action Builder and Basic Actions are one row of three engraved plaques with icons (Basic Actions opens
  its list below); weapon cards show the damage type's icon and a large damage number in its colour; the Enhancement counter is a round
  gilded seal (lit when used) between two round knobs; Enhancement cards carry Roman numerals like page numbers.
- **Magic:** its five sections are ribbon bookmarks; the scheme keeps its table layout (decided) but the rows are gilded bands with
  engraved names inside a faint rune ring, and every stone is a gem in a gold ring (the same everywhere the scheme is drawn: editor,
  drafts, chat, zoom); Spell Stones are gems; drafts and spells are scrolls with a rolled edge and a red wax seal with their number of
  Circles in Roman numerals.
- **Stances:** the twelve signs stand around a **gilded zodiac wheel** (Aries at the top, in zodiac order clockwise); the
  centre shows the sign under the pointer or keyboard focus (glyph, name, vibe, variations). **On a phone too (0.2.63, decided; it was a list):** the first tap
  shows a sign, a second tap on the same one opens it; in the GM's locking mode one tap toggles the lock. The sign **opposite** to the shown one is marked strong
  **red** and its two neighbours lightly (only a look, no rule). A sign's tree
  and band table use the engraved lettering.
- **Manifest:** its two sections are ribbons; **Tarot Cards are tall cards** with an arched gold frame, a Roman numeral on top, a star in
  the middle, the text below it and the name on a banner (the selected card glows). **Manifestations are stained-glass windows (0.2.65, decided from three drawn looks; `StainedGlass.jsx`):** a rose
  window in the colour of the damage type with its icon in the middle, the name on a plaque, a lozenge for each Turn, and what it does as small plates. The
  number of panes, the pattern (roundels, petals or points) and the gold panes come from its id, so each has a window of its own. Light moves slowly over the
  glass (still with animations Off). The same window stands on the casting box and, faded, behind a Manifestation in the Action Builder.
- The attack footer has a gold rule on top and the sub-tab's colour faintly behind it.
- **The whole app (0.2.36, decided):** the same look spreads everywhere, in **deep plum and gold** (the app's violet accent is remapped to
  plum in `grimoire.css`, so every violet button, ring and highlight follows). The top bar has a gold rule and engraved navigation
  plaques (the open page ringed in gold); the GM and player initials are gilded crests. Every dialog (and the chat panel, the combat
  card, the drawers on the Scene, the Action Builder, toasts) has a gilded frame with corner flourishes and an engraved title. Primary
  buttons are **engraved in the page's colour with a gold edge** (plum outside the Arcane tab, the sub-tab's colour inside it);
  ordinary buttons and fields get a gold hairline, focus is gold. Cards everywhere get a gold hairline. On the **character sheet only
  the sections** are framed with corner flourishes (decided: the small rows inside keep the hairline, for readability); its headings,
  the picker, page titles and chat card titles use the engraved lettering. On the **Scene** only the tools and menus are dressed (tool
  rail, scene title, drawers); the map, tokens and pictures never are (decided).

**The general Arcane tab.** The GM can also open the Arcane tab **without choosing a character**: what is created there applies to every
character, PCs and NPCs alike; the same actions inside a character's sheet affect only that character.

**Overall attack (footer).** An attack is built from all four parts: exactly one **Weapon** (a physical
weapon from General, a crafted spell from Magic, or a Manifestation) plus any number of Enhancements
from any tab (an Enhancement spell, one Stance). The footer of the
Arcane tab lists the names of everything chosen and has a small **Done** button at the right edge.
Done makes one attack roll against all selected targets with all modifiers and applies it at once. Targets are selected here too (mirrored with the Battle
remote's targets, so no switching tabs). Only crafted spells can be used; drafts cannot.

**Attack Presets (decided).** A **hollow star** appears in the footer, beside Options and Done, as soon as the attack being drafted is
valid (a valid setup: targets and AP are not needed). Tapping it saves the **whole attack across all tabs** as a **preset** of that character: the
weapon (the Unarmed Attack, an item, a spell or a Manifestation), every Enhancement with how many times (a default, global or own
Enhancement or an Enhancement spell), the Stance, the extra Advantage levels and the custom modifier of Options. **Targets are never saved.**
Once a preset holds exactly this setup the star is **filled**; a filled star does nothing (a preset is removed only from the list).
- **Saved by names, not ids.** A preset stores the **names** of its parts (`shared/presets.js`), and finds them again by name when it is used
  (ignoring case and the spaces around the name). So a spell stone being destroyed, a Stance being edited, or an Enhancement being deleted and made again
  never corrupts a preset: whatever has that name **at that moment** is used, and a **new spell created with the same name is used by the preset
  too** (a destroyed spell is passed over for a usable one with the same name). A Stance counts only if the character may use it (Learned); with
  several of the same name the one of the saved Zodiac wins. A preset also keeps working across the character's own, global and default
  Enhancements of one name (the saved kind wins a tie). An Enhancement that is no longer repeatable is used once. A preset belongs to its character
  (`sheet.attackPresets`, at most 50) and is edited by the GM or the owner like the rest of the sheet.
- **Naming:** a new preset is named from its parts ("Bow + Power Attack x2 + Charge", in the language of whoever saves it); **Edit** (pencil) renames it
  or deletes it (after a confirmation). Saving the same setup twice does nothing.
- **Where:** an **Attack Presets** section in the **General tab** (after Basic Actions) and on the **character sheet** at the end of the first column,
  right under the Battle remote (on a phone, after the remote). It is always shown (also outside Battle), so presets can be loaded and managed anywhere.
- **Two buttons per preset:** **Attack** makes the saved attack **at once** at the character's current targets, with everything a Done press does
  (the Help Dice question, the AP and target checks, the out-of-range warning), so presets give fully working attacks from the sheet without
  the Arcane tab; it is greyed out without a Battle map, a target, enough AP or when a part is missing. **Load** (the arrow into a tray) fills the
  **footer** with the preset's parts so they can be changed (it replaces the drafted attack; on the sheet it also opens the Arcane tab).
- **A preset with a missing part** (a name that nothing has right now, or a Stance the character cannot use) gets a **slight red tint** and says
  "Missing: {names}" instead of its numbers. It cannot **Attack**, but Load, Edit and everything else still work: Load fills in every part that was found
  (with no weapon chosen when the weapon is the missing part), so it can be repaired by hand. It turns normal again as soon as something with that name exists.
  Locked parts are left out of a player's sheet, so a preset using one shows as missing for them.
- **The list** shows **five presets** and scrolls past that, with a count in the heading. On a **computer** it has the interface's thin violet scroll
  bar; on a **touch screen it has no scroll bar at all** and is simply swiped (an upward swipe shows the next presets; a faint fade at the bottom says
  there are more rows, and the page scrolls on when the list is at its end). A row is a fixed height: the name (up to two lines), the numbers
  ("3 Slashing, 3 AP") and the buttons.

**General tab (grey).**
- Everyone always has an **Unarmed Attack** (0 Bludgeoning damage, Physical, 1 AP). It cannot be
  removed, but can be modified (martial arts and similar).
- Items get a **Weapon** toggle on the sheet. Turned on, the item changes background and its name and
  description appear in General. Defaults: 1 Slashing damage, against Physical Defence, 1 AP; all of it
  editable, and a **Range** (in Spaces) can be added. It replaces the current Attack flow of the sheet
  (parameters, rules and UI move here).
- **Range check** on rolling, from the selected targets: if at least one is out of range, the user is
  warned and may attack anyway (a suggestion, not a rule). Distance is measured between the real token
  positions: same height = what the Ruler shows; different heights = Pythagoras
  (sqrt(horizontal Spaces squared + height difference squared), 1 height = 1 Space), rounded to the
  nearest whole Space.
- **Enhancements** augment an attack; each has a cost and an effect. Default ones for everyone:
  **Power Attack** (1 AP: +1 damage of the weapon's type, repeatable), **Precise Attack** (1 AP: +1
  Advantage, repeatable). Created by the GM globally (general Arcane tab) or by the GM or the owner
  on a character's sheet. **Cost** = any combination of: AP; Damage (a damage amount of a type taken
  by the user); Status (a status applied to the user); Item (a number of uses of a chosen item); **Effects put on the user**
  (from the library, given when the attack is applied, hit or not); and **on this attack itself** (0.2.34, decided): an **Attack roll
  penalty** (a number, -N on the roll as a labelled term), **Disadvantage levels**, **Less damage** and **Less range** (Spaces, never
  below 0). A Repeatable one costs them once per use. `cost` = `{ ap, damage, statuses, item, effects: [{ id, to: 'self' }], roll,
  disadvantage, lessDamage, lessRange }` (the last four are positive numbers taken off; 0 = none).
  **Effect** = any combination of: Damage; Range; Status; Dice Roll Bonus (a die from d4 to d20 rolled
  with the d20 and added or subtracted, positive and negative both possible); Unique Effect (a name
  and description shown in the chat, no automation). Each Enhancement is **Repeatable** (more than once
  per attack) or **Singular**. Any mix of different Enhancements can be applied as long as the user
  can pay.

**Magic tab.** Users prepare spell schemes, save drafts to their own collection and craft usable
spells. A spell has: name, description, **Scheme**, **Spell Fine Tuning**.
- **Spell Stones (12):** Aries Release (aggressive release), Taurus Modifier (stabilizes: fewer Spell
  Levels but more uses), Gemini Release (stealthy, for traps, slow to charge), Cancer Base (emotional
  phenomenon), Leo Modifier (positive version), Virgo Base (physical phenomenon), Libra Link (combines
  two effects, halving each), Scorpio Modifier (weaker but longer lasting), Sagittarius Modifier
  (weaker, much greater range), Capricorn Link (slightly weaker, one acts as catalyst for the other),
  Aquarius Release (precise, stronger the more restrictions), Pisces Modifier (envelops the mage, immune
  to it). Ring colours: Bases purple, Links dark blue, Modifiers cyan, Releases pink/red.
  **Hover description:** with a mouse over a stone (the Stones tab, the Editor's palette and table, the large view of a spell) a small card beside the pointer
  names the stone, its type and what it does (the text above, in the reader's language). A touch screen has no hover and shows nothing; the small snapshot on a
  draft's card has none either (open it large). All twelve stones have a description (`STONES[].text` in `shared/spells.js`).
- **Inventory:** a character has a count per stone, edited by the GM or the sheet's owner; shown as
  "x3" beside stones with at least 1. Drafting shows all 12 and consumes nothing.
- **Editor:** stones are listed in one column on the right (Bases, Modifiers, Links, Releases). On the
  left an empty table with lanes in this order: Bases, Modifiers and Links, Releases, each with a slight
  tint (the middle lane a colour between the two). Base lane: one row of any width. Release lane: one
  stone. Modifier and Link lane: one stone per row; putting a stone on a row adds a new row below.
  Stones are joined by arrows that go to the same row or to a lower one (never back up toward the
  Bases). No stone may stay unconnected.
- **Legal scheme:** at least 1 Base and exactly 1 Release; every stone leads to the Release; a Link
  needs 2 or more incoming arrows (3 Bases into 1 Link is fine, 1 is not); two Bases can only be merged
  through a Link; the same stone type may be used several times (crafting then needs that many).
  Modifiers and Links are optional. An illegal scheme shows the concrete reason on save; it can still
  be saved as a **Spell Draft** and is marked with red "Illegal".
- **Notes:** double-tap a stone to give it a free text note. A stone with a note has a blue glow and a
  small "1" at its top right; a press shows the note in a pop-up tied to the "1"; double-tap edits it.
- **Spell Fine Tuning (decided):** (one chain **for each Circle**, see Spell Circles) a chain of **runes**, typed like text. The runes come from the rune reference PDF (61
  runes with a hand-drawn picture, a name and a category), ported as vector pictures drawn in the text colour. The
  categories are **Logic** (10, plus the brackets **[** and **]** added in 0.2.19), **Modifiers** (10), **Properties** (15), **Targeting & Geometry** (9), **Actions** (6)
  and **Elements & Essences** (11), plus a last special category **Spell Stones**: the twelve stones' symbols as
  additional runes (symbols only, not the physical stones). In the editor the player opens a category (one at a time,
  all closed at first) and sees its runes with their names; **tapping a rune puts it at the blinking line** (0.2.63, decided). The
  same rune can be used any number of times. The chain holds **at most 99** runes, runs **left to right on one line**
  and scrolls sideways only when it is wider than the screen (inside its box: the page never grows sideways; on a phone the
  editor draws the runes smaller, 0.2.24). The **line** starts at the end, moves
  along with what is typed, and is put anywhere (the start, the middle) by a tap between two runes or with the left and right arrows. **Backspace** removes the rune
  before the line, tapping a rune in the
  chain selects it and **Remove selected** takes it out, **Clear** empties the chain after a confirmation. The chain is saved with the draft, shown (small) on the draft's card in the compendium, and **shown large
  in a panel under the description of a crafted spell**. A crafted spell **always follows the chain of its draft**
  (it keeps a link to the draft; an edit of the draft updates the spell; if the draft is deleted the spell keeps the
  last chain, and a draft edited into rows that cannot be crafted leaves its spells as they were; the GM types the runes of a spell the GM grants). Since 0.2.19 the chain is **balanced**: see **Fine Tuning balance** below. The old
  placeholder runes "1, 2, 3" were dropped: existing drafts start with an empty chain. With Spell Fine Tuning locked a
  player cannot change the chain and sees none (drafts and spells).
  **Read as a sentence:** under every chain (the Editor, the draft cards, a crafted spell, the large view) the runes' names, in the reader's language, are
  written as one sentence in small letters, very close to the runes (`runeSentence` in `shared/runes.js`): the names in order, separated by spaces, all lower case
  except the first letter, ending with a full stop ("If then fire."); a rune with two names ("Force / Strength") is read by the first. It is one line of text
  under the whole chain, not a caption under each rune. The Editor's list of Circle rows (a picker, several Circles) shows only the runes, to stay short.
- **Fine Tuning balance (0.2.19, decided with the user; `shared/fineTuning.js`).** Each Circle's row of runes is read as one
  sum, and the goal is 0. The design was tried out on a calculator page first.
  - **Values:** every rune that is not Logic or a Modifier has a value: **+** for chaotic, weird or massive, **-** for calm, controlled or
    small, **0** for neutral. Properties: Force +2, Emotion +2; Speed, Time, Space, Sound, Pressure +1; Weight, Size, Form, Temperature 0;
    Counteraction, Hardness, Consciousness -1; Control -2. Targeting & Geometry: all 0. Actions: Summon +2, Create +1, Apply 0, Transform 0,
    Find -1, Enchant -2. Elements: Fire +2, Energy +2; Earth, Life, Light, Air, Wood, Darkness -1; Metal -2, Water -2; Death -3 (the only
    -3). Spell Stones: Aries +2, Leo +2; Gemini, Scorpio, Sagittarius, Aquarius +1; Libra 0; Cancer, Pisces -1; Taurus, Virgo, Capricorn -2.
  - **Reading a row:** runes side by side add up; a **[ ]** group counts as what is inside. **Logic** runes are operators with the usual
    precedence, tightest first: **Not x** = -x; **a Greater than b** = a - b, **a Less than b** = b - a, **a Equal to b** = 0 when a = b,
    otherwise -|a - b|; **a And b** = a + b (two units with nothing between them are added too); **a Or b** = the smaller of the two in size;
    **If c Then a Else b** = a when c > 0, otherwise b (no Else: 0); **a Where c** = a when c is not 0, otherwise 0. Without brackets an If
    takes in everything after its Else. **Modifiers** change the next unit (a run of runes or a group): Increase x2, Decrease x1/2 (toward
    0), Positive +|x|, Negative -|x|, Ignoring x0, Unification 1 with the sign of x, Duration one bigger in size, Filling up to the next
    even size; **Recognition** is a unit of its own that repeats the previous unit; **Separation** splits the row into parts balanced on
    their own (the Circle's result is the sum of their distances from 0).
  - **Imbalance:** a Circle's distance from 0; the spell's is the sum over its Circles. It **only costs; 0 gives nothing**:
    - Created Spell: its Stabilization roll is against Stabilization + Imbalance.
    - Learned Spell: each cast adds 1 extra Blood Oxidization per 4 Imbalance.
    - Imbalance 8 or more: every cast **lashes back**: half the Imbalance (rounded down) as damage to a **random hand** of the caster,
      counting as a **Heavy Hit** (so it asks for a Save against a wound like any Heavy Hit). Its damage type is the Element rune used
      most in the spell (the first written on a tie): Fire to Fire, Water to Cold, Earth to Bludgeoning, Air to Sound, Energy to Lightning,
      Light to Psychic, Metal to Slashing, Wood to Piercing, Life to Poison, Darkness to Soul, Death to Decay; Bludgeoning when the spell
      has no Element rune. The caster's **resistances** to that type apply, as to any damage (0.2.20; the card shows the steps).
  - **Cannot be crafted:** a row that does not read (a [ without its ], an operator with nothing on a side, Then or Else without an If,
    Recognition with nothing before it, an empty part between Separations, a Separation inside brackets) or a row of runes that **names no
    Spell Stone** (it must mention the Stone that recorded the effect it tunes). The draft is still saved; the Craft button says why and is
    disabled, and the server refuses it.
  - **Optional (0.2.64, decided):** a Circle **without runes** can always be crafted, with no Imbalance, so a spell needs no Fine Tuning at all. While
    Fine Tuning is **locked** for the players, a broken row does not stop crafting either (they can neither see nor mend it) and counts as 0.
  - **Editor:** Logic and Modifiers are the **first two rune tabs**. Runes keep their plain look (no tints since 0.2.22: every rune acts
    on the balance); every plain rune shows its value in the picker. The brackets **[ ]** are not drawn as runes but as thin plain
    marks, narrower than a rune and without its tile. Under every rune of
    the row being typed is the number it adds (a plain rune its value, a Logic or Modifier rune what it produced); the rune where a row
    breaks is ringed red. A meter under the row shows Balance and Imbalance (green at 0, amber, red at 8+) or why it cannot be crafted;
    with several Circles each row in the list has its own meter.
  - **What a rune does (0.2.63, decided):** in the picker every Logic and Modifier rune says it in one line ("Increase: Doubles the next one."). A selected rune shows
    that line and the number it gave here, and **the runes it works on are tinted blue** in the row (`acts` in `circleBalance`). The GM sees all this always; players
    do not while the Fine Tuning values are hidden.
  - **Swapping Circles (0.2.63, decided):** a Circle's row **dragged onto another one swaps their runes** (by the handle at its left; with a mouse anywhere on the row; with
    the up and down keys on the handle). Only the runes move: the stones, Links and Ether stay. The same list is in the GM's Grant dialog.
  - Under the editor the **Spell Imbalance** lists its penalties. Draft cards
    and the Craft dialog show it too; a crafted spell shows "Imbalance N".
  - **A spell granted by the GM (0.2.21, the user's decision):** the Grant dialog has the same rune editor: a number of **Circles**
    (1 to 9, chosen when granting), one row per Circle with its meter, and the Spell Imbalance; Grant stays disabled, and the server
    refuses it, while a row with runes does not read or names no Spell Stone (rows may be empty). The GM can retype the runes of a granted spell later (Edit). A spell
    crafted from a draft keeps following its draft: its runes cannot be edited on the spell. Only the GM can send runes in a spell edit.
  - **Old spells cleared (the user's decision):** every Spell Draft and Created Spell made before 0.2.19 was deleted once, at the first
    start after the update (`clearPreBalanceSpells`, remembered in `meta` as `fine_tuning_v1_cleared`). Learned Spells, Spell Stones and
    everything else stay.
- **Stone Balancing (Ether) (0.2.50, decided with the user; `shared/ether.js`, `client/src/components/arcane/Ether.jsx`).** Besides placing
  stones and Fine Tuning, the maker spreads **Ether** over the stones. What it means is mostly for the table; the app only counts it in Fine Tuning.
  - **The pool:** **100% per Circle**. A **glass orb** beside the spell's name (moving purple liquid in a gold ring, the number in it) holds
    what is not yet in a stone, for the Circle being worked on. A stone that is removed gives its Ether back.
  - **Ether Dispersion:** a tap on the orb opens and closes it. Every stone glows in the colour of its type. **Holding** a stone pours
    **20% a second** into it (motes fly from the orb to the stone); a stone with Ether has an **up and a down arrow** beside it, 1% a press,
    repeating while held. With the orb empty nothing more goes in: lower another stone first. Holding a stone of another Circle works
    on that Circle. Meanwhile stones, arrows and Circles cannot be changed; a bar above the footer keeps what is left in sight.
  - **The stones** are glass: they fill from below with purple liquid to their share, with the **%** beside them (none without Ether). This
    shows in every scheme picture (the Editor, the large view, a crafted spell's tree); the small snapshots only fill. The liquid
    moves in the large ones and stands still with animations Off.
  - **Optional (0.2.64, decided; it was exactly 100% in every Circle):** a spell is crafted with any amount from 0 to 100% per Circle. What was poured
    counts in Fine Tuning; what is still in the orb does nothing.
  - **Fine Tuning:** in its Circle's row the rune of a stone moves **1 away from zero for every full 20%**: at 40% Aries goes from +2 to +4 and
    Taurus from -2 to -4. **Libra stays 0**. The Ether of identical stones in a Circle is **added together** first.
  - **Crafted spells follow their draft's Ether** like its runes (as long as the draft still has every Circle the spell has). A spell granted by the GM has no scheme, so no Ether.
  - **Its own lock, "Stone Balancing"** (`ether`), **on when the update first starts** (once, `ether_locked_v1` in `meta`). While locked, players see
    no orb and no Ether and cannot change it; Ether already poured stays and still counts (their numbers include
    it). The GM uses it all the same, with a small lock on the orb.
- **Compendium drawer:** all saved spells (drafts) with name, description and a visual snapshot of the
  scheme; filters: any number of stones of chosen Zodiacs used, and a search over names and
  descriptions. From it a spell can be **edited** (loaded into the editor) or **crafted**. The snapshot of the scheme on
  a draft's card shows the **blue note badge on the stones that have a note, and tapping such a stone shows its note
  right there** (any click closes it), without opening the editor. (decided)
- **Craft:** shows the needed stones and counts and the notes; only possible with enough stones. It
  spends the stones, adds a Created Spell, and makes a **Magic roll** (d20 + Magic Mastery +
  Experience Modifier) posted to the chat, against nothing, only for the GM to judge the crafter's skill.
- **Created Spells** (own sub-tab; the GM can also grant spells): name, description, an **icon**
  (picked from the damage type icons), an **Effect** that is an Enhancement or a Weapon (the player
  fills it in, the GM can edit), **Uses Remaining** (1/1, 5/5 if Taurus was used) and **Stabilization**
  (10 at first). Using a spell rolls a Magic roll against Stabilization: success +3 Stabilization,
  failure resets it to 10 and removes 1 use; at 0 uses the spell is destroyed (shown greyed out, readable,
  only deletable). The spell itself always works; the roll only decides durability. A Created Spell is a real object: see
  **Spell items**, **Signature** and **Learned Spells** below. (The old GM "Spell tattoo" toggle is gone: tattooed spells are now Learned
  Spells, and spells tagged as tattoos before became Learned Spells.)

**Crafting a draft again (0.2.61, decided):** the new spell copies the icon and the effect of the newest spell the character holds that was
made from the same draft.

**Spell Circles (decided).** A spell has **1 to 9 Circles**. Every spell that exists or could be made before Circles is a **Circle 1** spell.
A new Circle is built on the whole spell below it: **the Release of the previous Circle is the special Base** of the new one, so the new Circle carries the
previous scheme and its Spell Fine Tuning further. In the Editor the Circles are drawn one under the other, each with its own Bases, Modifiers and Links, and
Release. **The Release of a Circle that has another Circle under it stands inside the Bases row of that next Circle** (first among its Bases, no Release row of
its own above it), **with a special faded glow** (in the colour of the Bases): in the editor, in the compendium picture and in the large view. Only the last Circle shows
its Release in a Release row. The editor's drawing is never scaled up more than 1.25 times (a stone stays a usable size on a wide screen; the page scrolls).
- **The rules of a Circle:** the first Circle needs a Base of its own; a higher Circle needs none (it has the special Base) but may add Bases, which meet it in a Link as
  usual. Every Circle has **exactly one Release**, every stone leads to its own Circle's Release, and the **Release of a Circle that has another Circle under it
  needs exactly one arrow leaving it** (into that next Circle: it is its Base). **Only a Release leads into the next Circle**: any other arrow between Circles is
  illegal. A Circle holds at most 24 stones. The scheme is legal only when every Circle is.
- **Spell Fine Tuning:** one **row of runes per Circle** (each row up to 99 runes, typed like before); every previous row is kept and shown. In the Editor the rows are
  listed one under the other and the row of the Circle being worked on is the one typed; stones added also go to that Circle (the Circle bar above the table picks
  it: **Circle 1, Circle 2 ... and Add Circle**, with **Remove last Circle** deleting the top Circle with its stones and its row, after a confirmation).
- **Adding a Circle afterwards:** from the Editor (Add Circle) or from a saved draft's **large view** (Add Circle opens the Editor on the new, empty Circle). **The draft is
  upgraded in place**: saving puts the new Circle into the same draft (the Circle 1 version is gone). Nothing is saved until Save. Lower Circles stay **editable** at any
  time and the higher ones follow along (a change that breaks a higher Circle shows the draft as Illegal).
- **The magnifying glass:** on every draft's picture in the compendium there is a **magnifying glass with a plus** inside, half transparent, centred, with a diameter of
  **half the picture's height**. With a mouse it is **hidden until the pointer is over the picture and fades in within 100 ms**; a touch screen has no hover, so there it stays shown. It opens the spell **large (nearly the whole screen)** with everything the small picture can do (a tap on a stone with a note shows it),
  and the **Spell Fine Tuning along the whole tree**: one row of runes per Circle, beside that Circle's part of the tree on a wide screen and under the tree on a narrow one.
  The large view has **Add Circle**, **Edit** and **Close**. A draft or spell of Circle 2 or more shows a "Circle N" tag.
- **Crafting needs all the stones, circle by circle:** crafting a Circle N draft **spends the stones of every Circle at once** (the dialog lists the totals), and makes
  **one Magic roll per Circle, in order** (Circle 1, then 2 ...), each its own roll card ("Spell crafting, Circle 2 (Magic Roll)"); a single-Circle spell is
  crafted as before. The result is **one spell of Circle N** with a row of runes per Circle. Spells already held are not used up. Uses are 5 when a Taurus is
  anywhere in the scheme.
- **A crafted spell** keeps following the rows of its draft, **only for the Circles the spell has**: a draft that is upgraded to more Circles later does not change a
  spell crafted before (it stays what it was). A locked Spell Fine Tuning keeps the rows of every Circle where they were and shows none to players.

**Stances tab.** The 12 Zodiac signs around a wheel (see Look).
Opening one shows a skill-tree-like screen with the Zodiac's **base Stance** in the centre (globally
configurable by the GM). A Stance is a special Enhancement: only one per attack, and using it needs a
**Stance roll** (d20 + Stances Mastery + Experience Modifier). It is rolled automatically as its own chat
roll when Done is pressed, before the attack; its band's effects then apply to the attack.
- **Table of bands:** less than 10, 10-14, 15-19, 20-24, 25-29, 30 or more. Each band holds a
  combination of Roll Bonuses, Advantage/Disadvantage, Range, extra Damage, Statuses, Dice Roll Bonuses and
  Unique Effects. A band can be marked "-": the effect of the band above continues (drawn as one merged
  cell covering all its rows; several "-" in a row copy the last real effect).
- Default of every base Stance: a cumulative +1 roll bonus per band (+1 for less than 10, +2 for 10-14,
  and so on); the GM changes it by hand.
- The GM adds **variations** to the tree: circles with a Zodiac symbol joined by lines (base symbol
  white; the GM picks any RGB colour for a variation). Tapping a circle shows the name, description and
  table. Two GM toggles: **Character-Known** (characters have seen it: readable, shown greyed out and
  half transparent, not usable) and, once Known is on, **Learned** (the GM picks the PCs and NPCs that
  learned it: full colour, usable).
- **Two kinds of Stance (0.2.22, the user's decision; one kind per Stance, the GM picks it in the editor):**
  - **With an attack** (as before; every base Stance starts as one): chosen with "Use in attack", rolled when Done is pressed, its band
    joins the attack. An action Stance cannot be chosen for an attack (the server refuses it).
  - **An action on its own:** a learned one has a **Use** button (showing its Cost) in the Stances tab. Using it pays its Cost at once
    (AP, damage taken through the user's resistances, statuses gained), makes the Stance roll, and the band reached applies: its
    **statuses on the targets** and **statuses on the user** (each may ask for its Save, like a Basic Action's), its Effects (each set
    "on the user" or "on the targets"), and its Unique Effects told in the card. Targets are needed only when the Stance can put
    something on them. One chat card with Revert ("{name} uses {Stance}."), and the Stance roll in the chat (`stance:act`).
    **Its band's attack numbers** (roll bonus, Advantage, Range, Damage, Dice Roll Bonuses; 0.2.23, the user's decision) are **kept for
    the user's next attack this turn** (`sheet.nextAttack`): the footer counts them ("Next attack: {Stance}"), the attack uses them up,
    and they are gone unused at the end of the user's turn; a Revert puts back what was kept before.
- **Stance editor (reworked in 0.2.22):** a wide dialog (nearly the whole screen on a computer, a full sheet on a phone) with Save and
  Cancel always in view at the bottom, in four steps on a segmented switch: **Basics** (name, description, how it is used, the colour
  with a preview of its circle) | **Known by** (Character-Known, then the characters who learned it in a searchable two-column list
  with a count) | **Cost** | **Bands** (a chip per band, marked "(-)" when it continues the one above; one band edited at a time with
  "Same as the band above" and **Copy from** another band). Since 0.2.23 a band shows **every field for both kinds** (0.2.22 hid the
  attack numbers of action Stances, so a base Stance's +1 roll bonus could no longer be changed): the attack numbers ("On the attack",
  or "For the next attack this turn"), statuses on the targets, statuses on the user, **Effects made here** (built in the band with the
  full Custom Effect editor, each "On the user" or "On the targets"; `band.inline`), Effects from the library, and Unique Effects.

**Manifest tab.** Background in the Manifest colour; players can only read and choose. Two sub-sections:
- **Tarot Cards:** the character's cards (name, effect text); the selected card has a golden frame. **Tap a
  card to select it; tap the selected card to unselect it; a tap on another card while one is selected does nothing**
  (at most one is selected, nothing is selected at first). Text only (no mechanics).
  Cards are created inside a character only by the GM; only the GM sees **Transfer** (moves a card to
  another character) and the **hide** toggle (see Tarot star).
- **Manifestations:** granted by gods, created only by the GM (text and description). A Manifestation
  is a Weapon with all the rules above that takes Turns instead of AP (see Casting a Manifestation).

**Locked content.** The GM's general Arcane tab has a small lock button at the top right; it enters a
locking mode where clicking an already open tab (or an already visible part) locks it. Locks are
**global** and apply to **PCs only**: to a player a locked part is a heavily blurred picture with the text
"You have not learned what this means for now". The GM (and every NPC's sheet, which the GM controls)
sees everything, with a lock icon on what is locked. Lockable: the tabs (Magic, Stances, ...), and
inside them Tarot Cards, Manifestations, each Zodiac's Stances (a separate lock per Zodiac), Spell
Stones, Spell Combinations, Spell Fine Tuning.

**How the General tab is built:**
- **Where:** a **Sheet | Arcane** switch under the character's name (players and the GM on a character).
  The GM's general Arcane tab is **Arcane** in the top bar (`/arcane`); it lists the Enhancements for
  everyone (create, edit, delete). The draft (chosen weapon, Enhancements, Advantage, modifier) survives
  switching between Sheet and Arcane. The Arcane view uses the **whole width** of the screen (the rest of the
  sheet stays in a narrower column), and its footer holds the **Chat button** as its last button (Options, Done,
  Chat); elsewhere the chat button still floats at the bottom right.
- **The footer on a phone (0.2.43):** the buttons come first, in one row that fits the screen (Options, star, Store, Done taking the
  rest, and the Chat button as its icon with the unread count), and what the attack is made of (its name and the roll line "d20 +1,
  1 AP") reads as **one line under them**; on a wider screen it stands at the left of the buttons as before. Why Done is greyed shows
  under it, except "Attacks need a Battle map" (no longer shown: it told nothing new); the Action Builder does the same.
- **Weapon roll:** default weapons and Unarmed roll d20 + the **Prime stat** (highest of the five stats) +
  the **Experience Modifier**, plus statuses, Advantage levels and Dice Roll Bonuses. Weapons of other tabs
  use their own roll (Magic for spells, Manifest for Manifestations). The footer shows the total
  modifier ("d20 +N", extra dice, Advantage, AP). **Options** in the footer hold the extra Advantage levels
  and the custom modifier of the old Attack dialog.
- **Weapon item fields:** base damage, damage type, Defence (Physical or Mental), AP cost, Range (Spaces,
  empty = no range check), statuses added to targets that are hit, Dice Roll Bonuses, Unique Effects. Unarmed
  has the same fields (edit button in General). A weapon item has an amber tint and a "Weapon" tag in the Inventory.
- **Enhancement fields:** cost = AP, Damage taken (a type or True), statuses gained, Item (uses spent); effect =
  Damage (added to the weapon's damage **of the weapon's own type**), Range (added; a weapon with no range
  stays unchecked), **Advantage** levels (needed for Precise Attack, so it is an effect too; since 0.2.44 they are a source of their own on the
  roll, named after the Enhancement or Stance, e.g. "Precise Attack +1", not part of the hand-set "Manual" levels), statuses added
  to targets, Dice Roll Bonuses, Unique Effects. Repeatable Enhancements have a counter (at most 10 per attack),
  Singular ones a Choose button. A character's own Enhancements are edited by the owner or the GM on the sheet;
  global ones only in the GM's general Arcane tab. Power Attack and Precise Attack are built in.
- **On the targets or on the user (0.2.34):** every Effect an attack or a Stance band puts on someone (from the library or made in the
  band) has a two-choice selector, **On the targets | On the user**; an Effect made in a band picks it before it is made (beside New
  Effect) and can change it afterwards.
- **Windows keep their size (0.2.34, decided):** a dialog (and the combat card) never shrinks while it is open: picking a step, a band or
  a choice with less in it leaves it at the largest size it has had, so the buttons stay where they were and a tap does not land on
  something else. It still grows; a change of the screen size starts again from the current size (`useGrowOnly` in `Dialog.jsx`).
- **Costs are paid with the attack** (like AP): the attacker loses the AP (in a fight), takes the damage cost through their own
  resistances, gains the cost statuses and loses the item uses; each is a line on the card, and a Revert gives them back. Statuses from
  the weapon and Enhancements go on the card's status list (the GM can Change them).
  Unique Effects are posted in the chat when the attack is applied and shown on the card.
- **Range check:** measured between the nearest squares of the two tokens (0.2.61; the Ruler's distance, diagonals
  alternating 1 and 2); with a height difference, Pythagoras (1 height = 1 Space) rounded to the nearest whole
  Space. **With the grid off** it is the straight line between the middles of those nearest squares (and their heights), rounded to the nearest
  whole Space. If any target is farther than the range, a dialog warns and offers "Attack anyway".
- **Targets** sit in the **footer**, above the row with Done (since 0.2.15; before, at the bottom of General): one line "Targets: names"
  (or None) that opens the same picker as the Battle remote (Individual/Area, the list, Clear targets) in a panel above the row. Open or
  folded is remembered on the device (`tarrot.footerTargets`). Without a target, the footer says "Select a target first (Targets, above
  Done)".
  Since 0.2.16 this part of the footer is a box **tinted with the viewer's own colour** (Settings, "Your colour": the colour of their
  target markers on the map; amber when none is set), with a **crosshair** icon and "Targets" in that colour, so it reads as targeting
  at a glance.

**How the Magic tab is built:**
- **Sub-tabs of Magic:** Stones, Editor, Spell Drafts (the compendium), Created Spells and Learned Spells. The spell being edited
  survives switching tabs.
- **Stones:** the count per sign lives on the sheet and is edited in Magic > Stones by the owner or the GM; the
  palette in the editor shows "xN" for signs with at least 1, but drafting never spends any. The editor lists the
  12 stones in a column at the right, by type; a tap on one adds it to the table (dragging it onto the table
  works too on a computer). Rings: Base purple, Modifier cyan, Link dark blue, Release pink.
- **Table:** Bases side by side in one row that grows sideways, one Modifier or Link to a row (an empty row is
  always left under the last one), one Release at the bottom; lanes are tinted (Modifiers and Links blue between
  the two). **Arrows:** tap a stone, then another stone, to draw an arrow (again to remove it); a stone can be
  removed from the bar that appears. Double tap: write a note (glow, "1" badge, a tap shows the note, and the
  shown note **closes on any click on anything**).
- **Legal scheme (decided):** at least 1 Base, exactly 1 Release; a Base takes no arrow in; a **Modifier exactly
  1** in; a **Link 2 or more** in; the **Release exactly 1** in and none out; **every other stone exactly 1 arrow
  out** (so the scheme is a tree ending at the Release); arrows only go **down** (to a later row), never up or
  sideways. The reason for each broken rule is listed live; an illegal draft can be saved (marked "Illegal") but not crafted.
- **Craft:** shows the needed stones (needs / you have), the stones' notes, spends the stones and adds the spell
  (5 uses if Taurus is in the scheme, else 1; Stabilization 10; icon Fire and a default weapon effect until the
  player fills it in). It posts a Magic roll (d20 + Magic + Experience) titled "Spell crafting" and a chat line; a spell of several Circles
  spends the stones of all of them and posts one such roll per Circle, in order (see Spell Circles).
- **Created spells:** name, description, damage type **icon** (see Damage type icons), effect (Weapon or Enhancement, edited by the owner; the GM also sets uses, Stabilization
  and whether the signature is hidden), uses, Stabilization. A weapon spell is chosen with "Use as weapon" (it rolls the
  **Magic Mastery**: d20 + Magic + Experience) and an Enhancement spell with "Add to attack". A destroyed spell is
  greyed out and can only be deleted (the GM can also edit it).
- **Durability:** with an attack that used a spell, the attacker makes a Magic roll against
  its Stabilization **+ its Fine Tuning Imbalance** (posted as a roll card): success +3; failure resets it to 10 and removes 1 use, and at 0 uses
  the spell is destroyed. A **Learned Spell** makes no roll: each cast adds Blood Oxidization equal to its Circles, **+1 per 4 Imbalance**.
  An Imbalance of 8 or more also **lashes back** on every cast (see Fine Tuning balance).

**Spell items, signatures and Learned Spells (decided):**
- **Spell items:** every Created Spell is also an **Inventory item**, made with it: its name glows **blue** (a glow used for nothing
  else) and it **mirrors the spell** (the item's uses are the spell's Uses Remaining; renaming the item renames the spell; uses, Use,
  Edit and Copy belong to the spell, on the Arcane tab). The two are **tied both ways**: deleting the item deletes the spell and the
  other way round; a destroyed spell's item stays, greyed, until either is deleted. **Giving the item** (Send between players with
  accept, or the GM's instant move) gives the spell: it leaves the giver's Arcane tab and appears on the receiver's, signature kept. A
  Learned Spell has no item (it is no longer an object). **Opening the item** shows the spell compactly (so it does not take over the
  sheet): its icon, Circles, uses and Stabilization, the signature, the description, its effect, the runes of each Circle in a row, and a
  **Spell Stones tree** button that shows the tree of stones in a small window. A crafted spell keeps a copy of its tree (`scheme`), so it
  goes with the spell when given away; a spell crafted before that shows its draft's tree while the draft exists, a granted one none.
- **Signature:** a crafted spell keeps who made it (the character and its name then), shown on the spell as "Made by <name>", whoever
  holds it. The GM can **hide it from the players** per spell (Edit, "Hide who made it from the players"): every player, the holder
  included, then sees "Unknown author"; the GM always sees it. A spell the GM grants has no author unless the GM gives one.
- **Learning:** the character who made a spell can **learn** it from Created Spells (a Learn button), only **at full uses**: the spell
  (and its item) is used up and becomes a **Learned Spell**, in its own sub-tab of Magic (**Learned Spells**, after Created Spells). A
  Learned Spell is cast **at will** (no uses, no Stabilization roll), but each cast adds **Blood Oxidization equal to its Circles**
  (see Blood Oxidization). It needs a **tattoo**: its **Coverage** (the share of the body it covers) is rolled when it is learned:
  **Circles x 10%, plus or minus 1 to 5%** (the offset and its sign are random). All of a character's tattoos together may cover **at
  most 100%**: learning is refused when it would go over. The Learned Spells tab shows each spell's Coverage and the total. Only the
  GM deletes a Learned Spell.

**How the Stances tab is built:**
- **List:** twelve entries, one per sign: a big glyph in the base Stance's colour, the name and a "vibe" text. The
  default vibe texts are in `LOCALIZATION.md` (English and Russian); the GM can replace one with
  **Edit vibe** (a replaced text is the GM's own and is not translated). The list looks the same in the GM's general
  Arcane tab and on a character's Arcane tab.
- **Tree:** a tap on a sign opens the tree: the base Stance in the centre and its variations in rings around it, laid
  out automatically (each variation has exactly **one parent**, the base or another variation). A circle shows the sign
  in the Stance's colour (the base is white until the GM changes it; a variation can be any RGB colour). Tapping a
  circle shows its name, description and table.
- **Access (decided):** **every Stance, the base ones too, must be Learned** by a character before it can be used in
  an attack. The GM has two toggles per Stance: **Character-Known** (characters have seen it and can read it; shown
  greyed out and half transparent) and, when Known is on, **Learned** with a list of PCs and NPCs. A base Stance is
  Known from the start, a new variation is not. A Stance that is neither Known nor Learned by the
  viewer's character is hidden from players; the list of who learned it is only the GM's. On a character's tab (the
  GM sees it too) a Stance that character has not learned is greyed out.
- **Table:** six bands: Less than 10, 10-14, 15-19, 20-24, 25-29, 30 or more. Each holds an effect: roll bonus,
  Advantage, Range, extra Damage, statuses (added to targets that are hit), Dice Roll Bonuses and Unique Effects, like an
  Enhancement. A band can be "-": the band above still applies, drawn as one merged cell. A base Stance starts with a
  cumulative +1 roll bonus per band (+1 to +6); the GM edits every table. In a band's cell a Unique Effect's **name** is
  listed once, with the other pieces of the band, and under them only its **text** is shown (the name is not repeated
  before the text).
- **Cost (decided):** every Stance has its own **Cost**, set by the GM **per unique Stance** (a base Stance and each
  variation separately), never for a whole Zodiac. It is the same pool as an Enhancement's cost: **AP**, **damage taken**
  by the user, **statuses gained** by the user (an item cost is not offered, because a Stance is global and an item belongs
  to one character), and the same new costs as an Enhancement: Effects on the user, an Attack roll penalty, Disadvantage, Less damage
  and Less range. **An action Stance** offers only AP, damage, statuses and Effects on the user (it has no attack to weigh on; the
  others are dropped when it is saved). The default is no cost. The Cost is part of the attack from the start: it is added to the AP total
  (so the attack is blocked without the AP), shown in the Stance's card, and **paid with the attack**, exactly
  like Enhancement costs (journal and Revert included). `Stance.cost` has the Enhancement's `cost` shape.
- **Using it:** **Use in attack** (a tap again removes it) puts it in the footer; only one Stance per attack. When Done is
  pressed the Stance roll (d20 + Stances Mastery + Experience Modifier) is made first, as its own roll card, then the
  band's effect joins the attack (its roll bonus is a term of the attack roll) and the attack's card shows the Stance and
  the band. A Stance costs only what its Cost says. The out-of-range warning ignores what the band adds to
  the range, and the Stance is only rolled once the attack is sure to go ahead.

**How the Manifest tab is built:**
- **Look:** a gold background. Two sub-sections, **Tarot Cards** and **Manifestations**. Nothing is editable by a
  player: they read and make the choices below; the GM makes everything.
- **Tarot Cards:** the character's cards with name and effect text; the selected card has a golden frame and glow. A
  tap on a card selects it, a tap on the selected one unselects it, a tap on another one while one is selected does
  nothing (decided); the player may do this too and at any time (unless the Tarot Cards tile is locked). A new or
  transferred card is never selected by itself. **Swap Card** is gone. A card has no mechanics (text only). Only the
  GM adds, edits, deletes and sees **Transfer** (moves a card to another character; the receiver gets it as a new,
  unselected card) and the **hide** toggle. Transferring or deleting the selected card leaves nothing selected.
- **Tarot star (decided):** a character with a **selected** card has a **gold star** next to its name on the maps (the
  Scene figure's name plaque and the Battle token's name), on the GM's, the players' and the Display's screens. A tap on
  the star opens a dialog with the card (its name and text), shown to whoever tapped. The star never starts a drag
  or opens a token menu. The card's text is never put in the stage: the dialog asks the server (`tarot:peek`).
- **Hiding a card (decided):** the GM can turn on **Hide this card from the other players** for each card of each
  character (a "Hidden" badge shows for the GM). A hidden selected card is shown only to the GM and the owner (the
  player of that character); everyone else, the Display included, who taps the star sees "This character has an
  unknown Tarot Card". A locked Tarot Cards tile also shows as unknown to everyone but the GM.
- **Manifestations:** a name, a description, the **Turns to cast** (1 to 10) and a **Weapon** set up like a
  spell's, without an AP cost. It rolls the **Manifest Mastery** (d20 + Manifest + Experience Modifier). They have no uses or durability of their own
  (decided). They are chosen with **Choose** and used as in **Casting a Manifestation**. Since 0.2.63 (decided) a Manifestation is never an Enhancement:
  the ones that were are deleted, and the others take 1 Turn until the GM changes it.

**How the Locks are built:**
- **Locking mode:** in the GM's general Arcane tab (no character) a lock button at the top right turns locking mode
  on. Then a tap on the **tab that is already open** locks or unlocks it (General cannot be locked), and a tap on a
  **part** toggles its lock: on the zodiac wheel a tap on a sign (instead of opening it), and in the general Magic and
  Manifest tabs the tiles Spell Stones, Spell Combinations, Stone Balancing, Spell Fine Tuning, Tarot Cards and Manifestations.
- **What each covers:** a locked tab covers everything in it. Spell Stones = the Stones sub-tab; Spell Combinations =
  the Editor and Spell Drafts (crafting too); Spell Fine Tuning = the rune chain (a locked one keeps the chain where it was and shows none); Tarot
  Cards and Manifestations = their sub-sections; Stances have one lock per Zodiac. Created Spells stay visible unless the whole Magic tab is locked.
- **Who:** one setting for everyone, applied to **player characters only**. The GM (and NPC sheets, which are the GM's)
  sees everything with a small lock on what is locked. A player sees a heavily blurred picture with "You have not
  learned what this means for now" in place of the part.
- **Enforced by the server too (decided):** the data sent to players leaves out what is locked (the sheet's stones,
  drafts, spells, Tarot Cards and Manifestations, and a locked Zodiac's Stances), and a player's actions on locked
  things are refused with `locked`: attacks with a locked spell, Manifestation or Stance, crafting, changing stones,
  drafts or spells, selecting a Tarot Card. The GM is never held back. Changing a lock re-sends the players' sheets.
- **Hides (0.2.24, decided):** besides the locks, the GM's general Arcane tab has four **hide** tiles (set in locking mode like the
  locks, shown as Hidden or Shown): **Spell details on chat cards** (Magic tab), **Stance details on chat cards** (Stances tab),
  **Manifestation details on chat cards** (Manifest tab) and **Fine Tuning values and Imbalance** (Magic tab). Like the locks they are
  one setting for everyone and apply to **players only**; the GM sees everything.
  - **Details on chat cards:** a hide leaves the **sheets unchanged** (the owner still sees and uses everything). On the chat, every
    message about a hidden kind is sent to the players blurred (a blurred bar with a lock): a roll keeps only its total, its natural die
    and what it rolled against (a spell's name there is dropped), with no title, terms or Advantage; a text line is blurred whole; an
    effect card gets a plain title ("Mira attacks.", "Mira uses a Stance.", "Mira crafts a spell.") and keeps only the hit-or-miss row
    of each target ("17 vs Physical Defence 14: hit."), the rest of each block blurred. What counts: an attack with a spell, a Stance or
    a Manifestation (its roll, the Stance roll and line, the applied card, a spell's Stabilization roll), an action Stance's roll and
    card, a spell's crafting rolls and card and its learning card. Enforced by the server: the players' copies never carry the details.
    Turning a hide on or off sends the players' whole chat again.
  - **Spell Fine Tuning** keeps its own separate lock (above), so the details of spells can be hidden on the chat while players still
    see and use Fine Tuning.
  - **Fine Tuning values and Imbalance:** the players see the runes but not the number under each rune, the value of a rune in the
    picker, the Balance and Imbalance line of a Circle or the spell's Imbalance and its penalties; a row that does not read still says
    why. The rules still use the values on the server. On the chat the Imbalance lines go: a player sees the final Stabilization number
    ("Fire Lance rolls against 12.") and the total Blood Oxidization, without the Imbalance part (decided: totals shown, no breakdown).

### Game data
Rules data (stats, skills, statuses, damage types, stones, runes, the default wounds and Basic Actions) is hard-coded in `shared/`; what the
GM and the players make or change (characters, Enhancements, Effects, Stances, edited wounds and Basic Actions) lives in the database.
(decided)

### Images
Stored in Turso and served as immutable, cacheable URLs (`GET /api/images/:id`). Ids are random, so
a hidden character's picture cannot be guessed. The browser re-encodes every upload before sending it (`client/src/lib/image.js`):
- **Backgrounds (Scene pictures and Battle maps) keep their own resolution (decided):** they are **not shrunk** (only a picture over
  8192 pixels on a side, more than browsers can draw, is brought down to that), and are re-encoded as **WebP at quality 0.75**, slightly
  lossy but much smaller, after Foundry's Media Optimizer module (JPEG at 0.75 on browsers that cannot encode WebP, like Safari).
  There is **no upload limit** for people to meet: the server's only ceiling is 60 MB per image (the socket carries 64 MB), which a
  re-encoded map does not reach.
- Character art (Pictures, Portraits, tokens) fits 1200x1400 and keeps transparency as WebP, or PNG on browsers that cannot encode
  WebP (Safari), at most 3 MB.
The server accepts PNG, JPEG or WebP (checked by their first bytes) and never decodes them. Uploads travel over the socket so the
sender's permission is checked. Images nothing points to any more (no scene, Picture or Portrait) are deleted.

## Data model

- `meta(key, value)`: remembers what is done only once (the shipped Basic Actions and Effects put in, old spells cleared, locks set by an
  update).
- `character_folders(id, parent_id, name, created_at)`: nested tree, shared by PCs and NPCs.
- `characters(id, name, type 'pc'|'npc', folder_id, sheet, portrait_image_id, created_at)`. Names are 1 to 60
  characters after trimming and need not be unique. `sheet` is one JSON document per character. `portrait_image_id` is the Portrait (an `images` id, or null).
  It is added to existing databases at boot (`initSchema` checks `PRAGMA table_info`).
- **Sheet JSON** (`server/sheet.js`): `ap {current, minion}`, `hp {current, max, temp}`,
  `defence {physical, mental}`, `experience`, `stats`, `xDefence` (four stats, no Luck),
  `masteries` (magic, stances, manifestation), `skills` (tier -10 to 10 per skill), `features`,
  `items` (`id, name, description, uses {current, max}, states[], state, weapon`; `weapon` is `null` or
  `{ base, kind, defence, ap, range, statuses, dice, unique }`), `unarmed` (a weapon: 0 Bludgeoning),
  `enhancements` (the character's own, see Arcane tab), `attackPresets` (`id, name, weapon { kind: 'unarmed' | 'item' | 'spell' | 'manifestation', name }, enhancements [{ name, origin, count }], stance { name, sign } | null, advantage, modifier`: names only, see Attack Presets), `helpDice` (list of sides, up to 5), `stones` (count per sign), `spellDrafts`
  (`id, name, description, scheme { circles (1 to 9), stones: [{ id, sign, note, circle }], arrows: [{ from, to }] }, runes` (a stone may have `ether`, its whole percents; one row per Circle: `[[Circle 1's rune ids], [Circle 2's], ...]`, each at most 99 ids, see `shared/runes.js`; Spell Stone runes are `stone_<sign>`; a flat chain stored before Circles is the row of Circle 1)), `spells`
  (`id, name, description, draftId, circles, runes` (a row per Circle the spell has)`, ether` (the Ether of each Circle by sign, `[{ aries: 40 }]`)`, icon, effect { kind: 'weapon' | 'enhancement', ... }, uses {current, max}, stabilization,
  learned, coverage, authorId, authorName, authorHidden, scheme, destroyed`, see Spell items), `tarot` (`{ cards: [{ id, name, description, hidden }], active }`, `active` = the selected card's id or null), `manifestations` (`id, name,
  description, turns, effect` a spell's weapon with 0 AP), `cast` (the one being cast, see Casting a Manifestation), `forced` (statuses the GM set against an Immunity), `resistances`
  (per damage type), `statuses` (key to stacks), `effects` (running Effects: `id, defId, name, description, icon, duration, rounds?, uses { current, max } | null, parts, source`) and
  `effectDefs` (the character's own Effect library: `id, name, description, icon, duration, uses, parts`). Every read and write passes through
  `normalizeSheet`, which fills defaults and clamps, so new fields never need a migration.
  Ranges: stats -2 to 7, masteries 1 to 10, Experience 1 to 10, item max uses 1 to 100.
- The chat log and pending trade offers are not in the database (server memory only).
- SQLite does not enforce foreign keys by default, so relationship rules are enforced in
  `server/roster.js`: a folder cannot move inside itself or a descendant, and only an empty folder
  (no subfolders, no characters) can be deleted. Character deletion is permanent and requires
  the exact name.

- `effect_defs(id, data, position)` (the global Effects) and `basic_actions(id, data, position)` (the Basic Actions; `data` holds `name, description, icon, ap, roll, effects, statuses, help`); the shipped ones are put in once (a `meta` row remembers it).
- `images(id, mime, data, bytes)`: random 32-hex id, stored as a BLOB.
- `scene_folders`, `scenes(id, name, folder_id, scene_image_id, scene_fit, battle_image_id, battle_fit)` (`scene_fit` and `battle_fit`: see Fit), `scene_state(id = 1, active_scene_id)`.
- `temp_npc_folders`, `temp_npcs(id, name, folder_id)`.
- `pictures(id, character_id | temp_npc_id, image_id, name, position, scale)`: exactly one owner. `scale` (0.3 to 2, default 1) is the size of every Scene figure showing the picture.
- `stage_summons(id, scene_id, character_id | temp_npc_id, picture_id, position, scale, hidden, silhouette, pos_x,
  pos_y)` (`scale` is no longer read: the size comes from the picture). A character or temp NPC appears once per scene. `pos_x`/`pos_y` (null until dragged) are
  the figure's spot on the scene picture; `position` is the stacking order. Side (PCs left, everyone
  else right) only decides the entry slot.
- Deleting a character, temp NPC, scene or picture removes what depended on it by code, and
  deletes images that nothing uses.

- `audio_playlists(id, name, position)` and `audio_tracks(id, playlist_id, youtube_id, name,
  duration_ms, position)`. Deleting a playlist deletes its tracks by code. What is playing is not in
  the database (server memory).

Battle:
- `scenes` gains `battle_aspect` (picture width / height), `grid_cell`, `grid_ox`, `grid_oy`
  (fractions of the picture; the shifts may be negative), `show_grid` (1 shown, 0 hidden, for everybody); `scene_state.mode` ('scene' | 'battle'); `temp_npcs` gains `is_prop`
  and `size`.
- `battle_tokens(id, scene_id, character_id | temp_npc_id, picture_id, col, row, hidden, bank, height)`:
  one token per owner per scene (`picture_id` is no longer read, see Token pictures); `height` is the Spaces in the air; `bank` is the leftover Movement squares. `col` and `row` are whole squares while the scene's grid is on and may be **fractional** (to a hundredth) while it is off; they are
  clamped back onto the map when the grid changes.
- `battle_marks(id, scene_id, kind 'draw' | 'template', data JSON)` (a template's data has `shape`, `x`, `y`, `size`, `angle`, `color` and its number `n`).
- Sheet JSON gains `movement` (0 to 99, default 5) and `size` (1 to 6, default 1).
- `battle_state(key, value JSON)` (0.2.61): `fight:<scene id>` = the fight of that scene (order, round, whose turn, phase), `targets` =
  everybody's target lists. Written whenever they change and read once at the start (`server/fights.js`).

Added in 0.2.0 (Features from Custom-VTT):
- `characters` gains `token_image_id` (a custom Battle token), `portrait_crop` and `token_crop` (JSON `{ x, y, zoom }` or null, see
  Crop editor); `battle_tokens` gains `excluded` (left out of combat).
- `scene_notes(id, scene_id, position 1-9, kind 'note' | 'card', title, body)`. With a mouse over a note's round button its whole text
  (a Card: its title and second line) shows in a small comic-style speech bubble under it, so it is read without opening it; a touch
  screen has no hover (a tap opens it). The bubble appears centred under its note from the first frame (it fades in and slides down
  4 px; it never starts off to one side).
- `counters(id, character_id, name, pips 2-20, value, gates JSON [{ pip, name, text, secret }])`.
- `event_lanes(id, name, position, visibility 'all' | 'gm')` and `event_notes(id, lane_id, position, text, color, author_role,
  author_character_id, author_name)`.
- `rel_nodes(id, pc_id, character_id | null, name, note, x, y)` (a card; `character_id` null for a made-up person) and
  `rel_edges(id, pc_id, from_id, to_id, label, color, note)`.
- `chat_images(id)`: the images posted in the chat (deleted with their messages and at start).

Added in 0.2.61: the sheet gains `apHeld { n, penalty }` (the AP Stunned and Surprised hold, given back when they end) and `doomTaken` (the
Doomed stacks that have taken their HP); a running Effect may carry `by` (the character who put it on somebody else). A chat message may
carry `masks` (names to change for players), `gmOnly` (the GM's only; also on one block of a card) and the card status `rewound`.

Added in 0.2.6: `body` becomes `{ disabledHands, noTwoHands, damage: { [part]: n }, wounds: [{ id, slot, name, text, part, kind, index,
damage, healed, need, parts, hand }], heal, heldHp }` (`need` = damage x the slot's heal factor; `heal` is for 0.2.7). A wound's
penalties run as an Effect instance `{ id: 'wound-<id>', wound: { id }, ... }` made from the wound on every read. A status group may
carry `part`. New table `wound_defs(slot TEXT PRIMARY KEY, data TEXT)`: the GM's edits of the 80 wound slots (the defaults live in
`shared/wounds.js`). The journal's delta gains `body: { damage, woundsAdded, woundsRemoved, healed, heldHp, heal }`, so Revert and Change
undo part damage and wounds.

Added in 0.2.4: an item gains `equip` (`null` or `{ mode: 'worn' | 'held' | 'none', parts, hands }`), `equipped` (`null` or `{ parts }`),
`armor` (`null` or `{ physical, mental }`, each from -2) and `equipEffects` (`[{ id, trigger: 'constant' | 'attacked' | 'part' }]`). A
running Effect may carry `item: { id, trigger }` (on because that item is equipped). The sheet gains `body: { disabledHands }` (set by
the server only; `body.*` paths of `sheet:set` are GM only). 0.2.4 also stored `body.figure`; 0.2.5 drops it.

Added in 0.2.2: a spell gains `scheme` (a copy of its tree of stones).

Added in 0.2.1: the sheet JSON gains `rest { current }` (Rest Points) and `oxApplied` (the statuses Blood Oxidization put on by itself);
an item gains `spellId` (the Created Spell it is, or null); a spell gains `learned`, `coverage`, `authorId`, `authorName` and
`authorHidden` (`tattoo` is read once and becomes `learned`).
- Server memory only: the Rewind steps (`shared.rewind`) and the last sheet sent per character (`shared.fxSheets`, for animations).

## Real-time events

All client-to-server events use an ack of the form `{ ok: true, ... }` or
`{ ok: false, code, error }`.

- `ping:check`: replies `{ ok: true, echo }`. Connectivity check.
- `lang:set` `{ lang: 'en' | 'ru' }`: the language of this socket; error texts in acks and (for the
  client) chat lines are written in it. Unknown languages are ignored. Errors are `{ ok: false, code, error }`
  with `error` already in that language; chat text lines carry `{ text (English), key, params }`.
- `identity:set` `{ role: 'gm' }` or `{ role: 'player', characterId }`: any socket. Fails with
  code `gone` if the character does not exist or is an NPC.
- `identity:clear`: drops identity and GM rights.
- `roster:get` (GM): `{ roster: { folders, characters } }`.
- `character:create` `{ name, type, folderId? }`, `character:rename` `{ id, name }`,
  `character:move` `{ id, folderId }`, `character:delete` `{ id, confirmName }` (all GM only).
- `folder:create` `{ name, parentId? }`, `folder:rename` `{ id, name }`,
  `folder:move` `{ id, parentId }`, `folder:delete` `{ id }` (all GM only).
- `sheet:get` `{ characterId }` returns `{ character, sheet }`. `sheet:set` `{ characterId, path,
  value }` sets one field (paths such as `stats.dexterity`, `hp.max`, `statuses.bleeding`,
  `resistances.fire`). `sheet:list` `{ characterId, list: 'features'|'items'|'enhancements'|'spellDrafts'|'helpDice'|'attackPresets', action: 'add'|
  'update'|'remove'|'copy'|'use', ... }` (`helpDice` takes `add` `{ sides }` and `remove` `{ index }`; `attackPresets` takes `add` `{ preset }` (a setup already saved is left alone; errors `limit`), `rename` `{ id, name }` and `remove` `{ id }`; items take an optional `weapon`, Enhancements an `enhancement`, drafts a `draft`); `sheet:set` also takes
  `unarmed` and `stones.<sign>`. Allowed for the GM, or for a player on their own PC only.
- Help Dice afterwards: `help:holders` -> `{ holders: [{ characterId, name, dice }] }` (a player: their own character; the GM: every
  character holding dice); `roll:help` `{ messageId, characterId, place }` adds the die at `place` of that character's track to one of
  the last 5 roll messages (`not_found` for an older one), updates the roll message (`chat:updated`), redoes what it decided and posts a
  line; -> `{ total }`.
- `roll:make` `{ characterId, kind: 'attribute'|'save'|'skill', key, mode?, modifier?, help? }` (`help`: places in the character's Help Dice track to spend) rolls on
  the server from the stored sheet and posts to the chat. Same permission as editing.
- `chat:get` returns `{ messages }`; `chat:send` `{ text }`; `chat:clear` (GM only). Need an
  identity.
- `item:transfer` `{ fromId, toId, itemId }` (GM only, immediate). `trade:offer` `{ fromId, toId,
  itemId }` (players only, recipient must be another PC). `trade:respond` `{ offerId, accept }`
  (only the receiving player).
- Error codes: `forbidden`, `bad_name`, `bad_type`, `bad_id`, `bad_value`, `bad_path`,
  `bad_action`, `bad_list`, `bad_roll`, `bad_text`, `bad_transfer`, `npc_only`, `no_uses`, `limit`,
  `not_found`, `cycle`, `not_empty`, `confirm_mismatch`, `gone`, `server_error`.
- Server to clients: `pcs:updated` `[{ id, name, portraitImageId }]` to everyone; `roster:updated`
  `{ folders, characters: [{ id, name, type, folderId, portraitImageId }] }` to the GM room only; `identity:revoked` `{ characterId, name }` to the
  sockets playing a deleted character; `sheet:updated` `{ characterId, sheet }` to the GM and the
  PC's own devices; `chat:message`, `chat:updated` and `chat:cleared` to everyone identified; `trade:offered`
  `{ offerId, fromName, itemName, toId }` to the recipient's devices and `trade:resolved` `{
  offerId, accepted, itemName, fromName, toName }` to both sides.

Scenes and the stage. Owners are `{ characterId }` or `{ tempNpcId }`:
- `identity:set` also accepts `{ role: 'display' }`.
- `library:get` (GM) returns `{ library: { sceneFolders, scenes, tempNpcFolders, tempNpcs } }`;
  `library:updated` pushes it to the GM after any change.
- `stage:get` returns `{ stage: { scene: { id, name, imageId } | null, summons: [{ id, ownerKind,
  ownerId, name, side, pictureId, imageId, scale, hidden }] } }`, hidden summons removed unless the
  caller is the GM. `stage:updated` pushes it: the full stage to the GM room, the filtered stage to
  the `view` room (players and Displays).
- GM only: `scene:create` `{ name, folderId?, data? }`, `scene:rename`, `scene:move`,
  `scene:set_image` `{ id, data }`, `scene:delete`, `scene:activate` `{ id | null }`,
  `scene_folder:*` and `temp_npc_folder:*` (create, rename, move, delete), `temp_npc:*` (create,
  rename, move, delete), `stage:update` `{ id, pictureId?, scale?, hidden?, silhouette? }` (GM and Display; `scale` is saved on the figure's picture, after a `pictureId`
  swap in the same call; `silhouette` is GM only). `stage:summon` also takes `silhouette?` (GM only). Summons in `stage` carry `silhouette`; for the Display and players a
  silhouette's `name` is "???" and its `tarot` is false.
- `picture:list`, `picture:add` `{ owner, name, data }`, `picture:rename`, `picture:delete`: the GM
  for anyone; a player for their own PC only. `pictures:updated` goes to the GM and the owner.
  `picture:copy_portrait` `{ characterId }` adds the character's Portrait as a Picture named "Portrait" (same permission; errors `no_portrait`, `already_there`).
- `portrait:set` `{ characterId, data }` (an image, like `picture:add`) and `portrait:clear` `{ characterId }`: the GM for anyone, a player for their own PC. They
  answer `{ imageId }` for a new Portrait, send `character:updated` `{ character }` to the GM and the character's own devices (the sheet follows), and refresh the roster, the
  picker (`pcs:updated`) and the stage (the combat order).
- `stage:summon` `{ owner, pictureId? }` and `stage:dismiss` `{ id }`: the GM for anyone; a player
  for their own PC only. `stage:move` `{ id, x, y }` or `{ id, reset: true }`: the GM, the Display, or a player for their own PC (x and y between -1 and 2, fractions of the scene picture; the figure comes to the front). Summons in `stage` carry `x`, `y` (null when never dragged), `side` and `slot`.
- Display sockets get no chat, sheets, roster or rolls.
- Error codes added: `no_scene`, `no_picture`, `already_on_stage`, `bad_image`, `image_too_large`, `no_portrait`, `already_there`.

Music:
- `audio:ping` `{ t0 }` (anyone) returns `{ t0, serverMs }` for clock alignment.
- `audio:listen` `{ on }`: GM and Display only; returns `{ state }` and joins or leaves the `audio`
  room. `audio:state` `{ trackId, youtubeId, name, playlistId, durationMs, isPlaying, positionMs,
  anchoredAtMs, anchorId, repeatMode, shuffle, serverMs }` goes to that room on every change.
- From listeners: `audio:track_ended` `{ trackId, anchorId }`, `audio:duration` `{ trackId,
  durationMs }`, `audio:error` `{ trackId, anchorId, code }`. Ignored from sockets that are not
  listening or that carry an old anchor.
- GM only: `audio:play` `{ trackId }`, `audio:pause`, `audio:resume`, `audio:stop`, `audio:seek`
  `{ positionMs }`, `audio:next`, `audio:previous`, `audio:set_mode` `{ repeatMode?, shuffle? }`,
  `audio:lookup_title` `{ url }`, `music:get`, `playlist:create | rename | delete`,
  `track:create` `{ playlistId, url, name? }`, `track:rename | delete`, `track:reorder`
  `{ playlistId, ids }` (the full order). `music:updated` `{ playlists }` goes to the GM room;
  `audio:track_unplayable` `{ trackId, name, code }` tells the GM a track was skipped.
- Error codes added: `not_youtube`.

Battle:
- `stage:get` / `stage:updated` now carry `{ scene, summons, mode, battle }`, where `battle` is
  `{ imageId, aspect, grid: { cell, ox, oy }, showGrid, cols, rows, tokens: [{ id, ownerKind, ownerId, name,
  pictureId, imageId, col, row, size, hidden, prop, bank, targetedBy }], marks, targetId? }`; hidden
  tokens are removed for everyone but the GM. A change to a sheet's `size` re-broadcasts the stage.
- GM only: `battle:mode` `{ mode }`, `scene:set_battle_image` `{ id, data, aspect, fit? }`, `scene:set_fit` `{ id, which: 'scene' | 'battle', fit }` (the
  fit of either picture; `scene:create` and `scene:set_image` also take `fit`; error `bad_value` for an unknown or, for a Battle map, Stretch fit),
  `scene:set_grid` `{ id, cell, ox, oy }`, `battle:add` `{ owner, pictureId? }`, `battle:remove`
  `{ id }` (GM and Display), `battle:update` `{ id, pictureId?, hidden?, height?, heightBy? }` (GM and Display; a player only `height` or `heightBy`, for their own PC; `heightBy` is `1` or `-1` and the server adds it in one statement, kept between 0 and 99, so quick taps on Up and Down never lose a step; Reset sends `height: 0`), `battle:clear_bank` `{ id }`,
  `temp_npc:set_size` `{ id, size }`.
- GM and Display: `scene:show_grid` `{ id, show }` (saved per scene, everybody follows).
- GM and Display (`battle:place`: also a player, for their own PC): `battle:place` `{ id, col, row }` (free drag: whole squares while the scene's grid is on, any numbers on the map, kept to a hundredth, while it is off; otherwise `out_of_bounds`), `mark:add` `{ kind, data }`,
  `mark:remove` `{ id }`, `mark:clear` `{ kind? }` (Clean), `mark:erase` `{ x, y, r }` (the eraser: picture
  fractions and a radius in picture widths; splits the drawings it cuts), `battle:ping` `{ x, y }` (picture fractions) which goes to everyone as
  `battle:pinged`.
- `combat:*`: `combat:start` (GM), `combat:roll` `{ tokenId }` (the GM, or a player for their own PC,
  once), `combat:roll_npcs` (GM), `combat:set_initiative` `{ tokenId, value }` (GM), `combat:begin`
  (GM), `combat:next` `{ tokenId? }` (the GM, or the player whose turn it is; a `tokenId` that is no
  longer the active one is refused as `stale`), `combat:reorder` `{ ids }` (the full order, GM),
  `combat:add` and `combat:remove` `{ tokenId }` (GM), `combat:end` `{ sceneId? }` (GM; a waiting fight's scene, the open one by default). The state arrives in
  `stage.battle.combat` = `{ phase: 'rolling' | 'active', round, activeTokenId, order: [{ tokenId,
  ownerKind, ownerId, name, imageId, kind, initiative }] }` (`null` when there is no combat). A scene in the GM's library carries `fight`
  `{ round, phase }` or null.
  Turn announcements are chat lines from "Combat"; the effects at the start of a turn are an effect card (see Chat log). New error codes: `no_combat`,
  `no_combatants`, `combat_running`, `bad_phase`, `bad_order`, `already_rolled`,
  `already_in_combat`, `stale`.
- Locks: `lock:list` returns `{ locks: [key] }` (anyone); GM only: `lock:toggle` `{ key }` flips one and everyone gets
  `locks:changed` `{ locks }`; the players' sheets are sent again. Keys: `tab:magic`, `tab:stances`, `tab:manifest`,
  `stones`, `combinations`, `fine_tuning`, `tarot`, `manifestations`, `stances:<sign>`, and the hides `hide:spells`, `hide:stances`,
  `hide:manifestations`, `fine_tuning_values`. Stored in the table `arcane_locks`. Error code `locked`. Changing a lock also sends
  the players `chat:replaced` `{ messages }` (their whole chat, blurred as the hides now say). A chat message about a hideable kind
  carries `secret: ['spells' | 'stances' | 'manifestations']` (an effect card also `secretTitle`); a row may carry `keep: true` (the
  hit-or-miss row) or `secret: 'imbalance'` (with an optional `plain` row in its place). The players' copy says `redacted: true`, and
  a block whose rows were cut says `redacted: true` too (`shared/locks.js` `redactMessage`).
- Manifest (GM only unless noted; `characterId` is the character): `tarot:add` `{ card }`, `tarot:update` `{ id, card }`,
  `tarot:remove` `{ id }`, `tarot:select` `{ id }` (the owner may too, unless the Tarot is locked: selects the card, unselects it if it is the
  selected one, and does nothing while another card is selected), `tarot:peek` `{ characterId }` (anyone with an identity; replies
  `{ name, card: { name, description } | null, hidden }`: `hidden` is true when the card is hidden from the asker or the Tarot is locked
  for a non-GM), `tarot:transfer` `{ fromId, toId, id }`,
  `manifestation:add` `{ manifestation }`, `manifestation:update` `{ id, manifestation }`, `manifestation:remove` `{ id }`.
- Stances: `stance:list` returns `{ vibes, stances }` (the GM gets every Stance with its `learned` list; a player only
  those their character knows or has learned, each with `usable`, and no `learned` list). GM only: `stance:save`
  `{ id, stance }` (change; a base Stance is stored on its first change) or `{ sign, parentId, stance }` (add a
  variation), `stance:delete` `{ id }` (a variation and everything hanging from it) and `stance:vibe` `{ sign, vibe }`.
  A Stance is `{ id, sign, parentId, name, description, color, known, learned: [characterId], cost: { ap, damage, statuses, item }, table: [6 rows] }`; a
  row is `{ same: true }` or `{ same: false, effect: { bonus, advantage, range, damage, statuses, dice, unique } }`.
  Every change is followed by `stances:changed` to all clients. Stored in the tables `stances` and `stance_vibes`.
- Effects: `effect:library` returns `{ effects }` (the global ones; `effect:library` is sent again to everyone after every change), GM only
  `effect:save` `{ id?, effect }` and `effect:delete` `{ id }`; `effect:give` `{ characterId, effectId }` (an Effect from the global or the
  character's own library onto a character: the GM on anyone, a player on their own PC; posts a card with Revert) and `effect:remove`
  `{ characterId, id }` (by hand). The character's own library is edited with `sheet:list` `{ list: 'effectDefs', action, id?, effect? }`.
  A weapon, an Enhancement's `effect`, a band's `effect` and `spontaneous:do`'s `effects.effect` `{ id, to }` carry references to Effects; the
  attack has `effectGrants: [{ def, to }]`, `critThreshold` and the damage already changed by the attacker's Effects; tokens in the
  stage carry `statuses: [{ key, stacks }]` and `effects: [{ id, name, icon }]` for their icons, and `tarot: true` when the character has a
  selected Tarot Card (for the gold star; the stage is sent again when they change).
- Basic Actions: `basic:list` returns `{ actions }` (`basic:actions` is sent again after every change), GM only `basic:save` `{ id?, action }` and
  `basic:delete` `{ id }`; `basic:use` `{ characterId, actionId }` (the GM, or the player of the character) does the action at once.
- Improvised Action (the GM, or the player of the character): `spontaneous:do` `{ characterId, ap: 1|2, roll: 'weapon'|'magic'|'stances'|'manifestation', defence, help?, effects: { damage?: { amount, kind }, help?: { sides }, status?: { key, stacks }, temp?: { value }, effect?: { id, to } } }`: replies `{ instant: true }` (Help Die and Temp HP only, given at once) or answers like `attack:roll`. `combat:roll` also takes `help`.
- Spells: `spell:craft` `{ characterId, draftId }` (spends the stones of every Circle, posts a Magic roll for each Circle in order and a chat line, adds the
  spell; errors `illegal`, `not_enough_stones`), `spell:update` `{ characterId, id, patch }` (the owner: name, description,
  icon, effect; the GM also `uses`, `stabilization`, `authorHidden`), `spell:grant` `{ characterId, spell }` (GM only),
  `spell:remove` `{ characterId, id }`. Same permission as editing the sheet.
- Attacks: `attack:roll` `{ characterId, help?, weapon: { kind: 'unarmed' } | { kind: 'item', itemId } | { kind: 'spell', spellId } | { kind: 'manifestation', manifestationId }, stance?, enhancements: [{ id, count }], advantage?, modifier?, confirmRange? }`
  (the GM, or a player for their own PC) works out the attack with `planAttack`, rolls it, posts the roll in the chat,
  applies it and answers `{ attackId, message, card }` (the roll message, and the id of its effect card). When a target is out of the weapon's range and `confirmRange` is not true it
  only answers `{ needsConfirm: { range, targets: [{ name, distance }] } }`. `arcane:enhancements` returns
  `{ enhancements }` (the global ones; `arcane:enhancements` is also broadcast on every change); GM only:
  `arcane:enhancement:save` `{ id?, enhancement }` and `arcane:enhancement:delete` `{ id }`. GM only: `attack:targets` `{ tokenIds, parts?, messageId? }` (name, Defences,
  resistances and HP of each; with `messageId` as they would be without that card), `effects:revert` `{ messageId }`, `effects:edit` `{ messageId }`
  -> `{ menu }` (what the Change window shows: `type: 'attack'` with the whole attack, or `type: 'roll'` with `roll, levels, ap`; changes nothing),
  `effects:preview` `{ messageId, levels }` -> `{ roll }` (the roll with that much Advantage) and `effects:change` `{ messageId, total?, levels?, ap?,
  base?, kind?, statuses?, hits? }` -> `{ messageId }` (the new card). An effect card is the chat message `{ type: 'effects', kind: 'attack' | 'spontaneous' | 'turn' | 'craft',
  title?, blocks: [{ name, rows: [{ key, params }] }], text, status: 'applied' | 'reverted' | 'replaced' | 'rewound', reversible, editable }`;
  parameters of its rows can carry a category: `{ t, c }`, `{ v, c }` or `{ key, params, c }`. A change to a card is sent as
  `chat:updated` (the whole message) to everyone in the chat. New error codes: `already_reverted`, `cannot_revert`, `busy`. The roll posted in the chat carries `roll.against` = `{ label, targets: [{ name,
  value }] }` (the numbers to beat). New error codes: `no_ap`, `no_target`. The rules code is in `shared/damage.js` (used by the server and by the
  card's live preview) and `shared/templates.js` (which tokens are inside an area).
- `battle:move` `{ tokenId, dc, dr, free?, confirmAp? }`: one D-pad step by the GM or the
  player who owns the token; replies with the new position, or asks for confirmation when the step
  needs AP. `battle:target` `{ tokenId | null, only? }`: toggles a token in the caller's own targets (`only`: that
  token alone), or clears them with `null`; `mark:update` `{ id, x?, y?, angle? }` (GM and Display) moves or turns an area. `battle:target_area` `{ characterId,
  markId | null }` adds the characters inside an area, now, to the character's targets (pressing it again refreshes its part, see Targets; `null` only
  forgets what areas added). Area marks in `stage.battle.marks` carry `n` (their number), `selfTokenId`, `includeSelf` and `follow` (see From Token). `settings:force` `{ key, value }` (GM only) is
  relayed to every socket as `setting:forced` `{ key, value }`. Statuses: `status:add` `{ characterId, key, stacks?, duration?, dc? }`
  adds a status by hand (no Save; Repeated needs a Save and a number `dc`) and returns `{ sheet }`. A status that needs a Save
  asks the player with `save:ask` `{ id, characterId, name, kind: 'apply' | 'repeated', apply: { key, stacks, duration }, save, dc,
  source, net, sources, expression, apMax }` (to the PC's devices; `save:pending` with the same data to the GM) and `save:resolved`
  `{ id }` when it is answered; `save:answer` `{ id, ap }` answers (the character's player, or the GM who rolls for them with no
  AP), `save:list` returns the `{ saves }` waiting for me. `status:escape` `{ characterId }` tries to break out of Grappled, `trade:list`
  returns the item offers waiting for me, and `reaction:done` carries `cancelled: true` when the question went away unanswered. The statuses of `effects:change` and of an Improvised Action's
  `effects.status` are `{ key, stacks, duration, dc: 'auto' | number }`.

Added in 0.2.0 (all with the usual ack):
- Scene notes (GM): `scene_note:list` `{ sceneId }`, `scene_note:create` `{ sceneId, kind, title, body }`, `scene_note:update`
  `{ id, kind, title, body }`, `scene_note:delete` `{ id }` (`scene_notes:updated` to the GM), `scene_note:play` `{ id }` sends
  `card:played` `{ title, body }` to the GM and every viewer. `scene:copy` `{ id }` (GM).
- `battle:update` accepts `excluded`. `battle:rewind` (GM) undoes the last step; `stage.battle.rewind` (GM only) lists the steps' labels.
- `progress:get` `{ characterId }` (the GM: every bar; the player: those with points); GM only: `progress:grant` `{ characterId, gains: [{ key,
  points }] }`, `progress:edit` `{ characterId, key, points?, size?, step? }`, `progress:custom_save` `{ characterId, id?, name, description,
  size, points? }`, `progress:custom_delete` `{ characterId, id }`. Sent to the GM and that character's devices: `progress:updated`
  `{ characterId, bars, custom }`, `progress:notice` `{ characterId, character, given, raised, filled }`. A bar's `key` is its place on the
  sheet (`stats.luck`, `experience`), a custom bar's is its id. `ox:bleed` takes `rest: true` (an Elf's Rest Point).
- `battle:fx` (to the GM and viewers): `{ kind: 'attack', from, to: [tokenIds], sources: ['stance' | 'spell' | 'manifestation'] }`,
  `{ kind: 'outcome', tokenId, outcome: 'hit' | 'miss' | 'crit' }`, `{ kind: 'hp', characterId, loss, tempLoss, heal, placed? }`, `{ kind: 'status',
  characterId, key, delta }`, `{ kind: 'save', characterId, passed }`, `{ kind: 'turn', tokenId, name }`, `{ kind: 'doll',
  characterId, hits: [{ part, kind, severity, amount, wound }], states: { [part]: { armored, hurt } } }` (the damage figure; `placed` on
  `hp` is how much of the loss it shows; sent to the GM only while the character is hidden or not in the scene). Tokens carry `down`,
  `portraitCrop` and `tokenCrop`.
- `crop:set` `{ characterId, which: 'portrait' | 'token', crop | null }` (GM or the PC's player).
- `dice:roll` `{ dice: [sides], modifier }` posts a chat message `{ type: 'dice', dice: [{ sides, value }], modifier, total }`;
  `chat:picture` `{ data, text? }` posts `{ type: 'picture', imageId, text }`.
- Counters: `counter:list` `{ characterId }` (secret Gates left out for a player), `counter:create` `{ characterId, name, pips }`,
  `counter:update` `{ id, name?, pips?, gates? }`, `counter:delete` `{ id }` (GM), `counter:step` `{ id, by: 1 | -1 }` (GM or the PC's
  player); `counters:updated` `{ characterId, counters }` to the GM and (without secret Gates) the PC's devices; `counter:secret_gate`
  `{ character, counter, gate }` to the GM.
- Events board: `events:get` -> `{ lanes, notes }` (what I may see); `lane:create` `{ name, visibility }`, `lane:update`, `lane:shift`
  `{ id, by }`, `lane:delete` (GM); `event_note:create` `{ laneId, text, color }`, `event_note:update` `{ id, text?, color? }`,
  `event_note:delete` `{ id }` (author or GM), `event_note:move` `{ id, laneId, index }` (anyone, lanes they see). Any change sends
  `events:changed` to everyone, who ask again.
- Relationships: `rel:get` `{ pcId }` -> `{ cards, arrows }`, `rel:card_add` `{ pcId, characterId? | name, x?, y? }`, `rel:card_update`
  `{ id, name?, note?, x?, y? }`, `rel:card_delete`, `rel:arrow_add` `{ pcId, from, to, label, color, note }`, `rel:arrow_update`,
  `rel:arrow_delete` (the PC's player or the GM); `rel:changed` `{ pcId }` to those two.
- `search` `{ q }` -> `{ results: [{ kind, id, name, characterId?, owner?, library? }] }`.
- Settings gain `accent` (`#rrggbb`).

Added in 0.2.13: table `user_colors(key, color)`; `colors:list` -> `{ colors: { gm, 'pc:<id>': '#rrggbb' } }`, `colors:set { color }` (the
caller's own), broadcast `colors:updated`. A chat author may carry `user` ('gm' or 'pc:<id>'). `battle:target` takes no `characterId` (the
caller's own list) and `only: true` (that token alone); target lists are keyed by user, and a token's `targetedBy` lists those keys in the
order they targeted it.

Added in 0.2.11: `stage_summons.script` (`'regular' | 'human' | 'elven' | 'dwarven'`); `stage:summon` and `stage:update` take
`script` (GM only; `bad_value` for anything else); every stage figure and battle token carries `script`.

Added in 0.2.9: a pending Save (`save:ask`, `save:pending`, `save:list`) can be `kind: 'wound'` with `apply: null` and
`wound: { part, kind, damage, result }`; `save:list` leaves out a Save whose character is gone.

Added in 0.2.8: `sheet:list` items `add` takes `hasUses` (default false, or true when `usesMax` is given); `update` takes `hasUses`
(false: `uses: null` and no on-Use Effects; true: full uses). `use`, `usesMax` and `usesCurrent` are refused (`no_uses`) on an item
with no uses.

Added in 0.2.7: `body:heal` `{ characterId, part, wound?: id | 'plain' }` places 1 point of healing (owner or GM; refused with
`no_heal`, `choose_wound` when the part has two or more wounds and none is named, `nothing_to_heal`); `body:heal_pending`
`{ characterId, name, heal }` is sent to the PC's player (or to the GM for an NPC) when new healing waits.

Added in 0.2.6: `body:aim` `{ characterId }` -> `{ aim: null }` or `{ aim: { tokenId, name, armored: [part], armor } }` (`armor` the
P/M per part, GM only; only with exactly one target that has a body). `attack:roll` takes `calledShot: { part } | null`; an attack
gains `hits: [{ tokenId, part, called }]` and `generic`. `attack:targets` takes `parts: { [tokenId]: part }` and each target gains
`part`, `armor` and `baseDefence` (`defence` includes the armor). `effects:change` takes `hits` (the GM's part and called/generic per
target). `wound:library` -> `{ wounds: { [slot]: def + edited } }` (also broadcast after a change); `wound:save` `{ slot, wound }` and
`wound:reset` `{ slot }` (GM). `effect:remove` refuses a wound's Effect.

Added in 0.2.4: `sheet:list` items actions `equip` `{ id, hand? }` (a one-handed item goes to `hand`, or a free hand; refused with
`slot_taken` when a slot it needs is taken, `not_equippable`, or `hand_unusable`) and `unequip` `{ id }`. Equipping, and changing an
equipped item's `equipEffects`, puts its Effects while equipped on. `attack:roll` refuses a weapon item that is not held.

Added in 0.2.1: `ox:bleed` `{ characterId }` (lets blood); `rest:take` `{ characterId, kind: 'short' | 'long', spend }`;
`spell:learn` `{ characterId, id }`; `spell:update` takes `authorHidden` (GM) instead of `tattoo`. A player's sheet has a hidden
signature emptied, with `authorSelf` saying whether they made it. Players may now use `mark:add`, `mark:update`, `mark:remove`,
`mark:clear`, `mark:erase` and `battle:ping` (ping `by: 'player'`).

HTTP: `GET /api/pcs` returns `[{ id, name, portraitImageId, portraitCrop }]` (PCs only) for the picker. `GET /api/images/:id`
serves an image with a one-year immutable cache header.

### Action Builder (0.2.25, decided)
A full-screen window to put together what a character does, opened by an **Action Builder** button in three places: the Arcane tab's
General tab (beside Improvised Action), the Attack Presets on the full sheet, and the combat card (beside Improvised Action). GM and
players alike.
- **Two parts:** **Actions** (pick exactly one; another tap replaces it) and **Enhancements** (pick any). On a **phone** they are
  collapsible sections, one under the other: Actions open first; picking an Action folds Actions and opens Enhancements. On a
  **computer** (1024 px and wider) they sit side by side, **Actions 2/5 and Enhancements 3/5** of the width, each scrolling on its own.
- **Actions**, in groups in this order: **Weapons** (Unarmed and weapon items; one not held is shown greyed), **Spells** set up as a
  weapon, **Stances** that are **action Stances**, **Manifestations** (with their Turns; the button then says Cast it, and the Enhancements wait for the release). Nothing else (decided).
- **Enhancements**, in groups: **Enhancements** (the default ones, everyone's and the character's own), **Spells** set up as an
  Enhancement, **Stances** that are **attack Stances** (at most one; another tap replaces it). A repeatable Enhancement: the first tap picks it once, then a small **- / +** counter shows on its card. Picking an
  **action Stance** leaves the Enhancements unavailable (it is used on its own).
- **Cards** are tinted by group in the Arcane tab colours: Weapons grey, Spells blue, Stances red, Manifestations yellow, plain
  Enhancements violet. The name is on the left; the **cost** on the right as **icons with numbers**: AP (a cube), HP taken (a heart,
  with the damage type's icon), each status by its own icon with its stacks, item uses (a bag) and Blood Oxidization of a learned spell
  (a drop: its Circles plus the Imbalance's extra). Hovering shows the words. Under the name, **what it does** (0.2.28): a weapon's
  damage, type, Defence, AP, range and extras; an Enhancement's effect ("Damage +1"); a Stance's description. A small chevron folds out
  the **full text** (a description, or a Stance's bands one per line; an Effect a band puts on shows by its name from the library or the
  character's own Effects, as in the Stances tab: before 0.2.43 it showed as "?").
- **The bar at the bottom:** the targets (a fold-out picker, as in the Arcane footer), the **name of the main Action** chosen (0.2.43), the **total cost** as icons, then two labelled
  numbers a little larger (0.2.28): **Attack** (the roll, "d20 +5, 3 AP") and **Damage** (of a regular hit, with the attacker's flat
  damage Effects; in the colour of its damage type and with its icon), **Advantage** - / + and a **modifier**, a **star** that saves it as an **Attack Preset** (filled once saved) and **Attack**
  (or **Use** for an action Stance), which makes it at once with everything Done does (Help Dice, called shot, AP, targets and range
  checks) and closes the builder. Why it cannot be made yet shows under the bar.
- **Presets of an action Stance (decided):** a preset can also hold an action Stance (`weapon: { kind: 'stance', name }`, no
  Enhancements or attack Stance). Its row says "Stance" and its cost, and its button is **Use** (as the Stance's own Use); it cannot be
  loaded into the footer. It is found again by name among the action Stances the character may use.

### Combat card (decided)
A **double-click** (or a quick double tap) on a character's **battle token** or its **row in the combat order** opens a small **combat
card**: the GM opens anyone's, a player only their own character's (the Display none). It is the character's fight at a glance, editable
just as on the full sheet, with smaller icons and short labels: the Portrait and name (with **Full sheet** and Close), **AP** cubes, **HP**
and **Temp HP**, **Rest Points** (with the rest button) and **Blood Oxidization** (with Let blood), **Physical and Mental Defence**,
**Movement**, **Size** and the **Prime** stat, **Help Dice**, the **stats** with their X Defence and a Roll and Save button each, the three
**Combat Masteries** with Roll, **statuses** as small chips (icon, name and stacks; - takes a stack off, x removes it; + Status adds one),
the running **Effects** with how long they last, and **Resistances**, the **Attack Presets** and the **Body**. Skills, items and the rest
of the Arcane tab stay on the full sheet.
- **Attack Presets on the card (0.2.8, decided):** the same list as on the sheet, **Attack only** (with the same prompts: Help Dice, the
  called shot); no loading, renaming or deleting there. Since 0.2.25 the rows are **smaller and two to a row** (four rows show before it
  scrolls), and above them sit two buttons: **Improvised Action** and **Action Builder** (see Action Builder).
- **Reading what things do (0.2.29):** a tap on a status chip (its icon or name, dotted underline) or on a running Effect opens a small
  window with what it does (the status text with its stacks filled in, or the Effect's description and parts) and, for a status, how
  each part of it lasts (stacks, Duration, rounds left, the Repeated Save's DC). The wounds were already readable from the Body.
- **Targets on the card (0.2.13, decided):** under the presets, the usual targeting of the Battle remote (Individual or Area), while the scene is
  in Battle mode.
- **Numbers around "/" (0.2.13):** on every bar (HP, Rest Points, Blood Oxidization, the card's HP) the "/" sits exactly in the middle, the
  current value right-aligned against it and the maximum left-aligned (`Ratio` in `client/src/components/sheet/fields.jsx`).
- **Basic Actions panel (0.2.8, decided):** a violet **Basic Actions** tab on the card's right edge slides a panel out **beside the card**
  on a computer and **over the card** on a phone (with Close). **Tiles (0.2.46, decided):** every Basic Action shows at once, with no
  scrolling, as a small tile (icon, AP, name), three to a row, on a phone and a computer alike; tapping a tile picks it and shows its
  text, **Store** and **Use** in a strip over the bottom of the panel (tapping it again or Close lets it go). On a token
the first tap still opens the token menu; the second tap within 0.4 s opens the card instead.
- **On a phone (0.2.10, decided):** the card fills the screen except for a thin margin (12 px) all round; a tap on that margin closes it.
  On a computer it stays a small window in the middle.
- **Closing by tapping outside** only counts a tap that **starts** on the dark backdrop. (A phone sends a late "click" after the second
  tap of the double tap that opened the card; it used to land on the new backdrop and close the card at once, so a double tap seemed to
  do nothing on phones. Fixed in 0.2.10.)

### Pop-out (decided)
A sheet can be **popped out into a browser window of its own** (since 0.2.14 a real window, sized about 60% x 90% of the screen; before, a
new tab): the `/popout/<id>` page shows **only the character sheet**, whole (Sheet, Arcane and Relations tabs), live and editable, with no
top bar, no chat and no "Back to roster", so it can stay beside the map. Each character has its own window (popping it out again brings
that window back).
- **On the full sheet (0.2.14):** a pop-out button (a box with an arrow leaving it) at the top right of the **Portrait**: a player pops out
  their own PC, the GM **any character**. The pop-out window itself has no such button.
- **On the Scene page:** a desktop player also has it in the tool bar on the left (in Battle mode the last button of the map's tool bar;
  in Scene mode alone in a small bar in the same place).
- A player's pop-out always shows their own PC, whatever the address says.

### Features from Custom-VTT (reviewed with the user, decided; every "Yes" was built in 0.2.0)
The user's other project (`AprilLiar/Custom-VTT`, "Dogfight") was gone through feature by feature (its Panic at the Dojo rules left
out). Each answer is the user's; "No" means it is not wanted. How each one was built is described after the list, in "Built from the
Custom-VTT review".
1. **Players follow the active scene:** No. Nobody is moved (as decided before).
2. **Copy a scene:** Yes, **settings only**: a Copy in the Scenes list makes a new scene with the same pictures (shared, no second upload),
   fits, music, battle map and grid; no figures, tokens or drawings.
3. **Drawing on the Scene picture:** No.
4. **Scene notes (the user's design):** GM only. Up to **9 notes per scene**, numbered 1 to 9 in a row. Each note is a **small round
   numbered button right under the Scene / Battle switch**; pressing it opens the note to read and edit. While there are fewer than 9, the
   next number's place is a round **+** button with a **dotted outline** that creates the next note. That row is the only place to create
   and manage notes.
5. **Cutscene cards:** Yes, as a kind of the notes above: creating a note has a toggle **Note / Card**. A Card works as in Custom-VTT: it is
   played to everyone as a full-screen darkened card (there: 90% black, a big title line and an optional smaller line, fading in, holding
   and fading out).
6. **Hide interface (cinematic mode):** Yes, **per device**: anyone hides the controls over the scene on their own screen and brings them
   back.
7. **Stage display settings per device** (figure height, spacing, name plaques): No.
8. **GM Rewind:** Yes, **5 steps**: an always-there GM button with a count in the combat bar steps the battle back to just before the last
   applied attack, move or Next turn (HP, AP, statuses, positions and whose turn all return); its tooltip names what the next step undoes.
   What exactly goes back: see GM Rewind in what was built.
9. **Board animations:** Yes: **damage and healing numbers** (a red number and a hit flash, the Temp HP part blue; a green heal number),
   **statuses gained or lost** (the icon pops with + or -), **token movement slides**. Also **new attack animations** for an attack that
   uses a **Stance**, a **Spell** and/or a **Manifestation**; **very important:** they must be built so that any two of them, or all
   three at once, combine neatly into **one coherent animation**, never overlapping. More were added later (see Board animations).
10. **Map tiles (hazards palette):** No.
11. **Several tokens of one NPC:** No.
12. **Fight setup:** **Leave out of combat** only: a GM switch per token (Token Settings); such a token is not enrolled by Start combat and
    has no initiative. Infinite HP: No.
13. **Battle Cleanup:** No.
14. **Board margin:** Yes, **2 squares**: the grid runs on 2 squares past every edge of the battle map through a darker ring, and tokens may
    stand there.
15. **Interrupts:** No.
16. **Contests (opposed checks tool):** No. **Overturned in 0.2.47:** contested Basic Actions are automated (see Basic Actions).
17. **GM Tools button:** Yes, a round floating GM-only button gathering the GM's tools, **only on the Scene page** (Scene and Battle
    modes), not on the Arcane tab or character sheets.
18. **Patch note on the picker:** Yes, **in English and Russian**: the version and one sentence on what the latest update changed,
    rewritten on every push to main.
19. **NPCs assigned to a player:** No.
20. **Events board:** Yes, as in Custom-VTT: a new Events page for everyone with sticky notes in lanes; the GM makes the lanes, each
    **Everyone** or **GM only**; notes up to 280 characters, five colours, an author; the author or the GM edits or deletes; anyone drags
    notes within and between the lanes they can see.
21. **Relationships board:** Yes, as in Custom-VTT: private to each PC's player and the GM; NPC cards from the roster or invented people,
    joined by named, coloured, directional arrows, with notes.
22. **Counters (clocks):** Yes, **with Gates**: named clocks of 2 to 20 pips on a sheet with + and -; the GM marks one pip as a Gate with a
    name and text, optionally secret from the player; reaching a non-secret Gate posts a chat line.
23. **Chat:** **pictures and GIFs** in messages, and a **Dice Tray** (d4 to d20 buttons and a modifier; the server rolls and posts it).
    The GM posting as an NPC: No.
24. **Primary colour:** Yes, **per device**: a colour picker in Settings for the app's accent colour (violet by default).
25. **Crop editor:** Yes for the **Portrait** (what the round thumbnails show: roster, picker, combat order) and for the **default token**
    (adjusting the automatic head-and-shoulders cut). Not for custom tokens.
26. **Crash screen:** Yes: a page that breaks shows "Something went wrong" with a Reload button instead of a blank screen.
27. **Search:** Yes, **for everyone**: one box in the top bar finds by name characters, items, spells, Stances, Effects, Tarot cards and
    scenes, and opens them; players find only what they may see.

### Built from the Custom-VTT review
- **Crash screen:** an error boundary (`CrashScreen.jsx`) round the whole app shows "Something went wrong." with a Reload button.
- **Patch note:** the picker shows the version and one sentence (`client/src/lib/patchNotes.js`, English key with its Russian row). Every
  push to main bumps the patch number in both `package.json` files and their lockfiles and rewrites the sentence
  (`server/test/patchNotes.test.js` checks the versions match).
- **Scene notes and Cards:** (a mouse over a note shows its whole text in a speech bubble under it, see the data model) GM only, up to 9
  per scene, the same 9 in Scene and Battle mode. A row of small round numbered buttons sits
  under the Scene / Battle switch (notes outlined, Cards amber); a dotted + adds the next. A note's dialog has a **Note / Card** toggle: a
  Note is a text; a Card has a **title** and an optional **second line**, and **Show to everyone** (saves, then plays it). A played Card
  covers every screen (GM, players, Display) with a 90% black layer, the title big and the second line smaller, fading in, holding and
  fading out over **5 seconds**. Deleting a note (with a confirm step) moves the later ones down a number.
- **Copy a scene:** Copy in a scene's row makes "<name> (copy)" with the same pictures, fits, music, battle map and grid (no figures,
  tokens, drawings or notes).
- **Hide interface:** an eye button at the bottom left of the Scene page hides every control over the scene on this device only (the
  `ui-chrome` elements; remembered per device) and brings them back.
- **Leave out of combat:** a Token Settings switch (GM); such a token is skipped by Start combat, has no initiative and cannot be added to
  the order.
- **Board margin:** the grid runs 2 squares past every edge of the battle map through a darker ring; tokens may stand and be dropped there
  (`shared/board.js` `MAP_MARGIN`).
- **GM Rewind:** a "Rewind (n)" button next to Next turn (and in the GM Tools panel) steps the battle back, up to **5 steps**, to just
  before the last applied attack, token move or Next turn: positions, marks, HP, AP, statuses and whose turn all return. Its tooltip names
  what the next step undoes ("Undo: Attack by Ada"). The steps are kept in server memory and cleared when combat ends or the scene changes;
  a rewind is not animated.
  - **The moves one character makes in a row are one step (0.2.61, decided).**
  - **Only the state of the fight goes back (decided):** HP, Temp HP, AP, Rest Points, statuses, Effects, the body and its wounds, uses,
    what is equipped, Help Dice, the stored action, positions, drawings and areas, and whose turn it is. What was typed on a sheet since,
    and new items, spells and features, stay.
  - **The chat follows:** the cards of what was undone are marked **Rewound** and lose their buttons; a card reverted since is as it was.
    Saves and contests asked since disappear, and those answered since are asked again.
- **GM Tools button:** a round "GM" button at the bottom left of the Scene page (Scene and Battle modes, GM only) opens a small panel of
  the GM's tools (Rewind in Battle mode, and Grant points in both, see Progress).
- **Board animations** (`server/fx.js` sends `battle:fx` to the GM and every viewer; `BattleFx.jsx` draws them over the map, the same speed
  for everyone):
  - **Attacks** are one combined animation whatever they use: the attacker charges for 0.6 s with one layer per source, each in its own
    place so they never cover each other (a **Stance**: a red dashed sigil on the ground under the token; a **Spell**: a violet rune ring
    turning round it; a **Manifestation**: a golden halo behind it), then one streak per target flies out, braided from the colours of the
    sources (white for a plain attack), and a burst of the same colours lands at 0.85 s.
  - Everything that happens to a target of that attack waits for the impact: **damage** (a red flash and the damage figure below; the
    Temp HP part a blue number), **healing** (a green number), **statuses** gained or lost (the icon pops up with + or -, side by side), **Miss** ("MISS" sweeps
    past) and **Critical** ("CRITICAL" and a gold burst).
  - **Damage figure (0.2.51, decided):** a character who **loses HP** (an attack, Burning, Bleeding, a cost, a backlash, HP typed by hand)
    shows their body for **about 3 seconds beside their token** (Battle mode) or **beside their figure on the stage** (Scene mode), on the
    side with room; about 3.5 squares tall. It shows the body as it was before the hit: a **gold outline** on armored parts, **red** on
    hurt ones. The hit then lands on **the part it landed on**, each damage type with its own effect (a plain red one when there is no
    type), and the **number bursts out of that part**; the token flashes but has no second number.
    - The effect grows with the **severity** (Regular, Heavy, Brutal, Critical). A loss that is not an attack looks like a Regular hit (a
      spell's backlash like a Heavy one, as it counts as one). An **opened wound cracks the part**; a Save failed after the figure
      has left does not bring it back (0.2.52, decided).
    - It starts when the attack's strike lands. Each character has their own figure; another hit while it shows lands on the same one,
      which then stays longer.
    - **Everyone sees everything**, also an NPC's armored and hurt parts, but no numbers other than the damage. Hidden characters show it
      to the GM only. HP lost with a lowered maximum is on no body part, and a loss fully taken by Temp HP is none: no figure, only the
      token's number.
    - **Animations:** Off shows no figure and keeps the red number on the token; Subtle is calmer (no shaking, smaller effects);
      Theatrical is full. Phones of players have no scene view, so it does not show there.
    - `server/fx.js` `dollFx` works the hits out from comparing two sheets; `lib/damageDoll.js` draws them on a canvas (loaded after the
      page is quiet), `DamageDolls.jsx` places them (`lib/dollPlace.js`).
  - **Saves:** a blue shield ring (passed) or red cracks (failed). **Turn start:** a gold ring round the token and its name across the top.
  - **Movement:** a moved token slides to its square (0.3 s). **Down:** a character at 0 HP or less (with a maximum above 0) is greyed,
    sinks a little and carries a red cross.
  - HP and status animations come from comparing each sheet sent with the one sent before (a sheet not yet sent since the server started
    is remembered just before its first change).
  - **Walking (0.2.41):** a token that goes more than one square at once (a drag, the GM placing it) walks there square by square along
    the straight line, 110 ms a square (160 ms with Theatrical), at most 1.5 s; one square still glides. The one who dragged it sees it
    where it was dropped.
  - **Turn order (0.2.41):** when the turn passes, a gold glow sweeps over the new active entry (twice, slower, with Theatrical), it
    scrolls into view, and entries that change place (reordered, added, removed) slide there. **Target markers** also breathe softly.
  - **The Animations setting (0.2.41, decided):** **Off** turns off only decorative motion: the charge, streaks, bursts, flash, the turn
    ring and glow, sliding and walking tokens and moving markers. What carries information stays, standing still and fading: the damage
    and healing numbers, status icons with + or -, MISS and CRITICAL, the Save shield or cracks and the turn banner. **Theatrical** adds
    dark red **ink** splashing out of a hit and gold **sparkles** rising from a heal, and a longer attack (the charge 1.35 s, the impact
    at 1.3 s instead of 0.85 s).
- **Crop editor** (`shared/crop.js`, `Crop.jsx`): a **Crop** button over the Portrait (with the round thumbnail it sets) and one in the
  Token section (for the default token only, not a custom token) open a round frame: drag the picture to move it, the slider or the
  mouse wheel to zoom (0.5x to 5x), Reset for the automatic cut. A crop is `{ x, y, zoom }` relative to the automatic square (the
  Portrait: the top square of the picture; the token: the head-and-shoulders square of the visible character) and is kept per character;
  a new Portrait starts from the automatic cut again. The Portrait crop is used wherever the round Portrait is shown (roster, picker,
  combat order, Relationships cards).
- **Interface rules (0.2.53, from the layout pass):**
  - A sign on a button (+, -, x, arrows, the help "i") is **drawn** (`Glyph.jsx`), never typed: a typed one sits where its font puts it.
  - Names wrap to a second line rather than being cut where they sit beside buttons (statuses, Effects, skills, targets, turn order).
  - An Enhancement's Roman numeral stands before its name (in the corner it lay over the buttons).
  - On a phone, the options of the Draw, Area and Erase tools take the place of the turn order while they are open; the zoom buttons
    stand left of Chat; the combat card shows attributes by their first three letters.
  - **Number boxes (0.2.58, decided):** every one can be emptied and typed anew. While what is in it is not a valid number the box has a red
    ring and Save stays disabled; a box that saves by itself puts its last number back when it is left (`NumInput`, `NumField` in
    `sheet/fields.jsx`).
  - Layouts are checked in both languages: Russian words are longer. The map's tool bar is wider in Russian (`--tools-w` in index.css).
- **Accent colour:** Settings has an **Accent colour** row (per device; the GM can Apply to everyone): eight presets and Other (any colour).
  The interface's violet shades are CSS variables; a chosen colour replaces them all, keeping each shade's lightness and taking the
  colour's hue (and its strength: a greyish colour gives greyish shades).
- **Dice Tray** (chat): a dice button beside the message box opens a tray of d4, d6, d8, d10, d12 and d20; each tap adds a die (up to 20,
  counts shown on the buttons), - and + set a modifier (-99 to 99), **Roll** has the server roll them and post one card ("2d6 + d20 + 2",
  the total big, every die under it; a die at its highest green, at 1 red). Dice are
  gathered before rolling, not rolled one tap at a time.
- **Pictures and GIFs in the chat:** a picture button beside the message box sends a PNG, JPEG, WebP (resized like character art) or a
  **GIF** (sent as it is, so it keeps moving; at most **8 MB**), with what is typed in the box as its caption. A tap
  opens it full size. GIFs are accepted only in the chat. The chat lives in memory, so its pictures are deleted when their message leaves
  the log (trimmed or cleared) and all of them when the server starts.
- **Counters** (a section on the sheet): named clocks of 2 to 20 pips with - and +. The **GM** adds, edits and deletes them (at most 12 per
  character); the GM and the PC's player move them one pip at a time. In a counter's editor the GM adds **Gates**: a pip, a name, an
  optional text and **Secret from the player**. Gates are drawn as gold-ringed pips (a secret one dashed, and only for the GM). When a
  counter fills up to a Gate's pip, a chat line says "<character> reached <Gate> on <counter>: <text>"; a secret Gate is told only to the
  GM, as a notice. A counter may have several Gates (one per pip); a player does not see the section while the
  character has no counters.
- **Events board:** an **Events** page in the top bar for everyone (on a phone the player's top bar shows Sheet and Events; the top bar's
  links scroll sideways when they do not fit). The GM adds lanes (a name and **Everyone** or **GM only**), renames them, moves them left
  and right, and deletes them with their notes. Anyone adds a note to a lane they can see (up to **280 characters**, five colours:
  yellow, pink, blue, green, violet), shown with its author. A tap opens a note: its author or the GM changes or deletes it, anyone else
  only reads it. Anyone drags any note they can see, within a lane or into another lane they can see (by mouse or finger; a press that
  moves less than 6 pixels is a tap). At most 12 lanes and 400 notes.
- **Relationships board:** a **Relations** tab on a PC's sheet (beside Sheet and Arcane), seen only by that PC's player and the GM. The
  PC's own card is always there (in the middle at first, and the board opens on it). **Add a card** puts on a made-up person (a name) or a
  character of the roster; cards are dragged around a 1600 x 1000 board and a tap opens a card's notes. **Connect**, then two taps (from,
  then to), makes an arrow with a name, one of six colours (green, red, amber, blue, violet, grey) and a note; a tap on an arrow's name
  opens it. Two arrows between the same cards in opposite directions are drawn side by side. A **player** can add
  PCs and made-up people only, and NPCs of the roster are added by the **GM** (so a player's list never shows NPCs they may not know).
- **Search:** a magnifier button in the top bar (everyone) opens a box; from two letters, the server finds by name: characters, items,
  spells, Tarot cards and Effects (running ones and each character's own library), Stances, the global Effects and scenes. The GM finds
  everything; a player finds only their own character and what is on its sheet (the Arcane locks and hidden Tarot cards left out) and the
  Stances they know. A tap (or Enter for the first) opens it: a character's sheet; an item or a running Effect on the sheet, scrolled to
  and flashed; a spell or a Tarot card on the sheet's Arcane tab (Magic or Manifest); a Stance or a global Effect on the Arcane tab; a
  scene opens the Scenes list on the Scene page. Up to 30 results, names starting with the text first.

## History

What was built, in order. All of it is live; unit tests are in `server/test/`, end-to-end tests in `e2e/`.

| Step | What |
|---|---|
| Platform | Server, client, database, Render, CI. |
| Identity and roster | The picker, GM, PCs and NPCs, folders. |
| Character sheet and chat | The sheet, server-side rolls, the chat log, items and trading. |
| Scenes and music | Pictures, the stage, the Display Screen, the YouTube player. |
| Battle | The map and grid, tokens, the phone's D-pad, targets, drawings and areas, the combat tracker. |
| Attacks and Arcane | Attacks, General, Magic, Stances, Manifest, Locks. |
| Settings and Russian | Languages and `LOCALIZATION.md`. |
| 0.2.0 | The features taken from Custom-VTT. |
| 0.2.4 to 0.2.9 | Body, equipment, armor, called shots, wounds and healing. |
| 0.2.10 to 0.2.36 | Phone and layout passes, Fine Tuning balance, action Stances, the Action Builder, Help Dice afterwards, the Grimoire look. |
| 0.2.37 to 0.2.49 | Automated statuses, reactions, stored actions, animations, contests, a faster first load. |
| 0.2.50 to 0.2.60 | Stone Balancing, the damage figure, the interface pass, Races and Progress, token names, damage type icons, actions applied at once with Revert and Change, reading a token. |
| 0.2.61 | A sweep of the whole system: AP only in fights, fights that wait with their scene and survive a restart, distance from the nearest squares, "Someone unseen", Escape from a grapple, Rewind of the fight only, faster actions, and 18 fixes. |
| 0.2.62 | The skills Concealment and Emotional Stability; negative Mastery in skills. |
| 0.2.63 | Manifestations cast in Turns and released; the Automatic Critical Hit; Saves against a status and Immunity to it; the line, rules and swapping of Fine Tuning; the zodiac wheel on phones and its red opposites. |
| 0.2.64 | Fine Tuning and Stone Balancing are optional when crafting a spell. |
| 0.2.65 | Manifestations as stained-glass windows; a Zodiac sign of its own for every character, on the sheet and the wheel of Stances. |

Not built, by decision: sound effects, a phone app, backups or export of characters. At 0 HP nothing happens on its own (the GM decides),
and the GM has no "play as" choice (they open any sheet instead).

## Open questions

Nothing is open at the moment. New questions are asked one batch at a time, and the answers move into the sections above.

Decided on 25 Dec 2026: Exposed comes from a natural 1 on **attacks only**; temporary NPCs keep Defence 10; PCs and NPCs share one folder
tree and only an empty folder can be deleted; Human, Dwarf and Other do nothing; Tarot Cards stay text only; the Elven and Dwarven scripts
stay as they are; the built-in names that are still English in Russian ("Power Attack", "Dodge") stay English.

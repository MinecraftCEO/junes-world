# PROJECT_STATE: Dungeon Starter 3D

Letzte Aktualisierung: 06.12.2026 (Schritt 12: **Talente wirklich wirksam** -
Punkte verdienen, im Charakterbogen ausgeben, echte Werte im Kampf; Schritt 13:
**144 eigene Icons + eigener Cast-Look pro Faehigkeit** - jeder der 144 Skills
hat seinen eigenen SVG-Strich (aus Rechenwerten, keine Bilddatei), seine eigene
Form/Farbe und eine von acht Signature-Zutaten im 3D-Bild; Schritt 14: **Dungeons
sehen wie Dungeons aus** - eigenes Grab-Mobiliar aus reiner Geometrie, Banner in
jedem Raum, deutlich weniger Fass-Lager, dazu Blut, Moos, Spinnweben und Ketten;
Schritt 15: **Waffe je Klasse + vier Skelett-Monster** - der Held haelt je nach
Klasse Bogen, Schwert und Schild, Stab, Dolch; die Gegner sind echte KayKit-
Skelette (Minion, Rogue, Warrior, Mage) mit Waffe und Lauf-Animation; Schritt 16:
**Kampf-Animationen** - echte Schlag-Animationen (1H/2H/Dual-Wield/Bogen/Magie)
fuer Held und Monster, Skelette fallen mit `Skeletons_Death` um).

**Abgeschlossen:** `ABILITY_LOOKS.md` Kapitel 11, Schritte A-D sind umgesetzt
(144 Icons, Look-Daten pro Faehigkeit, neue Bewegungen in `effects.ts`,
Fingerabdruck-Check in `check-dungeon.mjs` + 144er-Cast in `check-effects.mjs`).

## [ZIEL]
Frischer, sauber aufgebauter 3D-Dungeon-Crawler im Browser (Dungeon-Hunter-Stil).
Technik: Vite + TypeScript strict + three.js (GLTFLoader, SkeletonUtils).
Mobile-first im Querformat, funktioniert genauso am PC.
Alle Spieltexte/IDs/Kommentare ENGLISCH, Erklärungen an den Nutzer DEUTSCH.

## [STATUS]
FERTIG: Schritt 1 (Raum, Held, Kamera, HUD), Schritt 2 (Floor mit Puffer- und
Endraum, Kampf, Tore, Portale), Schritt 3 (prozedurale Raum-Generierung +
Etagenkarte mit echtem Grundriss), Schritt 4 (**Räume ca. 10x Fläche**), Schritt 5
(**Auto-Fight** mit Strafe), Schritt 6 (**visuelle Effekte**, englische Namen,
Auto-Fight marschiert von Raum zu Raum), Schritt 7 (**A*-Pfadfindung**, ISO-Kamera
näher/zoombar, 3D-Kamera folgt der Laufrichtung, große AUTO-/CHARACTER-Buttons,
Fels-Ecken statt grauer Blöcke), Schritt 8 (**Titelmenü + echte
Charaktererstellung**: 8 Rassen, 8 Klassen, 24 Talentbäume, 100 Speicherplätze,
Rassenboni wirken im Kampf), Schritt 9 (**Schritt-für-Schritt-Erstellung**
wie in WotLK: Geschlecht -> Rasse -> Klasse -> Spezialisierung -> Name, dazu
**24 Skill-Kits** mit je 6 eigenen Buttons = **144 Fähigkeiten**), Schritt 10
(**echte, unterschiedliche Cast-Effekte**: 9 Effekt-Formen + 22 Farben, jede
Fähigkeit spielt ihre eigene Form - kein Einheitsring mehr), Schritt 11
(**weiche Partikel-Optik**: Glow-, Rauch- und Stern-Texturen werden beim Start aus
Reihen von Rechenwerten gebacken und als Sprites über die Formen gelegt),
Schritt 12 (**Talente wirklich wirksam**: jede Tür, die aufgeht, zahlt 1
Talentpunkt, der Boss 3; Punkte werden im Charakterbogen (P) per `+` auf einen
der 14 Talente des Baums gesetzt, Rang = Maximalpunkte, und die Boni wirken
sofort auf Leben, Schaden, Crit, Heilung, Tempowert und Rüstung) und Schritt 13
(**144 eigene Icons + eigener Cast-Look pro Fähigkeit**: 144 eigene SVG-Striche
aus Rechenwerten, 8 Signature-Zutaten im 3D-Bild, kein einziger doppelter
Fingerabdruck) und Schritt 14 (**Dungeon-Deko statt Lagerhalle**: Sarkophag,
Säulenstumpf, Feuerschale, Knochen und Käfig aus Geometrie, Banner in jedem Raum,
weniger Fass-Lager, Blut/Moos/Spinnweben/Ketten als Atmosphäre) und Schritt 15
(**Waffe je Klasse + Monster-Vielfalt**: 13 KayKit-Waffen in den `handslot`-Bones,
8 Klassen-Loadouts, vier Skelett-Arten mit Waffe und Animation) und Schritt 16
(**Kampf-Animationen**: jeder Cast spielt einen echten Schwung, Monster schlagen
zu und fallen mit `Skeletons_Death` um). Geprüft mit
`npm run typecheck` (0 Fehler), `npm run build` (grün) und `npm run check`
(14 Kollision + 19 Kamera + 135 Dungeon + 11 Effekt + 20 Menü = **199 Checks**,
0 FAIL). Zusätzlich headless gegen das echte three.js:
alle **144 Kit-Fähigkeiten** einzeln gezündet (jede baut mindestens 3 Objekte und
räumt sich wieder ab), 9 Effekt-Formen, 128 Sprite-Texturen, Pool-Wiederverwendung.

### Talente wirksam (Schritt 12)
- **`src/core/talents.ts` (rein, neu)**: `TALENT_RULES` liest den englischen
  Effekt-Text eines Talents ("+Haste", "-Cooldown on hex skills", "Debuffs reduce
  enemy defense/armor further") und macht daraus einen echten Bonus pro Punkt
  (`talentBonuses`, `talentBonusLabel`, z. B. "Crit Damage +4 %"). Die Reihenfolge
  der Regeln ist Teil der Bedeutung (attack speed vor crit, damage reduction vor
  armor, "damage" fängt den Rest). Kein Talent bleibt ohne Bonus (Fallback).
- **Punkte**: `TALENT_POINTS_PER_GATE` 1 pro geöffnetem Tor, `TALENT_POINTS_PER_BOSS`
  3; `talentPointsForClear(boss)`.
- **Rang = Maximalpunkte** (`talentMaxPoints`) - Rank 5 = 5 Punkte, Rank 2 = 2,
  Ultima = 1; ein ganzer Baum ist **47 Punkte** (`talentTreePoints`).
- **`spendTalentPoint` / `sanitizeAllocation` / `allocationPoints`**: Punkt
  setzen, gespeicherte Verteilung prüfen (unbekannte IDs, Brüche, Negative und
  alles über dem Rang fliegen raus).
- **`allocationBonuses(tree, allocation)`** summiert die Verteilung zu
  `RaceBonus`-Zeilen; **`statsWithBonuses(raceId, extra)`** (stats.ts) rechnet sie
  mit genau derselben Formel wie Rassenboni. `statsForRace` ruft nur noch
  `statsWithBonuses(id)` - keine zweite Prozent-Lesart im Projekt.
- **Speicherstand**: `CharacterSave` hat jetzt `talentPoints` (unverbraucht) und
  `talents` (Punkte pro Talent-ID); `SAVE_VERSION` 2, alte Saves werden tolerant
  gelesen (0 Punkte). Helfer: `awardTalentPoints`, `withTalents`, `replaceSave`.
- **Verdrahtung**: `dungeonRun.ts` meldet über `host.onRoomCleared(boss)` jedes
  geöffnete Tor; `main.ts` vergibt die Punkte über `menu.awardTalentPoints`,
  setzt `hud.setTalentPoints` (goldener Chip oben links, tippbar -> Charakterbogen)
  und rechnet die Werte live neu (`refreshStats` mit
  `run.setStats(stats, { keepHealth: true })` = kein Gratis-Heil, gleicher
  Lebensanteil, Cooldowns laufen weiter).
- **Charakterbogen (P)**: Baum des Charakters offen mit `x / max`, Bonus pro
  Punkt und `+`-Knopf (gesperrt ohne Punkt / bei vollem Rang); die zwei anderen
  Bäume bleiben als Vorschau lesbar. Die Werte-Zeile zeigt Rasse **plus**
  ausgegebene Talente, Speicherkarten zeigen offene Punkte.

### 144 eigene Icons & Cast-Looks (Schritt 13, aus ABILITY_LOOKS.md)
- **`src/core/skillIcons.ts` (rein, neu)**: `ICONS` = **144 eigene SVG-Pfade**,
  alle aus Rechenwerten gebaut (Linien, Bögen, Kreise, Sterne, Kranz- und
  Fächer-Schleifen) - keine Bilddatei, kein Base64, keine fremde Grafik.
  Helfer: `ln`, `pl`, `pg`, `ci`, `ar`, `st`, `dot`, `sp`, `rays`, `dots`,
  `around`, `claws`, `blade`, `sickle`, `flash`, `bloom`.
- **`kits.ts`**: jeder Seed trägt jetzt `icon` (eigener Pfad), `fx` (Form),
  `color` (Farbe aus der Palette `TINT`, 42 Töne) und `extra` (Zutat). Die alte
  Icon-Tabelle `SKILL_ICONS` und die `LOOK`-Zuordnung "Icon bestimmt den Look"
  sind weg. Nur zwei Spielregeln bleiben: `dash > 0` -> Form `dash`, Slot 6 -> `nova`.
- **`skills.ts`**: neuer Typ `CastExtra` = `wreath` (Kranz), `chain`
  (Ziel -> Ziel), `inward` (Sog zum Helden), `wall` (Rauchwand), `crawl` (kriecht
  am Boden), `echo` (schwache zweite Kopie), `turn` (stehendes Sigill dreht sich),
  `stay` (bleibt stehen, verblasst am Ende) plus `CAST_EXTRAS`;
  `SkillDefinition.extra` ist optional.
- **`effects.ts`**: `cast()` ruft nach der Form `applyExtra(cast)` auf - ein
  einziger Einstiegspunkt für alle acht Zutaten. Neue Animationen `turn`,
  `still`, `sink`; neuer Slot-Wert `squash` (Stern als Splitter); Helfer
  `spawnSplinter`, `spawnUprightRing`, `spawnHoldRing`, `setSlotScale`.
  Die Pools bleiben unverändert (201 Objekte).
- **Prüfungen**: `check-dungeon.mjs` (127) beweist 144 **verschiedene** Pfade,
  reine Pfad-Daten (kein Markup), **keinen doppelten Fingerabdruck**
  (Form|Farbe|Zutat), sechs verschiedene Form+Farb-Paare pro Kit, alle acht
  Zutaten in Benutzung und dass jeder reine Heil-Skill `heal`/`shield` spielt.
  `check-effects.mjs` (11) zündet **alle 144 Fähigkeiten** gegen echtes three.js,
  prüft mindestens 3 Objekte pro Cast und dass jeder Cast wieder verschwindet.

### Dungeon-Deko statt Lagerhalle (Schritt 14)
- **`src/game3d/dungeonProps.ts` (neu)**: fünf Möbel werden **aus reiner
  Geometrie geschmiedet** - `sarcophagus` (Steinsarg, 1.32 Kacheln lang),
  `pillarBroken` (Säulenstumpf mit Bruchkante), `brazier` (Feuerschale mit
  glühenden Kohlen), `bonePile` (Knochen + zwei Schädel) und `cage` (Eisenkäfig,
  2.1 hoch). Helfer: `forge(parts)` stanzt Boxen/Zylinder/Kugeln/Tori mit
  Matrix in eine lokale Einheit, `template()` merged sie zu **einem** Mesh mit
  **einem** Material (`mergeGeometries`). Kein Bild, keine Base64-Daten, kein
  neues Asset - gleiches Prinzip wie das Türblatt in `room.ts`.
- **`roomLayout.ts`**: neuer Typ `AssetDecorKind` (aus Dateien) + `ForgedDecorKind`
  (aus Geometrie) = `DecorKind`. Neue Platzierung: **wandnahe** Kacheln
  (`stoneSideOf`) bekommen 1-2 Feuerschalen und 1-6 Grab-Möbel (Sarkophag nur,
  wenn die Nachbarkachel an der Wand frei ist - er ist 1.32 Kacheln lang), die
  Ausrichtung folgt der Wand (`yawAlongWall`). Fässer/Kisten sind jetzt Beiwerk:
  ein Cluster pro ~260 Fläche statt pro 110. Banner in **jedem** Raum
  (`wallLength / 55`, 1-4), nie neben einer Tür, Fackeln mit kleinerem Abstand.
- **`decor.ts`**: neue `METRICS` für die fünf Möbel, Feuerschalen bekommen ihr
  eigenes warmes Punktlicht (`BRAZIER_LIGHT_*`), und `buildRoomDecor` hängt die
  Atmosphäre mit an die Deko-Gruppe; `DecorBuild.dispose()` räumt die
  Instanz-Puffer beim Raumwechsel auf (`dungeonRun.ts`).
- **`src/game3d/atmosphere.ts` (neu)**: Blutlachen, Moos (wandnah), Spinnweben
  (Viertel-Fächer aus dünnen Bändern, in jeder Deckenecke) und hängende Ketten
  (Torus-Glieder) - je ein `InstancedMesh`, also vier Draw Calls. Seed ist der
  Bauplan selbst (`blueprintSeed`), damit ein Raum immer gleich aussieht.
- **Licht**: Sonne 2.7 -> 2.3 und Himmelslicht 1.25 -> 0.95, damit die
  Fackel- und Feuerschalen-Kreise auf dem kalten Stein wirklich wirken.
- **Prüfungen**: `check-dungeon.mjs` hat zwei neue Checks (129 statt 127):
  „the crypt furniture really spawns" (alle fünf Möbel tauchen in echten Räumen
  auf) und „every room hangs at least one banner" (40/40 Räume).

### Waffe je Klasse & Monster-Vielfalt (Schritt 15)
- **`src/core/gear.ts` (rein, neu)**: `WeaponId` = 13 Waffen, `CLASS_WEAPONS`
  (8 Klassen -> 1-2 Waffen mit Hand), `MONSTER_WEAPONS` (minion/rogue/warrior/
  mage/boss), `classWeapons`, `monsterWeapons`, `MONSTER_KINDS`,
  `MONSTER_ROOM_KINDS`. Ohne three.js, also pruefbar.
- **`src/game3d/weapons.ts` (neu)**: `loadWeaponModels()` laedt alle 13
  KayKit-Waffen einmal pro Sitzung (`Cache` von three teilt die Dateien),
  `WEAPON_GRIPS` haelt den Griff pro Waffe, `attachWeapon`/`equipWeapons` haengen
  das Modell in den Bone `handslot.r` / `handslot.l`. Der Winkel ist **gemessen,
  nicht geraten**: die Socket-Achsen im Rig zeigen X -> -X, Y -> +Z und Z -> +Y
  der Welt, deshalb stehen Klingen mit `rotation.x = +90°` aufrecht, Schild und
  Pfeil zeigen mit `-90°` nach vorn, der Bogen (Laengsachse Z) braucht 0°.
- **`src/game3d/player.ts`**: `setWeapon(holds)` tauscht die Waffen beim
  Charakterwechsel (alter Griff raus, neuer rein, kein Doppel); die Waffe haengt
  im skalierten Modell und erbt damit die Groesse automatisch.
- **`src/game3d/warden.ts` (umgebaut)**: vier Skelett-Arten aus dem
  KayKit-Skeletons-Pack mit `MONSTER_SPECS` (Hoehe, Tint, Lebensbalken-Breite,
  Leben/Schaden/Tempo-Faktor), echte Idle-/Lauf-Animation ueber `AnimationMixer`
  (dieselben `Rig_Medium`-Clips wie der Held - die Skelette haben exakt dieselben
  23 Bones), Waffe in der Hand, Art deterministisch aus der Spawn-Position.
  Boss = Skeleton_Warrior, 2.2 hoch, glutrot, Zweihaender, 4.6x Leben.
- **Assets neu im Projekt**: `public/assets/kaykit/weapons/` (13 Waffen + 5
  Texturen + Lizenz) und `public/assets/kaykit/units/Skeleton_*.glb` (4 Modelle
  + Lizenz). Beides sind freie KayKit-Packs (Adventurers 2.0, Skeletons 1.1).
- **Pruefungen**: 4 neue Checks in `check-dungeon.mjs` (133 statt 129) - jede
  Klasse traegt 1-2 bekannte Waffen, keine zwei Klassen denselben Loadout, jedes
  Monster eine gueltige Waffe, vier Arten pro Raum (Boss ausgenommen). Zusaetzlich
  headless gegen die echten Socket-Achsen geprueft: Klinge zeigt nach oben,
  Schild nach vorn, Bogen steht aufrecht.
- **Fallstrick (behoben)**: three.js entfernt beim Laden die reservierten
  Zeichen aus glTF-Knotennamen - `handslot.r` heisst im Speicher `handslotr`
  (Original bleibt in `userData.name`). `findHandSocket` in `weapons.ts`
  vergleicht deshalb beide Schreibweisen normalisiert; vorher lief
  `getObjectByName('handslot.r')` ins Leere und alle Waffen blieben unsichtbar.
  Headless bewiesen: geparstes Knight-/Skelett-GLB liefert die Sockets
  `handslotr` / `handslotl`, Klinge (0, 1, 0) = senkrecht nach oben.

### Kampf-Animationen (Schritt 16)
- **`src/game3d/combatClips.ts` (neu)**: laedt die drei KayKit-Kampfdateien
  (`Rig_Medium_CombatMelee`, `_CombatRanged`, `_Special`) einmal pro Sitzung in
  eine `Map` (Clip-Name -> `AnimationClip`). Tabellen:
  `ATTACK_CLIPS` (pro `AttackStyle` vier bzw. drei Clips) und
  `DEATH_CLIPS` (`Skeletons_Death`); `pickAttackClip` / `pickDeathClip` waehlen
  zufaellig, fallen aber auf jeden vorhandenen Namen zurueck.
- **`src/core/gear.ts`**: `AttackStyle` (`oneHanded`/`twoHanded`/`dualWield`/
  `bow`/`magic`/`unarmed`) und `attackStyleFor(holds)` - die Waffe bestimmt die
  Animation (Bogen > Magie > Zweihand > Einhand, zwei Dolche = Dual-Wield).
- **`player.ts`**: `playAttack(style?)`, `attackLock` (der Schwung besitzt den
  Koerper ~80 % der Clip-Laenge, danach blendet Idle/Laufen wieder ein),
  Clip-Speed 1,25; die Clips werden im Hintergrund geladen, damit der Start
  nicht wartet. `main.ts` ruft es bei **jedem** Cast (`showCastEffect`) auf -
  Heil- und Schildzauber mit `'magic'`, alles andere mit der Waffen-Familie.
- **`warden.ts`**: `MonsterSpec.attack` pro Art (Minion `unarmed`, Rogue
  `dualWield`, Warrior `oneHanded`, Mage `magic`, Boss `twoHanded`); der Schlag
  startet genau in dem Frame, in dem der Schaden faellt. Treffer-Lunge auf 0,09
  reduziert (die Animation wirft den Koerper selbst vor). Tod: `Skeletons_Death`
  einmal abspielen (`clampWhenFinished`), danach kurz absinken und ausblenden -
  die alte Schrumpf-Animation ist ersetzt.
- **Assets**: `Rig_Medium_CombatMelee.glb` (976 KB), `_CombatRanged.glb` (991 KB),
  `_Special.glb` (903 KB) + Lizenz in `public/assets/kaykit/units/`.
- **Pruefungen**: 2 neue Checks (135 statt 133) - jede Klasse bekommt die
  Animations-Familie ihrer Waffen (`wayfarer` = bow, `beastcaller` = twoHanded
  usw.), jedes Monster schwingt, was es traegt. Headless geprueft: alle **18
  referenzierten Clip-Namen** existieren in den drei Dateien (55 Clips im Pack).


- Raum-Größe kommt jetzt aus dem Bauplan (siehe Schritt 3), Wandring 1 Kachel
  dick (`TILE_SIZE` 1, `WALL_THICKNESS` 1.02 = Kachel + 2 cm Overlap,
  Höhe 2.9), Ecken geschlossen.
- Boden/Wände als InstancedMesh, KayKit `floor_tile_small(_broken_A)`.
- Zwei Kamera-Ansichten: **ISO** (fest, Abstand `base * (Raumgroesse / 30)`,
  also 9..90 Welteinheiten - deutlich näher als früher - und per Rad/Pinch/+-
  zoombar 0.55..1.7) und **3D** (WoW-Blick, frei drehbar, Zoom 0.55..12,
  unsichtbare Decke bei 2.70, dunkler Deckel nur im 3D-Blick, Kamera dreht
  hinter den Helden wenn er läuft).
- Sonne, Schattenkasten und Nebel werden pro Raum neu eingestellt
  (`stage.setRoomExtent(tiles, center)` -> `fitLighting`): Schattenbox
  `Raum/2 + 6`, Nebel erst weit hinten, Kamera-Far-Ebene 400.
- Bewegung kamerarelativ im 3D-Blick, Kreis-vs-Kachel-Kollision mit Sliding.
- HUD: Joystick, DH5-Skill-Cluster, Chips, Lebensbalken, Banner, Minimap.

### Prozedurale Räume (Schritt 3 + 4)
- `src/core/roomLayout.ts` (rein) baut aus einem Seed einen `RoomBlueprint`:
  - Größe: innen `ROOM_SCALE` 3.16 x (10..18 x 8..14) = **32..57 x 25..44**
    Kacheln (Start 44..54 x 32..38, Boss 50..63 x 38..44), Grid = innen +
    Wandring. Damit ist die Bodenfläche ~10x so groß wie im ersten Prototyp.
  - Formen: `hall`, `pillars` (2..5 Steinsäulen 3x3..5x5 = Wandkacheln im
    Raum), `cross` (zwei Ecken weg), `lshape` (eine Ecke weg), `arena` (4 Ecken
    als 3..6 Kacheln breite Treppe).
  - Nord-/Südtür an zufälliger Wandposition (2 Kacheln breit, nah an der Mitte).
  - Deko: 4..8 Fackeln je nach Wandlänge (jede = 1 Punktlicht, deshalb gedeckelt),
    Banner an der Nordwand von Start/Boss, 2..18 Prop-Ecken (nach Bodenfläche,
    ca. 1 pro 110 Kacheln), optional 1..2 Truhen+Münzen, 1..4 Geröll.
  - Plätze: `spawn`, `center`, `bossSpot`, `portalSpots`, `wardenSpots` (bis 10,
    Mindestabstand 5, mind. 6.5 vom Spawn).
  - Validierung: Flutfüllung ab Eintritt - alle Bodenkacheln erreichbar, Türen
    erreichbar; danach mit allen festen Props erneut geprüft (Boss, Portale,
    Wächter-Plätze, Nordtür). Kippt ein Layout, kommt der nächste Seed, zur Not
    eine schlichte Halle. Gleicher Seed = gleicher Raum.
- `src/game3d/room.ts` baut den Bauplan: Boden/Wände als InstancedMesh (jede
  Stein-Kachel - auch Säulen und weggeschnittene Ecken), Türrahmen je Tür,
  Türblatt nur bei `locked`, warmes Licht hinter der Nordtür, Deckel + Boden-
  platte, `openNorthDoor()`, `update(dt)`, `dispose()` (nur Instanz-Puffer).
- `src/game3d/decor.ts` setzt die Prop-Liste um (`METRICS` = Höhe/Standhöhe/
  Licht pro Modell); feste Props werden `TILE_PROP`. Die Atmosphäre (Blut, Moos,
  Spinnweben, Ketten) hängt mit in der Deko-Gruppe.
- Geometrien/Materialien sind Modul-Konstanten (max. Raumgröße), damit
  Raumwechsel keinen GPU-Speicher füllen.

### Pfadfindung & Kamera (Schritt 7)
- `src/core/pathfinding.ts` (**rein**, A*, 8 Richtungen):
  - walkbar ist nur `TILE_FLOOR` - Stein, geschlossene Türen **und Props**
    (Fässer, Kisten, Truhen) blockieren,
  - Diagonalschritte nur, wenn beide Nachbarkacheln frei sind (kein Ecken-Kneifen),
  - die fertige Kachelkette wird per Sichtlinie geglättet (`lineFree` mit
    Körperradius) - kein Zickzack mehr,
  - `findPath`, `lineFree`, `createPathTracker`, `needsRepath`, `repath`,
    `stepPath`, `advancePath`; Ziel am Rand wird über die nächste freie Kachel
    gesucht.
- Auto-Fight nutzt das jetzt: `repath` mit Radius `PLAYER_RADIUS + 0.18` (0.5),
  neuer Pfad alle 0.6 s / wenn das Ziel weiterzieht, Wegpunkte mit 0.2
  Toleranz abgelaufen. Bleibt ein Wegpunkt aus, läuft der Held gerade weiter -
  stecken bleiben ist damit vorbei.
- **ISO-Kamera näher dran**: Abstand `base * (Raumgroesse / 30)` (vorher /16),
  also z. B. 34 statt 64 Einheiten bei einer 65er Halle. Zusätzlich zoombar
  (`ISO_MIN_ZOOM` 0.55 .. `ISO_MAX_ZOOM` 1.7): Mausrad, Pinch und `+` / `-`
  wirken jetzt in **beiden** Ansichten (`stage.zoomStep`).
- **3D-Kamera folgt der Laufrichtung**: `stage.followYaw(heroYaw + PI, dt)` dreht
  die Kamera hinter den Helden (Rate 2.2/s, Totzone 0.28 rad); eine manuelle
  Drehung (Drag/Q/E) hat 1.6 s Vorrang (`MANUAL_ORBIT_HOLD`).
- **Buttons**: `AUTO FIGHT` und `CHARACTER` sind jetzt echte Buttons (38 px hoch,
  Icon + Label) unter den Chips; ersterer wird rot und zeigt `AUTO FIGHT: ON`.
- **Fels-Ecken**: In großen Räumen wurden weggeschnittene Ecken (cross/lshape/
  arena) komplett mit 2,9 m hohen Wandkacheln gefüllt - das war der graue
  Steinblock im Bild. Jetzt trägt nur der Rand eine volle Wand, das Innere wird
  eine dunkle, 0.55 hohe Felsstufe (`LEDGE_HEIGHT`); Säulen bleiben voll hoch,
  weil sie nicht am Außenring hängen (`markOuterStone`).

### Auto-Fight (Schritt 5 + 6)
- Schalter im HUD (`AUTO` unten unter den Chips) und Taste **F**.
- AN: Der Run drückt die Skills selbst (`pickAutoFightSkill` in
  `src/core/autoFight.ts`) und läuft zusätzlich zum nächsten Wächter
  (`run.nearestWarden()`), solange der Spieler nicht selbst steuert (Stick/Tasten
  haben immer Vorrang).
- **Ist der Raum leer, läuft er weiter** (`run.autoFightExit()`): durch die offene
  Nordtür in den nächsten Raum (`z = 0.35`, mitten in der Türzone) oder in das
  aktive Portal der Bosshalle. Damit spielt Auto-Fight vom Startraum bis zur
  nächsten Etage durch, ohne dass man etwas drücken muss.
- **Strafe (bewusst)**: ausgeteilter Schaden x0.5, eingehender Schaden x2.0
  (`AUTO_FIGHT_DAMAGE_FACTOR` / `AUTO_FIGHT_INCOMING_FACTOR`); Auto-Fight wirkt
  auf alle eigenen Treffer, auch auf manuell gedrückte Skills.
- Heil-Skill wird automatisch zuerst benutzt, wenn die LP unter 55 % fallen.
- HUD zeigt den Zustand: Button glüht rot, ganzes Bild bekommt einen roten Rand
  (`body.auto-fight`, pulsierend) + Banner beim Ein-/Ausschalten; im 3D-Bild
  pulsiert zusätzlich ein roter Ring unter dem Helden.

### Visuelle Effekte pro Fähigkeit (Schritt 10 + 11, ersetzt die Ringe aus Schritt 6)
- **Daten statt Einheitslook**: jede Fähigkeit trägt jetzt
  - `fx: SkillFx` (Form) - `slash`, `shot`, `slam`, `beam`, `heal`, `shield`,
    `dash`, `hex`, `nova`,
  - `fxColor: number` (Farbe, z.B. `0xffd7a0` = warmes Stahl, `0x8fe4ff` = Frost).
  Beides steht in `src/core/skills.ts` (`SkillDefinition`, `SKILL_FX`).
- `src/core/kits.ts` - `LOOK`/`TINT` (Stand Schritt 11, durch Schritt 13 ersetzt):
  **24 Icons -> 24 Looks** (Klinge/Klaue/Wind = Sichel, Pfeil/Bolzen/Drain =
  Bolzen, Stomp/Slam/Falle/Feuer = Schockwelle, Rune/Frost/Kette/Heilig/Sonne/
  Gesang = Strahl, Schild = Blase, Heilung = Lichtsaeule, Schatten/Pest/Verfall/
  Geist = Rauch). Regeln darueber: `dash > 0 -> dash`, Ultima-Slot -> `nova`,
  reiner Heil-Skill -> `heal`. Ergebnis war: 9 von 9 Formen und 22 Farben ueber
  die 144 Skills - **seit Schritt 13 traegt jeder Skill seinen Look selbst**.
- `src/game3d/fxTextures.ts` - **neu**: `fxTextures()` backt drei 64x64-Texturen
  aus Rechenwerten in `Uint8Array` -> `DataTexture` (weiß + Alpha-Maske, damit der
  Effekt-Code sie pro Skill einfärbt): `glow` (weicher Lichtfleck), `smoke`
  (wolkiger Rauch) und `star` (Kern + vier Strahlen). Kein Bild, kein Base64,
  keine Lizenz - und derselbe Code läuft im Headless-Check.
- `src/game3d/effects.ts` - `createEffects(scene)`, weiter ohne Assets, gepoolt:
  26 flache Ringe, 10 Sicheln, 20 Kugeln (Blase/Nova-Schale), 16 Strahlen,
  **128 Sprites** (72 Glow, 40 Rauch, 16 Stern) + Aura = **201 Objekte**, alle
  unsichtbar wenn nichts passiert. Eine Slot-Animation ist eine von sechs:
  `grow` (Ring wächst), `travel` (Bogenflug), `rise` (steigt + wackelt),
  `sweep` (Sichel dreht durch), `ray` (Strahl einmal ausgerichtet, dann dünner),
  `pop` (Blase/Nova/Stern).
- Die neun Looks: **slash** Sichel(n) vor dem Helden + Luftglühen + Stern auf dem
  Wächter, **shot** ein Glow-Bolzen pro Ziel + Aufglühen am Einschlag, **slam**
  Schockring + Stern + aufsteigende Rauchwolken, **beam** Strahl je Ziel +
  Landeglühen + Glühen in der Hand, **heal** 7 Lichtpunkte steigen auf, **shield**
  Kugel-Blase + großer Glow + Ring + 4 Lichtpunkte, **dash** Afterimage-Ringe +
  Lichtspur entlang der Strecke, **hex** dunkler Rauch mit Wobble, **nova**
  Kugel-Schale + Stern + 2 Ringe + 9 Lichtspeichen + Strahlen auf die letzten
  6 Ziele.
- API: `cast({ fx, color, x, z, facing, size, targets })`,
  `ring(color, x, z, size)` (Tor öffnet sich), `spark(x, z, killed)`,
  `update(dt, hero, autoFight)`, `dispose()`. `FX_COLORS` hält die
  Nicht-Skill-Farben (Tor, Aura, Treffer, Kill, Staub).
- **Verdrahtung** (`dungeonRun.ts` -> `main.ts`): `DungeonHost.showCastEffect`
  bekommt Heldenposition, Blickrichtung, Reichweite als Größe und die
  **Positionen der getroffenen Wächter** (daraus fliegen Bolzen/Strahlen).
  Heilung legt zusätzlich eine grüne Lichtsäule über den Cast (außer der Skill
  ist selbst `heal`), ein Dash schickt 5 Spurpunkte für die Afterimages.
  Auto-Fight feuert dieselben Casts, nur mit halbem Schaden.
- Geprüft: `tools/check-effects.mjs` (9 Checks) baut alle 9 Looks headless
  gegen echtes three.js, prüft die 128 Sprites samt gebackener Textur, lässt 4 s
  laufen (nichts bleibt hängen), prüft Pool-Wiederverwendung und `dispose`.
  Der Effekt-Bundle laeuft mit `--external:three`, damit Check und Effekt
  dieselbe three-Instanz benutzen.

### Charaktererstellung, Spezialisierung & Skill-Kits (Schritt 8 + 9)
- **Ablauf (WotLK-Stil, eine Entscheidung pro Schritt)**: Spiel startet ->
  Titelmenue (`Create New Game` / `Load Game`) -> **Step 1 Gender** ->
  **Step 2 Race** -> **Step 3 Class** -> **Step 4 Specialization** ->
  **Step 5 Name & Save** -> Charakterliste (`Enter Dungeon`) -> Welt.
  Jeder Schritt hat `Back` / `Next`, oben laeuft `Step x of 5 - <Titel>` mit
  fuenf Punkten mit.
- `src/core/character.ts` (rein) - **neue** Daten, Namen englisch:
  - **8 Rassen** (`RaceId`): otherworlder, dragonkin, high_elf, dark_elf, dwarf,
    lichborn, golemkin, starforged - je zwei **echte** Boni mit Prozentwert
    (`RaceBonus { stat, amount, unit }`), lesbar über `statBonusLabel` /
    `raceBonusLabel` ("Max Health +12 %, Crit Damage +20 %").
  - **8 Klassen** (`ClassId`): wayfarer, spellsword, ironclad, dawnpriest,
    beastcaller, spellbinder, sunweaver, hexweaver - je Rolle + Beschreibung.
  - **24 Talentbaeume** (3 pro Klasse) mit `Rank 5` (5 Talente), `Rank 3` (5),
    `Rank 2` (3) und `Rank 1 (Ultimate)` = **336 Talente** (1:1 die Liste des
    Nutzers). Helfer: `rankLabel`, `treeTalents`, `defaultTreeId`,
    `findRace/findClass/findTree`, `identityLabel`, `specializationLabel`,
    `genderLabel`, `GENDERS`, `CharacterIdentity` (mit `treeId`).
- `src/core/kits.ts` (rein) - **neu**: die Skill-Kits. **24 Kits** (8 Klassen x
  3 Baeume) mit je **6 Buttons = 144 Skills**. Slot-Layout: 1..3 Klasse, 4..5
  Baum, 6 Ultimate (dessen Name = Ultimate des Baums). Namen kommen aus den
  Talenten, Icons sind **eigene SVG-Striche** (`SKILL_ICONS`, kein Blizzard-Artwork
  aus Copyright-Gruenden). API: `TREE_KITS`, `findKit`, `loadoutFor` (Fallback:
  `STARTER_SKILLS`), `allKitSkills`.
- `src/core/stats.ts` (rein) - macht aus den Rassenboni die Kampfwerte.
  `CharacterStats { maxHealth, moveSpeed, critChance, critMultiplier,
  damageMultiplier, healMultiplier, cooldownSpeed, damageTakenMultiplier }`,
  `BASE_STATS` (100 LP, 5 % Crit, 1.5x Crit, alles 1.0), `statsForRace`,
  `rollDamage` (Crit), `healAmount`, `mitigate` (Ruestung: 150/(150+Armor) plus
  Damage Reduction), `effectiveCooldown`, `statsSummary` (Sheet-Zeilen).
  Werte: Max Health +10/+12 %, Movement +8 %, Crit Chance +6/+8 %, Crit Damage
  +20 %, Healing/Spell Power +10 %, Haste +8 %, CDR +8 %, Adaptability +5 %,
  DoT/Drain +10 % (laeuft vorerst auf Skill-Schaden, weil es noch keine DoTs
  gibt - im Code so kommentiert), Armor 12/16, Damage Reduction 6 %.
- `src/core/saves.ts` (rein) - `MAX_SLOTS` 100, `CharacterSave`
  (id, slot, name, gender, raceId, classId, **treeId**, createdAt, updatedAt),
  `normalizeName` (2..18 Zeichen), `isNameValid`, `nextFreeSlot`,
  `createCharacterSave`, `validateSave` (alte Saves ohne `treeId` bekommen den
  ersten Baum ihrer Klasse), `parseSaves`/`serializeSaves` (Version 1, kaputte
  Eintraege und doppelte Slots werden verworfen).
- `src/core/saveStorage.ts` - localStorage (`dungeonstarter.saves.v1`), alle
  Zugriffe in try/catch (privater Modus -> leere Liste statt Absturz).
- `src/ui/mainMenu.ts` - Titel, 5-Schritt-Assistent, Liste, Charakter-Sheet:
  Rassen-Karten mit Boni + Wertevorschau, Klassen-Karten mit Rolle, im
  Spezialisierungs-Schritt die 3 Baeume mit **kompletter Rang-Liste** und die
  **6 Buttons als Vorschau** (`skillChips`), Namensfeld, Speichern in den
  naechsten freien Slot, Charakterliste mit `Enter Dungeon` / `Delete`
  (Rueckfrage) inkl. Spezialisierung, `x / 100 Slots belegt`.
- **Verdrahtung**: `main.ts` startet pausiert (`activeSave === null` oder Menue
  offen), `applyCharacter` setzt `player.setSpeedMultiplier`,
  `hud.setCooldownScale`, **`hud.setSkills(loadout)`**, `hud.setTitle`,
  `run.setStats(stats)`, **`run.setLoadout(loadout)`**; `dungeonRun.ts` rechnet
  mit `maxHealth`, `rollDamage`, `healAmount`, `mitigate`, `effectiveCooldown`
  und feuert das Loadout des Charakters (auch Auto-Fight waehlt daraus). Taste
  **P** / Button **CHARACTER** oeffnet das Charakter-Sheet (Rasse, Werte,
  Spezialisierung, 6 Buttons, Talentbaeume), ESC/P schliesst es.
- **Noch offen**: die Talente selbst sind Daten + Anzeige (keine Punkteverteilung,
  keine Kampfwirkung), jeder Baum hat aber bereits seine 6 Buttons; Modell bleibt
  der Ritter fuer alle Rassen/Geschlechter.

### Der Floor
- **Floor-Plan** (`src/core/dungeon.ts`, rein): 1 Startraum + 10..25 Puffer-
  räume + 1 Endraum aus Seed (Biom + Floor) -> derselbe Floor hat immer dieselben
  Räume und dieselbe Wächter-Anzahl. 25 Floors pro Biom, 16 Biome.
- Wächter pro Pufferraum: 3 -> 8 (je tiefer, desto mehr).
- **Tor-Regel (WoW-Prinzip)**: Nordtür eines Pufferraums ist verriegelt
  (`TILE_DOOR`, rotes Siegel). Erst wenn alle Wächter liegen, sinkt das Türblatt
  und die Kacheln werden begehbar. HUD: `Gate: 3 wardens left` -> `Gate open`.
- **Endraum**: Boss (gleiches Modell, ~4.6x Leben, 1.25x Größe, langsamer);
  sein Tod aktiviert das grüne Portal zur nächsten Etage.
- **Startraum**: Portal zur vorherigen Etage (auf Floor 1 gesperrt) + Stadt-
  Portal (dunkel, Hinweis "town is not built yet"), Nordtür offen.
- **Raumwechsel**: immer nur ein Raum in der Szene. Beim Durchlaufen der Nord-
  oder Südtür 220 ms Schwarzblende, Raum neu bauen, `stage.setGrid` /
  `stage.setRoomExtent` / `player.setGrid` springen mit, dann 260 ms zurück.
  Türen sind Kanten-Trigger (`insideNorth`/`insideSouth`), damit ein frischer
  Spawn nicht sofort zurückläuft; Spawn liegt garantiert außerhalb der Zone.
- **Geclearte Räume** bleiben offen (`cleared`), **besuchte** Räume bleiben grün
  (`visited`) - beides pro Floor, wird beim Etagenwechsel geleert.
- **Kampf**: Wächter schlafen bis 11, laufen gerade auf den Helden zu
  (Wand-Sliding, 2.7 Einheiten/s), schlagen alle 1.4 s für 5 Schaden. Held:
  100 LP, 5.6 Einheiten/s (große Hallen), Treffer-Vignette, Tod -> Startraum des
  Floors, volle LP, 2 s unverwundbar.
- **Skills** (`src/core/skills.ts` steuert HUD *und* Kampf):
  1 Strike 20/2.6/1 Ziel/0.9 s, 2 Cleave 15/3.1/4 Ziele/4 s,
  3 Guard heilt 26/9 s, 4 Focus 34/3.6/1 Ziel/6 s,
  5 Swift Step Sprint 3.4/5 s, 6 Ultimate 55/4.4/12 Ziele/14 s.
  Echte Abkühlzeit: `run.castSkill` gibt `false` zurück, dann rüttelt der Button
  nur. Tor öffnen heilt 15 LP.
- **Etagenkarte** (`src/ui/minimap.ts` + `createFloorLayout` in roomLayout.ts):
  jeder Raum wird Kachel für Kachel aus seinem Bauplan gezeichnet (echte
  Silhouette inkl. Säulen/abgeschnittener Ecken), darunter die Gänge von Tür zu
  Tür (in einer Spalte ein gerader Schacht, an der Spaltenwende durch den leeren
  Streifen). **besucht = zart grün**, **unbesucht = zart gelb**, aktueller Raum
  heller mit weißem Rahmen + Spieler-Pfeil (3D: Sichtkegel), Türen grün (offen)
  bzw. orange (verriegelt), Start-/Bossraum mit Punkt markiert. Groß per Tap/`M`
  in hoher Auflösung. Neu gemalt nur bei Raum-/Etagenwechsel oder wenn ein Tor
  aufgeht.
- Fallback überall: fehlt ein Modell, erscheint ein farbiger Platzhalter.

## [DATEIEN]
- `index.html` - Canvas, HUD-Root, Boot- und Rotate-Overlay.
- `src/main.ts` - Einstieg, Input-Verdrahtung, Vollbild-Sync, Frame-Loop.
- `src/style.css` - mobile-first HUD (Chips, Lebensbalken, Banner, Fade, Vignette).
- `src/core/grid.ts` - Kachelgitter, Kreis-Kollision, `moveWithSliding`,
  `isStone`, `wallRunsAlongX`, `TILE_PROP`. **Rein.**
- `src/core/input.ts` - Tasten-/Stick-Mapping, `rotateMoveVector`. **Rein.**
- `src/core/skills.ts` - `STARTER_SKILLS`: Schaden, Reichweite, Ziele, Cooldown,
  Heilung, Sprint **und der Cast-Look** (`fx` + `fxColor`, Liste `SKILL_FX`) sowie
  `CastExtra` / `CAST_EXTRAS` (die acht Signature-Zutaten). **Rein.**
- `src/core/autoFight.ts` - `autoFightDamage`, `autoFightIncoming`
  (Faktoren 0.5 / 2.0), `rankAutoFightSkills`, `pickAutoFightSkill`
  (Heilung zuerst unter 55 % LP). **Rein.**
- `src/core/pathfinding.ts` - A* auf dem Kachelgitter: `findPath`, `lineFree`,
  `PathTracker` (`createPathTracker`, `needsRepath`, `repath`, `stepPath`,
  `advancePath`). **Rein.**
- `src/core/character.ts` - `RACES` (8, je 2 echte Boni), `CLASSES` (8 x 3
  Talentbäume, 336 Talente), `STAT_LABELS`, `GENDERS`, `rankLabel`,
  `treeTalents`, `defaultTreeId`, `raceBonusLabel`, `identityLabel`,
  `specializationLabel`, `findRace/findClass/findTree`. **Rein.**
- `src/core/kits.ts` - `TREE_KITS` (24 Kits x 6 Buttons = 144 Skills), jeder Seed
  mit `icon` (eigener Pfad aus `skillIcons.ts`), `fx`, `color`, `extra`;
  `findKit`, `loadoutFor`, `allKitSkills`, `TINT` (42 Cast-Farben). **Rein.**
- `src/core/skillIcons.ts` - **neu**: `ICONS` = 144 eigene SVG-Pfade (aus
  Rechenwerten; `ln`, `pl`, `pg`, `ci`, `ar`, `st`, `dot`, `sp`, `rays`, `dots`,
  `around`, `claws`, `blade`, `sickle`, `flash`, `bloom`). **Rein.**
- `src/core/talents.ts` - **neu**: `TALENT_RULES` (Effekt-Text -> Bonus),
  `talentBonuses`, `talentBonusLabel`, `talentMaxPoints`, `talentTreePoints`,
  `sanitizeAllocation`, `allocationPoints`, `allocationBonuses`,
  `spendTalentPoint`, `talentProgressLabel`, `talentPointsForClear`
  (1 pro Tor / 3 pro Boss), `TALENT_POINTS_PER_GATE/BOSS`. **Rein.**
- `ABILITY_LOOKS.md` - Konzept + Umbauplan (Kapitel 11), **inzwischen umgesetzt**
  (Schritte A-D, siehe Schritt 13 oben): Icon-Silhouette, Cast-Ablauf und
  Signature-Detail je Faehigkeit, 12 Zutaten N1-N12, Fingerabdruck-Matrix.
- `src/core/stats.ts` - `CharacterStats`, `BASE_STATS`, `statsForRace`,
  **`statsWithBonuses(raceId, extra)`** (Rasse + Talente in einer Formel),
  `rollDamage` (Crit), `healAmount`, `mitigate` (Rüstung), `effectiveCooldown`,
  `statsSummary`. **Rein.**
- `src/core/saves.ts` - `MAX_SLOTS` 100, `CharacterSave` (mit `treeId`,
  `talentPoints`, `talents`), `createCharacterSave`, `nextFreeSlot`,
  `awardTalentPoints`, `withTalents`, `replaceSave`, `validateSave` (Migration
  alter Saves, `SAVE_VERSION` 2), `parseSaves`, `serializeSaves`,
  `normalizeName`. **Rein.**
- `src/core/saveStorage.ts` - localStorage lesen/schreiben (try/catch).
- `src/core/combat.ts` - LP, Waechter-Werte, `wardenHealth`, `selectTargets`,
  `clampHealth`. **Rein.**
- `src/core/dungeon.ts` - `createFloorPlan`, `nextFloor`, `previousFloor`,
  `wardenCountFor`, `createRng`, `floorSeed`. **Rein.**
- `src/core/roomLayout.ts` - `createRoomBlueprint(seed, kind)` (Formen, Tueren,
  Deko, Plaetze, Validierung), `isFloorCell`, `FACING_DIRECTION`,
  `createFloorLayout(blueprints)` (Etagenplan: Raeume tuer-an-tuer + Gang-Polylinien),
  `ROOM_SCALE` 3.16, `MAX_ROOM_COLS/ROWS` 72/52, `DOOR_WIDTH`. **Rein.**
- `src/core/trigger.ts` - `northDoorZone`, `southDoorZone`, `insideDoorZone`,
  `spawnInsideAnyDoorZone`, `DOORWAY_HALF_WIDTH` 1.2, `DOORWAY_DEPTH` 0.75.
  **Rein.**
- `src/core/fullscreen.ts` - Auto-Vollbild.
- `src/core/gear.ts` - **neu, rein**: `WeaponId` (13 Waffen), `CLASS_WEAPONS`
  (Klasse -> Waffe + Hand), `MONSTER_WEAPONS` (`minion`/`rogue`/`warrior`/`mage`/
  `boss`), `classWeapons`, `monsterWeapons`, `MONSTER_KINDS`,
  `MONSTER_ROOM_KINDS`.
- `src/game3d/weapons.ts` - **neu**: `WEAPON_ASSET_PATHS` (13 KayKit-Waffen),
  `WEAPON_GRIPS` (Socket-Winkel pro Waffe), `loadWeaponModels()` (einmal pro
  Sitzung), `attachWeapon`/`equipWeapons`/`unequipWeapons` - haengt das Modell in
  `handslot.l` / `handslot.r` des Rigs, `findHandSocket` toleriert die von
  three.js bereinigten Bone-Namen.
- `src/game3d/combatClips.ts` - **neu**: `loadCombatClips()` (die drei
  `Rig_Medium`-Kampfdateien), `ATTACK_CLIPS`/`DEATH_CLIPS`,
  `pickAttackClip(style)`, `pickDeathClip()`.
- `src/game3d/kaykit.ts` - GLTF-Loader, Templates, Platzhalter-Fallback,
  `PROP_ASSET_PATHS: Record<AssetDecorKind, string>` (die fünf geschmiedeten
  Moebel kommen aus `dungeonProps.ts` dazu), `UNIT_ASSET_PATHS` (Knight +
  vier Skelette + die zwei `Rig_Medium`-Animationsdateien), `findClip`.
- `src/game3d/dungeonProps.ts` - **neu**: `createForgedPropTemplates()` baut
  Sarkophag, Saeulenstumpf, Feuerschale, Knochen und Kaefig aus Boxen/Zylindern/
  Kugeln/Tori (ein Mesh, ein Material, keine Datei).
- `src/game3d/atmosphere.ts` - **neu**: `buildRoomAtmosphere(blueprint, grid)`
  legt Blut, Moos, Spinnweben und Ketten als vier `InstancedMesh` in den Raum
  (deterministisch aus dem Bauplan) und liefert `dispose()`.
- `src/game3d/room.ts` - `buildRoom(models, options)`, `createRoomGrid`,
  `findDoorway`, `NOMINAL_ROOM_CENTER`, `WALL_HEIGHT` 2.9; `RoomBuild` mit
  `northDoorway`/`southDoorway`, `openNorthDoor()`, `update(dt)`, `dispose()`.
- `src/game3d/decor.ts` - `buildRoomDecor(models, grid, blueprint)`, `METRICS`
  (Hoehe/Standhoehe/Licht pro Prop), Feuerschalen-Licht, `dispose()` fuer die
  Atmosphaere.
- `src/game3d/fxTextures.ts` - **neu**: `fxTextures()` backt die drei Sprite-Texturen
  (`glow`, `smoke`, `star`) als `DataTexture` aus Rechenwerten (keine Bilddatei).
- `src/game3d/effects.ts` - `createEffects(scene)`: gepoolte Sicheln, Ringe,
  Kugeln, Strahlen plus Glow-/Rauch-/Stern-Sprites; `cast(cast)` spielt die Form
  einer Fähigkeit (`slash`/`shot`/`slam`/`beam`/`heal`/`shield`/`dash`/`hex`/`nova`),
  `ring`, `spark`, `update`, `dispose`, `FX_COLORS`.
- `src/game3d/warden.ts` - `createWardens(spawns)`: vier Skelett-Arten
  (`MONSTER_SPECS` mit Hoehe, Tinte, Lebensbalken-Breite, Leben/Schaden/Tempo-
  Faktor und `attack`-Stil), echte Idle-/Lauf-Animation aus `Rig_Medium`, Waffe
  in der Hand, Verfolgung, Schlag-Animation genau im Treffer-Frame,
  Treffer-Squash, `Skeletons_Death` + Absinken; Art wird aus der
  Spawn-Position gewuerfelt (derselbe Raum = dieselben Skelette).
- `src/game3d/portal.ts` - `createPortal(kind, x, z, enabled)`.
- `src/game3d/dungeonRun.ts` - `createDungeonRun(host, player, models, props)`:
  Bauplaene + Etagenkarte, Raumwechsel, Tor-Regel, Portale, Etagen, Tod/Respawn,
  `castSkill`, `setStats`, `setLoadout`, `publishFloorMap`.
- `src/game3d/camera.ts` - `pullInCamera` + `cameraHeightRange`. **Rein.**
- `src/game3d/player.ts` - Knight, Animationen, `setGrid`, `teleport`,
  `setSpeedMultiplier`, `setWeapon(holds)` (Klasse -> Waffe in der Hand),
  `playAttack(style?)` (Schlag-Animation mit `attackLock`).
- `src/game3d/stage.ts` - Renderer, Kamera-Follow, Orbit, `setGrid`,
  `setRoomExtent(tiles, center)` (ISO-Abstand **und** `fitLighting` fuer
  Sonne/Schatten/Nebel folgen der Raumgroesse).
- `src/ui/hud.ts` - Joystick, Skills (+ echte Cooldowns), `setSkills` (tauscht
  das Cluster gegen das Kit des Charakters), `setStatus`, `setHealth`,
  `setTitle`, `setCooldownScale`, `showBanner`, `flashDamage`, `setFloorMap`,
  `setAutoFight` (+ `AUTO` / `CHARACTER` Buttons).
- `src/ui/minimap.ts` - Etagenkarte (`setFloor`, `update`, `toggle`), besucht
  gruen / unbesucht gelb, Detailansicht beim Vergroessern.
- `src/ui/fade.ts` - `createFade()`: `toBlack` / `fromBlack`.
- `src/ui/mainMenu.ts` - `createMainMenu({ onStart })`: Titelmenue,
  5-Schritt-Assistent (Geschlecht, Rasse, Klasse, Spezialisierung, Name) mit
  Skill-Vorschau, Charakterliste mit `Enter Dungeon` / `Delete`,
  Charakter-Sheet (`openTitle`, `openSheet`, `close`, `isOpen`, `active`).
- `tools/check-collision.mjs` (14), `tools/check-camera.mjs` (19),
  `tools/check-effects.mjs` (**9**: alle 9 Cast-Formen gegen echtes three.js,
  128 Sprites mit gebackener Textur, Pools wiederverwendet, nichts bleibt hängen,
  `dispose` räumt auf),
  `tools/check-dungeon.mjs` (109: Floor-Plan, Kampf, Tuer-Zonen,
  Raum-Generator ueber 60 Raeume, Etagenplan ohne Ueberschneidung, Gaenge von
  Tuer zu Tuer ohne Kreuzung, Auto-Fight-Strafe + Skill-Wahl, 8 Rassen /
  8 Klassen / 24 Talentbaeume, 24 Skill-Kits / 144 Skills **und ihre
  Cast-Looks** (9 Formen, 3+ pro Kit, Ultima = nova, Dash = dash, 22 Farben),
  Stat-Rechnung (Crit, Ruestung, Cooldown), 100 Speicherplaetze + JSON-Rundreise,
  Pfadfindung mit Wand/Gap/Prop und Pfad-Tracker),
  `tools/check-menu.mjs` (17: Assistent + Liste + Sheet gegen ein Mini-DOM).
- `public/assets/kaykit/` - KayKit-Copy mit Lizenzdateien.

## [UEBERGABE FUER EINEN NEUEN CHAT]
- Ordner: `C:\Users\Lord Junes\Documents\AI_Assets\Dungeon4Ever` (in VS Code offen).
- Start mit `npm run dev` (Vite, Port 5173, `host: true`). Handy-Adresse:
  `http://<PC-IP>:5173` (`Get-NetIPAddress -AddressFamily IPv4`).
- Vor jeder Uebergabe pruefen: `npm run typecheck`, `npm run build`,
  `npm run check` (**197 Checks**, muss 0 FAIL und Exit 0 zeigen).
- Assets NUR aus `AI_Assets\Junes World\raw_assets` (KayKit Dungeon 1.1,
  Adventurers 2.0, Character_Animations 1.1). Lizenzdateien liegen daneben.
- Wichtige Konstanten: `src/core/roomLayout.ts` (ROOM_SCALE 3.16, DOOR_WIDTH 2,
  MAX_ROOM_COLS 72, MAX_ROOM_ROWS 52, Groessen/Gewichte in `roomSize`/
  `pickShape`), `src/core/dungeon.ts` (FLOORS_PER_BIOME 25, BIOMES_TOTAL 16,
  MIN/MAX_BUFFER_ROOMS 10/25, Waechter 3..8), `src/core/combat.ts`
  (PLAYER_MAX_HEALTH 100, WARDEN_MAX_HEALTH 55, BOSS_HEALTH_MULTIPLIER 4.6,
  WARDEN_DAMAGE 5, WARDEN_ATTACK_INTERVAL 1.4, WARDEN_AGGRO_RANGE 11,
  WARDEN_SPEED 2.7, GATE_CLEAR_HEAL 15), `src/core/trigger.ts`
  (DOORWAY_HALF_WIDTH 1.2, DOORWAY_DEPTH 0.75), `src/game3d/dungeonRun.ts`
  (FADE_OUT_MS 220, FADE_IN_MS 260), `src/game3d/stage.ts` (3D-Zoom 0.55..12,
  ISO-Zoom 0.55..1.7, Kamera-Follow 2.2/s, Schattenkarte 4096/2048),
  `src/game3d/player.ts` (MOVE_SPEED 5.6),
  `src/core/autoFight.ts` (AUTO_FIGHT_DAMAGE_FACTOR 0.5,
  AUTO_FIGHT_INCOMING_FACTOR 2, AUTO_FIGHT_HEAL_THRESHOLD 0.55),
  `src/core/pathfinding.ts` (PATH_REFRESH_SECONDS 0.6, PATH_GOAL_TOLERANCE 0.9),
  `src/main.ts` (AUTO_PATH_RADIUS = PLAYER_RADIUS + 0.18),
  `src/core/stats.ts` (BASE_CRIT_CHANCE 0.05, BASE_CRIT_MULTIPLIER 1.5,
  ARMOR_SOFTNESS 150), `src/core/saves.ts` (MAX_SLOTS 100, MAX_NAME_LENGTH 18,
  SAVE_STORAGE_KEY `dungeonstarter.saves.v1`, SAVE_VERSION 2), `src/core/talents.ts`
  (TALENT_POINTS_PER_GATE 1, TALENT_POINTS_PER_BOSS 3, Bonus pro Punkt in
  `TALENT_RULES`), `src/ui/mainMenu.ts` (Talent-Knoepfe im Bogen).
- Neue Raumform: in `roomLayout.ts` `RoomShape` erweitern + in `applyShape`
  Kacheln wegnehmen (`carveRect` / `carveCornerStair`) - der Rest (Meshes,
  Kollision, Kamera, Minimap) folgt automatisch.
- Neuer Deko-Prop: Datei-Paar nach `public/assets/kaykit/dungeon/` kopieren,
  in `PROP_ASSET_PATHS` (kaykit.ts) und `METRICS` (decor.ts) eintragen, dann in
  `placeWallProps`/`placeFloorProps` (roomLayout.ts) verwenden.
- Neue Waffe: `.gltf` + `.bin` + Textur nach `public/assets/kaykit/weapons/`,
  dann in `gear.ts` (`WeaponId` + Loadout) und in `weapons.ts`
  (`WEAPON_ASSET_PATHS` + `WEAPON_GRIPS`) eintragen. Griff-Winkel: Klingen
  `+90°` um X, Schild/Pfeil `-90°`, Bogen `0°`.
- Neues Monster: `.glb` nach `public/assets/kaykit/units/`, Eintrag in
  `UNIT_ASSET_PATHS` (kaykit.ts), in `gear.ts` (`MonsterKind` +
  `MONSTER_WEAPONS`) und in `warden.ts` (`MONSTER_SPECS` mit Hoehe/Tint/
  Faktoren/`barWidth`). Wichtig: gleiche Bone-Namen wie `Rig_Medium`, sonst
  spielt die Animation nicht.
- Neues Biom / Etagen-Optik: Materialtoene in `room.ts` + Formgewichte in
  `pickShape` pro Biom; der Floor-Plan laeuft bereits mit Biom-Zaehler.
- Neue Rasse/Klasse: Daten in `src/core/character.ts` (RACES bzw. CLASS_SEEDS mit
  `rank5`/`rank3`/`rank2`/`ultimate`) - Anzeige, Stat-Rechnung und Menue folgen
  automatisch. Neue Rassenboni brauchen einen `StatKey` in `STAT_LABELS` und eine
  Zeile in `statsWithBonuses` (`src/core/stats.ts`).
- Neues Talent-Bonus-Ziel: in `src/core/talents.ts` eine Zeile in `TALENT_RULES`
  ergaenzen (`{ match: /.../i, bonuses: [percent('stat', menge)] }`). Reihenfolge
  beachten (erste passende Regel gewinnt). `npm run check` prueft, dass **jedes**
  Talent einen Bonus hat.
- Neue Talentpunkte-Quelle: `host.onRoomCleared(boss)` (dungeonRun.ts) feuert
  schon bei jedem geoeffneten Tor; Punkte kommen aus `talentPointsForClear`.
- Neuer Talentbaum: **immer** ein Kit in `src/core/kits.ts` dazu
  (`kit('klasse', 'slug', [ ...6 Skill-Seeds ])`) - `npm run check` meldet sofort,
  wenn einem Baum die 6 Buttons fehlen oder die Ultimate-Namen nicht passen.
- Neues Icon: in `src/core/skillIcons.ts` einen Eintrag in `ICONS` bauen
  (Bausteine `ln`, `pl`, `pg`, `ci`, `ar`, `st`, `dot`, `sp`, `rays`, `dots`,
  `around`, `claws`, `blade`, `sickle`, `flash`, `bloom`) und im Seed
  `icon: ICONS.<name>` setzen. Der Check verlangt **144 verschiedene** Pfade,
  reine Pfad-Daten und keinen doppelten Fingerabdruck (Form|Farbe|Zutat).
- Neuer Cast-Look: `SkillFx` in `src/core/skills.ts` erweitern, in
  `tools/check-dungeon.mjs` (`SKILL_FX`) und dann in `effects.ts` ein
  `play<Name>` schreiben + `case` in `cast()`. Fertige Bausteine: `spawnRing`,
  `spawnArc`, `spawnRay`, `spawnMote('core' | 'glow' | 'puff', ...)`,
  `spawnStar`, `spawnSplinter`, `spawnUprightRing`, `spawnHoldRing`.
  Neue Zutat? `CastExtra` + `CAST_EXTRAS` erweitern und einen `case` in
  `applyExtra` schreiben. Neue Sprites/TEXTUREN? In `fxTextures.ts` eine
  Alpha-Funktion dazubacken - es bleiben Rechenwerte, keine Bilddateien
  (AI_Assets bleibt fuer Modelle reserviert).
- NAECHSTER SINNVOLLER SCHRITT (Vorschlag, noch NICHT gebaut): den Kits echte
  **Spiel**-Effekte geben (DoT mit Ticks, Schild-Wert, Slow, Summon - der Look
  dafuer steht schon: `hex`, `shield`, `beam`, `crawl`), danach Belohnung nach dem
  Boss (Gold/Erfahrung), Truhen oeffnen, Stadt-Portal aktivieren (Stadt-Raum),
  Gegner-Vielfalt (Fernkaempfer, Schild-Waechter) und Biom-Themes fuer
  Boden/Wand/Deko.


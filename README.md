# Dungeon Starter 3D

Ein 3D-Dungeon-Crawler im Browser: **Vite + TypeScript (strict) + three.js**.
Spielbar ist ein ganzer Floor: ein Startraum, 10 bis 25 Pufferräume und ein
Endraum mit Boss und Portal zur nächsten Etage. **Jeder Raum wird prozedural
erzeugt** - Größe, Grundriss (Halle, Säulen, Kreuz, L-Form, Arena), Türpositionen
und Deko (Fackeln, Banner, Sarkophage, Säulenstümpfe, Feuerschalen, Knochen,
Käfige, Fässer, Kisten, Truhen, Geröll) stammen aus einem Seed pro Raum, sind
also bei jedem Betreten gleich, aber von Raum zu Raum verschieden.
In den Pufferräumen muss jedes Monster fallen, sonst bleibt das Nordtor
verschlossen (World-of-Warcraft-Prinzip). Die Gegner sind **vier Skelett-Arten**
aus dem KayKit-Skeletons-Pack (Minion, Rogue, Warrior, Mage) - jede mit eigenem
Modell, eigener Waffe und echten Lauf-/Idle-Animationen. Der Held führt je nach
Klasse seine eigene Waffe (Bogen, Schwert und Schild, Stab, Dolch ...).
Dazu Lebensbalken, Skills mit Schaden/Heilung/Tempo, Portale für Etage
vor/zurück und eine **Etagenkarte**: echte Raum-Grundrisse mit Gängen, besuchte
Räume grün, unbekannte gelb.

## Starten

```bash
npm install
npm run dev
```

Der Dev-Server öffnet `http://localhost:5173` automatisch.

## Auf dem Handy testen (Landscape)

1. PC und Handy ins **gleiche WLAN** bringen.
2. In der Konsole steht neben `Local:` auch eine `Network:`-Adresse
   (z. B. `http://192.168.0.42:5173`). Diese Adresse am Handy öffnen.
3. Handy **quer** halten - im Hochformat erscheint ein "Rotate your device"-
   Hinweis.
4. Links unten den Stick ziehen, rechts unten die sechs runden Skill-Buttons
   tippen.

## Steuerung

| Eingabe | Wirkung |
|---|---|
| `W A S D` / Pfeiltasten | bewegen (Slider an Wänden) |
| `1` Strike | Schlag auf das nächste Ziel in Reichweite (20 Schaden) |
| `2` Cleave | Rundumschlag, trifft bis zu 4 Wächter |
| `3` Guard | heilt 26 Lebenspunkte |
| `4` Focus | schwerer Treffer (34 Schaden) |
| `5` Swift Step | Sprint 3.4 Einheiten nach vorn |
| `6` oder `R` | Ultimate: 55 Schaden an bis zu 12 Zielen |
| `V` oder der Knopf oben rechts | Kamera umschalten: **ISO** (Übersicht) / **3D** (WoW-Blick) |
| Maus ziehen (links oder rechts) | Kamera im 3D-Blick um den Helden drehen (wie in WoW) |
| `Q` / `E` | Kamera im 3D-Blick nach links / rechts drehen |
| Mausrad, Pinch oder `+` / `-` | Zoom im 3D-Blick: Ego (1st person) bis weit weg (3rd person) |
| `C` | Kamera wieder hinter den Helden stellen |
| `M` oder Klick/Tap auf die Minimap | Minimap groß schalten (zweiter Klick schließt sie) |
| Touch-Stick (links unten) | bewegen |
| Finger auf dem Spielfeld ziehen | Kamera im 3D-Blick drehen (Stick bleibt unabhängig) |
| Skill-Cluster (rechts unten) | 5 Skills im Bogen + großer Ultimate-Button |

Jeder Skill hat eine echte Abkühlzeit; solange er lädt, zeigt der Button einen
dunklen Kreis und ein Druck löst nichts aus.

Das HUD erkennt den Eingabemodus selbst: Tastatur/Maus = Tasten-Badges sichtbar,
Touch = Badges verschwinden und nur die Buttons bleiben.

## Prozedurale Räume (wie in Diablo / Warframe)

`src/core/roomLayout.ts` baut aus einem Seed einen kompletten Bauplan:

- **Größe:** 10-18 x 8-14 begehbare Kacheln (Start- und Bossraum größer), der
  Wandring kommt außen herum.
- **Grundriss:** `hall` (Rechteck), `pillars` (Steinsäulen mitten im Raum),
  `cross` (zwei Ecken weg), `lshape` (eine große Ecke weg), `arena`
  (alle vier Ecken als Treppe). Die weggenommenen Flächen sind echtes Gestein:
  der Raum-Bauer setzt dort Wandstücke, die wie Fels wirken und blockieren.
- **Türen:** Nord- und Südtür sitzen nicht mehr fest in der Mitte, sondern
  irgendwo auf der Wand (2 Kacheln breit), nah an der Raummitte.
- **Deko:** Fackeln an zufälligen Wandflächen (auch an Säulen), **1-4 Banner in
  jedem Raum** (Nordwand zuerst, damit die Boss-Halle ihre Wappenwand behält),
  **Grab-Mobiliar an den Wänden** - Steinsarkophage, gebrochene Säulen und
  Eisenkäfige -, dazu **1-2 glühende Feuerschalen** mit eigenem Licht, Knochen-
  haufen, 1-7 Lager-Ecken mit Fässern/Kisten, ab und zu eine Truhe mit Münzen und
  Geröll.
- **Zwei Sorten Deko:** Fackeln, Banner, Fässer, Kisten, Truhen, Münzen und
  Geröll kommen aus den KayKit-Dateien (`kaykit.ts`); Sarkophag, Säulenstumpf,
  Feuerschale, Knochen und Käfig werden in `src/game3d/dungeonProps.ts` **aus
  reiner Geometrie geschmiedet** (Boxen, Zylinder, Kugeln, Tori) - kein Bild,
  keine Base64-Daten, kein zusätzliches Modell. Bodentextur und Wand bleiben
  KayKit.
- **Atmosphäre (`src/game3d/atmosphere.ts`):** Blutlachen und Moos auf dem Boden,
  Spinnweben in den Deckenecken und Ketten, die aus dem Dunkel hängen. Vier
  InstancedMeshes pro Raum, also vier Draw Calls - und pro Raum gleich, weil der
  Bauplan selbst als Seed dient.
- **Sicherheitsnetz:** Nach dem Bau prüft der Generator per Flutfüllung, dass
  Spawn, beide Türen, Boss-Platz, Portale und alle Wächter-Plätze erreichbar
  sind - und dass kein Fass den Weg abschneidet. Kippt eine Form durch, nimmt er
  den nächsten Seed und zur Not eine schlichte Halle.
- **Gleicher Seed = gleicher Raum:** Zurücklaufen zeigt exakt denselben Raum.

## Waffen je Klasse (KayKit Adventurer)

Jeder Held hält seine Waffe wirklich in der Hand: die KayKit-Rigs bringen zwei
Sockel (`handslot.l` und `handslot.r`), und `src/game3d/weapons.ts` hängt das
Waffen-Modell hinein - dadurch wandert es mit jeder Animation mit.

| Klasse | rechte Hand | linke Hand |
|---|---|---|
| Wayfarer | Pfeil | Bogen |
| Spellsword | Schwert | Zauberstab |
| Ironclad | Schwert | Rundschild |
| Dawnpriest | Stab | Rundschild (Barbar) |
| Beastcaller | Zweihandaxt | - |
| Spellbinder | Zauberstab | aufgeschlagenes Zauberbuch |
| Sunweaver | Stab | - |
| Hexweaver | Ritualdolch | Rauchbombe |

Die Tabelle steht als reine Daten in `src/core/gear.ts` (ohne three.js) - dort
steht auch, was die Monster tragen. Neue Waffe = ein Eintrag in `gear.ts` plus
Winkel/Griff in `weapons.ts`.

## Monster (KayKit Skeletons)

| Monster | Aussehen | Waffe | Werte (Leben / Schaden / Tempo) |
|---|---|---|---|
| Minion | klein und blass | keine (Klauen) | 0.7x / 0.8x / 1.12x |
| Rogue | grau, flink | zwei Dolche | 0.9x / 1.0x / 1.18x |
| Warrior | rostig, schwer | Axt + Rundschild | 1.3x / 1.2x / 0.9x |
| Mage | violett | Stab | 1.0x / 1.15x / 0.95x |
| Guardian (Boss) | 2.2 hoch, glutrot | Zweihänder | 4.6x Boss-Leben |

Alle fünf laufen mit denselben `Rig_Medium`-Clips wie der Held (Idle und Laufen),
stehen also nicht mehr steif herum. Welche Art ein Platz bekommt, entscheidet
seine Position - derselbe Raum hat also immer dieselben Skelette.

## Kampf-Animationen (KayKit Character Animations)

Held und Monster stehen im Kampf nicht mehr still – jeder Schlag ist eine echte
Animation aus dem KayKit-Character-Animations-Pack (`Rig_Medium`):

| Waffe | Animationen (eine wird zufällig gewählt) |
|---|---|
| Schwert, Axt, Dolch | `Melee_1H_Attack_Chop` / `Slice_Diagonal` / `Slice_Horizontal` / `Stab` |
| Zweihänder, Zweihandaxt | `Melee_2H_Attack_Chop` / `Slice` / `Spin` / `Stab` |
| zwei Dolche | `Melee_Dualwield_Attack_Chop` / `Slice` / `Stab` |
| Bogen | `Ranged_Bow_Release` / `Draw`, `Ranged_1H_Shoot` |
| Stab, Zauberstab, Buch | `Ranged_Magic_Shoot` / `Spellcasting` / `Raise` |
| ohne Waffe | `Melee_Unarmed_Attack_Punch_A` / `Kick` |

- Der Held spielt den Schlag bei **jedem Cast** – auch im Auto-Fight. Heil- und
  Schildzauber nehmen die Magie-Animation, alles andere die Waffe.
- Jedes Monster schlägt mit seiner eigenen Familie zu, genau in dem Moment, in
  dem der Schaden fällt.
- Besiegte Skelette fallen mit `Skeletons_Death` um und sinken danach weg.
- Welche Familie benutzt wird, entscheidet `attackStyleFor(holds)` in
  `src/core/gear.ts` – also die Waffe, die der Charakter wirklich hält.

## Der Floor: Startraum + Pufferräume + Endraum

Ein Floor besteht aus **1 Startraum + 10 bis 25 Pufferräumen + 1 Endraum**, alle
in einer festen Reihenfolge. 25 Floors gehören zu einem Biom, 16 Biome gibt es
insgesamt (die Biom-Optik kommt später; der Zähler läuft schon mit).

- **Startraum:** Hier beginnt jeder Floor. Zwei Portale stehen bereit: das
  ** violette Portal** bringt dich einen Floor zurück (auf Floor 1 dunkel und
  gesperrt), das **goldene Stadt-Portal** ist noch verschlossen - die Stadt ist
  nicht gebaut, ein Hinweis erscheint beim Betreten. Nach Norden geht es in den
  ersten Pufferraum.
- **Pufferraum:** Du kommst aus der Südtür herein. Die **Nordtür ist verriegelt**
  und trägt ein rotes Siegel. Im Raum stehen 2 bis 5 **Skelett-Monster**
  (Minion, Rogue mit zwei Dolchen, Warrior mit Axt und Schild, Mage mit Stab);
  erst wenn alle liegen, sinkt das Tor in den Boden und du kannst weiter. Der
  HUD-Chip zeigt live `Gate: 2 wardens left`.
- **Endraum (Boss Hall):** ein großer Skelett-Krieger mit Zweihänder und
  ~4.6-facher Lebensenergie.
  Solange er lebt, ist das **grüne Portal** zur nächsten Etage dunkel; nach dem
  Sieg öffnet es und bringt dich einen Floor tiefer.
- **Zurücklaufen** ist erlaubt: Die Südtür führt in den vorherigen Raum, der dann
  leer und mit offenem Tor dasteht (die bereits besiegten Wächter bleiben weg).
- **Sterben** schickt dich zurück in den Startraum des aktuellen Floors, mit
  vollem Lebensbalken. Deine bereits geöffneten Tore bleiben offen.
- Räume werden **einzeln geladen**: Es ist immer nur der Raum in der Szene, in dem
  du gerade stehst (wichtig für Handys). Der Wechsel ist eine kurze
  Schwarzblende; Position, Kamera und Minimap springen mit.

## Zwei Kamera-Ansichten

- **ISO**: Übersicht von schräg oben, wie am Anfang. Der Winkel ist fest.
- **3D**: Kamera hinter dem Helden (World-of-Warcraft-Blick). Zoom von
  **0.55 bis 9** Welteinheiten: ganz nah verschwindet die Figur und du siehst aus
  ihren Augen (Ego), weiter außen steht sie als Third-Person-Figur im Bild.
- **Drehen im 3D-Blick:** mit der Maus ziehen (links oder rechts), mit einem
  Finger über das Spielfeld wischen oder `Q` / `E` halten. Ziehen nach rechts
  dreht den Blick nach rechts, Ziehen nach **unten** hebt die Kamera (Blick von
  oben), Ziehen nach **oben** senkt sie (Blick von unten) - die Hoch-/Runter-Achse
  ist also umgekehrt. Der Neigungswinkel ist begrenzt, damit die Kamera nie unter
  den Boden rutscht. `C` stellt die Kamera wieder hinter den Helden.
- Die Bewegung bleibt in beiden Ansichten gleich: `W` läuft immer „vom Bild
  weg", egal wie weit du die Kamera gedreht hast (World-of-Warcraft-Regel).
- Die Kamera zieht sich vor Wänden ein und blickt nie durch Stein. Zusätzlich
  gibt es im 3D-Blick eine **unsichtbare Decke** knapp unter der Wandkrone
  (`cameraHeightRange` in `src/game3d/camera.ts`, Wandhöhe − 0.2): die Kamera
  steigt nie darüber und kann deshalb nicht über die Mauern hinweg ins Leere
  außerhalb des Dungeons schauen. Nach unten stoppt sie 0.42 über dem Boden.
- Über den Mauern liegt im 3D-Blick zusätzlich ein **dunkler Deckel**
  (`room.ceiling`, nur in der 3D-Ansicht sichtbar), damit man beim Hochschauen
  kein schwarzes Nichts über der Wandkrone sieht. Die ISO-Übersicht bleibt offen.

## Vollbild (automatisch)

- **Querformat** → das Spiel geht automatisch in den Vollbildmodus.
- **Hochformat** → Vollbild verlässt sich wieder, das Spiel läuft im normalen
  Fenster weiter und zeigt den „Rotate your device"-Hinweis.
- Browser erlauben Vollbild erst nach einer echten Eingabe: darum passiert es
  beim ersten Tippen/Ziehen im Querformat (oder sofort, wenn der Browser es
  erlaubt). Oben rechts gibt es zusätzlich einen kleinen Vollbild-Knopf.
- Wenn du das Vollbild absichtlich schließt (ESC / Zurück-Geste), bleibt es
  8 Sekunden lang aus, damit es dich nicht sofort wieder „einfängt".
- **iPhone/Safari:** iOS erlaubt Vollbild nur für Videos – dort bleibt die
  Browserleiste sichtbar (Grenze des Browsers, nicht des Spiels).

## Befehle

```bash
npm run dev        # Dev-Server (LAN-fähig)
npm run build      # Typecheck + Produktionsbuild nach dist/
npm run preview    # gebauten Build lokal servieren
npm run typecheck  # nur TypeScript
npm run check      # Headless-Tests: Kollision (14) + Kamera (19) + Dungeon (38)
```

## Struktur

```
index.html                  # Canvas + HUD-Root + Boot/Rotate-Overlays
public/assets/kaykit/       # KayKit-Assets (dungeon/, units/) + Lizenzen
src/main.ts                 # Einstieg: Input, Loop, Verdrahtung
src/style.css               # mobile-first HUD (+ Banner, Fade, Lebensbalken)
src/core/grid.ts            # Kachelgitter + Kreis-Kollision + Wandausrichtung (rein)
src/core/input.ts           # Tasten-/Stick-Mapping (rein)
src/core/skills.ts          # Skill-Daten: Schaden, Reichweite, Ziele, Abkühlzeit (rein)
src/core/combat.ts          # Lebenswerte, Wächter-Werte, Zielauswahl (rein)
src/core/dungeon.ts         # Floor-Plan: Räume, Wächter-Anzahl, Etagen/Biome (rein)
src/core/roomLayout.ts      # prozedurale Raum-Baupläne + Etagen-Layout für die Karte (rein)
src/core/trigger.ts         # Tür-Zonen für den Raumwechsel (rein)
src/core/fullscreen.ts      # Auto-Vollbild im Querformat
src/game3d/kaykit.ts        # GLTF-Loader, Normalisierung, Platzhalter-Fallback
src/game3d/room.ts          # baut einen Bauplan zu Meshes + Kollisionsgitter (+ dispose)
src/game3d/decor.ts         # setzt die Deko des Bauplans in die Szene + Kollision
src/game3d/warden.ts        # Wächter/Boss: Modell, Lebensbalken, Verfolgung, Schaden
src/game3d/portal.ts        # Portale (nächste Etage, vorherige Etage, Stadt)
src/game3d/dungeonRun.ts    # Raumwechsel, Tor-Regel, Etagen, Portale, Tod/Respawn
src/game3d/camera.ts        # Kamera-Pull-in + unsichtbare Decke (rein)
src/game3d/player.ts        # Knight + Animationen + Bewegung (Grid austauschbar)
src/game3d/stage.ts         # Renderer, Kamera, Licht, Schatten (Grid/Raumgröße austauschbar)
src/ui/hud.ts               # Joystick, 6 Skill-Buttons, Chips, Lebensbalken, Banner
src/ui/minimap.ts           # Etagenkarte oben rechts (besucht grün / neu gelb, groß per M)
src/ui/fade.ts              # Schwarzblende zwischen zwei Räumen
tools/check-collision.mjs   # Headless-Prüfung der Bewegung + Wandausrichtung
tools/check-camera.mjs      # Headless-Prüfung von Kamera-Drehung, Decke, Pull-in
tools/check-dungeon.mjs     # Floor-Plan, Kampfregeln, Tür-Zonen, Raum-Generator, Etagenkarte
```

## Deko: was wo steht

`src/core/roomLayout.ts` entscheidet *wo* ein Prop steht, `src/game3d/decor.ts`
macht daraus ein Mesh:

- **Fackeln** hängen an zufälligen Wandflächen (auch an Säulen), jede mit eigenem
  warmen Punktlicht; 3-5 pro Raum.
- **Banner** hängen an der Nordwand von Start- und Bossraum.
- **Fässer, Kisten, Kistenstapel, Truhe + Münzen, Geröll** stehen in 1-3 Ecken;
  jedes Modell hat eine feste Höhe/Standhöhe in der Tabelle `METRICS`.
- Ein warmes Licht direkt hinter der Nordtür markiert den Weg nach unten.

Feste Props belegen ihre Kachel im Kollisionsgitter (`TILE_PROP`): die Figur läuft
außen herum, die Kamera ignoriert sie (nur Wände ziehen die Kamera ein).

## Etagenkarte (echter Grundriss)

Oben rechts sitzt der **Plan der ganzen Etage** (`src/core/roomLayout.ts` +
`src/ui/minimap.ts`):

- Jeder Raum wird **Kachel für Kachel** aus demselben Bauplan gezeichnet, aus dem
  auch der 3D-Raum gebaut wird. Deshalb sieht man die echte Silhouette: abgeschnittene
  Ecken, Säulen, unregelmäßige Wände.
- Die **Gänge** zwischen den Räumen laufen von Tür zu Tür: in einer Spalte als
  gerader Schacht, an einer Spaltenwende durch den leeren Streifen zwischen den
  Spalten - genau wie ein echter Korridor.
- **Besucht = zart grün**, **noch nicht betreten = zart gelb**; der aktuelle Raum
  ist heller, hat einen weißen Rahmen und den Spieler-Pfeil (im 3D-Blick
  zusätzlich den Sichtkegel der Kamera).
- **Türen** sind grün, wenn das Tor offen ist, orange solange es verriegelt ist.
  Startraum (hellblauer Punkt) und Bossraum (roter Punkt) sind markiert.
- **Groß schalten:** Klick/Tap auf die Karte oder Taste **M**; dann wird der Plan
  in hoher Auflösung neu gezeichnet (max. 86 % Breite / 70 % Höhe).
- Gezeichnet wird in einen Offscreen-Canvas; pro Frame wird nur kopiert plus
  Pfeil. Neu gemalt wird nur bei Raumwechsel, Etagenwechsel und wenn ein Tor
  aufgeht.

## Assets

Nur freie **KayKit**-Assets aus `AI_Assets/Junes World/raw_assets`:

- `KayKit_Dungeon_Pack_1.1_FREE` - Boden-, Wand- und Türrahmen-Modelle sowie die
  Deko-Props (`torch_mounted`, `banner_patternA_red`, `barrel_large`,
  `barrel_small`, `box_small`, `crates_stacked`, `chest`, `rubble_half`,
  `coin_stack_medium`)
- `KayKit_Adventurers_2.0_FREE` - Knight
- `KayKit_Character_Animations_1.1` - `Rig_Medium` Idle- und Lauf-Clips

Die Lizenztexte liegen jeweils daneben (`LICENSE_KayKit_*.txt`). Fehlt ein
Modell, zeichnet das Spiel einen farbigen Platzhalter und läuft weiter.

## Absichtlich NICHT enthalten

Stadt, Händler, Inventar, Ausrüstung sowie Speichern/Laden. Kämpfe sind bewusst
einfach gehalten (gerade Verfolgung, keine Fernkämpfer, keine Spezialfähigkeiten
der Gegner) und die Wächter nutzen noch das KayKit-Ritter-Modell mit roter
Tönung - echte Monster-Modelle und Gegner-Vielfalt kommen später.

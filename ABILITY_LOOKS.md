# ABILITY_LOOKS — 144 Fähigkeiten, 144 Gesichter

> **Status: UMGESETZT (06.12.2026).** Der Plan aus Kapitel 11 ist gebaut —
> Schritte A–D: 144 eigene SVG-Pfade in `src/core/skillIcons.ts`, Look-Daten
> (Form, Farbe, Zutat) pro Fähigkeit in `src/core/kits.ts`, die acht neuen
> Zutaten (`CastExtra`) in `src/game3d/effects.ts` und die Prüfungen
> (kein doppelter Fingerabdruck, 144 verschiedene Icons) in
> `tools/check-dungeon.mjs` bzw. `tools/check-effects.mjs`.
> Diese Datei bleibt als Design-Vorlage stehen: sie sagt, was ein neues Talent
> oder eine neue Fähigkeit aussehen soll, bevor es gebaut wird.
>
> Die folgenden Kapitel beschreiben den Plan und die Abläufe je Fähigkeit
> (Icon / Cast / Signature) — nützlich beim Erweitern.

## 0. Warum gerade alles gleich aussieht

144 Fähigkeiten — aber nur **24 Strich-Icons** und **9 Cast-Formen**. Ausgezählt aus
dem gebauten Kit-Bundle (`tmp/kits.mjs`):

**Icons (24 Striche für 144 Fähigkeiten)**

| Icon | wie oft benutzt |
|---|---|
| `heal` | 24× (in jedem Kit genau 1×) |
| `shield` | 19× |
| `rune` | 12× |
| `sun` | 10× |
| `claw` | 8× |
| `holy` | 7× |
| `wind`, `shadow` | je 6× |
| `blade`, `cleave`, `slam`, `stomp` | je 5× |
| Rest (14 Icons) | 1–4× |

**Cast-Formen (9 Choreografien für 144 Fähigkeiten)**

| Form | wie oft benutzt |
|---|---|
| `beam` | 27× |
| `heal` | 26× |
| `nova` | 24× |
| `slash` | 16× |
| `shield` | 15× |
| `hex` | 13× |
| `slam` | 11× |
| `shot` | 7× |
| `dash` | 5× |

- **23 von 24 Kits** haben mindestens ein doppeltes Icon.
- **24 von 24 Kits** haben eine doppelte Effekt-Form.
- `ironclad-bulwark` = `slam, shield, shield, heal, slam, shield` → **4 von 6 Tasten
  sehen wie Schild/Blase aus**.
- `hexweaver-soulrend` = `drain, shadow, heal, drain, shield, drain` → 3× derselbe Bolzen.
- Die Form verrät nichts mehr: „Withered Touch" und „Abyssal Pandemic" sind beide
  dunkler Rauch, „Radiant Touch" und „Sanctuary Health" beide aufsteigendes Licht.

**Ursache:** das Icon ist ein einziger SVG-Strich in einer Farbe, der Cast ist eine von
9 festen Choreografien (`grow`, `travel`, `rise`, `sweep`, `ray`, `pop`). Ein Kit
unterscheidet sich also nur in Namen und Zahlen — nicht im Bild.

## 1. Der Baukasten

### 1.1 Was heute schon existiert (und weiterbenutzt wird)

- 26 flache **Ringe** (`grow`) — Schockwellen, Afterimages, Auren
- 10 **Sicheln** (Ringausschnitt, `sweep`) — Hiebe, Klauen, Wind
- 20 **Kugeln/Schalen** (`pop`) — Blase, Nova-Shell
- 16 **Strahlen** (Kegel, `ray`) — Runen, Frost, Heilig, Ketten, Gesang
- Sprites: 72 **Glow**, 40 **Rauch**, 16 **Stern** — gebacken aus Rechenwerten (`fxTextures.ts`)
- 6 Bewegungen: `grow`, `travel`, `rise`, `sweep`, `ray`, `pop`
- 1 Aura-Ring (Auto-Fight)

### 1.2 Zwölf neue Zutaten — alle ohne Bilddatei, alle aus dem vorhandenen Baukasten

| # | Zutat | Was sie ist | Wie sie technisch entsteht |
|---|---|---|---|
| N1 | **Sigill-Scheibe** | flacher Ring + 6–8 kleine Glows sternförmig darauf, dreht sich | Ring + Glows, neue Bewegung `turn` (Ring dreht um Y) |
| N2 | **Splitter** | sternförmige Späne, länglich, eckig wirkend | Stern-Sprite mit ungleicher Skalierung (x ≠ y) |
| N3 | **Sog** | Licht fliegt von außen **zum Helden/Ziel** | `travel` rückwärts (to → from tauschen) |
| N4 | **Narbe** | Ring, der **schrumpft** statt zu wachsen | `grow` mit `endScale < startScale` |
| N5 | **Kette** | Strahl springt **Ziel → Ziel** (nicht Held → Ziel) | je 2 Ziele ein kurzer Strahl |
| N6 | **Spur** | kleine Ringe in einer Linie in Blickrichtung | 4–6 Ringe auf einer Geraden |
| N7 | **Vorhang** | Wand aus Rauchpuffs in einer Reihe | 6–8 Puffs, gleicher Startzeitpunkt, gleiche Höhe |
| N8 | **Kranz** | Sicheln/Glows im Kreis angeordnet | 6–12 Elemente auf einem Radius, Winkel = i/n |
| N9 | **Achse** | Hieb oder Ring **senkrecht** statt flach | Ring/Sichel um 90° gekippt |
| N10 | **Doppelfarbe** | zwei Farben in einem Cast (Kern + Rand) | denselben Cast 2× spawnen, 2. Farbe größer/blasser |
| N11 | **Boden-Ader** | Rauch kriecht **am Boden** entlang statt zu steigen | `rise` mit Endhöhe ≈ 0.2 und starkem `drift` |
| N12 | **Knick-Blitz** | Zickzack aus 3 kurzen Strahlen | 3 Strahlen, Zwischenpunkte versetzt |

Diese zwölf reichen, um aus 9 Formen über 40 erkennbare Silhouetten zu machen.

## 2. Die acht Klassen: Motto, Farbe, Bewegung

| Klasse | Motto | Farbrampe | Bewegungssprache |
|---|---|---|---|
| **wayfarer** | „Ein Pfeil, ein Loch." | Gold, Moosgrün, Altweiß | peitschend, dünne Linien, wenig Glow |
| **spellsword** | „Die Klinge ist der Zauber." | Silber, Violett, Türkis | Kreuzschnitte, zweifarbig, Funken |
| **ironclad** | „Der Boden zittert vor mir." | Steinblau, Rost, Bernstein | schwer, staubig, langsam, ohne Glanz |
| **dawnpriest** | „Licht heilt leise." | Weißgold, Perlmutt, Rosé | aufsteigend, weich, warm |
| **beastcaller** | „Das Rudel beißt zuerst." | Bernstein, Türkis, Moosgrün | huschend, kreisend, Pfotenspuren |
| **spellbinder** | „Alles ist eine Formel." | Blau, Violett, Cyan | Sigille, Ketten, geordnete Kreise |
| **sunweaver** | „Die Sonne trägt viele Gesichter." | Gold, Regenbogen, Pfirsich | strahlend, gläsern, gleißend |
| **hexweaver** | „Alles verfault." | Giftgrün, Magenta, Grauviolett | kriechend, nadelscharf, Rauch |

**Fünf Regeln, damit nie zwei Fähigkeiten gleich aussehen:**

1. **Ein Signature-Detail pro Fähigkeit.** Jede hat genau *eine* Eigenheit, die nur sie
   hat (Rückflug, Rückwärtsring, gegenläufige Drehung, stehender Kranz …).
2. **Nachbarslot = anderes Material.** Slot 1–6 eines Kits benutzen nie zweimal
   dasselbe Material (Klinge, Bolzen, Staub, Licht, Rauch, Glas, Kette …).
3. **Farbe nie doppelt im Kit.** Die Baum-Rampe liefert 6 klar getrennte Töne.
4. **Icon = Silhouette, Cast = Bewegung.** Beides muss dasselbe erzählen: ein
   Mauer-Icon darf keinen Bolzen werfen.
5. **Heilung ist nicht automatisch grün.** Heilung ist *aufsteigend*; die Farbe kommt
   aus dem Baum (Bernstein bei ironclad, Perlmutt bei dawnpriest).

## 3. Die 24 Kits im Detail

Lesart: **Icon** = was der Strich auf dem Knopf zeichnet · **Cast** = der Ablauf im
3D-Bild (N1–N12 = Zutat aus Kapitel 1.2) · **Signature** = das Detail, das nur diese
Fähigkeit hat.

### 3.1 wayfarer · marksman — „Ein Pfeil, ein Loch"

*Rezept:* Gold + Altweiß, alles fliegt, nichts bleibt lange liegen. Zutaten: N2 Splitter, N6 Spur.

**1 · Piercing Shot**
- *Icon:* Pfeil mit Widerhaken, zwei Windstriche am Schaft.
- *Cast:* 0,2 s Anspann-Glow in der Hand, dann schießt ein spitzer Bolzen mit **Stern an der Spitze** los; dahinter bleibt eine dünne Rauchlinie (N6 Spur).
- *Signature:* Am Einschlag klappt ein kleiner Ring auf — wie ein Einschussloch.

**2 · Barbed Tips**
- *Icon:* drei kleine Widerhaken-Nadeln im Fächer.
- *Cast:* drei **gestreckte** Nadeln (N2 Splitter) fliegen leicht gefächert und bohren sich in den Boden.
- *Signature:* die drei Dornen bleiben 0,6 s stecken (N4 Narben) und zucken einmal.

**3 · Nimble Footwork**
- *Icon:* Fuß mit drei Windstrichen.
- *Cast:* der Held springt seitwärts, vier Afterimage-Ringe (N6 Spur) + eine Staubwolke am Startpunkt.
- *Signature:* wo er stand, schwebt eine **weiße Feder** (ein Glow, N10 zweite Farbe) und sinkt langsam.

**4 · Double Tap**
- *Icon:* zwei Pfeile über Kreuz.
- *Cast:* zwei Bolzen mit 0,12 s Versatz, jeder mit eigenem Stern.
- *Signature:* der zweite Bolzen fliegt exakt in die erste Einschlagstelle — Doppelloch.

**5 · Headhunter**
- *Icon:* Pfeil, der in einen Kreis (Auge) trifft.
- *Cast:* lange Anspann-Phase 0,4 s (Glow wächst, Held kniet), dann ein **sehr dünner** Bolzen, der schnurgerade fliegt.
- *Signature:* beim Treffer blitzt ein doppelter Stern — und der Zielring ist doppelt so groß.

**6 · Starfall Volley**
- *Icon:* zwölf kurze Pfeile als Sternenkranz.
- *Cast:* ein Kranz aus 12 Glows (N8) steigt 1,5 m auf, dann regnen 12 Sternsplitter (N2) schräg herab.
- *Signature:* wo sie landen, bleibt je ein goldener Ring (N4) — ein Feld aus Ringen.

### 3.2 wayfarer · trapper — „Der Boden ist eine Falle"

*Rezept:* Moosgrün + Giftgelb, alles kriecht am Boden. Zutaten: N11 Boden-Ader, N6 Spur, N4 Narbe.

**1 · Venomous Edge**
- *Icon:* Messer mit einem Tropfen an der Spitze.
- *Cast:* kurze giftgrüne Sichel, danach fallen drei Tropfen-Glows **nach unten**.
- *Signature:* am Boden bleibt eine giftgrüne Narbe (N4), die 1,2 s nachglüht.

**2 · Thorn Volley**
- *Icon:* drei Dornen, die aus einem Kreis wachsen.
- *Cast:* vier Dornen (N2 Splitter) schießen im Fächer nach vorn, jeder mit kleinem Ring am Aufprallpunkt.
- *Signature:* die Dornen bleiben als **Nadelreihe** 0,8 s im Boden (N6 Spur).

**3 · Evasive Roll**
- *Icon:* Kreis mit Pfeil daran — eine Rolle.
- *Cast:* der Held rollt, Ringe werden zu einem Staubknäuel.
- *Signature:* die Staubwolke bleibt am **Startpunkt** stehen, nicht am Ziel.

**4 · Chain Snare**
- *Icon:* Schlinge mit Knoten.
- *Cast:* ein grüner Ring läuft über den Boden und zieht eine Schnur hinter sich her; an jedem Ziel schnappt eine kleine Schlinge zu.
- *Signature:* die Schlingen **ziehen sich zu** (N4, Ring schrumpft) statt zu verpuffen.

**5 · Explosive Payload**
- *Icon:* Falle mit brennender Zündschnur.
- *Cast:* ein Glow-Bolzen fliegt, am Ziel platzt eine Rauchwolke + Feuerring.
- *Signature:* **Doppel-Explosion** — 0,15 s später eine zweite, kleinere und rötere Wolke.

**6 · Apex Stampede**
- *Icon:* Klauensichel mit Hufspur dahinter.
- *Cast:* vier Klauensicheln fegen nacheinander im Viertelkreis, der Boden zittert (Ringe).
- *Signature:* fünf Pfotenabdrücke (N6) bleiben im Boden, ausgerichtet in Laufrichtung.

### 3.3 wayfarer · skirmisher — „Schneiden und weg sein"

*Rezept:* Altweiß + Eisblau, alles ist eine Linie, fast kein Glow. Zutaten: N9 Achse, N6 Spur, N3 Sog.

**1 · Quickstrike**
- *Icon:* kurze Klinge mit Windhaken.
- *Cast:* eine einzelne Sichel, sehr schnell (0,18 s), ohne Ring am Boden.
- *Signature:* nur ein **weißer Strich** in der Luft bleibt stehen (gestreckter Stern), kein Licht.

**2 · Rending Strikes**
- *Icon:* drei parallele Kratzer.
- *Cast:* drei Sicheln mit 0,06 s Versatz — wie drei Kratzer.
- *Signature:* die Kratzer bleiben 0,25 s als drei dünne Linien in der Luft.

**3 · Slippery Step**
- *Icon:* Schlittschuhkufe mit Spur.
- *Cast:* der Held gleitet, eine **lange gerade** Lichtspur statt Ringe, Staub nur an den Füßen.
- *Signature:* die Spur ist eine Gerade — kein einziger Ring.

**4 · Flurry Combo**
- *Icon:* zwei gekreuzte Klingen mit kleiner „2".
- *Cast:* Sichel vor, Sichel zurück — zwei Bögen, die entgegengesetzt schwingen.
- *Signature:* der zweite Hieb kommt als **Rückhand** von hinten am Helden vorbei.

**5 · Hit and Run**
- *Icon:* Klinge plus Pfeil, der nach hinten zeigt.
- *Cast:* kurzer Hieb, sofort ein Sprung nach hinten mit Afterimages.
- *Signature:* der Held landet mit dem Rücken zum Ziel; am Trefferpunkt bleibt ein einzelner Glow.

**6 · Tempest Blitz**
- *Icon:* Wirbel aus vier Klingen.
- *Cast:* ein Kranz aus fünf Sicheln (N8) dreht sich 1,4 s um den Helden.
- *Signature:* der Wirbel zieht Staub von **außen nach innen** (N3 Sog) — der Held ist der Schluckloch-Mittelpunkt.

### 3.4 spellsword · bladeweaver — „Die Klinge ist der Zauber"

*Rezept:* reines Silber, Metall statt Magie, Funken statt Rauch. Zutaten: N9 Achse, N10 Doppelfarbe.

**1 · Sharp Edge**
- *Icon:* glatte Klinge mit einem Funken.
- *Cast:* eine reine silberne Sichel, ohne Glow, ohne Staub.
- *Signature:* am Ziel springt ein einzelner Funken (Stern) ab.

**2 · Blade Flurry**
- *Icon:* Fächer aus drei Klingen.
- *Cast:* drei Sicheln **gleichzeitig** in drei verschiedene Richtungen.
- *Signature:* alle drei starten im exakt gleichen Bild — Fächer, nicht Nacheinander.

**3 · Parry Guard**
- *Icon:* zwei Klingen, die sich kreuzen (X).
- *Cast:* zwei Sicheln kreuzen sich vor dem Helden, dazwischen eine kleine Blase.
- *Signature:* im Kreuzungspunkt blitzt ein **metallischer** Stern — kein grünes Heil-Licht.

**4 · Deep Gash**
- *Icon:* Klinge mit gezackter Schneide.
- *Cast:* eine schwere, langsame Sichel (0,35 s) mit einer roten Spur hinterher.
- *Signature:* am Ziel bleibt eine klaffende Narbe (N4), die nach innen zusammenläuft.

**5 · Executioner**
- *Icon:* Fallbeil-Klinge.
- *Cast:* die Sichel kommt **von oben** (N9 senkrechte Achse) und schlägt nach unten durch.
- *Signature:* am Boden nur ein Staubring, kein Glow — stumpf und endgültig.

**6 · Severing Tempest**
- *Icon:* sechs Klingen im Kreis mit einem Riss.
- *Cast:* sechs Sicheln im Kreis, dann ein dünner Strahl zum weitesten Ziel.
- *Signature:* alle Sicheln laufen in einer **Spirale nach innen** zusammen.

### 3.5 spellsword · spellblade — „Geladene Klinge, geladener Zauber"

*Rezept:* Stahl + Violett-Orange, alles ist aufgeladen, Funken springen über. Zutaten: N10 Doppelfarbe, N1 Sigill.

**1 · Charged Strike**
- *Icon:* Klinge mit Blitz am Griff.
- *Cast:* zwei Funkenspitzen (Sterne) laufen am Schwert entlang nach vorn, dann treffen Sichel **und** Bolzen gleichzeitig ein.
- *Signature:* zweifarbig — Stahlkern mit violettem Rand (N10).

**2 · Elemental Infusion**
- *Icon:* Klinge, die in einer Flamme steckt.
- *Cast:* drei Glow-Bolzen mit glühendem Feuerkern.
- *Signature:* jeder Bolzen hinterlässt einen **Rauchkringel** am Ziel (Ring + Puff, kein reiner Treffer).

**3 · Spell Ward**
- *Icon:* Schild mit Runenrand.
- *Cast:* Blase + Sigill-Scheibe am Boden (N1).
- *Signature:* die Sigill-Scheibe dreht sich einmal **ganz herum**, bevor sie verblasst.

**4 · Arcane Burn**
- *Icon:* Flamme mit eingebranntem Runenzeichen.
- *Cast:* violetter Strahl zum Ziel, am Einschlag brennt eine Puff-Wolke auf.
- *Signature:* der Strahl bleibt 0,4 s stehen und **dünnt dabei aus** — er verbrennt, statt zu verblassen.

**5 · Arcane Echo**
- *Icon:* zwei Wellen hintereinander.
- *Cast:* derselbe Bolzen wird zweimal geschickt, der zweite ist durchsichtig.
- *Signature:* der Echo-Bolzen fliegt einen **höheren Bogen** als der erste — man sieht sofort, welcher der Nachzügler ist.

**6 · Astral Cataclysm**
- *Icon:* Sternenkern mit zwei Ringen.
- *Cast:* Nova-Schale + drei Sigill-Ringe (N1) übereinander.
- *Signature:* Sterne fallen von oben **herab**, nicht nur Speichen nach außen.

### 3.6 spellsword · battledancer — „Der Kampf ist ein Takt"

*Rezept:* Türkis, alles ist eine Kurve, alles wiederholt sich im Rhythmus. Zutaten: N8 Kranz, N10 Doppelfarbe.

**1 · Whirling Haste**
- *Icon:* Klinge in einem halben Kreis.
- *Cast:* eine kurze, schnelle türkise Sichel (0,15 s).
- *Signature:* ein Türkis-Glow bleibt 0,4 s als **Nachhall** am Helden hängen.

**2 · Whirlwind Edge**
- *Icon:* Spirale mit Klinge daran.
- *Cast:* ein Ring läuft nach außen, fünf Sicheln sitzen auf der Ringlinie (N8).
- *Signature:* der Ring **dreht sich mit** — die Sicheln wandern im Kreis mit.

**3 · Quickstep**
- *Icon:* Fuß mit zwei Kreisen.
- *Cast:* Tanzschritt, drei kleine Ringe folgen dem Weg.
- *Signature:* die Ringe bilden eine **S-Kurve**, keine Gerade.

**4 · Footwork Rhythm**
- *Icon:* Note mit Klinge.
- *Cast:* zwei Sicheln im Takt (0,2 s Abstand), dazwischen ein kleiner Ring.
- *Signature:* der Ring **pulsiert dreimal** wie ein Metronom.

**5 · Dance of Blades**
- *Icon:* drei Klingen sternförmig.
- *Cast:* drei Sicheln kreisen um den Helden.
- *Signature:* die Sicheln bleiben 0,5 s als **Sternmuster** in der Luft stehen, dann verblassen sie gemeinsam.

**6 · Phantom Blade Waltz**
- *Icon:* vier Klingen plus ein Schattenpartner.
- *Cast:* acht Sicheln in drei Runden, dazwischen sechs Glow-Afterimages auf Kreisbahn.
- *Signature:* ein zweiter, dunklerer Ring wirbelt mit — der **Doppelgänger** tanzt mit.

### 3.7 ironclad · bulwark — „Die Mauer läuft mit"

*Rezept:* Steinblau + Grau, kein Glanz, dafür Staub und Gewicht. Zutaten: N7 Vorhang, N4 Narbe, N9 Achse.

**1 · Heavy Bash**
- *Icon:* Schildkante, die zuschlägt.
- *Cast:* keine Sichel — ein Ring schlägt **senkrecht** nach vorn (N9), Staub spritzt seitlich weg.
- *Signature:* kein Leuchten, nur Staub — der Schlag klingt dumpf.

**2 · Phalanx Wall**
- *Icon:* drei Schildkanten nebeneinander.
- *Cast:* Vorhang aus sechs Rauchpuffs in einer Reihe vor dem Helden (N7).
- *Signature:* die Wand **steht** 0,5 s und fällt dann in sich zusammen.

**3 · Stonewall**
- *Icon:* drei versetzte Quader mit Mörtelfuge.
- *Cast:* drei Steinquader schieben sich aus dem Boden (platt gedrückte Kugeln), Kies rieselt nach.
- *Signature:* kein Leuchten — nur rieselnder Kies (kleine Puffs) und ein dumpfer Staubring.

**4 · Enduring Heart**
- *Icon:* Herz mit einem Steinriss.
- *Cast:* ein Ring zieht sich von außen nach innen (N4), ein Glow bleibt tief am Boden.
- *Signature:* der Ring ist **stahlblau statt grün** — Standhaftigkeit, nicht Heilung.

**5 · Rebounding Shield**
- *Icon:* Schild mit zurückfederndem Pfeil.
- *Cast:* ein Ring prallt vom Ziel zum Helden zurück.
- *Signature:* der Ring läuft **rückwärts** — er wird kleiner statt größer.

**6 · Citadel Aegis**
- *Icon:* Burgmauer mit einem Turm.
- *Cast:* Blase + Vorhang aus Steinpuffs im Kreis + vier Quader.
- *Signature:* die Quader bleiben 1 s als **Mauer** stehen, dann sinken sie ab.

### 3.8 ironclad · juggernaut — „Der Boden zittert vor mir"

*Rezept:* Rostbraun + Ocker, alles ist Staub, alles bebt. Zutaten: N7 Vorhang, N4 Narbe, N2 Splitter.

**1 · Crushing Might**
- *Icon:* Faust mit Rissen.
- *Cast:* eine Sichel **aus Staub** (grauer Bogen) und ein Bodenriss darunter.
- *Signature:* die Sichel ist staubig statt glänzend — man sieht keine Klinge.

**2 · Spiked Retaliation**
- *Icon:* Schild mit Dornen nach außen.
- *Cast:* sechs kurze, dicke Strahlen schießen aus dem Helden nach außen.
- *Signature:* die Stacheln sind **kurz und dick**, keine dünnen Lichtstrahlen.

**3 · Titan Stamina**
- *Icon:* Berg mit Atemwolke.
- *Cast:* ein Ring aus Rauch steigt am Helden auf, ohne zu leuchten.
- *Signature:* **drei Atemwolken** in 0,6 s — wie Keuchen nach einem Schlag.

**4 · Seismic Slam**
- *Icon:* Boden mit einem Sprung darin.
- *Cast:* drei Ringe nacheinander, Steine (Puffs) hüpfen auf.
- *Signature:* die Ringe sind **oval gestaucht** — ein Beben, kein sauberer Kreis.

**5 · Second Breath**
- *Icon:* zwei Herzen (oder zwei Lungenflügel).
- *Cast:* zwei Glow-Ringe steigen von unten nach oben.
- *Signature:* der zweite Ring kommt 0,25 s später und ist **größer** — der zweite Atemzug.

**6 · Earthshatter Colossus**
- *Icon:* Riese mit gesprengtem Boden.
- *Cast:* Nova-Schale aus Staub + acht Splitter (N2) schießen nach oben.
- *Signature:* nach der Welle bleibt ein **Krater-Ring** (N4) 1,5 s liegen.

### 3.9 ironclad · runeguard — „Schutz ist eine Formel"

*Rezept:* Bernstein + Dunkelblau, alles hat einen Sigill-Rand. Zutaten: N1 Sigill, N5 Kette, N4 Narbe.

**1 · Runic Force**
- *Icon:* eine Rune, die glüht.
- *Cast:* eine Sichel mit einem Sigill-Ring davor (N1).
- *Signature:* das Sigill ist ein **Viereck** (vier Bögen), kein runder Kreis.

**2 · Arcane Counter**
- *Icon:* Sigill mit einem zurückgeworfenen Bolzen.
- *Cast:* ein Ring öffnet sich, danach fliegen Glows nach außen.
- *Signature:* die Quelle ist der **Ring**, nicht der Held — die Glows starten am Ring.

**3 · Lifebind Rune**
- *Icon:* Rune mit einem Lebensfaden daran.
- *Cast:* Sigill-Scheibe am Boden, sechs Glows steigen in einer Spirale auf.
- *Signature:* die Glows sind **bernsteinfarben statt grün** und drehen sich beim Steigen.

**4 · Sigil Resonance**
- *Icon:* zwei Sigille, die sich überlagern.
- *Cast:* zwei Sigill-Ringe übereinander.
- *Signature:* sie drehen **gegenläufig** — der eine links, der andere rechts.

**5 · Iron Sanctuary**
- *Icon:* Sigill mit einem Schild als Kern.
- *Cast:* Blase + Sigill-Scheibe darunter.
- *Signature:* die Blase bleibt 0,8 s und **pumpt zweimal** (pulsiert), statt einmal zu platzen.

**6 · Aegis of the Ancients**
- *Icon:* vier Sigille im Kreis um einen Kern.
- *Cast:* vier Sigill-Ringe im Kreis, dann ein großer Strahl nach oben.
- *Signature:* die Sigille werden mit **Strahlen verbunden** (N5) — ein Netz, kein Stern.

### 3.10 dawnpriest · dawnlight — „Licht heilt leise"

*Rezept:* Weißgold + Morgenrot, alles steigt langsam auf. Zutaten: N8 Kranz, N5 Kette, N3 Sog.

**1 · Radiant Touch**
- *Icon:* offene Hand mit einem Lichtpunkt darüber.
- *Cast:* ein einzelner Glow wächst über dem Helden (pop), kein Ring am Boden.
- *Signature:* das Licht kommt **von oben** — keine Bodensonne.

**2 · Circle of Dawn**
- *Icon:* Sonnenaufgang über einem Kreis.
- *Cast:* ein Ring läuft nach außen, sechs kleine Sterne sitzen am Rand.
- *Signature:* der Ring ist ein **Halbkreisbogen**, kein voller Kreis.

**3 · Renewing Prayer**
- *Icon:* gefaltete Hände mit einem Strahl nach oben.
- *Cast:* sieben Glows steigen sehr langsam (1,2 s).
- *Signature:* sie steigen **sehr hoch** (2,2 m) — ein Gebet, kein Kampfzauber.

**4 · Chain Blessing**
- *Icon:* drei Lichtpunkte, mit einer Linie verbunden.
- *Cast:* Kette (N5) — das Licht springt vom Helden zum ersten Ziel, dann weiter.
- *Signature:* der Sprung geht **Ziel → Ziel**, nicht vom Helden aus.

**5 · Critical Grace**
- *Icon:* Sonnenstrahl mit einer Sichel daran.
- *Cast:* ein kurzer Strahl mit Stern an der Spitze.
- *Signature:* der Strahl ist **zweifarbig** — goldener Kern, roséfarbener Rand.

**6 · Hymn of First Light**
- *Icon:* Note in einem Sonnenkranz.
- *Cast:* ein Kranz aus acht Sternen (N8) steigt auf, dazu ein weicher Ring.
- *Signature:* die Sterne bleiben als **Kranz 1 s in der Luft** stehen, statt zu verpuffen.

### 3.11 dawnpriest · graceward — „Schutz ist perlweiß"

*Rezept:* Perlmutt + Silber, alles bildet einen Panzer um den Helden. Zutaten: N3 Sog, N4 Narbe, N9 Achse.

**1 · Aegis of Dawn**
- *Icon:* Schild mit einem Sonnenriss.
- *Cast:* Blase in Perlweiß + ein Ring, der von innen nach außen läuft.
- *Signature:* die Blase ist **oval** — höher als breit, wie ein Ei.

**2 · Protective Bloom**
- *Icon:* Blüte aus sechs Blättern.
- *Cast:* sechs Glows öffnen sich wie Blütenblätter.
- *Signature:* alle starten **im Mittelpunkt** und fahren radial auseinander — eine Blüte, kein Kreis.

**3 · Vesper Plate**
- *Icon:* Rüstungsplatte mit Abendstern.
- *Cast:* vier kurze Strahlen legen sich wie Platten um den Helden.
- *Signature:* die Strahlen sind **kurz und dick** und bleiben 0,4 s stehen.

**4 · Sanctuary Heart**
- *Icon:* Herz in einem Kreis aus Punkten.
- *Cast:* acht Glows stehen im Kreis und wandern nach innen (N3 Sog).
- *Signature:* **Sog nach innen** statt Aufsteigen — die Heilung kommt zu ihm.

**5 · Steadfast Cover**
- *Icon:* Sonne hinter einem Schild.
- *Cast:* ein Ring stellt sich senkrecht vor den Helden (N9).
- *Signature:* der Ring steht wie eine **Scheibe** in der Luft und kippt dann um.

**6 · Sanctum of Dawn**
- *Icon:* Kuppel mit einer Sonne darin.
- *Cast:* Blase + Kranz aus zehn Sternen + ein Ring.
- *Signature:* die Kuppel **sinkt langsam** auf den Boden (die Blase schrumpft).

### 3.12 dawnpriest · daybreak — „Der Tag bricht an"

*Rezept:* Goldorange + Rosé, alles geht nach oben, alles glüht nach. Zutaten: N9 Achse, N10 Doppelfarbe, N8 Kranz.

**1 · Luminous Blessing**
- *Icon:* ein einzelner Strahl, der von oben kommt.
- *Cast:* ein Strahl fällt senkrecht von oben auf den Helden (N9).
- *Signature:* der Strahl kommt **von oben**, nicht aus der Hand.

**2 · Lingering Light**
- *Icon:* zwei Ringe, der zweite blasser.
- *Cast:* ein Ring, 0,6 s später ein zweiter, sehr schwacher Ring.
- *Signature:* das **Nachglühen** ist der ganze Zauber.

**3 · Dawn Crit**
- *Icon:* Sonne mit einem Blitz.
- *Cast:* Sonnenstrahl + Stern, sehr schnell (0,12 s).
- *Signature:* der Stern ist **doppelt** — zwei Sterne exakt übereinander.

**4 · Serene Renewal**
- *Icon:* Mond und Sonne zugleich.
- *Cast:* fünf Glows steigen, zwei fallen.
- *Signature:* **gemischte Richtungen** — man sieht, dass es kein reiner Heilzauber ist.

**5 · Fervor Blessing**
- *Icon:* Sonne mit glühendem Kern.
- *Cast:* ein Glow wächst auf und wechselt dabei die Farbe.
- *Signature:* **Farbwechsel** von Gold zu Orange (N10) — die Glut nimmt zu.

**6 · Solar Ascension**
- *Icon:* Sonne, die über dem Horizont aufgeht.
- *Cast:* neun Strahlen nach oben, dann eine Nova-Schale.
- *Signature:* alles geht nach **oben** — nichts verteilt sich einfach im Kreis.

### 3.13 beastcaller · wild-pack — „Das Rudel beißt zuerst"

*Rezept:* Bernstein + Fellbraun, alles huscht im Rudel, alles hinterlässt Spuren. Zutaten: N6 Spur, N3 Sog, N7 Vorhang.

**1 · Feral Claws**
- *Icon:* drei Krallen.
- *Cast:* eine Sichel, Staub an den Füßen.
- *Signature:* die Sichel ist **dreifach gezackt** — drei Sterne sitzen auf ihrer Linie.

**2 · Pack Frenzy**
- *Icon:* drei Klauen im Rudel versetzt.
- *Cast:* drei Sicheln huschen im Bogen um den Helden.
- *Signature:* vier **Pfotenabdrücke** (N6) bleiben im Boden, in Laufrichtung.

**3 · Hunter's Bond**
- *Icon:* zwei Klauen mit einem Band dazwischen.
- *Cast:* zwei Glows fliegen von außen zum Helden (N3 Sog).
- *Signature:* das Band **zieht sich zusammen** — die Heilung kommt aus dem Rudel.

**4 · Alpha Roar**
- *Icon:* aufgerissenes Maul mit Schallkegel.
- *Cast:* drei Ringe laufen nacheinander nach vorn, kein Strahl.
- *Signature:* die Ringe werden größer **und schwächer** — Schall, kein Licht.

**5 · Rending Pack**
- *Icon:* vier Klauen im Kreis.
- *Cast:* vier Sicheln aus vier Richtungen auf dasselbe Ziel.
- *Signature:* alle vier kommen aus **verschiedenen Himmelsrichtungen** — man sieht das Rudel.

**6 · Stampede of the Wilds**
- *Icon:* Huf, Klaue und Staubwolke.
- *Cast:* Staubvorhang (N7) vor dem Helden, sechs Klauensicheln fegen über den Boden.
- *Signature:* die Sicheln liegen **flach** (N9) — wie Hufe, nicht wie Klingen.

### 3.14 beastcaller · spiritbond — „Der Geist läuft neben dir"

*Rezept:* Türkis + Elfenbein, alles ist halbdurchsichtig, alles wabert. Zutaten: N5 Kette, N3 Sog, N8 Kranz.

**1 · Astral Fang**
- *Icon:* Geisterzahn mit Schweif.
- *Cast:* eine Sichel, halb durchsichtig.
- *Signature:* eine **zweite Geister-Sichel** läuft versetzt mit — ein Echo des Bisses.

**2 · Spirit Surge**
- *Icon:* Geist mit zwei ausgestreckten Armen.
- *Cast:* zwei Glows fliegen in einer Wellenlinie zum Ziel.
- *Signature:* die Flugbahn ist eine **Sinuswelle**, keine Gerade.

**3 · Mending Bond**
- *Icon:* zwei Hände, die einen Lichtfaden halten.
- *Cast:* ein Faden (Strahl) geht vom Helden nach oben, danach steigen Glows.
- *Signature:* der Strahl **bleibt als Faden** stehen, statt zu verschwinden.

**4 · Echoing Call**
- *Icon:* Rufzeichen aus Ringen.
- *Cast:* fünf Ringe nacheinander, jeder schwächer.
- *Signature:* die Ringe sind **versetzt** statt zentriert — ein Echo, kein Kreis.

**5 · Soul Link**
- *Icon:* zwei Ringe mit einer Linie verbunden.
- *Cast:* zwei Ringe werden mit einer Linie verbunden (N5).
- *Signature:* die Linie bleibt 0,6 s und **flackert** dabei.

**6 · Avatar of the Wild**
- *Icon:* Geisttier mit Kranz.
- *Cast:* Nova + Kranz aus zehn Geister-Glows + sechs Strahlen.
- *Signature:* die Glows sind **halbtransparent und wabern** beim Steigen (kein kerniges Leuchten).

### 3.15 beastcaller · primal-warden — „Das Urtier schläft nicht"

*Rezept:* Moosgrün + Rinde, alles ist schwer und pflanzlich. Zutaten: N11 Boden-Ader, N9 Achse, N7 Vorhang.

**1 · Crushing Maw**
- *Icon:* Maul mit Zähnen.
- *Cast:* zwei Sicheln gegeneinander — eine von oben, eine von unten.
- *Signature:* die Sicheln **schnappen zusammen** (entgegengesetzter Schwung).

**2 · Thorny Hide**
- *Icon:* Fell mit Dornen.
- *Cast:* acht kurze Stachelstrahlen schießen aus dem Helden.
- *Signature:* die Stacheln kommen in **zwei Wellen** — erst oben, dann unten.

**3 · Hearty Roost**
- *Icon:* Nest mit einem Ei.
- *Cast:* ein Ring am Boden, vier Glows kreisen darüber.
- *Signature:* die Glows **kreisen** (statt zu steigen) — Wärme, kein Lichtstrahl.

**4 · Earthen Grip**
- *Icon:* Wurzelhand, die aus dem Boden greift.
- *Cast:* fünf Rauchpuffs schieben sich flach aus dem Boden nach oben (N11).
- *Signature:* die Puffs bleiben **klein und flach** — Wurzeln, keine Rauchwolke.

**5 · Ancient Bulwark**
- *Icon:* Baumstamm als Schild.
- *Cast:* Blase + vier Rindenstücke (Sterne in Grün).
- *Signature:* die Blase ist **grün**, nicht blau — Rinde statt Magie.

**6 · Colossal Ancient**
- *Icon:* Baumriese mit Wurzelwerk.
- *Cast:* Nova + acht Wurzel-Ringe, die nach außen kriechen (N11).
- *Signature:* die Ringe kriechen **langsam und unregelmäßig** — kein sauberer Kreis.

### 3.16 spellbinder · hexcraft — „Jeder Fluch ist eine Formel"

*Rezept:* Violett + Giftgrün, alles ist Nadel oder Sigill. Zutaten: N1 Sigill, N2 Splitter, N4 Narbe.

**1 · Focused Hex**
- *Icon:* Nadel mit einem Auge im Öhr.
- *Cast:* ein dünner dunkler Bolzen, sehr schnell.
- *Signature:* der Bolzen ist **nadelförmig** (gestreckter Stern), kein Glow.

**2 · Contagion Seal**
- *Icon:* Sigill mit vier Punkten.
- *Cast:* ein Sigill (N1) erscheint, danach kriecht Rauch heraus.
- *Signature:* das Sigill erscheint **am Ziel**, nicht am Helden.

**3 · Warded Robes**
- *Icon:* Stoff mit Stickerei.
- *Cast:* vier Rauchpuffs legen sich wie ein Umhang um den Helden.
- *Signature:* **Rauch statt Blase** — kein Lichtpanzer.

**4 · Ruinous Seal**
- *Icon:* zerbrochenes Sigill.
- *Cast:* Sigill + ein Riss-Strahl zum Ziel.
- *Signature:* das Sigill **zerbricht** — zwei Bögen kippen auseinander.

**5 · Lingering Curse**
- *Icon:* drei Nadeln, die in der Luft hängen.
- *Cast:* drei Nadeln bleiben stehen und tropfen Rauch.
- *Signature:* die Nadeln **hängen 0,8 s** und tropfen weiter, statt zu verschwinden.

**6 · Grand Annulment**
- *Icon:* großes Sigill, das sich schließt.
- *Cast:* drei Sigill-Ringe schließen sich (N4), dann bricht eine Nova heraus.
- *Signature:* erst zieht **alles nach innen**, dann platzt es — Umkehrung des Aufbaus.

### 3.17 spellbinder · wardbind — „Alles wird gefesselt"

*Rezept:* Blau + Silber, alles ist Kette, Schloss oder Sigill. Zutaten: N5 Kette, N1 Sigill, N2 Splitter.

**1 · Pinpoint Glyph**
- *Icon:* Kreuz mit einer Glyphe in der Mitte.
- *Cast:* ein kleiner Strahl zum Ziel, dort bleibt ein Sigill.
- *Signature:* das Sigill ist ein **Kreuz** aus zwei Bögen (N9), kein Ring.

**2 · Binding Chains**
- *Icon:* Kette mit drei Gliedern.
- *Cast:* Kette (N5) springt von Ziel zu Ziel.
- *Signature:* fünf Ziele, vier Sprünge — man sieht die Kette **wandern**.

**3 · Arcane Guard**
- *Icon:* Schloss mit Schild.
- *Cast:* Blase + zwei kurze Kettenstrahlen.
- *Signature:* die Ketten **hängen nach unten** (geneigt) — sie halten, sie schießen nicht.

**4 · Shattering Bind**
- *Icon:* Kette, die in der Mitte reißt.
- *Cast:* ein Ring + Splitter (N2) nach außen.
- *Signature:* die Splitter fliegen **eckig** und kantig, nicht als runde Glows.

**5 · Chain Lockdown**
- *Icon:* Kette, die sich um einen Anker legt.
- *Cast:* Kette über mehrere Ziele, das letzte Glied schnappt zu.
- *Signature:* das letzte Kettenglied hinterlässt ein **Sigill** (N1) am Boden.

**6 · Sanctum of Stasis**
- *Icon:* Kristallkäfig.
- *Cast:* Nova + Froststrahlen in sechs Richtungen, danach friert alles.
- *Signature:* am Ende steht ein Ring aus Sternen **still** — hartes Ende statt Verblassen.

### 3.18 spellbinder · arcane-boon — „Jede Geste schwingt nach"

*Rezept:* Cyan + Weiß, alles wiederholt sich und wird stärker. Zutaten: N1 Sigill, N3 Sog, N10 Doppelfarbe.

**1 · Inspired Ward**
- *Icon:* aufgeschlagenes Buch mit einer Rune.
- *Cast:* ein Sigill am Boden, ein Glow steigt auf.
- *Signature:* das Sigill ist aus **Sternen** gezeichnet, nicht aus Glows.

**2 · Amplified Boon**
- *Icon:* zwei Pfeile nach oben, der zweite dicker.
- *Cast:* zwei Glows, der zweite ist deutlich größer.
- *Signature:* der zweite Glow ist **1,6× so groß** — Verstärkung ist sichtbar.

**3 · Renewing Sigil**
- *Icon:* Sigill mit Spirale darin.
- *Cast:* Sigill + sechs Glows in einer Spirale.
- *Signature:* die Glows steigen **spiralförmig** (starker Drift), nicht gerade.

**4 · Echoing Boon**
- *Icon:* Sigill mit einem Echo-Ring dahinter.
- *Cast:* drei Sigille nacheinander, jedes kleiner.
- *Signature:* jedes Sigill kommt 0,15 s später **und kleiner** — die Verzögerung ist die Botschaft.

**5 · Protective Mantle**
- *Icon:* Mantel, mit Sigillen besetzt.
- *Cast:* Blase + sechs Sigillpunkte auf der Blasenoberfläche.
- *Signature:* die Punkte sitzen **auf** der Blase und wandern mit ihr.

**6 · Arcane Convergence**
- *Icon:* viele Linien, die in einem Punkt zusammenlaufen.
- *Cast:* zehn Glows fliegen von außen nach innen (N3), dann bricht eine Nova heraus.
- *Signature:* erst **Sog nach innen**, dann Ausbruch.

### 3.19 sunweaver · radiance — „Die Sonne trägt viele Gesichter"

*Rezept:* Gold + Warmweiß, alles strahlt und bleibt kurz stehen. Zutaten: N8 Kranz, N10 Doppelfarbe.

**1 · Solar Light**
- *Icon:* kleine Sonne mit acht Strahlen.
- *Cast:* ein Glow wächst auf und bleibt.
- *Signature:* der Glow **bleibt 1 s stehen** — kein Ring, kein Verpuffen.

**2 · Guiding Ray**
- *Icon:* Strahl mit Pfeilspitze.
- *Cast:* drei Strahlen, leicht gefächert.
- *Signature:* die Strahlen sind **leicht gebogen** — sie zeigen, sie schießen nicht.

**3 · Warmth Over Time**
- *Icon:* Sonne mit langem Schweif.
- *Cast:* fünf Glows steigen langsam auf.
- *Signature:* sie starten **nicht gleichzeitig** (0,2 s Versatz) — Wärme kommt in Wellen.

**4 · Refracted Light**
- *Icon:* Prisma mit drei austretenden Strahlen.
- *Cast:* ein Strahl hinein, drei Strahlen heraus.
- *Signature:* der Strahl **teilt sich sichtbar** am Ziel.

**5 · Merciful Glow**
- *Icon:* offene Hand mit warmem Licht.
- *Cast:* ein Ring läuft von innen nach außen.
- *Signature:* der Ring wächst **aus dem Helden heraus**, nicht aus dem Boden.

**6 · Corona of Dawn**
- *Icon:* Sonnenkrone.
- *Cast:* Kranz aus zwölf Glows + Strahlen nach oben.
- *Signature:* der Kranz **dreht sich einmal** ganz herum, bevor er verblasst.

### 3.20 sunweaver · prismward — „Licht in Scheiben"

*Rezept:* Regenbogen + Glas, alles ist Kristall und bricht sich. Zutaten: N2 Splitter, N10 Doppelfarbe, N4 Narbe.

**1 · Prismatic Aegis**
- *Icon:* sechseckiger Kristall.
- *Cast:* Blase in drei Farben übereinander (N10).
- *Signature:* die Blase **wechselt die Farbe** — drei Schichten, die durchlaufen.

**2 · Prism Burst**
- *Icon:* Kristall, der zerbirst.
- *Cast:* acht Splitter (N2) schießen nach außen.
- *Signature:* die Splitter **drehen sich** beim Fliegen (Spin), sie trudeln.

**3 · Crystal Mail**
- *Icon:* Kettenhemd aus Rauten.
- *Cast:* sechs kurze Strahlen bilden ein Rautenmuster um den Helden.
- *Signature:* die Strahlen sind **sehr dünn und kurz** — ein Muster, kein Angriff.

**4 · Sanctuary Health**
- *Icon:* Kristallherz.
- *Cast:* drei Ringe laufen nach innen (N4).
- *Signature:* alle drei schrumpfen **gleichzeitig** — ein einziger Schließvorgang.

**5 · Refractive Guard**
- *Icon:* Prisma-Schild.
- *Cast:* ein Ring verwandelt sich in einen Strahl.
- *Signature:* der **Übergang Ring → Strahl** ist in einem Effekt sichtbar.

**6 · Prismatic Sanctuary**
- *Icon:* Kuppel aus Prismen.
- *Cast:* Blase + sieben Strahlen in sieben Farben im Kreis.
- *Signature:* alle sieben Farben **gleichzeitig** als schmale Strahlen — ein Regenbogenrad.

### 3.21 sunweaver · solstice — „Der längste Tag"

*Rezept:* Pfirsich + Glutrot, alles ist heiß und kurz. Zutaten: N8 Kranz, N10 Doppelfarbe, N9 Achse.

**1 · Blessed Grace**
- *Icon:* Blüte aus Licht.
- *Cast:* vier Glows öffnen sich nach oben.
- *Signature:* sie öffnen sich wie **Blütenblätter** — radial nach außen oben, nicht einfach gerade.

**2 · Fervor of Light**
- *Icon:* Sonne mit einem Speer.
- *Cast:* zwei kurze Strahlen, wie Speere.
- *Signature:* die Strahlen sind **kurz und spitz**, mit einem Stern an der Spitze.

**3 · Renewing Gleam**
- *Icon:* Glanz mit drei Funken.
- *Cast:* ein Glow + fünf kleine Sterne.
- *Signature:* die Sterne bleiben als **Funkeln** 0,5 s in der Luft.

**4 · Sun-Kissed Reach**
- *Icon:* Hand, die nach der Sonne greift.
- *Cast:* vier kurze Strahlen nach oben.
- *Signature:* die Strahlen **neigen sich zum Ziel** — sie stehen nicht stur gerade.

**5 · Quick Invocation**
- *Icon:* Hand mit einem halben Sigill.
- *Cast:* ein sehr schnelles Sigill (0,2 s) + zwei Glows.
- *Signature:* das Sigill ist nur einen **Blitz** lang zu sehen — Anrufung, nicht Ritual.

**6 · High Solstice**
- *Icon:* Sonne im Zenit.
- *Cast:* ein großer Strahl senkrecht nach oben, dann die Nova.
- *Signature:* **zuerst** der eine hohe Strahl, dann die Welle — Reihenfolge umgedreht zu allen anderen Ultis.

### 3.22 hexweaver · affliction — „Alles verfault"

*Rezept:* Giftgrün + Schwarz, alles kriecht und fällt. Zutaten: N11 Boden-Ader, N7 Vorhang, N4 Narbe.

**1 · Withered Touch**
- *Icon:* welke Hand.
- *Cast:* eine dunkelgrüne Sichel, danach **fallen** Puffs nach unten.
- *Signature:* die Puffs sinken zu Boden, statt aufzusteigen.

**2 · Lingering Blight**
- *Icon:* drei welke Blätter.
- *Cast:* drei kleine Rauchwolken am Boden, die langsam kriechen (N11).
- *Signature:* sie **wandern zum Ziel**, statt an der Stelle zu stehen.

**3 · Plague Spread**
- *Icon:* Kreis mit Punkten am Rand.
- *Cast:* ein Ring am Boden, danach fünf Rauchwolken nach außen.
- *Signature:* der Rauch **kriecht am Boden entlang**, kein einziger Lichtpunkt.

**4 · Festering Wounds**
- *Icon:* Wunde mit Eiterpunkten.
- *Cast:* Sichel + vier grüne Glows, die am Ziel pulsieren.
- *Signature:* die Glows **pulsieren dreimal** an derselben Stelle.

**5 · Shadow Shroud**
- *Icon:* Kapuze ohne Gesicht.
- *Cast:* Vorhang aus dunklen Puffs um den Helden (N7).
- *Signature:* der Vorhang **fällt von oben nach unten** — er steigt nicht auf.

**6 · Abyssal Pandemic**
- *Icon:* Auge mit Wurzelgeflecht.
- *Cast:* Nova aus Rauch + zehn Puffs, die am Boden nach außen kriechen.
- *Signature:* nach der Welle bleibt ein giftgrüner **Narbenring** (N4) liegen.

### 3.23 hexweaver · soulrend — „Seelen kann man ziehen"

*Rezept:* Magenta + Violett, alles fließt hin und zurück. Zutaten: N3 Sog, N2 Splitter, N5 Kette.

**1 · Soul Siphon**
- *Icon:* Hand, die einen Geist aus dem Körper zieht.
- *Cast:* ein Bolzen fliegt zum Ziel — **und kommt zurück**.
- *Signature:* der Rückflug ist der eigentliche Effekt; der Bolzen kehrt zum Helden zurück.

**2 · Soul Echo**
- *Icon:* zwei Geister hintereinander.
- *Cast:* derselbe Bolzen zweimal, der zweite ist blass.
- *Signature:* der Echo-Bolzen ist 0,25 s versetzt und **halb durchsichtig**.

**3 · Blood Feast**
- *Icon:* Kelch mit Tropfen.
- *Cast:* sechs Glows fliegen vom Ziel zum Helden (N3 Sog).
- *Signature:* das Blut kommt **zum Helden** — nie umgekehrt.

**4 · Hollow Strike**
- *Icon:* Klinge mit einem Loch in der Mitte.
- *Cast:* eine Sichel, aber hohl: zwei kleine Bögen statt einem großen.
- *Signature:* die Sichel hat eine **Lücke** — man sieht durch sie hindurch.

**5 · Bone Ward**
- *Icon:* Knochen als Schild.
- *Cast:* sechs Knochenstrahlen legen sich um den Helden.
- *Signature:* die Strahlen sind **kurz, knochig und blass** — kein Lichtpanzer.

**6 · Rift of Souls**
- *Icon:* Riss mit Gesichtern darin.
- *Cast:* ein senkrechter Riss am Boden, acht Glows steigen daraus auf.
- *Signature:* die Glows steigen **aus dem Riss** — die Quelle ist der Boden, nicht der Held.

### 3.24 hexweaver · dreadhex — „Angst ist ein Zauber"

*Rezept:* Grauviolett + Schwarz, alles ist langsam und kalt. Zutaten: N5 Kette, N1 Sigill, N2 Splitter.

**1 · Hexed Precision**
- *Icon:* Auge mit einer Nadel darin.
- *Cast:* ein sehr dünner, gerader Nadelschuss.
- *Signature:* **kein Bogen** in der Flugbahn — schnurgerade, wie gezogen.

**2 · Doom Surge**
- *Icon:* Stundenglas.
- *Cast:* ein Ring, der sehr langsam läuft, + Rauch.
- *Signature:* der Ring braucht **1,2 s** — man fühlt die Zeit vergehen.

**3 · Gloom Armor**
- *Icon:* Rüstung mit einem Schattenriss.
- *Cast:* vier dunkle Puffs legen sich als Panzerplatten an.
- *Signature:* die Puffs sind **viereckig angeordnet**, nicht kreisrund.

**4 · Chain Hex**
- *Icon:* Kette aus Sigillen.
- *Cast:* Kette (N5), aber mit Sigillen statt Glows.
- *Signature:* jeder Sprung hinterlässt ein **kleines Sigill** in der Luft.

**5 · Dread Sigil**
- *Icon:* Sigill mit einem Auge.
- *Cast:* ein Sigill erscheint unter dem Ziel, vier Puffs steigen auf.
- *Signature:* das Sigill **schließt sein Auge** — der Ring schrumpft zur Mitte.

**6 · Hex of Ruin**
- *Icon:* zerbrochene Krone.
- *Cast:* Nova + sechs Strahlen auf die letzten Ziele + Sigill-Nachhall.
- *Signature:* nach der Nova bleibt ein **Sigill-Kranz** 1 s stehen.

## 10. Fingerabdruck-Matrix

Vier Merkmale pro Fähigkeit: **Form · Bewegung · Farbe · Extra**. Wenn zwei Zeilen in
allen vier Punkten gleich sind, ist das Konzept kaputt — genau das soll diese Liste
verhindern.

- `wayfarer-marksman` — 1 Bolzen·Flug·Gold·Einschussring | 2 Nadel·Fächer·Gelbgrün·steckende Dornen | 3 Ringe·Spur·Altweiß·federnder Glow | 4 Bolzen·doppelt·Gold·gleiches Einschussloch | 5 Bolzen·gerade·Gold·Doppelstern | 6 Splitter·Regen·Gold·Ringleich
- `wayfarer-trapper` — 1 Sichel·kurz·Giftgrün·Narbenglühen | 2 Dornen·Fächer·Giftgelb·Nadelreihe | 3 Staub·Rolle·Braun·Wolke am Start | 4 Ring·Bodenlauf·Grün·Schlingen ziehen zu | 5 Wolke·Explosion·Orange·Doppelknall | 6 Sicheln·Viertelkreis·Braun·Pfotenabdrücke
- `wayfarer-skirmisher` — 1 Sichel·Blitz·Weiß·Luftstrich | 2 Sicheln·Kratzer·Weiß·Linien bleiben | 3 Spur·gerade·Eisblau·keine Ringe | 4 Sicheln·vor/zurück·Weiß·Rückhand | 5 Sichel·Sprung·Weiß·Rücken zum Ziel | 6 Sicheln·Kranz·Weiß·Sog nach innen
- `spellsword-bladeweaver` — 1 Sichel·rein·Silber·Funke | 2 Sicheln·Fächer·Silber·gleichzeitig | 3 Sicheln·Kreuz·Silber·metallischer Stern | 4 Sichel·schwer·Rot·Narbe | 5 Sichel·von oben·Silber·nur Staub | 6 Sicheln·Kreis·Silber·Spirale nach innen
- `spellsword-spellblade` — 1 Sichel+Bolzen·doppelt·Violett·zweifarbig | 2 Bolzen·Flug·Orange·Rauchkringel | 3 Blase·Sigill·Blau·Scheibe dreht | 4 Strahl·steht·Violett·verbrennt | 5 Bolzen·Echo·Violett·höherer Bogen | 6 Nova·Sigille·Violett·Sterne fallen
- `spellsword-battledancer` — 1 Sichel·schnell·Türkis·Nachhall | 2 Sicheln·Kranz·Türkis·Ring dreht mit | 3 Ringe·S-Kurve·Türkis·keine Gerade | 4 Sicheln·Takt·Türkis·Metronom | 5 Sicheln·Kreis·Türkis·Sternmuster bleibt | 6 Sicheln·Runden·Türkis·Doppelgänger
- `ironclad-bulwark` — 1 Ring·senkrecht·Stahlblau·nur Staub | 2 Vorhang·Rauch·Grau·steht 0,5 s | 3 Quader·Boden·Grau·Kies rieselt | 4 Ring·schrumpft·Stahlblau·nicht grün | 5 Ring·rückwärts·Stahlblau·wird kleiner | 6 Blase+Mauer·Kreis·Grau·Quader bleiben
- `ironclad-juggernaut` — 1 Sichel·Staub·Rost·keine Klinge | 2 Strahlen·Stacheln·Rost·kurz und dick | 3 Rauch·steigt·Ocker·drei Atemzüge | 4 Ringe·Beben·Rost·oval | 5 Ringe·doppelt·Ocker·zweiter größer | 6 Nova·Splitter·Rost·Kraterring
- `ironclad-runeguard` — 1 Sichel·Sigill·Bernstein·Viereck | 2 Ring·Quelle·Bernstein·Glows aus dem Ring | 3 Sigill·Spirale·Bernstein·nicht grün | 4 Sigille·doppelt·Bernstein·gegenläufig | 5 Blase·pumpt·Bernstein·zweimal | 6 Sigille·Netz·Bernstein·verbundene Strahlen
- `dawnpriest-dawnlight` — 1 Glow·von oben·Weißgold·kein Ring | 2 Bogen·Halbkreis·Morgenrot·sechs Sterne | 3 Glows·langsam·Weißgold·2,2 m hoch | 4 Kette·Ziel zu Ziel·Weißgold·Kettensprung | 5 Strahl·kurz·Gold/Rosé·zweifarbig | 6 Sterne·Kranz·Weißgold·bleibt stehen
- `dawnpriest-graceward` — 1 Blase·oval·Perlmutt·Ei-Form | 2 Glows·Blüte·Perlweiß·aus der Mitte | 3 Strahlen·Platten·Silber·bleiben 0,4 s | 4 Glows·Sog innen·Perlweiß·nach innen | 5 Ring·senkrecht·Silber·kippt um | 6 Blase·sinkt·Perlweiß·Kuppel
- `dawnpriest-daybreak` — 1 Strahl·von oben·Gold·senkrecht | 2 Ringe·Nachglühen·Gold·zweiter blass | 3 Strahl·schnell·Gold·Doppelstern | 4 Glows·gemischt·Rosé·steigen und fallen | 5 Glow·Farbwechsel·Orange·Gold zu Orange | 6 Nova·Strahlen oben·Goldorange·nur nach oben

- `beastcaller-wild-pack` — 1 Sichel·zackig·Bernstein·drei Sterne | 2 Sicheln·Rudel·Bernstein·Pfotenabdrücke | 3 Glows·Sog·Bernstein·Band zieht | 4 Ringe·Schall·Bernstein·werden schwächer | 5 Sicheln·vier Seiten·Braun·aus allen Richtungen | 6 Sicheln·flach·Braun·wie Hufe
- `beastcaller-spiritbond` — 1 Sichel·Geisterecho·Türkis·zweite Sichel | 2 Glows·Welle·Türkis·Sinusbahn | 3 Strahl·Faden·Elfenbein·bleibt stehen | 4 Ringe·Echo·Türkis·versetzt | 5 Ringe·Linie·Türkis·flackert | 6 Nova·Kranz·Türkis·halbtransparent
- `beastcaller-primal-warden` — 1 Sicheln·Schere·Moosgrün·schnappen zu | 2 Strahlen·Stacheln·Moosgrün·zwei Wellen | 3 Glows·Kreis·Rinde·kreisen | 4 Puffs·flach·Erdbraun·Wurzeln | 5 Blase·grün·Moos·Rindenstücke | 6 Nova·Wurzeln·Erdbraun·kriechen
- `spellbinder-hexcraft` — 1 Nadel·gerade·Violett·kein Glow | 2 Sigill·Ziel·Giftgrün·am Ziel | 3 Puffs·Umhang·Violett·Rauch statt Blase | 4 Sigill·Riss·Giftgrün·zerbricht | 5 Nadeln·hängen·Violett·tropfen | 6 Sigille·schließen·Violett·erst innen
- `spellbinder-wardbind` — 1 Strahl·Sigill·Blau·Kreuzform | 2 Kette·Sprünge·Silber·vier Sprünge | 3 Blase·Ketten·Silber·hängen nach unten | 4 Ring·Splitter·Blau·eckig | 5 Kette·Anker·Silber·Sigill am Boden | 6 Nova·Frost·Silber·hartes Ende
- `spellbinder-arcane-boon` — 1 Sigill·Sterne·Cyan·aus Sternen | 2 Glows·doppelt·Cyan·1,6× größer | 3 Sigill·Spirale·Cyan·spiralförmig | 4 Sigille·Echo·Cyan·später und kleiner | 5 Blase·Punkte·Cyan·wandern mit | 6 Nova·Sog·Cyan·erst innen
- `sunweaver-radiance` — 1 Glow·bleibt·Gold·1 s stehen | 2 Strahlen·gebogen·Warmweiß·zeigen | 3 Glows·Wellen·Gold·Versatz | 4 Strahl·teilt·Gold·Fächer am Ziel | 5 Ring·aus Held·Gold·nicht vom Boden | 6 Kranz·dreht·Gold·einmal herum
- `sunweaver-prismward` — 1 Blase·Farbwechsel·Regenbogen·drei Schichten | 2 Splitter·Spin·Glas·trudeln | 3 Strahlen·Muster·Kristall·dünn und kurz | 4 Ringe·schrumpfen·Glas·gleichzeitig | 5 Ring→Strahl·Übergang·Prisma·ein Effekt | 6 Strahlen·sieben Farben·Regenbogen·Farbrad
- `sunweaver-solstice` — 1 Glows·Blüte·Pfirsich·Blütenblätter | 2 Strahlen·Speere·Glutrot·Stern vorn | 3 Glow+Sterne·Funkeln·Pfirsich·bleibt 0,5 s | 4 Strahlen·neigen·Pfirsich·zum Ziel | 5 Sigill·Blitz·Glutrot·0,2 s | 6 Strahl·oben·Glutrot·zuerst
- `hexweaver-affliction` — 1 Sichel·sinkt·Giftgrün·Puffs fallen | 2 Puffs·kriechen·Schwarzgrün·wandern | 3 Ring·Rauch·Giftgrün·kein Licht | 4 Glows·pulsieren·Giftgrün·dreimal | 5 Vorhang·fällt·Schwarz·von oben | 6 Nova·kriecht·Giftgrün·Narbenring
- `hexweaver-soulrend` — 1 Bolzen·Rückflug·Magenta·kommt zurück | 2 Bolzen·Echo·Violett·blass | 3 Glows·Sog·Magenta·zum Helden | 4 Sichel·hohl·Violett·Lücke | 5 Strahlen·Knochen·Blass·kurz | 6 Riss·Glows·Magenta·aus dem Boden
- `hexweaver-dreadhex` — 1 Nadel·gerade·Grauviolett·kein Bogen | 2 Ring·langsam·Grauviolett·1,2 s | 3 Puffs·Platten·Schwarz·viereckig | 4 Kette·Sigille·Grauviolett·Sigill je Sprung | 5 Sigill·Auge·Grauviolett·schließt sich | 6 Nova·Kranz·Grauviolett·Sigill-Nachhall

**Selbsttest pro Zeile** (drei Fragen, die jede Zeile bestehen muss):

1. Sind die **sechs Formen** einer Zeile unterschiedlich? (kein Slot darf den Slot
   daneben kopieren)
2. Sind die **sechs Farben** einer Zeile unterschiedlich?
3. Hat **jeder** Slot ein eigenes Extra, das in der Zeile nur einmal vorkommt?

## 11. Was das später im Code bedeuten würde

Reihenfolge bewusst so gewählt: erst das, was man **sofort auf dem Knopf** sieht
(geringes Risiko), dann das 3D-Bild.

**Schritt A — Icons (sichtbar im HUD und im Charakter-Menü)**

- `src/core/kits.ts`: `SKILL_ICONS` bekommt statt 24 Wiederverwendungen **144 eigene
  Pfade** (je 24×24, ein Strich, kein Fill, kein Base64 — wie heute).
- `SkillSeed` bekommt zusätzlich `icon`, damit jedes Skill seinen eigenen Striche
  nennt; `makeSkill` reicht ihn unverändert an `iconPath` weiter.
- Betroffen sind nur `kits.ts` und die Anzeige in `src/ui/hud.ts` (Zeile mit
  `skill.iconPath`) und `src/ui/mainMenu.ts` (`skillchip__icon`) — beide rendern
  bereits `<path d="...">`, es muss dort **nichts** geändert werden.

**Schritt B — Effekt-Daten pro Fähigkeit statt pro Icon**

- `SkillSeed` bekommt ein optionales `look?: { fx: SkillFx; color: number; extra?: CastExtra }`.
  `CastExtra` ist ein **neues** Feld (`'wreath' | 'chain' | 'inward' | 'wall' | 'crawl' |
  'echo' | 'turn' | 'stay'`), das genau die Zutat aus Kapitel 1.2 benennt. Damit fällt die
  alte Regel „Icon bestimmt den Look" (`LOOK`/`TINT`) weg; sie bleibt nur noch als Fallback
  für Skills ohne eigenen Look.
- Ausnahmen (`dash > 0`, Ultima-Slot `nova`, reiner Heil-Skill) bleiben wie heute in
  `makeSkill` — sie sind Spielregeln, kein Aussehen.

**Schritt C — neue Bewegungen in `src/game3d/effects.ts`**

- `AnimKind` wächst um `turn` (Ring dreht um Y), `sink` (fällt nach unten),
  `inward` (`travel` rückwärts), `still` (bleibt stehen und verblasst erst am Ende).
- `Slot` bekommt `scaleX/scaleY` für N2 (Splitter) und `spinY` für N1 (Sigill).
- Die neun bestehenden Looks bleiben, jeder wird um die in Kapitel 1.2 genannten
  Zutaten erweitert (`if (cast.extra === 'wreath') { ... }`), also **keine neuen
  Effekt-Familien**, nur neue Bausteine in den vorhandenen.

**Schritt D — Prüfen, nicht hoffen**

- `tools/check-effects.mjs` erweitern: jede der 144 Fähigkeiten einmal casten, dann
  prüfen, dass (a) jeder Cast mindestens 3 Objekte erzeugt, (b) die Pools nicht
  überlaufen, (c) **kein Fingerabdruck doppelt** ist (Form + Farbe + Extra als
  Schlüssel, wie in Kapitel 10). Damit ist „sieht gleich aus" ein Testfehler und
  keine Geschmacksfrage mehr.
- `npm run check` läuft unverändert darüber, `npm run typecheck` deckt die neuen
  Felder ab.

**Randbedingungen, die bleiben**

- Keine Bilddatei, kein Base64, keine fremden Artworks (Copyright) — alles bleibt
  Rechenwert und eigener SVG-Strich.
- Daten und Effekte bleiben **rein** (kein DOM, kein three.js in `core/`), damit die
  headless-Checks weiter importieren können.
- Performance: die Pools (26 Ringe, 10 Sicheln, 20 Kugeln, 16 Strahlen, 128 Sprites)
  bleiben unverändert; die neuen Zutaten benutzen nur vorhandene Slots.



# DeepAmph — Three.js Edition

Kompletter Rebuild des DeepAmph-Digging-Spiels (Terraria-artig) auf Basis von
**Three.js + WebGL**, unabhängig von der ursprünglichen React/Canvas-2D-Version.
Ziel: flüssiges Rauszoomen auch bei großflächig aufgedeckter Karte.

## Starten

```bash
npm install
npm run dev        # http://localhost:3100
npm run build      # Produktions-Build nach dist/
npm run preview    # dist/ lokal testen
npm run typecheck  # tsc --noEmit
```

## Warum das schnell ist (Performance-Architektur)

Das Original zeichnet pro Frame jede sichtbare Kachel mit mehreren
Canvas-2D-Aufrufen (3 volle Viewport-Pässe inkl. Darkness-Overlay) — die
Kachelzahl skaliert mit (1/Zoom)² und explodiert beim Rauszoomen.
Dieser Rebuild eliminiert genau das:

| Problem im Original | Lösung hier |
|---|---|
| Per-Frame `fillRect` pro Kachel (×10 Details) | **Chunk-Meshes**: 64×64-Kacheln werden zu EINEM BufferGeometry pro Chunk gemerged → wenige Draw-Calls, statisch bis zur nächsten Weltänderung |
| Per-Frame-Licht-BFS + Darkness-Overlay pro Kachel | **Licht ist in Vertex-Attribute gebacken** (Sky+Block-Kanal 0–255). Tag/Nacht ist ein Shader-Uniform — die Meshes bleiben beim Sonnenlauf statisch |
| Viewport-BFS jede Kamera-Bewegung | BFS nur bei Weltänderungen, inkrementell in einem 26-Kachel-Fenster mit Border-Seeding |
| Vollbild-Pixel-Loops (Bloom/Color-Grading) in JS | entfallen; Himmel (Gradient, Sterne, Sonne/Mond, 3 Parallax-Bergketten) ist **ein Fullscreen-Shader-Quad** |
| 1600×1600-Minimap-Rebuild alle 5 s | Minimap (400×400) wird **pro Block-Edit inkrementell** aktualisiert |
| JSON-Save der 2,56-Mio.-Kachel-Arrays | **RLE-komprimierter Save** (typisch >99 % kleiner), Uint16-Layout |
| GC-Druck durch per-frame Maps/Sets | statische Float32Array-Batches, null-allokationsfreier Hot Path |

Zoom 0.3–2.5 (Mausrad) ist damit kostenlos: dieselben Meshes, nur eine
Ortho-Kamera-Größe. Gemessen: ~10 ms synchrone Render-Zeit bei Zoom 0.3
(70 Chunks, ~93k Dreiecke), 45–60 FPS im sichtbaren Tab.

## Architektur (`src/`)

| Datei | Inhalt |
|---|---|
| `types.ts` | Block-Enum (IDs identisch zum Original), Item/Player/Mob-Typen |
| `constants.ts` | Datenbank: Item-Defs, Rezepte, Schmelzrezepte, Mob-Stats/Beute, XP-Werte, Physik-Konstanten (auf Kachel-Einheiten skaliert) |
| `world.ts` | Uint16-Kachelspeicher + Dirty-Chunk-Tracking + Sky-Heightmap |
| `worldgen.ts` | Portierter Generator: Biome, Erze nach Tiefe, Wurm-Höhlen, Zellular-Automaten-Kavernen, unterirdischer Fluss, Geoden, Seen, Bäume, Dungeons — phasenweise mit Progress-Callback |
| `lighting.ts` | Sky-/Blocklicht-Kanäle (BFS, Air 0.05 / Wasser 0.08 / Solid 0.2 Decay), inkrementelles Relight, Tag-Faktor |
| `atlas.ts` | Prozedurale Pixel-Art: 4 Varianten pro Block, Item-Icons, Mob-Sprites, Player — einmal gebacken in eine CanvasTexture (20px-Zellen, Edge-Padding gegen Mip-Bleeding) |
| `chunks.ts` | Mesher (Vertex-Licht, Wasser-Shimmer im Shader) + ChunkManager (Frame-Budget, LRU-Disposal) |
| `sky.ts` | Fullscreen-Shader: Tag/Nacht-Timeline des Originals, funkelnde Sterne, Sonne/Mond-Orbit, Parallax-Berge |
| `entities.ts` | SpriteBatch, Partikel, Player-Physik (AABB per Achse), komplette Mob-KI (rabbit/bat/wolf/frostwolf/spider/skeleton/zombie/slime/firefly/snail/crab/beetle/wisp/gargoyle) + Glow-Halos, Elite-Tint, Skelett-Knochenprojektile |
| `interaction.ts` | Mining (Original-Formel `max(100, 600 − skill·50 − power·2)` ms), Platzieren, Kampf, Crafting mit Stations-Check, Furnace-Ticking, Tränke |
| `ui.ts` | DOM-HUD: HP/XP-Bars, Hotbar, Inventar+Ausrüstung, Crafting-Tabs, Skillbaum, Karte, Ofen, Pause, Tod, Toasts, Banner, Tooltips |
| `icons.ts` | Pixel-Icons als ASCII-Grafiken (Herz, Sonne/Mond, Trophäe, Skill-Icons, Spitzhacken-Cursor) |
| `minimap.ts` | Inkrementelle 0.25px/Kachel-Karte + Vollbild-Karte |
| `save.ts` | RLE-Save/Load (localStorage) |
| `sound.ts` | WebAudio-Synth (SFX + pentatonische Generativ-Musik) |
| `settings.ts` | Einstellungen des Hauptmenüs (Musik/Sound, localStorage) |
| `menu.ts` | Hauptmenü im Entwurfs-Stil: 1280×720-Bühne mit dem Artwork, New Game / Continue / Settings / Exit + Untermenüs (Spielmodus, Online, Einstellungen) |
| `game.ts` | Fixed-Timestep-Loop (60 Hz-Sim), Kamera/Zoom, Input, Save/Load-Verkabelung |
| `main.ts` | Bootstrap + Loading-Screen |

## Steuerung

Im Menü: `↑/↓` (oder `W/S`) auswählen · `Enter` bestätigen · `←/→` schaltet um · `Esc` zurück. Alles geht auch mit der Maus.

Im Spiel: `A/D` laufen · `W/Space` springen/schwimmen · **LMB halten** graben/angreifen (Abbau-
Fortschritt zeigt Risse + Splitter; Werkzeug/Skill verkürzen die Zeit) ·
**RMB** platzieren/Ofen&Tür · `1–9` Hotbar · Mausrad Zoom (0.3–2.5) ·
`E` Inventar · `C` Crafting · `K` Skills · `M` Karte · `F` Item benutzen ·
`ESC` Pause (Speichern/Laden/Neue Welt)

## UI-Stil

Das Hauptmenü ist die Stilvorlage für die gesamte Oberfläche — HUD, Fenster
und Menü sind aus denselben Bausteinen gebaut. Referenz ist das Artwork
`src/assets/menu-bg.png` (Entwurf, 1280×720), umgesetzt in `menu.ts` und im
„Pixel UI kit" am Anfang von `style.css`. Neue Oberfläche bleibt dabei:

- **Harter Pixel-Look**: keine Rundungen außer der einen Ecken-Stufe der
  Rahmen, keine Weichzeichner, keine Transparenz außer bei Schatten.
- **Rahmen** `.px-frame` → `.px-wood` → `.px-inner`: dunkler Rand
  `--px-ink`, dunkles Holz mit hellen Ecken oben, Schattenband, Fläche
  `--px-panel`. Die Rahmenbreite kommt aus `--px-border` (Menü 8 px, Fenster
  6 px, HUD 2 px).
- **Balken**: gleicher Rahmen im helleren Holz (`.px-frame--bar`), Füllung
  `.px-fill`. Jeder Balken übergibt seine vier Schattierungen mit
  `--c1..--c4` (Standard rot). Im Menü segmentiert `.px-seg`, im HUD steckt
  die Segmentierung in `.bar .fill::after`.
- **Buttons** `.btn`: Holzblock mit Facette und dunklem Rand; hell für die
  Hauptaktion, `.secondary` dunkel, `.danger` rot.
- **Farben** nur über die `--px-*`-Variablen: Creme `--px-cream` für Text,
  Moosgrün `--px-accent` (Titel) für Auswahl und OK, `--px-muted` für
  Beschriftungen, `--px-dim` für Deaktiviertes, `--px-danger` für Fehler.
- **Schrift**: Silkscreen überall — Pixelraster = ⅛ der Schriftgröße, nur
  Großbuchstaben, harter Schatten. Größen sind Vielfache von 8 px (HUD 16,
  Titel 24). Symbole gibt es dort nicht: `.px-shard` und `.px-spell` sind
  mit CSS gezeichnet.
- **Hauptmenü** (`menu.ts`): feste 1280×720-Bühne, gleichmäßig eingepasst
  (übrige Fläche setzt die Außenpixel fort). HP-Leiste zeigt den Lebenstand
  des Spielstands, Continue ist ohne Spielstand deaktiviert, Ladebalken
  nimmt den Platz der Leiste ein.
- **Hintergrund**: bis 1,5-facher Größe pixelgenau aus `menu-bg.png`; ab
  darüber weich gezeichnet aus `menu-bg@2x.webp` (2560×1440, geglättete
  2×-Hochrechnung desselben Bilds). Eine höher aufgelöste Fassung des
  Entwurfs kann beide Dateien ersetzen.
- **Icons** (`icons.ts`): 12×12-ASCII-Grafiken im Code, einmal in ein Canvas
  gemalt und als `--icon-<name>` veröffentlicht; im Markup `<i class="px-icon-
  px-icon-heart">`. Ein neues Icon ist eine Zeile in `BITMAPS`. Die Spitzhacke
  dient als Mauszeiger (`--px-cursor`), Textfelder behalten den Textcursor.
- **Banner**: `ui.banner(kind, titel, subHtml)` lässt ein Holzschild oben
  einfliegen; die Arten `level`, `quest`, `achievement` und `boss` bringen
  ihr Icon und ihren Jingle mit (`sound.ts`). Banner laufen nacheinander,
  Toasts weichen unter ihnen aus.
- **Skillbaum**: drei Zweige aus `SKILL_BRANCHES`, Knoten mit Icon, Stufen-
  Pips und Kaufbutton. `SKILL_EFFECT` spiegelt die Formeln der Spiellogik
  für die Tooltips (NOW/NEXT) — bei einer Formeländerung mitziehen.
- **Feedback**: `ui.levelUpFx` (XP-Leiste, neues HP-Segment, Splitterflug),
  `ui.flash`, `ui.stamp`; im Spiel `game.shake()` und der kurze Hit-Stop.
  Kritische Treffer: `CRIT_CHANCE`/`CRIT_MULT` in `interaction.ts`.
- **Bewegung in Stufen**: Animationen laufen mit `steps()`, Partikel und
  Glühwürmchen in ganzen Pixeln. Bei `prefers-reduced-motion` schalten sich
  alle Bewegungen ab; Banner und Stempel bleiben statisch sichtbar.

## Spielinhalt (Parität zum Original)

- 1600×1600-Kachel-Welt, 9 Biome (Wüste, Schnee, Dschungel, Ozean, Nether…)
- Erz-Progression: Kohle → Eisen → Gold → Mithril → Adamantit → Platin → Diamant
- XP/Level (+10 HP, +3 Weisheitssplitter), 5 Skill-Bäume
- Crafting (44 Rezepte, Werkbank/Amboss/Alchemietisch als Stationen), Schmelzofen
- Mobs mit Beute-Tabellen und **typabhängiger XP** (13 Typen, u. a. leuchtende
  Untergrund-Wisps und Nether-Gargoyles), Tag/Nacht-Zyklus (~6,4 min), Wasser/Schwimmen,
  Bäume wachsen
- 3 Bosse, beschworen per Block-Platzierung: Crystal tief → Cave Guardian,
  Glow Tulip hoch → Forest King, **Hellstone im Nether → Nether Titan** (4×4
  Hitbox, stärkster Boss mit Magma-Rissen)
- **Fog of War**: Höhlen und Gänge sind unsichtbar (pitch-black), bis der
  Spieler sie gesehen hat (~12-Kachel-Kreis um jeden Spieler); die ersten 5
  Reihen unter der Oberfläche bleiben sichtbar, gesehene Bereiche behalten
  nachts ein Mindestlicht. Minimap und Vollbild-Karte verhüllen mit und
  aktualisieren sich beim Graben/Bauen.
- **Gefahrschein**: nachts spawnen Mobs ~2,3× häufiger und hostile Mobs
  verfolgen den Spieler aus großer Distanz (Zombie 30, Skelett 26, Wolf/
  Frostwolf 24 Kacheln) und klettern 1–2-Kachel-Stufen beim Jagen. In der
  Tiefe (> 70 % Welt) sind Mobs zäher (×1,5 HP, unter 85 % ×2,2) und als
  **Eliten** erkennbar (größer gezeichnet, rot getintet). Der **Frostwolf**
  patrouilliert im Schneebiom; **Skelette** werfen Knochen (6 Schaden,
  leichter Bogen).
- **Bett als Spawnpunkt**: 10 Planken + 5 Leder (Furniture-Rezept); Rechts-
  klick auf das Bett setzt den Respawn-Punkt.
- **Online**: Todesstatus wird gesynced (tote Spieler sind für andere als ☠
  sichtbar und werden von Mobs ignoriert); Skelett-Knochen laufen über den
  Server-Snapshot.
- Ofen-Zustände, Türen, Fackeln als Lichtquellen — alles persistent
  (inkl. der Fog-of-War-Maske)

## Bekannte Grenzen

- Online-Modell ist client-vertrauensbasiert (Inventar/XP/Loot meldet der
  Client; kein Anti-Cheat) — bewusst für Co-op mit Freunden
- Hintergrund-Tab: rAF friert ein; ein Watchdog treibt die Simulation
  reduziert weiter (Ofen/Uhr laufen, Input natürlich pausiert)

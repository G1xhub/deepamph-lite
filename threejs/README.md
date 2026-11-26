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
| `entities.ts` | SpriteBatch, Partikel, Player-Physik (AABB per Achse), komplette Mob-KI portiert (rabbit/bat/wolf/spider/skeleton/zombie/slime/firefly/crawler) |
| `interaction.ts` | Mining (Original-Formel `max(100, 600 − skill·50 − power·2)` ms), Platzieren, Kampf, Crafting mit Stations-Check, Furnace-Ticking, Tränke |
| `ui.ts` | DOM-HUD: HP/XP-Bars, Hotbar, Inventar+Ausrüstung, Crafting-Tabs, Skills, Karte, Ofen, Pause, Tod, Toasts, Tooltips |
| `minimap.ts` | Inkrementelle 0.25px/Kachel-Karte + Vollbild-Karte |
| `save.ts` | RLE-Save/Load (localStorage) |
| `sound.ts` | WebAudio-Synth (SFX + pentatonische Generativ-Musik) |
| `game.ts` | Fixed-Timestep-Loop (60 Hz-Sim), Kamera/Zoom, Input, Save/Load-Verkabelung |
| `main.ts` | Bootstrap + Loading-Screen |

## Steuerung

`A/D` laufen · `W/Space` springen/schwimmen · **LMB halten** graben/angreifen (Abbau-
Fortschritt zeigt Risse + Splitter; Werkzeug/Skill verkürzen die Zeit) ·
**RMB** platzieren/Ofen&Tür · `1–9` Hotbar · Mausrad Zoom (0.3–2.5) ·
`E` Inventar · `C` Crafting · `K` Skills · `M` Karte · `F` Item benutzen ·
`ESC` Pause (Speichern/Laden/Neue Welt)

## Spielinhalt (Parität zum Original)

- 1600×1600-Kachel-Welt, 9 Biome (Wüste, Schnee, Dschungel, Ozean, Nether…)
- Erz-Progression: Kohle → Eisen → Gold → Mithril → Adamantit → Platin → Diamant
- XP/Level (+10 HP, +3 Weisheitssplitter), 5 Skill-Bäume
- Crafting (44 Rezepte, Werkbank/Amboss/Alchemietisch als Stationen), Schmelzofen
- Mobs mit Beute-Tabellen, Tag/Nacht-Zyklen (96 s), Wasser/Schwimmen, Bäume wachsen
- Ofen-Zustände, Türen, Fackeln als Lichtquellen — alles persistent

## Bekannte Grenzen

- Boss-Spawns, NPC-Dörfer und Quests des Originals sind noch nicht portiert
- Hintergrund-Tab: rAF friert ein; ein Watchdog treibt die Simulation
  reduziert weiter (Ofen/Uhr laufen, Input natürlich pausiert)

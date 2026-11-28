# Multiplayer-Modus für DeepAmph (Three.js-Edition) — Lokal & Online

## Kontext

Das Projekt enthält zwei unabhängige Editionen des Terraria-artigen 2D-Sandbox-Spiels. Die Multiplayer-Entwicklung erfolgt in der **Three.js-Edition** (`threejs/`), weil sie die technisch geeignete Basis hat: fester 60Hz-Timestep, seeded Worldgen (`mulberry32`, `worldgen.ts:9`), klassenbasierte Systeme, serialisierbare Typen und RLE-Kodierung (`save.ts:9`) als Übertragungsformat. Die React-Haupt-App bleibt unberührt (ihr monolithisches `update()` mit variablem Timestep wäre ein Vielfaches an Refactoring).

**Getroffene Entscheidungen** (Fragen wurden nicht beantwortet — auf Basis der Codeanalyse gewählt, im Review änderbar):
1. **Edition:** Three.js-Edition
2. **Lokal = Couch-Co-op:** 2 Spieler an einem Rechner, geteilter Bildschirm mit dynamischem Kamera-Zoom (P1: WASD+Maus, P2: Pfeiltasten+IJKL virtueller Cursor; Gamepad optional)
3. **Online = autoritativer Node.js-WebSocket-Server:** eigenständiges Programm (`npm run server`), Beitritt per IP (LAN & Internet identisch), max. 4 Spieler, Co-op (kein PvP in v1)
4. **Authority-Split (Terraria-Stil):** Server = Welt-Tiles, Zeit, Mobs/Bosse (KI, HP, Tod), Crops, Furnaces, Validierung. Client = eigene Physik/Position, eigenes Inventar/XP/Skills/Quests/Crafting, Loot-Rolls beim Killer. Kein Lockstep → **keine Voll-Determinismus-Refractors nötig**.

## Architektur

```
threejs/
├── src/sim/          NEU  headless (keine three/DOM-Imports) — Client & Server
│   ├── entities.ts        updatePlayer, MobSystem, BossSystem, NpcSystem (logisch, Multi-Player, IDs)
│   └── simulation.ts      Simulation-Klasse: Weltzeit, Mobs, Bosse, NPCs, Crops,
│                          Furnaces (tickFurnace), Natur-Ticks, Multi-Player-Spawns
├── src/net/          NEU  protocol.ts (Nachrichtentypen), client.ts (NetClient + NetMirror + Lerp)
├── src/input.ts      NEU  InputSource-Abstraktion (P1 Tastatur+Maus, P2 Tastatur+virt. Cursor, Gamepad)
├── src/menu.ts       NEU  Hauptmenü (Einzelspieler / Lokal Co-op / Online beitreten)
├── server/           NEU  index.ts (ws-Server, 60Hz-Loop), tsconfig.json
└── src/game.ts, entities.ts, ui.ts, main.ts, types.ts, constants.ts, package.json  ANGEPASST
```

**WorldView-Interface** (in `sim/simulation.ts`): `{ world, lighting, mobs, bosses, npcs, crops, furnaces, time }` — Rendering und Game-Logik lesen darüber. Lokale Modi: `Simulation` liefert den View. Online: `NetMirror` (aus Snapshots/Events gepflegt) liefert denselben View → Game.tick() verzweigt nur, welche Ticks lokal laufen.

## Phase A — Multi-Player-Sim-Kern (Grundlage beider Modi)

1. **`entities.ts` splitten:** Simulationsklassen (`updatePlayer`, `MobSystem`, `BossSystem`, `NpcSystem`, `collideAxis`, `InputState` — entities.ts:161-611) nach `src/sim/entities.ts` (ohne `three`-Import). Rendering (`SpriteBatch`, `Particles`, `lightTint`) bleibt; die `render()`-Methoden der Systeme werden freie Funktionen in `entities.ts`, die `(batch, system, light, atlas, …)` nehmen. Game.ts-Aufrufstellen anpassen.
2. **IDs:** `Mob` und `Boss` (types.ts:169, 245) bekommen `id: number`; Systeme vergeben monoton steigende IDs (Präzedenz: String-IDs der React-Edition wie `npc_${v}`). `mobById`/`bossById` für Netzwerk-Angriffe.
3. **Multi-Player in den Systemen:** `MobSystem.update(world, players[], light, onPlayerHit(player, dmg, kx, ky))` — Ziel = nächster Spieler, Kontaktschaden trifft den überlappenden Spieler, Spawn nahe beliebigem Spieler, Despawn nur wenn von ALLEN weit entfernt. Analog `BossSystem`/`NpcSystem` (NPCs drehen sich zum nächsten Spieler).
4. **`Simulation`-Klasse:** besitzt world, lighting, mobs, bossSys, npcSys, crops, furnaces (Map), players[], Natur-Ticks (natureRng), `tick()` (Weltzeit `TIME_PER_TICK`, Crop-Wachstum, Furnace-Smelt via `tickFurnace` aus interaction.ts:100, Mob/Boss/NPC-Updates). Wiederverwenden: `makePlayer` (game.ts:196), `populate`, `buildVillages`.
5. **`Game` auf LocalPlayer-Wrapper umstellen:** `{ state: PlayerState, interaction: Interaction, input: InputSource, dead: boolean }` — `damagePlayer(player, …)` statt `this.player`; Einzelspieler = Array mit einem Eintrag, Save/Load-Format (SaveData v2) bleibt unverändert kompatibel.

## Phase B — Lokales Co-op (geteilter Bildschirm)

6. **`src/input.ts`:** `InputSource { pollInput(): InputState, pollCursor(): {x,y}, mine, place }`. P1 = heutige Keys+Maus (game.ts:213-267). P2 per `e.code`: Pfeile = laufen/springen, **IJKL** = virtueller Cursor (~20 Tiles/s), **U** = abbauen/angreifen (halten), **O** = platzieren/interagieren, **P**/Numpad = Hotbar. Optional Gamepad-API (Sticks/Buttons → gleiche Struktur, Stretch).
7. **Kamera (game.ts:482-505):** Bounding-Box beider Spieler + Padding → Zoom = min(fitX, fitY, 0.3..1.0), Kamera-Zentrum = Mittelpunkt; Bewegungs-Leash: Spieler werden an den sichtbaren Rand geklemmt (Terraria-Stil).
8. **Co-op-Regeln:** Fenster pausieren die Simulation NICHT mehr (nur der Spieler mit offenem Fenster erhält keine Eingaben; Mobs laufen weiter und können beide verletzen). Tod pro Spieler: Auto-Respawn nach 3s am Spawn (kein gemeinsamer Death-Screen). Spawn: P2 = P1 + 2 Tiles Offset.
9. **UI (`ui.ts`):** kompaktes P2-Panel (HP/XP/Mana) unter den P1-Bars; `refreshPlayer` um Spieler-Index erweitern.
10. **Hauptmenü (`menu.ts` + `main.ts`):** Boot zeigt Menü vor `Game.init`: *Einzelspieler* (bestehender Pfad inkl. Save), *Lokal Co-op (2 Spieler)*, *Online beitreten* (Adresse, Standard `ws://localhost:8080`, Name).

## Phase C — Online (Server + Client)

11. **`net/protocol.ts`** (JSON über WS):
    - C→S: `hello{name}`; `state{x,y,vx,vy,facing,grounded,hp,maxHp,level,heldId}` @20Hz; Aktionen: `break{x,y}` (Server validiert ≤ `MINING_RANGE`), `place{x,y,blockId}`, `attack{mobId,dmg}`, `attackBoss{id,dmg}`, `toggleDoor`, `farmland`, `plantCrop`, `harvest`, `furnaceAction{key,op}`
    - S→C: `welcome{playerId, seed, tiles/walls RLE (rleEncode aus save.ts:9), time, npcs, crops, furnaces, players[]}`; `playerJoined/Left`; `state` (relay, @20Hz); `snapshot{mobs[id,type,x,y,hp,facing], bosses, time, crops}` @10Hz; `tilesDiff[{x,y,tile}]` (alle Server-Welt-Edits inkl. Korrekturen an den Akteur bei Ablehnung); `mobDied{killerId,type,x,y}`; `cropUpdate`; `furnaceState`; `playerHurt{dmg,kx,ky}` (Kontaktschaden aus Server-Mob-KI)
12. **`server/index.ts`** (Node, `ws`, 60Hz): generiert Welt aus Seed (CLI: `--port 8080 --seed <n>`), `Lighting.computeInitial()` einmalig beim Start; pro Tick: Simulation.tick + gesammelte Welt-Edits als `tilesDiff` broadcasten; Aktionen validieren (Reichweite, Tile-Typ) und anwenden; Mobs/Bosse authoritativ (Loot rollt NICHT der Server — der Killer-Client rollt lokal via bestehender `onMobKilled`-Logik game.ts:869). Bosse: Summon-Logik (CRYSTAL/GLOW_TULIP, game.ts:692-708) serverseitig. **Stretch:** Welt-Persistenz in JSON-Datei via RLE (alle 60s + SIGINT).
13. **`net/client.ts`:** Connect/Reconnect, `welcome` → Welt aus RLE dekodieren (rleDecode), `NetMirror` (Mob/Boss/Crop-Spiegel, Remote-Player-Liste mit Lerp-Interpolation), Throttling, Event-Queue (alle Netzereignisse werden zu Beginn des nächsten Ticks angewendet).
14. **`Game` Online-Modus:** WorldView = NetMirror; lokale autoritative Ticks (Mobs, Crops, Zeit, Natur) aus; eigener Spieler läuft lokal weiter (updatePlayer, Zauber, Fischen, Crafting, Handeln — unverändert). `Interaction` läuft gegen den Mob-Spiegel (Vorhersage: HP lokal senken + `attack` senden; Snapshots konvergieren). Neue Hooks in `InteractionEvents` (interaction.ts:132): `onBlockBroken/onBlockPlaced/onDoorToggled` → nur im Online-Modus an Netz gebunden, sonst No-op. Crop-Ernte/Furnace über Server-Request (Server rollt Yield, Client wendet an). Remote-Spieler rendern: `drawPlayer`-Extraktion aus game.ts:554-579 (wiederverwendet für alle Spieler) + DOM-Namensschilder via bestehender Projektion (`floatTextAtWorld` game.ts:1131). Server-Zeit synchronisiert `world.time` (Himmel/Licht). Kein globales Pausen im Online-Modus. Online-Sessions speichern nicht (Server besitzt die Welt; Notiz als bekannte Einschränkung).

## Out of Scope (v1)

Chat, PvP/Friendly Fire, Accounts/Matchmaking/LAN-Discovery, WebRTC, React-Edition-Port, Lockstep-Determinismus, Anti-Cheat über Reichtweiten-Checks hinaus (Co-op-Vertrauensmodell).

## Package-Anpassungen

`threejs/package.json`: `+ws`, `@types/ws` (dep), `+tsx` (dev), Scripts: `"server": "tsx server/index.ts"`. Server-TS über eigenes `server/tsconfig.json` (Node-Lib, ohne DOM), damit Client-tsconfig unverändert bleibt.

## Verifikation

1. `npm run typecheck` (Client) + `tsc -p server/tsconfig.json` — beide clean.
2. **Einzelspieler-Regression:** Menü → Einzelspieler; Save/Load funktioniert wie zuvor (localStorage-Format unverändert); Abbauen, Craften, Boss, Furnace wie bisher.
3. **Lokal Co-op:** `npm run dev` → Menü → Co-op: beide Spieler bewegen sich unabhängig; Kamera zoomt dynamisch; Mob greift den näheren Spieler an; P1-Fenster friert P2 nicht ein; P2 baut mit virtuellem Cursor ab.
4. **Online:** `npm run server` + zwei Browser-Tabs (bzw. zweiter Rechner im LAN): beide sehen sich; Block-Edits synchronisieren in beide Richtungen; gemeinsamer Mob-Kampf (Schaden/Tod/Loot beim Killer); Boss-Summon + Kampf synchron; Furnace/Crops über Server; Tab schließen → `playerLeft` beim anderen.
5. **GUI-Test:** browser-use web-gui-tester-Skill für den Join-Flow (Menü → Online → Adresse eingeben → Welt lädt) mit Screenshots; Server-Konsole auf `tilesDiff`-Größen und Snapshot-Rate prüfen; Join-Payload (RLE-JSON) in der Konsole messen.

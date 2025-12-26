
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { Inventory } from './components/Inventory';
import { CraftingMenu } from './components/CraftingMenu';
import { SkillMenu } from './components/SkillMenu';
import { CharacterMenu } from './components/CharacterMenu';
import { QuestMenu } from './components/QuestMenu';
import { GuideModal } from './components/GuideModal';
import { DraggableWindow } from './components/DraggableWindow';
import { ItemIcon } from './components/ItemIcon';
import { Player, World, AppSettings } from './types';
import { MessageSquare, Map as MapIcon, Settings, Save, RefreshCw, X, Brain, Menu, Hammer, Box, Shield, Scroll, Download, Upload } from 'lucide-react';
import { SAVE_KEY, BLOCK_COLORS, HOTBAR_SIZE, TUTORIAL_QUESTS } from './constants';
import { setGlobalVolume, setMusicVolume, playSound } from './utils/sound';

type WindowType = 'inventory' | 'crafting' | 'skills' | 'character' | 'quests';

const App: React.FC = () => {
  const [playerState, setPlayerState] = useState<Player | null>(null);
  
  // Window State
  const [openWindows, setOpenWindows] = useState<Record<WindowType, boolean>>({
      inventory: false,
      crafting: false,
      skills: false,
      character: false,
      quests: false
  });

  const [windowOrder, setWindowOrder] = useState<WindowType[]>(['inventory', 'crafting', 'skills', 'character', 'quests']);

  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [showFullMap, setShowFullMap] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSaveLoadOpen, setIsSaveLoadOpen] = useState(false);
  const [isSystemMenuOpen, setIsSystemMenuOpen] = useState(false);
  const [showLevelUpNotification, setShowLevelUpNotification] = useState(false);
  
  const [settings, setSettings] = useState<AppSettings>({
      showMiniMap: true,
      musicVolume: 0.5,
      sfxVolume: 0.5,
      particlesEnabled: true
  });

  const worldRef = useRef<World | undefined>(undefined);
  const playerRef = useRef<Player | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleWindow = (type: WindowType) => {
      setOpenWindows(prev => {
          const newState = { ...prev, [type]: !prev[type] };
          if (newState[type]) bringToFront(type);
          return newState;
      });
  };

  const bringToFront = (type: WindowType) => {
      setWindowOrder(prev => {
          const filtered = prev.filter(w => w !== type);
          return [...filtered, type];
      });
  };

  const getZIndex = (type: WindowType) => {
      return 100 + windowOrder.indexOf(type);
  };

  // Global Key Listener for shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        const key = e.key.toLowerCase();
        
        if (key === 'escape') {
            setOpenWindows({ inventory: false, crafting: false, skills: false, character: false, quests: false });
            setIsGuideOpen(false);
            setShowFullMap(false);
            setIsSettingsOpen(false);
            setIsSaveLoadOpen(false);
            setShowLevelUpNotification(false);
            setIsSystemMenuOpen(false);
            return;
        }

        if (key === 'e') toggleWindow('inventory');
        else if (key === 'c') toggleWindow('crafting');
        else if (key === 'k') toggleWindow('skills');
        else if (key === 'r') toggleWindow('character');
        else if (key === 'q') toggleWindow('quests');
        else if (key === 'm') setShowFullMap(prev => !prev);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handlePlayerUpdate = useCallback((player: Player) => {
    // Sanitization: Never accept NaN values from the engine
    if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) {
        return; 
    }

    let defense = 0;
    let attack = 0; 
    
    if (player.equipment.head) defense += player.equipment.head.defense || 0;
    if (player.equipment.body) defense += player.equipment.body.defense || 0;
    if (player.equipment.legs) defense += player.equipment.legs.defense || 0;

    const heldItem = player.inventory[player.selectedSlot];
    if (heldItem && heldItem.damage) {
        attack = heldItem.damage;
    }

    player.defense = defense;
    player.attack = attack;

    // Ensure skills object exists
    if (!player.skills) {
        player.skills = { miningLuck: 0, miningSpeed: 0, agility: 0, defense: 0, strength: 0, alchemy: 0, brewing: 0 };
    }
    // Ensure quest objects exist
    if (!player.questProgress) player.questProgress = {};
    if (!player.completedQuestIds) player.completedQuestIds = [];

    if (playerRef.current) {
        Object.assign(playerRef.current, player);
    }
    
    setPlayerState({ ...player });
  }, []);

  const handleQuestProgress = useCallback((type: 'gather' | 'craft' | 'build' | 'kill', id: number | string, amount: number) => {
      if (!playerRef.current) return;
      
      const p = playerRef.current;
      let updated = false;

      TUTORIAL_QUESTS.forEach(quest => {
          if (p.completedQuestIds.includes(quest.id)) return;
          if (quest.type !== type) return;
          if (quest.targetId !== id) return;

          const current = p.questProgress[quest.id] || 0;
          if (current < quest.targetCount) {
              p.questProgress[quest.id] = current + amount;
              updated = true;

              // Check Completion
              if (p.questProgress[quest.id] >= quest.targetCount) {
                  p.completedQuestIds.push(quest.id);
                  p.wisdomShards += quest.rewardShards;
                  playSound('levelup'); // Reuse sound for reward
                  // Optionally trigger a notification
                  // alert(`Quest Complete: ${quest.title}\nReward: +${quest.rewardShards} Shards`);
              }
          }
      });

      if (updated) {
          handlePlayerUpdate({...p});
      }
  }, [handlePlayerUpdate]);

  const handleLevelUp = useCallback(() => {
      setShowLevelUpNotification(true);
      setTimeout(() => {
          setShowLevelUpNotification(false);
      }, 8000);
  }, []);

  const saveGame = () => {
      if (worldRef.current && playerRef.current) {
          const saveData = {
              world: worldRef.current,
              player: playerRef.current,
              version: SAVE_KEY,
              date: Date.now()
          };
          try {
             localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
             alert('Game Saved to Browser!');
             setIsSaveLoadOpen(false);
             setIsSystemMenuOpen(false);
          } catch(e) {
             alert('Failed to save (Storage Full?)');
          }
      }
  };

  const exportSave = () => {
      if (worldRef.current && playerRef.current) {
          const saveData = {
              world: worldRef.current,
              player: playerRef.current,
              version: SAVE_KEY,
              date: Date.now()
          };
          
          try {
              const dataStr = JSON.stringify(saveData);
              const blob = new Blob([dataStr], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              
              const a = document.createElement('a');
              a.href = url;
              a.download = `DeepAmph_Save_${new Date().toISOString().split('T')[0]}.json`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
              
              setIsSaveLoadOpen(false);
              setIsSystemMenuOpen(false);
          } catch (e) {
              alert('Failed to export save file.');
          }
      }
  };

  const importSave = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
          try {
              const data = event.target?.result as string;
              const parsed = JSON.parse(data);
              
              if (!parsed.world || !parsed.player) {
                  throw new Error("Invalid save file structure");
              }

              processLoadedData(parsed);
              
          } catch (err) {
              console.error(err);
              alert('Invalid Save File');
          }
      };
      reader.readAsText(file);
      // Reset input so same file can be selected again
      e.target.value = '';
  };

  const processLoadedData = (parsed: any) => {
      worldRef.current = parsed.world;
      playerRef.current = parsed.player;
      
      // SANITIZATION
      // Force position reset to allow safe spawn calculation
      if (playerRef.current) {
          playerRef.current.x = -1;
          playerRef.current.y = -1;
          playerRef.current.vx = 0;
          playerRef.current.vy = 0;
      }

      if (!parsed.player.skills) parsed.player.skills = { miningLuck: 0, miningSpeed: 0, agility: 0, defense: 0, strength: 0, alchemy: 0, brewing: 0 };
      if (parsed.player.skills.miningSpeed === undefined) parsed.player.skills.miningSpeed = 0;
      if (parsed.player.skills.alchemy === undefined) parsed.player.skills.alchemy = 0;
      if (parsed.player.skills.brewing === undefined) parsed.player.skills.brewing = 0;
      
      if (!parsed.player.questProgress) parsed.player.questProgress = {};
      if (!parsed.player.completedQuestIds) parsed.player.completedQuestIds = [];

      setPlayerState({...parsed.player});
      setIsSaveLoadOpen(false);
      setIsSystemMenuOpen(false);
      alert("Save Loaded Successfully!");
  };

  const loadGame = () => {
      const data = localStorage.getItem(SAVE_KEY);
      if (data) {
          try {
              const parsed = JSON.parse(data);
              processLoadedData(parsed);
          } catch(e) {
              alert('Save file corrupted');
          }
      } else {
          alert('No save found in browser.');
      }
  };

  const resetGame = () => {
      if (confirm('Are you sure? This will delete your current world progress.')) {
          worldRef.current = undefined;
          playerRef.current = undefined;
          window.location.reload();
      }
  };

  const isPaused = Object.values(openWindows).some(v => v) || isGuideOpen || isSettingsOpen || isSaveLoadOpen;

  // Find current active quest for HUD
  const activeQuest = TUTORIAL_QUESTS.find(q => playerState && !playerState.completedQuestIds.includes(q.id));

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black text-white">
      <GameCanvas 
        onInventoryUpdate={handlePlayerUpdate} 
        onLevelUp={handleLevelUp}
        onQuestProgress={handleQuestProgress}
        worldRef={worldRef}
        playerRef={playerRef}
        isPaused={isPaused}
        settings={settings}
        showFullMap={showFullMap}
      />

      {/* UI Overlay */}
      {playerState && (
        <>
          {/* HUD (Top Left) */}
          <div className="fixed top-4 left-4 font-bold pixel-font drop-shadow-md z-10 pointer-events-none text-shadow select-none">
            <div className="text-yellow-400">Time: {Math.floor(worldRef.current?.time || 0)}</div>
            
            <div className="text-red-500 mt-1 flex items-center gap-2">
                 <span>HP: {playerState.health}/{playerState.maxHealth}</span>
                 <div className="w-24 h-3 bg-gray-800 border border-gray-600 relative">
                     <div 
                        className="h-full bg-red-600" 
                        style={{ width: `${(playerState.health / playerState.maxHealth) * 100}%` }} 
                     />
                 </div>
            </div>

            <div className="text-green-400 mt-1 flex items-center gap-2 text-xs">
                 <span>LVL {playerState.level}</span>
                 <div className="w-24 h-2 bg-gray-800 border border-gray-600 relative">
                     <div 
                        className="h-full bg-green-500" 
                        style={{ width: `${(playerState.xp / playerState.xpToNextLevel) * 100}%` }} 
                     />
                 </div>
            </div>

            {/* Current Quest HUD */}
            {activeQuest && (
                <div className="mt-4 bg-black/50 p-2 rounded border border-gray-600 max-w-[200px]">
                    <div className="text-xs text-yellow-300 mb-1">Current Objective</div>
                    <div className="text-[10px] text-white leading-tight mb-1">{activeQuest.title}</div>
                    <div className="w-full h-1.5 bg-gray-700 rounded-full">
                        <div 
                            className="h-full bg-blue-500" 
                            style={{ width: `${((playerState.questProgress[activeQuest.id] || 0) / activeQuest.targetCount) * 100}%` }}
                        />
                    </div>
                    <div className="text-[9px] text-right text-gray-400">
                        {playerState.questProgress[activeQuest.id] || 0} / {activeQuest.targetCount}
                    </div>
                </div>
            )}
          </div>

          {/* HOTBAR (Fixed, always visible) */}
          <div className="fixed top-4 left-1/2 transform -translate-x-1/2 flex gap-1 z-40 pointer-events-auto">
            {playerState.inventory.slice(0, HOTBAR_SIZE).map((item, i) => (
                <div
                    key={i}
                    onClick={() => handlePlayerUpdate({ ...playerState, selectedSlot: i })}
                    className={`
                      w-10 h-10 md:w-12 md:h-12 border-2 relative cursor-pointer flex items-center justify-center
                      ${playerState.selectedSlot === i ? 'border-yellow-400 bg-gray-700' : 'border-gray-600 bg-gray-800'}
                      hover:bg-gray-700 transition-all shadow-lg
                    `}
                >
                    {item.count > 0 && (
                      <>
                        <ItemIcon item={item} size={28} />
                        <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold drop-shadow-md pixel-font">
                          {item.count > 1 ? item.count : ''}
                        </span>
                      </>
                    )}
                </div>
            ))}
          </div>

          {/* WINDOWS */}
          <DraggableWindow
            title="Backpack"
            isOpen={openWindows.inventory}
            onClose={() => toggleWindow('inventory')}
            initialPosition={{ x: 100, y: 100 }}
            zIndex={getZIndex('inventory')}
            onFocus={() => bringToFront('inventory')}
            icon={<Box size={16}/>}
            headerColor="bg-[#4e342e]"
            borderColor="border-[#3e2723]"
          >
             <Inventory player={playerState} onUpdatePlayer={handlePlayerUpdate} />
          </DraggableWindow>

          <DraggableWindow
            title="Crafting"
            isOpen={openWindows.crafting}
            onClose={() => toggleWindow('crafting')}
            initialPosition={{ x: 400, y: 150 }}
            zIndex={getZIndex('crafting')}
            onFocus={() => bringToFront('crafting')}
            icon={<Hammer size={16}/>}
            headerColor="bg-blue-800"
            borderColor="border-blue-600"
          >
             <CraftingMenu player={playerState} onUpdatePlayer={handlePlayerUpdate} onQuestProgress={handleQuestProgress} />
          </DraggableWindow>

          <DraggableWindow
            title="Skills"
            isOpen={openWindows.skills}
            onClose={() => toggleWindow('skills')}
            initialPosition={{ x: 600, y: 100 }}
            zIndex={getZIndex('skills')}
            onFocus={() => bringToFront('skills')}
            icon={<Brain size={16}/>}
            headerColor="bg-purple-800"
            borderColor="border-purple-600"
          >
             <SkillMenu player={playerState} onUpdatePlayer={handlePlayerUpdate} />
          </DraggableWindow>

          <DraggableWindow
            title="Hero"
            isOpen={openWindows.character}
            onClose={() => toggleWindow('character')}
            initialPosition={{ x: 200, y: 400 }}
            zIndex={getZIndex('character')}
            onFocus={() => bringToFront('character')}
            icon={<Shield size={16}/>}
            headerColor="bg-emerald-800"
            borderColor="border-emerald-600"
          >
             <CharacterMenu player={playerState} onUpdatePlayer={handlePlayerUpdate} />
          </DraggableWindow>

          <DraggableWindow
            title="Quests"
            isOpen={openWindows.quests}
            onClose={() => toggleWindow('quests')}
            initialPosition={{ x: 100, y: 250 }}
            zIndex={getZIndex('quests')}
            onFocus={() => bringToFront('quests')}
            icon={<Scroll size={16}/>}
            headerColor="bg-[#5d4037]"
            borderColor="border-[#795548]"
          >
             <QuestMenu player={playerState} />
          </DraggableWindow>


          {/* Level Up Notification */}
          {showLevelUpNotification && (
              <div className="fixed top-20 left-1/2 transform -translate-x-1/2 bg-gray-900 border-4 border-yellow-500 p-4 rounded-lg shadow-2xl z-50 flex flex-col items-center animate-bounce">
                  <h2 className="text-yellow-400 text-xl font-bold pixel-font mb-2">LEVEL UP!</h2>
                  <p className="text-white text-sm mb-4">+3 Wisdom Shards gained</p>
                  <button 
                    onClick={() => { setShowLevelUpNotification(false); toggleWindow('skills'); }}
                    className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded pixel-font flex items-center gap-2"
                  >
                      <Brain size={16} /> Open Skill Tree
                  </button>
                  <button 
                    onClick={() => setShowLevelUpNotification(false)}
                    className="absolute -top-3 -right-3 bg-red-600 rounded-full p-1 border-2 border-white hover:bg-red-500"
                  >
                      <X size={12} />
                  </button>
              </div>
          )}

          {/* Guide Button */}
          {!isPaused && (
            <button 
                onClick={() => setIsGuideOpen(true)}
                className="fixed bottom-20 left-4 bg-blue-600 hover:bg-blue-500 text-white p-3 rounded-full shadow-lg border-2 border-white transition-transform hover:scale-110 z-20 pointer-events-auto"
                title="Ask Guide"
            >
                <MessageSquare size={24} />
            </button>
          )}

          {worldRef.current && (
            <GuideModal 
              isOpen={isGuideOpen} 
              onClose={() => setIsGuideOpen(false)}
              player={playerState}
              world={worldRef.current}
            />
          )}

          {/* SYSTEM MENU (Bottom Left) */}
          <div className="fixed bottom-4 left-4 z-50 flex flex-col-reverse gap-2 items-start pointer-events-auto">
             <button 
                onClick={() => setIsSystemMenuOpen(!isSystemMenuOpen)}
                className="bg-gray-800 hover:bg-gray-700 text-white p-3 rounded-full border-2 border-gray-500 shadow-lg transition-transform active:scale-95"
                title="System Menu"
             >
                <Menu size={24} />
             </button>
             
             {isSystemMenuOpen && (
                 <div className="flex flex-col gap-2 bg-gray-900/90 p-2 rounded-lg border border-gray-600 mb-2 animate-in slide-in-from-bottom-5 fade-in">
                     <button onClick={() => { setIsSettingsOpen(true); setIsSystemMenuOpen(false); }} className="flex items-center gap-2 px-4 py-2 hover:bg-gray-700 rounded text-sm pixel-font">
                         <Settings size={16} /> Settings
                     </button>
                     <button onClick={() => { setIsSaveLoadOpen(true); setIsSystemMenuOpen(false); }} className="flex items-center gap-2 px-4 py-2 hover:bg-gray-700 rounded text-sm pixel-font">
                         <Save size={16} /> Save / Load
                     </button>
                     <button onClick={resetGame} className="flex items-center gap-2 px-4 py-2 hover:bg-red-900/50 text-red-400 rounded text-sm pixel-font">
                         <RefreshCw size={16} /> Reset World
                     </button>
                 </div>
             )}
          </div>

          {/* ACTION SIDEBAR (Right Center) */}
          <div className="fixed right-2 top-1/2 transform -translate-y-1/2 z-40 flex flex-col gap-2 bg-gray-900/80 p-2 rounded-xl border-2 border-gray-700 shadow-xl pointer-events-auto backdrop-blur-sm">
             <button onClick={() => toggleWindow('inventory')} className={`p-3 rounded-lg border border-gray-600 transition-colors group relative ${openWindows.inventory ? 'bg-yellow-900/50 border-yellow-500' : 'bg-gray-800 hover:bg-gray-700'}`} title="Inventory (E)">
                 <Box size={24} className="text-yellow-500" />
                 <span className="absolute right-full mr-2 bg-black px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pixel-font">Inventory (E)</span>
             </button>

             <button onClick={() => toggleWindow('crafting')} className={`p-3 rounded-lg border border-gray-600 transition-colors group relative ${openWindows.crafting ? 'bg-blue-900/50 border-blue-500' : 'bg-gray-800 hover:bg-gray-700'}`} title="Crafting (C)">
                 <Hammer size={24} className="text-blue-400" />
                 <span className="absolute right-full mr-2 bg-black px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pixel-font">Crafting (C)</span>
             </button>

             <button onClick={() => toggleWindow('skills')} className={`p-3 rounded-lg border border-gray-600 transition-colors group relative ${openWindows.skills ? 'bg-purple-900/50 border-purple-500' : 'bg-gray-800 hover:bg-gray-700'}`} title="Skills (K)">
                 <Brain size={24} className="text-purple-400" />
                 <span className="absolute right-full mr-2 bg-black px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pixel-font">Skills (K)</span>
             </button>
             
             <button onClick={() => toggleWindow('character')} className={`p-3 rounded-lg border border-gray-600 transition-colors group relative ${openWindows.character ? 'bg-green-900/50 border-green-500' : 'bg-gray-800 hover:bg-gray-700'}`} title="Character (R)">
                 <Shield size={24} className="text-green-400" />
                 <span className="absolute right-full mr-2 bg-black px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pixel-font">Character (R)</span>
             </button>

             <button onClick={() => toggleWindow('quests')} className={`p-3 rounded-lg border border-gray-600 transition-colors group relative ${openWindows.quests ? 'bg-amber-900/50 border-amber-500' : 'bg-gray-800 hover:bg-gray-700'}`} title="Quests (Q)">
                 <Scroll size={24} className="text-amber-400" />
                 <span className="absolute right-full mr-2 bg-black px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pixel-font">Quests (Q)</span>
             </button>

             <div className="h-0.5 w-full bg-gray-700 my-1"></div>

             <button onClick={() => setShowFullMap(!showFullMap)} className={`p-3 bg-gray-800 hover:bg-gray-700 rounded-lg border border-gray-600 transition-colors group relative ${showFullMap ? 'text-yellow-400 border-yellow-500' : 'text-gray-400'}`} title="Map (M)">
                 <MapIcon size={24} />
                 <span className="absolute right-full mr-2 bg-black px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pixel-font">Map (M)</span>
             </button>
          </div>

          {/* Settings Modal */}
          {isSettingsOpen && (
              <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
                  <div className="bg-gray-800 p-6 rounded border-2 border-gray-500 w-80 relative">
                      <button onClick={() => setIsSettingsOpen(false)} className="absolute top-2 right-2 text-gray-400 hover:text-white"><X size={20}/></button>
                      <h2 className="text-xl font-bold pixel-font mb-4 text-center">Settings</h2>
                      
                      <div className="space-y-4">
                          <div className="flex justify-between items-center">
                              <span>Mini-Map</span>
                              <input 
                                type="checkbox" 
                                checked={settings.showMiniMap} 
                                onChange={e => setSettings({...settings, showMiniMap: e.target.checked})}
                              />
                          </div>
                          <div className="flex justify-between items-center">
                              <span>Particles</span>
                              <input 
                                type="checkbox" 
                                checked={settings.particlesEnabled} 
                                onChange={e => setSettings({...settings, particlesEnabled: e.target.checked})}
                              />
                          </div>
                          
                          {/* SFX Volume */}
                          <div>
                              <div className="flex justify-between mb-1">
                                  <span>SFX Volume</span>
                                  <span>{Math.round(settings.sfxVolume * 100)}%</span>
                              </div>
                              <input 
                                type="range" min="0" max="1" step="0.1" 
                                value={settings.sfxVolume}
                                onChange={e => {
                                    const v = parseFloat(e.target.value);
                                    setSettings({...settings, sfxVolume: v});
                                    setGlobalVolume(v);
                                }}
                                className="w-full"
                              />
                          </div>

                          {/* Music Volume */}
                          <div>
                              <div className="flex justify-between mb-1">
                                  <span>Music Volume</span>
                                  <span>{Math.round(settings.musicVolume * 100)}%</span>
                              </div>
                              <input 
                                type="range" min="0" max="1" step="0.1" 
                                value={settings.musicVolume}
                                onChange={e => {
                                    const v = parseFloat(e.target.value);
                                    setSettings({...settings, musicVolume: v});
                                    setMusicVolume(v);
                                }}
                                className="w-full"
                              />
                          </div>
                      </div>
                  </div>
              </div>
          )}

          {/* Save/Load Modal */}
          {isSaveLoadOpen && (
              <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
                  <div className="bg-gray-800 p-6 rounded border-2 border-gray-500 w-80 relative text-center">
                      <button onClick={() => setIsSaveLoadOpen(false)} className="absolute top-2 right-2 text-gray-400 hover:text-white"><X size={20}/></button>
                      <h2 className="text-xl font-bold pixel-font mb-4">Game Menu</h2>
                      
                      <div className="space-y-4">
                          {/* Browser Storage Section */}
                          <div className="p-3 bg-gray-900 rounded border border-gray-700 space-y-2">
                              <h3 className="text-xs text-gray-400 uppercase font-bold tracking-wider">Browser Storage</h3>
                              <button onClick={saveGame} className="w-full bg-green-700 hover:bg-green-600 py-2 rounded font-bold pixel-font flex items-center justify-center gap-2">
                                  <Save size={16} /> Quick Save
                              </button>
                              <button onClick={loadGame} className="w-full bg-blue-700 hover:bg-blue-600 py-2 rounded font-bold pixel-font flex items-center justify-center gap-2">
                                  <RefreshCw size={16} /> Quick Load
                              </button>
                          </div>

                          {/* Local File Section */}
                          <div className="p-3 bg-gray-900 rounded border border-gray-700 space-y-2">
                              <h3 className="text-xs text-gray-400 uppercase font-bold tracking-wider">Local File</h3>
                              <button onClick={exportSave} className="w-full bg-purple-700 hover:bg-purple-600 py-2 rounded font-bold pixel-font flex items-center justify-center gap-2">
                                  <Download size={16} /> Export to File
                              </button>
                              <button onClick={() => fileInputRef.current?.click()} className="w-full bg-orange-700 hover:bg-orange-600 py-2 rounded font-bold pixel-font flex items-center justify-center gap-2">
                                  <Upload size={16} /> Import from File
                              </button>
                              <input 
                                ref={fileInputRef}
                                type="file" 
                                accept=".json" 
                                className="hidden" 
                                onChange={importSave}
                              />
                          </div>
                      </div>
                  </div>
              </div>
          )}

        </>
      )}
    </div>
  );
};

export default App;

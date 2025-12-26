
import React, { useState } from 'react';
import { Player, BlockType, Item, ItemType } from '../types';
import { BLOCK_COLORS } from '../constants';
import { Shield, Sword, ChevronLeft, XCircle } from 'lucide-react';
import { ItemIcon } from './ItemIcon';

interface CharacterMenuProps {
  player: Player;
  onUpdatePlayer: (player: Player) => void;
}

export const CharacterMenu: React.FC<CharacterMenuProps> = ({ player, onUpdatePlayer }) => {
  const [activeSlot, setActiveSlot] = useState<'head' | 'body' | 'legs' | null>(null);

  // Unequip current item to first empty inventory slot
  const handleUnequip = () => {
    if (!activeSlot) return;
    const item = player.equipment[activeSlot];
    if (!item) return;

    const newPlayer = { ...player };
    const emptyIdx = newPlayer.inventory.findIndex(i => i.count === 0 || i.id === BlockType.AIR);
    
    if (emptyIdx !== -1) {
      newPlayer.inventory[emptyIdx] = item;
      newPlayer.equipment[activeSlot] = null;
      onUpdatePlayer(newPlayer);
    }
    setActiveSlot(null);
  };

  // Equip item from inventory (Swap logic)
  const handleEquip = (inventoryIndex: number) => {
      if (!activeSlot) return;
      const newItem = player.inventory[inventoryIndex];
      const currentItem = player.equipment[activeSlot];

      const newPlayer = { ...player };
      
      // Put current equipped item back into the specific inventory slot we took the new item from
      if (currentItem) {
          newPlayer.inventory[inventoryIndex] = currentItem;
      } else {
          // Clear the inventory slot
          newPlayer.inventory[inventoryIndex] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
      }

      newPlayer.equipment[activeSlot] = newItem;
      onUpdatePlayer(newPlayer);
      setActiveSlot(null);
  };

  // Filter inventory for compatible items
  const compatibleItems = activeSlot 
    ? player.inventory
        .map((item, index) => ({ item, index })) // Keep track of original index
        .filter(({ item }) => item.type === ItemType.ARMOR && item.armorSlot === activeSlot)
    : [];

  return (
    <div className="bg-emerald-950 flex flex-col h-full w-full relative overflow-hidden">
        
        {/* HEADER / BACK BUTTON */}
        {activeSlot ? (
            <div className="bg-emerald-900 p-2 flex items-center gap-2 border-b border-emerald-700">
                <button 
                    onClick={() => setActiveSlot(null)}
                    className="p-1 hover:bg-emerald-800 rounded text-emerald-200"
                >
                    <ChevronLeft size={20} />
                </button>
                <span className="font-bold pixel-font text-white capitalize">Select {activeSlot}</span>
            </div>
        ) : (
             <div className="bg-emerald-900 p-2 border-b border-emerald-700 text-center">
                <span className="font-bold pixel-font text-emerald-100">Equipment</span>
            </div>
        )}

        <div className="p-6 flex flex-col gap-6 h-full overflow-y-auto">
            
            {!activeSlot ? (
                /* --- MAIN VIEW (SLOTS + STATS) --- */
                <>
                    {/* Equipment Slots */}
                    <div className="flex gap-4 justify-center">
                        {['head', 'body', 'legs'].map((slot) => {
                            const s = slot as 'head'|'body'|'legs';
                            const item = player.equipment[s];
                            return (
                                <div key={slot} className="flex flex-col items-center gap-1 group">
                                    <div 
                                        onClick={() => setActiveSlot(s)}
                                        className={`
                                            w-16 h-16 bg-black/40 border-2 flex items-center justify-center cursor-pointer transition-all
                                            ${item ? 'border-yellow-400 bg-yellow-900/20' : 'border-emerald-700 hover:border-emerald-400 hover:scale-105'}
                                        `}
                                    >
                                        {item ? (
                                            <ItemIcon item={item} size={40} />
                                        ) : (
                                            <span className="text-emerald-700 text-[10px] uppercase font-bold">{slot}</span>
                                        )}
                                    </div>
                                    {item ? (
                                        <span className="text-[10px] text-yellow-500 max-w-[64px] text-center truncate font-bold">{item.name}</span>
                                    ) : (
                                        <span className="text-[10px] text-emerald-800">Empty</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Stats Panel */}
                    <div className="w-full space-y-3 mt-4">
                        <div className="bg-black/30 p-3 rounded border border-emerald-800 flex justify-between items-center">
                            <span className="text-emerald-400 font-bold flex items-center gap-2"><Shield size={18} /> Armor</span>
                            <span className="text-2xl font-bold text-white pixel-font">{player.defense}</span>
                        </div>
                        <div className="bg-black/30 p-3 rounded border border-emerald-800 flex justify-between items-center">
                            <span className="text-red-400 font-bold flex items-center gap-2"><Sword size={18} /> Damage</span>
                            <span className="text-2xl font-bold text-white pixel-font">{player.attack}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-black/30 p-2 rounded border border-emerald-800">
                                <span className="text-gray-400 text-xs block mb-1">Speed</span>
                                <span className="text-white pixel-font text-sm">{Math.round(100 + (player.skills?.agility || 0)*10)}%</span>
                            </div>
                            <div className="bg-black/30 p-2 rounded border border-emerald-800">
                                <span className="text-yellow-400 text-xs block mb-1">Mining</span>
                                <span className="text-white pixel-font text-sm">{Math.round(100 + (player.skills?.miningSpeed || 0)*15)}%</span>
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                /* --- SELECTION VIEW (INVENTORY FILTER) --- */
                <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-right-4 duration-200">
                    
                    {/* Current Equipped Item Actions */}
                    {player.equipment[activeSlot] && (
                        <button 
                            onClick={handleUnequip}
                            className="w-full bg-red-900/50 hover:bg-red-800 border border-red-700 text-red-200 p-3 rounded flex items-center justify-center gap-2 transition-colors"
                        >
                            <XCircle size={18} /> Unequip Current
                        </button>
                    )}

                    <div className="text-xs text-emerald-400 uppercase font-bold tracking-wider mb-[-10px]">Available Items</div>

                    {/* List of Compatible Items */}
                    <div className="grid grid-cols-4 gap-2">
                        {compatibleItems.map(({ item, index }) => (
                            <div 
                                key={index}
                                onClick={() => handleEquip(index)}
                                className="aspect-square bg-gray-800 border border-gray-600 hover:border-yellow-400 hover:bg-gray-700 cursor-pointer rounded flex flex-col items-center justify-center gap-1 group relative"
                                title={item.name}
                            >
                                <ItemIcon item={item} size={32} />
                                <div className="absolute bottom-0 right-1 text-[9px] text-green-400 font-bold">+{item.defense}</div>
                            </div>
                        ))}
                    </div>

                    {compatibleItems.length === 0 && (
                        <div className="text-center py-10 text-emerald-800 italic">
                            No {activeSlot} armor found in backpack.
                        </div>
                    )}
                </div>
            )}

        </div>
    </div>
  );
};

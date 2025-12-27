import React, { useState } from 'react';
import { Player, BlockType, Item, ItemType, EnchantingState, Enchantment } from '../types';
import { ENCHANTMENT_DEFINITIONS, getItemDef, TILE_SIZE } from '../constants';
import { ItemIcon } from './ItemIcon';
import { Sparkles } from 'lucide-react';

interface EnchantingMenuProps {
  player: Player;
  enchantingState: EnchantingState;
  onUpdatePlayer: (player: Player) => void;
  onUpdateEnchanting: (state: EnchantingState) => void;
  onClose: () => void;
}

export const EnchantingMenu: React.FC<EnchantingMenuProps> = ({ 
  player, 
  enchantingState, 
  onUpdatePlayer, 
  onUpdateEnchanting,
  onClose 
}) => {
  const [selectedEnchantment, setSelectedEnchantment] = useState<string | null>(enchantingState.selectedEnchantment);

  const getItemCount = (itemId: BlockType | number): number => {
    return player.inventory.reduce((acc, item) => item.id === itemId ? acc + item.count : acc, 0);
  };

  const getAvailableEnchantments = (item: Item | null): string[] => {
    if (!item) return [];
    
    const applicableEnchantments: string[] = [];
    
    Object.keys(ENCHANTMENT_DEFINITIONS).forEach(key => {
      const enchant = ENCHANTMENT_DEFINITIONS[key];
      if (enchant.applicableTo === 'all' || 
          (enchant.applicableTo === 'tool' && (item.type === ItemType.TOOL || item.toolType)) ||
          (enchant.applicableTo === 'weapon' && item.type === ItemType.WEAPON) ||
          (enchant.applicableTo === 'armor' && item.type === ItemType.ARMOR)) {
        applicableEnchantments.push(key);
      }
    });
    
    return applicableEnchantments;
  };

  const getEnchantmentLevel = (item: Item, enchantId: string): number => {
    if (!item.enchantments) return 0;
    const enchant = item.enchantments.find(e => e.id === enchantId);
    return enchant ? enchant.level : 0;
  };

  const canEnchant = (item: Item, enchantId: string): boolean => {
    if (!item || item.count <= 0) return false;
    if (item.type !== ItemType.TOOL && item.type !== ItemType.WEAPON && item.type !== ItemType.ARMOR) return false;
    
    const enchantDef = ENCHANTMENT_DEFINITIONS[enchantId];
    if (!enchantDef) return false;
    
    const currentLevel = getEnchantmentLevel(item, enchantId);
    if (currentLevel >= enchantDef.maxLevel) return false;
    
    // Check if player has enough XP and Lapis
    const cost = enchantDef.costPerLevel * (currentLevel + 1);
    if (player.xp < cost) return false;
    if (getItemCount(BlockType.LAPIS_LAZULI) < (currentLevel + 1)) return false;
    
    return true;
  };

  const handleEnchant = (item: Item, enchantId: string) => {
    if (!canEnchant(item, enchantId)) return;
    
    const enchantDef = ENCHANTMENT_DEFINITIONS[enchantId];
    const currentLevel = getEnchantmentLevel(item, enchantId);
    const newLevel = currentLevel + 1;
    const cost = enchantDef.costPerLevel * newLevel;
    
    // Consume XP and Lapis
    const newPlayer = { ...player };
    newPlayer.xp = Math.max(0, newPlayer.xp - cost);
    
    // Remove Lapis
    const newInventory = [...player.inventory];
    let lapisNeeded = newLevel;
    for (let i = 0; i < newInventory.length && lapisNeeded > 0; i++) {
      if (newInventory[i].id === BlockType.LAPIS_LAZULI) {
        const take = Math.min(newInventory[i].count, lapisNeeded);
        newInventory[i].count -= take;
        lapisNeeded -= take;
        if (newInventory[i].count <= 0) {
          newInventory[i] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
        }
      }
    }
    
    // Add enchantment to item
    const itemIndex = newInventory.findIndex(i => i.id === item.id && i.count > 0);
    if (itemIndex !== -1) {
      const enchantedItem = { ...newInventory[itemIndex] };
      if (!enchantedItem.enchantments) enchantedItem.enchantments = [];
      
      const existingEnchant = enchantedItem.enchantments.findIndex(e => e.id === enchantId);
      if (existingEnchant >= 0) {
        enchantedItem.enchantments[existingEnchant].level = newLevel;
      } else {
        enchantedItem.enchantments.push({
          id: enchantId,
          name: enchantDef.name,
          level: newLevel,
          applicableTo: enchantDef.applicableTo
        });
      }
      
      newInventory[itemIndex] = enchantedItem;
    }
    
    const newState: EnchantingState = {
      ...enchantingState,
      item: newInventory.find(i => i.id === item.id && i.count > 0) || null
    };
    
    onUpdateEnchanting(newState);
    onUpdatePlayer({ ...newPlayer, inventory: newInventory });
  };

  const addItem = (item: Item) => {
    if (item.type !== ItemType.TOOL && item.type !== ItemType.WEAPON && item.type !== ItemType.ARMOR) return;
    
    const newInventory = [...player.inventory];
    const itemIndex = newInventory.findIndex(i => i.id === item.id && i.count > 0);
    if (itemIndex === -1) return;
    
    const newItem = { ...newInventory[itemIndex] };
    newItem.count--;
    if (newItem.count <= 0) {
      newInventory[itemIndex] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
    } else {
      newInventory[itemIndex] = newItem;
    }
    
    const newState: EnchantingState = {
      ...enchantingState,
      item: { ...item, count: 1 }
    };
    
    onUpdateEnchanting(newState);
    onUpdatePlayer({ ...player, inventory: newInventory });
  };

  const takeItem = () => {
    if (!enchantingState.item) return;
    
    const newInventory = [...player.inventory];
    let added = false;
    
    // Try to stack
    for (let i = 0; i < newInventory.length; i++) {
      if (newInventory[i].id === enchantingState.item.id && 
          JSON.stringify(newInventory[i].enchantments) === JSON.stringify(enchantingState.item.enchantments)) {
        newInventory[i].count++;
        added = true;
        break;
      }
    }
    
    // Find empty slot
    if (!added) {
      const emptyIndex = newInventory.findIndex(i => i.count === 0);
      if (emptyIndex !== -1) {
        newInventory[emptyIndex] = { ...enchantingState.item };
        added = true;
      }
    }
    
    if (added) {
      const newState: EnchantingState = { ...enchantingState, item: null };
      onUpdateEnchanting(newState);
      onUpdatePlayer({ ...player, inventory: newInventory });
    }
  };

  const getEnchantableItems = (): Item[] => {
    return player.inventory.filter(item => {
      if (item.count <= 0) return false;
      return item.type === ItemType.TOOL || item.type === ItemType.WEAPON || item.type === ItemType.ARMOR;
    });
  };

  const availableEnchantments = getAvailableEnchantments(enchantingState.item);

  return (
    <div className="bg-slate-900 p-4 w-full h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold pixel-font text-white flex items-center gap-2">
          <Sparkles size={20} className="text-purple-400" />
          Enchanting Table
        </h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white transition-colors"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 flex flex-col gap-4 overflow-y-auto">
        {/* Item Slot */}
        <div className="bg-slate-800 p-4 rounded border-2 border-slate-700">
          <div className="text-xs text-gray-400 mb-2">Item to Enchant</div>
          <div className="w-16 h-16 bg-slate-900 border-2 border-slate-600 flex items-center justify-center relative">
            {enchantingState.item ? (
              <>
                <ItemIcon item={enchantingState.item} size={48} />
                <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold">
                  {enchantingState.item.count}
                </span>
                {enchantingState.item.enchantments && enchantingState.item.enchantments.length > 0 && (
                  <div className="absolute top-0 right-0 bg-purple-600 text-white text-[8px] px-1 rounded">
                    ✨
                  </div>
                )}
              </>
            ) : (
              <span className="text-gray-600 text-xs">Empty</span>
            )}
          </div>
          {enchantingState.item && (
            <button
              onClick={takeItem}
              className="mt-2 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded pixel-font transition-colors"
            >
              Take Item
            </button>
          )}
        </div>

        {/* Available Items */}
        {!enchantingState.item && (
          <div className="bg-slate-800 p-3 rounded border border-slate-700">
            <div className="text-xs text-gray-400 mb-2 font-bold">Enchantable Items</div>
            <div className="grid grid-cols-4 gap-2">
              {getEnchantableItems().map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => addItem(item)}
                  className="w-12 h-12 bg-slate-900 border-2 border-slate-600 hover:border-purple-500 flex items-center justify-center relative transition-colors"
                >
                  <ItemIcon item={item} size={32} />
                  <span className="absolute bottom-0 right-0.5 text-[8px] text-white font-bold">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Enchantments List */}
        {enchantingState.item && (
          <div className="bg-slate-800 p-3 rounded border border-slate-700 flex-1 overflow-y-auto">
            <div className="text-xs text-gray-400 mb-2 font-bold">Available Enchantments</div>
            <div className="space-y-2">
              {availableEnchantments.map(enchantId => {
                const enchantDef = ENCHANTMENT_DEFINITIONS[enchantId];
                const currentLevel = getEnchantmentLevel(enchantingState.item!, enchantId);
                const canApply = canEnchant(enchantingState.item!, enchantId);
                const cost = enchantDef.costPerLevel * (currentLevel + 1);
                const lapisNeeded = currentLevel + 1;
                
                return (
                  <div
                    key={enchantId}
                    className={`p-3 rounded border-2 ${
                      canApply ? 'border-slate-600 hover:border-purple-500' : 'border-red-600 opacity-50'
                    } transition-colors`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="text-sm font-bold text-white">
                          {enchantDef.name} {currentLevel > 0 ? `(${currentLevel})` : ''}
                        </div>
                        <div className="text-xs text-gray-400">{enchantDef.description}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          Level: {currentLevel}/{enchantDef.maxLevel}
                        </div>
                        <div className="text-xs text-yellow-400 mt-1">
                          Cost: {cost} XP + {lapisNeeded} Lapis
                        </div>
                        {!canApply && (
                          <div className="text-xs text-red-400 mt-1">
                            {currentLevel >= enchantDef.maxLevel ? 'Max level reached' :
                             player.xp < cost ? 'Not enough XP' :
                             getItemCount(BlockType.LAPIS_LAZULI) < lapisNeeded ? 'Not enough Lapis' :
                             'Cannot enchant'}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => handleEnchant(enchantingState.item!, enchantId)}
                        disabled={!canApply}
                        className={`ml-4 px-4 py-2 rounded font-bold pixel-font text-xs transition-colors ${
                          canApply
                            ? 'bg-purple-600 hover:bg-purple-700 text-white'
                            : 'bg-gray-600 text-gray-400 cursor-not-allowed'
                        }`}
                      >
                        Enchant
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Current Enchantments Display */}
        {enchantingState.item && enchantingState.item.enchantments && enchantingState.item.enchantments.length > 0 && (
          <div className="bg-slate-800 p-3 rounded border border-slate-700">
            <div className="text-xs text-gray-400 mb-2 font-bold">Current Enchantments</div>
            <div className="space-y-1">
              {enchantingState.item.enchantments.map((enchant, idx) => (
                <div key={idx} className="text-xs text-purple-300">
                  {enchant.name} {enchant.level > 1 ? `(${enchant.level})` : ''}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


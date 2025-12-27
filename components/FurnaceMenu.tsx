import React, { useState, useEffect } from 'react';
import { Player, BlockType, Item, ItemType, FurnaceState, SmeltingRecipe } from '../types';
import { SMELTING_RECIPES, FUEL_VALUES, getItemDef, TILE_SIZE } from '../constants';
import { ItemIcon } from './ItemIcon';
import { Flame } from 'lucide-react';

interface FurnaceMenuProps {
  player: Player;
  furnaceState: FurnaceState;
  onUpdatePlayer: (player: Player) => void;
  onUpdateFurnace: (state: FurnaceState) => void;
  onClose: () => void;
}

export const FurnaceMenu: React.FC<FurnaceMenuProps> = ({ 
  player, 
  furnaceState, 
  onUpdatePlayer, 
  onUpdateFurnace,
  onClose 
}) => {
  const [localState, setLocalState] = useState<FurnaceState>(furnaceState);

  // Update furnace state every frame
  useEffect(() => {
    const interval = setInterval(() => {
      updateFurnace();
    }, 100); // Update every 100ms

    return () => clearInterval(interval);
  }, [localState]);

  const updateFurnace = () => {
    if (!localState.input || !localState.fuel || localState.fuelRemaining <= 0) {
      if (localState.isActive) {
        setLocalState({ ...localState, isActive: false, progress: 0 });
      }
      return;
    }

    // Find recipe
    const recipe = SMELTING_RECIPES.find(r => r.input === localState.input?.id);
    if (!recipe) {
      setLocalState({ ...localState, isActive: false, progress: 0 });
      return;
    }

    // Check if we need more fuel
    if (localState.fuelRemaining <= 0 && localState.fuel) {
      const fuelValue = FUEL_VALUES[localState.fuel.id as number] || 0;
      if (fuelValue > 0 && localState.fuel.count > 0) {
        const newFuel = { ...localState.fuel };
        newFuel.count--;
        if (newFuel.count <= 0) {
          setLocalState({ ...localState, fuel: null, fuelRemaining: 0, isActive: false, progress: 0 });
          onUpdateFurnace({ ...localState, fuel: null, fuelRemaining: 0, isActive: false, progress: 0 });
          return;
        }
        setLocalState({ ...localState, fuel: newFuel, fuelRemaining: fuelValue });
        onUpdateFurnace({ ...localState, fuel: newFuel, fuelRemaining: fuelValue });
        return;
      }
    }

    // Progress smelting
    if (localState.fuelRemaining > 0) {
      const newProgress = Math.min(1, localState.progress + (100 / recipe.smeltTime));
      
      if (newProgress >= 1) {
        // Complete smelting
        completeSmelting(recipe);
      } else {
        setLocalState({ ...localState, progress: newProgress, isActive: true, fuelRemaining: localState.fuelRemaining - (100 / recipe.smeltTime) });
        onUpdateFurnace({ ...localState, progress: newProgress, isActive: true, fuelRemaining: localState.fuelRemaining - (100 / recipe.smeltTime) });
      }
    }
  };

  const completeSmelting = (recipe: SmeltingRecipe) => {
    if (!localState.input) return;

    // Remove input
    const newInput = { ...localState.input };
    newInput.count--;
    
    // Add output to player inventory
    const newInventory = [...player.inventory];
    const outputDef = getItemDef(recipe.output);
    let added = false;

    // Try to stack
    for (let i = 0; i < newInventory.length; i++) {
      if (newInventory[i].id === recipe.output) {
        newInventory[i].count += recipe.outputCount;
        added = true;
        break;
      }
    }

    // Find empty slot
    if (!added) {
      const emptyIndex = newInventory.findIndex(i => i.count === 0);
      if (emptyIndex !== -1) {
        newInventory[emptyIndex] = {
          ...outputDef,
          id: recipe.output,
          count: recipe.outputCount,
          type: outputDef.type || ItemType.MATERIAL
        } as Item;
        added = true;
      }
    }

    if (added) {
      const newState: FurnaceState = {
        ...localState,
        input: newInput.count > 0 ? newInput : null,
        output: null, // Output goes directly to inventory
        progress: 0,
        isActive: newInput.count > 0 && localState.fuelRemaining > 0
      };
      
      setLocalState(newState);
      onUpdateFurnace(newState);
      onUpdatePlayer({ ...player, inventory: newInventory });
    }
  };

  const addInput = (item: Item) => {
    if (localState.input) return; // Slot already occupied
    
    const recipe = SMELTING_RECIPES.find(r => r.input === item.id);
    if (!recipe) return; // Not smeltable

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

    const newState: FurnaceState = {
      ...localState,
      input: { ...item, count: 1 },
      isActive: localState.fuelRemaining > 0
    };

    setLocalState(newState);
    onUpdateFurnace(newState);
    onUpdatePlayer({ ...player, inventory: newInventory });
  };

  const addFuel = (item: Item) => {
    if (!FUEL_VALUES[item.id as number]) return; // Not fuel

    if (localState.fuel) {
      // Add to existing fuel
      const newFuel = { ...localState.fuel };
      newFuel.count++;
      const fuelValue = FUEL_VALUES[item.id as number] || 0;
      const newState: FurnaceState = {
        ...localState,
        fuel: newFuel,
        fuelRemaining: localState.fuelRemaining + fuelValue,
        isActive: localState.input !== null
      };
      setLocalState(newState);
      onUpdateFurnace(newState);
    } else {
      // New fuel
      const fuelValue = FUEL_VALUES[item.id as number] || 0;
      const newState: FurnaceState = {
        ...localState,
        fuel: { ...item, count: 1 },
        fuelRemaining: fuelValue,
        isActive: localState.input !== null
      };
      setLocalState(newState);
      onUpdateFurnace(newState);
    }

    // Remove from inventory
    const newInventory = [...player.inventory];
    const itemIndex = newInventory.findIndex(i => i.id === item.id && i.count > 0);
    if (itemIndex !== -1) {
      const newItem = { ...newInventory[itemIndex] };
      newItem.count--;
      if (newItem.count <= 0) {
        newInventory[itemIndex] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
      } else {
        newInventory[itemIndex] = newItem;
      }
      onUpdatePlayer({ ...player, inventory: newInventory });
    }
  };


  const getSmeltableItems = (): Item[] => {
    return player.inventory.filter(item => {
      if (item.count <= 0) return false;
      return SMELTING_RECIPES.some(r => r.input === item.id);
    });
  };

  const getFuelItems = (): Item[] => {
    return player.inventory.filter(item => {
      if (item.count <= 0) return false;
      return FUEL_VALUES[item.id as number] !== undefined;
    });
  };

  const getRecipe = (): SmeltingRecipe | null => {
    if (!localState.input) return null;
    return SMELTING_RECIPES.find(r => r.input === localState.input.id) || null;
  };

  const recipe = getRecipe();

  return (
    <div className="bg-slate-900 p-4 w-full h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold pixel-font text-white flex items-center gap-2">
          <Flame size={20} className="text-orange-500" />
          Furnace
        </h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white transition-colors"
        >
          ✕
        </button>
      </div>

      {/* Furnace UI */}
      <div className="flex-1 flex flex-col gap-4">
        {/* Input Slot */}
        <div className="bg-slate-800 p-4 rounded border-2 border-slate-700">
          <div className="text-xs text-gray-400 mb-2">Input</div>
          <div className="w-16 h-16 bg-slate-900 border-2 border-slate-600 flex items-center justify-center relative">
            {localState.input ? (
              <>
                <ItemIcon item={localState.input} size={48} />
                <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold">
                  {localState.input.count}
                </span>
              </>
            ) : (
              <span className="text-gray-600 text-xs">Empty</span>
            )}
          </div>
        </div>

        {/* Fuel Slot */}
        <div className="bg-slate-800 p-4 rounded border-2 border-slate-700">
          <div className="text-xs text-gray-400 mb-2">Fuel</div>
          <div className="w-16 h-16 bg-slate-900 border-2 border-slate-600 flex items-center justify-center relative">
            {localState.fuel ? (
              <>
                <ItemIcon item={localState.fuel} size={48} />
                <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold">
                  {localState.fuel.count}
                </span>
              </>
            ) : (
              <span className="text-gray-600 text-xs">Empty</span>
            )}
          </div>
          {localState.fuelRemaining > 0 && (
            <div className="mt-2 text-xs text-orange-400">
              Fuel: {Math.ceil(localState.fuelRemaining)} uses
            </div>
          )}
        </div>

        {/* Progress Bar */}
        {localState.isActive && recipe && (
          <div className="bg-slate-800 p-4 rounded border-2 border-slate-700">
            <div className="text-xs text-gray-400 mb-2">Progress</div>
            <div className="w-full h-4 bg-slate-900 border border-slate-600 relative">
              <div
                className="h-full bg-orange-500 transition-all"
                style={{ width: `${localState.progress * 100}%` }}
              />
            </div>
            <div className="text-xs text-gray-400 mt-1">
              {Math.round(localState.progress * 100)}%
            </div>
          </div>
        )}

        {/* Output Preview */}
        {recipe && (
          <div className="bg-slate-800 p-4 rounded border-2 border-slate-700">
            <div className="text-xs text-gray-400 mb-2">Will Produce</div>
            <div className="w-16 h-16 bg-slate-900 border-2 border-slate-600 flex items-center justify-center relative">
              <ItemIcon item={{ ...getItemDef(recipe.output), id: recipe.output, count: recipe.outputCount, type: ItemType.MATERIAL } as Item} size={48} />
              <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold">
                {recipe.outputCount}
              </span>
            </div>
            <div className="text-xs text-gray-500 mt-2">
              Output goes to inventory
            </div>
          </div>
        )}

        {/* Item Lists */}
        <div className="flex gap-4 flex-1 overflow-hidden">
          {/* Smeltable Items */}
          <div className="flex-1 bg-slate-800 p-3 rounded border border-slate-700 overflow-y-auto">
            <div className="text-xs text-gray-400 mb-2 font-bold">Smeltable Items</div>
            <div className="grid grid-cols-4 gap-2">
              {getSmeltableItems().map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => addInput(item)}
                  disabled={!!localState.input}
                  className="w-12 h-12 bg-slate-900 border-2 border-slate-600 hover:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center relative transition-colors"
                >
                  <ItemIcon item={item} size={32} />
                  <span className="absolute bottom-0 right-0.5 text-[8px] text-white font-bold">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Fuel Items */}
          <div className="flex-1 bg-slate-800 p-3 rounded border border-slate-700 overflow-y-auto">
            <div className="text-xs text-gray-400 mb-2 font-bold">Fuel Items</div>
            <div className="grid grid-cols-4 gap-2">
              {getFuelItems().map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => addFuel(item)}
                  className="w-12 h-12 bg-slate-900 border-2 border-slate-600 hover:border-orange-500 flex items-center justify-center relative transition-colors"
                >
                  <ItemIcon item={item} size={32} />
                  <span className="absolute bottom-0 right-0.5 text-[8px] text-white font-bold">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};



import React, { useState, useMemo, useCallback } from 'react';
import { Player, BlockType, Recipe, ItemType } from '../types';
import { BLOCK_COLORS, RECIPES, getItemDef } from '../constants';
import Hammer from 'lucide-react/dist/esm/icons/hammer';
import { ItemIcon } from './ItemIcon';

interface CraftingMenuProps {
  player: Player;
  onUpdatePlayer: (player: Player) => void;
  onQuestProgress: (type: 'craft', id: number, count: number) => void;
}

export const CraftingMenu: React.FC<CraftingMenuProps> = React.memo(({ player, onUpdatePlayer, onQuestProgress }) => {
  const [activeCategory, setActiveCategory] = useState<'All' | 'Tools' | 'Building' | 'Furniture' | 'Armor'>('All');

  // OPTIMIZATION: Build index map for O(1) resource lookups
  // This avoids scanning the entire inventory array (O(N)) for every single ingredient of every recipe
  const inventoryCountMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of player.inventory) {
      if (item.count > 0) {
        map.set(item.id, (map.get(item.id) || 0) + item.count);
      }
    }
    return map;
  }, [player.inventory]);

  const getResourceCount = (itemId: BlockType) => {
    return inventoryCountMap.get(itemId) || 0;
  };

  const handleCraft = useCallback((recipe: Recipe) => {
    // Check ingredients
    for (const ing of recipe.ingredients) {
      if (getResourceCount(ing.id) < ing.count) return;
    }

    const newInventory = [...player.inventory];

    // Consume ingredients
    for (const ing of recipe.ingredients) {
      let remaining = ing.count;
      for (let i = 0; i < newInventory.length; i++) {
        if (newInventory[i].id === ing.id && remaining > 0) {
          const take = Math.min(newInventory[i].count, remaining);
          newInventory[i].count -= take;
          remaining -= take;
          if (newInventory[i].count === 0) {
            newInventory[i] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
          }
        }
      }
    }

    // Add result
    const def = getItemDef(recipe.result.id);
    let added = false;

    // Stackable?
    if (def.type !== ItemType.TOOL && def.type !== ItemType.WEAPON && def.type !== ItemType.ARMOR) {
      for (let i = 0; i < newInventory.length; i++) {
        if (newInventory[i].id === recipe.result.id) {
          newInventory[i].count += recipe.result.count;
          added = true;
          break;
        }
      }
    }

    // Find empty slot
    if (!added) {
      const emptyIndex = newInventory.findIndex(i => i.count === 0);
      if (emptyIndex !== -1) {
        newInventory[emptyIndex] = {
          ...def,
          id: recipe.result.id,
          count: recipe.result.count,
          type: def.type || ItemType.MATERIAL
        } as any;
        added = true;
      }
    }

    if (added) {
      onUpdatePlayer({ ...player, inventory: newInventory });
      onQuestProgress('craft', recipe.result.id, recipe.result.count);
    }
  }, [player, onUpdatePlayer, onQuestProgress, inventoryCountMap]); // Added inventoryCountMap to dependencies

  // OPTIMIZATION: Memoize filtered recipes to avoid re-filtering on every render
  const filteredRecipes = useMemo(() =>
    RECIPES.filter(r => activeCategory === 'All' ? true : r.category === activeCategory),
    [activeCategory]
  );

  return (
    <div className="bg-slate-900 flex flex-col h-full w-full">
      {/* Categories */}
      <div className="flex gap-2 p-3 bg-slate-800 overflow-x-auto border-b border-slate-700 shrink-0">
        {['All', 'Tools', 'Building', 'Furniture', 'Armor'].map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat as any)}
            className={`px-3 py-1 text-xs font-bold rounded pixel-font transition-colors ${activeCategory === cat
              ? 'bg-blue-500 text-white'
              : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
              }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Recipe List */}
      <div className="p-3 space-y-2 bg-slate-900 min-h-[300px]">
        {filteredRecipes.map((recipe, idx) => {
          const resultDef = getItemDef(recipe.result.id);
          // Create temp item for icon
          const resultItem = { ...resultDef, id: recipe.result.id, count: recipe.result.count } as any;
          const canCraft = recipe.ingredients.every(ing => getResourceCount(ing.id) >= ing.count);

          return (
            <div
              key={idx}
              onClick={() => canCraft && handleCraft(recipe)}
              className={`
                            flex justify-between items-center p-2 rounded border-2 transition-all
                            ${canCraft
                  ? 'bg-slate-800 border-slate-600 hover:border-blue-400 cursor-pointer active:scale-[0.99]'
                  : 'bg-slate-900 border-slate-800 opacity-50 cursor-not-allowed'}
                        `}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-black/40 border border-slate-600 flex items-center justify-center relative rounded-sm">
                  <ItemIcon item={resultItem} size={24} />
                  <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold drop-shadow-md">{recipe.result.count > 1 ? recipe.result.count : ''}</span>
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-200">{resultDef.name}</div>
                  <div className="text-[10px] text-slate-400 flex flex-wrap gap-2">
                    {recipe.ingredients.map((ing, i) => (
                      <span key={i} className={getResourceCount(ing.id) >= ing.count ? 'text-green-400' : 'text-red-400'}>
                        {ing.count} {getItemDef(ing.id).name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              {canCraft && <Hammer size={16} className="text-blue-400" />}
            </div>
          );
        })}
        {filteredRecipes.length === 0 && <div className="text-center text-slate-600 py-10">No recipes found.</div>}
      </div>
    </div>
  );
});

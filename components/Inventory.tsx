import React, { useState, useMemo, useCallback } from 'react';
import { Player, BlockType, Item, ItemType } from '../types';
import { BLOCK_COLORS } from '../constants';
import { ItemIcon } from './ItemIcon';

interface InventoryProps {
    player: Player;
    onUpdatePlayer: (player: Player) => void;
}

// Pure helper function
const getItemStats = (item: Item) => {
    const stats = [];
    if (item.damage) stats.push({ label: 'Damage', value: item.damage, color: 'text-red-400' });
    if (item.defense) stats.push({ label: 'Defense', value: item.defense, color: 'text-green-400' });
    if (item.toolPower) stats.push({ label: 'Power', value: `${item.toolPower}%`, color: 'text-yellow-400' });
    if (item.healAmount) stats.push({ label: 'Heals', value: item.healAmount, color: 'text-pink-400' });
    if (item.emission) stats.push({ label: 'Light', value: 'Glows', color: 'text-orange-300' });
    if (item.placeable) stats.push({ label: 'Placeable', value: 'Yes', color: 'text-gray-300' });
    return stats;
};

export const Inventory: React.FC<InventoryProps> = React.memo(({ player, onUpdatePlayer }) => {
    const [selectedInventorySlot, setSelectedInventorySlot] = useState<number | null>(null);
    const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

    const handleEquip = useCallback((invIndex: number) => {
        const item = player.inventory[invIndex];
        if (item.type !== ItemType.ARMOR || !item.armorSlot) return;

        const newPlayer = { ...player };
        const currentEquip = newPlayer.equipment[item.armorSlot];

        newPlayer.equipment[item.armorSlot] = { ...item };

        if (currentEquip) {
            newPlayer.inventory[invIndex] = currentEquip;
        } else {
            newPlayer.inventory[invIndex] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
        }

        onUpdatePlayer(newPlayer);
        setSelectedInventorySlot(null);
    }, [player, onUpdatePlayer]);

    const handleSlotClick = useCallback((index: number) => {
        // 1. If nothing selected, select this slot
        if (selectedInventorySlot === null) {
            if (player.inventory[index].count > 0) {
                setSelectedInventorySlot(index);
            }
            return;
        }

        // 2. If clicking the same slot, deselect
        if (selectedInventorySlot === index) {
            setSelectedInventorySlot(null);
            return;
        }

        // 3. Move / Swap / Merge Logic
        const newInventory = [...player.inventory];
        const srcItem = { ...newInventory[selectedInventorySlot] };
        const destItem = { ...newInventory[index] };

        // Case A: Merge (Same ID, stackable)
        const isStackable = srcItem.type !== ItemType.TOOL && srcItem.type !== ItemType.WEAPON && srcItem.type !== ItemType.ARMOR;

        if (srcItem.id === destItem.id && isStackable && destItem.count > 0) {
            const space = 99 - destItem.count;
            const toMove = Math.min(srcItem.count, space);

            if (toMove > 0) {
                destItem.count += toMove;
                srcItem.count -= toMove;

                newInventory[index] = destItem;

                if (srcItem.count === 0) {
                    newInventory[selectedInventorySlot] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
                    setSelectedInventorySlot(null); // Move complete
                } else {
                    newInventory[selectedInventorySlot] = srcItem; // Updated count
                }
            }
        }
        // Case B: Swap or Move to Empty
        else {
            newInventory[index] = srcItem;
            newInventory[selectedInventorySlot] = destItem;
            setSelectedInventorySlot(null);
        }

        onUpdatePlayer({ ...player, inventory: newInventory });
    }, [player, selectedInventorySlot, onUpdatePlayer]);

    const activeSlot = hoveredSlot !== null ? hoveredSlot : selectedInventorySlot;
    const activeItem = activeSlot !== null ? player.inventory[activeSlot] : null;

    // Render helper for slots
    const renderSlot = (item: Item, index: number) => {
        const isActive = player.selectedSlot === index;
        const isSelectedInGrid = selectedInventorySlot === index;
        const isHovered = hoveredSlot === index;

        return (
            <div
                key={index}
                onMouseEnter={() => setHoveredSlot(index)}
                onMouseLeave={() => setHoveredSlot(null)}
                onClick={() => handleSlotClick(index)}
                className={`
          w-10 h-10 border-2 relative cursor-pointer flex items-center justify-center transition-all
          ${isActive ? 'border-yellow-400 bg-gray-700' : 'border-gray-600 bg-gray-800'}
          ${isSelectedInGrid ? 'ring-2 ring-blue-500 border-blue-400 z-10 animate-pulse' : ''}
          ${isHovered ? 'bg-gray-600 scale-105 z-20 shadow-lg' : ''}
        `}
            >
                {item.count > 0 && (
                    <>
                        <ItemIcon item={item} size={24} />
                        <span className="absolute bottom-0 right-1 text-[10px] text-white font-bold drop-shadow-md pixel-font">
                            {item.count > 1 ? item.count : ''}
                        </span>
                    </>
                )}
            </div>
        );
    };

    return (
        <div className="p-4 bg-[#6d4c41] min-h-[420px] flex flex-col">
            {/* Inventory Grid */}
            <div className="grid grid-cols-6 gap-2 place-content-center flex-1 content-start">
                {player.inventory.map((item, i) => (
                    // Using inline render for now, but ItemIcon is memoized
                    renderSlot(item, i)
                ))}
            </div>

            {/* Separator / Hotbar Hint */}
            <div className="flex items-center gap-2 my-3 opacity-50">
                <div className="h-0.5 flex-1 bg-[#3e2723]"></div>
                <p className="text-[9px] text-[#3e2723] font-bold">HOTBAR (1-9)</p>
                <div className="h-0.5 flex-1 bg-[#3e2723]"></div>
            </div>

            {/* Info Panel */}
            <div className="h-32 bg-[#3e2723] rounded p-3 border-2 border-[#5d4037] shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)] relative overflow-hidden">
                {activeItem && activeItem.count > 0 ? (
                    <div className="h-full flex flex-col relative z-10">
                        <div className="flex justify-between items-start mb-2 border-b border-[#5d4037] pb-1">
                            <div>
                                <div className="text-yellow-400 font-bold pixel-font text-sm tracking-wide shadow-black drop-shadow-md">{activeItem.name}</div>
                                <div className="text-[10px] text-[#bcaaa4] uppercase tracking-wider font-bold">{activeItem.type}</div>
                            </div>
                            {activeItem.count > 1 && (
                                <div className="bg-[#271c19] px-2 py-0.5 rounded text-white font-mono text-xs border border-[#5d4037]">
                                    x{activeItem.count}
                                </div>
                            )}
                        </div>

                        <div className="flex-1 grid grid-cols-2 gap-x-2 gap-y-0 content-start">
                            {getItemStats(activeItem).map((stat, idx) => (
                                <div key={idx} className="text-xs flex items-center justify-between border-b border-white/5 py-0.5">
                                    <span className="text-[#a1887f]">{stat.label}</span>
                                    <span className={`font-bold font-mono ${stat.color}`}>{stat.value}</span>
                                </div>
                            ))}
                        </div>

                        {/* Equip Button (Only if selected and armor) */}
                        {activeSlot === selectedInventorySlot && activeItem.type === ItemType.ARMOR && (
                            <button
                                onClick={() => handleEquip(selectedInventorySlot!)}
                                className="absolute bottom-0 right-0 left-0 bg-blue-700 hover:bg-blue-600 text-white text-xs py-1.5 rounded pixel-font shadow-lg transition-colors border-t border-blue-500"
                            >
                                EQUIP ARMOR
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center text-[#8d6e63] opacity-50">
                        <div className="mb-2 text-2xl">?</div>
                        <div className="text-xs italic">Hover over an item for details</div>
                        {selectedInventorySlot !== null && (
                            <div className="text-xs text-yellow-400 font-bold mt-1 animate-pulse">Select destination to move</div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
});

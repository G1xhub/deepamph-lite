import React, { useState } from 'react';
import { Player, NPC, Trade, BlockType, Item, ItemType } from '../types';
import { getItemDef, TILE_SIZE } from '../constants';
import { ItemIcon } from './ItemIcon';
import { MessageSquare, ArrowRight } from 'lucide-react';

interface NPCDialogProps {
  player: Player;
  npc: NPC;
  onUpdatePlayer: (player: Player) => void;
  onClose: () => void;
}

export const NPCDialog: React.FC<NPCDialogProps> = ({ player, npc, onUpdatePlayer, onClose }) => {
  const [currentDialogueIndex, setCurrentDialogueIndex] = useState(0);
  const [showTrades, setShowTrades] = useState(false);

  const getItemCount = (itemId: BlockType | number): number => {
    return player.inventory.reduce((acc, item) => item.id === itemId ? acc + item.count : acc, 0);
  };

  const handleTrade = (trade: Trade) => {
    // Check if player has enough items
    if (getItemCount(trade.give.id) < trade.give.count) {
      return; // Not enough items
    }

    const newInventory = [...player.inventory];
    
    // Remove items from inventory
    let remaining = trade.give.count;
    for (let i = 0; i < newInventory.length; i++) {
      if (newInventory[i].id === trade.give.id && remaining > 0) {
        const take = Math.min(newInventory[i].count, remaining);
        newInventory[i].count -= take;
        remaining -= take;
        if (newInventory[i].count === 0) {
          newInventory[i] = { id: BlockType.AIR, name: 'Empty', count: 0, type: ItemType.BLOCK };
        }
      }
    }

    // Add received items to inventory
    const receivedDef = getItemDef(trade.receive.id);
    let added = false;

    // Try to stack
    for (let i = 0; i < newInventory.length; i++) {
      if (newInventory[i].id === trade.receive.id) {
        newInventory[i].count += trade.receive.count;
        added = true;
        break;
      }
    }

    // Find empty slot
    if (!added) {
      const emptyIndex = newInventory.findIndex(i => i.count === 0);
      if (emptyIndex !== -1) {
        newInventory[emptyIndex] = {
          ...receivedDef,
          id: trade.receive.id,
          count: trade.receive.count,
          type: receivedDef.type || ItemType.MATERIAL
        } as Item;
        added = true;
      }
    }

    if (added) {
      onUpdatePlayer({ ...player, inventory: newInventory });
    }
  };

  const nextDialogue = () => {
    if (currentDialogueIndex < npc.dialogue.length - 1) {
      setCurrentDialogueIndex(currentDialogueIndex + 1);
    } else {
      setShowTrades(true);
    }
  };

  const canAfford = (trade: Trade): boolean => {
    return getItemCount(trade.give.id) >= trade.give.count;
  };

  return (
    <div className="bg-slate-900 p-4 w-full h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold pixel-font text-white flex items-center gap-2">
          <MessageSquare size={20} className="text-blue-400" />
          {npc.type.charAt(0).toUpperCase() + npc.type.slice(1)}
        </h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white transition-colors"
        >
          ✕
        </button>
      </div>

      {!showTrades ? (
        // Dialogue View
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          <div className="bg-slate-800 p-6 rounded-lg border-2 border-slate-700 max-w-md">
            <p className="text-white text-sm pixel-font leading-relaxed">
              {npc.dialogue[currentDialogueIndex]}
            </p>
          </div>
          <button
            onClick={nextDialogue}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded pixel-font transition-colors"
          >
            {currentDialogueIndex < npc.dialogue.length - 1 ? 'Next' : 'Show Trades'}
          </button>
        </div>
      ) : (
        // Trading View
        <div className="flex-1 flex flex-col gap-4 overflow-y-auto">
          <div className="text-sm text-gray-400 mb-2">Available Trades:</div>
          {npc.trades.map((trade, idx) => {
            const giveDef = getItemDef(trade.give.id);
            const receiveDef = getItemDef(trade.receive.id);
            const affordable = canAfford(trade);
            const playerHas = getItemCount(trade.give.id);

            return (
              <div
                key={idx}
                className={`bg-slate-800 p-4 rounded border-2 ${
                  affordable ? 'border-slate-600 hover:border-blue-500' : 'border-red-600 opacity-50'
                } transition-colors`}
              >
                <div className="flex items-center gap-4">
                  {/* Give Items */}
                  <div className="flex items-center gap-2">
                    <div className="w-12 h-12 bg-slate-900 border-2 border-slate-600 flex items-center justify-center relative">
                      <ItemIcon item={{ ...giveDef, id: trade.give.id, count: trade.give.count, type: ItemType.MATERIAL } as Item} size={32} />
                      <span className="absolute bottom-0 right-0.5 text-[8px] text-white font-bold">
                        {trade.give.count}
                      </span>
                    </div>
                    <div className="text-xs text-gray-400">
                      <div className="font-bold text-white">{giveDef.name}</div>
                      <div>You have: {playerHas}</div>
                    </div>
                  </div>

                  {/* Arrow */}
                  <ArrowRight size={20} className="text-gray-500" />

                  {/* Receive Items */}
                  <div className="flex items-center gap-2">
                    <div className="w-12 h-12 bg-slate-900 border-2 border-slate-600 flex items-center justify-center relative">
                      <ItemIcon item={{ ...receiveDef, id: trade.receive.id, count: trade.receive.count, type: ItemType.MATERIAL } as Item} size={32} />
                      <span className="absolute bottom-0 right-0.5 text-[8px] text-white font-bold">
                        {trade.receive.count}
                      </span>
                    </div>
                    <div className="text-xs text-gray-400">
                      <div className="font-bold text-white">{receiveDef.name}</div>
                    </div>
                  </div>

                  {/* Trade Button */}
                  <button
                    onClick={() => handleTrade(trade)}
                    disabled={!affordable}
                    className={`ml-auto px-4 py-2 rounded font-bold pixel-font text-xs transition-colors ${
                      affordable
                        ? 'bg-green-600 hover:bg-green-700 text-white'
                        : 'bg-gray-600 text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    Trade
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};


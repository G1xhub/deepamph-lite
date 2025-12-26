
import React from 'react';
import { Player } from '../types';
import { TUTORIAL_QUESTS } from '../constants';
import { CheckCircle, Circle, Scroll } from 'lucide-react';

interface QuestMenuProps {
  player: Player;
}

export const QuestMenu: React.FC<QuestMenuProps> = ({ player }) => {
  return (
    <div className="bg-[#3e2723] flex flex-col h-full w-full text-amber-100">
        <div className="bg-[#5d4037] p-3 border-b border-[#795548] flex items-center gap-2 shadow-md">
            <Scroll size={20} className="text-yellow-400" />
            <h2 className="font-bold pixel-font text-sm">Adventure Log</h2>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar flex-1 bg-[url('https://www.transparenttextures.com/patterns/paper-fibers.png')]">
            {TUTORIAL_QUESTS.map(quest => {
                const isCompleted = player.completedQuestIds.includes(quest.id);
                const progress = player.questProgress[quest.id] || 0;
                const percentage = Math.min(100, (progress / quest.targetCount) * 100);

                return (
                    <div 
                        key={quest.id} 
                        className={`
                            relative p-3 rounded border-2 transition-all
                            ${isCompleted 
                                ? 'bg-green-900/40 border-green-600 opacity-80' 
                                : 'bg-[#4e342e] border-[#795548] shadow-lg'}
                        `}
                    >
                        <div className="flex justify-between items-start mb-2">
                            <div className="flex items-center gap-2">
                                {isCompleted ? (
                                    <CheckCircle size={18} className="text-green-400" />
                                ) : (
                                    <Circle size={18} className="text-gray-400" />
                                )}
                                <h3 className={`font-bold text-sm ${isCompleted ? 'line-through text-gray-400' : 'text-yellow-200'}`}>
                                    {quest.title}
                                </h3>
                            </div>
                            {isCompleted && <span className="text-[10px] bg-green-700 px-2 py-0.5 rounded text-white font-bold">DONE</span>}
                        </div>

                        <p className="text-xs text-[#d7ccc8] mb-3 leading-relaxed">{quest.description}</p>

                        {!isCompleted && (
                            <div className="space-y-1">
                                <div className="flex justify-between text-[10px] text-gray-300 font-mono">
                                    <span>Progress</span>
                                    <span>{progress} / {quest.targetCount}</span>
                                </div>
                                <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden border border-white/10">
                                    <div 
                                        className="h-full bg-yellow-500 transition-all duration-500" 
                                        style={{ width: `${percentage}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        <div className="mt-3 pt-2 border-t border-white/10 flex justify-end">
                            <span className="text-[10px] text-purple-300 font-bold flex items-center gap-1">
                                REWARD: {quest.rewardShards} Shards
                            </span>
                        </div>
                    </div>
                );
            })}
        </div>
    </div>
  );
};

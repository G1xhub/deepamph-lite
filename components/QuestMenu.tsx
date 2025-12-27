import React, { useState, useMemo, useEffect } from 'react';
import { Player, Quest } from '../types';
import { TUTORIAL_QUESTS, EXPLORATION_QUESTS, BOUNTY_QUESTS, generateDailyQuests, getItemDef } from '../constants';
import { Scroll, CheckCircle, Circle, Map, Sword, Calendar, TrendingUp, Package } from 'lucide-react';
import { BlockType, ItemType } from '../types';

interface QuestMenuProps {
  player: Player;
}

const getQuestIcon = (quest: Quest) => {
  if (quest.isDaily) return <Calendar size={16} className="text-yellow-400" />;
  if (quest.isBounty) return <Sword size={16} className="text-red-400" />;
  if (quest.type === 'explore') return <Map size={16} className="text-green-400" />;
  return <Scroll size={16} className="text-blue-400" />;
};

const getDifficultyColor = (difficulty?: Quest['difficulty']) => {
  switch (difficulty) {
    case 'easy': return 'text-green-400';
    case 'medium': return 'text-yellow-400';
    case 'hard': return 'text-orange-400';
    case 'expert': return 'text-red-400';
    default: return 'text-gray-400';
  }
};

export const QuestMenu: React.FC<QuestMenuProps> = ({ player }) => {
  const [activeTab, setActiveTab] = useState<'all' | 'tutorial' | 'exploration' | 'bounty' | 'daily'>('all');
  const [dailyQuests, setDailyQuests] = useState<Quest[]>([]);

  useEffect(() => {
    // Generate daily quests on mount
    setDailyQuests(generateDailyQuests());
  }, []);

  const allQuests = useMemo(() => {
    return [
      ...TUTORIAL_QUESTS,
      ...EXPLORATION_QUESTS,
      ...BOUNTY_QUESTS,
      ...dailyQuests
    ];
  }, [dailyQuests]);

  const filteredQuests = useMemo(() => {
    switch (activeTab) {
      case 'tutorial':
        return TUTORIAL_QUESTS;
      case 'exploration':
        return EXPLORATION_QUESTS;
      case 'bounty':
        return BOUNTY_QUESTS;
      case 'daily':
        return dailyQuests;
      default:
        return allQuests;
    }
  }, [activeTab, allQuests, dailyQuests]);

  const getQuestProgress = (quest: Quest): number => {
    return player.questProgress?.[quest.id] || 0;
  };

  const isQuestCompleted = (quest: Quest): boolean => {
    return player.completedQuestIds?.includes(quest.id) || false;
  };

  const isQuestAvailable = (quest: Quest): boolean => {
    // Check if quest chain prerequisite is met
    if (quest.questChain) {
      // Find the previous quest in chain
      const prevQuest = allQuests.find(q => q.questChain === quest.id);
      if (prevQuest && !isQuestCompleted(prevQuest)) {
        return false;
      }
    }
    return true;
  };

  const renderQuest = (quest: Quest) => {
    const progress = getQuestProgress(quest);
    const completed = isQuestCompleted(quest);
    const available = isQuestAvailable(quest);
    const progressPercent = Math.min(100, (progress / quest.targetCount) * 100);

    // Check if daily quest expired
    const isExpired = quest.isDaily && quest.expiresAt && Date.now() > quest.expiresAt;

    return (
      <div
        key={quest.id}
        className={`p-4 rounded border-2 transition-all ${
          completed
            ? 'bg-slate-800 border-green-500 opacity-75'
            : !available || isExpired
            ? 'bg-slate-900 border-slate-700 opacity-50'
            : 'bg-slate-800 border-slate-600 hover:border-slate-500'
        }`}
      >
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2 flex-1">
            {getQuestIcon(quest)}
            <h3 className={`font-bold pixel-font text-sm ${
              completed ? 'text-green-400' : available && !isExpired ? 'text-white' : 'text-gray-500'
            }`}>
              {quest.title}
            </h3>
            {quest.difficulty && (
              <span className={`text-xs font-bold ${getDifficultyColor(quest.difficulty)}`}>
                [{quest.difficulty.toUpperCase()}]
              </span>
            )}
          </div>
          {completed && <CheckCircle size={20} className="text-green-400 flex-shrink-0" />}
        </div>

        <p className="text-xs text-gray-400 mb-3">{quest.description}</p>

        {!completed && available && !isExpired && (
          <>
            <div className="w-full h-2 bg-gray-800 rounded-full mb-2">
              <div
                className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-gray-400">
              <span>{progress} / {quest.targetCount}</span>
              <span>{Math.round(progressPercent)}%</span>
            </div>
          </>
        )}

        {isExpired && (
          <div className="text-xs text-red-400 font-bold">EXPIRED</div>
        )}

        {!available && !completed && (
          <div className="text-xs text-yellow-400">Complete previous quest in chain to unlock</div>
        )}

        <div className="mt-3 pt-3 border-t border-slate-700">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-yellow-400 font-bold">Reward:</span>
            <span className="text-white">{quest.rewardShards} Wisdom Shards</span>
            {quest.rewardItems && quest.rewardItems.length > 0 && (
              <>
                <span className="text-gray-500">+</span>
                {quest.rewardItems.map((item, idx) => {
                  const itemDef = getItemDef(item.id);
                  return (
                    <span key={idx} className="text-blue-400">
                      {item.count}x {itemDef.name}
                    </span>
                  );
                })}
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const activeQuests = filteredQuests.filter(q => !isQuestCompleted(q) && isQuestAvailable(q) && (!q.isDaily || !q.expiresAt || Date.now() <= q.expiresAt));
  const completedQuests = filteredQuests.filter(q => isQuestCompleted(q));

  return (
    <div className="bg-slate-900 p-4 w-full h-full flex flex-col overflow-y-auto">
      <h2 className="text-xl font-bold pixel-font text-white flex items-center gap-2 mb-4">
        <Scroll size={24} className="text-blue-400" />
        Quest Log
      </h2>

      {/* Tabs */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <button
          onClick={() => setActiveTab('all')}
          className={`px-3 py-1 rounded text-sm font-bold transition-colors ${
            activeTab === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-gray-400 hover:bg-slate-700'
          }`}
        >
          All
        </button>
        <button
          onClick={() => setActiveTab('tutorial')}
          className={`px-3 py-1 rounded text-sm font-bold transition-colors flex items-center gap-1 ${
            activeTab === 'tutorial' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-gray-400 hover:bg-slate-700'
          }`}
        >
          <TrendingUp size={14} /> Tutorial
        </button>
        <button
          onClick={() => setActiveTab('exploration')}
          className={`px-3 py-1 rounded text-sm font-bold transition-colors flex items-center gap-1 ${
            activeTab === 'exploration' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-gray-400 hover:bg-slate-700'
          }`}
        >
          <Map size={14} /> Exploration
        </button>
        <button
          onClick={() => setActiveTab('bounty')}
          className={`px-3 py-1 rounded text-sm font-bold transition-colors flex items-center gap-1 ${
            activeTab === 'bounty' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-gray-400 hover:bg-slate-700'
          }`}
        >
          <Sword size={14} /> Bounty
        </button>
        <button
          onClick={() => setActiveTab('daily')}
          className={`px-3 py-1 rounded text-sm font-bold transition-colors flex items-center gap-1 ${
            activeTab === 'daily' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-gray-400 hover:bg-slate-700'
          }`}
        >
          <Calendar size={14} /> Daily
        </button>
      </div>

      {/* Active Quests */}
      {activeQuests.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
            <Circle size={16} className="text-blue-400" />
            Active Quests ({activeQuests.length})
          </h3>
          <div className="space-y-3">
            {activeQuests.map(renderQuest)}
          </div>
        </div>
      )}

      {/* Completed Quests */}
      {completedQuests.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2">
            <CheckCircle size={16} className="text-green-400" />
            Completed ({completedQuests.length})
          </h3>
          <div className="space-y-3">
            {completedQuests.map(renderQuest)}
          </div>
        </div>
      )}

      {activeQuests.length === 0 && completedQuests.length === 0 && (
        <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
          No quests available in this category
        </div>
      )}
    </div>
  );
};

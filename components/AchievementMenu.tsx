import React, { useMemo } from 'react';
import { Player, Achievement } from '../types';
import { ACHIEVEMENT_DEFINITIONS } from '../constants';
import { Trophy, Target, Hammer, Sword, Map, Home, Fish, Wheat, TrendingUp } from 'lucide-react';

interface AchievementMenuProps {
  player: Player;
}

const getCategoryIcon = (category: Achievement['category']) => {
  switch (category) {
    case 'mining': return <Target size={20} className="text-gray-400" />;
    case 'combat': return <Sword size={20} className="text-red-400" />;
    case 'crafting': return <Hammer size={20} className="text-yellow-400" />;
    case 'exploration': return <Map size={20} className="text-green-400" />;
    case 'building': return <Home size={20} className="text-blue-400" />;
    case 'farming': return <Wheat size={20} className="text-orange-400" />;
    case 'fishing': return <Fish size={20} className="text-cyan-400" />;
    case 'general': return <TrendingUp size={20} className="text-purple-400" />;
    default: return <Trophy size={20} className="text-gray-400" />;
  }
};

export const AchievementMenu: React.FC<AchievementMenuProps> = ({ player }) => {
  const achievements = useMemo(() => {
    return ACHIEVEMENT_DEFINITIONS.map(achievement => {
      const unlocked = player.unlockedAchievementIds?.includes(achievement.id) || false;
      return { ...achievement, unlocked };
    });
  }, [player.unlockedAchievementIds]);

  const unlockedCount = achievements.filter(a => a.unlocked).length;
  const totalCount = achievements.length;

  const achievementsByCategory = useMemo(() => {
    const categories: Record<Achievement['category'], Achievement[]> = {
      mining: [],
      combat: [],
      crafting: [],
      exploration: [],
      building: [],
      farming: [],
      fishing: [],
      general: []
    };

    achievements.forEach(achievement => {
      categories[achievement.category].push(achievement);
    });

    return categories;
  }, [achievements]);

  return (
    <div className="bg-slate-900 p-4 w-full h-full flex flex-col overflow-y-auto">
      <div className="mb-4">
        <h2 className="text-xl font-bold pixel-font text-white flex items-center gap-2 mb-2">
          <Trophy size={24} className="text-yellow-400" />
          Achievements
        </h2>
        <div className="text-sm text-gray-400">
          {unlockedCount} / {totalCount} unlocked
        </div>
        <div className="w-full h-2 bg-gray-800 rounded-full mt-2">
          <div 
            className="h-full bg-yellow-500 rounded-full transition-all"
            style={{ width: `${(unlockedCount / totalCount) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4">
        {Object.entries(achievementsByCategory).map(([category, categoryAchievements]) => {
          if (categoryAchievements.length === 0) return null;

          return (
            <div key={category} className="bg-slate-800 p-3 rounded border border-slate-700">
              <div className="flex items-center gap-2 mb-2 text-sm font-bold text-gray-300">
                {getCategoryIcon(category as Achievement['category'])}
                <span className="uppercase">{category}</span>
              </div>
              <div className="space-y-2">
                {categoryAchievements.map(achievement => (
                  <div
                    key={achievement.id}
                    className={`p-3 rounded border-2 transition-all ${
                      achievement.unlocked
                        ? 'bg-slate-700 border-yellow-500 opacity-100'
                        : 'bg-slate-900 border-slate-600 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          {achievement.unlocked && (
                            <Trophy size={16} className="text-yellow-400" />
                          )}
                          <h3 className={`font-bold pixel-font text-sm ${
                            achievement.unlocked ? 'text-yellow-400' : 'text-gray-400'
                          }`}>
                            {achievement.name}
                          </h3>
                        </div>
                        <p className="text-xs text-gray-400 mb-2">{achievement.description}</p>
                        <div className="text-xs text-gray-500">
                          {achievement.requirement.type === 'gather' && (
                            <>Gather {achievement.requirement.count} items</>
                          )}
                          {achievement.requirement.type === 'kill' && (
                            <>Defeat {achievement.requirement.count} enemies</>
                          )}
                          {achievement.requirement.type === 'craft' && (
                            <>Craft {achievement.requirement.count} items</>
                          )}
                          {achievement.requirement.type === 'build' && (
                            <>Place {achievement.requirement.count} blocks</>
                          )}
                          {achievement.requirement.type === 'reach_level' && (
                            <>Reach level {achievement.requirement.count}</>
                          )}
                          {achievement.requirement.type === 'defeat_boss' && (
                            <>Defeat {achievement.requirement.count} boss(es)</>
                          )}
                          {achievement.requirement.type === 'visit_biome' && (
                            <>Visit {achievement.requirement.count} biomes</>
                          )}
                        </div>
                        {achievement.reward && (
                          <div className="mt-2 text-xs text-yellow-400">
                            Reward: {achievement.reward.wisdomShards && `+${achievement.reward.wisdomShards} Wisdom Shards`}
                            {achievement.reward.itemId && ` + Item`}
                          </div>
                        )}
                      </div>
                      {achievement.unlocked && (
                        <div className="text-yellow-400 text-2xl">✓</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};







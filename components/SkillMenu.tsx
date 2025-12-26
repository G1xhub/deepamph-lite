

import React from 'react';
import { Player, PlayerSkills } from '../types';
import { SKILL_INFO } from '../constants';
import { Brain, Zap, Shield, Pickaxe, Hammer, FlaskConical, Sparkles, Sword } from 'lucide-react';

interface SkillMenuProps {
  player: Player;
  onUpdatePlayer: (player: Player) => void;
}

export const SkillMenu: React.FC<SkillMenuProps> = ({ player, onUpdatePlayer }) => {

  const handleUpgrade = (skillKey: keyof PlayerSkills) => {
    const info = SKILL_INFO[skillKey];
    const currentLevel = player.skills?.[skillKey] || 0;
    const cost = info.baseCost + currentLevel;

    // Prereq Check
    if (info.requires && (player.skills?.[info.requires as keyof PlayerSkills] || 0) < 1) return;

    if (currentLevel >= info.maxLevel || player.wisdomShards < cost) return;

    const newPlayer = { ...player };
    newPlayer.wisdomShards -= cost;
    
    // Ensure object structure
    if (!newPlayer.skills) newPlayer.skills = { 
        miningLuck: 0, miningSpeed: 0, agility: 0, defense: 0, strength: 0, alchemy: 0, brewing: 0 
    };
    
    newPlayer.skills[skillKey] = currentLevel + 1;

    onUpdatePlayer(newPlayer);
  };

  const getIcon = (key: string) => {
      switch(key) {
          case 'miningLuck': return <Pickaxe size={24} className="text-yellow-400"/>;
          case 'miningSpeed': return <Hammer size={24} className="text-orange-400"/>;
          case 'agility': return <Zap size={24} className="text-blue-400"/>;
          case 'defense': return <Shield size={24} className="text-green-400"/>;
          case 'strength': return <Sword size={24} className="text-red-400"/>;
          case 'alchemy': return <FlaskConical size={24} className="text-purple-400"/>;
          case 'brewing': return <Sparkles size={24} className="text-pink-400"/>;
          default: return <Brain size={24}/>;
      }
  };

  const renderSkillNode = (key: keyof PlayerSkills) => {
      const info = SKILL_INFO[key];
      const currentLevel = player.skills?.[key] || 0;
      const cost = info.baseCost + currentLevel;
      const isMaxed = currentLevel >= info.maxLevel;
      const prereqMet = !info.requires || (player.skills?.[info.requires as keyof PlayerSkills] || 0) > 0;
      const canUpgrade = !isMaxed && player.wisdomShards >= cost && prereqMet;

      return (
          <div className="relative flex flex-col items-center">
              {/* Connector Line (Upwards) */}
              {info.requires && (
                  <div className="absolute -top-6 w-0.5 h-6 bg-gray-600"></div>
              )}

              <button
                  onClick={() => handleUpgrade(key)}
                  disabled={!canUpgrade && !isMaxed}
                  className={`
                      relative w-16 h-16 rounded-xl border-2 flex items-center justify-center shadow-lg transition-all group
                      ${isMaxed 
                          ? 'bg-yellow-900/40 border-yellow-500' 
                          : prereqMet 
                              ? 'bg-gray-800 border-gray-500 hover:border-white hover:scale-105 cursor-pointer' 
                              : 'bg-gray-900 border-gray-800 opacity-50 cursor-not-allowed grayscale'}
                  `}
              >
                  {getIcon(key)}
                  
                  {/* Level Badge */}
                  <div className="absolute -bottom-2 -right-2 bg-black/80 border border-gray-600 text-[10px] text-white px-1.5 rounded-full font-bold">
                      {currentLevel}/{info.maxLevel}
                  </div>
              </button>

              {/* Tooltip / Label */}
              <div className="mt-2 text-center z-10">
                  <div className={`text-xs font-bold ${isMaxed ? 'text-yellow-400' : prereqMet ? 'text-white' : 'text-gray-600'}`}>
                      {key.replace(/([A-Z])/g, ' $1').trim()}
                  </div>
                  
                  {prereqMet && !isMaxed && (
                     <div className="text-[10px] text-yellow-200 mt-0.5">
                         Cost: {cost}
                     </div>
                  )}
                  {isMaxed && <div className="text-[10px] text-yellow-500 font-bold">MAXED</div>}
              </div>

               {/* Hover Description (Simple CSS Tooltip) */}
               <div className="absolute bottom-full mb-2 opacity-0 group-hover:opacity-100 transition-opacity bg-black border border-gray-500 p-2 rounded text-[10px] w-32 pointer-events-none z-50">
                   <p className="text-white mb-1">{info.desc}</p>
                   {!prereqMet && <p className="text-red-400">Req: {info.requires}</p>}
               </div>
          </div>
      );
  };

  return (
    <div className="bg-slate-900 w-full flex flex-col h-full overflow-hidden">
        {/* Shard Counter */}
        <div className="bg-black/40 p-3 text-center border-b border-purple-900 shrink-0 shadow-lg">
            <span className="text-purple-300 text-xs uppercase tracking-widest font-bold">Wisdom Shards</span>
            <div className="text-3xl font-bold text-white pixel-font drop-shadow-[0_0_8px_rgba(168,85,247,0.6)] mt-1">
                {player.wisdomShards}
            </div>
        </div>

        {/* Skill Tree Grid */}
        <div className="flex-1 overflow-auto p-6 bg-[url('https://www.transparenttextures.com/patterns/dark-matter.png')]">
            <div className="grid grid-cols-3 gap-8 min-w-[300px]">
                
                {/* Column 1: Gathering */}
                <div className="flex flex-col items-center gap-10">
                    <h3 className="text-orange-400 font-bold pixel-font text-xs uppercase mb-2">Gatherer</h3>
                    {renderSkillNode('miningSpeed')}
                    {renderSkillNode('miningLuck')}
                </div>

                {/* Column 2: Combat */}
                <div className="flex flex-col items-center gap-10">
                     <h3 className="text-red-400 font-bold pixel-font text-xs uppercase mb-2">Warrior</h3>
                     {renderSkillNode('strength')}
                     {renderSkillNode('defense')}
                </div>

                {/* Column 3: Alchemist */}
                <div className="flex flex-col items-center gap-10">
                     <h3 className="text-purple-400 font-bold pixel-font text-xs uppercase mb-2">Mystic</h3>
                     {renderSkillNode('agility')}
                     {renderSkillNode('alchemy')}
                     {renderSkillNode('brewing')}
                </div>

            </div>
        </div>
      </div>
  );
};

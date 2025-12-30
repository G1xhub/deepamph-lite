import React, { useState, useEffect, useRef } from 'react';
import { Player } from '../types';
import { getItemDef, TILE_SIZE } from '../constants';
import { BlockType, ItemType } from '../types';
import { X, Trophy, Target, Timer } from 'lucide-react';

interface MiniGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameType: 'mining_challenge' | 'fishing_challenge' | 'boss_event' | null;
  player: Player;
  onUpdatePlayer: (player: Player) => void;
}

interface MiningChallengeState {
  blocks: { id: number; x: number; y: number; destroyed: boolean }[];
  score: number;
  timeLeft: number;
  targetScore: number;
}

interface FishingChallengeState {
  fish: { id: number; x: number; y: number; caught: boolean; speed: number }[];
  score: number;
  timeLeft: number;
  targetScore: number;
}

export const MiniGameModal: React.FC<MiniGameModalProps> = ({
  isOpen,
  onClose,
  gameType,
  player,
  onUpdatePlayer
}) => {
  const [miningState, setMiningState] = useState<MiningChallengeState | null>(null);
  const [fishingState, setFishingState] = useState<FishingChallengeState | null>(null);
  const [gameActive, setGameActive] = useState(false);
  const [gameComplete, setGameComplete] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number>();

  useEffect(() => {
    if (isOpen && gameType) {
      initializeGame();
    } else {
      cleanup();
    }
    return cleanup;
  }, [isOpen, gameType]);

  const cleanup = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    setGameActive(false);
    setGameComplete(false);
  };

  const initializeGame = () => {
    if (gameType === 'mining_challenge') {
      const blocks: MiningChallengeState['blocks'] = [];
      for (let i = 0; i < 20; i++) {
        blocks.push({
          id: Math.random() > 0.7 ? BlockType.DIAMOND_ORE : BlockType.IRON_ORE,
          x: (i % 5) * 60 + 20,
          y: Math.floor(i / 5) * 60 + 20,
          destroyed: false
        });
      }
      setMiningState({
        blocks,
        score: 0,
        timeLeft: 60,
        targetScore: 100
      });
    } else if (gameType === 'fishing_challenge') {
      const fish: FishingChallengeState['fish'] = [];
      for (let i = 0; i < 10; i++) {
        fish.push({
          id: BlockType.FISH,
          x: Math.random() * 300,
          y: Math.random() * 200,
          caught: false,
          speed: 0.5 + Math.random() * 1.5
        });
      }
      setFishingState({
        fish,
        score: 0,
        timeLeft: 45,
        targetScore: 50
      });
    }
    setGameActive(true);
    startGameLoop();
  };

  const startGameLoop = () => {
    const loop = () => {
      if (!gameActive || gameComplete) return;

      if (gameType === 'mining_challenge' && miningState) {
        setMiningState(prev => {
          if (!prev) return prev;
          const newState = { ...prev, timeLeft: Math.max(0, prev.timeLeft - 0.016) };
          if (newState.timeLeft <= 0 || newState.score >= newState.targetScore) {
            setGameComplete(true);
            setGameActive(false);
            if (newState.score >= newState.targetScore) {
              // Reward
              const newPlayer = { ...player };
              newPlayer.wisdomShards = (newPlayer.wisdomShards || 0) + 20;
              onUpdatePlayer(newPlayer);
            }
            return newState;
          }
          return newState;
        });
      } else if (gameType === 'fishing_challenge' && fishingState) {
        setFishingState(prev => {
          if (!prev) return prev;
          const newFish = prev.fish.map(f => ({
            ...f,
            x: f.x + f.speed,
            y: f.y + (Math.sin(Date.now() / 1000 + f.x) * 0.5)
          })).filter(f => !f.caught && f.x < 400);
          
          // Add new fish
          if (newFish.length < 10 && Math.random() > 0.95) {
            newFish.push({
              id: BlockType.FISH,
              x: 0,
              y: Math.random() * 200,
              caught: false,
              speed: 0.5 + Math.random() * 1.5
            });
          }

          const newState = {
            ...prev,
            fish: newFish,
            timeLeft: Math.max(0, prev.timeLeft - 0.016)
          };

          if (newState.timeLeft <= 0 || newState.score >= newState.targetScore) {
            setGameComplete(true);
            setGameActive(false);
            if (newState.score >= newState.targetScore) {
              const newPlayer = { ...player };
              newPlayer.wisdomShards = (newPlayer.wisdomShards || 0) + 15;
              onUpdatePlayer(newPlayer);
            }
            return newState;
          }
          return newState;
        });
      }

      animationFrameRef.current = requestAnimationFrame(loop);
    };
    loop();
  };

  const handleMiningClick = (blockIndex: number) => {
    if (!miningState || !gameActive) return;
    
    const block = miningState.blocks[blockIndex];
    if (block.destroyed) return;

    const newBlocks = [...miningState.blocks];
    newBlocks[blockIndex] = { ...block, destroyed: true };
    
    const points = block.id === BlockType.DIAMOND_ORE ? 10 : 5;
    setMiningState({
      ...miningState,
      blocks: newBlocks,
      score: miningState.score + points
    });
  };

  const handleFishingClick = (fishIndex: number) => {
    if (!fishingState || !gameActive) return;
    
    const fish = fishingState.fish[fishIndex];
    if (fish.caught) return;

    const newFish = [...fishingState.fish];
    newFish[fishIndex] = { ...fish, caught: true };
    
    setFishingState({
      ...fishingState,
      fish: newFish,
      score: fishingState.score + 5
    });
  };

  if (!isOpen || !gameType) return null;

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
      <div className="bg-slate-900 border-4 border-yellow-500 rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold pixel-font text-yellow-400 flex items-center gap-2">
            <Trophy size={24} />
            {gameType === 'mining_challenge' && 'Mining Challenge'}
            {gameType === 'fishing_challenge' && 'Fishing Challenge'}
            {gameType === 'boss_event' && 'Boss Event'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white"
          >
            <X size={24} />
          </button>
        </div>

        {gameType === 'mining_challenge' && miningState && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <div className="text-white">
                  <span className="text-yellow-400 font-bold">Score: </span>
                  {miningState.score} / {miningState.targetScore}
                </div>
                <div className="flex items-center gap-2 text-red-400">
                  <Timer size={16} />
                  <span>{Math.ceil(miningState.timeLeft)}s</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2 mb-4">
              {miningState.blocks.map((block, index) => (
                <button
                  key={index}
                  onClick={() => handleMiningClick(index)}
                  disabled={block.destroyed || !gameActive}
                  className={`w-16 h-16 border-2 rounded flex items-center justify-center transition-all ${
                    block.destroyed
                      ? 'bg-gray-800 border-gray-600 opacity-50'
                      : 'bg-slate-700 border-yellow-400 hover:bg-slate-600 cursor-pointer'
                  }`}
                >
                  {!block.destroyed && (
                    <div
                      className="w-12 h-12"
                      style={{
                        backgroundColor: block.id === BlockType.DIAMOND_ORE ? '#00e5ff' : '#b0bec5'
                      }}
                    />
                  )}
                </button>
              ))}
            </div>

            {gameComplete && (
              <div className="text-center p-4 bg-slate-800 rounded">
                {miningState.score >= miningState.targetScore ? (
                  <div className="text-green-400 font-bold text-xl">
                    Challenge Complete! +20 Wisdom Shards
                  </div>
                ) : (
                  <div className="text-red-400 font-bold text-xl">
                    Time's Up! Try again.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {gameType === 'fishing_challenge' && fishingState && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <div className="text-white">
                  <span className="text-yellow-400 font-bold">Score: </span>
                  {fishingState.score} / {fishingState.targetScore}
                </div>
                <div className="flex items-center gap-2 text-red-400">
                  <Timer size={16} />
                  <span>{Math.ceil(fishingState.timeLeft)}s</span>
                </div>
              </div>
            </div>

            <div className="relative w-full h-64 bg-blue-900 border-4 border-blue-700 rounded mb-4 overflow-hidden">
              {fishingState.fish.map((fish, index) => (
                !fish.caught && (
                  <button
                    key={index}
                    onClick={() => handleFishingClick(index)}
                    className="absolute w-8 h-8 bg-yellow-400 rounded-full border-2 border-yellow-600 hover:scale-110 transition-transform cursor-pointer"
                    style={{
                      left: `${fish.x}px`,
                      top: `${fish.y}px`
                    }}
                  />
                )
              ))}
            </div>

            {gameComplete && (
              <div className="text-center p-4 bg-slate-800 rounded">
                {fishingState.score >= fishingState.targetScore ? (
                  <div className="text-green-400 font-bold text-xl">
                    Challenge Complete! +15 Wisdom Shards
                  </div>
                ) : (
                  <div className="text-red-400 font-bold text-xl">
                    Time's Up! Try again.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {gameType === 'boss_event' && (
          <div className="text-center p-8">
            <div className="text-white mb-4">
              Special Boss Event! Defeat the boss to earn bonus rewards.
            </div>
            <button
              onClick={onClose}
              className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white rounded font-bold"
            >
              Start Boss Fight
            </button>
          </div>
        )}

        {gameComplete && (
          <button
            onClick={onClose}
            className="mt-4 w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold"
          >
            Close
          </button>
        )}
      </div>
    </div>
  );
};






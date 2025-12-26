import { GoogleGenAI } from "@google/genai";
import { BlockType, Player, World, BiomeType } from '../types';
import { BLOCK_NAMES } from '../constants';

const getBiome = (playerY: number, worldHeight: number): BiomeType => {
  if (playerY < worldHeight * 0.3) return BiomeType.SKY;
  if (playerY > worldHeight * 0.8) return BiomeType.HELL;
  if (playerY > worldHeight * 0.4) return BiomeType.UNDERGROUND;
  return BiomeType.FOREST; // Default
};

export const askGuide = async (
  query: string,
  player: Player,
  world: World,
  time: number
): Promise<string> => {
  try {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      return "Guide: I seem to have lost my connection to the arcane network (Missing API Key).";
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Construct context
    const inventoryList = player.inventory
      .filter(i => i.count > 0)
      .map(i => `${i.count}x ${i.name}`)
      .join(', ');

    const currentBiome = getBiome(player.y / world.tileSize, world.height);
    const timeOfDay = time < 720 ? "Day" : "Night";

    const systemPrompt = `
      You are the 'Guide' NPC in a Terraria-like game. 
      Speak in a helpful, slightly mysterious, medieval-fantasy tone.
      Keep answers short (max 2 sentences) as they fit in a chat bubble.
      
      Context:
      - Biome: ${currentBiome}
      - Time: ${timeOfDay}
      - Player Inventory: ${inventoryList || "Empty"}
      
      The player asks: "${query}"
      
      Provide a helpful tip about crafting, survival, or boss summoning based on their inventory and location.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: systemPrompt }] }],
    });

    return response.text || "Guide: Hmmm... I am not sure about that.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Guide: My mind is clouded... (API Error)";
  }
};

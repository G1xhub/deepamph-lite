import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      build: {
        rollupOptions: {
          output: {
            manualChunks: {
              // Game engine core
              'game-engine': [
                './components/game/physics.ts',
                './components/game/entities.ts',
                './components/game/pools.ts',
                './components/game/lightingCache.ts',
                './components/game/mapCache.ts'
              ],
              // Renderers
              'game-renderers': [
                './components/game/renderers/BlockRenderer.ts',
                './components/game/renderers/EntityRenderer.ts',
                './components/game/renderers/BackgroundRenderer.ts'
              ],
              // UI components
              'ui-components': [
                './components/Inventory.tsx',
                './components/CraftingMenu.tsx',
                './components/SkillMenu.tsx',
                './components/CharacterMenu.tsx',
                './components/QuestMenu.tsx'
              ],
              // Utils
              'utils': [
                './utils/worldGen.ts',
                './utils/lighting.ts',
                './utils/sound.ts'
              ]
            }
          }
        },
        chunkSizeWarningLimit: 600
      }
    };
});

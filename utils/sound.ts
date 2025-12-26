
import { BlockType } from '../types';

let audioCtx: AudioContext | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let masterGain: GainNode | null = null;

// Music Logic
let isMusicPlaying = false;
let nextNoteTime = 0.0;
let timerID: number | null = null;

// Pentatonic Scale (C Major / A Minor) - Safe notes that always sound good together
// C4, D4, E4, G4, A4, C5
const SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25]; 

export const initAudio = () => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    // Master
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1.0;
    masterGain.connect(audioCtx.destination);
    
    // SFX Channel
    sfxGain = audioCtx.createGain();
    sfxGain.connect(masterGain);
    
    // Music Channel
    musicGain = audioCtx.createGain();
    musicGain.gain.value = 0.0; // Start silent, fade in later
    musicGain.connect(masterGain);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(e => console.warn("Audio resume failed", e));
  }
  return audioCtx;
};

export const setGlobalVolume = (vol: number) => {
    if (sfxGain && audioCtx) sfxGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
};

export const setMusicVolume = (vol: number) => {
    if (musicGain && audioCtx) {
        // Max volume 0.3 to keep it background
        musicGain.gain.setTargetAtTime(vol * 0.3, audioCtx.currentTime, 0.5);
    }
};

const scheduleNote = (time: number) => {
    if (!audioCtx || !musicGain) return;

    // 1. Pick a random note from the scale
    const noteIndex = Math.floor(Math.random() * SCALE.length);
    const freq = SCALE[noteIndex];
    
    // 2. Chance to play a chord (bass note)
    const playBass = Math.random() > 0.7;

    // --- MELODY VOICE ---
    const osc = audioCtx.createOscillator();
    const env = audioCtx.createGain();
    
    // "Retro" sound: Square with Lowpass or Sine
    osc.type = Math.random() > 0.5 ? 'sine' : 'triangle';
    osc.frequency.value = freq;

    // Envelope (Pluck sound)
    env.gain.value = 0;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(0.1, time + 0.05); // Attack
    env.gain.exponentialRampToValueAtTime(0.001, time + 1.5); // Decay

    // Simple Delay Effect (Echo)
    const delay = audioCtx.createDelay();
    delay.delayTime.value = 0.3; // 300ms echo
    const delayGain = audioCtx.createGain();
    delayGain.gain.value = 0.3; // 30% feedback

    osc.connect(env);
    env.connect(musicGain); // Dry signal
    
    // Wet signal path (Echo)
    env.connect(delay);
    delay.connect(delayGain);
    delayGain.connect(delay); // Feedback loop
    delay.connect(musicGain);

    osc.start(time);
    osc.stop(time + 2.0);

    // --- BASS VOICE (Occasional) ---
    if (playBass) {
        const bassOsc = audioCtx.createOscillator();
        const bassEnv = audioCtx.createGain();
        bassOsc.type = 'triangle';
        bassOsc.frequency.value = freq / 2; // Octave down
        
        bassEnv.gain.setValueAtTime(0, time);
        bassEnv.gain.linearRampToValueAtTime(0.15, time + 0.1);
        bassEnv.gain.linearRampToValueAtTime(0, time + 3.0); // Long sustain
        
        bassOsc.connect(bassEnv);
        bassEnv.connect(musicGain);
        bassOsc.start(time);
        bassOsc.stop(time + 3.0);
    }
};

const scheduler = () => {
    if (!isMusicPlaying || !audioCtx) return;

    // Lookahead: Schedule notes for the next 0.1 seconds
    while (nextNoteTime < audioCtx.currentTime + 0.1) {
        scheduleNote(nextNoteTime);
        // Randomize rhythm slightly: 0.5s to 1.5s between notes
        const rhythm = 0.4 + Math.random() * 0.8; 
        nextNoteTime += rhythm;
    }
    
    timerID = window.setTimeout(scheduler, 25);
};

export const startMusic = () => {
    if (!audioCtx || isMusicPlaying) return;
    
    isMusicPlaying = true;
    nextNoteTime = audioCtx.currentTime + 0.5;
    
    // Fade In
    if (musicGain) {
        musicGain.gain.setValueAtTime(0, audioCtx.currentTime);
        musicGain.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 2);
    }

    scheduler();
};

export const stopMusic = () => {
    isMusicPlaying = false;
    if (timerID) window.clearTimeout(timerID);
    if (musicGain && audioCtx) {
        musicGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.5);
    }
};

type SoundType = 'mine' | 'build' | 'jump' | 'step' | 'levelup';

export const playSound = (type: SoundType, variant?: number) => {
  if (!audioCtx || !sfxGain || !masterGain) return;
  if (audioCtx.state === 'suspended') return;

  const ctx = audioCtx;
  const now = ctx.currentTime;
  
  // Create source chain
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  
  // Low Pass Filter for "Muffled" sound
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  
  osc.connect(filter);
  filter.connect(env);
  env.connect(sfxGain);

  switch (type) {
    case 'mine':
      if (variant === BlockType.GOLD_ORE || variant === BlockType.IRON_ORE || variant === BlockType.COAL_ORE || variant === BlockType.GLOW_TULIP || variant === BlockType.CHEST) {
          // Ores: Higher pitch, open filter (Chime)
          osc.type = 'sine';
          const baseFreq = variant === BlockType.GOLD_ORE ? 880 : (variant === BlockType.IRON_ORE ? 784 : 659); 
          osc.frequency.setValueAtTime(baseFreq, now);
          
          filter.frequency.setValueAtTime(3000, now); // Open filter
          
          env.gain.setValueAtTime(0.0, now);
          env.gain.linearRampToValueAtTime(0.5, now + 0.02);
          env.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
          
          osc.start(now);
          osc.stop(now + 0.8);
      } else if (variant === BlockType.OAK_LOG || variant === BlockType.PINE_LOG || variant === BlockType.BEECH_LOG || variant === BlockType.PLANKS) {
           // Wood: Triangle, Low freq, Closed filter (Thud)
           osc.type = 'triangle';
           osc.frequency.setValueAtTime(120, now);
           osc.frequency.exponentialRampToValueAtTime(60, now + 0.1);
           
           filter.frequency.setValueAtTime(400, now); // Muffled
           
           env.gain.setValueAtTime(0.4, now);
           env.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
           
           osc.start(now);
           osc.stop(now + 0.15);
      } else {
          // Stone/Dirt: Square mix, Low freq, Semi-closed filter (Clunk)
           osc.type = 'square';
           const pitch = 150 + Math.random() * 30;
           osc.frequency.setValueAtTime(pitch, now);
           osc.frequency.exponentialRampToValueAtTime(pitch * 0.5, now + 0.1);
           
           filter.frequency.setValueAtTime(600, now); // Somewhat muffled
           
           env.gain.setValueAtTime(0.2, now);
           env.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
           
           osc.start(now);
           osc.stop(now + 0.1);
      }
      break;

    case 'build':
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      filter.frequency.setValueAtTime(500, now);
      env.gain.setValueAtTime(0.2, now);
      env.gain.linearRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
      break;

    case 'jump':
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.linearRampToValueAtTime(250, now + 0.2);
      filter.frequency.setValueAtTime(1000, now);
      env.gain.setValueAtTime(0.1, now);
      env.gain.linearRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
      break;

    case 'step':
      // Very short white noise burst simulation via high random square
      osc.type = 'square';
      osc.frequency.setValueAtTime(80, now);
      filter.frequency.setValueAtTime(200, now); // Very muffled
      env.gain.setValueAtTime(0.1, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
      break;

    case 'levelup':
        // Two subtle "pings" - High pitch sine, low volume
        const times = [now, now + 0.15];
        const pitches = [1318.51, 2093.00]; // E6, C7
        
        times.forEach((t, i) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = 'sine';
            o.frequency.value = pitches[i];
            
            // Bypass sfx filter, go straight to master for clarity
            g.connect(masterGain!); 
            o.connect(g);

            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.1, t + 0.02); // Very low volume (0.1)
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
            
            o.start(t);
            o.stop(t + 0.4);
        });
        break;
  }
};

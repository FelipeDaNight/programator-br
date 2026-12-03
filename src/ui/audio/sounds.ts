import { settingsStore } from '@state/settingsStore';

/**
 * Efeitos sonoros gerados na hora (Web Audio): sem arquivos de áudio para
 * baixar. Curtos e suaves; o de erro é grave e baixo, para avisar sem punir.
 * O volume vem das configurações (0 = mudo).
 */
export type SoundName = 'success' | 'promotion' | 'error';

interface Note {
  /** Frequência em Hz. */
  freq: number;
  /** Início em segundos, a partir de agora. */
  at: number;
  /** Duração em segundos. */
  length: number;
  type: OscillatorType;
  /** Volume relativo (multiplica o das configurações). */
  gain: number;
}

const note = (freq: number, at: number, length: number, type: OscillatorType, gain: number) => ({
  freq,
  at,
  length,
  type,
  gain,
});

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

export const SOUNDS: Record<SoundName, readonly Note[]> = {
  success: [note(C5, 0, 0.12, 'triangle', 0.5), note(G5, 0.1, 0.22, 'triangle', 0.5)],
  promotion: [
    note(C5, 0, 0.14, 'triangle', 0.45),
    note(E5, 0.12, 0.14, 'triangle', 0.45),
    note(G5, 0.24, 0.14, 'triangle', 0.45),
    note(C6, 0.36, 0.45, 'triangle', 0.5),
  ],
  error: [note(220, 0, 0.1, 'sine', 0.35), note(174.61, 0.09, 0.18, 'sine', 0.35)],
};

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (context) return context;
  if (typeof AudioContext === 'undefined') return null;
  try {
    context = new AudioContext();
  } catch {
    return null;
  }
  return context;
}

/** Toca um efeito. Nunca lança: sem áudio no navegador, só não toca. */
export function playSound(name: SoundName): void {
  const volume = settingsStore.getState().settings.volume;
  if (volume <= 0) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    // O navegador só libera o áudio depois de um gesto (o clique em "Clique para jogar").
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    for (const { freq, at, length, type, gain } of SOUNDS[name]) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      // Ataque e queda curtos: sem estalos no começo e no fim da nota.
      const start = now + at;
      const peak = gain * volume * 0.4;
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(peak, start + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(amp).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + length + 0.02);
    }
  } catch {
    // Áudio é enfeite: falhar não pode atrapalhar o jogo.
  }
}

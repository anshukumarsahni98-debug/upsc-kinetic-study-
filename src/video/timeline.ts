export const VIDEO_DURATION = 20;

export type AspectMode = '16:9' | '9:16';

export interface SceneDefinition {
  id: string;
  index: string;
  label: string;
  title: string;
  start: number;
  end: number;
  transcript: string;
}

export const SCENES: SceneDefinition[] = [
  {
    id: 'goal',
    index: '01',
    label: '01 Goal',
    title: 'Single Focus',
    start: 0,
    end: 4,
    transcript: '2027. ONE GOAL. ONE DISCIPLINE.',
  },
  {
    id: 'pyqs',
    index: '02',
    label: '02 PYQs',
    title: 'Decode Demand',
    start: 4,
    end: 9,
    transcript: "Don't just read PYQs. Decode their demand.",
  },
  {
    id: 'method',
    index: '03',
    label: '03 Method',
    title: 'Answer Craft',
    start: 9,
    end: 15,
    transcript: 'Crisp Structure. 3 Solid Examples. 1 Hand-Drawn Diagram.',
  },
  {
    id: 'finale',
    index: '04',
    label: '04 Finale',
    title: 'Daily Rhythm',
    start: 15,
    end: 20,
    transcript: 'Write daily. Refine weekly. Enter 2027 ready.',
  },
];

export type CueType = 'key' | 'chord' | 'paper' | 'pen' | 'tick';

export interface AudioCue {
  time: number;
  type: CueType;
  freq?: number;
  freqs?: number[];
  duration?: number;
  gain?: number;
}

// D major calm editorial palette: D4, E4, F#4, A4, B4, D5
export const AUDIO_CUES: AudioCue[] = [
  // Scene 1: 0s - 4s ("2027. ONE GOAL. ONE DISCIPLINE.")
  { time: 0.16, type: 'chord', freqs: [146.83, 220.0, 293.66], duration: 1.9, gain: 0.085 },
  { time: 0.92, type: 'key', freq: 369.99, duration: 0.9, gain: 0.07 }, // F#4
  { time: 1.62, type: 'key', freq: 440.0, duration: 1.0, gain: 0.075 }, // A4
  { time: 2.12, type: 'pen', duration: 0.56, gain: 0.05 }, // underline under DISCIPLINE.
  { time: 3.62, type: 'paper', duration: 0.34, gain: 0.095 }, // transition to Scene 2

  // Scene 2: 4s - 9s ("Don't just read PYQs." -> "Decode their demand.")
  { time: 4.08, type: 'key', freq: 293.66, duration: 0.85, gain: 0.068 }, // D4
  { time: 4.48, type: 'key', freq: 329.63, duration: 0.75, gain: 0.06 }, // E4
  { time: 5.05, type: 'pen', duration: 0.48, gain: 0.055 }, // strikethrough "just read"
  { time: 6.18, type: 'chord', freqs: [196.0, 293.66, 369.99], duration: 1.45, gain: 0.08 }, // Gmaj7 feel
  { time: 6.68, type: 'pen', duration: 0.48, gain: 0.05 }, // underline "Decode"
  { time: 8.58, type: 'paper', duration: 0.34, gain: 0.095 }, // transition to Scene 3

  // Scene 3: 9s - 15s (3 structured checklist items)
  { time: 9.22, type: 'tick', duration: 0.14, gain: 0.06 }, // checkmark 1
  { time: 9.28, type: 'pen', duration: 0.32, gain: 0.042 },
  { time: 9.38, type: 'key', freq: 293.66, duration: 0.9, gain: 0.068 }, // D4
  { time: 11.02, type: 'tick', duration: 0.14, gain: 0.06 }, // checkmark 2
  { time: 11.08, type: 'pen', duration: 0.32, gain: 0.042 },
  { time: 11.18, type: 'key', freq: 369.99, duration: 0.9, gain: 0.068 }, // F#4
  { time: 12.82, type: 'tick', duration: 0.14, gain: 0.06 }, // checkmark 3
  { time: 12.88, type: 'pen', duration: 0.45, gain: 0.048 }, // check + diagram ink
  { time: 12.98, type: 'key', freq: 440.0, duration: 1.0, gain: 0.072 }, // A4
  { time: 14.58, type: 'paper', duration: 0.34, gain: 0.095 }, // transition to Scene 4

  // Scene 4: 15s - 20s ("Write daily. Refine weekly." -> "Enter 2027 ready.")
  { time: 15.08, type: 'key', freq: 329.63, duration: 0.8, gain: 0.068 }, // E4
  { time: 15.62, type: 'key', freq: 440.0, duration: 0.9, gain: 0.072 }, // A4
  { time: 15.96, type: 'pen', duration: 0.38, gain: 0.045 }, // underline Refine weekly
  { time: 16.92, type: 'chord', freqs: [146.83, 220.0, 293.66, 369.99, 587.33], duration: 2.75, gain: 0.09 }, // warm D major resolve
  { time: 17.45, type: 'pen', duration: 0.52, gain: 0.046 }, // final underline under 2027
];

export function getActiveScene(time: number): SceneDefinition {
  const clamped = Math.max(0, Math.min(VIDEO_DURATION, time));
  for (let i = SCENES.length - 1; i >= 0; i--) {
    if (clamped >= SCENES[i].start) return SCENES[i];
  }
  return SCENES[0];
}

export function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, Math.min(VIDEO_DURATION, seconds));
  const whole = Math.floor(clamped);
  const tenths = Math.floor((clamped - whole) * 10);
  const secStr = String(whole).padStart(2, '0');
  return `00:${secStr}.${tenths}`;
}

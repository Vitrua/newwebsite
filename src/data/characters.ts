// Characters / skins. To add a new one:
//   1. put its sprite sheets in public/sprites/<id>/ (idle.webp, walk.webp, run.webp, fly.webp, swim.webp:
//      8 square frames side by side, all frames the same size)
//   2. add an entry below. That's it: the skin picker and the map use this list.
export interface Character {
  id: string;
  name: string;
  /** shown in the skin picker */
  blurb: string;
  /** frames per sheet */
  frames: number;
  /** frames per second for each animation */
  fps: Record<Anim, number>;
}

export type Anim = 'idle' | 'walk' | 'run' | 'fly' | 'swim';

const defaultFps: Record<Anim, number> = { idle: 7, walk: 9, run: 14, fly: 12, swim: 8 };

export const CHARACTERS: Character[] = [
  { id: 'kugo', name: 'Kugo', blurb: 'The original. Yellow crayon, big dreams.', frames: 8, fps: defaultFps },
  { id: 'kugo-blue', name: 'Kugo (blue)', blurb: 'Same duck, blue crayon, cuter tuft.', frames: 8, fps: defaultFps },
];

export const DEFAULT_CHARACTER = 'kugo';

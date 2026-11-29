// Characters that can travel on the map. The id must match a traveler in worker/src/travelers.js.
// To add a new character:
//   1. put its sprite sheets in public/sprites/<id>/ : idle.webp, walk.webp, run.webp, fly.webp, swim.webp
//      (8 square frames side by side) + icon.png
//   2. add an entry below, and add the traveler (start city) in worker/src/travelers.js
export type Anim = 'idle' | 'walk' | 'run' | 'fly' | 'swim';

export interface Character {
  id: string;
  name: string;
  blurb: string;
  frames: number;
  fps: Record<Anim, number>;
  /** colour used for this character's route line on the map */
  color: string;
}

const defaultFps: Record<Anim, number> = { idle: 7, walk: 9, run: 16, fly: 12, swim: 8 };

export const CHARACTERS: Character[] = [
  { id: 'kugo', name: 'Kugo', blurb: 'A brave little duckling on a very big trip.', frames: 8, fps: defaultFps, color: '#f29a2e' },
  // Future character (sprites already in public/sprites/kugo-blue/). Uncomment + add to worker/src/travelers.js:
  // { id: 'kugo-blue', name: 'Blu', blurb: 'Kugo’s blue cousin.', frames: 8, fps: defaultFps, color: '#2f6fb7' },
];

export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

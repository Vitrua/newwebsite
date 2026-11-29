// People who appear in the videos. Put a portrait (transparent PNG/WebP) in public/img/
// and add an entry here. Newest first.
export interface Guest {
  name: string;
  role: string;
  image: string;
  link?: string;
  linkLabel?: string;
}

export const GUESTS: Guest[] = [
  {
    name: 'Vitrua',
    role: 'Host & chief duck wrangler',
    image: '/img/guest-vitrua.webp',
    link: 'https://www.youtube.com/@Vitrua',
    linkLabel: 'YouTube',
  },
];

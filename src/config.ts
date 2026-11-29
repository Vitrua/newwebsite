// ─────────────────────────────────────────────────────────────────────────────
//  Site settings. This is the one file you edit for links, IDs and keys.
//  Everything here is PUBLIC (it ends up in the browser). Never put secrets here.
// ─────────────────────────────────────────────────────────────────────────────

export const SITE = {
  title: 'Vitrua',
  tagline: 'Follow Kugo the duckling across the world, one waddle at a time.',
  url: 'https://vitrua.top',

  /**
   * URL of the Cloudflare Worker (see README → "Cloudflare setup").
   * Example: 'https://kugo-api.your-name.workers.dev'
   * Leave empty to run the site in DEMO mode (a fake journey, nothing is saved).
   */
  apiUrl: '',

  /** Cloudflare Turnstile SITE key (public). Leave empty until you set Turnstile up. */
  turnstileSiteKey: '',

  youtube: {
    channelId: 'UCtfyE9tc82A9m5aNKg3T-1g',
    handle: '@Vitrua',
    /** how many of the latest videos to show */
    count: 6,
  },

  /** Minutes each cheer speeds Kugo up (keep in sync with BOOST_MINUTES in worker/wrangler.toml). */
  boostMinutes: 5,

  /**
   * Ways to support you. An entry with an empty url shows as "coming soon".
   * kind: 'tip' = one-off, 'member' = monthly (shows bigger in the Pond).
   * Supporters are added to the Pond automatically through webhooks (see README).
   */
  support: [
    {
      id: 'kofi',
      label: 'Ko-fi',
      kind: 'tip',
      url: '', // e.g. 'https://ko-fi.com/vitrua'
      blurb: 'One-off tip.',
      cta: 'Tip on Ko-fi',
    },
    {
      id: 'github',
      label: 'GitHub Sponsors',
      kind: 'member',
      url: '', // e.g. 'https://github.com/sponsors/Vitrua'
      blurb: 'Monthly. Members get the game downloads.',
      cta: 'Sponsor on GitHub',
    },
  ],

  social: [
    { label: 'YouTube', url: 'https://www.youtube.com/@Vitrua' },
    { label: 'GitHub', url: 'https://github.com/Vitrua' },
  ],

  /** Contact email shown in the footer and privacy page. Leave empty to hide. */
  email: '',

  map: {
    // Free OpenStreetMap tiles. Fine for a personal site; read README if traffic grows.
    tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 18,
  },
};

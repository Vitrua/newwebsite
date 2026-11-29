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
   * Leave empty to run the site in DEMO mode (a fake journey, votes are not saved).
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

  /** Ways to support you. An entry with an empty url shows as "coming soon". */
  support: [
    {
      id: 'kofi',
      label: 'Ko-fi',
      url: '', // e.g. 'https://ko-fi.com/vitrua'
      blurb: 'Buy Kugo a breadcrumb. One-off tips, no account needed.',
      primary: true,
    },
    {
      id: 'github',
      label: 'GitHub Sponsors',
      url: '', // e.g. 'https://github.com/sponsors/Vitrua'
      blurb: 'Monthly or one-time support if you live on GitHub.',
      primary: false,
    },
    {
      id: 'liberapay',
      label: 'Liberapay',
      url: '', // e.g. 'https://liberapay.com/Vitrua'
      blurb: 'Non-profit, recurring donations.',
      primary: false,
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

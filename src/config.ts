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
  apiUrl: 'https://kugo-api.vitruastudio.workers.dev',

  /** Cloudflare Turnstile SITE key (public). Leave empty until you set Turnstile up. */
  turnstileSiteKey: '0x4AAAAAAGZ61Pn15phZjsby',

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
   * hidden: true keeps an option ready in the code without showing it. Set it to false to show it.
   * Supporters are added to the Pond automatically through webhooks (see README).
   */
  support: [
    {
      id: 'kofi',
      label: 'Breadcrumb',
      kind: 'tip',
      icon: '/img/pond/chick-1.webp',
      url: 'https://ko-fi.com/vitrua',
      blurb: 'Any amount, once or monthly. Monthly supporters become a big duck in the Pond! 🦆',
      cta: 'Toss a breadcrumb on Ko-fi',
      hidden: false,
    },
    {
      id: 'kofi-small',
      label: 'Small breadcrumb',
      kind: 'member',
      icon: '/img/pond/chick-6.webp',
      url: 'https://ko-fi.com/vitrua/tiers',
      blurb: '€3 / month on Ko-fi.',
      cta: 'Join on Ko-fi',
      hidden: true,
    },
    {
      id: 'kofi-big',
      label: 'Big breadcrumb',
      kind: 'member',
      icon: '/img/pond/chick-4.webp',
      url: 'https://ko-fi.com/vitrua/tiers',
      blurb: '€5 / month on Ko-fi.',
      cta: 'Join on Ko-fi',
      hidden: true,
    },
    {
      id: 'github',
      label: 'GitHub Sponsors',
      kind: 'member',
      icon: '/img/pond/turtle-6.webp',
      url: '', // e.g. 'https://github.com/sponsors/Vitrua'
      blurb: 'One-off or monthly. Monthly sponsors get the game downloads.',
      cta: 'Sponsor on GitHub',
      hidden: true,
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

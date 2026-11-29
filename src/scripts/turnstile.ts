import { SITE } from '../config';

let loader: Promise<void> | null = null;
const widgets = new Map<HTMLElement, string>();

/** Show a Turnstile check inside `box` and resolve with its token. Returns undefined when Turnstile isn't set up. */
export async function turnstileToken(box: HTMLElement, needed: boolean): Promise<string | undefined> {
  if (!needed || !SITE.turnstileSiteKey) return undefined;
  const w = window as any;
  loader ??= new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true;
    sc.onload = () => res();
    sc.onerror = () => rej(new Error('Could not load the bot check.'));
    document.head.appendChild(sc);
  });
  await loader;
  return new Promise<string>((res, rej) => {
    const old = widgets.get(box);
    if (old) w.turnstile.remove(old);
    widgets.set(box, w.turnstile.render(box, { sitekey: SITE.turnstileSiteKey, callback: res, 'error-callback': () => rej(new Error('Bot check failed.')) }));
  });
}

export function clearTurnstile(box: HTMLElement) {
  const id = widgets.get(box);
  if (id) (window as any).turnstile?.remove(id);
  widgets.delete(box);
  box.innerHTML = '';
}

// Fetches the latest videos from the channel's public RSS feed at BUILD time.
// No API key needed. The GitHub Action rebuilds the site every few hours to pick up new uploads.
import { XMLParser } from 'fast-xml-parser';
import { SITE } from '../config';

export interface Video {
  id: string;
  title: string;
  published: string;
  thumb: string;
  url: string;
  isShort: boolean;
}

export async function getLatestVideos(): Promise<Video[]> {
  const feed = `https://www.youtube.com/feeds/videos.xml?channel_id=${SITE.youtube.channelId}`;
  try {
    const res = await fetch(feed, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const data = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' }).parse(xml);
    const entries = data?.feed?.entry ? [].concat(data.feed.entry) : [];
    return entries.slice(0, SITE.youtube.count).map((e: any) => {
      const id = String(e['yt:videoId']);
      const link = [].concat(e.link ?? []).map((l: any) => l.href).find(Boolean) ?? `https://www.youtube.com/watch?v=${id}`;
      return {
        id,
        title: String(e.title ?? ''),
        published: String(e.published ?? ''),
        thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        url: link,
        isShort: String(link).includes('/shorts/'),
      };
    });
  } catch (err) {
    console.warn(`[youtube] could not fetch feed (${(err as Error).message}); building without videos.`);
    return [];
  }
}

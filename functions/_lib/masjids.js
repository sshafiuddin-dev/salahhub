// Readers for the other listed masjids: each reads the iqama times that masjid shows on its own site.
// A reader returns the page's words ("6:30 AM", "1:30", "On Time"); tidy() checks them and throws, so a changed page never ships.
import { PRAYERS, newYorkDay, USER_AGENT } from './parse.js';

const bare = (html) => html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
const KEYS = PRAYERS.map(p => p[0]);
// spellings seen on these pages
const NAMES = { fajr: 'Fajr', dhuhr: '(?:Dhuhr|Zuhr|Duhr)', asr: 'Asr', maghrib: 'Magh?rib', isha: 'Isha' };
const each = (find) => Object.fromEntries(KEYS.map(k => [k, find(NAMES[k], k)]));
const one = (text, re) => re.exec(text)?.[1];

export const MASJID_SOURCES = {
  iceb: {
    name: 'Islamic Center of East Brunswick', url: 'https://www.icebnj.net/',
    parse(html) {
      const page = bare(html.slice(html.indexOf('<body')));
      const text = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      return {
        iqama: each(n => one(page, new RegExp(`>\\s*${n}\\s*</span>[\\s\\S]{0,200}?<i>\\s*Iqamah:([^<]*)</i>`, 'i'))),
        jumuah: [...new Set([...text.matchAll(/Khutbah:\s*(\d{1,2}:\d{2}\s*[ap]m)/gi)].map(m => m[1]))],
      };
    },
  },
  nbic: {
    name: 'NBIC', url: 'https://www.nbic.org/', // the page has no date, so an old table cannot be told from a current one
    parse(html) {
      const page = bare(html);
      const table = one(page, /<table class="prayertimes">([\s\S]*?)<\/table>/i) || '';
      const juma = one(page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), /\bJuma\b\W{0,6}(\d{1,2}:\d{2}(?: ?(?:&amp;|&) ?\d{1,2}:\d{2})*)/i) || '';
      return {
        iqama: each(n => one(table, new RegExp(`>\\s*${n}\\s*</span>([^<]*)</td>`, 'i'))),
        jumuah: juma.match(/\d{1,2}:\d{2}/g) || [],
      };
    },
  },
  mcmc: {
    name: 'MCMC', url: 'https://mcmcnj.org/',
    at: (day) => `https://mcmcnj.org/wp-json/mcmc/v1/prayer-times?date=${day}`, // the feed its own home page reads
    parse(body, day) {
      const d = JSON.parse(body).selectedDay;
      if (d?.date !== day) throw new Error(`MCMC answered for ${d?.date}, not ${day}`);
      return {
        iqama: each((n) => d.prayers?.find(p => new RegExp(`^${n}$`, 'i').test(p.name))?.iqamah),
        jumuah: (d.jumuah || []).map(j => j.time),
      };
    },
  },
  alfalah: {
    name: 'Al Falah Center', url: 'https://alfalahcenter.org/',
    parse(html) {
      const page = bare(html);
      return {
        // "start | iqama"
        iqama: each(n => one(page, new RegExp(`image-box-title">\\s*${n}\\s*</h3>\\s*<p[^>]*>[^<|]*\\|([^<]*)</p>`, 'i'))),
        jumuah: [one(page, />\s*Jumu[^<]{0,9}ah\s*<\/h4>[\s\S]{0,700}?<h4[^>]*>\s*(\d{1,2}:\d{2}\s*[AP]M)\s*</i)],
      };
    },
  },
  ismc: {
    name: 'ISMC', url: 'https://ismcnj.org/',
    parse(html) {
      const page = bare(html);
      return {
        // the columns are prayer, adhaan, iqamah
        iqama: each(n => one(page, new RegExp(`>\\s*${n}\\s*</th>\\s*<td>[^<]*</td>\\s*<td>([^<]*)</td>`, 'i'))),
        jumuah: [...page.matchAll(/>\s*\d(?:st|nd|rd|th)\s+JUMU[^<]{0,9}AH\s*<\/th>\s*<td>([^<]*)</gi)].map(m => m[1]),
      };
    },
  },
};

// "6:30 AM" or a bare "1:30" (read by the prayer's half of the day) to minutes after midnight
function minutes(raw, afternoon) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(?:([ap])\.?m\.?)?\s*$/i.exec(raw || '');
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] > 59) return null;
  const pm = m[3] ? /p/i.test(m[3]) : afternoon && +m[1] !== 11;
  return (+m[1] % 12 + (pm ? 12 : 0)) * 60 + +m[2];
}
const hhmm = (at) => `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;

export function tidy({ iqama, jumuah }) {
  const out = {};
  for (const [key, , afternoon, min, max] of PRAYERS) {
    if (/^\s*on time\s*$/i.test(iqama[key])) { out[key] = '+0'; continue; }
    const at = minutes(iqama[key], afternoon);
    if (at == null || at < min || at > max) throw new Error(`Implausible ${key} iqama "${iqama[key]}"`);
    out[key] = hhmm(at);
  }
  // Friday khutbahs between 11:00 and 4:00; anything else is left out rather than shown
  return { iqama: out, jumuah: jumuah.map(t => minutes(t, true)).filter(at => at >= 660 && at <= 960).map(hhmm).slice(0, 4) };
}

export async function readMasjid(id, get, now = Date.now()) {
  const m = MASJID_SOURCES[id], day = newYorkDay(now);
  const res = await get(m.at ? m.at(day) : m.url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`${m.name} answered ${res.status}`);
  return tidy(m.parse(await res.text(), day));
}

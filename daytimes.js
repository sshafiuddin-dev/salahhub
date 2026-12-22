// One day's prayer times, shared by the page (app.js dayTimes) and the calendar feed (functions/api/calendar.js),
// so the iPhone calendar always says what the app says.
import PrayTimes from './lib/PrayTimes.js';
import { PRAYERS, clock, iqamaAt } from './logic.js';
import { CalculationMethods } from './lib/CalculationMethods.js';

// c: { lat, lng, zone, method, asr, tune, iqama (the visitor's own rules), defIqama, useMasjid }; masjid: { iqama, sunday }
export function dayRows(c, y, m, d, masjid) {
  const pt = PrayTimes(c.method);
  pt.setMethod(c.method);
  pt.adjust({ asr: c.asr === 'Hanafi' ? 'Hanafi' : 'Standard' });
  // shortcut: one UTC offset per day (taken at midday), so times before 2 AM on a clock-change day are an hour off
  const t = pt.getTimes([y, m, d], [c.lat, c.lng], clock(new Date(Date.UTC(y, m - 1, d, 17)), c.zone).offset, 0, 'Float');
  const min = (k) => Math.round(t[k] * 60) + (c.tune?.[k] || 0); // the visitor's own adjustment, Settings, Location
  const sunday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0; // the masjid's Sunday times (at ISCJ, Dhuhr is later) replace its weekday ones
  return {
    sunrise: min('sunrise'),
    noon: Math.round(t.dhuhr * 60) - (CalculationMethods[c.method]?.methodOffsets.dhuhr || 0), // the sun's noon, without the method's or visitor's minutes
    rows: PRAYERS.map(key => {
      const adhan = min(key), own = c.iqama?.[key] != null;
      const iqama = iqamaAt(own ? c.iqama[key] : c.useMasjid ? (sunday && masjid?.sunday?.[key]) || masjid?.iqama?.[key] : null, adhan);
      // no time known: the visitor's default offset, if they turned one on, marked so every view labels it "default"
      return iqama == null && c.defIqama != null ? { key, adhan, own, iqama: adhan + c.defIqama, def: true } : { key, adhan, own, iqama };
    }),
  };
}

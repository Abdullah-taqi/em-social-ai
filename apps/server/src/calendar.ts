// Festival dates for ANY year, worked out from the sun and moon, with no table of years (FCL-1).
// Fixed-date festivals use their date. Hindu festivals are found from the moon's phase (tithi) and the sun's sign, as a printed panchang does for New Delhi.
// Eid comes from the Islamic calendar built into the computer. Because the moon decides Eid, and local rules differ, the app always tells the customer to check those dates.
const RAD = Math.PI / 180, norm = (x: number) => ((x % 360) + 360) % 360, IST = 5.5 * 3600_000;
const jdOf = (ms: number) => ms / 86400000 + 2440587.5, msOf = (jd: number) => (jd - 2440587.5) * 86400000;

/** The sun's apparent longitude in degrees (Meeus, chapter 25). */
function sunLon(jd: number) {
  const T = (jd - 2451545) / 36525, L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T, M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M), om = (125.04 - 1934.136 * T) * RAD;
  return norm(L0 + C - 0.00569 - 0.00478 * Math.sin(om));
}
// Main terms for the moon's longitude (Meeus, chapter 47): [D, M, M', F, size in millionths of a degree]
const MOON: number[][] = [[0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],[2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],[2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],[2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],[2,0,-1,2,-2602],[2,-1,-2,0,2390],[1,0,1,0,-2348],[2,-2,0,0,2236],[0,1,2,0,-2120],[0,2,0,0,-2069],[2,-2,-1,0,2048],[2,0,1,-2,-1773],[2,0,0,2,-1595],[4,-1,-1,0,1215],[0,0,2,2,-1110],[3,0,-1,0,-892],[2,1,1,0,-810],[4,-1,-2,0,759],[0,2,-1,0,-713],[2,2,-1,0,-700],[2,1,-2,0,691],[2,-1,0,-2,596],[4,0,1,0,549],[0,0,4,0,537],[4,-1,0,0,520],[1,0,-2,0,-487],[2,1,0,-2,-399],[0,0,2,-2,-381],[1,1,1,0,351],[3,0,-2,0,-340],[4,0,-3,0,330],[2,-1,2,0,327],[0,2,1,0,-323],[1,1,-1,0,299],[2,0,3,0,294]];
function moonLon(jd: number) {
  const T = (jd - 2451545) / 36525, t2 = T * T, Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * t2, D = (297.8501921 + 445267.1114034 * T - 0.0018819 * t2) * RAD, M = (357.5291092 + 35999.0502909 * T - 0.0001536 * t2) * RAD,
    Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * t2) * RAD, F = (93.272095 + 483202.0175233 * T - 0.0036539 * t2) * RAD, E = 1 - 0.002516 * T - 0.0000074 * t2;
  let s = 0; for (const [d, m, mp, f, c] of MOON) s += c * (Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1) * Math.sin(d * D + m * M + mp * Mp + f * F);
  s += 3958 * Math.sin((119.75 + 131.849 * T) * RAD) + 1962 * Math.sin(Lp * RAD - F) + 318 * Math.sin((53.09 + 479264.29 * T) * RAD);
  return norm(Lp + s / 1e6);
}
const ayanamsa = (jd: number) => 23.853 + 0.013969 * ((jd - 2451545) / 365.25);   // Lahiri
const sidSun = (jd: number) => norm(sunLon(jd) - ayanamsa(jd)), sidMoon = (jd: number) => norm(moonLon(jd) - ayanamsa(jd));
const elong = (jd: number) => norm(moonLon(jd) - sunLon(jd));
const tithiAt = (ms: number) => Math.floor(elong(jdOf(ms)) / 12) + 1;   // 1 to 15 bright half, 16 to 30 dark half (30 is the new moon)

/** The moment of the new moon nearest to `jd`. */
function newMoon(jd: number) { for (let i = 0; i < 8; i++) { const e = ((elong(jd) + 180) % 360) - 180; jd -= e / 12.19; } return jd; }

const pad = (n: number) => String(n).padStart(2, '0');
/** A calendar day in Indian time, as a clock time in that day. */
const at = (y: number, m: number, d: number, h: number, min = 0) => Date.UTC(y, m - 1, d, h, min) - IST;
const ymd = (ms: number) => { const d = new Date(ms + IST); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const fmt = (ms: number) => { const { y, m, d } = ymd(ms); return `${y}-${pad(m)}-${pad(d)}`; };
const addDays = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number); return fmt(Date.UTC(y, m - 1, d + n) - IST + 12 * 3600_000); };

type Month = { start: number; end: number; name: number; adhika: boolean };   // name: 0 Chaitra, 1 Vaishakha, ... 6 Ashwin, 11 Phalguna
function lunarMonths(year: number): Month[] {
  const moons: number[] = []; let jd = jdOf(Date.UTC(year - 1, 11, 1)); let nm = newMoon(jd);
  while (msOf(nm) < Date.UTC(year + 1, 1, 15)) { moons.push(msOf(nm)); nm = newMoon(nm + 29.53); }
  return moons.slice(0, -1).map((s, i) => { const e = moons[i + 1], r0 = Math.floor(sidSun(jdOf(s)) / 30), r1 = Math.floor(sidSun(jdOf(e - 60000)) / 30); return { start: s, end: e, name: (r0 + 1) % 12, adhika: r0 === r1 }; });
}
const SHRAVANA = 4, BHADRAPADA = 5, ASHWIN = 6, PHALGUNA = 11;
/** Looks through the days of a lunar month for the first day where `ok` is true. The clock times are tried in order: the best time across all days first, then the next best. */
function findDay(mo: Month, hours: number[], ok: (ms: number) => boolean): string | null {
  const first = ymd(mo.start);
  for (const h of hours) { let day = fmt(at(first.y, first.m, first.d, 12)); for (let i = 0; i < 33; i++, day = addDays(day, 1)) { const [y, m, d] = day.split('-').map(Number), t = at(y, m, d, Math.floor(h), Math.round((h % 1) * 60)); if (t >= mo.start && t <= mo.end && ok(t)) return day; } }
  return null;
}
/** Bhadra (Vishti karana), an unlucky half-day in which Raksha Bandhan is not tied. */
const bhadra = (ms: number) => { const k = Math.floor(elong(jdOf(ms)) / 6) + 1; return k >= 2 && k <= 57 && (k - 2) % 7 === 6; };
const nijaMonth = (months: Month[], name: number, year: number) => months.find(m => m.name === name && !m.adhika && ymd(m.end).y >= year && ymd(m.start).y <= year);
/** The day the sun enters a sign (0 = Aries, 9 = Capricorn). After sunset counts as the next day. */
function sankranti(year: number, sign: number): string {
  const target = sign * 30; let jd = jdOf(Date.UTC(year, sign === 9 ? 0 : 3, 14)); for (let i = 0; i < 12; i++) { const e = ((sidSun(jd) - target + 540) % 360) - 180; jd -= e / 0.9856; }
  const ms = msOf(jd), { y, m, d } = ymd(ms), sunset = at(y, m, d, 17, 45); return fmt(ms > sunset ? at(y, m, d + 1, 12) : at(y, m, d, 12));
}
/** 1 Shawwal: the day after Eid in Saudi Arabia is the usual day in India, so we use one day after the calendar's first day of Shawwal. */
function eidAlFitr(year: number): string {
  const cal = year > 2170 ? 'islamic-civil' : 'islamic-umalqura', f = new Intl.DateTimeFormat('en-u-ca-' + cal + '-nu-latn', { timeZone: 'UTC', month: 'numeric', day: 'numeric' });
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 86400000) { const p = f.formatToParts(t), m = Number(p.find(x => x.type === 'month')!.value), d = Number(p.find(x => x.type === 'day')!.value); if (m === 10 && d === 1) return fmt(t + 86400000 + 12 * 3600_000 - IST); }
  return `${year}-01-01`;
}

export type FestivalDate = { id: string; date: string; how: 'fixed' | 'calculated' | 'moon' };
/** Dates of all 16 festivals in a Gregorian year. Works for any year. */
export function festivalDates(year: number): FestivalDate[] {
  const months = lunarMonths(year), out: FestivalDate[] = [], add = (id: string, date: string | null | undefined, how: FestivalDate['how'] = 'calculated') => { if (date && ymd(Date.parse(date + 'T12:00:00Z') - IST + 12 * 3600_000 - 12 * 3600_000).y === year) out.push({ id, date, how }); };
  const f = (id: string, date: string) => add(id, `${year}-${date}`, 'fixed'); f('new_year', '01-01'); f('republic_day', '01-26'); f('independence_day', '08-15'); f('christmas', '12-25');
  add('makar_sankranti', sankranti(year, 9)); add('baisakhi', sankranti(year, 0)); add('eid', eidAlFitr(year), 'moon');
  const m = (n: number) => nijaMonth(months, n, year), pradosh = [18.5, 20.5, 22.5];
  const ashwin = m(ASHWIN), holiM = m(PHALGUNA), shravana = m(SHRAVANA), bhadrapada = m(BHADRAPADA);
  // Holi: the day after Holika Dahan, which is the evening of Phalguna full moon
  // (if Bhadra covers the evening of the full moon, the fire is lit the next evening)
  const dahan = holiM && (findDay(holiM, [18.5], t => tithiAt(t) === 15 && !bhadra(t)) ?? (() => { const d1 = findDay(holiM, pradosh, t => tithiAt(t) === 15); return d1 && addDays(d1, 1); })()); add('holi', dahan && addDays(dahan, 1));
  // Raksha Bandhan: Shravana full moon, in the afternoon
  add('raksha_bandhan', shravana && (findDay(shravana, [15], t => tithiAt(t) === 15 && !bhadra(t)) ?? findDay(shravana, [6], t => tithiAt(t) === 15 && !bhadra(t)) ?? findDay(shravana, [6, 11], t => tithiAt(t) === 15)));
  // Janmashtami: dark eighth of Shravana (the same month as Raksha Bandhan when months end at the new moon), just after midnight (the night belongs to the date on which it ends)
  add('janmashtami', shravana && findDay(shravana, [0.17, 6, 12, 18.5], t => tithiAt(t) === 23));
  // Ganesh Chaturthi: bright fourth of Bhadrapada, at midday
  add('ganesh_chaturthi', bhadrapada && findDay(bhadrapada, [12, 15], t => tithiAt(t) === 4));
  if (ashwin) {
    add('navratri', findDay(ashwin, [6, 12], t => tithiAt(t) === 1));                  // bright first of Ashwin
    add('durga_puja', findDay(ashwin, [6, 12], t => tithiAt(t) === 8));                // Maha Ashtami
    add('dussehra', findDay(ashwin, [15, 12, 6], t => tithiAt(t) === 10));             // bright tenth, in the afternoon
    add('diwali', findDay(ashwin, pradosh, t => tithiAt(t) === 30));                   // new moon at dusk
  }
  // Onam: the day the moon is in the Shravana star (Thiruvonam) while the sun is in Leo (Chingam). Midday first; the star is short, so morning and evening are tried too.
  onam: for (const h of [12, 6, 18]) for (let d = `${year}-07-20`; d < `${year}-11-20`; d = addDays(d, 1)) { const [y, mo, da] = d.split('-').map(Number), t = at(y, mo, da, h), sm = sidMoon(jdOf(t)); if (sm >= 280 && sm < 293.3333 && Math.floor(sidSun(jdOf(t)) / 30) === 4) { add('onam', d); break onam; } }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Festivals in the next `days` days, counting from `today` (YYYY-MM-DD, the business's own local day). Always uses the real calendar date. */
export function upcomingFestivals(today: string, days: number) {
  const y = Number(today.slice(0, 4)), end = addDays(today, days);
  return [...festivalDates(y), ...festivalDates(y + 1)].filter(f => f.date >= today && f.date <= end).map(f => ({ ...f, in_days: Math.round((Date.parse(f.date) - Date.parse(today)) / 86400000) }));
}
/** Today's date in a time zone, from the real clock. */
export function todayIn(tz: string, now = Date.now()): string { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); } catch { return fmt(now + 12 * 3600_000 - IST + IST); } }

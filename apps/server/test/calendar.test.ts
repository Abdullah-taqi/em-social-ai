// FCL-1: festival dates are worked out for any year, never from a fixed table of years.
import test from 'node:test'; import assert from 'node:assert/strict';
import { festivalDates, upcomingFestivals, todayIn } from '../src/calendar.ts'; import { FESTIVAL_IDS } from '../src/festivals.ts';
const day = (s: string) => Date.parse(s + 'T12:00:00Z') / 86400000, dates = (y: number) => Object.fromEntries(festivalDates(y).map(f => [f.id, f.date]));
const near = (got: string, want: string, tol: number, what: string) => assert.ok(Math.abs(day(got) - day(want)) <= tol, `${what}: got ${got}, published ${want}`);

test('fixed-date festivals keep their dates in any year', () => { for (const y of [2027, 2100, 3027]) { const d = dates(y); assert.deepEqual([d.new_year, d.republic_day, d.independence_day, d.christmas], [`${y}-01-01`, `${y}-01-26`, `${y}-08-15`, `${y}-12-25`]); } });
test('2027 dates match published panchang and government lists (moon festivals within one day, because places differ)', () => {
  // Sources (read 2 Jan 2027): astrosage.com, drikpanchang.com, calendarlabs.com, prokerala.com, officeholidays.com, Government of India 2027 holiday list
  const d = dates(2027), exact: Record<string, string> = { makar_sankranti: '2027-01-15', baisakhi: '2027-04-14', ganesh_chaturthi: '2027-09-04', onam: '2027-09-12', navratri: '2027-09-30', durga_puja: '2027-10-07', dussehra: '2027-10-09', diwali: '2027-10-29' };
  for (const [k, v] of Object.entries(exact)) assert.equal(d[k], v, k);
  near(d.holi, '2027-03-22', 1, 'holi'); near(d.eid, '2027-03-10', 1, 'eid'); near(d.raksha_bandhan, '2027-08-17', 1, 'raksha_bandhan'); near(d.janmashtami, '2027-08-25', 1, 'janmashtami');
});
test('2026 spot checks', () => { const d = dates(2026); assert.equal(d.diwali, '2026-11-08'); assert.equal(d.dussehra, '2026-10-20'); assert.equal(d.navratri, '2026-10-11'); assert.equal(d.ganesh_chaturthi, '2026-09-14'); assert.equal(d.onam, '2026-08-26'); near(d.holi, '2026-03-04', 1, 'holi'); near(d.eid, '2026-03-20', 1, 'eid'); near(d.janmashtami, '2026-09-04', 1, 'janmashtami'); near(d.raksha_bandhan, '2026-08-28', 1, 'raksha'); });
test('every year from 2025 to 2060, and far-future years, give all 16 festivals once, in the right season, and move sensibly from year to year', () => {
  const season: Record<string, [number, number]> = { holi: [2, 3], eid: [1, 12], makar_sankranti: [1, 1], baisakhi: [4, 4], raksha_bandhan: [7, 9], janmashtami: [8, 9], ganesh_chaturthi: [8, 9], onam: [8, 9], navratri: [9, 10], durga_puja: [9, 10], dussehra: [9, 10], diwali: [10, 11] };
  const years = [...Array.from({ length: 36 }, (_, i) => 2025 + i), 2100, 2500, 3027]; let prev: Record<string, string> | null = null, py = 0;
  for (const y of years) { const list = festivalDates(y); assert.equal(list.length, 16, `${y} has ${list.length}`); assert.deepEqual(list.map(f => f.id).sort(), [...FESTIVAL_IDS].sort(), String(y));
    for (const f of list) { assert.equal(Number(f.date.slice(0, 4)), y, f.id); const m = Number(f.date.slice(5, 7)), [a, b] = season[f.id] ?? [1, 12]; assert.ok(m >= a && m <= b, `${y} ${f.id} ${f.date} outside months ${a}-${b}`); }
    const cur = Object.fromEntries(list.map(f => [f.id, f.date])); if (prev && y === py + 1) for (const id of ['diwali', 'holi', 'dussehra', 'ganesh_chaturthi']) { const shift = Math.abs(day(cur[id]) - day(prev[id]) - 365); assert.ok(shift <= 31, `${id} ${py}->${y} moved by ${shift} days from the same day`); } prev = cur; py = y; }
  // Diwali is always on the new moon: two dates 19 years apart fall on the same moon phase (Metonic cycle), so they are within a day or two of each other
  near(dates(2027).diwali.replace('2027', '2046'), dates(2046).diwali, 3, 'Metonic cycle');
});
test('upcoming festivals count from the real date given, and cross into next year', () => {
  const u = upcomingFestivals('2027-12-20', 30); assert.deepEqual(u.map(f => f.id).slice(0, 2), ['christmas', 'new_year']); assert.ok(u.length <= 3); assert.equal(u[0].in_days, 5); assert.ok(u.every(f => f.date >= '2027-12-20' && f.date <= '2028-01-19'));
  assert.ok(upcomingFestivals('3027-10-01', 60).some(f => f.id === 'diwali'), 'works in the year 3027');
  assert.deepEqual(upcomingFestivals('2027-10-30', 1), [], 'a festival that has passed is not listed');
  assert.equal(upcomingFestivals('2027-10-29', 0)[0].id, 'diwali');
  assert.equal(todayIn('Asia/Kolkata', Date.UTC(2027, 0, 2, 20, 0)), '2027-01-03', 'Indian time is ahead of UTC'); assert.equal(todayIn('Not/AZone', Date.UTC(2027, 0, 2, 12, 0)).length, 10);
  assert.equal(todayIn('Asia/Kolkata').slice(0, 2), String(new Date().getUTCFullYear()).slice(0, 2), 'uses the real clock');
});

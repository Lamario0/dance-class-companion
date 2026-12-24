import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../vagaro-helper/match.js';
import { helperDay } from '../services/vagaroHelper';

const { compare, parseWhen, today, parseSlot, classesAt } = (globalThis as any).VagaroMatch;
const P = (key: string, name: string) => ({ key, name });
const names = (l: any[]) => l.map(x => x.name);

test('exact names (case, accents, spacing) are missed check-ins; the rest are split out', () => {
  const r = compare(['Zoë  Park', 'Ann Lee'], [P('1', 'zoe park'), P('2', 'Raj Rao')]);
  assert.deepEqual(names(r.missed), ['Zoë  Park']);
  assert.deepEqual(names(r.noScan), ['Ann Lee']);
  assert.deepEqual(names(r.notListed), ['Raj Rao']);
});
test('a near match is asked about, never assumed', () => {
  const r = compare(['Sara Otoole'], [P('1', 'Sara O')]);
  assert.equal(r.missed.length, 0);
  assert.equal(r.unsure[0].maybe[0].key, '1');
  assert.equal(r.notListed.length, 0);
});
test('a saved match is used, and is not re-asked when that person did not scan', () => {
  const a = { 'sara otoole': '1' };
  assert.equal(compare(['Sara Otoole'], [P('1', 'SwingSara')], a).missed[0].person.key, '1');
  const absent = compare(['Sara Otoole'], [P('9', 'Sara O')], a);
  assert.equal(absent.missed.length, 0);
  assert.equal(absent.unsure.length, 0);
});
test('duplicate names on either side are never auto-matched', () => {
  assert.equal(compare(['Ann Lee', 'Ann Lee'], [P('1', 'Ann Lee')]).missed.length, 0);
  assert.equal(compare(['Ann Lee'], [P('1', 'Ann Lee'), P('2', 'Ann Lee')]).missed.length, 0);
});
test('one scan can not check in two students', () => {
  assert.equal(compare(['Sara Otoole', 'Sara O'], [P('1', 'Sara O')], { 'sara otoole': '1' }).missed.length, 1);
});
test("reads Vagaro's date line", () => {
  assert.deepEqual(parseWhen('Tue, Nov 17, 2026 - 6:00 PM'), { date: '2026-11-17', weekday: 'Tue', time: '6:00 PM' });
  assert.equal(parseWhen('soon'), null);
});
test('reads the day and start time from class labels', () => {
  const at = (l: string) => { const p = parseSlot(l); return p && `${p.weekday} ${p.start / 60}`; };
  for (const [label, want] of [
    ['Tues 7:00pm', 'tue 19'], ['Tues 8pm', 'tue 20'], ['Tues 7-9:00pm', 'tue 19'], ['Tues 7-8:00pm', 'tue 19'],
    ['Tues (12/01) 9:00pm', 'tue 21'], ['Tuesday 6:30 PM', 'tue 18.5'], ['Thurs 11-1pm', 'thu 11'], ['Sat 11am-1pm', 'sat 11'],
    ['Wednesdays 12pm', 'wed 12'], ['Tue 7 p.m.', 'tue 19'], ['Tues (12/01)', null], ['7:00pm', null], ['Tues 7:00', null],
  ] as const) assert.equal(at(label), want, label);
});
test('today is the studio date, not UTC', () => {
  assert.equal(today(new Date('2026-12-25T03:00:00Z')), '2026-12-24');
  assert.equal(today(new Date('2026-12-25T06:00:00Z')), '2026-12-25');
});
test('class: matched by day and start time, whatever it is called', () => {
  const c = (slotId: string, label: string, title: string) => ({ slotId, label, title });
  const ids = (l: any[], weekday: string, time: string, title = 'West Coast Swing') => classesAt(l, { title, weekday, time }).map((x: any) => x.slotId);
  const list = [c('a', 'Tues 6:00pm', 'ADV Concepts 6'), c('b', 'Tues 7-9:00pm', 'Trick Shots'), c('w', 'Wed 6:00pm', 'Whips')];
  assert.deepEqual(ids(list, 'Tue', '6:00 PM'), ['a']);
  assert.deepEqual(ids(list, 'Tue', '7:00 PM'), ['b']);
  assert.deepEqual(ids(list, 'Tue', '8:00 PM'), []);
  assert.deepEqual(ids(list, 'Tue', '6:00 AM'), []);
  const fixed = { ...c('f', 'Tues (12/01)', 'Spins'), labelNow: 'Tues 8pm' };
  assert.deepEqual(ids([...list, fixed], 'Tue', '8:00 PM'), ['f']);
  const two = [...list, c('d', 'Tues 6pm', 'Basics')];
  assert.deepEqual(ids(two, 'Tue', '6:00 PM'), ['a', 'd']);
  assert.deepEqual(ids(two, 'Tue', '6:00 PM', 'Basics'), ['d']);
});
test('the app sends names and ids only', () => {
  const d = helperDay('2026-11-17', [{ id: 's', label: 'L', title: 'T', people: [{ id: 'x', uid: 'u1', email: 'a@b.c' } as any, { id: 'y', guestId: 'g1' }] }], p => (p.uid ? 'Ann' : 'Bo'));
  assert.deepEqual(d.classes[0].people, [{ key: 'u1', name: 'Ann' }, { key: 'g_g1', name: 'Bo' }]);
});

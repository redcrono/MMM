// Run with Node 22.18+ using node scripts/verify-tax.mjs.
import assert from 'node:assert/strict';
import { housingTax, pensionCredit, comparePension, needsYouthCheck, isaTax, contributionRoom } from '../src/lib/tax.ts';

const eok = 100_000_000;
assert.deepEqual(housingTax(16 * eok, 'joint', 80), [
  { base: 228_000_000, beforeCredits: 1_140_000 },
  { base: 0, beforeCredits: 0 },
]);
assert.equal(housingTax(16 * eok, 'single')[0].beforeCredits, 1_200_000);
assert.equal(housingTax(12 * eok, 'single')[0].base, 0);
assert.equal(housingTax(9 * eok, 'general')[0].base, 0);
assert.equal(housingTax(18 * eok, 'joint').every(o => o.base === 0), true);

// Check the marginal calculation against the NTS progressive deduction table.
for (const [price, rate, offset, highRate, highOffset] of [
  [14, 5, 0, 5, 0], [19, 7, 60, 7, 60], [29, 10, 240, 10, 240],
  [30, 13, 600, 20, 1440], [55, 15, 1100, 30, 3940],
  [100, 20, 3600, 40, 8940], [170, 27, 10180, 50, 18340],
]) {
  const base = (price - 9) * 60_000_000;
  assert.equal(housingTax(price * eok, 'general')[0].beforeCredits, base * rate / 1000 - offset * 10000);
  assert.equal(housingTax(price * eok, 'three')[0].beforeCredits, base * highRate / 1000 - highOffset * 10000);
}

assert.equal(pensionCredit(0, 6_000_000, 3_000_000), 0);
assert.equal(pensionCredit(55_000_000, 9_000_000, 0), 990_000);
assert.equal(pensionCredit(55_000_000, 6_000_000, 3_000_000), 1_485_000);
assert.equal(pensionCredit(55_000_001, 0, 10_000_000), 1_188_000);
// Inputs in KRW 10,000 units, expected incremental savings in won.
const cases = [
  [2027, 5000, 540, 240, 120, false, [99000, 198000, 198000]],
  [2027, 5500, 540, 240, 120, null, [99000, 198000, 198000]],
  [2027, 5501, 540, 240, 120, null, 'pending'],
  [2027, 5501, 540, 240, 120, false, [79200, 158400, 158400]],
  [2027, 5501, 540, 240, 120, true, 'youth'],
  [2026, 5501, 540, 240, 120, true, [79200, 158400, 158400]],
  [2027, 5000, 600, 300, 120, false, [0, 0, 0]],
  [2027, 5000, 700, 0, 300, false, [0, 495000, 495000]],
  [2027, 5000, 0, 0, 900, false, [990000, 1485000, 1485000]],
  [2027, 5000, 100, 0, 120, false, [198000, 198000, 198000]],
  [2027, 5000, 590, 0, 100, false, [16500, 165000, 165000]],
];
for (const [year, salary, savings, irp, extra, youth, expected] of cases) {
  const result = comparePension({
    year, youth, salary: salary * 10000, savings: savings * 10000, irp: irp * 10000, extra: extra * 10000,
  });
  assert.equal(needsYouthCheck(year, salary * 10000), year === 2027 && salary > 5500);
  if (Array.isArray(expected)) {
    assert.equal(result.status, 'ready');
    assert.deepEqual(result.rows.map(row => row.reduction), expected);
    const fill = Math.min(extra, Math.max(0, 600 - savings));
    assert.deepEqual(result.rows.map(row => row.toSavings / 10000), [extra, fill, 0]);
    assert.deepEqual(result.rows.map(row => row.toIrp / 10000), [0, extra - fill, extra]);
  } else {
    assert.deepEqual(result, { status: expected });
  }
  console.log(year, salary, savings, irp, extra, youth, expected);
}
const base = { year: 2027, salary: 50000000, savings: 0, irp: 0, extra: 1200000, youth: false };
for (const salary of [NaN, 0]) {
  assert.deepEqual(comparePension({ ...base, salary }), { status: 'invalid' });
}
assert.deepEqual(comparePension({ ...base, extra: 0 }), { status: 'none' });

assert.equal(isaTax(2_000_000, false), 0);
assert.equal(isaTax(3_200_000, false), 118_800);
assert.equal(isaTax(4_000_000, true), 0);
assert.equal(isaTax(5_000_000, true), 99_000);
assert.equal(contributionRoom('isa', 2, 15_000_000, 0), 25_000_000);
assert.equal(contributionRoom('preferential', 6, 100_000_000, 0), 0);
assert.equal(contributionRoom('pension', 3, 30_000_000, 12_000_000), 6_000_000);
console.log('Housing, pension and ISA checks passed.');

// Run with Node 22.18+ using node scripts/verify-tax.mjs.
import assert from 'node:assert/strict';
import { housingTax, pensionCredit, isaTax, contributionRoom } from '../src/lib/tax.ts';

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

assert.equal(pensionCredit(55_000_000, 9_000_000, 0), 990_000);
assert.equal(pensionCredit(55_000_000, 6_000_000, 3_000_000), 1_485_000);
assert.equal(pensionCredit(55_000_001, 0, 10_000_000), 1_188_000);
assert.equal(isaTax(2_000_000, false), 0);
assert.equal(isaTax(3_200_000, false), 118_800);
assert.equal(isaTax(4_000_000, true), 0);
assert.equal(isaTax(5_000_000, true), 99_000);
assert.equal(contributionRoom('isa', 2, 15_000_000, 0), 25_000_000);
assert.equal(contributionRoom('preferential', 6, 100_000_000, 0), 0);
assert.equal(contributionRoom('pension', 3, 30_000_000, 12_000_000), 6_000_000);
console.log('Housing, pension and ISA checks passed.');

import test from 'node:test';
import assert from 'node:assert/strict';
import { annuity } from '../src/models/freightEconomy.ts';
import { chainPilot, evaluateChain, initialChain } from '../src/models/freightChain.ts';

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 0.01, `${value} != ${expected}`);
}

test('Pilot reproduces the comparison against a new cable station and the hourly sensitivity', () => {
  assert.equal(chainPilot.annualKWh, 1_320_000);
  assert.equal(chainPilot.operatorCapex, 16_500_000);
  const base = evaluateChain(initialChain);
  assert.equal(base.developerNPV, 0);
  close(base.operatorNPV, 2_188_112.67);
  close(base.carrierNPV, 2_526_394.35);
  close(base.totalNPV, 4_714_507.02);
  const high = evaluateChain({ ...initialChain, marginPerHour: 1000 });
  assert.equal(high.extraMargin, 11_000_000);
  close(high.totalNPV, 42_005_979.00);
});

test('Royalties and the license transfer NPV only between operator and developer', () => {
  const prior = evaluateChain(initialChain);
  const licence = 500_000;
  const royalty = 0.1;
  const shifted = evaluateChain({ ...initialChain, licence, royalty });
  const shiftedNPV = licence + royalty * chainPilot.annualKWh * annuity;
  close(shifted.developerNPV, shiftedNPV);
  close(shifted.operatorNPV, prior.operatorNPV - shiftedNPV);
  close(shifted.carrierNPV, prior.carrierNPV);
  close(shifted.totalNPV, prior.totalNPV);

  const actualCost = evaluateChain({ ...initialChain, licence, royalty, developerInvestment: 200_000, developerAnnual: 50_000 });
  close(actualCost.totalNPV, shifted.totalNPV - 200_000 - 50_000 * annuity);

  const supplier = evaluateChain({ ...initialChain, equipmentSales: 3_000_000, equipmentMarginPercent: 10 });
  close(supplier.equipmentMargin, 300_000);
  assert.equal(supplier.schedule.length, 11);
  close(supplier.schedule[0].developer, 300_000);
  close(supplier.schedule[0].operator, -16_500_000);
  close(supplier.schedule[0].carrier, 11_240_000);
  close(supplier.schedule[1].developer, 0);
  close(supplier.schedule[1].operator, supplier.operatorCash / 1.12);
  close(supplier.schedule[10].carrier, supplier.carrierCash / 1.12 ** 10);
  close(supplier.operatorNPV, prior.operatorNPV);
  close(supplier.carrierNPV, prior.carrierNPV);
  close(supplier.developerNPV, 300_000);
  close(supplier.totalNPV, prior.totalNPV + 300_000);
  close(evaluateChain({ ...initialChain, equipmentMarginPercent: 10 }).equipmentMargin, 1_330_000);
  close(evaluateChain({ ...initialChain, equipmentSales: 0, equipmentMarginPercent: 10 }).developerNPV, 0);
});

test('An existing station offers no avoided investment and unpaid time carries no margin', () => {
  const base = evaluateChain(initialChain);
  const existing = evaluateChain({ ...initialChain, alternative: 'existing' });
  assert.equal(existing.wiredCapex, 0);
  close(existing.carrierNPV, base.carrierNPV - initialChain.wiredCapex);
  const publicStation = evaluateChain({ ...initialChain, alternative: 'public', productivePercent: 0 });
  assert.equal(publicStation.comparisonAnnual, 26_400_000);
  assert.equal(publicStation.extraMargin, 0);
  assert.equal(publicStation.loadedHours, 0);
});

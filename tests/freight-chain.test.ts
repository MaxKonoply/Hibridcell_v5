import test from 'node:test';
import assert from 'node:assert/strict';
import { annuity } from '../src/models/freightEconomy.ts';
import { chainPilotInput, chainSite, discountCashFlows, evaluateChain, pilotScenarios, pilotTerms } from '../src/models/freightChain.ts';

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 0.01, `${value} != ${expected}`);
}

test('Target pilot tracks all three NPVs and splits the installed receivers evenly', () => {
  const result = evaluateChain();
  const { costs } = chainSite(chainPilotInput);
  close(result.annualKWh, 1_320_000);
  assert.equal(result.trucks, 20);
  assert.equal(result.operatorReceivers, 3_000_000);
  assert.equal(result.carrierReceivers, 3_000_000);
  assert.equal(result.receiverEquipment + result.receiverInstallation, 6_000_000);
  assert.equal(result.partnerWorks + result.moduleSales, costs.placesBudget + 500_000);
  assert.equal(result.operatorCapex, 20_000_000);
  assert.equal(result.equipmentSales, result.moduleSales + result.receiverEquipment);
  assert.equal(result.equipmentMargin, 434_805);
  close(result.developerNPV, 4_928_077.09);
  close(result.operatorNPV, 5_040_018.51);
  close(result.carrierNPV, 7_507_492.14);
  close(result.totalNPV, 17_475_587.75);
});

test('Reference time changes only the carrier and a higher partner quote changes only the operator', () => {
  const target = evaluateChain();
  const reference = evaluateChain('new', undefined, pilotScenarios.reference);
  const high = evaluateChain('new', undefined, pilotScenarios.higherInstallationQuote);
  close(target.loadedHours, 7150);
  close(reference.loadedHours, 6330.5);
  close(reference.carrierNPV, 2_877_134.37);
  close(reference.operatorNPV, target.operatorNPV);
  close(reference.developerNPV, target.developerNPV);
  close(high.operatorNPV, target.operatorNPV - 2_500_000);
  close(high.carrierNPV, target.carrierNPV);
  close(high.developerNPV, target.developerNPV);
});

test('An existing station offers no avoided investment or maintenance', () => {
  const existing = evaluateChain('existing');
  assert.equal(existing.wiredCapex, 0);
  assert.equal(existing.wiredMaintenance, 0);
  assert.equal(existing.carrier[0].cash, -3_000_000);
  close(existing.carrierNPV, -10_275_108.22);
  assert.ok(existing.carrierMaximumRate! < existing.operatorMinimumRate!);
});

test('Year zero includes launch payroll, and each year includes only recurring support', () => {
  const result = evaluateChain();
  const tenYears = (1 - 1 / 1.12 ** 10) / 0.12;
  assert.equal(result.launchPayroll, 2_400_000);
  assert.equal(result.developer[0].cash, -1_965_195);
  assert.equal(result.developer.length, 11);
  close(result.royalties, 1_320_000);
  close(result.developer[10].cash, 1_220_000);
  close(result.developerNPV, -1_965_195 + 1_220_000 * tenYears);
  close(result.operatorNPV, -20_000_000 + result.operatorCash * tenYears);
  close(result.carrierNPV, 12_240_000 + result.carrierCash * tenYears);
  close(result.operator[1].presentValue, result.operatorCash / 1.12);
  close(result.operator[10].presentValue, result.operatorCash / 1.12 ** 10);
  close(discountCashFlows([-100, 54, 80], 0.12)[2].cumulative, -100 + 54 / 1.12 + 80 / 1.12 ** 2);
});

test('Changing the terminal flow updates the park and NPV, including zero energy', () => {
  const small = evaluateChain('new', chainSite({ ...chainPilotInput, visits: 50 }));
  const idle = evaluateChain('new', chainSite({ ...chainPilotInput, visits: 0 }));
  const noGrid = evaluateChain('new', chainSite({ ...chainPilotInput, manualGrid: 0 }));
  assert.equal(small.trucks, 10);
  close(small.annualKWh, 660_000);
  close(small.loadedHours, 3575);
  assert.equal(idle.wiredCapex, 0);
  assert.equal(idle.operatorReceivers + idle.carrierReceivers + idle.partnerPremium, 0);
  close(idle.totalNPV, -2_400_000 - 100_000 * annuity);
  assert.equal(noGrid.loadedHours, 0);
  assert.equal(noGrid.carrierNPV, 0);
  assert.equal(noGrid.carrierMaximumRate, null);
});

test('Break-even prices reconcile with each participant’s NPV', () => {
  const result = evaluateChain();
  close(result.operatorNPV, (pilotTerms.hybridRate - result.operatorMinimumRate!) * result.annualKWh * annuity);
  close(result.carrierNPV, (result.carrierMaximumRate! - pilotTerms.hybridRate) * result.annualKWh * annuity);
});

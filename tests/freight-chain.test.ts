import test from 'node:test';
import assert from 'node:assert/strict';
import { annuity } from '../src/models/freightEconomy.ts';
import { chainPilotInput, chainSite, discountCashFlows, evaluateChain, pilotScenarios, pilotTerms } from '../src/models/freightChain.ts';

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 0.01, `${value} != ${expected}`);
}

test('Target pilot tracks all three NPVs and splits the installed receivers evenly', () => {
  const result = evaluateChain();
  const { costs, config } = chainSite(chainPilotInput);
  assert.equal(chainPilotInput.manualGrid, null);
  assert.equal(config.availableKW, 600);
  close(result.annualKWh, 1_972_080);
  close(result.annualRouteKWh, 1_856_408.4);
  assert.equal(result.trucks, 20);
  assert.equal(result.operatorReceivers, 3_000_000);
  assert.equal(result.carrierReceivers, 3_000_000);
  assert.equal(result.receiverEquipment + result.receiverInstallation, 6_000_000);
  assert.equal(result.partnerWorks + result.moduleSales, costs.placesBudget + 500_000);
  assert.equal(result.operatorCapex, 20_800_000);
  assert.equal(result.equipmentSales, result.moduleSales + result.receiverEquipment);
  assert.equal(result.equipmentMargin, 434_805);
  close(result.developerNPV, 8_612_474.53);
  close(result.operatorNPV, 4_636_377.44);
  close(result.carrierNPV, 20_014_078.08);
  close(result.totalNPV, 33_262_930.05);
});

test('Automatic power grows with visits and includes the cost of expanding the connection', () => {
  const pilot = chainSite(chainPilotInput);
  const larger = chainSite({ ...chainPilotInput, visits: 150 });
  assert.equal(chainSite({ ...chainPilotInput, visits: 50 }).config.availableKW, 300);
  assert.equal(larger.config.availableKW, 900);
  close(larger.service.energy, pilot.service.energy);
  close(larger.service.terminalEnergyKWh, pilot.service.terminalEnergyKWh * 1.5);
  assert.equal(larger.costs.blocks, pilot.costs.blocks + 1);
  assert.equal(larger.costs.connection, pilot.costs.connection + 2_000_000);
  assert.ok(evaluateChain('new', larger).operatorNPV > evaluateChain().operatorNPV);
  assert.equal(chainSite({ ...chainPilotInput, manualGrid: 750 }).config.availableKW, 750);
  assert.equal(chainSite({ ...chainPilotInput, visits: 150, manualGrid: 600 }).config.availableKW, 600);
});

test('All four pilot cases have positive NPVs, with a higher quote charged only to the operator', () => {
  for (const alternative of ['new', 'existing'] as const) {
    const base = evaluateChain(alternative);
    const high = evaluateChain(alternative, undefined, pilotScenarios.higherInstallationQuote);
    for (const result of [base, high]) {
      assert.ok(result.developerNPV > 0 && result.operatorNPV > 0 && result.carrierNPV > 0);
    }
    close(high.operatorNPV, base.operatorNPV - 2_500_000);
    close(high.carrierNPV, base.carrierNPV);
    close(high.developerNPV, base.developerNPV);
  }
});

test('An existing station offers no avoided investment or maintenance', () => {
  const existing = evaluateChain('existing');
  assert.equal(existing.wiredCapex, 0);
  assert.equal(existing.wiredMaintenance, 0);
  assert.equal(existing.carrier[0].cash, -3_000_000);
  close(existing.carrierNPV, 2_231_477.72);
});

test('Year zero includes launch payroll, and each year includes only recurring support', () => {
  const result = evaluateChain();
  const tenYears = (1 - 1 / 1.12 ** 10) / 0.12;
  assert.equal(result.launchPayroll, 2_400_000);
  assert.equal(result.developer[0].cash, -1_965_195);
  assert.equal(result.developer.length, 11);
  close(result.royalties, 1_972_080);
  close(result.developer[10].cash, 1_872_080);
  close(result.developerNPV, -1_965_195 + 1_872_080 * tenYears);
  close(result.operatorNPV, -20_800_000 + result.operatorCash * tenYears);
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
  close(small.annualKWh, 969_606);
  assert.equal(idle.wiredCapex, 0);
  assert.equal(idle.operatorReceivers + idle.carrierReceivers + idle.partnerPremium, 0);
  close(idle.totalNPV, -2_400_000 - 100_000 * annuity);
  assert.equal(noGrid.loadedHours, 0);
  assert.equal(noGrid.carrierNPV, 0);
  assert.equal(noGrid.carrierMaximumRate, null);
});

test('Break-even prices and productive time reconcile and surplus contributes no route savings', () => {
  const result = evaluateChain('existing');
  close(result.operatorNPV, (pilotTerms.hybridRate - result.operatorMinimumRate!) * result.annualKWh * annuity);
  close(result.carrierNPV, (result.carrierMaximumRate! - pilotTerms.hybridRate) * result.annualKWh * annuity);
  close(result.carrierNPV, (result.productiveMinutes - result.minimumProductiveMinutes!) * 550_000 * annuity);
  close(result.wiredEnergy, result.annualRouteKWh / 0.95 * pilotTerms.gridRate);
  assert.ok(result.annualRouteKWh < result.annualKWh);
});

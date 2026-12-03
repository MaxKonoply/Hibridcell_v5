import test from 'node:test';
import assert from 'node:assert/strict';
import { annuity, operatingDefaults } from '../src/models/freightEconomy.ts';
import { budgetDefaults, commercialDefaults, chainPilotInput, chainSite, discountCashFlows, evaluateChain, pilotTerms } from '../src/models/freightChain.ts';

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 0.01, `${value} != ${expected}`);
}

test('Target pilot tracks all three NPVs and splits the installed receivers evenly', () => {
  const result = evaluateChain();
  const { costs, config } = chainSite(chainPilotInput);
  assert.equal(chainPilotInput.manualGrid, null);
  assert.equal(chainPilotInput.wait, 5);
  assert.equal(config.availableKW, 600);
  const { service } = chainSite(chainPilotInput);
  assert.deepEqual(service.groups.map(group => group.share), [0.30, 0.35, 0.35]);
  close(service.energyPerChargingVisit, 82.08);
  close(service.energy, 57.456);
  close(result.annualKWh, 1_896_048);
  close(result.annualRouteKWh, 1_744_974);
  assert.equal(result.trucks, 20);
  assert.equal(costs.cabinets, 3_600_000);
  assert.equal(costs.inverters, 2_400_000);
  assert.equal(costs.connection, 1_000_000);
  assert.equal(result.operatorReceivers, 2_600_000);
  assert.equal(result.carrierReceivers, 2_600_000);
  assert.equal(result.receiverEquipment + result.receiverInstallation, 5_200_000);
  assert.equal(result.partnerWorks + result.moduleSales, costs.placesBudget + 500_000);
  assert.equal(result.operatorCapex, 17_400_000);
  assert.equal(result.equipmentSales, result.moduleSales + result.receiverEquipment);
  assert.equal(result.equipmentMargin, 392_805);
  close(result.developerNPV, 8_140_876.77);
  close(result.operatorNPV, 9_450_022.56);
  close(result.carrierNPV, 24_223_109.76);
  close(result.totalNPV, 41_814_009.09);
});

test('Automatic power adds a 300 kW block as soon as it exceeds installed capacity', () => {
  for (const [threshold, blocks] of [[51, 2], [101, 3], [151, 4], [201, 5], [251, 6], [301, 7]]) {
    const below = chainSite({ ...chainPilotInput, visits: threshold - 1 });
    const at = chainSite({ ...chainPilotInput, visits: threshold });
    assert.equal(below.costs.blocks, blocks - 1);
    assert.equal(at.costs.blocks, blocks);
    assert.equal(at.config.availableKW, threshold * 6);
  }
  assert.equal(chainSite({ ...chainPilotInput, visits: 103 }).config.availableKW, 750);
  assert.equal(chainSite({ ...chainPilotInput, visits: 50 }).config.availableKW, 300);
  assert.equal(chainSite({ ...chainPilotInput, visits: 150, manualGrid: 600 }).config.availableKW, 600);
  assert.equal(chainSite({ ...chainPilotInput, visits: 103, manualGrid: 750 }).config.availableKW, 750);
  const longerDwell = chainSite({ ...chainPilotInput, dock: 45 });
  assert.equal(longerDwell.config.scaledGridKW, 600);
  assert.equal(longerDwell.config.availableKW, 750);
  assert.equal(longerDwell.costs.blocks, 3);
  assert.equal(chainSite({ visits: 320, wait: 120, dock: 120, manualGrid: null }).config.availableKW, 6000);
});

test('Installation surcharge has a floor and rises only with additional modules', () => {
  const small = evaluateChain('new', chainSite({ ...chainPilotInput, visits: 50 }));
  const base = evaluateChain();
  const larger = evaluateChain('existing', chainSite({ ...chainPilotInput, visits: 120 }));
  const largerAgain = evaluateChain('existing', chainSite({ ...chainPilotInput, visits: 150 }));
  assert.equal(small.partnerPremium, 500_000);
  assert.equal(base.partnerPremium, 500_000);
  assert.equal(larger.partnerPremium, 575_000);
  assert.equal(largerAgain.partnerPremium, 800_000);
  close(larger.developerNPV, 10_481_974.11);
  close(larger.operatorNPV, 10_711_819.95);
  close(larger.carrierNPV, 10_007_286.40);
});

test('An existing station offers no avoided investment or maintenance', () => {
  const existing = evaluateChain('existing');
  assert.equal(existing.wiredCapex, 0);
  assert.equal(existing.wiredMaintenance, 0);
  assert.equal(existing.carrier[0].cash, -2_600_000);
  close(existing.carrierNPV, 8_940_509.40);
});

test('Year zero includes launch payroll, and each year includes only recurring support', () => {
  const result = evaluateChain();
  const tenYears = (1 - 1 / 1.12 ** 10) / 0.12;
  assert.equal(result.launchPayroll, 2_400_000);
  assert.equal(result.developer[0].cash, -2_007_195);
  assert.equal(result.developer.length, 11);
  close(result.royalties, 1_896_048);
  close(result.developer[10].cash, 1_796_048);
  close(result.developerNPV, -2_007_195 + 1_796_048 * tenYears);
  close(result.operatorNPV, -17_400_000 + result.operatorCash * tenYears);
  close(result.carrierNPV, 10_140_000 + result.carrierCash * tenYears);
  close(result.operator[1].presentValue, result.operatorCash / 1.12);
  close(result.operator[10].presentValue, result.operatorCash / 1.12 ** 10);
  close(discountCashFlows([-100, 54, 80], 0.12)[2].cumulative, -100 + 54 / 1.12 + 80 / 1.12 ** 2);
});

test('Changing the terminal flow updates the park and NPV, including zero energy', () => {
  const small = evaluateChain('new', chainSite({ ...chainPilotInput, visits: 50 }));
  const idle = evaluateChain('new', chainSite({ ...chainPilotInput, visits: 0 }));
  const noGrid = evaluateChain('new', chainSite({ ...chainPilotInput, manualGrid: 0 }));
  assert.equal(small.trucks, 10);
  close(small.annualKWh, 933_979.2);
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
  close(result.wiredEnergy, result.annualRouteKWh / 0.95 * 9.50);
  close(result.operatorEnergy, result.annualKWh / 0.84 * 8.50);
  assert.ok(result.annualRouteKWh < result.annualKWh);
});


test('Editable prices, budgets and discount switch update the same cash flows', () => {
  const baseline = evaluateChain();
  const higherFare = evaluateChain('new', undefined, { ...commercialDefaults, hybridRate: commercialDefaults.hybridRate + 0.5 });
  const shiftedNPV = baseline.annualKWh * 0.5 * annuity;
  close(higherFare.operatorNPV, baseline.operatorNPV + shiftedNPV);
  close(higherFare.carrierNPV, baseline.carrierNPV - shiftedNPV);
  close(higherFare.developerNPV, baseline.developerNPV);

  const revisedBudget = { ...budgetDefaults, modulePrice: budgetDefaults.modulePrice + 100_000 };
  const site = chainSite(chainPilotInput, operatingDefaults, revisedBudget);
  const largerInvestment = evaluateChain('new', site);
  close(largerInvestment.operatorCapex, baseline.operatorCapex + site.costs.places * 100_000);
  close(largerInvestment.developerNPV, baseline.developerNPV + site.costs.places * 7_000);

  const short = evaluateChain('new', site, { ...commercialDefaults, discount: 0, years: 5, marginPerHour: 0 });
  assert.equal(short.operator.length, 6);
  close(short.operatorNPV, short.operator[0].cash + short.operatorCash * 5);
  assert.equal(short.minimumProductiveMinutes, null);
});

test('Charging assumptions feed both the energy model and the financial forecast', () => {
  const baseline = evaluateChain();
  const settings = { ...operatingDefaults, workDays: 220, moduleKW: 120, wirelessEfficiency: 0.9, highShare: 60, mediumShare: 20, lowShare: 20 };
  const site = chainSite(chainPilotInput, settings);
  const result = evaluateChain('new', site);
  assert.notEqual(site.service.energy, baseline.annualKWh / (330 * site.service.served));
  assert.ok(site.service.groups[0].share > 0.5);
  close(result.annualKWh, site.service.energy * site.service.served * 220);
  close(result.operatorEnergy, result.annualKWh / 0.9 * 8.5);
});


test('The wired alternative sizes chargers for the assigned fleet and charges every installed wireless block', () => {
  const pilot = evaluateChain();
  assert.equal(pilot.wiredStations, 3);
  assert.equal(pilot.energyPerWiredStation, 2565);
  close(pilot.wiredBuildCost, 12_740_000);
  assert.equal(pilot.wiredMaintenanceAnnual, 450_000);

  const larger = chainSite({ ...chainPilotInput, visits: 150 });
  const result = evaluateChain('new', larger);
  assert.equal(result.trucks, 30);
  assert.equal(result.wiredStations, 5);
  close(result.wiredCapex, 19_233_333.33);
  assert.equal(result.wiredMaintenance, 750_000);
  const existing = evaluateChain('existing', larger);
  assert.equal(existing.wiredBuildCost, result.wiredBuildCost);
  assert.equal(existing.wiredCapex + existing.wiredMaintenance, 0);

  const partialUse = chainSite({ ...chainPilotInput, manualGrid: 750 });
  assert.equal(partialUse.costs.blocks, 3);
  assert.equal(partialUse.costs.connection, 1_500_000);
});

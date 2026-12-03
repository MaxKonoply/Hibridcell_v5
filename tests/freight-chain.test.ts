import test from 'node:test';
import assert from 'node:assert/strict';
import { annuity } from '../src/models/freightEconomy.ts';
import { chainPilotInput, chainSite, discountCashFlows, evaluateChain, initialChain } from '../src/models/freightChain.ts';

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 0.01, `${value} != ${expected}`);
}

test('Pilot reproduces the comparison against a new cable station and the hourly sensitivity', () => {
  const base = evaluateChain(initialChain);
  close(base.annualKWh, 1_320_000);
  assert.equal(chainSite(chainPilotInput).costs.capex, 16_500_000);
  close(base.equipmentMargin, 931_000);
  close(base.royalties, 1_320_000);
  close(base.developerCash, 1_220_000);
  close(base.chargingRevenue, 21_120_000);
  close(base.operatorEnergy, 1_320_000 / 0.83 * 8.89);
  close(base.developerNPV, 7_824_272.09);
  close(base.operatorNPV, 10_404_592.11);
  close(base.carrierNPV, 26_396_277.20);
  close(base.totalNPV, 44_625_141.41);
  const low = evaluateChain({ ...initialChain, marginPerHour: 400 });
  close(low.extraMargin, 4_400_000);
  close(low.totalNPV, 7_333_669.42);
});

test('Equipment margin changes the initial flow and allocated payroll changes each developer year', () => {
  const base = evaluateChain(initialChain);
  const result = evaluateChain({
    ...initialChain, equipmentMarginPercent: 9, developmentPayrollMonthly: 180_000,
    otherPayrollMonthly: 70_000, payrollSharePercent: 40,
  });
  close(result.companyPayrollMonthly, 250_000);
  close(result.projectPayrollAnnual, 1_200_000);
  close(result.developer[0].cash - base.developer[0].cash, 266_000);
  close(result.developer[10].cash, 20_000);
  close(result.developerNPV, base.developerNPV + 266_000 - 1_200_000 * annuity);
  close(result.operatorNPV, base.operatorNPV);
  close(result.carrierNPV, base.carrierNPV);
  close(evaluateChain({ ...initialChain, developmentPayrollMonthly: base.developerPayrollLimitMonthly }).developerNPV, 0);
});

test('Royalties and the license transfer NPV only between operator and developer', () => {
  const prior = evaluateChain(initialChain);
  const licence = 500_000;
  const royalty = initialChain.royalty + 0.1;
  const shifted = evaluateChain({ ...initialChain, licence, royalty });
  const shiftedNPV = licence + (royalty - initialChain.royalty) * prior.annualKWh * annuity;
  close(shifted.developerNPV, prior.developerNPV + shiftedNPV);
  close(shifted.operatorNPV, prior.operatorNPV - shiftedNPV);
  close(shifted.carrierNPV, prior.carrierNPV);
  close(shifted.totalNPV, prior.totalNPV);

  const actualCost = evaluateChain({ ...initialChain, licence, royalty, developerInvestment: 200_000, developerAnnual: 150_000 });
  close(actualCost.totalNPV, shifted.totalNPV - 200_000 - 50_000 * annuity);

  const supplier = evaluateChain({ ...initialChain, equipmentSales: 3_000_000 });
  close(supplier.equipmentMargin, 210_000);
  assert.equal(supplier.developer.length, 11);
  close(supplier.developer[0].presentValue, 210_000);
  close(supplier.operator[0].presentValue, -16_500_000);
  close(supplier.carrier[0].presentValue, 11_240_000);
  close(supplier.developer[1].presentValue, 1_220_000 / 1.12);
  close(supplier.operator[1].presentValue, supplier.operatorCash / 1.12);
  close(supplier.carrier[10].presentValue, supplier.carrierCash / 1.12 ** 10);
  close(supplier.operatorNPV, prior.operatorNPV);
  close(supplier.carrierNPV, prior.carrierNPV);
  close(supplier.developerNPV, prior.developerNPV - 721_000);
  close(supplier.totalNPV, prior.totalNPV - 721_000);
  close(evaluateChain({ ...initialChain, equipmentSales: 0 }).developerNPV, 1_220_000 * annuity);
});

test('An existing station offers no avoided investment and unpaid time carries no margin', () => {
  const base = evaluateChain(initialChain);
  const existing = evaluateChain({ ...initialChain, alternative: 'existing' });
  assert.equal(existing.wiredCapex, 0);
  assert.equal(existing.wiredMaintenance, 0);
  close(existing.carrierNPV, base.carrierNPV - initialChain.wiredCapex - initialChain.wiredMaintenance * annuity);
  const closed = evaluateChain({ ...initialChain, alternative: 'existing', existingWiredMaintenance: 450_000 });
  close(closed.carrierNPV, base.carrierNPV - initialChain.wiredCapex);
  const unpaid = evaluateChain({ ...initialChain, alternative: 'existing', productivePercent: 0 });
  close(unpaid.comparisonAnnual, unpaid.annualKWh / 0.95 * 8.89);
  assert.equal(unpaid.extraMargin, 0);
  assert.equal(unpaid.loadedHours, 0);
});

test('NPV adds all ten discounted annual flows and treats year zero separately', () => {
  const a = evaluateChain(initialChain);
  const tenYears = (1 - 1 / 1.12 ** 10) / 0.12;
  close(a.developerNPV, 931_000 + 1_220_000 * tenYears);
  close(a.operatorNPV, -16_500_000 + a.operatorCash * tenYears);
  close(a.carrierNPV, 11_240_000 + a.carrierCash * tenYears);
  close(a.operator[1].presentValue, a.operatorCash / 1.12);
  close(a.operator[10].presentValue, a.operatorCash / 1.12 ** 10);
  close(discountCashFlows([-100, 54, 80], 0.12)[2].cumulative, -100 + 54 / 1.12 + 80 / 1.12 ** 2);
});

test('Changing the terminal flow updates the park and NPV, including zero flow', () => {
  const small = evaluateChain(initialChain, chainSite({ ...chainPilotInput, visits: 50 }));
  const idle = evaluateChain(initialChain, chainSite({ ...chainPilotInput, visits: 0 }));
  assert.equal(small.trucks, 10);
  close(small.annualKWh, 660_000);
  assert.equal(idle.wiredCapex, 0);
  assert.equal(idle.receiverCapex, 0);
  close(idle.totalNPV, -100_000 * annuity);
  assert.equal(idle.carrierNPVPerTruck, 0);
});

test('Own electricity price affects only the carrier and break-even prices reconcile with NPV', () => {
  const a = evaluateChain(initialChain);
  const expensiveWire = evaluateChain({ ...initialChain, wiredGridRate: 10 });
  close(expensiveWire.operatorNPV, a.operatorNPV);
  assert.ok(expensiveWire.carrierNPV > a.carrierNPV);
  close(evaluateChain({ ...initialChain, hybridRate: a.operatorMinimumRate! }).operatorNPV, 0);
  close(evaluateChain({ ...initialChain, hybridRate: a.carrierMaximumRate! }).carrierNPV, 0);
  for (const alternative of ['new', 'existing'] as const) {
    const scenario = evaluateChain({ ...initialChain, alternative });
    close(evaluateChain({ ...initialChain, alternative, marginPerHour: scenario.carrierMinimumHourlyMargin! }).carrierNPV, 0);
  }
});

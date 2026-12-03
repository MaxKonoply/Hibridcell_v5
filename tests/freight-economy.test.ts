import test from 'node:test';
import assert from 'node:assert/strict';
import {
  annuity, breakEven, charging, demandFor, effectiveHours, estimate, evaluate, freight as m,
  gridUsefulCost, initialInputs, optimise, physicalCapacity, sharedInputKW, sizing, timeline,
} from '../src/models/freightEconomy.ts';

function close(actual: number, expected: number, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
}

function assertFinite(value: unknown): void {
  if (typeof value === 'number') assert.ok(Number.isFinite(value));
  else if (value !== null && typeof value === 'object') Object.values(value).forEach(assertFinite);
}

test('Terminal sizing recomputes intermediate and standard flows without module caps', () => {
  for (const [visits, wait, dock, required, physical] of [
    [0, 0, 0, 0, 0], [50, 1, 3, 300, 61], [100, 1, 5, 600, 102],
    [150, 2, 8, 900, 164], [200, 2, 10, 1050, 205], [300, 3, 15, 1650, 308],
    [101, 1, 5, 600, 102],
  ]) {
    const input = { ...initialInputs, visits };
    const config = sizing(input);
    assert.deepEqual([config.waitPlaces, config.dockPlaces, config.requiredKW], [wait, dock, required]);
    assert.equal(config.availableKW, required);
    assert.equal(physicalCapacity(input, config), physical);
    const result = evaluate(input, config);
    assert.equal(result.service.served, visits);
    assertFinite(result);
  }
});

test('Zero visits have no assets, revenue, per-truck investment, or return period', () => {
  const input = { ...initialInputs, visits: 0 };
  const config = sizing(input);
  const { money, costs, limits } = evaluate(input, config);
  assert.equal(costs.capex + costs.maintenance, 0);
  assert.equal(money.revenue + money.receiver, 0);
  assert.equal(money.npv, 0);
  assert.equal(money.carrierNPV, 0);
  assert.equal(limits.recommended, null);
  assert.equal(breakEven(input, config, money.tariff), null);
  assert.equal(optimise(input, config.availableKW, money.tariff), null);
  assert.equal(timeline(0, 0).simplePayback, null);
});

test('Zero or limited grid changes energy but keeps physical capacity and honors the network ceiling', () => {
  const zeroGrid = { ...initialInputs, manualGrid: 0 };
  const limitedGrid = { ...initialInputs, manualGrid: 300 };
  const manualLarge = { ...initialInputs, manualGrid: 6000 };
  const baseConfig = sizing(initialInputs);
  const zero = evaluate(zeroGrid, sizing(zeroGrid));
  const limited = evaluate(limitedGrid, sizing(limitedGrid));
  assert.equal(zero.service.peakKW, 0);
  assert.equal(zero.service.energy, 0);
  assert.equal(zero.money.hours, 0);
  assert.equal(zero.money.revenue, 0);
  assert.equal(zero.service.physical, 102);
  assert.equal(zero.service.served, 100);
  assert.equal(zero.limits.minimum, null);
  assert.equal(breakEven(zeroGrid, sizing(zeroGrid), zero.money.tariff), null);
  assert.equal(optimise(zeroGrid, 0, m.preferredTariff), null);
  assert.equal(limited.service.physical, 102);
  assert.equal(limited.service.energyCapacity, 57);
  assert.equal(limited.service.peakKW, 300);
  close(limited.service.energy, 28.8);
  assert.equal(sizing({ ...limitedGrid, visits: 200 }).availableKW, 300);
  assert.equal(sizing(manualLarge).inputKW, (baseConfig.waitPlaces + baseConfig.dockPlaces) * m.moduleKW);
});

test('Grid power is shared equally, released to active trucks, and capped at each module', () => {
  assert.equal(sharedInputKW(300, 5), 60);
  assert.equal(sharedInputKW(300, 5) * m.wirelessEfficiency, 48);
  assert.equal(sharedInputKW(300, 4), 75);
  assert.equal(sharedInputKW(300, 1), 150);
  assert.equal(sharedInputKW(300, 0), 0);
  const input = { ...initialInputs, manualGrid: 300 };
  const s = charging(input, sizing(input));
  assert.ok(s.energy > 0.8 * (300 / 6) * m.wirelessEfficiency * (input.wait + input.dock) / 60);
});

test('Charging respects free battery capacity, reserve, energy need and both dwell windows', () => {
  const base = charging(initialInputs, sizing(initialInputs));
  assert.deepEqual(base.groups.map(g => [Math.round(g.soc * 100), g.need]), [[55, 0], [35, 69], [15, 149]]);
  assert.equal(base.groups[0].energy, 0);
  assert.equal(base.groups[0].savedMinutes, 0);
  assert.equal(demandFor(1).target, 0);
  assert.equal(demandFor(0.35, 0).need, 0);
  close(demandFor(0.99, 500).need, 4);
  close(base.groups[1].wait, 14);
  close(base.groups[1].dock, 36);
  const zeroWait = { ...initialInputs, wait: 0 };
  const waitResult = charging(zeroWait, sizing(zeroWait));
  assert.equal(sizing(zeroWait).waitPlaces, 0);
  assert.ok(waitResult.groups.every(g => g.wait === 0));
  close(waitResult.energy, 40);
  const zeroDwell = { ...initialInputs, wait: 0, dock: 0 };
  assert.equal(charging(zeroDwell, sizing(zeroDwell)).energy, 0);
  assert.equal(physicalCapacity(zeroDwell, sizing(zeroDwell)), null);
});

test('Fixed configuration stops service at the physical ceiling independently of target energy', () => {
  const config = sizing(initialInputs);
  const atCeiling = charging(initialInputs, config, 102);
  assert.equal(atCeiling.served, 102);
  assert.equal(atCeiling.energyCapacity, 115);
  assert.deepEqual(charging(initialInputs, config, 300), atCeiling);
  const constrained = charging(initialInputs, { ...config, inputKW: 300 }, 300);
  assert.equal(constrained.served, 102);
  assert.equal(constrained.energyCapacity, 57);
  assert.ok(constrained.terminalEnergyKWh <= 300 * effectiveHours * m.wirelessEfficiency * m.workDays + 1e-6);
});

test('Baseline invoices balance and CAPEX, losses and receiver appear exactly once', () => {
  const { service, money, costs } = evaluate(initialInputs, sizing(initialInputs));
  assert.equal(costs.blocks, 2);
  assert.equal(costs.inverters, 4_000_000);
  assert.equal(costs.capex, 17_300_000);
  assert.equal(costs.maintenance, 900_000);
  assert.equal(money.receiver, 200_000);
  close(service.trucks, 100 / 1.7);
  assert.equal(money.annualVisits, 561);
  close(money.annualEnergy, 1_320_000);
  close(money.gridEnergy, 1_650_000);
  close(money.electricity, 13_200_000);
  close(money.revenue, 23_760_000);
  close(money.revenue, service.trucks * money.energy * money.tariff);
  close(money.cash, 9_660_000);
  close(money.directSavings, 44_880);
  close(money.hours, 159.1489361702);
  close(money.extraMargin, 47_744.68085106);
  close(money.carrierCash, money.directSavings + money.extraMargin);
  close(money.conservativeNPV, money.directSavings * annuity - money.receiver);
});

test('NPV, tariff bounds, and distinct paybacks reproduce independent formulas', () => {
  const config = sizing(initialInputs);
  const { money, costs, limits } = evaluate(initialInputs, config);
  const analyticAnnuity = (1 - 1 / 1.12 ** 10) / 0.12;
  close(annuity, analyticAnnuity);
  close(money.npv, 37_281_154.45444893);
  close(money.carrierNPV, 323_350.10474389);
  const path = timeline(money.cash, costs.capex);
  close(path.points[10].y, money.npv);
  close(path.simplePayback!, 1.790890269151);
  close(path.discountedPayback!, 2.141671884058);
  assert.equal(timeline(-5, 10).discountedPayback, null);
  close(evaluate(initialInputs, config, limits.minimum!).money.npv, 0);
  close(evaluate(initialInputs, config, limits.carrierMax!).money.carrierNPV, 0);
  assert.equal(limits.recommended, 18);
  assert.ok(limits.recommended < m.wiredTariff);
  const narrow = { ...initialInputs, manualGrid: 150 };
  assert.equal(evaluate(narrow, sizing(narrow)).limits.recommended, 17.7);
  const noDeal = { ...initialInputs, manualGrid: 120 };
  assert.equal(evaluate(noDeal, sizing(noDeal)).limits.feasible, false);
});

test('Break-even holds equipment and tariff fixed and passes the preceding-flow check', () => {
  const config = sizing(initialInputs);
  const selectedTariff = evaluate(initialInputs, config).money.tariff;
  const threshold = breakEven(initialInputs, config, selectedTariff);
  assert.equal(threshold, 38);
  assert.ok(evaluate(initialInputs, config, selectedTariff, threshold).money.npv >= 0);
  assert.ok(evaluate(initialInputs, config, selectedTariff, threshold - 1).money.npv < 0);
  assert.equal(breakEven(initialInputs, config, gridUsefulCost), null);
});

test('Optimisation checks the complete one-kilowatt grid and both parties’ NPV', () => {
  const optimum = optimise(initialInputs, 600, 18);
  assert.ok(optimum);
  assert.deepEqual(optimum.config, { waitPlaces: 1, dockPlaces: 5, inputKW: 417 });
  assert.equal(optimum.result.service.served, initialInputs.visits);
  assert.ok(optimum.result.money.carrierNPV >= 0);
  for (let inputKW = m.optimisationStepKW; inputKW <= 600; inputKW += m.optimisationStepKW) {
    const result = evaluate(initialInputs, { ...optimum.config, inputKW }, 18);
    assert.ok(result.money.carrierNPV < 0 || result.money.npv <= optimum.result.money.npv + 1e-6);
  }
  assert.equal(estimate(optimum.config).capex, 16_080_000);
  assert.equal(optimise(initialInputs, 120, 18), null);
});

test('Demand, installed modules, grid, and numeric bounds hold across varied dwell lengths and non-round flows', () => {
  for (const visits of [1, 4, 17, 103, 199, 299, 300]) {
    for (const [wait, dock] of [[0, 0], [0, 1], [1, 0], [7, 35], [120, 120]]) {
      for (const manualGrid of [1, 149, 359, 911, null]) {
        const input = { visits, wait, dock, manualGrid };
        const config = sizing(input);
        const result = evaluate(input, config);
        const { service } = result;
        assertFinite(result);
        assert.equal(service.served, visits);
        assert.ok(service.peakKW <= config.availableKW + 1e-8);
        assert.ok(service.energy * visits <= service.dailyBatteryBudget + 1e-6);
        for (const g of service.groups) {
          assert.ok(g.energy >= 0 && g.energy <= g.target + 1e-8 && g.energy <= g.freeKWh + 1e-8);
          assert.ok(g.wait <= wait * m.moduleKW * m.wirelessEfficiency / 60 + 1e-8);
          assert.ok(g.dock <= dock * m.moduleKW * m.wirelessEfficiency / 60 + 1e-8);
          assert.ok(g.savedMinutes >= 0 && g.savedMinutes <= g.wiredMinutes + 1e-8);
        }
      }
    }
  }
});

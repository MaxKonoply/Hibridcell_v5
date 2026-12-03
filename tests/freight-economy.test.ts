import test from 'node:test';
import assert from 'node:assert/strict';
import {
  charging, demandFor, estimate, freight as m, initialInputs, physicalCapacity, sharedInputKW, sizing,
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
    [0, 0, 0, 0, 0], [50, 1, 3, 450, 61], [100, 1, 5, 750, 102],
    [150, 2, 8, 1050, 164], [200, 2, 10, 1500, 205], [300, 3, 15, 2100, 308],
    [101, 1, 5, 750, 102],
  ]) {
    const input = { ...initialInputs, visits };
    const config = sizing(input);
    assert.deepEqual([config.waitPlaces, config.dockPlaces, config.requiredKW], [wait, dock, required]);
    assert.equal(config.availableKW, required);
    assert.equal(physicalCapacity(input, config), physical);
    const service = charging(input, config);
    assert.equal(service.served, visits);
    assertFinite(service);
  }
});

test('Zero visits require no hardware or maintenance', () => {
  const config = sizing({ ...initialInputs, visits: 0 });
  const costs = estimate(config);
  assert.equal(costs.capex + costs.maintenance, 0);
});

test('Zero or limited grid changes energy but keeps physical capacity and honors the network ceiling', () => {
  const zeroGrid = { ...initialInputs, manualGrid: 0 };
  const limitedGrid = { ...initialInputs, manualGrid: 300 };
  const manualLarge = { ...initialInputs, manualGrid: 6000 };
  const baseConfig = sizing(initialInputs);
  const zero = charging(zeroGrid, sizing(zeroGrid));
  const limited = charging(limitedGrid, sizing(limitedGrid));
  assert.equal(zero.peakKW, 0);
  assert.equal(zero.energy, 0);
  assert.equal(zero.physical, 102);
  assert.equal(zero.served, 100);
  assert.equal(limited.physical, 102);
  close(limited.dailyBatteryBudget, 3984);
  assert.equal(limited.peakKW, 300);
  close(limited.energy, 30.7266);
  assert.equal(sizing({ ...limitedGrid, visits: 200 }).availableKW, 300);
  assert.equal(sizing(manualLarge).inputKW, (baseConfig.waitPlaces + baseConfig.dockPlaces) * m.moduleKW);
});

test('Grid power is shared equally, released to active trucks, and capped at each module', () => {
  assert.equal(sharedInputKW(300, 5), 60);
  close(sharedInputKW(300, 5) * m.wirelessEfficiency, 49.8);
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
  close(base.groups[1].wait, 14.525);
  close(base.groups[1].dock, 72.625);
  const zeroWait = { ...initialInputs, wait: 0 };
  const waitResult = charging(zeroWait, sizing(zeroWait));
  assert.equal(sizing(zeroWait).waitPlaces, 0);
  assert.ok(waitResult.groups.every(g => g.wait === 0));
  close(waitResult.energy, 58.1);
  const zeroDwell = { ...initialInputs, wait: 0, dock: 0 };
  assert.equal(charging(zeroDwell, sizing(zeroDwell)).energy, 0);
  assert.equal(physicalCapacity(zeroDwell, sizing(zeroDwell)), null);
});

test('Fixed configuration stops service at the physical ceiling independently of target energy', () => {
  const config = sizing(initialInputs);
  const atCeiling = charging(initialInputs, config, 102);
  assert.equal(atCeiling.served, 102);
  close(atCeiling.dailyBatteryBudget, 9960);
  assert.deepEqual(charging(initialInputs, config, 300), atCeiling);
  const constrained = charging(initialInputs, { ...config, inputKW: 300 }, 300);
  assert.equal(constrained.served, 102);
  close(constrained.dailyBatteryBudget, 3984);
  assert.ok(constrained.terminalEnergyKWh <= 300 * m.terminalHours * m.wirelessEfficiency * m.workDays + 1e-6);
});

test('Automatic configuration preserves the equipment estimate and energy per year', () => {
  const config = sizing(initialInputs);
  const costs = estimate(config);
  assert.equal(costs.blocks, 3);
  assert.equal(costs.inverters, 6_000_000);
  assert.equal(costs.capex, 21_300_000);
  assert.equal(costs.maintenance, 900_000);
  close(charging(initialInputs, config).terminalEnergyKWh, 2_300_760);
});

test('Demand, installed modules, grid, and numeric bounds hold across varied dwell lengths and non-round flows', () => {
  for (const visits of [1, 4, 17, 103, 199, 299, 300]) {
    for (const [wait, dock] of [[0, 0], [0, 1], [1, 0], [7, 35], [120, 120]]) {
      for (const manualGrid of [1, 149, 359, 911, null]) {
        const input = { visits, wait, dock, manualGrid };
        const config = sizing(input);
        const service = charging(input, config);
        assertFinite(service);
        assert.equal(service.served, visits);
        assert.ok(service.peakKW <= config.availableKW + 1e-8);
        assert.ok(service.energy * visits <= service.dailyBatteryBudget + 1e-6);
        assert.ok(service.routeEnergy <= service.energy + 1e-8);
        assert.ok(service.coveredVisits <= service.served + 1e-8);
        for (const g of service.groups) {
          assert.ok(g.energy >= 0 && g.energy <= g.target + 1e-8 && g.energy <= g.freeKWh + 1e-8);
          assert.ok(g.wait <= wait * m.moduleKW * m.wirelessEfficiency / 60 + 1e-8);
          assert.ok(g.dock <= dock * m.moduleKW * m.wirelessEfficiency / 60 + 1e-8);
          assert.ok(g.usefulEnergy <= Math.min(g.need, g.energy) + 1e-8);
          assert.ok(g.savedMinutes >= 0 && g.savedMinutes <= g.wiredMinutes + 1e-8);
        }
      }
    }
  }
});


test('A 600 kW pilot shares power equally and counts covered routes and usable energy per visit', () => {
  const input = { ...initialInputs, manualGrid: 600 };
  const pilot = charging(input, sizing(input));
  close(pilot.energy, 60.258);
  close(pilot.dailyBatteryBudget, 7968);
  close(pilot.coveredVisits, 60);
  close(pilot.groups[1].energy, 75.3225);
  close(pilot.groups[2].energy, 75.3225);
  close(pilot.groups[1].usefulEnergy, 69);
  close(pilot.savedMinutes, 23.774526316);
  close(pilot.stopSavingsMinutes, 4.8);
});

test('Both dwell windows can add charge without cutting off the last sessions at the arrival window', () => {
  const pilot = { ...initialInputs, manualGrid: 600 };
  const briefWait = { ...pilot, wait: 1 };
  const longerDock = { ...pilot, dock: 45 };
  const short = charging(briefWait, sizing(briefWait));
  const base = charging(pilot, sizing(pilot));
  const long = charging(longerDock, sizing(longerDock));
  close(short.energy, 59.76);
  close(base.energy, 60.258);
  close(long.energy, 61.088);
  assert.ok(base.groups[1].wait > short.groups[1].wait);
  assert.ok(long.groups[1].dock > base.groups[1].dock);
  assert.ok(short.savedMinutes < base.savedMinutes && base.savedMinutes < long.savedMinutes);
});

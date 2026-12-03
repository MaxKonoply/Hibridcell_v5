export const arrivalDefaults = { highShare: 34, mediumShare: 33, lowShare: 33 };
export type ArrivalShares = typeof arrivalDefaults;

export const operatingDefaults = {
  ...arrivalDefaults,
  batteryKWh: 400,
  consumptionKWhKm: 1.3,
  moduleKW: 150,
  wirelessEfficiency: 0.84,
  wiredEfficiency: 0.95,
  wiredInputKW: 150,
  workDays: 330,
  terminalHours: 16,
  utilisation: 0.75,
  nextKm: 130,
  reserveSOC: 0.1,
  socHigh: 0.55,
  socMedium: 0.35,
  socLow: 0.15,
  gridAt100Visits: 600,
  blockKW: 300,
};

export type ChargingSettings = typeof operatingDefaults;

export const freight = {
  ...operatingDefaults,
  wiredStopMinutes: 8,
  equipment: {
    cabinet: 1_800_000,
    inverter: 1_200_000,
    placeBudget: 550_000,
    connectionPerBlock: 500_000,
    design: 4_000_000,
    placeMaintenance: 150_000,
    otherAnnual: 0,
  },
  optimisationStepKW: 1,
  years: 10,
  discount: 0.12,
  limits: { visits: 320, wait: 120, dock: 120, grid: 6000 },
};

export type TerminalInputs = { visits: number; wait: number; dock: number; manualGrid: number | null };
export type Config = { waitPlaces: number; dockPlaces: number; inputKW: number };
export const initialInputs: TerminalInputs = { visits: 100, wait: 5, dock: 35, manualGrid: null };

const m = freight;
const epsilon = 1e-8;
export function annuityFactor(years: number, discount: number) {
  return Array.from({ length: years }, (_, i) => (1 + discount) ** -(i + 1))
    .reduce((sum, factor) => sum + factor, 0);
}

export const annuity = annuityFactor(m.years, m.discount);

export function physicalCapacity(input: TerminalInputs, config: Config, settings: ChargingSettings = m) {
  const effectiveHours = settings.terminalHours * settings.utilisation;
  const zoneLimits: number[] = [];
  if (input.wait > 0) zoneLimits.push(Math.floor(config.waitPlaces * effectiveHours * 60 / input.wait));
  if (input.dock > 0) zoneLimits.push(Math.floor(config.dockPlaces * effectiveHours * 60 / input.dock));
  return zoneLimits.length ? Math.min(...zoneLimits) : null;
}

export function demandFor(soc: number, nextKm: number = m.nextKm, settings: ChargingSettings = m) {
  const arrivalKWh = soc * settings.batteryKWh;
  const freeKWh = settings.batteryKWh - arrivalKWh;
  const routeKWh = nextKm * settings.consumptionKWhKm + settings.batteryKWh * settings.reserveSOC;
  const need = Math.min(freeKWh, Math.max(0, routeKWh - arrivalKWh));
  return { arrivalKWh, freeKWh, routeKWh, need, target: need > 0 ? freeKWh : 0 };
}

function chargingGroups(settings: ChargingSettings) {
  const groups = [
    { label: 'Высокий заряд', soc: settings.socHigh, share: settings.highShare / 100 },
    { label: 'Средний заряд', soc: settings.socMedium, share: settings.mediumShare / 100 },
    { label: 'Низкий заряд', soc: settings.socLow, share: settings.lowShare / 100 },
  ];
  return groups.map(group => ({
    ...group, ...demandFor(group.soc, settings.nextKm, settings),
  }));
}

function arrivalPattern(groups: ReturnType<typeof chargingGroups>) {
  if (groups.every(group => group.share === 1 / 3)) return [0, 1, 2];
  const assigned = groups.map(() => 0);
  return Array.from({ length: 100 }, (_, index) => {
    const deficits = groups.map((group, i) => (index + 1) * group.share - assigned[i]);
    const next = deficits.indexOf(Math.max(...deficits));
    assigned[next]++;
    return next;
  });
}

export function sizing(input: TerminalInputs, scaledGridKW = 0, settings: ChargingSettings = m) {
  const effectiveHours = settings.terminalHours * settings.utilisation;
  const categories = chargingGroups(settings);
  const waitPlaces = Math.ceil(input.visits * input.wait / (effectiveHours * 60));
  const dockPlaces = Math.ceil(input.visits * input.dock / (effectiveHours * 60));
  const energyAtFullPower = settings.moduleKW * settings.wirelessEfficiency * (input.wait + input.dock) / 60;
  const plannedKWh = categories.reduce((sum, group) => sum + group.share * Math.min(group.target, energyAtFullPower), 0);
  const rawKW = input.visits * plannedKWh / (settings.wirelessEfficiency * effectiveHours);
  const requiredKW = Math.ceil(rawKW / settings.moduleKW) * settings.moduleKW;
  const availableKW = input.manualGrid ?? Math.min(m.limits.grid, Math.max(requiredKW, scaledGridKW));
  const inputKW = Math.min(availableKW, (waitPlaces + dockPlaces) * settings.moduleKW);
  return { waitPlaces, dockPlaces, rawKW, requiredKW, availableKW, inputKW, plannedKWh, scaledGridKW };
}

type Session = {
  group: number; start: number; transfer: number; end: number;
  remaining: number; waitKWh: number; dockKWh: number;
};

export function sharedInputKW(inputKW: number, activeTrucks: number, moduleKW: number = m.moduleKW) {
  return activeTrucks > 0 ? Math.min(moduleKW, inputKW / activeTrucks) : 0;
}

function chargeDay(input: TerminalInputs, visits: number, inputKW: number, phase: number,
  settings: ChargingSettings, categories: ReturnType<typeof chargingGroups>, pattern: readonly number[]) {
  const effectiveHours = settings.terminalHours * settings.utilisation;
  const sessions: Session[] = Array.from({ length: visits }, (_, index) => {
    const start = effectiveHours * 60 * index / visits;
    const group = pattern[(index + phase) % pattern.length];
    return { group, start, transfer: start + input.wait, end: start + input.wait + input.dock,
      remaining: categories[group].target, waitKWh: 0, dockKWh: 0 };
  });
  const active = new Set<Session>();
  const batteryKWhPerKWMinute = settings.wirelessEfficiency / 60;
  let next = 0;
  let time = 0;
  let peakKW = 0;
  const closesAt = settings.terminalHours * 60;

  while ((next < visits || active.size) && time < closesAt - epsilon) {
    while (next < visits && sessions[next].start <= time + epsilon) {
      const session = sessions[next++];
      if (session.remaining > epsilon) active.add(session);
    }
    for (const session of active) {
      if (session.end <= time + epsilon || session.remaining <= epsilon) active.delete(session);
    }
    if (!active.size) {
      if (next === visits) break;
      time = sessions[next].start;
      continue;
    }
    const perTruckKW = sharedInputKW(inputKW, active.size, settings.moduleKW);
    const totalKW = perTruckKW * active.size;
    peakKW = Math.max(peakKW, totalKW);
    let nextTime = next < visits ? Math.min(sessions[next].start, closesAt) : closesAt;
    for (const session of active) {
      const zoneEnd = time < session.transfer - epsilon ? session.transfer : session.end;
      const chargeEnd = time + session.remaining / (perTruckKW * batteryKWhPerKWMinute);
      nextTime = Math.min(nextTime, zoneEnd, chargeEnd);
    }
    const duration = nextTime - time;
    const supplied = perTruckKW * batteryKWhPerKWMinute * duration;
    for (const session of active) {
      const energy = Math.min(supplied, session.remaining);
      session.remaining -= energy;
      if (time < session.transfer - epsilon) session.waitKWh += energy;
      else session.dockKWh += energy;
    }
    time = nextTime;
  }
  return { sessions, peakKW };
}

export function charging(input: TerminalInputs, config: Config, flow = input.visits, settings: ChargingSettings = m) {
  const physical = physicalCapacity(input, config, settings);
  const categories = chargingGroups(settings);
  const wiredUsefulKW = settings.wiredInputKW * settings.wiredEfficiency;
  const served = Math.min(Math.max(0, Math.floor(flow)), physical ?? flow);
  const inputKW = Math.min(config.inputKW, (config.waitPlaces + config.dockPlaces) * settings.moduleKW);
  const samples = categories.map(() => ({ count: 0, waitKWh: 0, dockKWh: 0, routeKWh: 0, covered: 0 }));
  let chargedSamples = 0;
  let peakKW = 0;
  if (served > 0 && inputKW > 0) {
    const pattern = arrivalPattern(categories);
    const phases = served % pattern.length === 0 ? [0] : [0, Math.floor(pattern.length / 3), Math.floor(2 * pattern.length / 3)];
    for (const phase of phases) {
      const day = chargeDay(input, served, inputKW, phase, settings, categories, pattern);
      peakKW = Math.max(peakKW, day.peakKW);
      for (const session of day.sessions) {
        const sample = samples[session.group];
        sample.count++;
        sample.waitKWh += session.waitKWh;
        sample.dockKWh += session.dockKWh;
        const delivered = session.waitKWh + session.dockKWh;
        if (delivered > epsilon) chargedSamples++;
        const { need, routeKWh: required, arrivalKWh } = categories[session.group];
        sample.routeKWh += Math.min(delivered, need);
        if (need > 0 && arrivalKWh + delivered + epsilon >= required) sample.covered++;
      }
    }
  }
  const totalSamples = samples.reduce((sum, sample) => sum + sample.count, 0);
  const groups = categories.map((group, index) => {
    const { count, waitKWh, dockKWh, routeKWh, covered } = samples[index];
    const wait = count ? waitKWh / count : 0;
    const dock = count ? dockKWh / count : 0;
    const energy = wait + dock;
    const wiredMinutes = group.need / wiredUsefulKW * 60;
    const usefulEnergy = count ? routeKWh / count : 0;
    const remainingMinutes = Math.max(0, group.need - usefulEnergy) / wiredUsefulKW * 60;
    return { ...group, share: totalSamples ? count / totalSamples : group.share, wait, dock, energy, usefulEnergy, coverage: count ? covered / count : 0,
      wiredMinutes, remainingMinutes, savedMinutes: wiredMinutes - remainingMinutes };
  });
  const avg = (key: 'energy' | 'usefulEnergy' | 'need' | 'coverage' | 'wiredMinutes' | 'remainingMinutes' | 'savedMinutes') =>
    groups.reduce((sum, g) => sum + g.share * g[key], 0);
  const energy = avg('energy');
  const energyPerChargingVisit = chargedSamples ? energy * totalSamples / chargedSamples : 0;
  const routeEnergy = avg('usefulEnergy');
  const coveredVisits = avg('coverage') * served;
  return {
    groups, energy, energyPerChargingVisit, need: avg('need'), terminalEnergyKWh: served * energy * settings.workDays,
    routeEnergy, coveredVisits, stopSavingsMinutes: avg('coverage') * m.wiredStopMinutes,
    wiredMinutes: avg('wiredMinutes'), remainingMinutes: avg('remainingMinutes'), savedMinutes: avg('savedMinutes'),
    served, physical, inputKW, peakKW,
    dailyBatteryBudget: inputKW * settings.terminalHours * settings.wirelessEfficiency,
  };
}

const defaultSiteCosts = { ...m.equipment, blockKW: m.blockKW };
export function estimate(config: Config, siteCosts: { [Key in keyof typeof defaultSiteCosts]: number } = defaultSiteCosts) {
  const places = config.waitPlaces + config.dockPlaces;
  const blocks = Math.ceil(config.inputKW / siteCosts.blockKW);
  const placesBudget = places * siteCosts.placeBudget;
  const cabinets = blocks * siteCosts.cabinet;
  const inverters = blocks * siteCosts.inverter;
  const connection = blocks * siteCosts.connectionPerBlock;
  const design = places ? siteCosts.design : 0;
  const capex = placesBudget + cabinets + inverters + connection + design;
  const maintenance = places * siteCosts.placeMaintenance;
  const otherAnnual = places ? siteCosts.otherAnnual : 0;
  return { places, blocks, placesBudget, cabinets, inverters, connection, design, capex, maintenance, otherAnnual };
}

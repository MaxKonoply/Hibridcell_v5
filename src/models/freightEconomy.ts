export const freight = {
  batteryKWh: 400,
  consumptionKWhKm: 1.3,
  moduleKW: 150,
  wirelessEfficiency: 0.83,
  wiredEfficiency: 0.95,
  wiredInputKW: 150,
  workDays: 330,
  terminalHours: 16,
  utilisation: 0.75,
  arrivalSOC: 0.35,
  nextKm: 130,
  wiredStopMinutes: 8,
  reserveSOC: 0.1,
  socGroups: [
    { label: 'Высокий заряд', offset: 0.2, share: 0.2 },
    { label: 'Средний заряд', offset: 0, share: 0.6 },
    { label: 'Низкий заряд', offset: -0.2, share: 0.2 },
  ],
  arrivalPattern: [0, 1, 2, 1, 1],
  equipment: {
    cabinet: 1_000_000,
    inverterPair: 2_000_000,
    placeBudget: 550_000,
    connection300: 2_000_000,
    design: 4_000_000,
    placeMaintenance: 150_000,
    otherAnnual: 0,
    blockKW: 300,
  },
  optimisationStepKW: 1,
  years: 10,
  discount: 0.12,
  limits: { visits: 300, wait: 120, dock: 120, grid: 6000 },
} as const;

export type TerminalInputs = { visits: number; wait: number; dock: number; manualGrid: number | null };
export type Config = { waitPlaces: number; dockPlaces: number; inputKW: number };
export const initialInputs: TerminalInputs = { visits: 100, wait: 7, dock: 35, manualGrid: null };

const m = freight;
const epsilon = 1e-8;
export const effectiveHours = m.terminalHours * m.utilisation;
export const wiredUsefulKW = m.wiredInputKW * m.wiredEfficiency;
export const annuity = Array.from({ length: m.years }, (_, i) => (1 + m.discount) ** -(i + 1))
  .reduce((sum, factor) => sum + factor, 0);

export function physicalCapacity(input: TerminalInputs, config: Config) {
  const zoneLimits: number[] = [];
  if (input.wait > 0) zoneLimits.push(Math.floor(config.waitPlaces * effectiveHours * 60 / input.wait));
  if (input.dock > 0) zoneLimits.push(Math.floor(config.dockPlaces * effectiveHours * 60 / input.dock));
  return zoneLimits.length ? Math.min(...zoneLimits) : null;
}

export function demandFor(soc: number, nextKm: number = m.nextKm) {
  const arrivalKWh = soc * m.batteryKWh;
  const freeKWh = m.batteryKWh - arrivalKWh;
  const routeKWh = nextKm * m.consumptionKWhKm + m.batteryKWh * m.reserveSOC;
  const need = Math.min(freeKWh, Math.max(0, routeKWh - arrivalKWh));
  return { arrivalKWh, freeKWh, routeKWh, need, target: need > 0 ? freeKWh : 0 };
}

const categories = m.socGroups.map(group => {
  const soc = m.arrivalSOC + group.offset;
  return { ...group, soc, ...demandFor(soc) };
});

export function sizing(input: TerminalInputs, automaticLimitKW: number = m.limits.grid) {
  const waitPlaces = Math.ceil(input.visits * input.wait / (effectiveHours * 60));
  const dockPlaces = Math.ceil(input.visits * input.dock / (effectiveHours * 60));
  const energyAtFullPower = m.moduleKW * m.wirelessEfficiency * (input.wait + input.dock) / 60;
  const plannedKWh = categories.reduce((sum, group) => sum + group.share * Math.min(group.target, energyAtFullPower), 0);
  const rawKW = input.visits * plannedKWh / (m.wirelessEfficiency * effectiveHours);
  const requiredKW = Math.ceil(rawKW / m.moduleKW) * m.moduleKW;
  const availableKW = input.manualGrid ?? Math.min(requiredKW, automaticLimitKW);
  const inputKW = Math.min(availableKW, (waitPlaces + dockPlaces) * m.moduleKW);
  return { waitPlaces, dockPlaces, rawKW, requiredKW, availableKW, inputKW, plannedKWh, automaticLimitKW };
}

type Session = {
  group: number; start: number; transfer: number; end: number;
  remaining: number; waitKWh: number; dockKWh: number;
};

export function sharedInputKW(inputKW: number, activeTrucks: number) {
  return activeTrucks > 0 ? Math.min(m.moduleKW, inputKW / activeTrucks) : 0;
}

function chargeDay(input: TerminalInputs, visits: number, inputKW: number, phase: number) {
  const sessions: Session[] = Array.from({ length: visits }, (_, index) => {
    const start = effectiveHours * 60 * index / visits;
    const group = m.arrivalPattern[(index + phase) % m.arrivalPattern.length];
    return { group, start, transfer: start + input.wait, end: start + input.wait + input.dock,
      remaining: categories[group].target, waitKWh: 0, dockKWh: 0 };
  });
  const active = new Set<Session>();
  const batteryKWhPerKWMinute = m.wirelessEfficiency / 60;
  let next = 0;
  let time = 0;
  let peakKW = 0;
  let gridLeft = inputKW * effectiveHours;

  // A new event changes either the active set, the energy bucket, or the zone credited.
  while ((next < visits || active.size) && gridLeft > epsilon) {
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
    const perTruckKW = sharedInputKW(inputKW, active.size);
    const totalKW = perTruckKW * active.size;
    peakKW = Math.max(peakKW, totalKW);
    let nextTime = next < visits ? sessions[next].start : Number.POSITIVE_INFINITY;
    nextTime = Math.min(nextTime, time + gridLeft * 60 / totalKW);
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
    gridLeft = Math.max(0, gridLeft - totalKW * duration / 60);
    time = nextTime;
  }
  return { sessions, peakKW };
}

export function charging(input: TerminalInputs, config: Config, flow = input.visits) {
  const physical = physicalCapacity(input, config);
  const served = Math.min(Math.max(0, Math.floor(flow)), physical ?? flow);
  const inputKW = Math.min(config.inputKW, (config.waitPlaces + config.dockPlaces) * m.moduleKW);
  const samples = categories.map(() => ({ count: 0, waitKWh: 0, dockKWh: 0, routeKWh: 0, covered: 0 }));
  let peakKW = 0;
  if (served > 0 && inputKW > 0) {
    // At small flows rotate the pattern to keep the 20/60/20 mix representative.
    const phases = served % m.arrivalPattern.length === 0 ? 1 : m.arrivalPattern.length;
    for (let phase = 0; phase < phases; phase++) {
      const day = chargeDay(input, served, inputKW, phase);
      peakKW = Math.max(peakKW, day.peakKW);
      for (const session of day.sessions) {
        const sample = samples[session.group];
        sample.count++;
        sample.waitKWh += session.waitKWh;
        sample.dockKWh += session.dockKWh;
        const delivered = session.waitKWh + session.dockKWh;
        const need = categories[session.group].need;
        sample.routeKWh += Math.min(delivered, need);
        if (need > 0 && delivered + epsilon >= need) sample.covered++;
      }
    }
  }
  const groups = categories.map((group, index) => {
    const { count, waitKWh, dockKWh, routeKWh, covered } = samples[index];
    const wait = count ? waitKWh / count : 0;
    const dock = count ? dockKWh / count : 0;
    const energy = wait + dock;
    const wiredMinutes = group.need / wiredUsefulKW * 60;
    const usefulEnergy = count ? routeKWh / count : 0;
    const remainingMinutes = Math.max(0, group.need - usefulEnergy) / wiredUsefulKW * 60;
    return { ...group, wait, dock, energy, usefulEnergy, coverage: count ? covered / count : 0,
      wiredMinutes, remainingMinutes, savedMinutes: wiredMinutes - remainingMinutes };
  });
  const avg = (key: 'energy' | 'usefulEnergy' | 'need' | 'coverage' | 'wiredMinutes' | 'remainingMinutes' | 'savedMinutes') =>
    groups.reduce((sum, g) => sum + g.share * g[key], 0);
  const energy = avg('energy');
  const routeEnergy = avg('usefulEnergy');
  const coveredVisits = avg('coverage') * served;
  return {
    groups, energy, need: avg('need'), terminalEnergyKWh: served * energy * m.workDays,
    routeEnergy, coveredVisits, stopSavingsMinutes: avg('coverage') * m.wiredStopMinutes,
    wiredMinutes: avg('wiredMinutes'), remainingMinutes: avg('remainingMinutes'), savedMinutes: avg('savedMinutes'),
    served, physical, inputKW, peakKW,
    dailyBatteryBudget: inputKW * effectiveHours * m.wirelessEfficiency,
  };
}

export function estimate(config: Config) {
  const places = config.waitPlaces + config.dockPlaces;
  const blocks = Math.ceil(config.inputKW / m.equipment.blockKW);
  const placesBudget = places * m.equipment.placeBudget;
  const cabinets = blocks * m.equipment.cabinet;
  const inverters = blocks * m.equipment.inverterPair;
  const connection = m.equipment.connection300 * config.inputKW / m.equipment.blockKW;
  const design = places ? m.equipment.design : 0;
  const capex = placesBudget + cabinets + inverters + connection + design;
  const maintenance = places * m.equipment.placeMaintenance;
  const otherAnnual = places ? m.equipment.otherAnnual : 0;
  return { places, blocks, placesBudget, cabinets, inverters, connection, design, capex, maintenance, otherAnnual };
}

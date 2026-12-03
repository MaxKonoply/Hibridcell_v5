export const freight = {
  batteryKWh: 400,
  consumptionKWhKm: 1.3,
  moduleKW: 150,
  wirelessEfficiency: 0.8,
  wiredEfficiency: 0.94,
  wiredInputKW: 150,
  workDays: 330,
  visitsPerTruckDay: 1.7,
  terminalHours: 16,
  utilisation: 0.75,
  targetKWh: 50,
  arrivalSOC: 0.35,
  nextKm: 130,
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
    module: 550_000,
    connection300: 2_000_000,
    design: 4_000_000,
    receiver: 200_000,
    placeMaintenance: 150_000,
    otherAnnual: 0,
    blockKW: 300,
  },
  gridTariff: 8,
  wiredTariff: 20,
  wiredMeterToBattery: 1,
  preferredTariff: 18,
  tariffStep: 0.1,
  optimisationStepKW: 1,
  marginPerProductiveHour: 600,
  productiveShare: 0.5,
  avoidableLaborPerHour: 450,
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
export const visitsPerTruckYear = m.visitsPerTruckDay * m.workDays;
export const wiredUsefulKW = m.wiredInputKW * m.wiredEfficiency;
export const wiredUsefulTariff = m.wiredTariff / m.wiredMeterToBattery;
export const gridUsefulCost = m.gridTariff / m.wirelessEfficiency;
export const annuity = Array.from({ length: m.years }, (_, i) => (1 + m.discount) ** -(i + 1))
  .reduce((sum, factor) => sum + factor, 0);

export function sizing(input: TerminalInputs) {
  const waitPlaces = Math.ceil(input.visits * input.wait / (effectiveHours * 60));
  const dockPlaces = Math.ceil(input.visits * input.dock / (effectiveHours * 60));
  const rawKW = input.visits * m.targetKWh / (m.wirelessEfficiency * effectiveHours);
  const requiredKW = Math.ceil(rawKW / m.moduleKW) * m.moduleKW;
  const availableKW = input.manualGrid ?? requiredKW;
  const inputKW = Math.min(availableKW, (waitPlaces + dockPlaces) * m.moduleKW);
  return { waitPlaces, dockPlaces, rawKW, requiredKW, availableKW, inputKW };
}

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
  return { arrivalKWh, freeKWh, routeKWh, need, target: Math.min(need, m.targetKWh) };
}

const categories = m.socGroups.map(group => {
  const soc = m.arrivalSOC + group.offset;
  return { ...group, soc, ...demandFor(soc) };
});

function maximumVisitEnergy(input: TerminalInputs) {
  const fullPowerKWh = (input.wait + input.dock) / 60 * m.moduleKW * m.wirelessEfficiency;
  return categories.reduce((sum, group) => sum + group.share * Math.min(group.target, fullPowerKWh), 0);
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
  const energyCapacity = Math.floor(inputKW * effectiveHours * m.wirelessEfficiency / m.targetKWh);
  const samples = categories.map(() => ({ count: 0, waitKWh: 0, dockKWh: 0 }));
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
      }
    }
  }
  const groups = categories.map((group, index) => {
    const { count, waitKWh, dockKWh } = samples[index];
    const wait = count ? waitKWh / count : 0;
    const dock = count ? dockKWh / count : 0;
    const energy = wait + dock;
    const wiredMinutes = group.need / wiredUsefulKW * 60;
    const remainingMinutes = Math.max(0, group.need - energy) / wiredUsefulKW * 60;
    return { ...group, wait, dock, energy, wiredMinutes, remainingMinutes, savedMinutes: wiredMinutes - remainingMinutes };
  });
  const avg = (key: 'energy' | 'need' | 'wiredMinutes' | 'remainingMinutes' | 'savedMinutes') =>
    groups.reduce((sum, g) => sum + g.share * g[key], 0);
  const energy = avg('energy');
  return {
    groups, energy, need: avg('need'), terminalEnergyKWh: served * energy * m.workDays,
    wiredMinutes: avg('wiredMinutes'), remainingMinutes: avg('remainingMinutes'), savedMinutes: avg('savedMinutes'),
    served, trucks: served / m.visitsPerTruckDay, physical, energyCapacity, inputKW, peakKW,
    dailyBatteryBudget: inputKW * effectiveHours * m.wirelessEfficiency,
  };
}

export function estimate(config: Config) {
  const places = config.waitPlaces + config.dockPlaces;
  const blocks = Math.ceil(config.inputKW / m.equipment.blockKW);
  const modules = places * m.equipment.module;
  const cabinets = blocks * m.equipment.cabinet;
  const inverters = blocks * m.equipment.inverterPair;
  const connection = m.equipment.connection300 * config.inputKW / m.equipment.blockKW;
  const design = places ? m.equipment.design : 0;
  const capex = modules + cabinets + inverters + connection + design;
  const maintenance = places * m.equipment.placeMaintenance;
  const otherAnnual = places ? m.equipment.otherAnnual : 0;
  return { places, blocks, modules, cabinets, inverters, connection, design, capex, maintenance, otherAnnual };
}

function carrierInputs(service: ReturnType<typeof charging>, costs: ReturnType<typeof estimate>) {
  const annualVisits = service.served ? visitsPerTruckYear : 0;
  const energy = service.energy * annualVisits;
  const hours = service.savedMinutes / 60 * annualVisits;
  const productiveHours = hours * m.productiveShare;
  const extraMargin = productiveHours * m.marginPerProductiveHour;
  const receiver = annualVisits && costs.places ? m.equipment.receiver : 0;
  return { annualVisits, energy, hours, productiveHours, extraMargin, receiver };
}

export function tariffLimits(service: ReturnType<typeof charging>, costs: ReturnType<typeof estimate>) {
  const carrier = carrierInputs(service, costs);
  const minimum = service.terminalEnergyKWh > 0
    ? gridUsefulCost + (costs.maintenance + costs.otherAnnual + costs.capex / annuity) / service.terminalEnergyKWh
    : null;
  const carrierMax = carrier.energy > 0
    ? wiredUsefulTariff + (carrier.extraMargin - carrier.receiver / annuity) / carrier.energy
    : null;
  const conservativeMax = carrier.energy > 0
    ? wiredUsefulTariff - carrier.receiver / annuity / carrier.energy
    : null;
  const upper = carrierMax === null ? null : Math.min(wiredUsefulTariff, carrierMax);
  const exclusive = upper === wiredUsefulTariff;
  const feasible = minimum !== null && upper !== null && (exclusive ? minimum < upper - epsilon : minimum <= upper + epsilon);

  const firstStep = minimum === null ? 0 : Math.ceil((minimum - epsilon) / m.tariffStep);
  const lastStep = upper === null ? -1 : exclusive
    ? Math.ceil((upper - epsilon) / m.tariffStep) - 1
    : Math.floor((upper + epsilon) / m.tariffStep);
  const preferred = Math.round(m.preferredTariff / m.tariffStep);
  const recommended = feasible && firstStep <= lastStep
    ? Number((Math.min(lastStep, Math.max(firstStep, preferred)) * m.tariffStep).toFixed(2))
    : null;
  return { minimum, carrierMax, conservativeMax, upper, exclusive, feasible, recommended };
}

function finance(service: ReturnType<typeof charging>, costs: ReturnType<typeof estimate>, tariff: number) {
  const annualEnergy = service.terminalEnergyKWh;
  const gridEnergy = annualEnergy / m.wirelessEfficiency;
  const electricity = gridEnergy * m.gridTariff;
  const revenue = annualEnergy * tariff;
  const cash = revenue - electricity - costs.maintenance - costs.otherAnnual;
  const npv = cash * annuity - costs.capex;

  const carrier = carrierInputs(service, costs);
  const wiredCost = service.need * carrier.annualVisits * wiredUsefulTariff;
  const hybridCost = wiredCost + carrier.energy * (tariff - wiredUsefulTariff);
  const directSavings = wiredCost - hybridCost;
  const carrierCash = directSavings + carrier.extraMargin;
  const carrierNPV = carrierCash * annuity - carrier.receiver;
  return { tariff, annualEnergy, gridEnergy, electricity, revenue, cash, npv, ...carrier,
    wiredCost, hybridCost, directSavings, carrierCash, carrierNPV,
    conservativeNPV: directSavings * annuity - carrier.receiver,
    alternativeLaborSaving: carrier.hours * m.avoidableLaborPerHour,
  };
}

export function evaluate(input: TerminalInputs, config: Config, tariff?: number, flow = input.visits) {
  const service = charging(input, config, flow);
  const costs = estimate(config);
  const limits = tariffLimits(service, costs);
  const money = finance(service, costs, tariff ?? limits.recommended ?? m.preferredTariff);
  return { service, costs, limits, money };
}

export function timeline(cash: number, initial: number) {
  let total = -initial;
  let discountedPayback: number | null = null;
  const points = [{ x: 0, y: total }];
  for (let year = 1; year <= m.years; year++) {
    const discounted = cash / (1 + m.discount) ** year;
    const previous = total;
    total += discounted;
    points.push({ x: year, y: total });
    if (discountedPayback === null && previous < 0 && total >= -epsilon && discounted > 0) {
      discountedPayback = year - 1 + Math.min(1, -previous / discounted);
    }
  }
  return { points, discountedPayback, simplePayback: cash > 0 && initial > 0 ? initial / cash : null };
}

export function breakEven(input: TerminalInputs, config: Config, tariff: number) {
  const max = physicalCapacity(input, config);
  const costs = estimate(config);
  const margin = tariff - gridUsefulCost;
  if (!max || !costs.places || margin <= 0 || !config.inputKW) return null;
  const volume = (costs.maintenance + costs.otherAnnual + costs.capex / annuity) / margin;
  const theoreticalVisitKWh = maximumVisitEnergy(input);
  if (!theoreticalVisitKWh || config.inputKW * effectiveHours * m.wirelessEfficiency * m.workDays < volume - epsilon) return null;
  const first = Math.max(1, Math.ceil((volume - epsilon) / (theoreticalVisitKWh * m.workDays)));
  for (let flow = first; flow <= max; flow++) {
    if (charging(input, config, flow).terminalEnergyKWh >= volume - epsilon) return flow;
  }
  return null;
}

export function optimise(input: TerminalInputs, availableKW: number, tariff: number) {
  const { waitPlaces, dockPlaces } = sizing(input);
  const ceiling = Math.min(availableKW, (waitPlaces + dockPlaces) * m.moduleKW);
  let best: { config: Config; result: ReturnType<typeof evaluate> } | null = null;
  if (!input.visits || !ceiling || tariff >= wiredUsefulTariff) return best;

  const bestPossibleVisitKWh = maximumVisitEnergy(input);
  const upperDailyKWh = bestPossibleVisitKWh * input.visits;
  // Minimum place counts serve the uniform schedule. Extra places neither add charging time
  // nor let a vehicle exceed the power of its module.
  const powers = new Set([ceiling]);
  for (let power = m.moduleKW; power < ceiling; power += m.moduleKW) powers.add(power);
  for (let power = m.optimisationStepKW; power < ceiling; power += m.optimisationStepKW) powers.add(power);
  for (const inputKW of powers) {
    const config = { waitPlaces, dockPlaces, inputKW };
    const installed = estimate(config);
    const annualEnergyBound = Math.min(upperDailyKWh, inputKW * effectiveHours * m.wirelessEfficiency) * m.workDays;
    const npvBound = (annualEnergyBound * (tariff - gridUsefulCost) - installed.maintenance - installed.otherAnnual) * annuity - installed.capex;
    if (npvBound < (best?.result.money.npv ?? 0) - epsilon) continue;
    const result = evaluate(input, config, tariff);
    if (result.service.served !== input.visits || result.money.carrierNPV < -epsilon || result.money.npv < -epsilon) continue;
    if (!best || result.money.npv > best.result.money.npv + epsilon ||
      (Math.abs(result.money.npv - best.result.money.npv) <= epsilon && inputKW < best.config.inputKW)) {
      best = { config, result };
    }
  }
  return best;
}

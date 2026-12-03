import { annuity, charging, estimate, freight, initialInputs, sizing, type TerminalInputs } from './freightEconomy';

export const chainPilotInput = initialInputs;
const pilotGridKW = 600;
export const powerExpansionVisits = [70, 106, 170, 220, 270, 320] as const;

export function chainSite(input: TerminalInputs) {
  const scaledGridKW = pilotGridKW * input.visits / chainPilotInput.visits;
  const powerBlocks = 1 + powerExpansionVisits.filter(threshold => input.visits >= threshold).length;
  const installedGridKW = powerBlocks * freight.equipment.blockKW;
  const config = sizing(input, Math.min(scaledGridKW, installedGridKW));
  return { config, costs: estimate(config), service: charging(input, config) };
}

const pilot = chainSite(chainPilotInput);

export type ChargingAlternative = 'new' | 'existing';

export const pilotTerms = {
  gridRate: 8.89,
  hybridRate: 14.30,
  visitsPerTruck: 5,
  wiredCapex: 15_240_000,
  wiredMaintenance: 450_000,
  marginPerHour: 1000,
  productiveShare: 0.925,
  modulePrice: 235_250,
  receiverPrice: 240_000,
  receiverInstall: 60_000,
  operatorReceiverShare: 0.5,
  equipmentMarginPercent: 7,
  royalty: 0.85,
  installationBase: 500_000,
  installationIncludedModules: 6,
  installationExtraModule: 75_000,
  payrollMonthly: 600_000,
  developmentMonths: 3,
  deploymentMonths: 1,
  developerSupportAnnual: 100_000,
} as const;

export function discountCashFlows(cashFlows: readonly number[], discount: number) {
  let cumulative = 0;
  return cashFlows.map((cash, year) => {
    const factor = (1 + discount) ** -year;
    const presentValue = cash * factor;
    cumulative += presentValue;
    return { year, cash, factor, presentValue, cumulative };
  });
}

export function evaluateChain(alternative: ChargingAlternative = 'new', site = pilot) {
  const { service, costs } = site;
  const terms = pilotTerms;
  const annualKWh = service.terminalEnergyKWh;
  const trucks = Math.ceil(service.served / terms.visitsPerTruck);
  const usesCharging = annualKWh > 0;
  const receiverEquipment = usesCharging ? trucks * terms.receiverPrice : 0;
  const receiverInstallation = usesCharging ? trucks * terms.receiverInstall : 0;
  const receiverCapex = receiverEquipment + receiverInstallation;
  const operatorReceivers = receiverCapex * terms.operatorReceiverShare;
  const carrierReceivers = receiverCapex - operatorReceivers;
  const wiredCapex = usesCharging && alternative === 'new' ? terms.wiredCapex : 0;
  const annualRouteKWh = service.routeEnergy * service.served * freight.workDays;
  const wiredEnergy = annualRouteKWh / freight.wiredEfficiency * terms.gridRate;
  const wiredMaintenance = usesCharging && alternative === 'new' ? terms.wiredMaintenance : 0;
  const comparisonAnnual = wiredEnergy + wiredMaintenance;

  const annualVisits = service.served * freight.workDays;
  const productiveMinutes = service.savedMinutes * terms.productiveShare;
  const loadedHours = annualVisits * productiveMinutes / 60;
  const extraMargin = loadedHours * terms.marginPerHour;
  const operatorEnergy = annualKWh / freight.wirelessEfficiency * terms.gridRate;
  const operatorAnnual = costs.maintenance + costs.otherAnnual;
  const chargingRevenue = annualKWh * terms.hybridRate;
  const royalties = annualKWh * terms.royalty;

  const moduleSales = costs.places * terms.modulePrice;
  const extraModules = Math.max(0, costs.places - terms.installationIncludedModules);
  const partnerPremium = costs.places > 0 ? terms.installationBase + extraModules * terms.installationExtraModule : 0;
  const partnerWorks = costs.placesBudget - moduleSales + partnerPremium;
  const operatorCapex = costs.capex + partnerPremium + operatorReceivers;
  const equipmentSales = moduleSales + receiverEquipment;
  const equipmentMargin = equipmentSales * terms.equipmentMarginPercent / 100;
  const developmentPayroll = terms.payrollMonthly * terms.developmentMonths;
  const deploymentPayroll = terms.payrollMonthly * terms.deploymentMonths;
  const launchPayroll = developmentPayroll + deploymentPayroll;

  const developerCash = royalties - terms.developerSupportAnnual;
  const operatorCash = chargingRevenue - operatorEnergy - operatorAnnual - royalties;
  const carrierCash = comparisonAnnual - chargingRevenue + extraMargin;

  const forecast = (initial: number, cash: number) =>
    discountCashFlows([initial, ...Array.from({ length: freight.years }, () => cash)], freight.discount);
  const developer = forecast(equipmentMargin - launchPayroll, developerCash);
  const operator = forecast(-operatorCapex, operatorCash);
  const carrier = forecast(wiredCapex - carrierReceivers, carrierCash);
  const developerNPV = developer[freight.years].cumulative;
  const operatorNPV = operator[freight.years].cumulative;
  const carrierNPV = carrier[freight.years].cumulative;
  const totalNPV = developerNPV + operatorNPV + carrierNPV;

  return {
    developer, operator, carrier, developerNPV, operatorNPV, carrierNPV, totalNPV,
    developerCash, operatorCash, carrierCash, carrierNPVPerTruck: trucks ? carrierNPV / trucks : 0,
    trucks, annualKWh, annualRouteKWh, equipmentSales, equipmentMargin, moduleSales, receiverEquipment, receiverInstallation,
    partnerWorks, partnerPremium, operatorCapex, operatorReceivers, carrierReceivers,
    developmentPayroll, deploymentPayroll, launchPayroll, wiredCapex, wiredEnergy,
    wiredMaintenance, operatorEnergy, operatorAnnual, chargingRevenue, extraMargin, loadedHours, productiveMinutes, royalties,
    minimumProductiveMinutes: usesCharging
      ? Math.max(0, (chargingRevenue - comparisonAnnual - carrier[0].cash / annuity) * 60 / (annualVisits * terms.marginPerHour))
      : null,
    operatorMinimumRate: usesCharging ? (operatorEnergy + operatorAnnual + royalties + operatorCapex / annuity) / annualKWh : null,
    carrierMaximumRate: usesCharging ? (comparisonAnnual + extraMargin + carrier[0].cash / annuity) / annualKWh : null,
  };
}

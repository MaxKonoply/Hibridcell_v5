import { annuityFactor, charging, estimate, freight, initialInputs, sizing, type ChargingSettings, type TerminalInputs } from './freightEconomy';

export const chainPilotInput = initialInputs;
export type ChargingAlternative = 'new' | 'existing';

export const commercialDefaults = {
  hybridRate: 14.10,
  visitsPerTruck: 5,
  marginPerHour: 1000,
  productiveShare: 0.925,
  operatorReceiverShare: 0.5,
  equipmentMarginPercent: 7,
  royalty: 0.85,
  wiredChargingHours: 18,
  years: freight.years,
  discount: freight.discount,
};
export type CommercialSettings = typeof commercialDefaults;

const { placeBudget, ...siteCosts } = freight.equipment;
const modulePrice = 235_250;
export const budgetDefaults = {
  ...siteCosts,
  wiredStationPrice: 2_200_000,
  wiredStationInstall: 480_000,
  wiredConnectionForThree: 2_600_000,
  wiredDesign: 3_000_000,
  wiredMaintenancePerStation: 150_000,
  modulePrice,
  receiverPrice: 210_000,
  receiverInstall: 50_000,
  installationBase: 500_000,
  installationIncludedModules: 6,
  installationExtraModule: 75_000,
  payrollMonthly: 600_000,
  developmentMonths: 3,
  deploymentMonths: 1,
  developerSupportAnnual: 100_000,
  worksPerPlace: placeBudget - modulePrice,
};
export type BudgetSettings = typeof budgetDefaults;

const operatorGridRate = 8.50;
const carrierGridRate = 9.50;

export const pilotTerms = { ...commercialDefaults, ...budgetDefaults };

export function chainSite(input: TerminalInputs, settings: ChargingSettings = freight, budget = budgetDefaults) {
  const scaledGridKW = settings.gridAt100Visits * input.visits / 100;
  const config = sizing(input, scaledGridKW, settings);
  const costs = estimate(config, {
    ...budget,
    placeBudget: budget.modulePrice + budget.worksPerPlace,
    blockKW: settings.blockKW,
  });
  return { config, costs, service: charging(input, config, input.visits, settings), settings, budget };
}

const pilot = chainSite(chainPilotInput);

export function discountCashFlows(cashFlows: readonly number[], discount: number) {
  let cumulative = 0;
  return cashFlows.map((cash, year) => {
    const factor = (1 + discount) ** -year;
    const presentValue = cash * factor;
    cumulative += presentValue;
    return { year, cash, factor, presentValue, cumulative };
  });
}

export function evaluateChain(alternative: ChargingAlternative = 'new', site = pilot, terms = commercialDefaults) {
  const { service, costs, settings, budget } = site;
  const annuity = annuityFactor(terms.years, terms.discount);
  const annualKWh = service.terminalEnergyKWh;
  const trucks = Math.ceil(service.served / terms.visitsPerTruck);
  const usesCharging = annualKWh > 0;
  const receiverEquipment = usesCharging ? trucks * budget.receiverPrice : 0;
  const receiverInstallation = usesCharging ? trucks * budget.receiverInstall : 0;
  const receiverCapex = receiverEquipment + receiverInstallation;
  const operatorReceivers = receiverCapex * terms.operatorReceiverShare;
  const carrierReceivers = receiverCapex - operatorReceivers;
  const dailyWiredKWh = trucks * terms.visitsPerTruck * service.need;
  const energyPerWiredStation = settings.wiredInputKW * settings.wiredEfficiency * terms.wiredChargingHours;
  const wiredStations = Math.ceil(dailyWiredKWh / energyPerWiredStation);
  const wiredBuildCost = wiredStations > 0
    ? budget.wiredDesign + wiredStations * (budget.wiredStationPrice + budget.wiredStationInstall + budget.wiredConnectionForThree / 3)
    : 0;
  const avoidsBuildingWired = usesCharging && alternative === 'new';
  const wiredCapex = avoidsBuildingWired ? wiredBuildCost : 0;
  const annualRouteKWh = service.routeEnergy * service.served * settings.workDays;
  const wiredEnergy = annualRouteKWh / settings.wiredEfficiency * carrierGridRate;
  const wiredMaintenanceAnnual = wiredStations * budget.wiredMaintenancePerStation;
  const wiredMaintenance = avoidsBuildingWired ? wiredMaintenanceAnnual : 0;
  const comparisonAnnual = wiredEnergy + wiredMaintenance;

  const annualVisits = service.served * settings.workDays;
  const productiveMinutes = service.savedMinutes * terms.productiveShare;
  const loadedHours = annualVisits * productiveMinutes / 60;
  const extraMargin = loadedHours * terms.marginPerHour;
  const operatorEnergy = annualKWh / settings.wirelessEfficiency * operatorGridRate;
  const operatorAnnual = costs.maintenance + costs.otherAnnual;
  const chargingRevenue = annualKWh * terms.hybridRate;
  const royalties = annualKWh * terms.royalty;

  const moduleSales = costs.places * budget.modulePrice;
  const extraModules = Math.max(0, costs.places - budget.installationIncludedModules);
  const partnerPremium = costs.places > 0 ? budget.installationBase + extraModules * budget.installationExtraModule : 0;
  const partnerWorks = costs.placesBudget - moduleSales + partnerPremium;
  const operatorCapex = costs.capex + partnerPremium + operatorReceivers;
  const equipmentSales = moduleSales + receiverEquipment;
  const equipmentMargin = equipmentSales * terms.equipmentMarginPercent / 100;
  const developmentPayroll = budget.payrollMonthly * budget.developmentMonths;
  const deploymentPayroll = budget.payrollMonthly * budget.deploymentMonths;
  const launchPayroll = developmentPayroll + deploymentPayroll;

  const developerCash = royalties - budget.developerSupportAnnual;
  const operatorCash = chargingRevenue - operatorEnergy - operatorAnnual - royalties;
  const carrierCash = comparisonAnnual - chargingRevenue + extraMargin;

  const forecast = (initial: number, cash: number) =>
    discountCashFlows([initial, ...Array.from({ length: terms.years }, () => cash)], terms.discount);
  const developer = forecast(equipmentMargin - launchPayroll, developerCash);
  const operator = forecast(-operatorCapex, operatorCash);
  const carrier = forecast(wiredCapex - carrierReceivers, carrierCash);
  const developerNPV = developer[terms.years].cumulative;
  const operatorNPV = operator[terms.years].cumulative;
  const carrierNPV = carrier[terms.years].cumulative;
  const totalNPV = developerNPV + operatorNPV + carrierNPV;

  return {
    developer, operator, carrier, developerNPV, operatorNPV, carrierNPV, totalNPV,
    developerCash, operatorCash, carrierCash, carrierNPVPerTruck: trucks ? carrierNPV / trucks : 0,
    trucks, annualKWh, annualRouteKWh, equipmentSales, equipmentMargin, moduleSales, receiverEquipment, receiverInstallation,
    partnerWorks, partnerPremium, operatorCapex, operatorReceivers, carrierReceivers,
    developmentPayroll, deploymentPayroll, launchPayroll, wiredCapex, wiredEnergy,
    wiredStations, dailyWiredKWh, energyPerWiredStation, wiredBuildCost, wiredMaintenanceAnnual,
    wiredMaintenance, operatorEnergy, operatorAnnual, chargingRevenue, extraMargin, loadedHours, productiveMinutes, royalties,
    minimumProductiveMinutes: usesCharging && terms.marginPerHour > 0
      ? Math.max(0, (chargingRevenue - comparisonAnnual - carrier[0].cash / annuity) * 60 / (annualVisits * terms.marginPerHour))
      : null,
    operatorMinimumRate: usesCharging ? (operatorEnergy + operatorAnnual + royalties + operatorCapex / annuity) / annualKWh : null,
    carrierMaximumRate: usesCharging ? (comparisonAnnual + extraMargin + carrier[0].cash / annuity) / annualKWh : null,
  };
}

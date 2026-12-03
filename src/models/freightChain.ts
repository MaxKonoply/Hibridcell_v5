import { annuity, charging, estimate, freight, initialInputs, sizing, type TerminalInputs } from './freightEconomy';

export const chainPilotInput: TerminalInputs = { ...initialInputs, manualGrid: 480 };

export function chainSite(input: TerminalInputs) {
  const config = sizing(input);
  return { config, costs: estimate(config), service: charging(input, config) };
}

const pilot = chainSite(chainPilotInput);

export type ChargingAlternative = 'new' | 'existing';

export type ChainInputs = {
  alternative: ChargingAlternative;
  gridRate: number;
  wiredGridRate: number;
  hybridRate: number;
  visitsPerTruck: number;
  wiredCapex: number;
  wiredMaintenance: number;
  existingWiredMaintenance: number;
  freedMinutes: number;
  productivePercent: number;
  marginPerHour: number;
  equipmentSales: number | null;
  equipmentMarginPercent: number;
  licence: number;
  royalty: number;
  developerInvestment: number;
  developerAnnual: number;
  developmentPayrollMonthly: number;
  otherPayrollMonthly: number;
  payrollSharePercent: number;
};

export const initialChain: ChainInputs = {
  alternative: 'new',
  gridRate: 8.89,
  wiredGridRate: 8.89,
  hybridRate: 16,
  visitsPerTruck: 5,
  wiredCapex: 3 * (2_200_000 + 480_000) + pilot.costs.connection + pilot.costs.design,
  wiredMaintenance: 450_000,
  existingWiredMaintenance: 0,
  freedMinutes: 25,
  productivePercent: 100,
  marginPerHour: 1000,
  equipmentSales: null,
  equipmentMarginPercent: 7,
  licence: 0,
  royalty: 1,
  developerInvestment: 0,
  developerAnnual: 100_000,
  developmentPayrollMonthly: 0,
  otherPayrollMonthly: 0,
  payrollSharePercent: 100,
};

export function discountCashFlows(cashFlows: readonly number[], discount: number) {
  let cumulative = 0;
  return cashFlows.map((cash, year) => {
    const factor = (1 + discount) ** -year;
    const presentValue = cash * factor;
    cumulative += presentValue;
    return { year, cash, factor, presentValue, cumulative };
  });
}

export function evaluateChain(input: ChainInputs, site = pilot) {
  const { service, costs } = site;
  const annualKWh = service.terminalEnergyKWh;
  const trucks = Math.ceil(service.served / input.visitsPerTruck);
  const usesCharging = annualKWh > 0;
  const receiverCapex = usesCharging ? trucks * freight.equipment.receiver : 0;
  const wiredCapex = usesCharging && input.alternative === 'new' ? input.wiredCapex : 0;
  const wiredEnergy = annualKWh / freight.wiredEfficiency * input.wiredGridRate;
  const wiredMaintenance = usesCharging
    ? input.alternative === 'new' ? input.wiredMaintenance : input.existingWiredMaintenance
    : 0;
  const comparisonAnnual = wiredEnergy + wiredMaintenance;

  const freedHours = annualKWh / freight.targetKWh * input.freedMinutes / 60;
  const loadedHours = freedHours * input.productivePercent / 100;
  const extraMargin = loadedHours * input.marginPerHour;
  const operatorEnergy = annualKWh / freight.wirelessEfficiency * input.gridRate;
  const operatorAnnual = costs.maintenance + costs.otherAnnual;
  const chargingRevenue = annualKWh * input.hybridRate;
  const royalties = annualKWh * input.royalty;

  const companyPayrollMonthly = input.developmentPayrollMonthly + input.otherPayrollMonthly;
  const projectPayrollAnnual = companyPayrollMonthly * input.payrollSharePercent / 100 * 12;
  const developerCash = royalties - input.developerAnnual - projectPayrollAnnual;
  const operatorCash = chargingRevenue - operatorEnergy - operatorAnnual - royalties;
  const carrierCash = comparisonAnnual - chargingRevenue + extraMargin;

  const equipmentBudget = costs.modules + costs.cabinets + costs.inverters + receiverCapex;
  const equipmentSales = Math.min(input.equipmentSales ?? equipmentBudget, equipmentBudget);
  const equipmentMargin = equipmentSales * input.equipmentMarginPercent / 100;
  const developerInitial = equipmentMargin + input.licence - input.developerInvestment;
  const operatorInitial = -costs.capex - input.licence;
  const carrierInitial = wiredCapex - receiverCapex;

  const forecast = (initial: number, cash: number) =>
    discountCashFlows([initial, ...Array.from({ length: freight.years }, () => cash)], freight.discount);
  const developer = forecast(developerInitial, developerCash);
  const operator = forecast(operatorInitial, operatorCash);
  const carrier = forecast(carrierInitial, carrierCash);
  const developerNPV = developer[freight.years].cumulative;
  const operatorNPV = operator[freight.years].cumulative;
  const carrierNPV = carrier[freight.years].cumulative;
  const totalNPV = developerNPV + operatorNPV + carrierNPV;

  return {
    developer, operator, carrier, developerNPV, operatorNPV, carrierNPV, totalNPV,
    developerCash, operatorCash, carrierCash, carrierNPVPerTruck: trucks ? carrierNPV / trucks : 0,
    trucks, annualKWh, equipmentBudget, equipmentSales, receiverCapex, wiredCapex, wiredEnergy,
    wiredMaintenance, comparisonAnnual, operatorEnergy, operatorAnnual, chargingRevenue,
    extraMargin, freedHours, loadedHours, royalties, equipmentMargin,
    companyPayrollMonthly, projectPayrollAnnual,
    developerPayrollLimitMonthly: (royalties - input.developerAnnual + developerInitial / annuity) / 12,
    operatorMinimumRate: usesCharging ? (operatorEnergy + operatorAnnual + royalties - operatorInitial / annuity) / annualKWh : null,
    carrierMaximumRate: usesCharging ? (comparisonAnnual + extraMargin + carrierInitial / annuity) / annualKWh : null,
    carrierMinimumHourlyMargin: loadedHours > 0
      ? Math.max(0, (chargingRevenue - comparisonAnnual - carrierInitial / annuity) / loadedHours)
      : null,
  };
}

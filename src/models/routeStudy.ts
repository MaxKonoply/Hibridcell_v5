/** Independent constant delivered-power route scenario. Power is at the battery. */
export interface RouteStudySettings {
 deliveredPowerKw:number;
 speedKmh:number;
 activePercent:number;
 routeLengthKm:number;
 targetEnergyKwh:number;
 stationaryPowerKw:number;
 loadingOverlapMinutes?:number;
 /** Compatibility with scenarios that used the full-overlap switch. */
 overlapsLoading?:boolean;
 batteryKwh?:number;
 initialSoc?:number;
 consumptionKwh100Km?:number;
 roadTariff?:number|null;
 stationTariff?:number|null;
 hourCost?:number|null;
}
export const DEFAULT_ROUTE_STUDY:RouteStudySettings={deliveredPowerKw:200,speedKmh:80,activePercent:70,routeLengthKm:11.4,targetEnergyKwh:20,stationaryPowerKw:150,batteryKwh:400,initialSoc:20,consumptionKwh100Km:110,roadTariff:null,stationTariff:null,hourCost:null};
export const ROUTE_STUDY_LIMITS={deliveredPowerKw:1000,speedKmh:150,activePercent:100,routeLengthKm:200,targetEnergyKwh:500,stationaryPowerKw:1000,batteryKwh:1000,initialSoc:100,consumptionKwh100Km:300} as const;
export function normaliseRouteStudy(input:RouteStudySettings):RouteStudySettings {
 const safe=(key:keyof typeof ROUTE_STUDY_LIMITS)=>typeof input[key]==='number'&&Number.isFinite(input[key])?Math.min(ROUTE_STUDY_LIMITS[key],Math.max(key==='batteryKwh'?1:0,input[key]!)):DEFAULT_ROUTE_STUDY[key]!;
 const price=(value:number|null|undefined)=>typeof value==='number'&&Number.isFinite(value)?Math.min(1000000,Math.max(0,value)):null;
 const loadingOverlapMinutes=typeof input.loadingOverlapMinutes==='number'&&Number.isFinite(input.loadingOverlapMinutes)?Math.max(0,input.loadingOverlapMinutes):undefined;
 return {deliveredPowerKw:safe('deliveredPowerKw'),speedKmh:safe('speedKmh'),activePercent:safe('activePercent'),routeLengthKm:safe('routeLengthKm'),targetEnergyKwh:safe('targetEnergyKwh'),stationaryPowerKw:safe('stationaryPowerKw'),loadingOverlapMinutes,overlapsLoading:input.overlapsLoading===true,batteryKwh:safe('batteryKwh'),initialSoc:safe('initialSoc'),consumptionKwh100Km:safe('consumptionKwh100Km'),roadTariff:price(input.roadTariff),stationTariff:price(input.stationTariff),hourCost:price(input.hourCost)};
}
export function routeStudy(input:RouteStudySettings) {
 const settings=normaliseRouteStudy(input);
 const {deliveredPowerKw:power,speedKmh:speed,activePercent,routeLengthKm:length,targetEnergyKwh:target,stationaryPowerKw:stationary}=settings;
 const fraction=activePercent/100,activeLengthKm=length*fraction;
 const receivedEnergyKwh=speed>0?power*activeLengthKm/speed:0;
 const unmetEnergyKwh=Math.max(0,target-receivedEnergyKwh);
 // kWh × km/h ÷ kW = km. Null explicitly denotes an unattainable moving-route target.
 const targetActiveLengthKm=target===0?0:power>0&&speed>0?target*speed/power:null;
 const targetRouteLengthKm=target===0?0:targetActiveLengthKm!==null&&fraction>0?targetActiveLengthKm/fraction:null;
 const capacity=settings.batteryKwh!,initialEnergy=capacity*settings.initialSoc!/100;
 const driveEnergyKwh=speed>0?settings.consumptionKwh100Km!*length/100:0;
 // Uniformly distributed charging is a route-average estimate, not a section schedule.
 const acceptedEnergyKwh=Math.min(receivedEnergyKwh,Math.max(0,capacity-initialEnergy+driveEnergyKwh));
 const deficitKwh=Math.max(0,driveEnergyKwh-initialEnergy-acceptedEnergyKwh);
 const needsInitialReserve=length>0&&driveEnergyKwh>0&&initialEnergy===0;
 const routeFeasible=speed>0&&deficitKwh<1e-9&&!needsInitialReserve;
 const endSoc=100*Math.min(capacity,Math.max(0,initialEnergy+acceptedEnergyKwh-driveEnergyKwh))/capacity;
 const endSocWithoutRoad=100*Math.max(0,initialEnergy-driveEnergyKwh)/capacity;
 const withoutRoadFeasible=speed>0&&initialEnergy>=driveEnergyKwh&&!needsInitialReserve;
 const usefulEnergyKwh=Math.min(acceptedEnergyKwh,target);
 const equivalentMinutes=stationary>0?usefulEnergyKwh/stationary*60:null;
 const targetStationMinutes=stationary>0?target/stationary*60:null;
 const loadingMinutes=settings.loadingOverlapMinutes??(settings.overlapsLoading?(targetStationMinutes??0):0);
 // In both alternatives, top-ups at the station can use the same loading window.
 const savedMinutes=equivalentMinutes===null||targetStationMinutes===null?null:Math.min(equivalentMinutes,Math.max(0,targetStationMinutes-loadingMinutes));
 const moneyKnown=settings.roadTariff!==null&&settings.stationTariff!==null&&settings.hourCost!==null;
 const savings=moneyKnown&&savedMinutes!==null&&routeFeasible?usefulEnergyKwh*(settings.stationTariff!-settings.roadTariff!)+savedMinutes*settings.hourCost!/60:null;
 const maxPremiumPerKwh=settings.hourCost!==null&&savedMinutes!==null&&usefulEnergyKwh>0&&routeFeasible?savedMinutes*settings.hourCost!/(60*usefulEnergyKwh):null;
 return {settings,activeLengthKm,receivedEnergyKwh,unmetEnergyKwh,avoidedMinutes:savedMinutes??0,targetActiveLengthKm,targetRouteLengthKm,moving:speed>0,stationaryComparisonAvailable:stationary>0,driveEnergyKwh,acceptedEnergyKwh,deficitKwh,needsInitialReserve,routeFeasible,endSoc,endSocWithoutRoad,withoutRoadFeasible,usefulEnergyKwh,equivalentMinutes,targetStationMinutes,savedMinutes,savings,maxPremiumPerKwh,remainingTargetKwh:Math.max(0,target-acceptedEnergyKwh)};
}

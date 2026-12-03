import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_ROUTE_STUDY,routeStudy} from '../src/models/routeStudy.ts';
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test('coursework route converts kW and hours to kWh and active length to total length',()=>{
 const r=routeStudy(DEFAULT_ROUTE_STUDY);
 close(r.activeLengthKm,7.98);close(r.receivedEnergyKwh,19.95);close(r.unmetEnergyKwh,.05);
 close(r.avoidedMinutes,7.98);close(r.targetActiveLengthKm!,8);close(r.targetRouteLengthKm!,8/.7);
});
test('energy scales with length and power, inversely with speed and linearly with active fraction',()=>{
 const base=routeStudy(DEFAULT_ROUTE_STUDY).receivedEnergyKwh;
 for(const patch of [{routeLengthKm:22.8},{deliveredPowerKw:400},{speedKmh:40}])close(routeStudy({...DEFAULT_ROUTE_STUDY,...patch}).receivedEnergyKwh,base*2);
 close(routeStudy({...DEFAULT_ROUTE_STUDY,activePercent:35}).receivedEnergyKwh,base/2);
});
test('avoided minutes are capped by target energy and vanish for overlapping loading',()=>{
 const settings={...DEFAULT_ROUTE_STUDY,routeLengthKm:100};
 close(routeStudy(settings).avoidedMinutes,8);close(routeStudy({...settings,overlapsLoading:true}).avoidedMinutes,0);
 assert.equal(routeStudy(settings).unmetEnergyKwh,0);
});
test('Partial overlap compares time outside loading for both charging alternatives',()=>{
 const settings={...DEFAULT_ROUTE_STUDY,routeLengthKm:12,roadTariff:15,stationTariff:15,hourCost:3000};
 const covered=routeStudy({...settings,loadingOverlapMinutes:5});
 close(covered.equivalentMinutes!,8);close(covered.savedMinutes!,3);close(covered.savings!,150);
 const topUp=routeStudy({...settings,targetEnergyKwh:30,deliveredPowerKw:100,loadingOverlapMinutes:5});
 close(topUp.equivalentMinutes!,4.2);close(topUp.savedMinutes!,4.2);
 close(routeStudy({...settings,loadingOverlapMinutes:15}).savedMinutes!,0);
});
test('zero speed, power, active fraction and station power have explicit finite outcomes',()=>{
 for(const patch of [{speedKmh:0},{deliveredPowerKw:0},{activePercent:0}]){
  const r=routeStudy({...DEFAULT_ROUTE_STUDY,...patch});assert.equal(r.receivedEnergyKwh,0);assert.equal(r.targetRouteLengthKm,null);assert.equal(r.avoidedMinutes,0);
 }
 const station=routeStudy({...DEFAULT_ROUTE_STUDY,stationaryPowerKw:0});assert.equal(station.avoidedMinutes,0);assert.equal(station.stationaryComparisonAvailable,false);
 const noTarget=routeStudy({...DEFAULT_ROUTE_STUDY,targetEnergyKwh:0,deliveredPowerKw:0,activePercent:0,speedKmh:0});assert.equal(noTarget.targetRouteLengthKm,0);assert.equal(noTarget.unmetEnergyKwh,0);
});
test('nonfinite input falls back to defaults and finite input is bounded',()=>{
 const r=routeStudy({...DEFAULT_ROUTE_STUDY,deliveredPowerKw:NaN,speedKmh:Infinity,routeLengthKm:-5,activePercent:300,targetEnergyKwh:-1,stationaryPowerKw:1e20});
 assert.equal(r.settings.deliveredPowerKw,200);assert.equal(r.settings.speedKmh,80);assert.equal(r.settings.activePercent,100);assert.equal(r.settings.routeLengthKm,0);assert.equal(r.settings.stationaryPowerKw,1000);assert.equal(r.settings.targetEnergyKwh,0);
 for(const value of Object.values(r))if(typeof value==='number')assert.ok(Number.isFinite(value));
});

test('battery accounting reconciles road energy, consumption and useful capacity',()=>{
 const r=routeStudy(DEFAULT_ROUTE_STUDY);
 close(r.driveEnergyKwh,12.54);
 close(r.endSoc,(80+19.95-12.54)/4);
 close(r.endSocWithoutRoad,(80-12.54)/4);
 const full=routeStudy({...DEFAULT_ROUTE_STUDY,initialSoc:100,deliveredPowerKw:1000});
 close(full.endSoc,100);close(full.acceptedEnergyKwh,full.driveEnergyKwh);
 const short=routeStudy({...DEFAULT_ROUTE_STUDY,initialSoc:1,deliveredPowerKw:0});
 assert.equal(short.routeFeasible,false);assert.ok(short.deficitKwh>0);assert.equal(short.endSoc,0);
 const empty=routeStudy({...DEFAULT_ROUTE_STUDY,initialSoc:0});
 assert.equal(empty.needsInitialReserve,true);assert.equal(empty.routeFeasible,false);
});
test('station comparison keeps optional tariffs unknown and uses equal useful energy',()=>{
 assert.equal(routeStudy(DEFAULT_ROUTE_STUDY).savings,null);
 const r=routeStudy({...DEFAULT_ROUTE_STUDY,roadTariff:20,stationTariff:15,hourCost:3000});
 close(r.maxPremiumPerKwh!,20);
 close(r.savings!,r.usefulEnergyKwh*15);
 const loading=routeStudy({...DEFAULT_ROUTE_STUDY,roadTariff:20,stationTariff:15,hourCost:3000,overlapsLoading:true});
 close(loading.savedMinutes!,0);close(loading.maxPremiumPerKwh!,0);
 close(loading.savings!,-5*loading.usefulEnergyKwh);
 const noStation=routeStudy({...DEFAULT_ROUTE_STUDY,stationaryPowerKw:0,roadTariff:20,stationTariff:15,hourCost:3000});
 assert.equal(noStation.savings,null);assert.equal(noStation.equivalentMinutes,null);
});

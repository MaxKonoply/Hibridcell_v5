import {validatePhysics} from './scenarios';
import {DEFAULT_WEATHER,airTemperature,effectiveGap,type WeatherSettings} from './weather';
import type {PhysicalSettings} from './physics';

export interface SavedTransmission {
  settings:PhysicalSettings;
  environment?:WeatherSettings & {baseGap:number;temperatureBeforeHeat:number};
}

export interface SavedComparison extends SavedTransmission {
  id:number;
  name:string;
  energy:number;
  grid:number;
  blocked:number;
  kind:'forecast'|'run';
  start?:number;
  end?:number;
  duration?:number;
}

export function captureTransmission(settings:PhysicalSettings, weather:WeatherSettings, baseGap:number, temperatureBeforeHeat=settings.ambient):SavedTransmission {
  return {settings:{...settings},environment:{...weather,...(weather.airTemperatureC===undefined?{}:{airTemperatureC:airTemperature(weather)}),baseGap,temperatureBeforeHeat}};
}

export function restoreTransmission(record:SavedTransmission) {
  const settings=validatePhysics(record.settings);
  const env=record.environment;
  const legacy={settings,weather:{...DEFAULT_WEATHER},temperatureBeforeHeat:settings.ambient,weatherKnown:false};
  if(!env || !['clear','snow','rain','reagents','heat'].includes(env.mode)) return legacy;
  if(!Number.isFinite(env.baseGap) || env.baseGap<100 || env.baseGap>350 ||
    !Number.isFinite(env.snowMm) || env.snowMm<0 || env.snowMm>350-env.baseGap ||
    Math.abs(effectiveGap(env.baseGap,env)-settings.gap)>1e-6) return legacy;
  const temperatureBeforeHeat=Number.isFinite(env.temperatureBeforeHeat)
    ?Math.max(-20,Math.min(80,env.temperatureBeforeHeat))
    :settings.ambient;
  const weather:WeatherSettings={mode:env.mode,snowMm:env.snowMm};
  if(env.airTemperatureC!==undefined)weather.airTemperatureC=airTemperature(env);
  return {settings:{...settings,gap:env.baseGap},weather,temperatureBeforeHeat,weatherKnown:true};
}

export function readComparisons(text:string|null):SavedComparison[] {
  try {
    const data:SavedComparison[]=JSON.parse(text??'[]');
    if(!Array.isArray(data))return [];
    return data.filter(record=>{
      try {
        validatePhysics(record.settings);
        return typeof record.name==='string'&&record.name.length<100&&Number.isSafeInteger(record.id)&&record.id>0&&
          (record.kind==='forecast'||record.kind==='run')&&Number.isInteger(record.blocked)&&record.blocked>=-1&&record.blocked<8&&
          [record.energy,record.grid].every(value=>Number.isFinite(value)&&value>=0);
      } catch {return false;}
    }).slice(-6);
  } catch {return [];}
}

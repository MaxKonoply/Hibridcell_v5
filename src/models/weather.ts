export type WeatherMode = 'clear' | 'snow' | 'rain' | 'reagents' | 'heat';
export interface WeatherSettings { mode: WeatherMode; snowMm: number; airTemperatureC?: number; }
export const AIR_TEMPERATURE={min:-35,max:35,initial:20} as const;
export const DEFAULT_WEATHER: WeatherSettings = {mode:'clear',snowMm:0,airTemperatureC:AIR_TEMPERATURE.initial};
export const WEATHER_LABELS: Record<WeatherMode,string> = {clear:'Сухо',snow:'Зима',rain:'Дождь',reagents:'Реагенты',heat:'Жара'};
export function airTemperature(weather:WeatherSettings){
 const t=weather.airTemperatureC;
 return typeof t==='number'&&Number.isFinite(t)?Math.min(AIR_TEMPERATURE.max,Math.max(AIR_TEMPERATURE.min,Math.round(t))):AIR_TEMPERATURE.initial;
}
export function temperatureSuggestion(t:number):'snow'|'heat'|null {
 if(t<=0)return 'snow';
 if(t>=25)return 'heat';
 return null;
}
export const formatTemperature=(t:number)=>t<0?'−'+Math.abs(t):t>0?'+'+t:'0';
export function snowLift(weather: WeatherSettings) { return weather.mode==='snow'?weather.snowMm:0; }
export function effectiveGap(baseGap:number,weather:WeatherSettings) { return baseGap+snowLift(weather); }

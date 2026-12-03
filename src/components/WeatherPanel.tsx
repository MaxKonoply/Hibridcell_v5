import {CloudRain, Snowflake, Sun, Droplets, CloudSun} from 'lucide-react';
import {Slider,Metric,format} from './Controls';
import {windingResistance,type ElectricalResult} from '../models/physics';
import {AIR_TEMPERATURE,WEATHER_LABELS,formatTemperature,temperatureSuggestion,type WeatherSettings} from '../models/weather';

export function WeatherPanel({weather,onChange,airC,onAirChange,baseGap,totalGap,temperature,onTemperature,energy,referenceEnergy,sample,referenceSample,pending,onInspect,onDiagnostic,module}:{
 weather:WeatherSettings;onChange:(next:WeatherSettings)=>void;airC:number;onAirChange:(n:number)=>void;baseGap:number;totalGap:number;temperature:number;onTemperature:(n:number)=>void;
 energy:number;referenceEnergy:number;sample:ElectricalResult;referenceSample:ElectricalResult;pending:boolean;onInspect:()=>void;onDiagnostic:(leak:boolean)=>void;module:boolean;
}){
 const modes=[['clear',CloudSun],['snow',Snowflake],['rain',CloudRain],['reagents',Droplets],['heat',Sun]] as const;
 const heat=weather.mode==='heat';
 const snow=weather.mode==='snow';
 const reagents=weather.mode==='reagents';
 const wet=weather.mode==='rain'||reagents;
 const showThermal=heat||temperature!==20;
 const suggestion=temperatureSuggestion(airC);
 const warmReagents=reagents&&suggestion==='heat';
 const change=energy-referenceEnergy;
 return <div className="weather-panel">
  <section className="weather-air">
   <Slider label="Температура воздуха" value={airC} min={AIR_TEMPERATURE.min} max={AIR_TEMPERATURE.max} unit="°C" onChange={onAirChange}/>
   <div className="weather-air-scale" aria-hidden="true"><span>{formatTemperature(AIR_TEMPERATURE.min)}°</span><span>0°</span><span>{formatTemperature(AIR_TEMPERATURE.max)}°</span></div>
  </section>
  <div className="weather-options" role="group" aria-label="Условия эксплуатации">{modes.map(([mode,Icon])=>{
   const suggested=mode===suggestion&&weather.mode!==mode;
   const winterOption=mode==='reagents'&&suggestion==='snow'&&!reagents;
   return <button key={mode} className={suggested?'weather-suggested':winterOption?'weather-winter-option':undefined} aria-pressed={weather.mode===mode}
    aria-label={suggested?WEATHER_LABELS[mode]+', подходит по температуре':winterOption?'Реагенты, зимний сценарий':undefined}
    onClick={()=>{if(weather.mode!==mode)onChange({...weather,mode,snowMm:0});}}><Icon size={20} aria-hidden="true"/><span>{WEATHER_LABELS[mode]}</span></button>;
  })}</div>
  {warmReagents?<p className="weather-suggestion weather-unusual hint">Реагенты в жару · нестандартный сценарий.</p>:
   suggestion&&weather.mode!==suggestion&&!(reagents&&suggestion==='snow')&&
    <p className="weather-suggestion hint">{suggestion==='snow'?'Для холода: зима или реагенты.':'Для этой температуры подойдёт «Жара».'}</p>}
  {snow&&<>
   <Slider label="Снег под колёсами" value={weather.snowMm} min={0} max={Math.max(0,Math.min(60,350-baseGap))} unit="мм" onChange={snowMm=>onChange({...weather,snowMm})}/>
   <dl className="readings"><div><dt>Зазор без снега</dt><dd>{format(baseGap,0)} мм</dd></div><div><dt>Со снегом</dt><dd>{format(totalGap,0)} мм</dd></div></dl>
   <div className="weather-actions"><button className="outline-button" disabled={!weather.snowMm} onClick={()=>onChange({...weather,snowMm:0})}>Очистить полосу</button>{!module&&<button className="quiet-button" onClick={onInspect}>Показать зазор</button>}</div>
  </>}
  {wet&&
   <div className="weather-actions"><button className="outline-button" onClick={()=>onDiagnostic(false)}>Исправная оболочка</button><button className="outline-button" onClick={()=>onDiagnostic(true)}>Протечка</button></div>
  }
  <section className="weather-windings">
   <Slider label="Температура обмоток" value={temperature} min={-20} max={80} unit="°C" onChange={onTemperature}/>
  </section>
  {showThermal&&<>
   <div className="thermal-comparison">
    <div className="thermal-comparison-head"><span>При совмещении катушек</span><span>20 °C</span><strong>{format(temperature,0)} °C</strong></div>
    <div><span>Сопротивление, Ом</span><span>{format(windingResistance(20),3)}</span><strong>{format(windingResistance(temperature),3)}</strong></div>
    <div><span>Обе обмотки · потери, Вт</span><span>{pending?'—':format(referenceSample.copperLoss*1000,0)}</span><strong>{pending?'—':format(sample.copperLoss*1000,0)}</strong></div>
    <div><span>КПД, %</span><span>{pending?'—':format(referenceSample.efficiency,1)}</span><strong>{pending?'—':format(sample.efficiency,1)}</strong></div>
   </div>
   {heat&&<button className="outline-button full-width" onClick={onInspect}>{module?'Рассмотреть обмотку':'Показать катушки'}</button>}
  </>}
  {!module&&(heat||snow)&&<section className="weather-result"><h3>Энергия за проезд</h3><div className="analysis-metrics"><Metric label="Текущие условия" value={pending?'—':format(energy,3)} unit="Вт·ч"/><Metric label={heat?'При 20 °C':'После уборки'} value={pending?'—':format(referenceEnergy,3)} unit="Вт·ч"/></div><p className="hint">{pending?'Расчёт…':(Math.abs(change)<.0005?'Без изменения энергии':(change>0?'+':'')+format(change,3)+' Вт·ч')} · участок 11,8 м</p></section>}
  <div className="weather-notes">
   {snow&&<details><summary>Как учитывается снег</summary><p className="hint">Слой снега под колёсами увеличивает зазор между катушками. При 0 мм полоса очищена.</p></details>}
   {wet&&<details><summary>Условия опыта</summary><p className="hint">Сценарий протечки задаётся вручную. Температуру и проводимость раствора между барьерами можно изменить в диагностике.</p></details>}
   <details><summary>Как температура влияет на расчёт</summary><p className="hint">При нагреве обмоток растут сопротивление и потери. Температура воздуха подсказывает сценарий, а температура обмоток задаётся отдельно.</p></details>
  </div>
 </div>;
}

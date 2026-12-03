import {useState} from 'react';
import {BatteryCharging,ChevronDown,Route,RotateCcw,Zap} from 'lucide-react';
import {Slider,format} from './Controls';
import {DEFAULT_ROUTE_STUDY,ROUTE_STUDY_LIMITS,routeStudy,type RouteStudySettings} from '../models/routeStudy';
import './routeStudy.css';

const routeControls=[
 {key:'routeLengthKm',label:'Длина участка',step:.01,unit:'км'},
 {key:'activePercent',label:'Доля участка с зарядкой',unit:'%'},
 {key:'speedKmh',label:'Скорость',unit:'км/ч'},
 {key:'deliveredPowerKw',label:'Мощность в батарею',step:10,unit:'кВт'},
] as const;

const vehicleControls=[
 {key:'batteryKwh',label:'Полезная ёмкость',min:1,step:1,unit:'кВт·ч'},
 {key:'initialSoc',label:'Заряд на въезде',unit:'%'},
 {key:'consumptionKwh100Km',label:'Средний расход',unit:'кВт·ч/100 км'},
 {key:'targetEnergyKwh',label:'Сколько энергии нужно получить',step:.5,unit:'кВт·ч'},
] as const;

const tariffs=[
 {key:'roadTariff',label:'Тариф полосы',max:200,step:.1,unit:'₽/кВт·ч'},
 {key:'stationTariff',label:'Тариф станции',max:200,step:.1,unit:'₽/кВт·ч'},
 {key:'hourCost',label:'Стоимость простоя',max:50000,step:50,unit:'₽/ч'},
] as const;

function ChargeLevel({label,value,accent=false}:{label:string;value:number|null;accent?:boolean}){
 return <li className={accent?'route-charge-accent':undefined}>
  <div><span>{label}</span><strong>{value===null?'—':format(value,1)+' %'}</strong></div>
  <div className="route-charge-track" aria-hidden="true"><i style={{transform:`scaleX(${(value??0)/100})`}}/></div>
 </li>;
}

export function RouteStudy(){
 const [draft,setDraft]=useState<RouteStudySettings>({...DEFAULT_ROUTE_STUDY});
 const result=routeStudy(draft),s=result.settings;
 const loadingMinutes=s.loadingOverlapMinutes??0;
 const loadingLimit=Math.max(30,Math.ceil(Math.max(loadingMinutes,result.targetStationMinutes??0)/10)*10);
 const change=(key:keyof RouteStudySettings,value:number)=>setDraft(previous=>({...previous,[key]:value}));
 const withRoad=result.routeFeasible?result.endSoc:null;
 const withoutRoad=result.withoutRoadFeasible?result.endSocWithoutRoad:null;
 const delta=withRoad!==null&&withoutRoad!==null?withRoad-withoutRoad:null;
 const hasTariff=tariffs.some(({key})=>s[key]!=null);
 const status=!result.moving?'Увеличьте скорость для расчёта.':result.needsInitialReserve?'Для въезда нужен запас энергии.':
  !result.routeFeasible?`Для проезда не хватает ${format(result.deficitKwh,2)} кВт·ч.`:
  !result.withoutRoadFeasible?'Без зарядной полосы нужен запас энергии.':null;
 return <section className="route-study" aria-labelledby="route-study-title">
  <header className="route-header">
   <h2 id="route-study-title">Грузовой маршрут</h2>
   <button className="quiet-button route-reset" onClick={()=>setDraft({...DEFAULT_ROUTE_STUDY})}><RotateCcw size={15} aria-hidden="true"/>Сбросить</button>
  </header>
  <div className="route-layout">
   <section className="panel route-result" aria-label="Энергия маршрута и заряд">
    <div className="route-result-head">
     <div className="route-result-symbol"><Zap size={21} aria-hidden="true"/></div>
     <div><span>От зарядной полосы</span><strong>{result.moving?format(result.acceptedEnergyKwh,2):'—'} <small>кВт·ч</small></strong></div>
    </div>
    <dl className="route-summary">
     <div><dt>До цели</dt><dd>{!result.moving?'—':result.remainingTargetKwh<.001?'Цель достигнута':`${format(result.remainingTargetKwh,2)} кВт·ч`}</dd></div>
     <div><dt>Длина для цели</dt><dd>{result.targetRouteLengthKm===null?'—':`${format(result.targetRouteLengthKm,2)} км`}</dd></div>
    </dl>
    <div className="route-strip">
     <div className="route-strip-track" aria-hidden="true"><i style={{transform:`scaleX(${s.routeLengthKm?s.activePercent/100:0})`}}/></div>
     <div className="route-strip-label"><span><i aria-hidden="true"/>{format(result.activeLengthKm,2)} км с зарядкой</span><span>{format(s.routeLengthKm,2)} км всего</span></div>
    </div>
    <section className="route-charge">
     <div className="route-charge-title"><h3>Заряд батареи</h3>{delta!==null&&delta>0&&<span aria-label={`Разница ${format(delta,1)} процентного пункта`}>+{format(delta,1)} п. п.</span>}</div>
     <ul>
      <ChargeLevel label="На въезде" value={s.initialSoc!}/>
      <ChargeLevel label="На выезде с полосой" value={withRoad} accent/>
      <ChargeLevel label="На выезде без полосы" value={withoutRoad}/>
     </ul>
     <p className="route-consumption">На движение <strong>{result.moving?format(result.driveEnergyKwh,2)+' кВт·ч':'—'}</strong></p>
     {status&&<p className="route-status" role="status">{status}</p>}
    </section>
   </section>

   <section className="panel route-controls" aria-label="Параметры маршрута и тягача">
    <div className="route-control-group">
     <h3><Route size={17} aria-hidden="true"/>Участок</h3>
     {routeControls.map(({key,...control})=><Slider key={key} {...control} value={s[key]} min={0} max={ROUTE_STUDY_LIMITS[key]} onChange={value=>change(key,value)}/>)}
    </div>
    <div className="route-control-group">
     <h3><BatteryCharging size={17} aria-hidden="true"/>Тягач</h3>
     {vehicleControls.map(({key,...control})=><Slider key={key} {...control} value={s[key]!} min={'min' in control?control.min:0} max={ROUTE_STUDY_LIMITS[key]} onChange={value=>change(key,value)}/>)}
    </div>
   </section>

   <details className="panel route-comparison">
    <summary><span>Сравнение со станцией</span><ChevronDown size={17} aria-hidden="true"/></summary>
    <div className="route-station-body">
     <dl className="route-station-metrics">
      <div><dt>Эквивалент на станции</dt><dd>{result.equivalentMinutes===null||!result.moving?'—':format(result.equivalentMinutes,2)+' мин'}</dd></div>
      <div><dt>Время, сэкономленное на остановке</dt><dd>{result.savedMinutes===null||!result.routeFeasible?'—':format(result.savedMinutes,2)+' мин'}</dd></div>
      <div><dt>Пополнить до цели</dt><dd>{!result.moving?'—':format(result.remainingTargetKwh,2)+' кВт·ч'}</dd></div>
     </dl>
     <div className="route-station-controls">
      <Slider label="Мощность станции в батарею" value={s.stationaryPowerKw} min={0} max={1000} step={10} unit="кВт" onChange={value=>change('stationaryPowerKw',value)}/>
      <Slider label="Зарядка во время погрузки" value={loadingMinutes} min={0} max={loadingLimit} unit="мин" onChange={value=>change('loadingOverlapMinutes',value)}/>
     </div>
     <details className="route-tariffs">
      <summary><span>Тарифы и простой</span><ChevronDown size={15} aria-hidden="true"/></summary>
      <div className="route-price-fields">{tariffs.map(({key,...control})=><Slider key={key} {...control} value={s[key]??null} min={0} onChange={value=>change(key,value)}/>)}</div>
      <dl className="route-station-metrics route-price-metrics">
       <div><dt>Экономия за проезд</dt><dd>{result.savings===null?'—':format(result.savings,0)+' ₽'}</dd></div>
       <div><dt>Допустимая доплата</dt><dd>{result.maxPremiumPerKwh===null?'—':format(result.maxPremiumPerKwh,2)+' ₽/кВт·ч'}</dd></div>
      </dl>
      {hasTariff&&<button className="quiet-button" onClick={()=>setDraft(previous=>({...previous,roadTariff:null,stationTariff:null,hourCost:null}))}>Очистить тарифы</button>}
     </details>
    </div>
   </details>
  </div>
 </section>;
}

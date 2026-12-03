import {useId,useMemo,useState,type Dispatch,type SetStateAction} from 'react';
import {ChevronDown,SlidersHorizontal,Pause,Play,RotateCcw,ShieldCheck,ShieldAlert,Zap} from 'lucide-react';
import {Chart} from './Chart';
import {Metric,Slider,format} from './Controls';
import {DiagnosticSequence} from './DiagnosticSequence';
import {scenarioInfo,type DiagnosticSettings,type DiagnosticState,type Scenario} from '../models/diagnostics';
import {ROUTE,routeEnergy,type makeLink,type PhysicalSettings} from '../models/physics';

export const statusText={normal:'Норма',warning:'Сигнал выше фона',blocked:'Включение запрещено',danger:'Нарушение изоляции',fault:'Канал неисправен'};
export const tripText={moisture:'Подтверждено превышение проводимости',insulation:'Сработал независимый контроль изоляции',channel:'Не пройдена проверка измерительного канала'};
const parameters=[
 {key:'conductivity',label:'Проводимость воды при 20 °C',min:1,max:1000,unit:'мкСм/см'},
 {key:'temperature',label:'Температура жидкости между барьерами',min:5,max:45,unit:'°C'},
 {key:'threshold',label:'Порог проводимости',min:5,max:100,unit:'мкСм'},
 {key:'delay',label:'Выдержка времени',min:.5,max:5,step:.5,unit:'с'},
] as const;

interface DriveImpact {
 settings:PhysicalSettings;
 link:ReturnType<typeof makeLink>;
 pending:boolean;
 error:boolean;
 batteryWh:number;
}

function DiagnosticImpact({impact,target}:{impact:DriveImpact;target:string}){
 const [open,setOpen]=useState(false);
 const id=useId();
 const {settings,link,pending,error,batteryWh}=impact;
 const before=useMemo(()=>open&&!pending&&!error&&settings.speed>0?routeEnergy(settings,-1,link).batteryWh:null,[open,pending,error,settings,link]);
 const reduction=before===null||before<=0?null:Math.round(Math.max(0,(before-batteryWh)/before*1000))/10;
 return <div className="diagnostic-impact">
  <button className="quiet-button diagnostic-impact-trigger" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(value=>!value)}>
   <Zap size={16} aria-hidden="true"/>{open?'Скрыть влияние на проезд':'Показать влияние на проезд'}<ChevronDown size={15} aria-hidden="true"/>
  </button>
  <div id={id} hidden={!open} className="diagnostic-impact-body">
   {before===null?<p className="hint" role="status">{error?'Расчёт временно недоступен.':pending?'Обновляем расчёт…':'Задайте скорость проезда в разделе «Система».'}</p>:<>
    <dl className="impact-values">
     <div><dt>Все секции работают</dt><dd>{format(before,3)} <small>Вт·ч</small></dd></div>
     <div><dt>Секция {target} отключена</dt><dd>{format(batteryWh,3)} <small>Вт·ч</small></dd></div>
    </dl>
    <p className="impact-context"><span>{format(ROUTE,1)} м · {format(settings.speed,0)} км/ч</span>{reduction!==null&&<strong>{reduction>0?'−':''}{format(reduction,1)} % энергии</strong>}</p>
   </>}
  </div>
 </div>;
}

export function DiagnosticWorkspace({state,settings,applied,setSettings,scenario,nextScenario,setScenario,selected,target,running,history,start,toggle,impact}:{
 state:DiagnosticState;
 settings:DiagnosticSettings;
 applied:DiagnosticSettings;
 setSettings:Dispatch<SetStateAction<DiagnosticSettings>>;
 scenario:Scenario;
 nextScenario:Scenario;
 setScenario:(value:Scenario)=>void;
 selected:string;
 target:string;
 running:boolean;
 history:{x:number;y:number}[];
 start:()=>void;
 toggle:()=>void;
 impact?:DriveImpact;
}){
 const [showMeasurement,setShowMeasurement]=useState(false);
 const measurementId=useId();
 const begun=running||state.time>0;
 const live=begun?applied:settings;
 const pendingSettings=begun&&parameters.some(({key})=>settings[key]!==applied[key]);
 const finished=state.time>=60;
 const canResume=state.time>0&&!finished&&nextScenario===scenario;
 const level=state.blocked?'bad':state.status==='warning'?'warning':'';
 const section=state.time?target:selected;
 const stage=running?'Идёт опыт':finished?'Опыт завершён':state.time?'Пауза':'Готово к запуску';
 const StatusIcon=state.blocked||state.status==='warning'?ShieldAlert:ShieldCheck;
 const activeScenario=begun?scenario:nextScenario;

 return <div className="diagnostic-workspace">
   <div className="diagnostic-topline">
   <div className="diagnostic-status" data-level={level} role="status">
    <StatusIcon size={21} aria-hidden="true"/>
    <div>
     <strong>{state.blocked?'Включение запрещено':statusText[state.status]}</strong>
     {state.tripReason&&<p>{tripText[state.tripReason]}.</p>}
    </div>
   </div>
    <button id={measurementId+'-trigger'} className="quiet-button measurement-toggle" onClick={()=>setShowMeasurement(open=>!open)} aria-expanded={showMeasurement} aria-controls={measurementId}><SlidersHorizontal size={15} aria-hidden="true"/>Измерение<ChevronDown size={13} aria-hidden="true"/></button>
   </div>
   <div id={measurementId} hidden={!showMeasurement} className="diagnostic-measurement" aria-label="Измерение" onKeyDown={event=>{
    if(event.key==='Escape'){event.stopPropagation();setShowMeasurement(false);document.getElementById(measurementId+'-trigger')?.focus();}
   }}>
    {showMeasurement&&<>
     <section className="diagnostic-settings" aria-label="Настройки измерения">
      {parameters.map(({key,...parameter})=><Slider key={key} {...parameter} value={settings[key]} onChange={value=>setSettings(previous=>({...previous,[key]:value}))}/>)}
     </section>
     {pendingSettings&&<p className="hint measurement-note" role="status">Настройки вступят в силу при новом запуске.</p>}
     <section className="diagnostic-channel">
      <h3>Показания канала</h3>
      <dl className="diagnostic-readings-list">
       <div><dt>Сопротивление</dt><dd>{state.measurementValid?format(state.resistance,3)+' МОм':'—'}</dd></div>
       <div><dt>Ёмкость</dt><dd>{state.measurementValid?format(state.capacitance,2)+' пФ':'—'}</dd></div>
       <div><dt>Ток</dt><dd>{state.currentUa===null?'—':format(state.currentUa,3)+' мкА'}</dd></div>
       <div><dt>Фаза</dt><dd>{state.phaseDeg===null?'—':format(state.phaseDeg,2)+'°'}</dd></div>
      </dl>
      <p className="measurement-signal">Измерительный сигнал · 1 кГц · 0,1 В RMS</p>
     </section>
    </>}
   </div>
   {impact&&<DiagnosticImpact key={target} impact={impact} target={target}/>}
   <div className="diagnostic-values" role="group" aria-label="Показания опыта">
    <Metric label="Проводимость" value={state.measurementValid?format(state.g,2):'—'} unit="мкСм" accent/>
    <Metric label="Порог" value={format(live.threshold,0)} unit="мкСм"/>
    <Metric label="Выдержка" value={format(Math.min(state.timer,live.delay),1)+' / '+format(live.delay,1)} unit="с"/>
   </div>
   <div className="diagnostic-overview">
    <section className="diagnostic-setup" aria-label="Условия опыта">
     <label className="scenario-field">
      <span className="scenario-select">
       <select aria-label="Сценарий опыта" value={nextScenario} onChange={event=>setScenario(event.target.value as Scenario)}>
        {Object.entries(scenarioInfo).map(([id,info])=><option key={id} value={id}>{info.name}</option>)}
       </select>
       <ChevronDown size={16} aria-hidden="true"/>
      </span>
     </label>
     <p className="hint diagnostic-description">{scenarioInfo[nextScenario].description}</p>
     {begun&&(nextScenario!==scenario||pendingSettings)&&<p className="hint diagnostic-description">Изменения вступят в силу при новом запуске.</p>}
     <div className="diagnostic-actions">
      <button className="primary-button" onClick={running||canResume?toggle:start}>
       {running?<Pause size={16} aria-hidden="true"/>:<Play size={16} aria-hidden="true"/>}
       {running?'Пауза':canResume?'Продолжить':state.time?'Начать заново':'Начать опыт'}
      </button>
      {state.time>0&&(running||canResume)&&<button className="icon-button" aria-label="Начать опыт заново" title="Начать опыт заново" onClick={start}><RotateCcw size={17} aria-hidden="true"/></button>}
     </div>
     <dl className="diagnostic-meta">
      <div><dt>{stage} · {section}</dt><dd>{format(Math.min(state.time,60),1)} с</dd></div>
     </dl>
    </section>
    <section className="diagnostic-chart" aria-labelledby="diagnostic-chart-title">
     <h3 id="diagnostic-chart-title">Проводимость во времени</h3>
     <Chart series={[{name:scenarioInfo[activeScenario].name,color:'var(--chart-main)',data:history}]} xLabel="Время, с" yLabel="Проводимость, мкСм" threshold={live.threshold} compact empty={running?'Собираем первые показания…':'Запустите опыт, чтобы увидеть график.'} height={120}/>
    </section>
   </div>
   <details className="instrument-disclosure" open>
    <summary>Срабатывание защиты<ChevronDown size={16} aria-hidden="true"/></summary>
    <DiagnosticSequence state={state} settings={live} scenario={activeScenario}/>
   </details>

 </div>;
}

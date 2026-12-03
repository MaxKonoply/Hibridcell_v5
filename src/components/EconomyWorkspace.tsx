import {useMemo,useState,type Dispatch,type SetStateAction} from 'react';
import {ChevronDown} from 'lucide-react';
import {Chart} from './Chart';
import {GlassPanel} from './Glass';
import {Metric,NumberInput,Slider,format} from './Controls';
import {DEFAULT_ECONOMICS,economics,type EconomicSettings} from '../models/economics';

const factorControls={
 failureRate:{label:'Отказы на 100 модулей в год',unit:'',min:0,max:15,step:.1},
 detectable:{label:'Отказы, выявленные заранее',unit:'%',min:0,max:100,step:1},
 avoidable:{label:'Предотвращение после выявления',unit:'%',min:0,max:100,step:1},
 premium:{label:'Доплата за модуль с диагностикой',unit:'₽/модуль',min:0,max:1e6,step:1000},
 falseCallsPerModuleYear:{label:'Ложные вызовы на модуль в год',unit:'',min:0,max:2,step:.01},
} as const;
type Factor=keyof typeof factorControls;

const costControls=[
 ['emergency','Аварийный ремонт','₽/случай',1000],
 ['planned','Плановый ремонт','₽/случай',1000],
 ['downtime','Аварийный простой','₽/случай',1000],
 ['maintenance','Обслуживание диагностики','₽/модуль/год',100],
 ['inspection','Проверка по ложному вызову','₽/вызов',500],
] as const;

const groups=[
 ['sensitivity','Чувствительность'],
 ['costs','Затраты'],
 ['scope','Масштаб и срок'],
] as const;

export function EconomyWorkspace({settings:s,setSettings,open,onClose}:{settings:EconomicSettings;setSettings:Dispatch<SetStateAction<EconomicSettings>>;open:boolean;onClose:()=>void}){
 const [group,setGroup]=useState<(typeof groups)[number][0]>('sensitivity');
 const [factor,setFactor]=useState<Factor>('failureRate');
 const money=useMemo(()=>economics(s),[s]);
 const factorConfig=factorControls[factor];
 const difference=useMemo(()=>money.npv-economics({...s,[factor]:DEFAULT_ECONOMICS[factor]}).npv,[money.npv,s,factor]);
 const smallDelta=Math.abs(difference)<1000;
 const shownDelta=Math.sign(difference)*Math.round(Math.abs(difference)/(smallDelta?1:1000));
 const sensitivity=useMemo(()=>Array.from({length:31},(_,i)=>({x:i*.5,y:economics({...s,failureRate:i*.5}).npv/1000})),[s]);
 const change=(key:keyof EconomicSettings,v:number)=>setSettings(prev=>prev[key]===v?prev:{...prev,[key]:v});
 const threshold=Number.isFinite(money.threshold);
 return <div className="economy-dashboard">
  <section className="panel content-panel economy-summary">
   <div className="section-heading"><div><h2>Экономика диагностики</h2><p className="hint">Эффект от добавления диагностики · {s.years} {s.years===1?'год':s.years>=2&&s.years<=4?'года':'лет'}</p></div></div>
   <div className="analysis-metrics">
    <Metric label="Доплата за модули с диагностикой" value={format(money.capex/1000,0)} unit="тыс. ₽"/>
    <Metric label={money.annualNet<0?'Дополнительные расходы за год':'Экономия за год'} value={format(Math.abs(money.annualNet)/1000,0)} unit="тыс. ₽/год"/>
    <Metric label="NPV за выбранный срок" value={format(money.npv/1000,0)} unit="тыс. ₽" accent/>
   </div>
  </section>
  <div className="two-columns economy-charts">
   <section className="panel content-panel">
    <h3>Накопленный эффект</h3>
    <Chart series={[{name:'NPV',color:'var(--chart-main)',data:money.timeline.map(p=>({x:p.year,y:p.value/1000}))}]} xLabel="Год" yLabel="NPV, тыс. ₽" threshold={0} height={156} compact/>
   </section>
   <section className="panel content-panel">
    <h3>Влияние частоты отказов</h3>
    <Chart series={[{name:'NPV на выбранном горизонте',color:'var(--chart-alt)',data:sensitivity}]} marker={{x:s.failureRate,label:'Текущая частота'}} xLabel="Отказов / 100 модулей в год" yLabel="NPV, тыс. ₽" threshold={0} height={156} compact
     plotNote={<div className="economy-threshold">
      <span>Порог безубыточности</span>
      <strong>{threshold?`${format(money.threshold,2)} на 100 модулей в год`:'Нет в этом сценарии'}</strong>
     </div>}/>
   </section>
  </div>
  <GlassPanel id="tool-economics" title="Допущения" open={open} onClose={onClose} placement="edge">
   <div className="economy-assumptions">
    <div className="segmented economy-assumption-tabs" role="group" aria-label="Группа допущений">
     {groups.map(([id,label])=><button key={id} aria-pressed={group===id} onClick={()=>setGroup(id)}>{label}</button>)}
    </div>
    {group==='sensitivity'&&<section className="economy-factor" aria-label="Анализ чувствительности">
     <label className="scenario-field">
      <span>Параметр</span>
      <span className="scenario-select">
       <select value={factor} onChange={event=>setFactor(event.target.value as Factor)}>
        {(Object.keys(factorControls) as Factor[]).map(key=><option key={key} value={key}>{factorControls[key].label}</option>)}
       </select>
       <ChevronDown size={15} aria-hidden="true"/>
      </span>
     </label>
     <Slider key={factor} {...factorConfig} label="Значение параметра" value={s[factor]} onChange={v=>change(factor,v)}/>
     <dl className="economy-factor-result">
      <div><dt>Исходное значение</dt><dd>{format(DEFAULT_ECONOMICS[factor],factor==='falseCallsPerModuleYear'?2:0)} {factorConfig.unit}</dd></div>
      <div><dt>Изменение NPV</dt><dd>{shownDelta>0?'+':''}{format(shownDelta||0,0)} {smallDelta?'₽':'тыс. ₽'}</dd></div>
     </dl>
    </section>}
    {group==='costs'&&<section className="economy-parameter-list economy-costs" aria-label="Затраты">
     {costControls.map(([key,label,unit,step])=><NumberInput key={key} label={label} value={s[key]} step={step} unit={unit} onChange={v=>change(key,v)}/>)}
    </section>}
    {group==='scope'&&<section className="economy-parameter-list economy-scope" aria-label="Масштаб и срок">
     <NumberInput label="Количество модулей" value={s.count} min={1} max={10000} unit="шт." onChange={v=>change('count',Math.round(v))}/>
     <NumberInput label="Горизонт" value={s.years} min={1} max={30} unit="лет" onChange={v=>change('years',Math.round(v))}/>
     <Slider label="Дисконтирование" value={s.discount} min={0} max={25} unit="%" onChange={v=>change('discount',v)}/>
    </section>}
   </div>
  </GlassPanel>
 </div>;
}

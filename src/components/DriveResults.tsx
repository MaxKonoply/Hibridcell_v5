import {useId,useMemo,useState} from 'react';
import {ChevronDown,Pause,Play,Plus,X} from 'lucide-react';
import {Chart,type ChartSeries} from './Chart';
import {Metric,format} from './Controls';
import {ROUTE,routeEnergy,type PhysicalSettings,type makeLink} from '../models/physics';
import type {useSimulation} from '../hooks/useSimulation';
import type {SavedComparison} from '../models/comparison';
import {WEATHER_LABELS} from '../models/weather';

interface Props {
  sim:ReturnType<typeof useSimulation>;
  settings:PhysicalSettings;
  blocked:number;
  journey:ReturnType<typeof routeEnergy>;
  link:ReturnType<typeof makeLink>;
  pending:boolean;
  error:boolean;
  lateralPower:ChartSeries['data'];
  lateralEfficiency:ChartSeries['data'];
  saved:SavedComparison[];
  onSave:()=>void;
  onRestore:(record:SavedComparison)=>void;
  onRemove:(id:number)=>void;
}

export function DriveResults({sim,settings,blocked,journey,link,pending,error,lateralPower,lateralEfficiency,saved,onSave,onRestore,onRemove}:Props){
  const [metric,setMetric]=useState<'power'|'energy'>('power');
  const [view,setView]=useState<'compare'|'offset'|null>(null);
  const [offsetMetric,setOffsetMetric]=useState<'power'|'efficiency'>('power');
  const detailId=useId();
  const done=sim.position>=ROUTE/2;
  const hasRun=sim.time>0;
  const hasChart=sim.history.length>1;
  const efficiency=journey.gridWh?journey.batteryWh/journey.gridWh*100:0;
  const delay=settings.activationDelayMs??0;
  const lost=useMemo(()=>pending||!delay?0:Math.max(0,routeEnergy({...settings,activationDelayMs:0},blocked,link).batteryWh-journey.batteryWh),[pending,delay,settings,blocked,link,journey]);
  const action=sim.running?'Пауза':done?'Проехать заново':hasRun?'Продолжить':'Начать проезд';
  const go=<button className="primary-button" disabled={pending||error} onClick={sim.toggle}>
    {sim.running?<Pause size={16} aria-hidden="true"/>:<Play size={16} aria-hidden="true"/>}{action}
  </button>;
  const series:ChartSeries[]=metric==='power'?[
    {name:'В батарею',color:'var(--chart-main)',data:sim.history.map(p=>({x:p.time,y:p.power}))},
    {name:'Из сети',color:'var(--chart-alt)',dashed:true,data:sim.history.map(p=>({x:p.time,y:p.grid}))},
  ]:[{name:'В батарею',color:'var(--chart-main)',data:sim.history.map(p=>({x:p.time,y:p.energy}))}];
  return <div className="drive-results">
    <section className="panel content-panel drive-forecast" aria-label="Прогноз на весь участок">
      <div className="section-heading">
        <div><h2>Прогноз на весь участок</h2><p className="hint">{format(ROUTE,1)} м · {settings.speed} км/ч</p></div>
        <button className="quiet-button" disabled={pending||error} onClick={()=>{onSave();setView('compare');}}><Plus size={17} aria-hidden="true"/>Сохранить сценарий</button>
      </div>
      <div className="analysis-metrics">
        <Metric label="В батарею" value={pending?'—':format(journey.batteryWh,2)} unit="Вт·ч" accent/>
        <Metric label="Из сети" value={pending?'—':format(journey.gridWh,2)} unit="Вт·ч"/>
        <Metric label="Средний КПД" value={pending||!journey.gridWh?'—':format(efficiency)} unit="%"/>
        <Metric label="Время проезда" value={format(journey.duration,2)} unit="с"/>
      </div>
      {delay>0&&!pending&&<p className="hint drive-delay">Потери энергии из-за задержки включения: {format(lost,2)} Вт·ч.</p>}
    </section>

    <section className="panel content-panel drive-chart" aria-label="График проезда">
      <div className="section-heading drive-chart-heading">
        <div><h2>График проезда</h2><p className="hint">{hasRun?`${format(sim.time,2)} с · ${format(sim.energy,2)} Вт·ч в батарее`:'Показания симуляции'}</p></div>
        <div className="drive-chart-actions">
          <div className="parameter-tabs" role="group" aria-label="Показатель графика">
            <button aria-pressed={metric==='power'} onClick={()=>setMetric('power')}>Мощность</button>
            <button aria-pressed={metric==='energy'} onClick={()=>setMetric('energy')}>Энергия</button>
          </div>
          {hasChart&&go}
        </div>
      </div>
      {hasChart?<Chart series={series} xLabel="Время, с" yLabel={metric==='power'?'Мощность, кВт':'Энергия, Вт·ч'} height={180}/>
        :<div className="drive-chart-empty">{go}{sim.running&&<span className="hint" role="status">Собираем показания…</span>}</div>}
      <div className="drive-detail-actions">
        <button className="quiet-button" aria-controls={detailId} aria-expanded={view==='compare'} onClick={()=>setView(view==='compare'?null:'compare')}>Сравнить{saved.length>0&&<span className="drive-count">{saved.length}</span>}<ChevronDown size={16} aria-hidden="true"/></button>
        <button className="quiet-button" aria-controls={detailId} aria-expanded={view==='offset'} onClick={()=>setView(view==='offset'?null:'offset')}>Влияние смещения<ChevronDown size={16} aria-hidden="true"/></button>
      </div>
      <div id={detailId} hidden={!view} className="drive-detail">
        {view==='offset'&&<>
          <div className="parameter-tabs" role="group" aria-label="Показатель при смещении">
            <button aria-pressed={offsetMetric==='power'} onClick={()=>setOffsetMetric('power')}>Мощность</button>
            <button aria-pressed={offsetMetric==='efficiency'} onClick={()=>setOffsetMetric('efficiency')}>КПД</button>
          </div>
          <Chart series={[{name:'В центре секции',color:'var(--chart-main)',data:pending?[]:offsetMetric==='power'?lateralPower:lateralEfficiency}]} xLabel="Смещение, мм" yLabel={offsetMetric==='power'?'В батарею, кВт':'КПД, %'} threshold={offsetMetric==='power'?settings.targetPower:undefined} thresholdLabel="Заданная мощность, кВт" marker={{x:settings.offset,label:'Текущее смещение'}} empty="Пересчёт…" height={160}/>
        </>}
        {view==='compare'&&(saved.length?<div className="comparison-table-wrap">
          <table><thead><tr><th>Сценарий</th><th>Условия</th><th>В батарею</th><th>Действия</th></tr></thead>
            <tbody><tr><td>Текущий прогноз<small>Весь участок</small></td><td>{settings.speed} км/ч · зазор {settings.gap} мм</td><td>{pending?'—':format(journey.batteryWh,2)} Вт·ч</td><td>—</td></tr>
              {[...saved].reverse().map(record=><tr key={record.id}>
                <td>{record.name}<small>{record.kind==='run'?'Пройденный отрезок':'Прогноз'}</small><small>{Number.isFinite(record.start)&&Number.isFinite(record.end)?`${format(record.start!,2)} → ${format(record.end!,2)} м`:'Границы не сохранены'}</small></td>
                <td>{record.settings.speed} км/ч · зазор {record.settings.gap} мм<small>{record.environment?WEATHER_LABELS[record.environment.mode]??'Среда не записана':'Среда не записана'} · смещение {record.settings.offset} мм</small>
                <small>{record.settings.activationDelayMs??0} мс{record.blocked>=0?` · запрет HC–${String(record.blocked+1).padStart(2,'0')}`:''}</small></td>
                <td>{format(record.energy,2)} Вт·ч</td>
                <td><div className="drive-row-actions"><button className="quiet-button" aria-label={`Восстановить условия: ${record.name}`} onClick={()=>onRestore(record)}>Восстановить</button><button className="icon-button" aria-label={`Удалить: ${record.name}`} onClick={()=>onRemove(record.id)}><X size={16} aria-hidden="true"/></button></div></td>
              </tr>)}
            </tbody>
          </table>
        </div>:<p className="hint">Сохраните сценарий, чтобы сравнить его с текущим прогнозом.</p>)}
      </div>
    </section>
  </div>;
}

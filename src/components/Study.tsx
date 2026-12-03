import {useMemo} from 'react';
import {format} from './Controls';
import {initialDiagnostic,stepDiagnostic,scenarioInfo,type DiagnosticSettings,type Scenario} from '../models/diagnostics';
export function DiagnosticComparison({settings}:{settings:DiagnosticSettings}){
 const rows=useMemo(()=>(['normal','rain','leak','noise','danger','channel'] as Scenario[]).map(scenario=>{
  let state=initialDiagnostic(),trip:number|null=null,firstReason:string|null=null;
  for(let i=0;i<600;i++){state=stepDiagnostic(state,.1,scenario,settings);if(trip===null&&state.blocked){trip=state.time;firstReason=state.tripReason;}}
  const outcome=scenario==='leak'?(trip===null?'Влага не обнаружена за 60 с':'Влага обнаружена'):scenario==='noise'?(trip===null?'Помеха отфильтрована':'Ложный запрет от помехи'):scenario==='danger'?(firstReason==='moisture'?'Сначала запрет по влаге':'Независимая защита'):scenario==='channel'?'Самопроверка канала':trip===null?'Запрета нет':'Запрет';
  return {scenario,trip,outcome};
 }),[settings]);
 return <section className="diagnostic-comparison">
  <p className="hint">Контрольные опыты по 60 с при базовых настройках.</p>
  <ul aria-label="Результаты по сценариям">
   {rows.map(row=><li key={row.scenario}>
    <div>
     <strong>{scenarioInfo[row.scenario].name}</strong>
     <span>{row.outcome}</span>
    </div>
    {row.trip!==null&&<span className="comparison-time" aria-label={'Запрет через '+format(row.trip,1)+' с'}>{format(row.trip,1)} с</span>}
   </li>)}
  </ul>
  <p className="hint">Вероятность обнаружения оценивают по экспериментальным данным.</p>
 </section>;
}

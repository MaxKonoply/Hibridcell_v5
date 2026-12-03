import type {DiagnosticSettings,DiagnosticState,Scenario} from '../models/diagnostics';
import {format} from './Controls';

export function DiagnosticSequence({state:s,settings,scenario}:{state:DiagnosticState;settings:DiagnosticSettings;scenario:Scenario}){
 const decision={label:'Решение',value:s.blocked?'Включение запрещено':'Включение разрешено',state:s.blocked?'failed':'waiting'};
 const active=s.time>0&&s.time<60&&!s.blocked;
 const crossed=s.g>=settings.threshold;
 const stages=scenario==='channel'||s.tripReason==='channel'?[
  {label:'Измерительный канал',value:s.measurementValid?'Показания достоверны':'Показания недостоверны',state:s.measurementValid?'waiting':'failed'},
  {label:'Самопроверка',value:s.measurementValid?'Контроль опорной цепи':'Обнаружен отказ',state:s.measurementValid?(active?'current':'waiting'):'failed'},
  decision,
 ]:s.tripReason==='insulation'||scenario==='danger'&&s.tripReason===null?[
  {label:'Силовая изоляция',value:s.tripReason==='insulation'?'Получен сигнал нарушения':'Контроль изоляции',state:s.tripReason==='insulation'?'failed':active?'current':'waiting'},
  {label:'Защита',value:'Независимый сигнал',state:s.tripReason==='insulation'?'done':'waiting'},
  decision,
 ]:[
  {label:'Сигнал',value:s.wet>0?'Смачивание '+Math.round(s.wet*100)+'%':scenario==='noise'&&crossed?'Импульс помехи':'Сухой зазор',state:s.wet>0||crossed?'done':active?'current':'waiting'},
  {label:'Порог',value:crossed?'Достигнут':'Ниже порога',state:crossed?'done':'waiting'},
  {label:'Выдержка',value:format(Math.min(s.timer,settings.delay),1)+' / '+format(settings.delay,1)+' с',state:s.timer>=settings.delay?'done':s.timer>0?'current':'waiting'},
  decision,
 ];
 return <ol className="diagnostic-sequence" aria-label="Срабатывание защиты">{stages.map((stage,i)=><li key={stage.label} className={stage.state} aria-current={stage.state==='current'?'step':undefined}>
  <i aria-hidden="true">{stage.state==='failed'?'×':stage.state==='done'?'✓':i+1}</i>
  <span>{stage.label}<strong>{stage.value}</strong></span>
 </li>)}</ol>;
}

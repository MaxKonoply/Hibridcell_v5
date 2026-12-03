export type Scenario = 'normal'|'rain'|'leak'|'noise'|'danger'|'channel';
export interface DiagnosticSettings { conductivity:number; temperature:number; threshold:number; delay:number; }
export const DEFAULT_DIAGNOSTIC:DiagnosticSettings={conductivity:300,temperature:20,threshold:20,delay:2};
export function acMeasurement(g:number,capacitance:number,frequency=1000,voltage=.1){
 const conductance=g*1e-6,susceptance=2*Math.PI*frequency*capacitance*1e-12;
 return {currentUa:voltage*Math.hypot(conductance,susceptance)*1e6,phaseDeg:Math.atan2(susceptance,conductance)*180/Math.PI};
}
export interface DiagnosticState { time:number;wet:number;g:number;capacitance:number;resistance:number;timer:number;blocked:boolean;status:'normal'|'warning'|'blocked'|'danger'|'fault';measurementValid:boolean;currentUa:number|null;phaseDeg:number|null;tripReason:'moisture'|'insulation'|'channel'|null; }
export const initialDiagnostic=():DiagnosticState=>({time:0,wet:0,g:.02,capacitance:60,resistance:50,timer:0,blocked:false,status:'normal',measurementValid:true,...acMeasurement(.02,60),tripReason:null});
export function stepDiagnostic(prev:DiagnosticState,dt:number,scenario:Scenario,s:DiagnosticSettings):DiagnosticState {
 const time=prev.time+dt,wet=(scenario==='leak'||scenario==='danger')?1-Math.exp(-Math.max(0,time-2)/12):0;
 const sigma=s.conductivity*1e-4*Math.max(.1,1+.02*(s.temperature-20));
 const physicalG=.02+sigma*(20e-6*wet)/.004*1e6;
 const noise=scenario==='noise'&&time>2&&time<2.8?35:0,g=physicalG+noise;
 const capacitance=60+8.854e-12*(80-3)*(20e-6*wet)/.004*1e12;
 const measurementValid=!(scenario==='channel'&&time>=3);
 const timer=measurementValid&&g>=s.threshold?prev.timer+dt:0;
 const danger=scenario==='danger'&&time>=4;
 const tripReason=danger?'insulation':!measurementValid?'channel':prev.tripReason??(timer>=s.delay?'moisture':null);
 const blocked=prev.blocked||tripReason!==null;
 const measured=acMeasurement(g,capacitance);
 return {time,wet,g,capacitance,resistance:1/g,timer,blocked,measurementValid,currentUa:measurementValid?measured.currentUa:null,phaseDeg:measurementValid?measured.phaseDeg:null,tripReason,status:danger?'danger':!measurementValid?'fault':blocked?'blocked':g>=s.threshold*.25?'warning':'normal'};
}
export const scenarioInfo:Record<Scenario,{name:string;description:string}>={
 normal:{name:'Исправная оболочка',description:'Диагностический слой сухой. Измеряется фоновая проводимость.'},
 rain:{name:'Дождь',description:'Вода снаружи. При исправной оболочке диагностический слой остаётся сухим.'},
 leak:{name:'Проникновение влаги',description:'Внешний барьер повреждён. Проводящая влага постепенно соединяет электроды.'},
 noise:{name:'Краткая помеха',description:'Измерительная помеха длится 0,8 с. Выдержка времени может предотвратить ложный запрет.'},
 danger:{name:'Повреждение силовой изоляции',description:'Через 4 с поступает независимый сигнал штатной защиты. Отключение требуется для обоих вариантов модуля.'},
 channel:{name:'Отказ измерительного канала',description:'Через 3 с сценарная проверка опорной цепи выявляет неисправность. Показания становятся недостоверными, включение запрещается.'}
};

import {Thermometer} from 'lucide-react';
import {WeatherPanel} from './components/WeatherPanel';
import {RouteStudy} from './components/RouteStudy';
import {DEFAULT_WEATHER,airTemperature,formatTemperature,snowLift,effectiveGap,type WeatherSettings} from './models/weather';
import {GlassPanel} from './components/Glass';
import {InterfaceMotion} from './components/InterfaceMotion';
import {EconomyWorkspace} from './components/EconomyWorkspace';
import {FreightEconomy} from './components/FreightEconomy';
import {DiagnosticWorkspace,statusText,tripText} from './components/DiagnosticWorkspace';
import {Gauge,MoveHorizontal,Activity,Eye,Camera,ChartNoAxesCombined,Box,ScanLine} from 'lucide-react';
import {DriveResults} from './components/DriveResults';
import {captureTransmission,readComparisons,restoreTransmission,type SavedComparison} from './models/comparison';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDownToLine,ArrowRight,ArrowUpRight,BookOpen,Check,ChevronDown,Crosshair,Layers,Maximize2,Minimize2,Pause,Play,RotateCcw,ShieldCheck,SlidersHorizontal,X} from 'lucide-react';
import {Scene,type CameraView} from './components/Scene';
import {StartupScreen} from './components/StartupScreen';
import {Chart} from './components/Chart';
import {CurrentWaveform} from './components/CurrentWaveform';
import {Metric,RangeControl,Slider,Toggle,format} from './components/Controls';
import {PowerBudget,FieldMap} from './components/Engineering';
import {Methods,type MethodTopic} from './components/Methods';
import {DEFAULT_PHYSICS,MODULES,ROUTE,circuit,mutualInductance,routeEnergy,type PhysicalSettings} from './models/physics';
import {DEFAULT_DIAGNOSTIC,initialDiagnostic,stepDiagnostic,type DiagnosticSettings,type Scenario} from './models/diagnostics';
import {DEFAULT_ECONOMICS,economics,type EconomicSettings} from './models/economics';
import {components,type ComponentId} from './data';
import {useSimulation} from './hooks/useSimulation';
import {useLink} from './hooks/useLink';
type Tab='system'|'module'|'analysis';
const tabFromLocation=():Tab=>location.hash==='#module'?'module':['#results','#analysis'].includes(location.hash)?'analysis':'system';
const sectionName=(i:number)=>'HC–'+String(i+1).padStart(2,'0');
export default function App(){
 const [resultPage,setResultPage]=useState<'drive'|'route'>('drive');
 const [tool,setTool]=useState('');
 const toggleTool=(id:string)=>setTool(v=>v===id?'':id);
 const [tab,setTab]=useState<Tab>(tabFromLocation),[inspector,setInspector]=useState<'drive'|'section'>('drive'),[analysisTab,setAnalysisTab]=useState<'physics'|'economics'|'freight'>('physics');
 const [readyScenes,setReadyScenes]=useState({system:false,module:false});
 const [fallbackVehicle,setFallbackVehicle]=useState(false);
 const scenePending=tab!=='analysis'&&!readyScenes[tab];
 const markSceneReady=useCallback(()=>{
  if(tab!=='analysis')setReadyScenes(previous=>previous[tab]?previous:{...previous,[tab]:true});
 },[tab]);
 useEffect(()=>{const navigate=()=>{setTab(tabFromLocation());setTool('');setFocus(undefined);setView('iso');};window.addEventListener('popstate',navigate);window.addEventListener('hashchange',navigate);return()=>{window.removeEventListener('popstate',navigate);window.removeEventListener('hashchange',navigate);};},[]);
 const [baseSettings,setSettings]=useState<PhysicalSettings>({...DEFAULT_PHYSICS}),[selected,setSelected]=useState(3),[diagTarget,setDiagTarget]=useState(3);
 const [weather,setWeather]=useState<WeatherSettings>({...DEFAULT_WEATHER});
 const gap=effectiveGap(baseSettings.gap,weather);
 const settings=useMemo(()=>({...baseSettings,gap}),[baseSettings,gap]);
 const airC=airTemperature(weather);
 const cleanGeometry=useLink(baseSettings,snowLift(weather)>0);
 const [scenario,setScenario]=useState<Scenario>('normal'),[nextScenario,setNextScenario]=useState<Scenario>('normal'),[diagSettings,setDiagSettings]=useState<DiagnosticSettings>({...DEFAULT_DIAGNOSTIC});
 const [diag,setDiag]=useState(initialDiagnostic),[diagRunning,setDiagRunning]=useState(false),[diagHistory,setDiagHistory]=useState<{x:number;y:number}[]>([{x:0,y:.02}]);
 const [appliedDiagnostic,setAppliedDiagnostic]=useState<DiagnosticSettings>({...DEFAULT_DIAGNOSTIC});
 const dref=useRef(diag),dsettings=useRef({scenario,diagSettings});
 useEffect(()=>{if(!diagRunning)return;let last=performance.now();const id=setInterval(()=>{const now=performance.now(),dt=document.hidden?0:Math.min(.2,(now-last)/1000);last=now;if(!dt)return;const next=stepDiagnostic(dref.current,dt,dsettings.current.scenario,dsettings.current.diagSettings);dref.current=next;setDiag(next);if(next.measurementValid)setDiagHistory(h=>[...h,{x:next.time,y:next.g}].slice(-600));if(next.time>=60)setDiagRunning(false);},100);return()=>clearInterval(id);},[diagRunning]);
 const [importedBlock,setImportedBlock]=useState<number|null>(null);
 const blocked=importedBlock??(diag.blocked?diagTarget:-1),geometry=useLink(settings);
 const sim=useSimulation(settings,blocked,geometry.link,geometry.pending),e=sim.electrical;
 const viewportRef=useRef<HTMLDivElement>(null);
 const [expandedScene,setExpandedScene]=useState(false);
 useEffect(()=>{const sync=()=>setExpandedScene(!!document.fullscreenElement);const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&document.fullscreenElement)void document.exitFullscreen().catch(()=>{});};sync();document.addEventListener('fullscreenchange',sync);window.addEventListener('keydown',escape);return()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',escape);};},[]);
 const toggleFullscreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setNotice('Браузер не разрешил полный экран. Все функции доступны в текущем окне.');}};
 const [roadContext,setRoadContext]=useState(true),[coverSelected,setCoverSelected]=useState(false);
 
 const [follow,setFollow]=useState(false),[technical,setTechnical]=useState(false);
 const [view,setView]=useState<CameraView>('iso'),[cameraReset,setCameraReset]=useState(0),[focus,setFocus]=useState<number|undefined>();
 const [field,setField]=useState(true),[flow,setFlow]=useState(false),[explode,setExplode]=useState(70),[transparent,setTransparent]=useState(false),[cut,setCut]=useState(false),[isolate,setIsolate]=useState(false),[component,setComponent]=useState<ComponentId>('outer'),[mapOpen,setMapOpen]=useState(false);
 useEffect(()=>setCoverSelected(false),[roadContext,isolate]);
 const [eco,setEco]=useState<EconomicSettings>({...DEFAULT_ECONOMICS});
 const [modal,setModal]=useState<MethodTopic|'about'|null>(null),[notice,setNotice]=useState('');
 const [saved,setSaved]=useState<SavedComparison[]>(()=>{try{return readComparisons(localStorage.getItem('hybridcell-comparison-v1'));}catch{return [];}});
 const saveId=useRef(Math.max(0,...saved.map(record=>record.id))+1),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{try{localStorage.setItem('hybridcell-comparison-v1',JSON.stringify(saved));}catch{setNotice('Сравнение не сохранилось в браузере. Используйте экспорт.');}},[saved]);
 const restoreConditions=(record:SavedComparison)=>{
  const restored=restoreTransmission(record);
  sim.reset();
  setSettings(restored.settings);
  setWeather(restored.weather);
  setImportedBlock(record.blocked);
  setDiagRunning(false);
  setNotice(restored.weatherKnown?'Условия передачи и среда восстановлены.':'Условия передачи восстановлены. В записи были только электрические параметры.');
 };
 useEffect(()=>{if(modal){if(!dialog.current?.open)dialog.current?.showModal();}else dialog.current?.close();},[modal]);
 useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(id);},[notice]);
 const journey=useMemo(()=>routeEnergy(settings,blocked,geometry.link),[settings,blocked,geometry.link]);
 const referenceSettings=useMemo(()=>weather.mode==='heat'?{...settings,ambient:20}:baseSettings,[weather.mode,settings,baseSettings]);
 const referenceLink=snowLift(weather)>0?cleanGeometry.link:geometry.link;
 const cleanJourney=useMemo(()=>routeEnergy(referenceSettings,blocked,referenceLink),[referenceSettings,blocked,referenceLink]);
 const heatSample=useMemo(()=>circuit(geometry.link.at(0),geometry.link.l,settings,selected!==blocked),[geometry.link,settings,selected,blocked]);
 const referenceSample=useMemo(()=>circuit(geometry.link.at(0),geometry.link.l,{...settings,ambient:20},selected!==blocked),[geometry.link,settings,selected,blocked]);
 const money=useMemo(()=>economics(eco),[eco]);
 const lateralPoints=useMemo(()=>[...geometry.lateral.slice(1).reverse().map(p=>({...p,offset:-p.offset})),...geometry.lateral],[geometry.lateral]);
 const lateral=useMemo(()=>lateralPoints.map(p=>({offset:p.offset,...circuit(p.m,geometry.link.l,settings)})),[lateralPoints,geometry.link.l,settings]);
 const lateralPower=useMemo(()=>lateral.map(p=>({x:p.offset,y:p.battery})),[lateral]);
 const lateralEfficiency=useMemo(()=>lateral.map(p=>({x:p.offset,y:p.efficiency})),[lateral]);
 const comp=components.find(c=>c.id===component)!;
 const active=!geometry.pending&&e.battery>.001?e.index:-1,transmitting=sim.running?active:-1;
 const selectedM=useMemo(()=>tool==='section'?mutualInductance(geometry.link.segments,[sim.position-MODULES[selected],settings.gap/1000,settings.offset/1000]):0,[tool,geometry.link.segments,sim.position,selected,settings.gap,settings.offset]);
 useEffect(()=>{if(tool!=='charts')setMapOpen(false);},[tool]);
 const update=(key:keyof PhysicalSettings,value:number)=>{
  if(settings[key]===value)return;
  if(sim.time>0){const id=saveId.current++;setSaved(v=>[...v.slice(-5),{id,name:'Проезд '+id,...captureTransmission(settings,weather,baseSettings.gap),energy:sim.energy,grid:sim.gridEnergy,blocked,kind:'run',start:sim.start,end:sim.position,duration:sim.time}]);setNotice('Предыдущий проезд сохранён. Новые условия применены.');}
  sim.seek(sim.position);setSettings(s=>({...s,[key]:key==='gap'?value-snowLift(weather):value}));
 };
 const changeWeather=(next:WeatherSettings)=>{
  if(next.mode===weather.mode&&next.snowMm===weather.snowMm)return;
  if(sim.time>0){const id=saveId.current++;setSaved(v=>[...v.slice(-5),{id,name:'Проезд '+id,...captureTransmission(settings,weather,baseSettings.gap),energy:sim.energy,grid:sim.gridEnergy,blocked,kind:'run',start:sim.start,end:sim.position,duration:sim.time}]);}
  sim.seek(sim.position);
  if(tab==='module'&&next.mode!==weather.mode){
   setIsolate(false);setCut(false);setRoadContext(true);setView('iso');setExplode(70);
   if(next.mode==='heat'){setComponent('coil');setCoverSelected(false);}
  }
  setWeather({...next,snowMm:Math.max(0,Math.min(next.snowMm,350-baseSettings.gap))});
 };
 const weatherDiagnostic=(leak:boolean)=>{changeTab('module');setTool('diagnostic');setNextScenario(leak?'leak':'rain');setDiagRunning(false);setIsolate(false);setCut(false);setExplode(70);setRoadContext(true);setCoverSelected(false);setComponent(leak?'diagnostic':'outer');};
 const startDiagnostic=()=>{dsettings.current={scenario:nextScenario,diagSettings:{...diagSettings}};setAppliedDiagnostic(dsettings.current.diagSettings);setImportedBlock(null);setScenario(nextScenario);setDiagTarget(selected);dref.current=initialDiagnostic();setDiag(dref.current);setDiagHistory([{x:0,y:.02}]);setDiagRunning(true);};
 const chooseComponent=(id:ComponentId)=>{setCoverSelected(false);setComponent(id);if(!cut&&explode===0&&id!=='outer'&&id!=='base'&&id!=='controller')setExplode(70);};
 const chooseSection=useCallback((i:number)=>{setSelected(i);setInspector('section');setTool(openTool=>openTool||'section');},[]);
 const saveScenario=()=>{const id=saveId.current++;setSaved(v=>[...v.slice(-5),{id,name:'Сценарий '+id,...captureTransmission(settings,weather,baseSettings.gap),energy:journey.batteryWh,grid:journey.gridWh,blocked,kind:'forecast',start:-ROUTE/2,end:ROUTE/2,duration:journey.duration}]);setNotice('Сценарий добавлен к сравнению.');};
 const resetAll=()=>{setWeather({...DEFAULT_WEATHER});setImportedBlock(null);sim.reset();setSettings({...DEFAULT_PHYSICS});setSelected(3);setScenario('normal');setNextScenario('normal');setDiagTarget(3);dref.current=initialDiagnostic();setDiag(dref.current);setDiagHistory([{x:0,y:.02}]);setDiagRunning(false);setDiagSettings({...DEFAULT_DIAGNOSTIC});setAppliedDiagnostic({...DEFAULT_DIAGNOSTIC});setEco({...DEFAULT_ECONOMICS});setView('iso');setFollow(false);setTechnical(false);setExplode(0);setCut(false);setTransparent(false);setIsolate(false);setFocus(undefined);setCameraReset(v=>v+1);setNotice('Исходные условия восстановлены.');};
 const exportResults=()=>{const payload={schemaVersion:3,inhibitedModule:blocked,product:'HybridCell',exportedAt:new Date().toISOString(),physics:settings,environment:{...weather,baseGap:baseSettings.gap},routeForecast:journey,currentRun:{position:sim.position,time:sim.time,batteryWh:sim.energy,gridWh:sim.gridEnergy,history:sim.history},diagnostics:{scenario,settings:diag.time?appliedDiagnostic:diagSettings,state:diag,targetModule:diagTarget+1},economics:{assumptions:eco,result:money},comparison:saved,limitations:'Воздушные катушки и сценарные допущения. Не подтверждает безопасность, надёжность и окупаемость.'};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?null:v,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='hybridcell-scenario-v3.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Параметры и результаты экспортированы.');};
 const changeTab=(next:Tab)=>{const hash='#'+(next==='analysis'?'results':next);if(location.hash!==hash)history.pushState(null,'',hash);setTool('');setTab(next);setFocus(undefined);setView('iso');};
 const sectionStatus=(i:number)=>i===blocked?'Включение запрещено':i===transmitting?'Передача':i===active?'Под автомобилем':'Готова';
 return <div className={"app immersive tab-"+tab} data-tool={tool} data-playing={tab==='system'&&sim.running}><InterfaceMotion/>
 <div className="app-workspace" inert={scenePending} aria-busy={scenePending}>
 <header className="header">
  <nav aria-label="Основные разделы">
   {([{id:'system',label:'Система'},{id:'module',label:'Модуль'},{id:'analysis',label:'Результаты'}] as const).map(n=>
    <button key={n.id} aria-current={tab===n.id?'page':undefined} className={tab===n.id?'active':''} onClick={()=>changeTab(n.id)}>{n.label}</button>
   )}
  </nav>
 </header>
 {tab!=='analysis'&&<div className="workspace-tools">
  <button className="screen-toggle" aria-label={expandedScene?'Выйти из полного экрана':'На полный экран'} title={expandedScene?'Выйти из полного экрана · Esc':'На полный экран'} onClick={()=>void toggleFullscreen()}>{expandedScene?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
  <button className="project-menu" aria-label="Меню проекта" aria-expanded={tool==='menu'} aria-controls="tool-menu" onClick={()=>toggleTool('menu')}>Меню</button>
 </div>}
 <main>
 {tab!=='analysis'&&<div className="workspace-heading">
  <h1>{tab==='system'?'Зарядка в движении':'Модуль HybridCell'}</h1>
 </div>}
 {geometry.error&&<div className="calculation-status error" role="alert">{geometry.error}</div>}
 {tab!=='analysis'&&<div className="tool-rail">
 <div className="tool-rail-main glass" role="toolbar" aria-label="Инструменты">
 {(tab==='system'?[['camera','Ракурс',Camera],['speed','Условия',SlidersHorizontal],['section','Секции',Layers],['charts','Графики',ChartNoAxesCombined]]:tab==='module'?[['camera','Ракурс',Camera],['layers','Слои',Layers],['assembly','Сборка',Box],['diagnostic','Диагностика',Activity]]:[]).map(([id,label,Icon]:any)=><button key={id} aria-label={label} title={label} aria-expanded={tool===id||(id==='speed'&&['position','power','circuit'].includes(tool))||(id==='camera'&&tool==='view')} aria-controls={['speed','position','power','circuit','view','section','layers'].includes(id)?'tool-settings':'tool-'+id} className={(tool===id||(id==='speed'&&['position','power','circuit'].includes(tool))||(id==='camera'&&tool==='view'))?'selected':''} onClick={()=>{if(['speed','position','power','circuit','view'].includes(id))setInspector('drive');if(id==='section')setInspector('section');if(id==='speed'&&['position','power','circuit'].includes(tool))setTool('');else if(id==='camera'&&tool==='view')setTool('');else toggleTool(id);}}><Icon size={21}/><span>{label}</span></button>)}
 </div>
 <div className="tool-rail-environment glass" data-temperature={airC<=0?'cold':airC>=25?'warm':'mild'}>
  <button className={tool==='weather'?'selected':''} aria-label={`Среда, воздух ${formatTemperature(airC)} °C`}
   title="Среда" aria-expanded={tool==='weather'} aria-controls="tool-weather" onClick={()=>toggleTool('weather')}>
   <Thermometer size={19} aria-hidden="true"/><span className="environment-reading">{formatTemperature(airC)}<small>°C</small></span>
  </button>
 </div>
 </div>}
 <GlassPanel id="tool-weather" title="Условия эксплуатации" open={tool==='weather'} onClose={()=>setTool('')}>
 <WeatherPanel weather={weather} onChange={changeWeather} airC={airC} onAirChange={airTemperatureC=>setWeather(previous=>({...previous,airTemperatureC}))} baseGap={baseSettings.gap} totalGap={settings.gap} temperature={settings.ambient} onTemperature={v=>update('ambient',v)} energy={journey.batteryWh} referenceEnergy={cleanJourney.batteryWh} sample={heatSample} referenceSample={referenceSample} pending={geometry.pending||(snowLift(weather)>0&&cleanGeometry.pending)} module={tab==='module'} onDiagnostic={weatherDiagnostic} onInspect={()=>{if(tab==='module'){setCut(weather.mode!=='heat');setExplode(0);setView(weather.mode==='heat'?'iso':'section');setIsolate(weather.mode==='heat');setCoverSelected(false);setComponent('coil');}else setView('coupling');}}/>
 </GlassPanel>
 <GlassPanel id="tool-menu" title="Проект" placement="edge" open={tool==='menu'} onClose={()=>setTool('')}>
 <div className="project-menu-actions"><button className="quiet-button" aria-label="Экспорт результатов" disabled={geometry.pending} onClick={exportResults}><ArrowDownToLine size={18}/>Экспорт результатов</button><button className="quiet-button" onClick={()=>setModal('power')}><BookOpen size={18}/>Методика и источники</button><button className="quiet-button" onClick={resetAll}><RotateCcw size={18}/>Исходные условия</button></div>
 {importedBlock!==null&&<div className="tour"><p>Восстановлены параметры передачи и {importedBlock>=0?'запрет для '+sectionName(importedBlock):'доступность всех секций'}. История диагностики и экономические допущения не восстанавливаются. Новый диагностический опыт заменит этот запрет.</p><button className="quiet-button" onClick={()=>setImportedBlock(null)}>Вернуться к текущей диагностике</button></div>}
<div className="utility-links project-menu-footer">{tab==='analysis'&&<button className="quiet-button results-fullscreen-mobile" onClick={()=>void toggleFullscreen()}>{expandedScene?<Minimize2 size={17}/>:<Maximize2 size={17}/>} {expandedScene?'Выйти из полного экрана':'На полный экран'}</button>}<button className="quiet-button project-about-link" onClick={()=>setModal('about')}>О проекте</button></div></GlassPanel>
 {tab!=='analysis'?<>
 <div className="workbench">
 <section className="scene-column">
 <div ref={viewportRef}  className={'viewport panel'+(expandedScene?' expanded':'')} aria-label={tab==='system'?'Трёхмерная модель зарядной дороги':'Послойная модель HybridCell'}>
 <GlassPanel key={tab} id="tool-camera" title="Ракурс" open={tool==='camera'} onClose={()=>setTool('')}>
  <div className="viewport-toolbar">
   <div className="segmented" role="group" aria-label="Виды сцены">
    {(tab==='system'?[{id:'iso',label:'Общий вид'},{id:'top',label:'Сверху'},{id:'coupling',label:'Катушки'},{id:'section',label:'Разрез'}] as const:[{id:'iso',label:'Общий вид'},{id:'top',label:'Сверху'},{id:'section',label:'Сечение'}] as const).map(v=><button key={v.id} aria-pressed={view===v.id} onClick={()=>{setView(v.id);if(tab==='module')setCut(v.id==='section');}}>{v.label}</button>)}
   </div>
   <div className="camera-actions">
    <button className="quiet-button" onClick={()=>{setInspector('drive');setTool('view');}}><Eye size={17} aria-hidden="true"/>Отображение</button>
    <button className="quiet-button" onClick={()=>{setFocus(undefined);setCameraReset(v=>v+1);}}><Crosshair size={17} aria-hidden="true"/>Сбросить вид</button>
   </div>
  </div>
 </GlassPanel>
 <div className="canvas-wrap"><Scene thermalLoss={heatSample.txCopper} weather={weather} mode={tab} coverSelected={coverSelected} setCoverSelected={setCoverSelected} roadContext={roadContext} view={view} reset={cameraReset} focus={focus} settings={settings} position={sim.position} positionRef={sim.positionRef} panelWidth={tool==='charts'?765:tool==='diagnostic'?590:tool&&tool!='menu'?360:0} electrical={e} selectedModule={selected} setSelectedModule={chooseSection} active={active} blocked={blocked} field={field} flow={flow} running={tab==='system'&&sim.running} explode={explode} transparent={transparent} cut={cut} isolate={isolate} component={component} setComponent={chooseComponent} diag={diag} scenario={scenario} follow={follow} technical={technical} fallbackVehicle={fallbackVehicle} onReady={markSceneReady}/></div>
 <div className="scene-caption"><span>{tab==='system'?'11,8 м / 8 секций':comp.name}</span><span>{tab==='system'?(geometry.pending?'Пересчёт…':sim.running?'Идёт проезд':'Положение для расчёта'):'Толщины слоёв схематичны'}</span></div>
 {tab==='system'?<div className="view-metrics"><Metric label={sim.running?'В батарею':'Мощность в этом положении'} value={geometry.pending?'—':format(e.battery)} unit="кВт" accent sub={geometry.pending?undefined:e.limited}/><Metric label="КПД сеть → батарея" value={geometry.pending?'—':format(e.efficiency)} unit="%"/><Metric label="Получено за проезд" value={format(sim.energy,2)} unit="Вт·ч"/></div>:<div className="module-underlay"><span style={{background:coverSelected?'#626866':comp.color}}/><strong>{coverSelected?'Дорожное покрытие':comp.name}</strong><p>{coverSelected?'Асфальт и основание':comp.material.replace('Предлагаемый материал: ','')}</p></div>}
 </div>
 {tab==='system'?<>
 <div className="scene-key"><span><i className="key-selected"/>Выбрана</span><span><i className="key-position"/>Под автомобилем</span><span><i className="key-transmit"/>Передача</span><span><i className="key-blocked"/>Запрет</span></div><div className="transport"><button className="primary-button" disabled={geometry.pending||!!geometry.error} onClick={sim.toggle}>{sim.running?<Pause size={17}/>:<Play size={17}/>} {sim.running?'Пауза':sim.time>0&&sim.position<ROUTE/2?'Продолжить':'Запустить'}</button><button className="icon-button" aria-label="В начало участка" title="В начало участка" onClick={sim.reset}><RotateCcw size={18}/></button><div className="position-control"><RangeControl label="Положение автомобиля" min={-ROUTE/2} max={ROUTE/2} step={.005} value={sim.position} onChange={sim.seek}/><div className="position-meta"><span>{format(sim.time,2)} с</span><span>{sim.position>=ROUTE/2?'Проезд завершён':'Старт с выбранной позиции'}</span><span>Время ×0,15</span></div></div></div>

 </>:<GlassPanel id="tool-assembly" title="Конструкция" open={tool==='assembly'} onClose={()=>setTool('')}>
  <div className="module-tools">
   <Slider label="Разнесение слоёв" value={cut?0:explode} min={0} max={100} unit="%" onChange={v=>{
    setCut(false);
    setExplode(v);
    setIsolate(false);
    if(view==='section')setView('iso');
   }}/>
   <div className="assembly-options">
    <Toggle checked={cut} onChange={value=>{
     setCut(value);
     setIsolate(false);
     setView(value?'section':'iso');
    }}>Разрез</Toggle>
    <Toggle checked={roadContext} onChange={setRoadContext}>Дорожное покрытие</Toggle>
    <Toggle checked={transparent} onChange={setTransparent}>Прозрачные оболочки</Toggle>
    <Toggle checked={isolate} onChange={setIsolate}>Только выбранный слой</Toggle>
   </div>
  </div>
 </GlassPanel>}
 </section>
 <GlassPanel key={tab} id="tool-settings" title={tab==='module'?'Слои модуля':({speed:'Скорость',position:'Положение',power:'Передача энергии',circuit:'Параметры цепи',view:'Отображение',section:'Секции дороги'} as Record<string,string>)[tool]??'Параметры'} open={['speed','position','power','circuit','view','section','layers'].includes(tool)} onClose={()=>setTool('')}><aside className="settings-panel panel">{tab==='system'&&['speed','position','power','circuit'].includes(tool)&&<div className="parameter-tabs" role="group" aria-label="Условия передачи">{[['speed','Скорость'],['position','Положение'],['power','Мощность'],['circuit','Цепь']].map(([id,label])=><button key={id} aria-pressed={tool===id} onClick={()=>setTool(id)}>{label}</button>)}</div>}
 {tab==='system'?<>

 <div className="panel-body">{inspector==='drive'?<>
 <div hidden={tool!=='speed'}><Slider label="Скорость" value={settings.speed} min={10} max={100} step={1} unit="км/ч" onChange={v=>update('speed',v)}/>
 </div><div hidden={tool!=='position'}><Slider label="Зазор катушек" value={settings.gap} min={100+snowLift(weather)} max={350} step={1} unit="мм" onChange={v=>update('gap',v)}/>
 <Slider label="Боковое смещение" value={settings.offset} min={-400} max={400} step={1} unit="мм" onChange={v=>update('offset',v)}/>
 </div><div hidden={tool!=='power'}>
 <Slider label="Заданная мощность" value={settings.targetPower} min={.5} max={40} step={.5} unit="кВт" onChange={v=>update('targetPower',v)}/>
 <div className="constraint"><span>Доступно в этой позиции</span><strong>{geometry.pending?'—':format(e.availablePower)} <small>кВт</small></strong><p>{geometry.pending?'Обновляются параметры катушек':e.limited}</p></div>
 <Slider label="Задержка разрешения секции" value={settings.activationDelayMs??0} min={0} max={200} step={5} unit="мс" onChange={v=>update('activationDelayMs',v)}/><p className="hint">Отсчёт с входа в зону передачи. Сценарная задержка, без моделирования протокола связи.</p>{e.gate.state==='checking'&&<p className="hint">До разрешения: {format(e.gate.remainingMs,0)} мс</p>}
 </div><div hidden={tool!=='circuit'}><details open><summary>Параметры цепи<ChevronDown size={16}/></summary><Slider label="Частота" value={settings.frequency} min={79} max={90} step={.1} unit="кГц" onChange={v=>update('frequency',v)}/><Slider label="Число витков" value={settings.turns} min={6} max={10} onChange={v=>update('turns',v)}/><Slider label="Температура обмотки" value={settings.ambient} min={-20} max={80} unit="°C" onChange={v=>update('ambient',v)}/><p className="hint">Компенсация настроена на 85 кГц. Нагрузка 8 Ом. Пределы 400 В RMS и 100 А. Температура задана, а не рассчитана.</p></details>
 </div></>:<>
 <div className="road-selector"><div><strong>Секции дороги</strong><span>{blocked>=0?sectionName(blocked)+' отключена':'Все секции доступны'}</span></div><div className="section-map">{MODULES.map((_,i)=><button key={i} aria-label={'Секция '+(i+1)} title={sectionStatus(i)} aria-pressed={selected===i} className={(selected===i?'selected ':'')+(i===transmitting?'transmitting ':'')+(i===active?'under-car ':'')+(i===blocked?'blocked':'')} onClick={()=>{chooseSection(i);setFocus(i);setCameraReset(v=>v+1);}}>{String(i+1).padStart(2,'0')}</button>)}</div></div>
 <div className="section-heading"><h2>{sectionName(selected)}</h2><span className={'state '+(selected===blocked?'bad':'')}>{sectionStatus(selected)}</span></div>
 <dl className="readings"><div><dt>Положение секции</dt><dd>{format(MODULES[selected],2)} м</dd></div><div><dt>Автомобиль относительно секции</dt><dd>{format(sim.position-MODULES[selected],2)} м</dd></div><div><dt>Коэффициент связи k</dt><dd>{geometry.pending?'—':format(selectedM/geometry.link.l,3)}</dd></div><div><dt>Взаимная индуктивность</dt><dd>{geometry.pending?'—':format(selectedM*1e6,2)} мкГн</dd></div><div><dt>Питание секции</dt><dd>{selected===transmitting?'Включено':'Выключено'}</dd></div></dl>
 <div className="inline-note"><ShieldCheck size={20}/><p>{selected===blocked?tripText[diag.tripReason??'moisture']:selected===diagTarget?'Диагностика: '+statusText[diag.status].toLowerCase()+'.':'Диагностический опыт назначается при запуске.'}</p></div>
 <button className="text-button" onClick={()=>changeTab('module')}>Открыть модуль<ArrowRight size={16}/></button>
 </>}
 <div className="view-options" hidden={tool!=='view'}><Toggle checked={technical} onChange={setTechnical}>Открыть дорожные секции</Toggle><Toggle checked={follow} onChange={setFollow}>Камера за автомобилем</Toggle><Toggle checked={field} onChange={setField}>Линии магнитного поля</Toggle><Toggle checked={flow} onChange={setFlow}>Поток энергии</Toggle><p className="hint">Линии передатчика зависят от рассчитанного тока. На паузе показано поле для выбранного положения.</p></div>{geometry.error&&<p className="error">{geometry.error}</p>}</div>
 </>:<>
 <div className="panel-title">Слои модуля</div><div className="component-list">{roadContext&&!isolate&&<button aria-pressed={coverSelected} onClick={()=>setCoverSelected(v=>!v)}><i style={{background:'#626866'}}/><span>Дорожное покрытие</span><ArrowUpRight size={15}/></button>}{components.map(c=><button key={c.id} aria-pressed={!coverSelected&&component===c.id} onClick={()=>chooseComponent(c.id)}><i style={{background:c.color}}/><span>{c.name}</span><ArrowUpRight size={15}/></button>)}</div><div className="component-detail"><h3>{coverSelected?'Дорожное покрытие':comp.name}</h3><p>{coverSelected?'Асфальтовый слой и основание показывают положение модуля в дороге. Покрытие раскрывается вместе со сборкой.':comp.purpose}</p><details><summary>Что требует проверки<ChevronDown size={16}/></summary><p>{coverSelected?'Толщины показаны схематично. Слои дорожной конструкции, распределение нагрузки и несущую способность проверяют отдельным расчётом.':comp.limit}</p></details></div>
 </>}
 </aside></GlassPanel></div>
 {tab==='system'?<>
<GlassPanel id="tool-charts" title="Графики проезда" wide open={tool==='charts'} onClose={()=>setTool('')}>
 <div className="live-heading">
  <div className="parameter-tabs chart-tabs" role="group" aria-label="Представление графиков"><button aria-pressed={!mapOpen} onClick={()=>setMapOpen(false)}>Мощность</button><button aria-pressed={mapOpen} onClick={()=>setMapOpen(true)}>Карта поля</button></div>
  <div className="live-status"><span className={'state '+(sim.running?'running':'')}>{sim.running?'Идёт проезд':sim.position>=ROUTE/2?'Проезд завершён':sim.time?'Проезд на паузе':'Готово к проезду'}</span><span>{format(sim.time,2)} с</span></div>
  <button className="primary-button" disabled={geometry.pending||!!geometry.error} onClick={sim.toggle}>{sim.running?<Pause size={16}/>:<Play size={16}/>} {sim.running?'Пауза':sim.position>=ROUTE/2?'Проехать заново':sim.time?'Продолжить':'Начать проезд'}</button>
 </div>
 {!mapOpen&&<div className="live-charts">
  <section className="instrument-card"><h3>Мощность во время проезда</h3>
   <Chart series={[{name:'В батарею',color:'var(--chart-main)',data:sim.history.map(p=>({x:p.time,y:p.power}))},{name:'Из сети',color:'var(--chart-alt)',dashed:true,data:sim.history.map(p=>({x:p.time,y:p.grid}))}]} xLabel="Время, с" yLabel="Мощность, кВт" height={151} showNavigationHint={false} empty={sim.running?'Собираем первые показания…':'Запустите проезд, чтобы построить график.'}/>
  </section>
  <section className="instrument-card"><h3>Баланс мощности</h3>
   {geometry.pending?<p className="hint">Обновление расчёта…</p>:<PowerBudget value={e}/>}
   <p className="hint">{sectionName(e.index)} · {e.limited}</p>
   <details className="instrument-disclosure circuit-readings"><summary>Параметры цепи<ChevronDown size={16} aria-hidden="true"/></summary>
    {!geometry.pending&&<><dl className="circuit-values">
      <div><dt>Ток передатчика</dt><dd>{format(e.i1,2)} А RMS</dd></div>
      <div><dt>Ток приёмника</dt><dd>{format(e.i2,2)} А RMS</dd></div>
      <div><dt>Напряжение на входе</dt><dd>{format(e.voltage,1)} В RMS</dd></div>
      <div><dt>Индуктивность катушки</dt><dd>{format(e.l*1e6,2)} мкГн</dd></div>
    </dl><CurrentWaveform electrical={e} frequency={settings.frequency}/></>}
   </details>
  </section>
 </div>}
 {geometry.pending?mapOpen&&<p className="hint">Обновление расчёта…</p>:<FieldMap active={mapOpen&&tool==='charts'} segments={geometry.link.segments} electrical={e} settings={settings} dx={sim.position-MODULES[e.index]}/>}
 </GlassPanel></>:<GlassPanel id="tool-diagnostic" title="Диагностика оболочки" placement="edge" open={tool==='diagnostic'} onClose={()=>setTool('')}>
  <DiagnosticWorkspace state={diag} settings={diagSettings} applied={appliedDiagnostic} setSettings={setDiagSettings} scenario={scenario} nextScenario={nextScenario} setScenario={setNextScenario} selected={sectionName(selected)} target={sectionName(diagTarget)} running={diagRunning} history={diagHistory} start={startDiagnostic} toggle={()=>setDiagRunning(v=>!v)}
   impact={diag.blocked&&blocked===diagTarget?{settings,link:geometry.link,pending:geometry.pending,error:!!geometry.error,batteryWh:journey.batteryWh}:undefined}/>
 </GlassPanel>}
 </>:<div className="results-workspace" data-inspector={tool==='economics'}>
 <div className="results-layout">
  <div className="results-header">
   <h1 className="results-title">Результаты</h1>
   <div className="results-actions">
    <button className="screen-toggle icon-button" aria-label={expandedScene?'Выйти из полного экрана':'На полный экран'} title={expandedScene?'Выйти из полного экрана · Esc':'На полный экран'} onClick={()=>void toggleFullscreen()}>{expandedScene?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
    <button className="project-menu quiet-button" aria-label="Меню проекта" aria-expanded={tool==='menu'} aria-controls="tool-menu" onClick={()=>toggleTool('menu')}>Меню</button>
   </div>
   <div className="analysis-tabs segmented" role="group" aria-label="Раздел результатов">
    <button aria-pressed={analysisTab==='physics'} onClick={()=>{if(analysisTab==='physics')return;setAnalysisTab('physics');setResultPage('drive');setTool('');}}>Передача энергии</button>
    <button aria-pressed={analysisTab==='freight'} onClick={()=>{setAnalysisTab('freight');setTool('');}}>Экономика грузового подъезда</button>
    <button aria-pressed={analysisTab==='economics'} onClick={()=>{if(analysisTab==='economics')return;setAnalysisTab('economics');setTool('');}}>Экономика диагностики</button>
   </div>
   {analysisTab==='economics'&&<button className="outline-button results-assumptions" aria-expanded={tool==='economics'} aria-controls="tool-economics" onClick={()=>toggleTool('economics')}><SlidersHorizontal size={17} aria-hidden="true"/>Допущения</button>}
  </div>
  <div className="results-content">
   {analysisTab==='physics'&&<div className="result-pages" role="group" aria-label="Представление результатов">
    {([{id:'drive',name:'Проезд'},{id:'route',name:'Маршрут'}] as const).map(({id,name})=><button key={id} aria-pressed={resultPage===id} onClick={()=>setResultPage(id)}>{name}</button>)}
   </div>}
 {analysisTab==='physics'?(resultPage==='drive'?
  <DriveResults {...{sim,settings,blocked,journey,lateralPower,lateralEfficiency,saved}} link={geometry.link} pending={geometry.pending} error={!!geometry.error}
   onSave={saveScenario} onRestore={restoreConditions} onRemove={id=>setSaved(v=>v.filter(record=>record.id!==id))}/>:
  <RouteStudy/>):analysisTab==='freight'?<FreightEconomy/>:
  <EconomyWorkspace settings={eco} setSettings={setEco} open={tool==='economics'} onClose={()=>setTool('')}/>}
 </div></div></div>}
 <footer><span>HybridCell</span><button onClick={()=>setModal('power')}>Модель, допущения и источники<ArrowUpRight size={15}/></button></footer>
 </main>
 {notice&&<div className="toast" role="status"><Check size={18}/>{notice}</div>}
 <dialog className={modal==='about'?'methods-dialog about-dialog':'methods-dialog'} aria-labelledby="methods-title" ref={dialog} onCancel={()=>setModal(null)} onClick={ev=>{if(ev.target===ev.currentTarget)setModal(null);}}>
  {modal==='about'?<article className="about-project">
   <button className="icon-button about-close" aria-label="Закрыть" onClick={()=>setModal(null)}><X size={20} aria-hidden="true"/></button>
   <h2 id="methods-title">HybridCell Digital Lab</h2>
   <div className="about-author"><span>Идея и разработка веб-прототипа</span><strong>Григорьев Марк Сергеевич</strong></div>
   <p>© 2026 Григорьев Марк Сергеевич<br/>Все права на авторские материалы защищены.</p>
  </article>:<Methods key={modal??'power'} initialTopic={modal??'power'} close={()=>setModal(null)}/>}
 </dialog>
 </div>
 {scenePending&&<StartupScreen key={tab} system={tab==='system'} onFallback={()=>setFallbackVehicle(true)}/>}
 </div>;
}

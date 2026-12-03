import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { Slider } from './Controls';
import { FreightFormula } from './FreightFormula';
import { FreightChain } from './FreightChain';
import { arrivalGroups, budgetGroups, commercialGroups, operatingGroups, FreightFields } from './FreightInputs';
import { formulas, num, rub } from './freightFormulas';
import { budgetDefaults, commercialDefaults, chainPilotInput, chainSite, evaluateChain, type ChargingAlternative } from '../models/freightChain';
import { arrivalDefaults, freight, operatingDefaults, type ArrivalShares, type TerminalInputs } from '../models/freightEconomy';
import './freightEconomy.css';

type Lines = string[];
type Row = [label: string, value: ReactNode, formula?: Lines];
function Formula({ label, lines }: { label: string; lines: Lines }) {
  return <FreightFormula label={label}>{lines.map(line => <p key={line}>{line}</p>)}</FreightFormula>;
}

function Readings({ rows }: { rows: Row[] }) {
  return <dl className="fe-readings">
    {rows.map(([label, value, lines]) => <div key={label}>
      <dt>{label}{lines && <Formula label={label} lines={lines}/>}</dt>
      <dd>{value}</dd>
    </div>)}
  </dl>;
}

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return <details className="fe-disclosure">
    <summary>{title}<ChevronDown size={17} aria-hidden="true"/></summary>
    <div className="fe-disclosure-content">{children}</div>
  </details>;
}

export function FreightEconomy() {
  const [input, setInput] = useState(chainPilotInput);
  const [m, setOperating] = useState(operatingDefaults);
  const [arrivalShares, setArrivalShares] = useState(arrivalDefaults);
  const [budget, setBudget] = useState(budgetDefaults);
  const [terms, setTerms] = useState(commercialDefaults);
  const [alternative, setAlternative] = useState<ChargingAlternative>('existing');
  const site = useMemo(() => chainSite(input, m, budget), [input, m, budget]);
  const { config, service: s } = site;
  const finance = evaluateChain(alternative, site, terms);
  const explain = formulas(input, config, s, m);
  const arrivalTotal = arrivalShares.highShare + arrivalShares.mediumShare + arrivalShares.lowShare;
  const changeArrivalShares = (shares: ArrivalShares) => {
    setArrivalShares(shares);
    if (shares.highShare + shares.mediumShare + shares.lowShare === 100) {
      setOperating(previous => ({ ...previous, ...shares }));
    }
  };
  const update = <Key extends keyof TerminalInputs>(key: Key, value: TerminalInputs[Key]) =>
    setInput(previous => ({ ...previous, [key]: value }));

  return <section className="fe" aria-label="Экономика грузового подъезда">
    <FreightChain site={site} terms={terms} result={finance} alternative={alternative} onAlternativeChange={setAlternative}/>
    <section className="panel content-panel fe-scenario" aria-labelledby="freight-scenario-title">
      <div className="fe-section-head">
        <h3 id="freight-scenario-title">Поток и время стоянки</h3>
        <button type="button" className="fe-reset" onClick={() => setInput(chainPilotInput)}><RotateCcw size={14} aria-hidden="true"/> Сбросить</button>
      </div>
      <div className="fe-controls">
        <div className="fe-flow">
          <Slider label="Посещений тягачами в сутки" value={input.visits} unit="визитов"
            min={0} max={freight.limits.visits} onChange={value => update('visits', value)}/>
          <div className="fe-presets" role="group" aria-label="Сценарии посещаемости">
            {[50, 100, 150, 200, 300].map(visits => <button key={visits} type="button"
              aria-pressed={input.visits === visits} onClick={() => update('visits', visits)}>{visits}</button>)}
          </div>
          <div className="fe-trucks">
            {s.served} обслуживаемых визитов в сутки
            <Formula label="Обслуживаемый поток" lines={explain.served}/>
          </div>
        </div>
        <div className="fe-times">
          <Slider label="Ожидание допуска" value={input.wait} min={0} max={freight.limits.wait} unit="мин" onChange={value => update('wait', value)}/>
          <Slider label="Погрузка и разгрузка" value={input.dock} min={0} max={freight.limits.dock} unit="мин" onChange={value => update('dock', value)}/>
        </div>
      </div>
    </section>

    <section className="panel content-panel fe-overview" aria-labelledby="freight-overview-title">
      <header className="fe-overview-head">
        <div>
          <h2 id="freight-overview-title">Зарядка на грузовом терминале</h2>
          <p>Пилот в Селятино · {s.served} визитов в сутки · {site.costs.places} мест · {num(s.inputKW)} кВт на зарядку</p>
        </div>
      </header>
      <dl className="fe-chain-kpis">
        <div className="fe-kpi">
          <dt className="fe-kpi-label">Средняя подзарядка среди заряжавшихся тягачей<Formula label="Средняя подзарядка" lines={[
            'Для расчёта среднее берётся только по визитам, на которых тягач получил энергию.',
            ...explain.charge,
          ]}/></dt>
          <dd><strong>{num(s.energyPerChargingVisit, 2)}</strong> кВт·ч</dd>
          <dd className="fe-chain-caption">По всем визитам — {num(s.energy, 2)} кВт·ч/визит</dd>
        </div>
        <div className="fe-kpi">
          <dt className="fe-kpi-label">Экономия времени зарядки</dt>
          <dd><strong>{num(s.savedMinutes, 2)}</strong> мин/визит</dd>
        </div>
      </dl>
    </section>

    <section className="panel content-panel fe-details" aria-label="Подробности расчёта">
      <Disclosure title="Конфигурация терминала">
        <div className="fe-detail-columns">
          <div>
            <Readings rows={[
              ['Мощность для зарядки всю стоянку', num(config.requiredKW) + ' кВт', explain.required],
              ['Места ожидания', config.waitPlaces, explain.waitPlaces],
              ['Места погрузки и разгрузки', config.dockPlaces, explain.dockPlaces],
            ]}/>
          </div>
          <div>
            <div className="fe-grid-label">
              <span>Лимит электроснабжения</span>
              <Formula label="Доступная мощность" lines={explain.available}/>
            </div>
            <div className="fe-segment" role="group" aria-label="Режим мощности">
              <button type="button" aria-pressed={input.manualGrid === null} onClick={() => update('manualGrid', null)}>Автоматически</button>
              <button type="button" aria-pressed={input.manualGrid !== null} onClick={() => update('manualGrid', config.availableKW)}>Вручную</button>
            </div>
            {input.manualGrid === null
              ? <p className="fe-grid-auto">Доступная мощность <strong>{num(config.availableKW)} кВт</strong></p>
              : <Slider label="Доступная мощность" value={config.availableKW} min={0} max={freight.limits.grid} step={freight.optimisationStepKW} unit="кВт" onChange={value => update('manualGrid', value)}/>}
          </div>
        </div>
        <Readings rows={[
          ['Пропускная способность мест', s.physical === null ? 'Не оценивается' : `${s.physical} визитов/сутки`, explain.physical],
          ['Суточный предел энергии', `${num(s.dailyBatteryBudget)} кВт·ч на батареях`, explain.energyCapacity],
        ]}/>
      </Disclosure>

      <Disclosure title="Заряды при въезде и выезде">
        <Readings rows={[
          ['Годовая энергия на аккумуляторах', num(s.terminalEnergyKWh) + ' кВт·ч', explain.annualEnergy],
        ]}/>
        <table className="fe-charge-table">
          <thead><tr><th scope="col">Заряд при прибытии</th><th scope="col">Доля</th><th scope="col">Нужно, кВт·ч</th><th scope="col">Получено, кВт·ч в среднем</th></tr></thead>
          <tbody>{s.groups.map(g => <tr key={g.label}>
            <th scope="row">{num(g.soc * 100)}% <span className="fe-charge-label">· {g.label}</span></th>
            <td>{num(g.share * 100, 1)}%</td><td>{num(g.need, 2)}</td>
            <td><span className="fe-table-value">{num(g.energy, 2)}<Formula label={'Подзарядка · ' + g.label} lines={[
              `Энергия на маршруте с резервом = ${m.nextKm} км × ${num(m.consumptionKWhKm, 1)} кВт·ч/км + ${m.batteryKWh} × ${num(m.reserveSOC, 2)} = ${num(g.routeKWh, 2)} кВт·ч.`,
              `Потребность = min(${num(g.freeKWh)} кВт·ч свободной ёмкости, max(0, ${num(g.routeKWh)} − ${num(g.arrivalKWh)})) = ${num(g.need)} кВт·ч.`,
              `По событиям подано ${num(g.wait, 2)} при ожидании + ${num(g.dock, 2)} при погрузке = ${num(g.energy, 2)} кВт·ч/визит. Остаток к восполнению на проводной станции — ${num(Math.max(0, g.need - g.usefulEnergy), 2)} кВт·ч.`,
              ...explain.charge.slice(1),
            ]}/></span></td>
          </tr>)}</tbody>
        </table>
      </Disclosure>

    </section>
    <section className="panel content-panel fe-details" aria-label="Смета и допущения">
      <Disclosure title="Смета проекта">
        <Readings rows={[
          ['Вложения оператора', rub(finance.operatorCapex)],
          ['Доля перевозчика в оснащении тягачей', rub(finance.carrierReceivers)],
          ['ФОТ HybridCell до запуска', rub(finance.launchPayroll)],
          ['Собственные проводные станции', `${finance.wiredStations} × ${num(m.wiredInputKW)} кВт на парк из ${finance.trucks} тягачей`, [
            `Потребность парка — ${num(finance.dailyWiredKWh, 1)} кВт·ч/сутки. Одна станция даёт ${num(finance.energyPerWiredStation, 1)} кВт·ч/сутки за ${num(terms.wiredChargingHours, 1)} ч на базе.`,
            'Число станций = потребность парка / суточная выдача одной станции с округлением вверх.',
          ]],
          ['Вложения в собственную проводную зарядку', rub(finance.wiredBuildCost)],
          ['Обслуживание собственной проводной зарядки', `${rub(finance.wiredMaintenanceAnnual)}/год`],
        ]}/>
        <button type="button" className="fe-reset fe-input-reset" onClick={() => setBudget(budgetDefaults)}><RotateCcw size={14} aria-hidden="true"/> Сбросить смету</button>
        <div className="fe-input-groups">
          <FreightFields groups={budgetGroups} value={budget} onChange={setBudget}/>
        </div>
      </Disclosure>
      <Disclosure title="Допущения расчёта">
        <button type="button" className="fe-reset fe-input-reset" onClick={() => { setOperating(operatingDefaults); setArrivalShares(arrivalDefaults); setTerms(commercialDefaults); }}><RotateCcw size={14} aria-hidden="true"/> Сбросить допущения</button>
        <div className="fe-input-groups">
          <FreightFields groups={commercialGroups} value={terms} onChange={setTerms}/>
          <FreightFields groups={operatingGroups} value={m} onChange={setOperating}/>
          <FreightFields groups={arrivalGroups} value={arrivalShares} onChange={changeArrivalShares}
            error={arrivalTotal === 100 ? undefined : `Сумма долей должна быть 100%. Сейчас ${arrivalTotal}%. В расчёте действуют последние корректные доли.`}/>
        </div>
      </Disclosure>
    </section>
  </section>;
}

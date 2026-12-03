import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { Slider } from './Controls';
import { FreightFormula } from './FreightFormula';
import { FreightChain } from './FreightChain';
import { annualRub, formulas, num, rub } from './freightFormulas';
import { chainPilotInput, chainSite } from '../models/freightChain';
import { freight as m, wiredUsefulKW, type TerminalInputs } from '../models/freightEconomy';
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

const prices = m.equipment;

export function FreightEconomy() {
  const [input, setInput] = useState(chainPilotInput);
  const site = useMemo(() => chainSite(input), [input]);
  const { config, service: s, costs: c } = site;
  const explain = formulas(input, config, s, c);
  const update = <Key extends keyof TerminalInputs>(key: Key, value: TerminalInputs[Key]) =>
    setInput(previous => ({ ...previous, [key]: value }));

  return <section className="fe" aria-label="Экономика грузового подъезда">
    <FreightChain site={site}/>
    <section className="panel content-panel fe-scenario" aria-labelledby="freight-scenario-title">
      <div className="fe-section-head">
        <h3 id="freight-scenario-title">Параметры сценария</h3>
        <button type="button" className="fe-reset" onClick={() => setInput(chainPilotInput)}><RotateCcw size={14} aria-hidden="true"/> Сбросить</button>
      </div>
      <div className="fe-controls">
        <div className="fe-flow">
          <Slider label="Посещений тягачами в сутки" value={input.visits} unit="визитов"
            min={0} max={m.limits.visits} onChange={value => update('visits', value)}/>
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
          <Slider label="Ожидание допуска" value={input.wait} min={0} max={m.limits.wait} unit="мин" onChange={value => update('wait', value)}/>
          <Slider label="Погрузка и разгрузка" value={input.dock} min={0} max={m.limits.dock} unit="мин" onChange={value => update('dock', value)}/>
        </div>
      </div>
    </section>

    <section className="panel content-panel fe-details" aria-label="Подробности расчёта">
      <Disclosure title="Конфигурация терминала">
        <div className="fe-detail-columns">
          <div>
            <Readings rows={[
              ['Требуемая мощность', num(config.requiredKW) + ' кВт', explain.required],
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
              : <Slider label="Доступная мощность" value={config.availableKW} min={0} max={m.limits.grid} step={m.optimisationStepKW} unit="кВт" onChange={value => update('manualGrid', value)}/>}
          </div>
        </div>
        <Readings rows={[
          ['Пропускная способность мест', s.physical === null ? 'Не оценивается' : `${s.physical} визитов/сутки`, explain.physical],
          ['Энергетическая пропускная способность', `${s.energyCapacity} зарядок по ${m.targetKWh} кВт·ч в сутки`, explain.energyCapacity],
        ]}/>
      </Disclosure>

      <Disclosure title="Подача зарядки">
        <Readings rows={[
          ['Средняя подзарядка за визит', num(s.energy, 2) + ' кВт·ч', explain.charge],
          ['Годовая энергия на аккумуляторах', num(s.terminalEnergyKWh) + ' кВт·ч', explain.annualEnergy],
        ]}/>
        <table className="fe-charge-table">
          <thead><tr><th scope="col">Заряд при прибытии</th><th scope="col">Доля</th><th scope="col">Потребность, кВт·ч</th><th scope="col">Подзарядка, кВт·ч</th></tr></thead>
          <tbody>{s.groups.map(g => <tr key={g.label}>
            <th scope="row">{num(g.soc * 100)}% <span className="fe-charge-label">· {g.label}</span></th>
            <td>{num(g.share * 100)}%</td><td>{num(g.need, 2)}</td>
            <td><span className="fe-table-value">{num(g.energy, 2)}<Formula label={'Подзарядка · ' + g.label} lines={[
              `Энергия на маршруте с резервом = ${m.nextKm} км × ${num(m.consumptionKWhKm, 1)} кВт·ч/км + ${m.batteryKWh} × ${num(m.reserveSOC, 2)} = ${num(g.routeKWh, 2)} кВт·ч.`,
              `Потребность = min(${num(g.freeKWh)} кВт·ч свободной ёмкости, max(0, ${num(g.routeKWh)} − ${num(g.arrivalKWh)})) = ${num(g.need)} кВт·ч. Цель для этой группы ${num(g.target)} кВт·ч.`,
              `По событиям подано ${num(g.wait, 2)} при ожидании + ${num(g.dock, 2)} при погрузке = ${num(g.energy, 2)} кВт·ч/визит. Остаток к восполнению на проводной станции — ${num(g.need - g.energy, 2)} кВт·ч.`,
              ...explain.charge.slice(1),
            ]}/></span></td>
          </tr>)}</tbody>
        </table>
      </Disclosure>

      <Disclosure title="Смета HybridCell">
            <Readings rows={[
              [`Модули · ${c.places} × ${rub(prices.module)}`, rub(c.modules)],
              [`Шкафы · ${c.blocks} × ${rub(prices.cabinet)}`, rub(c.cabinets)],
              [`Пары инверторов · ${c.blocks} × ${rub(prices.inverterPair)}`, rub(c.inverters)],
              ['Подключение и электрозащита', rub(c.connection), explain.capex],
              ['Проектирование, испытания и резерв', rub(c.design)],
              ['Инвестиции оператора', rub(c.capex), explain.capex],
              ['Обслуживание одного места', annualRub(prices.placeMaintenance), explain.maintenance],
              ['Приёмник перевозчика с монтажом', rub(prices.receiver)],
            ]}/>
      </Disclosure>

      <Disclosure title="Системы и условия">
        <div className="fe-detail-columns">
          <Readings rows={[
            ['Аккумулятор условного тягача', m.batteryKWh + ' кВт·ч'],
            ['Энергопотребление', num(m.consumptionKWhKm, 1) + ' кВт·ч/км'],
            ['Средний заряд при прибытии', num(m.arrivalSOC * 100) + '%'],
            ['До следующей зарядки', m.nextKm + ' км'],
            ['Минимальный резерв', num(m.reserveSOC * 100) + '%'],
            ['Целевая подзарядка', m.targetKWh + ' кВт·ч/визит'],
            ['КПД HybridCell / проводной зарядки', `${num(m.wirelessEfficiency * 100)}% / ${num(m.wiredEfficiency * 100)}%`],
          ]}/>
          <Readings rows={[
            ['Рабочие дни', m.workDays + ' в год'],
            ['Работа терминала', m.terminalHours + ' ч/сутки'],
            ['Целевая загрузка', num(m.utilisation * 100) + '%'],
            ['Предел модуля · сеть / батарея', `${m.moduleKW} / ${m.moduleKW * m.wirelessEfficiency} кВт`],
            ['Проводная станция · сеть / батарея', `${m.wiredInputKW} / ${wiredUsefulKW} кВт`],
          ]}/>
        </div>
        <p className="fe-note">При среднем заряде в батарее {num(s.groups[1].arrivalKWh)} кВт·ч. На {m.nextKm} км с резервом нужно {num(s.groups[1].routeKWh)} кВт·ч, дефицит составляет {num(s.groups[1].need)} кВт·ч. Целевые {m.targetKWh} кВт·ч покрывают его частично. Проводная зарядка между сменами сохраняется.</p>
      </Disclosure>

      <Disclosure title="Источники и методика">
        <div className="fe-method">
          <h4>Проектные параметры</h4>
          <p>Технические характеристики и цены сметы заданы проектом. Пара инверторов за 2 млн ₽ и комплект до 300 кВт — предварительная архитектура зарядки грузовиков. Схема распределения по модулям требует проверки по спецификации оборудования.</p>
          <h4>Расчётные допущения</h4>
          <p>Поток, длительность стоянок, распределение заряда, маршрут и лимит сети — параметры пилотного сценария. Цена закупки энергии по умолчанию — предварительная оценка. Фактическая цена юрлица зависит от категории, сетевого напряжения и условий договора. <a href="https://ess-energy.ru/tarify/moskovskaya-oblast" target="_blank" rel="noreferrer">Ориентиры для юрлиц Московской области</a>.</p>
          <p>Модель разыгрывает равномерные прибытия и распределяет мощность при каждом событии. Индивидуальные очереди, сбои и кривые зарядки требуют данных пилота. Расчёт до налогов, при постоянных ценах и объёмах, без замен и остаточной стоимости. Прочие ежегодные расходы заданы нулём до уточнения сметы.</p>
        </div>
      </Disclosure>
    </section>
  </section>;
}

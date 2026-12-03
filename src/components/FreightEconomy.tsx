import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { Chart } from './Chart';
import { Slider } from './Controls';
import { FreightFormula } from './FreightFormula';
import { FreightChain } from './FreightChain';
import { annualMln, annualRub, formulas, million, num, rub } from './freightFormulas';
import {
  breakEven, evaluate, freight as m, gridUsefulCost, initialInputs, optimise, sizing, timeline,
  visitsPerTruckYear, wiredUsefulKW, wiredUsefulTariff, type TerminalInputs,
} from '../models/freightEconomy';
import './freightEconomy.css';

type Lines = string[];
type Row = [label: string, value: ReactNode, formula?: Lines];
const signedTone = (value: number) => value > 0 ? 'gain' : value < 0 ? 'loss' : undefined;

function Formula({ label, lines }: { label: string; lines: Lines }) {
  return <FreightFormula label={label}>{lines.map(line => <p key={line}>{line}</p>)}</FreightFormula>;
}

function KeyFigure({ label, value, unit, lines, emphasis }: {
  label: string; value: string; unit?: string; lines: Lines; emphasis?: number;
}) {
  return <div className="fe-kpi">
    <dt className="fe-kpi-label"><span>{label}</span><Formula label={label} lines={lines}/></dt>
    <dd data-tone={emphasis === undefined ? undefined : signedTone(emphasis)}>
      <strong>{value}</strong>{unit && <span>{unit}</span>}
    </dd>
  </div>;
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
  const [input, setInput] = useState(initialInputs);
  const [view, setView] = useState<'operator' | 'carrier'>('operator');
  const data = useMemo(() => {
    const config = sizing(input);
    const result = evaluate(input, config);
    const tariff = result.money.tariff;
    const threshold = breakEven(input, config, tariff);
    const optimum = optimise(input, config.availableKW, tariff);
    const operator = timeline(result.money.cash, result.costs.capex);
    const carrier = timeline(result.money.carrierCash, result.money.receiver);
    return { config, result, threshold, optimum, operator, carrier,
      explain: formulas(input, config, result, threshold, optimum, operator) };
  }, [input]);

  const { config, result, threshold, optimum, explain } = data;
  const { service: s, costs: c, money: f, limits: t } = result;
  const isOperator = view === 'operator';
  const history = isOperator ? data.operator : data.carrier;
  const update = <Key extends keyof TerminalInputs>(key: Key, value: TerminalInputs[Key]) =>
    setInput(previous => ({ ...previous, [key]: value }));
  const annualGap = t.minimum !== null && t.upper !== null
    ? Math.max(0, t.minimum - t.upper) * f.annualEnergy : null;
  const shownRange = t.feasible && t.minimum !== null && t.upper !== null
    ? `${num(t.minimum, 3)} ≤ тариф ${t.exclusive ? '<' : '≤'} ${num(t.upper, 3)} ₽/кВт·ч` : 'Нет в этом сценарии';

  return <section className="fe" aria-label="Экономика грузового подъезда">
    <FreightChain/>
    <section className="panel content-panel fe-overview">
      <header className="fe-overview-head">
        <div>
          <h2>Сравнение с публичной зарядкой</h2>
          <p>Расчёт по регулируемому потоку и времени стоянки</p>
        </div>
        <div className="fe-segment" role="group" aria-label="Участник расчёта">
          <button type="button" aria-pressed={isOperator} onClick={() => setView('operator')}>Оператор</button>
          <button type="button" aria-pressed={!isOperator} onClick={() => setView('carrier')}>Перевозчик</button>
        </div>
      </header>

      {!isOperator && <div className="fe-carrier-comparison" aria-label="Годовые расходы на внутрисменную зарядку">
        <div><span>Проводная зарядка</span><strong>{annualRub(f.wiredCost)}</strong><Formula label="Проводная зарядка" lines={explain.wiredCost}/></div>
        <div><span>С HybridCell</span><strong>{annualRub(f.hybridCost)}</strong><Formula label="Зарядка с HybridCell" lines={explain.hybridCost}/></div>
      </div>}

      <dl className="fe-kpis" aria-live="polite">
        {isOperator ? <>
          <KeyFigure label="NPV оператора" value={num(f.npv / 1e6, 2)} unit="млн ₽" lines={explain.operatorNPV} emphasis={f.npv}/>
          <KeyFigure label="Чистый денежный поток" value={num(f.cash / 1e6, 2)} unit="млн ₽/год" lines={explain.cash} emphasis={f.cash}/>
          <KeyFigure label="Дисконтированная окупаемость"
            value={history.discountedPayback === null ? '—' : num(history.discountedPayback, 2)}
            unit={history.discountedPayback === null ? undefined : 'года'}
            lines={explain.payback}/>
          <KeyFigure label="Поток для окупаемости" value={threshold === null ? 'Недостижим' : num(threshold)}
            unit={threshold === null ? undefined : 'визитов/сутки'} lines={explain.threshold}/>
        </> : <>
          <KeyFigure label="Дополнительный NPV" value={num(f.carrierNPV / 1000, 1)} unit="тыс. ₽" lines={explain.carrierNPV} emphasis={f.carrierNPV}/>
          <KeyFigure label="Чистая годовая выгода" value={num(f.carrierCash / 1000, 1)} unit="тыс. ₽/год" lines={explain.carrierCash} emphasis={f.carrierCash}/>
          <KeyFigure label="Высвобождённое время" value={num(f.hours, 1)} unit="ч/год" lines={explain.time}/>
          <KeyFigure label="Потенциальная прибыль" value={num(f.extraMargin / 1000, 1)} unit="тыс. ₽/год" lines={explain.margin} emphasis={f.extraMargin}/>
        </>}
      </dl>

      {isOperator ? <div className="fe-tariff-strip">
        <span><strong>HybridCell {num(f.tariff, 2)} ₽/кВт·ч</strong> <span aria-hidden="true">·</span> <span className="fe-nowrap">Проводная {num(wiredUsefulTariff, 2)} ₽/кВт·ч</span>{t.recommended === null && ' · сценарная цена'}</span>
        <Formula label="Сравнение тарифов" lines={explain.tariff}/>
      </div> : <div className="fe-tariff-strip">
        <span>На один тягач · <strong>Экономия на энергии {annualRub(f.directSavings)}</strong> · NPV без прибыли {rub(f.conservativeNPV)}</span>
        <Formula label="Экономия на энергии и консервативный NPV" lines={[...explain.savings, ...explain.conservative]}/>
      </div>}
    </section>

    <section className="panel content-panel fe-scenario" aria-labelledby="freight-scenario-title">
      <div className="fe-section-head">
        <h3 id="freight-scenario-title">Параметры сценария</h3>
        <button type="button" className="fe-reset" onClick={() => setInput(initialInputs)}><RotateCcw size={14} aria-hidden="true"/> Сбросить</button>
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
            {s.served} обслуживаемых визитов · ≈ {num(s.trucks, 1)} тягача в расчётном парке
            <Formula label="Обслуживаемый поток и расчётный парк" lines={explain.served}/>
          </div>
        </div>
        <div className="fe-times">
          <Slider label="Ожидание допуска" value={input.wait} min={0} max={m.limits.wait} unit="мин" onChange={value => update('wait', value)}/>
          <Slider label="Погрузка и разгрузка" value={input.dock} min={0} max={m.limits.dock} unit="мин" onChange={value => update('dock', value)}/>
        </div>
      </div>
    </section>

    <section className="panel content-panel fe-chart" aria-labelledby="freight-chart-title">
      <div className="fe-section-head">
        <h3 id="freight-chart-title">Накопленный дисконтированный поток</h3>
        <span>{isOperator ? 'Оператор' : 'Один тягач'}</span>
      </div>
      <Chart series={[{ name: isOperator ? 'Оператор' : 'Перевозчик', color: 'var(--chart-main)',
        data: history.points.map(point => ({ ...point, y: point.y / (isOperator ? 1e6 : 1000) })) }]}
        xLabel="Год" yLabel={isOperator ? 'Накоплено, млн ₽' : 'Накоплено, тыс. ₽'} threshold={0}
        marker={history.discountedPayback === null ? undefined :
          { x: history.discountedPayback, label: 'Дисконтированная окупаемость' }}
        height={176} compact showNavigationHint={false}/>
      <div className="fe-chart-caption">
        {history.discountedPayback !== null
          ? `Дисконтированная окупаемость · ${num(history.discountedPayback, 2)} года`
          : history.points[0].y < 0 ? 'Окупаемость за расчётный период не достигается' : 'Первоначальных инвестиций нет'}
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
          ['Экономически оптимальный вариант', optimum
            ? `Ожидание ${optimum.config.waitPlaces} · погрузка ${optimum.config.dockPlaces} · ${num(optimum.config.inputKW)} кВт`
            : 'Нет взаимовыгодного решения', explain.optimum],
        ]}/>
      </Disclosure>

      <Disclosure title="Подача зарядки">
        <Readings rows={[
          ['Средняя подзарядка за визит', num(s.energy, 2) + ' кВт·ч', explain.charge],
          ['Годовая энергия на аккумуляторах', num(f.annualEnergy) + ' кВт·ч', explain.annualEnergy],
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

      <Disclosure title={isOperator ? 'Денежный поток оператора' : 'Эффекты для перевозчика'}>
        <Readings rows={isOperator ? [
          ['Выручка за зарядку', annualMln(f.revenue), explain.revenue],
          ['Закупленная электроэнергия', annualMln(f.electricity), explain.electricity],
          ['Техническое обслуживание', annualRub(c.maintenance), explain.maintenance],
          ['Инвестиции терминала', million(c.capex), explain.capex],
          ['Простая окупаемость', data.operator.simplePayback === null ? '—' : num(data.operator.simplePayback, 2) + ' года', explain.payback],
        ] : [
          ['Отдельная остановка без / с HybridCell', `${num(s.wiredMinutes, 1)} / ${num(s.remainingMinutes, 1)} мин на визит`, explain.time],
          ['Экономия на электроэнергии', annualRub(f.directSavings), explain.savings],
          ['Продуктивное время', `${num(f.productiveHours, 1)} ч/год`, explain.margin],
          ['Приёмник с монтажом', rub(f.receiver)],
          ['NPV без дополнительной прибыли', rub(f.conservativeNPV), explain.conservative],
          ['Альтернатива при сокращении оплачиваемых часов', annualRub(f.alternativeLaborSaving), explain.labor],
        ]}/>
      </Disclosure>

      <Disclosure title="Смета и тариф">
        <div className="fe-detail-columns">
          <div>
            <h4>Оборудование и монтаж</h4>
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
          </div>
          <div>
            <h4>Тариф за полезную энергию</h4>
            <Readings rows={[
              ['Закупка в пересчёте на батарею', num(gridUsefulCost) + ' ₽/кВт·ч', explain.electricity],
              ['Маржа до обслуживания', num(f.tariff - gridUsefulCost, 2) + ' ₽/кВт·ч', explain.tariff],
              ['Минимум для оператора', t.minimum === null ? '—' : num(t.minimum, 3) + ' ₽/кВт·ч', explain.tariff],
              ['Предел для перевозчика', t.carrierMax === null ? '—' : num(t.carrierMax, 3) + ' ₽/кВт·ч', explain.tariff],
              ['Предел без дополнительной прибыли', t.conservativeMax === null ? '—' : num(t.conservativeMax, 3) + ' ₽/кВт·ч', explain.conservativeTariff],
              ['Допустимый интервал', shownRange, explain.tariff],
              ['Тариф сценария', num(f.tariff, 2) + ' ₽/кВт·ч', explain.tariff],
            ]}/>
            {t.recommended === null && <p className="fe-note">
              {annualGap !== null && annualGap > 0
                ? `При текущей энергии и пределе цены приведённые расходы оператора нужно снизить примерно на ${annualRub(annualGap)}. Сравните с экономией от более компактного подключения, большей загрузки уже установленных мест или более дешёвого обслуживания.`
                : t.feasible ? 'Интервал уже шага округления. Для согласования нужен более точный тариф.'
                : 'Сначала нужен ненулевой объём зарядки. Проверьте поток, стоянку и доступное подключение.'}
            </p>}
          </div>
        </div>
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
            ['Визиты одного тягача', `${num(m.visitsPerTruckDay, 1)} в сутки · ${visitsPerTruckYear} в год`],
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
          <h4>Рыночные ориентиры · проверено 3 декабря 2026 г.</h4>
          <p>Проводная быстрая зарядка: 20 ₽/кВт·ч у городских DC-станций «Энергия Москвы» по публикации от 22.07.2025. У «Электрохаба» стандартная цена ряда московских станций — 23 ₽/кВт·ч. В Московской области АО «Энергоцентр» публикует диапазон 25–27 ₽/кВт·ч для сети «Россети Московский регион». «Электрохаб» публикует объём энергии, переданной в аккумуляторы. Для модели DC-отпуск приближен к энергии на батарее. Для конкретного тягача нужны договор, точка учёта и проверка совместимости станции.</p>
          <ul>
            <li><a href="https://transport.mos.ru/mostrans/all_news/125496" target="_blank" rel="noreferrer">Транспортный портал Москвы</a></li>
            <li><a href="https://electrohab.ru/tarify/" target="_blank" rel="noreferrer">Тарифы «Электрохаба»</a></li>
            <li><a href="https://www.energo-centr.ru/ev_inf/" target="_blank" rel="noreferrer">АО «Энергоцентр»</a></li>
            <li><a href="https://electrohab.ru/news/yuzhniy-rezultaty-s-otkrytiya/" target="_blank" rel="noreferrer">Учёт энергии на хабе «Южный»</a></li>
          </ul>
          <h4>Проектные параметры</h4>
          <p>Технические характеристики и цены сметы заданы проектом. Пара инверторов за 2 млн ₽ и комплект до 300 кВт — предварительная архитектура зарядки грузовиков. Схема распределения по модулям требует проверки по спецификации оборудования.</p>
          <h4>Расчётные допущения</h4>
          <p>Поток, длительность стоянок, распределение заряда, маршрут и лимит сети — параметры пилотного сценария. Закупка по 8 ₽/кВт·ч — оценка. Фактическая цена юрлица зависит от категории, сетевого напряжения и условий договора. <a href="https://ess-energy.ru/tarify/moskovskaya-oblast" target="_blank" rel="noreferrer">Ориентиры для юрлиц Московской области</a>.</p>
          <p>Модель разыгрывает равномерные прибытия и распределяет мощность при каждом событии. Индивидуальные очереди, сбои и кривые зарядки требуют данных пилота. Расчёт до налогов, при постоянных ценах и объёмах, без замен и остаточной стоимости. Прочие ежегодные расходы заданы нулём до уточнения сметы.</p>
        </div>
      </Disclosure>
    </section>
  </section>;
}

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { freight } from '../models/freightEconomy';
import { evaluateChain, pilotScenarios, pilotTerms, type chainSite, type ChargingAlternative } from '../models/freightChain';
import { Chart } from './Chart';
import { FreightFormula } from './FreightFormula';
import { million, num, rub } from './freightFormulas';

const alternatives: { id: ChargingAlternative; label: string }[] = [
  { id: 'new', label: 'Новая своя станция' },
  { id: 'existing', label: 'Действующая своя станция' },
];

export function FreightChain({ site }: { site: ReturnType<typeof chainSite> }) {
  const [alternative, setAlternative] = useState<ChargingAlternative>('new');
  const [discounted, setDiscounted] = useState(true);
  const x = evaluateChain(alternative, site);
  const reference = evaluateChain(alternative, site, pilotScenarios.reference);
  const higherQuote = evaluateChain(alternative, site, pilotScenarios.higherInstallationQuote);
  const terms = pilotTerms;
  const { costs } = site;
  const receiverSharePercent = terms.operatorReceiverShare * 100;

  const figures = [
    {
      label: 'Разработчик HybridCell',
      value: x.developerNPV,
      schedule: x.developer,
      annual: x.developerCash,
      caption: 'Модули, приёмники и поддержка',
      formula: [
        `Маржа в рублях = ${rub(x.equipmentSales)} × ${num(terms.equipmentMarginPercent, 2)}% = ${rub(x.equipmentMargin)}. Она учитывается один раз, в год 0.`,
        `В год 0 из маржи вычитается ФОТ за разработку и внедрение (${rub(x.launchPayroll)}). Поток в год 0 — ${rub(x.developer[0].cash)}.`,
        `Годовой поток = платежи за энергию (${rub(x.royalties)}) − поддержка (${rub(terms.developerSupportAnnual)}) = ${rub(x.developerCash)}.`,
      ],
    },
    {
      label: 'Оператор терминала',
      value: x.operatorNPV,
      schedule: x.operator,
      annual: x.operatorCash,
      caption: 'Инфраструктура и продажа зарядки',
      formula: [
        `Выручка за год = ${num(x.annualKWh)} кВт·ч × ${num(terms.hybridRate, 2)} ₽/кВт·ч = ${rub(x.chargingRevenue)}.`,
        `Затраты на энергию из сети = ${num(x.annualKWh)} кВт·ч / ${num(freight.wirelessEfficiency, 2)} × ${num(terms.gridRate, 2)} ₽/кВт·ч = ${rub(x.operatorEnergy)}.`,
        `Из выручки вычитаются энергия из сети (${rub(x.operatorEnergy)}), эксплуатация (${rub(x.operatorAnnual)}) и платёж разработчику (${rub(x.royalties)}).`,
        `Вложения в год 0 = ${rub(costs.capex)} за площадку + ${rub(x.partnerPremium)} чистой доплаты монтажнику + ${rub(x.operatorReceivers)} за долю оператора в оснащении тягачей = ${rub(x.operatorCapex)}.`,
      ],
    },
    {
      label: 'Перевозчик',
      value: x.carrierNPV,
      schedule: x.carrier,
      annual: x.carrierCash,
      caption: `${rub(x.carrierNPVPerTruck)} на тягач · парк из ${x.trucks} машин`,
      formula: [
        alternative === 'existing'
          ? `Своя станция уже построена. В год 0 перевозчик тратит ${rub(x.carrierReceivers)} на приёмники HybridCell.`
          : `В год 0 перевозчик экономит ${rub(x.wiredCapex)} на строительстве своей станции и платит ${rub(x.carrierReceivers)} за свою долю в покупке и установке приёмников. Разница — ${rub(x.carrier[0].cash)}.`,
        `За год перевозчик экономит ${rub(x.wiredEnergy)} на электроэнергии для своей станции и ${rub(x.wiredMaintenance)} на её обслуживании. Зарядка HybridCell обходится в ${rub(x.chargingRevenue)} за тот же объём энергии.`,
        `Дополнительные заказы дают ${rub(x.extraMargin)} за ${num(x.loadedHours, 1)} продуктивных часов. С учётом затрат на зарядку годовой эффект для перевозчика составляет ${rub(x.carrierCash)}.`,
      ],
    },
  ];

  return <section className="panel content-panel fe-chain" aria-labelledby="freight-chain-title">
    <header className="fe-overview-head">
      <div>
        <h2 id="freight-chain-title">NPV трёх участников</h2>
        <p>Пилот в Селятино · {x.trucks} тягачей · {site.service.served} визитов в сутки · {site.costs.places} мест · {site.config.inputKW} кВт на зарядку</p>
      </div>
    </header>

    <div className="fe-chain-choice fe-presets" role="group" aria-label="Сценарий собственной зарядки">
      {alternatives.map(({ id, label }) => <button key={id} type="button" aria-pressed={alternative === id}
        onClick={() => setAlternative(id)}>{label}</button>)}
    </div>

    <p className="fe-chain-period">Целевой пилот предполагает {num(pilotScenarios.target.productiveMinutes)} продуктивных минут на визит и {rub(pilotScenarios.target.partnerPremium)} чистой доплаты монтажнику. Время нужно подтвердить замерами, цену монтажа — сметой партнёра.</p>
    <p className="fe-chain-period">NPV за {freight.years} лет при ставке {num(freight.discount * 100)}%. Поток каждого года отдельно приведён к году 0.</p>

    <dl className="fe-chain-kpis" aria-live="polite">
      {figures.map(({ label, value, annual, caption, formula, schedule }) => <div key={label} className="fe-kpi">
        <dt className="fe-kpi-label">{label}
          <FreightFormula label={'NPV участника «' + label + '»'}>
            {formula.map(line => <p key={line}>{line}</p>)}
            <p>NPV = поток в год 0 + сумма потоков за годы 1–{freight.years}, дисконтированных по формуле Потокₜ / (1 + {num(freight.discount * 100)}%)ᵗ.</p>
            <p>{rub(schedule[0].presentValue)} + ({rub(schedule[1].presentValue)}) + … + ({rub(schedule[freight.years].presentValue)}) = {rub(value)}.</p>
          </FreightFormula>
        </dt>
        <dd data-tone={value > 0 ? 'gain' : value < 0 ? 'loss' : undefined}><strong>{million(value)}</strong></dd>
        <dd className="fe-chain-annual">Поток в каждом из лет 1–{freight.years} <strong>{rub(annual)}</strong></dd>
        <dd className="fe-chain-caption">{caption}</dd>
      </div>)}
    </dl>

    {alternative === 'existing' && <p className="fe-chain-period">
      Своя станция уже построена. На старте перевозчик платит {rub(x.carrierReceivers)} за свою долю в покупке и установке приёмников. Годовой эффект учитывает разницу в расходах на зарядку и прибыль от дополнительных заказов.
    </p>}

    <div className="fe-chain-total">
      <span>Суммарный NPV <strong>{million(x.totalNPV)}</strong></span>
      <span>{num(x.annualKWh)} кВт·ч/год на батареях · {num(terms.hybridRate, 2)} ₽/кВт·ч · {num(terms.marginPerHour)} ₽/продуктивный час</span>
      <FreightFormula label="Суммарный NPV трёх участников">
        <p>Сумма NPV разработчика, оператора и перевозчика. Внутренние платежи отражаются расходом одной стороны и поступлением другой.</p>
        <p>{rub(x.developerNPV)} + ({rub(x.operatorNPV)}) + ({rub(x.carrierNPV)}) = {rub(x.totalNPV)}.</p>
      </FreightFormula>
    </div>

    <details className="fe-disclosure">
      <summary>Сравнение с {num(pilotScenarios.reference.productiveMinutes, 2)} минуты на визит<ChevronDown size={17} aria-hidden="true"/></summary>
      <p className="fe-chain-period">Чистая доплата за монтаж в обоих вариантах составляет {rub(pilotScenarios.target.partnerPremium)}. Меняется только время, занятое дополнительными заказами.</p>
      <div className="fe-chain-schedule">
        <table className="fe-charge-table">
          <thead><tr>
            <th scope="col">Минут на визит</th>
            <th scope="col">NPV HybridCell</th>
            <th scope="col">NPV оператора</th>
            <th scope="col">NPV перевозчика</th>
          </tr></thead>
          <tbody>{[
            { minutes: pilotScenarios.target.productiveMinutes, result: x },
            { minutes: pilotScenarios.reference.productiveMinutes, result: reference },
          ].map(({ minutes, result }) => <tr key={minutes}>
            <th scope="row">{num(minutes, 2)}</th>
            {[result.developerNPV, result.operatorNPV, result.carrierNPV].map((value, index) =>
              <td key={figures[index].label}>{million(value)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>

    <details className="fe-disclosure fe-chain-settings">
      <summary>Смета и условия пилота<ChevronDown size={17} aria-hidden="true"/></summary>
      <div className="fe-chain-fields">
        <div>
          <h3>Поставка и монтаж</h3>
          <p>Дорожные модули HybridCell — {costs.places} × {rub(terms.modulePrice)} = <strong>{rub(x.moduleSales)}</strong>. Шкафы и инверторы — {rub(costs.cabinets + costs.inverters)}. Подключение и электрозащита — {rub(costs.connection)}. Проектирование, испытания и резерв — {rub(costs.design)}. Закупочные цены требуют коммерческих предложений.</p>
          <p>Работы партнёра — <strong>{rub(x.partnerWorks)}</strong>, включая {rub(x.partnerPremium)} сверх исходного бюджета на места. Оператор платит партнёру отдельно. Если доплата вырастет до {rub(pilotScenarios.higherInstallationQuote.partnerPremium)}, NPV оператора составит {million(higherQuote.operatorNPV)}.</p>
          <p>На тягач — {rub(terms.receiverPrice)} за приёмник и {rub(terms.receiverInstall)} за установку. Оператор оплачивает {num(receiverSharePercent)}% ({rub(x.operatorReceivers)} за парк), перевозчик — {num(100 - receiverSharePercent)}% ({rub(x.carrierReceivers)} за парк).</p>
          <p>Итого вложения оператора — <strong>{rub(x.operatorCapex)}</strong>. Эксплуатация площадки — {rub(x.operatorAnnual)}/год.</p>
        </div>
        <div>
          <h3>Расходы HybridCell</h3>
          <p>ФОТ до запуска — {rub(terms.payrollMonthly)}/мес. с взносами. Разработка — {terms.developmentMonths} мес. ({rub(x.developmentPayroll)}), внедрение — {terms.deploymentMonths} мес. ({rub(x.deploymentPayroll)}). Общий ФОТ в год 0 — <strong>{rub(x.launchPayroll)}</strong>.</p>
          <p>Расчётная маржа {num(terms.equipmentMarginPercent)}% применяется к дорожным модулям и бортовым приёмникам. Прибыль от поставки — {rub(x.equipmentMargin)}. Поддержка после запуска — {rub(terms.developerSupportAnnual)}/год.</p>
          <h3>Энергия и заказы</h3>
          <p>Закупка из сети — {num(terms.gridRate, 2)} ₽/кВт·ч. КПД от сети до батареи — {num(freight.wirelessEfficiency * 100)}% у HybridCell и {num(freight.wiredEfficiency * 100)}% у провода. Из тарифа перевозчика {num(terms.royalty, 2)} ₽/кВт·ч на батарее перечисляется HybridCell.</p>
          <p>Прибыль за продуктивный час — {rub(terms.marginPerHour)}. Минуты на визит приведены к объёму энергии базового пилота. Изменение потока и подзарядки пересчитывает годовую прибыль от заказов.</p>
          {x.operatorMinimumRate !== null && x.carrierMaximumRate !== null && <p>
            Порог NPV ≥ 0 для оператора — от {num(x.operatorMinimumRate, 2)} ₽/кВт·ч, для перевозчика — до {num(x.carrierMaximumRate, 2)} ₽/кВт·ч.
            {x.operatorMinimumRate > x.carrierMaximumRate && ' Общего диапазона в этих условиях нет.'}
          </p>}
        </div>
      </div>
    </details>

    <details className="fe-disclosure">
      <summary>Денежные потоки по годам<ChevronDown size={17} aria-hidden="true"/></summary>
      <p className="fe-chain-period">Год 0 — стартовые вложения и поступления. Для перевозчика показана разница со своей зарядкой.</p>
      <div className="fe-chain-choice fe-presets" role="group" aria-label="Вид годовых потоков">
        <button type="button" aria-pressed={discounted} onClick={() => setDiscounted(true)}>В ценах года 0</button>
        <button type="button" aria-pressed={!discounted} onClick={() => setDiscounted(false)}>Без дисконтирования</button>
      </div>
      <div className="fe-chain-schedule">
        <table className="fe-charge-table">
          <thead><tr>
            <th scope="col">Год</th>
            {discounted && <th scope="col">Коэф.</th>}
            <th scope="col">Разработчик, ₽</th>
            <th scope="col">Оператор, ₽</th>
            <th scope="col">Перевозчик, ₽</th>
          </tr></thead>
          <tbody>{x.operator.map(({ year, factor }) => <tr key={year}>
            <th scope="row">{year === 0 ? '0 · старт' : year}</th>
            {discounted && <td>{num(factor, 4)}</td>}
            {figures.map(({ label, schedule }) =>
              <td key={label}>{num(discounted ? schedule[year].presentValue : schedule[year].cash)}</td>)}
          </tr>)}</tbody>
          {discounted && <tfoot><tr>
            <th scope="row" colSpan={2}>NPV, ₽</th>
            {figures.map(({ label, value }) => <td key={label}>{num(value)}</td>)}
          </tr></tfoot>}
        </table>
      </div>
    </details>

    <details className="fe-disclosure">
      <summary>Накопленный дисконтированный поток<ChevronDown size={17} aria-hidden="true"/></summary>
      <Chart series={figures.map(({ label, schedule }, index) => ({
        name: label, color: ['#0f766e', '#1d4ed8', '#9333ea'][index],
        data: schedule.map(({ year, cumulative }) => ({ x: year, y: cumulative / 1e6 })),
      }))} xLabel="Год" yLabel="Накоплено, млн ₽" threshold={0} height={176} showNavigationHint={false}/>
    </details>
  </section>;
}

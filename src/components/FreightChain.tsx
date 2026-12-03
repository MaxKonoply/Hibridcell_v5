import { useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { freight } from '../models/freightEconomy';
import { evaluateChain, initialChain, type chainSite, type ChainInputs, type ChargingAlternative } from '../models/freightChain';
import { Chart } from './Chart';
import { NumberInput } from './Controls';
import { FreightFormula } from './FreightFormula';
import { million, num, rub } from './freightFormulas';

const alternatives: { id: ChargingAlternative; label: string }[] = [
  { id: 'new', label: 'Новая своя станция' },
  { id: 'existing', label: 'Действующая своя станция' },
];

type NumericKey = Exclude<keyof ChainInputs, 'alternative'>;
type Field = {
  key: NumericKey;
  label: string;
  unit: string;
  max: number;
  min?: number;
  step?: number;
  scale?: number;
};

const operatingFields: Field[] = [
  { key: 'hybridRate', label: 'Тариф HybridCell', unit: '₽/кВт·ч', max: 100, step: 0.1 },
  { key: 'gridRate', label: 'Цена энергии из сети для HybridCell', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'wiredGridRate', label: 'Цена энергии из сети для своей станции', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'visitsPerTruck', label: 'Визитов на один тягач в сутки', unit: 'визитов', min: 1, max: 30, step: 0.1 },
  { key: 'freedMinutes', label: 'Чистая экономия времени на 50 кВт·ч', unit: 'мин', max: 120, step: 0.5 },
  { key: 'productivePercent', label: 'Доля времени, занятого заказами', unit: '%', max: 100 },
];
const wiredCapexField: Field = { key: 'wiredCapex', label: 'Вложения в проводную станцию', unit: 'млн ₽', max: 100, step: 0.01, scale: 1e6 };
const developerFields: Field[] = [
  { key: 'licence', label: 'Разовый платёж от оператора', unit: 'тыс. ₽', max: 100_000, scale: 1000 },
  { key: 'royalty', label: 'Платёж за энергию на батарее', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'developerInvestment', label: 'Вложения разработчика', unit: 'тыс. ₽', max: 100_000, scale: 1000 },
  { key: 'developerAnnual', label: 'Поддержка без ФОТ', unit: 'тыс. ₽/год', max: 10_000, scale: 1000 },
];

export function FreightChain({ site }: { site: ReturnType<typeof chainSite> }) {
  const [input, setInput] = useState(initialChain);
  const [discounted, setDiscounted] = useState(true);
  const x = evaluateChain(input, site);
  const update = <Key extends keyof ChainInputs>(key: Key, value: ChainInputs[Key]) =>
    setInput(previous => ({ ...previous, [key]: value }));

  const numeric = ({ key, label, unit, min = 0, max, step = 1, scale = 1 }: Field) =>
    <NumberInput key={key} label={label} unit={unit} min={min} max={max} step={step} value={(key === 'equipmentSales' ? x.equipmentSales : input[key] ?? 0) / scale}
      onChange={value => update(key, value * scale)}/>;

  const figures = [
    {
      label: 'Разработчик HybridCell',
      value: x.developerNPV,
      schedule: x.developer,
      annual: x.developerCash,
      caption: 'Оборудование, лицензия и поддержка пилота',
      formula: [
        `Маржа в рублях = ${rub(x.equipmentSales)} × ${num(input.equipmentMarginPercent, 2)}% = ${rub(x.equipmentMargin)}. Она учитывается один раз, в год 0.`,
        `Поток в год 0 = маржа от поставки + плата за лицензию − вложения разработчика = ${rub(x.developer[0].cash)}.`,
        `Поток в каждом из следующих лет = платежи за энергию (${rub(x.royalties)}) − поддержка (${rub(input.developerAnnual)}) − доля ФОТ (${rub(x.projectPayrollAnnual)}) = ${rub(x.developerCash)}.`,
      ],
    },
    {
      label: 'Оператор терминала',
      value: x.operatorNPV,
      schedule: x.operator,
      annual: x.operatorCash,
      caption: 'Инфраструктура и продажа зарядки',
      formula: [
        `Выручка за год = ${num(x.annualKWh)} кВт·ч × ${num(input.hybridRate, 2)} ₽/кВт·ч = ${rub(x.chargingRevenue)}.`,
        `Энергия из сети = ${num(x.annualKWh)} кВт·ч / ${num(freight.wirelessEfficiency, 2)} × ${num(input.gridRate, 2)} ₽/кВт·ч = ${rub(x.operatorEnergy)}.`,
        `Из выручки вычитаются энергия из сети (${rub(x.operatorEnergy)}), эксплуатация (${rub(x.operatorAnnual)}) и платёж разработчику (${rub(x.royalties)}).`,
        `Поток в год 0 = −(${rub(site.costs.capex)} за инфраструктуру + ${rub(input.licence)} за лицензию) = ${rub(x.operator[0].cash)}.`,
      ],
    },
    {
      label: 'Перевозчик',
      value: x.carrierNPV,
      schedule: x.carrier,
      annual: x.carrierCash,
      caption: `${rub(x.carrierNPVPerTruck)} на тягач · парк из ${x.trucks} машин`,
      formula: [
        input.alternative === 'existing'
          ? `Своя станция уже построена. В год 0 перевозчик тратит ${rub(x.receiverCapex)} на приёмники HybridCell.`
          : `В год 0 перевозчик экономит ${rub(x.wiredCapex)} на строительстве своей станции и платит ${rub(x.receiverCapex)} за приёмники. Разница — ${rub(x.carrier[0].cash)}.`,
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
      <button type="button" className="fe-reset" onClick={() => setInput(initialChain)}><RotateCcw size={14} aria-hidden="true"/> Сбросить экономику</button>
    </header>

    <div className="fe-chain-choice fe-presets" role="group" aria-label="Сценарий собственной зарядки">
      {alternatives.map(({ id, label }) => <button key={id} type="button" aria-pressed={input.alternative === id}
        onClick={() => update('alternative', id)}>{label}</button>)}
    </div>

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

    {input.alternative === 'existing' && <p className="fe-chain-period">
      Своя станция уже построена. На старте перевозчик платит {rub(x.receiverCapex)} за приёмники HybridCell. Годовой эффект учитывает разницу в расходах на зарядку и прибыль от дополнительных заказов.
    </p>}

    <div className="fe-chain-total">
      <span>Суммарный NPV <strong>{million(x.totalNPV)}</strong></span>
      <span>{num(x.annualKWh)} кВт·ч/год на батареях · {num(input.hybridRate, 2)} ₽/кВт·ч · {num(input.marginPerHour)} ₽/продуктивный час</span>
      <FreightFormula label="Суммарный NPV трёх участников">
        <p>Сумма NPV разработчика, оператора и перевозчика. Внутренние платежи отражаются расходом одной стороны и поступлением другой.</p>
        <p>{rub(x.developerNPV)} + ({rub(x.operatorNPV)}) + ({rub(x.carrierNPV)}) = {rub(x.totalNPV)}.</p>
      </FreightFormula>
    </div>

    <p className="fe-chain-period">КПД от сети до батареи: HybridCell {num(freight.wirelessEfficiency * 100)}%, проводная зарядка {num(freight.wiredEfficiency * 100)}%. Из тарифа перевозчика оператор перечисляет разработчику {num(input.royalty, 2)} ₽ за кВт·ч на батарее.</p>

    <details className="fe-disclosure fe-chain-settings">
      <summary>Допущения и платежи<ChevronDown size={17} aria-hidden="true"/></summary>
      <div className="fe-chain-fields">
        <div>
          <h3>Зарядка и заказы</h3>
          <p>Исходный сценарий предполагает 25 минут экономии и полную загрузку этого времени заказами</p>
          {numeric({ key: 'marginPerHour', label: 'Прибыль от заказа за продуктивный час', unit: '₽/ч', max: 10_000 })}
          {operatingFields.map(numeric)}
          {input.alternative === 'new' && numeric(wiredCapexField)}
          {numeric({ key: input.alternative === 'new' ? 'wiredMaintenance' : 'existingWiredMaintenance',
            label: 'Избегаемое обслуживание своей станции', unit: 'тыс. ₽/год', max: 10_000, scale: 1000 })}
          <p>Укажите затраты своей станции для выбранного потока. Сравнение учитывает одинаковый объём энергии на батареях и только те вложения и расходы, которых можно избежать.</p>
        </div>
        <div>
          <h3>Экономика разработчика</h3>
          {numeric({ key: 'equipmentMarginPercent', label: 'Маржа от цены поставки', unit: '%', max: 100, step: 0.1 })}
          {numeric({ key: 'equipmentSales', label: 'Стоимость поставки разработчика', unit: 'млн ₽', max: x.equipmentBudget / 1e6, step: 0.01, scale: 1e6 })}
          {developerFields.map(numeric)}
          <p>Разовая прибыль от поставки <strong>{rub(x.equipmentMargin)}</strong>. Платежи за лицензию и за кВт·ч учитываются у оператора отдельным расходом.</p>
          <h3>Фонд оплаты труда</h3>
          <p>Введите ежемесячные расходы на зарплаты до удержаний и взносы работодателя. Доля проекта определяет, сколько ФОТ приходится на этот терминал.</p>
          {numeric({ key: 'developmentPayrollMonthly', label: 'ФОТ отдела разработки', unit: 'тыс. ₽/мес.', max: 100_000, scale: 1000 })}
          {numeric({ key: 'otherPayrollMonthly', label: 'ФОТ остальных сотрудников', unit: 'тыс. ₽/мес.', max: 100_000, scale: 1000 })}
          {numeric({ key: 'payrollSharePercent', label: 'Доля ФОТ на этот терминал', unit: '%', max: 100, step: 0.1 })}
          <p>ФОТ компании <strong>{rub(x.companyPayrollMonthly)}/мес.</strong> Из него в NPV разработчика входит <strong>{rub(x.projectPayrollAnnual)}/год</strong>.</p>
          {x.developerPayrollLimitMonthly >= 0 && <p>При текущих условиях NPV разработчика остаётся неотрицательным при ФОТ на терминал до <strong>{rub(Math.floor(x.developerPayrollLimitMonthly))}/мес.</strong></p>}
        </div>
      </div>
    </details>

    {x.operatorMinimumRate !== null && x.carrierMaximumRate !== null && <p className="fe-chain-period">
      Тариф для NPV ≥ 0 у оператора — от {num(x.operatorMinimumRate, 3)} ₽/кВт·ч. Предел перевозчика — {num(x.carrierMaximumRate, 3)} ₽/кВт·ч.
      {x.operatorMinimumRate > x.carrierMaximumRate && ' При заданных условиях общего диапазона нет.'}
      {x.carrierMinimumHourlyMargin !== null && x.carrierMinimumHourlyMargin > 0 &&
        ` При текущем тарифе перевозчику нужно от ${Math.ceil(x.carrierMinimumHourlyMargin).toLocaleString('ru-RU')} ₽ прибыли за продуктивный час.`}
    </p>}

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

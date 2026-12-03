import { useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { annuity, freight } from '../models/freightEconomy';
import { chainPilot, evaluateChain, initialChain, type ChainInputs, type ChargingAlternative } from '../models/freightChain';
import { NumberInput } from './Controls';
import { FreightFormula } from './FreightFormula';
import { million, num, rub } from './freightFormulas';

const alternatives: { id: ChargingAlternative; label: string }[] = [
  { id: 'new', label: 'Новая проводная станция' },
  { id: 'existing', label: 'Действующая станция' },
  { id: 'public', label: 'Публичная зарядка' },
];

type NumericKey = Exclude<keyof ChainInputs, 'alternative'>;
type Field = {
  key: NumericKey;
  label: string;
  unit: string;
  max: number;
  step?: number;
  scale?: number;
};

const operatingFields: Field[] = [
  { key: 'hybridRate', label: 'Тариф HybridCell', unit: '₽/кВт·ч', max: 100, step: 0.1 },
  { key: 'gridRate', label: 'Покупка энергии из сети', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'freedMinutes', label: 'Чистая экономия времени на 50 кВт·ч', unit: 'мин', max: 120, step: 0.5 },
  { key: 'productivePercent', label: 'Доля времени, занятого заказами', unit: '%', max: 100 },
];
const wiredCapexField: Field = { key: 'wiredCapex', label: 'Вложения в проводную станцию', unit: 'млн ₽', max: 100, step: 0.01, scale: 1e6 };
const wiredMaintenanceField: Field = { key: 'wiredMaintenance', label: 'Обслуживание проводной станции', unit: 'тыс. ₽/год', max: 10_000, scale: 1000 };
const developerFields: Field[] = [
  { key: 'equipmentSales', label: 'Стоимость поставки разработчика', unit: 'млн ₽', max: chainPilot.equipmentBudget / 1e6, step: 0.01, scale: 1e6 },
  { key: 'equipmentMarginPercent', label: 'Маржа от поставки', unit: '%', max: 100, step: 0.1 },
  { key: 'licence', label: 'Разовый платёж от оператора', unit: 'тыс. ₽', max: 100_000, scale: 1000 },
  { key: 'royalty', label: 'Платёж за переданную энергию', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'developerInvestment', label: 'Вложения разработчика', unit: 'тыс. ₽', max: 100_000, scale: 1000 },
  { key: 'developerAnnual', label: 'Расходы разработчика на поддержку', unit: 'тыс. ₽/год', max: 10_000, scale: 1000 },
];

export function FreightChain() {
  const [input, setInput] = useState(initialChain);
  const x = evaluateChain(input);
  const update = <Key extends keyof ChainInputs>(key: Key, value: ChainInputs[Key]) =>
    setInput(previous => ({ ...previous, [key]: value }));

  const numeric = ({ key, label, unit, max, step = 1, scale = 1 }: Field) =>
    <NumberInput key={key} label={label} unit={unit} max={max} step={step} value={input[key] / scale}
      onChange={value => update(key, value * scale)}/>;

  const figures = [
    {
      label: 'Разработчик HybridCell',
      value: x.developerNPV,
      annual: x.developerCash,
      caption: 'Оборудование, лицензия и поддержка пилота',
      formula: [
        `Маржа в рублях = ${rub(input.equipmentSales)} × ${num(input.equipmentMarginPercent, 1)}% = ${rub(x.equipmentMargin)}. Она учитывается один раз, в год 0.`,
        `NPV = маржа от поставки + платёж за лицензию − вложения разработчика + (годовые платежи за энергию − поддержка) × ${num(annuity, 4)}.`,
        `${rub(x.equipmentMargin)} + ${rub(input.licence)} − ${rub(input.developerInvestment)} + (${rub(x.royalties)} − ${rub(input.developerAnnual)}) × ${num(annuity, 4)} = ${rub(x.developerNPV)}.`,
      ],
    },
    {
      label: 'Оператор терминала',
      value: x.operatorNPV,
      annual: x.operatorCash,
      caption: 'Инфраструктура и продажа зарядки',
      formula: [
        `Выручка за год = ${num(chainPilot.annualKWh)} кВт·ч × ${num(input.hybridRate, 2)} ₽/кВт·ч = ${rub(x.chargingRevenue)}.`,
        `Из выручки вычитаются энергия из сети (${rub(x.operatorEnergy)}), эксплуатация (${rub(chainPilot.operatorAnnual)}) и платёж разработчику (${rub(x.royalties)}).`,
        `NPV = −(${rub(chainPilot.operatorCapex)} + ${rub(input.licence)}) + (${rub(x.operatorCash)}) × ${num(annuity, 4)} = ${rub(x.operatorNPV)}.`,
      ],
    },
    {
      label: 'Перевозчик',
      value: x.carrierNPV,
      annual: x.carrierCash,
      caption: `${rub(x.carrierNPVPerTruck)} на тягач · парк из ${chainPilot.trucks} машин`,
      formula: [
        `NPV перевозчика измеряется относительно выбранной альтернативы. Он включает её избегаемые вложения и расходы, приёмники, платежи оператору и прибыль от заказов.`,
        `Годовой эффект = ${rub(x.comparisonAnnual)} − ${rub(x.chargingRevenue)} + ${rub(x.extraMargin)} = ${rub(x.carrierCash)}.`,
        `${num(x.loadedHours, 1)} продуктивных ч/год × ${rub(input.marginPerHour)}/ч = ${rub(x.extraMargin)}. Время определяется по разнице между целыми сменами.`,
        `NPV = ${rub(x.wiredCapex)} − ${rub(x.receiverCapex)} + (${rub(x.carrierCash)}) × ${num(annuity, 4)} = ${rub(x.carrierNPV)}.`,
      ],
    },
  ];

  return <section className="panel content-panel fe-chain" aria-labelledby="freight-chain-title">
    <header className="fe-overview-head">
      <div>
        <h2 id="freight-chain-title">NPV трёх участников</h2>
        <p>Пилот в Селятино · {chainPilot.trucks} тягачей · {chainPilot.visits} визитов в сутки · {chainPilot.places} мест · {chainPilot.gridKW} кВт на зарядку</p>
      </div>
      <button type="button" className="fe-reset" onClick={() => setInput(initialChain)}><RotateCcw size={14} aria-hidden="true"/> Сбросить пилот</button>
    </header>

    <div className="fe-chain-choice fe-presets" role="group" aria-label="Альтернатива HybridCell">
      {alternatives.map(({ id, label }) => <button key={id} type="button" aria-pressed={input.alternative === id}
        onClick={() => update('alternative', id)}>{label}</button>)}
    </div>

    <p className="fe-chain-period">NPV за {freight.years} лет при ставке {num(freight.discount * 100)}% · стартовые суммы в год 0</p>

    <dl className="fe-chain-kpis" aria-live="polite">
      {figures.map(({ label, value, annual, caption, formula }) => <div key={label} className="fe-kpi">
        <dt className="fe-kpi-label">{label}
          <FreightFormula label={'NPV участника «' + label + '»'}>
            <p>{freight.years} лет при ставке дисконтирования {num(freight.discount * 100)}%.</p>
            {formula.map(line => <p key={line}>{line}</p>)}
          </FreightFormula>
        </dt>
        <dd data-tone={value > 0 ? 'gain' : value < 0 ? 'loss' : undefined}><strong>{million(value)}</strong></dd>
        <dd className="fe-chain-annual">Поток за год <strong>{rub(annual)}</strong></dd>
        <dd className="fe-chain-caption">{caption}</dd>
      </div>)}
    </dl>

    <div className="fe-chain-total">
      <span>Суммарный NPV <strong>{million(x.totalNPV)}</strong></span>
      <span>{num(chainPilot.annualKWh)} кВт·ч/год на батареях · {num(input.hybridRate, 2)} ₽/кВт·ч · {num(input.marginPerHour)} ₽/продуктивный час</span>
      <FreightFormula label="Суммарный NPV трёх участников">
        <p>Сумма NPV разработчика, оператора и перевозчика. Внутренние платежи отражаются расходом одной стороны и поступлением другой.</p>
        <p>{rub(x.developerNPV)} + ({rub(x.operatorNPV)}) + ({rub(x.carrierNPV)}) = {rub(x.totalNPV)}.</p>
      </FreightFormula>
    </div>

    <details className="fe-disclosure fe-chain-settings">
      <summary>Допущения и платежи<ChevronDown size={17} aria-hidden="true"/></summary>
      <div className="fe-chain-fields">
        <div>
          <h3>Зарядка и заказы</h3>
          <p>Исходный сценарий предполагает 25 минут экономии и полную загрузку этого времени заказами. Проверка требует данных за полную смену.</p>
          <div className="fe-chain-choice fe-presets" role="group" aria-label="Прибыль за продуктивный час">
            {[400, 1000].map(rate => <button key={rate} type="button" aria-pressed={input.marginPerHour === rate}
              onClick={() => update('marginPerHour', rate)}>{num(rate)} ₽/ч</button>)}
          </div>
          {numeric({ key: 'marginPerHour', label: 'Прибыль от заказа за продуктивный час', unit: '₽/ч', max: 10_000 })}
          {operatingFields.map(numeric)}
          {input.alternative === 'new' && numeric(wiredCapexField)}
          {input.alternative !== 'public' && numeric(wiredMaintenanceField)}
        </div>
        <div>
          <h3>Экономика разработчика</h3>
          <p>Маржа — доля прибыли в цене поставки. Стоимость поставки по умолчанию включает модули, шкафы, инверторы и приёмники на {million(chainPilot.equipmentBudget)}. Укажите свою часть оборудования, если остальное поставляют другие компании.</p>
          {developerFields.map(numeric)}
          <p>Разовая прибыль от поставки <strong>{rub(x.equipmentMargin)}</strong>. Платежи за лицензию и за кВт·ч учитываются у оператора отдельным расходом.</p>
        </div>
      </div>
    </details>

    <details className="fe-disclosure">
      <summary>Денежные потоки по годам<ChevronDown size={17} aria-hidden="true"/></summary>
      <p className="fe-chain-period">Суммы в рублях приведены к началу проекта. Для перевозчика показана разница с выбранной альтернативой.</p>
      <div className="fe-chain-schedule">
        <table className="fe-charge-table">
          <thead><tr>
            <th scope="col">Год</th>
            <th scope="col">Разработчик</th>
            <th scope="col">Оператор</th>
            <th scope="col">Перевозчик</th>
          </tr></thead>
          <tbody>{x.schedule.map(row => <tr key={row.year}>
            <th scope="row">{row.year === 0 ? '0 · старт' : row.year}</th>
            <td>{num(row.developer)}</td><td>{num(row.operator)}</td><td>{num(row.carrier)}</td>
          </tr>)}</tbody>
          <tfoot><tr>
            <th scope="row">NPV, ₽</th>
            <td>{num(x.developerNPV)}</td><td>{num(x.operatorNPV)}</td><td>{num(x.carrierNPV)}</td>
          </tr></tfoot>
        </table>
      </div>
    </details>
  </section>;
}

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { freight } from '../models/freightEconomy';
import { evaluateChain, pilotTerms, type chainSite, type ChargingAlternative } from '../models/freightChain';
import { Chart } from './Chart';
import { FreightFormula } from './FreightFormula';
import { million, num, rub } from './freightFormulas';

const alternatives = [
  { id: 'new', label: 'Новая своя станция' },
  { id: 'existing', label: 'Действующая своя станция' },
] as const;
export function FreightChain({ site }: { site: ReturnType<typeof chainSite> }) {
  const [alternative, setAlternative] = useState<ChargingAlternative>('new');
  const [discounted, setDiscounted] = useState(true);
  const x = evaluateChain(alternative, site);
  const figures = [
    { label: 'HybridCell', schedule: x.developer, value: x.developerNPV, annual: x.developerCash,
      entries: [
        `В год 0 маржа от поставки составляет ${rub(x.equipmentMargin)}, ФОТ до запуска — ${rub(x.launchPayroll)}.`,
        `Годовой поток = ${rub(x.royalties)} платежей за энергию − ${rub(pilotTerms.developerSupportAnnual)} за поддержку.`,
      ] },
    { label: 'Оператор', schedule: x.operator, value: x.operatorNPV, annual: x.operatorCash,
      entries: [
        `Вложения = ${rub(site.costs.capex)} за площадку + ${rub(x.partnerPremium)} доплаты монтажнику + ${rub(x.operatorReceivers)} за долю в оснащении тягачей = ${rub(x.operatorCapex)}.`,
        `Годовой поток = ${rub(x.chargingRevenue)} выручки − ${rub(x.operatorEnergy)} за энергию − ${rub(x.operatorAnnual)} за эксплуатацию − ${rub(x.royalties)} платежей HybridCell.`,
      ] },
    { label: 'Перевозчик', schedule: x.carrier, value: x.carrierNPV, annual: x.carrierCash,
      entries: [
        `Вложения в свою станцию, которых удаётся избежать — ${rub(x.wiredCapex)}. Доля перевозчика в оснащении тягачей — ${rub(x.carrierReceivers)}.`,
        `Годовой эффект = ${rub(x.wiredEnergy)} экономии на сетевой энергии + ${rub(x.wiredMaintenance)} экономии на обслуживании + ${rub(x.extraMargin)} прибыли от заказов − ${rub(x.chargingRevenue)} за зарядку HybridCell.`,
      ] },
  ];
  const comparison = alternatives.map(({ label, id }) => ({ label, id, result: evaluateChain(id, site) }));

  return <section className="panel content-panel fe-chain" aria-labelledby="freight-chain-title">
    <header className="fe-overview-head">
      <div>
        <h2 id="freight-chain-title">Экономика участников</h2>
        <p>Тариф {num(pilotTerms.hybridRate, 2)} ₽/кВт·ч на батарее · NPV за {freight.years} лет</p>
      </div>
    </header>

    <div className="fe-chain-filters">
      <div>
        <span id="freight-alternative-label">С чем сравниваем</span>
        <div className="fe-chain-choice fe-presets" role="group" aria-labelledby="freight-alternative-label">
          {alternatives.map(({ id, label }) => <button key={id} type="button" aria-pressed={alternative === id}
            onClick={() => setAlternative(id)}>{label}</button>)}
        </div>
      </div>
    </div>

    <dl className="fe-chain-kpis" aria-live="polite">
      {figures.map(({ label, value, annual, entries, schedule }) => <div key={label} className="fe-kpi">
        <dt className="fe-kpi-label">{label}
          <FreightFormula label={'NPV участника «' + label + '»'}>
            {entries.map(line => <p key={line}>{line}</p>)}
            <p>NPV = поток в год 0 + сумма потоков за годы 1–{freight.years}, приведённых к году 0 по ставке {num(freight.discount * 100)}%.</p>
            {label === 'Перевозчик' && x.minimumProductiveMinutes !== null && <p>
              Порог окупаемости перевозчика — {num(Math.ceil(x.minimumProductiveMinutes * 100) / 100, 2)} мин/визит под оплачиваемые заказы. В расчёте используется {num(x.productiveMinutes, 2)} мин/визит.
            </p>}
            <p>{rub(schedule[0].presentValue)} + ({rub(schedule[1].presentValue)}) + … + ({rub(schedule[freight.years].presentValue)}) = {rub(value)}.</p>
          </FreightFormula>
        </dt>
        <dd data-tone={value > 0 ? 'gain' : value < 0 ? 'loss' : undefined}><strong>{million(value)}</strong></dd>
        <dd className="fe-chain-annual">В год с 1-го по {freight.years}-й <strong>{rub(annual)}</strong></dd>
      </div>)}
    </dl>

    <details className="fe-disclosure">
      <summary>Сравнить с новой и действующей станцией<ChevronDown size={17} aria-hidden="true"/></summary>
      <div className="fe-chain-schedule" tabIndex={0} role="region" aria-label="Таблица сравнения сценариев">
        <table className="fe-charge-table" aria-label="Сравнение NPV для собственной зарядки">
          <thead><tr>
            <th scope="col">Собственная станция</th>
            <th scope="col">NPV HybridCell</th>
            <th scope="col">NPV оператора</th>
            <th scope="col">NPV перевозчика</th>
          </tr></thead>
          <tbody>{comparison.map(({ label, id, result }) =>
            <tr key={id}>
              <th scope="row">{label}</th>
              <td>{million(result.developerNPV)}</td>
              <td>{million(result.operatorNPV)}</td>
              <td>{million(result.carrierNPV)}</td>
            </tr>,
          )}</tbody>
        </table>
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
        <table className="fe-charge-table" aria-label="Годовые потоки">
          <thead><tr>
            <th scope="col">Год</th>
            {discounted && <th scope="col">Коэф.</th>}
            {figures.map(({ label }) => <th scope="col" key={label}>{label}, ₽</th>)}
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

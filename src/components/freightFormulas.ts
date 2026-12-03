import {
  annuity, effectiveHours, freight as m, gridUsefulCost, wiredUsefulKW, wiredUsefulTariff,
  type TerminalInputs, type evaluate, type sizing, type timeline, type optimise,
} from '../models/freightEconomy';

export const num = (value: number, precision = 0) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: precision });
export const rub = (value: number) => num(value) + ' ₽';
export const million = (value: number) => num(value / 1e6, 2) + ' млн ₽';
export const annualMln = (value: number) => million(value) + '/год';
export const annualRub = (value: number) => rub(value) + '/год';

type Study = ReturnType<typeof evaluate>;

export function paybackFormula(cash: number, initial: number, history: ReturnType<typeof timeline>) {
  const { simplePayback, discountedPayback } = history;
  const discounted = discountedPayback === null
    ? 'Пересечения нулевой линии на расчётном горизонте нет.'
    : (() => {
      const year = Math.ceil(discountedPayback) - 1;
      const previous = history.points[year].y;
      const increment = (history.points[year + 1]?.y ?? previous) - previous;
      return `Дисконтированная окупаемость — пересечение нулевой линии. ${year} + ${rub(Math.abs(previous))} / ${rub(increment)} = ${num(discountedPayback, 2)} года.`;
    })();
  return [
    simplePayback === null
      ? 'Простая окупаемость рассчитывается при положительном годовом потоке и ненулевых инвестициях.'
      : `Простая окупаемость = инвестиции / годовой поток = ${rub(initial)} / ${annualRub(cash)} = ${num(simplePayback, 2)} года.`,
    discounted,
  ];
}

const npv = (cash: number, initial: number, value: number) => [
  `NPV = −инвестиции + Σ (годовой поток / (1 + ${num(m.discount * 100)}%)ᵗ), где t = 1…${m.years}. Коэффициент аннуитета — ${num(annuity, 4)}.`,
  `−${rub(initial)} + (${annualRub(cash)}) × ${num(annuity, 4)} = ${rub(value)}.`,
];

export function formulas(
  input: TerminalInputs, config: ReturnType<typeof sizing>, result: Study,
  threshold: number | null, optimum: ReturnType<typeof optimise>, history: ReturnType<typeof timeline>,
) {
  const { service: s, costs: c, money: f, limits: t } = result;
  const waitCapacity = input.wait ? Math.floor(config.waitPlaces * effectiveHours * 60 / input.wait) : null;
  const dockCapacity = input.dock ? Math.floor(config.dockPlaces * effectiveHours * 60 / input.dock) : null;
  const place = (minutes: number, count: number) => [
    `Места = ⌈визиты × стоянка / (часы работы × 60 × целевая загрузка)⌉.`,
    `${input.visits} × ${minutes} мин / (${m.terminalHours} × 60 × ${num(m.utilisation, 2)}) = ${num(input.visits * minutes / (effectiveHours * 60), 2)}. Округление вверх → ${count} мест.`,
  ];
  return {
    operatorNPV: npv(f.cash, c.capex, f.npv),
    carrierNPV: npv(f.carrierCash, f.receiver, f.carrierNPV),
    conservative: npv(f.directSavings, f.receiver, f.conservativeNPV),
    cash: [
      'Годовой поток = выручка от зарядки − электроэнергия − обслуживание − прочие учтённые расходы.',
      `${rub(f.revenue)} − ${rub(f.electricity)} − ${rub(c.maintenance)} − ${rub(c.otherAnnual)} = ${annualRub(f.cash)}.`,
    ],
    payback: paybackFormula(f.cash, c.capex, history),
    threshold: [
      `Для текущих ${c.places} мест, подключения и тарифа ${rub(f.tariff)}/кВт·ч перебираем целое число визитов до ${s.physical ?? 0} в сутки. Для каждого потока заново рассчитываем энергию и проверяем NPV ≥ 0.`,
      f.tariff > gridUsefulCost
        ? `Требуемая энергия = (обслуживание + прочие расходы + инвестиции / аннуитет) / маржа = (${rub(c.maintenance)} + ${rub(c.otherAnnual)} + ${rub(c.capex)} / ${num(annuity, 4)}) / ${rub(f.tariff - gridUsefulCost)} = ${num((c.maintenance + c.otherAnnual + c.capex / annuity) / (f.tariff - gridUsefulCost))} кВт·ч/год.`
        : 'При текущей цене удельная маржа отсутствует.',
      threshold === null ? 'При этой конфигурации порог недостижим.' : `Первый подходящий поток — ${threshold} визитов/сутки.`,
    ],
    required: [
      'Предварительная мощность = визиты × целевая энергия / (КПД × часы работы × загрузка).',
      `${input.visits} × ${m.targetKWh} / (${num(m.wirelessEfficiency, 2)} × ${m.terminalHours} × ${num(m.utilisation, 2)}) = ${num(config.rawKW, 2)} кВт. Округление вверх с шагом ${m.moduleKW} кВт → ${num(config.requiredKW)} кВт.`,
      'Для оценки по целевому объёму используется весь входящий поток. Фактическая потребность зависит от заряда при прибытии.',
    ],
    available: [
      input.manualGrid === null
        ? `Автоматический режим = расчётная потребность, ${num(config.availableKW)} кВт.`
        : `Ручной режим = введённый лимит ${num(config.availableKW)} кВт.`,
      'Лимит сети в Селятино требует подтверждения. Подключение в смете дополнительно ограничено суммарной входной мощностью установленных модулей.',
    ],
    waitPlaces: place(input.wait, config.waitPlaces),
    dockPlaces: place(input.dock, config.dockPlaces),
    physical: [
      `Доступно для расчёта ${m.terminalHours} × 60 × ${num(m.utilisation, 2)} = ${num(effectiveHours * 60)} мин на место в сутки.`,
      `Ожидание: ${waitCapacity === null ? 'нулевая стоянка' : `⌊${config.waitPlaces} × ${num(effectiveHours * 60)} / ${input.wait}⌋ = ${waitCapacity}`}. Погрузка: ${dockCapacity === null ? 'нулевая стоянка' : `⌊${config.dockPlaces} × ${num(effectiveHours * 60)} / ${input.dock}⌋ = ${dockCapacity}`}. ${s.physical === null ? 'Обе стоянки нулевые, предел по местам не оценивается.' : `Предел задаёт меньшая применимая оценка: ${s.physical} визитов/сутки.`}`,
    ],
    energyCapacity: [
      `Энергетический эквивалент = ⌊мощность подключения × эффективные часы × КПД / цель⌋.`,
      `⌊${num(s.inputKW)} × ${num(effectiveHours)} × ${num(m.wirelessEfficiency, 2)} / ${m.targetKWh}⌋ = ${s.energyCapacity} полных объёмов по ${m.targetKWh} кВт·ч/сутки.`,
      'Это верхняя граница по энергии. Результат конкретного визита зависит от времени стоянки, заряда батареи и одновременных сессий.',
    ],
    served: [
      `Обслуженный поток = минимум из ${input.visits} прибытий и ${s.physical === null ? 'доступных мест (при нулевой стоянке ограничения нет)' : s.physical + ' визитов по местам'} = ${s.served} визитов/сутки.`,
      `Расчётное число регулярно приезжающих тягачей = ${s.served} / ${num(m.visitsPerTruckDay, 1)} = ${num(s.trucks, 2)}. Для закупки приёмников это ${Math.ceil(s.trucks)} шт. при оснащении всего такого парка.`,
    ],
    optimum: [
      `Проверяем минимальные места для всего потока и уровни подключения до ${num(config.availableKW)} кВт с шагом ${m.optimisationStepKW} кВт, включая точный доступный предел, если он меньше суммарной мощности модулей.`,
      `При тарифе ${num(f.tariff, 2)} ₽/кВт·ч выбираем максимум NPV оператора при NPV обеих сторон ≥ 0. Поток распределён равномерно, зарядка заканчивается в пределах исходной стоянки.`,
      optimum ? `Лучший проверенный вариант: ${optimum.config.waitPlaces} + ${optimum.config.dockPlaces} мест, ${num(optimum.config.inputKW)} кВт, NPV оператора ${rub(optimum.result.money.npv)}.` : 'В проверенном диапазоне взаимовыгодного решения нет.',
    ],
    charge: [
      `Средняя энергия = Σ (доля категории × энергия за визит) = ${s.groups.map(g => num(g.share, 1) + ' × ' + num(g.energy, 2)).join(' + ')} = ${num(s.energy, 2)} кВт·ч/визит.`,
      `Одновременная сетевая мощность на тягач = min(${m.moduleKW} кВт, ${num(s.inputKW)} кВт / число активных тягачей). После достижения цели, смены зоны или отъезда мощность пересчитывается. Пик модели ${num(s.peakKW, 1)} кВт.`,
      `Энергия на каждом интервале = входная мощность × ${num(m.wirelessEfficiency, 2)} × минуты / 60. Суточный бюджет на батарее — ${num(s.dailyBatteryBudget)} кВт·ч.`,
    ],
    annualEnergy: [
      `${s.served} визитов/сутки × ${m.workDays} дней × ${num(s.energy, 3)} кВт·ч/визит = ${num(f.annualEnergy)} кВт·ч/год для батарей.`,
      `Из сети: ${num(f.annualEnergy)} / ${num(m.wirelessEfficiency, 2)} = ${num(f.gridEnergy)} кВт·ч/год.`,
    ],
    revenue: [
      `Выручка оператора = платежи перевозчиков = ${num(f.annualEnergy)} кВт·ч/год × ${num(f.tariff, 2)} ₽/кВт·ч = ${annualRub(f.revenue)}.`,
    ],
    electricity: [
      `Закупка = ${num(f.gridEnergy)} кВт·ч/год × ${m.gridTariff} ₽/кВт·ч = ${annualRub(f.electricity)}.`,
      `Один полезный кВт·ч обходится в ${m.gridTariff} / ${num(m.wirelessEfficiency, 2)} = ${num(gridUsefulCost, 2)} ₽ до обслуживания. Потери уже учтены в объёме закупки.`,
    ],
    capex: [
      `${c.places} мест × ${rub(m.equipment.module)} + ${c.blocks} комплектов × (${rub(m.equipment.cabinet)} + ${rub(m.equipment.inverterPair)}) + ${rub(c.connection)} за подключение + ${rub(c.design)} за проектирование и резерв = ${rub(c.capex)}.`,
      `Силовой комплект — шкаф и пара инверторов. Берём ⌈${num(s.inputKW)} / ${m.equipment.blockKW}⌉ = ${c.blocks} комплектов. Подключение = ${rub(m.equipment.connection300)} × ${num(s.inputKW)} / ${m.equipment.blockKW}.`,
    ],
    maintenance: [
      `${c.places} мест × ${annualRub(m.equipment.placeMaintenance)} = ${annualRub(c.maintenance)}. Сумма за место — фиксированное проектное допущение.`,
      `При росте обслуживания на 25% NPV снизится на ${rub(c.maintenance * 0.25 * annuity)} до ${rub(f.npv - c.maintenance * 0.25 * annuity)}.`,
    ],
    tariff: [
      `Проводной тариф на общей базе = ${m.wiredTariff} / ${m.wiredMeterToBattery} = ${num(wiredUsefulTariff, 2)} ₽/кВт·ч. Публичный ориентир относится к отпущенной DC-энергии, принятой равной полезной энергии. КПД проводной станции нужен для расчёта времени из её входной мощности.`,
      t.minimum === null
        ? 'Минимальный тариф оператора требует ненулевого годового объёма зарядки.'
        : `Порог оператора = ${num(gridUsefulCost)} + (${rub(c.maintenance)} + ${rub(c.otherAnnual)} + ${rub(c.capex)} / ${num(annuity, 4)}) / ${num(f.annualEnergy)} = ${num(t.minimum, 3)} ₽/кВт·ч.`,
      t.carrierMax === null
        ? 'Предел перевозчика требует ненулевого объёма HybridCell на один тягач.'
        : `Предел перевозчика = ${num(wiredUsefulTariff)} + (${rub(f.extraMargin)} − ${rub(f.receiver)} / ${num(annuity, 4)}) / ${num(f.energy)} = ${num(t.carrierMax, 3)} ₽/кВт·ч.`,
      t.recommended !== null
        ? `Рекомендация ${num(t.recommended, 2)} ₽/кВт·ч. Из тарифов с шагом 0,10 ₽ выбираем ближайший к ${m.preferredTariff} ₽, обеспечивающий NPV ≥ 0 и цену ниже проводной.`
        : t.feasible ? `В расчётном интервале нет цены с шагом 0,10 ₽. Показан ориентир ${m.preferredTariff} ₽.` : `Доступного интервала нет. Показан ориентир ${m.preferredTariff} ₽ для оценки сценария.`,
    ],
    conservativeTariff: [
      t.conservativeMax === null
        ? 'Без годовой подзарядки предел тарифа не определяется.'
        : `Без дополнительной прибыли предел = проводной тариф − ежегодный эквивалент приёмника / энергия HybridCell = ${num(wiredUsefulTariff)} − (${rub(f.receiver)} / ${num(annuity, 4)}) / ${num(f.energy)} = ${num(t.conservativeMax, 3)} ₽/кВт·ч.`,
    ],
    wiredCost: [
      `Без HybridCell = ${num(s.need, 2)} кВт·ч/визит × ${f.annualVisits} визитов/год × ${num(wiredUsefulTariff)} ₽/кВт·ч = ${annualRub(f.wiredCost)}.`,
      'Междусменная зарядка одинакова для двух сценариев. Сравнение включает только внутрисменные расходы.',
    ],
    hybridCost: [
      `За визит: ${num(s.energy, 2)} кВт·ч по ${num(f.tariff, 2)} ₽ и оставшиеся ${num(s.need - s.energy, 2)} кВт·ч по ${num(wiredUsefulTariff, 2)} ₽. За ${f.annualVisits} визитов — ${annualRub(f.hybridCost)}.`,
      'Приёмник оплачивается один раз и учитывается в NPV перевозчика.',
    ],
    savings: [
      `${annualRub(f.wiredCost)} − ${annualRub(f.hybridCost)} = ${annualRub(f.directSavings)}. Это эффект от цены энергии.`,
    ],
    time: [
      `Мощность проводной станции на батарее = ${m.wiredInputKW} × ${num(m.wiredEfficiency, 2)} = ${wiredUsefulKW} кВт.`,
      `Средняя отдельная остановка = энергия / ${wiredUsefulKW} × 60. Без HybridCell ${num(s.wiredMinutes, 2)} мин, с HybridCell ${num(s.remainingMinutes, 2)} мин на визит.`,
      `Высвобождается (${num(s.wiredMinutes, 2)} − ${num(s.remainingMinutes, 2)}) × ${f.annualVisits} / 60 = ${num(f.hours, 2)} ч/год. При одном водителе это столько же человеко-часов.`,
    ],
    margin: [
      `${num(f.hours, 2)} ч × ${num(m.productiveShare * 100)}% × ${rub(m.marginPerProductiveHour)}/продуктивный час = ${annualRub(f.extraMargin)}.`,
      'Доля продуктивного времени и вклад часа в прибыль — сценарные оценки. Прибыль реализуется только при наличии дополнительной работы.',
    ],
    carrierCash: [
      `Экономия на энергии ${rub(f.directSavings)} + потенциальная маржинальная прибыль ${rub(f.extraMargin)} = ${annualRub(f.carrierCash)}.`,
      `Приёмник ${rub(f.receiver)} учитывается отдельно как расход в момент установки.`,
    ],
    labor: [
      `Альтернативный сценарий: при фактическом сокращении оплачиваемого времени на все ${num(f.hours, 2)} ч, ставка ${rub(m.avoidableLaborPerHour)}/ч даёт до ${annualRub(f.alternativeLaborSaving)}. Эта экономия не входит в денежный поток и NPV перевозчика.`,
    ],
  };
}

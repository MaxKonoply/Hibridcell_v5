import { effectiveHours, freight as m, type TerminalInputs, type charging, type estimate, type sizing } from '../models/freightEconomy';

export const num = (value: number, precision = 0) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: precision });
export const rub = (value: number) => num(value) + ' ₽';
export const million = (value: number) => num(value / 1e6, 2) + ' млн ₽';
export const annualRub = (value: number) => rub(value) + '/год';

export function formulas(
  input: TerminalInputs, config: ReturnType<typeof sizing>, s: ReturnType<typeof charging>, c: ReturnType<typeof estimate>,
) {
  const waitCapacity = input.wait ? Math.floor(config.waitPlaces * effectiveHours * 60 / input.wait) : null;
  const dockCapacity = input.dock ? Math.floor(config.dockPlaces * effectiveHours * 60 / input.dock) : null;
  const place = (minutes: number, count: number) => [
    `Места = ⌈визиты × стоянка / (часы работы × 60 × целевая загрузка)⌉.`,
    `${input.visits} × ${minutes} мин / (${m.terminalHours} × 60 × ${num(m.utilisation, 2)}) = ${num(input.visits * minutes / (effectiveHours * 60), 2)}. Округление вверх → ${count} мест.`,
  ];
  return {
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
    ],
    charge: [
      `Средняя энергия = Σ (доля категории × энергия за визит) = ${s.groups.map(g => num(g.share, 1) + ' × ' + num(g.energy, 2)).join(' + ')} = ${num(s.energy, 2)} кВт·ч/визит.`,
      `Одновременная сетевая мощность на тягач = min(${m.moduleKW} кВт, ${num(s.inputKW)} кВт / число активных тягачей). После достижения цели, смены зоны или отъезда мощность пересчитывается. Пик модели ${num(s.peakKW, 1)} кВт.`,
      `Энергия на каждом интервале = входная мощность × ${num(m.wirelessEfficiency, 2)} × минуты / 60. Суточный бюджет на батарее — ${num(s.dailyBatteryBudget)} кВт·ч.`,
    ],
    annualEnergy: [
      `${s.served} визитов/сутки × ${m.workDays} дней × ${num(s.energy, 3)} кВт·ч/визит = ${num(s.terminalEnergyKWh)} кВт·ч/год для батарей.`,
      `Из сети: ${num(s.terminalEnergyKWh)} / ${num(m.wirelessEfficiency, 2)} = ${num(s.terminalEnergyKWh / m.wirelessEfficiency)} кВт·ч/год.`,
    ],
    capex: [
      `${c.places} мест × ${rub(m.equipment.module)} + ${c.blocks} комплектов × (${rub(m.equipment.cabinet)} + ${rub(m.equipment.inverterPair)}) + ${rub(c.connection)} за подключение + ${rub(c.design)} за проектирование и резерв = ${rub(c.capex)}.`,
      `Силовой комплект — шкаф и пара инверторов. Берём ⌈${num(s.inputKW)} / ${m.equipment.blockKW}⌉ = ${c.blocks} комплектов. Подключение = ${rub(m.equipment.connection300)} × ${num(s.inputKW)} / ${m.equipment.blockKW}.`,
    ],
    maintenance: [
      `${c.places} мест × ${annualRub(m.equipment.placeMaintenance)} = ${annualRub(c.maintenance)}. Сумма за место — фиксированное проектное допущение.`,
    ],
  };
}

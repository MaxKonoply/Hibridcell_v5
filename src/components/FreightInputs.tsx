import { NumberInput } from './Controls';
import type { BudgetSettings, CommercialSettings } from '../models/freightChain';
import type { ChargingSettings } from '../models/freightEconomy';

type Field<T> = {
  key: keyof T;
  label: string;
  unit: string;
  min?: number;
  max: number;
  scale?: number;
  step?: number;
  integer?: boolean;
};
type Values<T> = { [K in keyof T]: number };
type Group<T> = { label: string; description?: string; fields: Field<T>[] };

function money<T>(key: keyof T, label: string, unit = 'тыс. ₽'): Field<T> {
  return { key, label, unit, scale: 1000, max: 1_000_000, step: 0.1 };
}

export const budgetGroups: Group<BudgetSettings>[] = [
  { label: 'Площадка и оборудование', fields: [
    money('modulePrice', 'Цена дорожного модуля'),
    money('worksPerPlace', 'Работы на одно место'),
    money('cabinet', 'Цена силового шкафа'),
    money('inverter', 'Цена одного инвертора'),
    money('connectionPerBlock', 'Подключение одного силового комплекта'),
    money('design', 'Проектирование, испытания и резерв'),
    money('installationBase', 'Базовая доплата за монтаж'),
    { key: 'installationIncludedModules', label: 'Модулей в базовой доплате', unit: 'шт.', max: 1000, integer: true },
    money('installationExtraModule', 'Доплата за каждый дополнительный модуль'),
  ] },
  { label: 'Тягачи и эксплуатация', fields: [
    money('receiverPrice', 'Цена бортового приёмника'),
    money('receiverInstall', 'Установка приёмника'),
    money('placeMaintenance', 'Обслуживание одного зарядного места', 'тыс. ₽/год'),
    money('otherAnnual', 'Прочие расходы оператора', 'тыс. ₽/год'),
  ] },
  { label: 'Собственная проводная зарядка', fields: [
    money('wiredStationPrice', 'Цена одной станции'),
    money('wiredStationInstall', 'Монтаж одной станции'),
    money('wiredConnectionForThree', 'Подключение трёх станций'),
    money('wiredDesign', 'Проектирование площадки'),
    money('wiredMaintenancePerStation', 'Обслуживание одной станции', 'тыс. ₽/год'),
  ] },
  { label: 'Затраты HybridCell', fields: [
    money('payrollMonthly', 'ФОТ до запуска', 'тыс. ₽/мес.'),
    { key: 'developmentMonths', label: 'Срок разработки', unit: 'мес.', max: 60, step: 0.5 },
    { key: 'deploymentMonths', label: 'Срок внедрения', unit: 'мес.', max: 60, step: 0.5 },
    money('developerSupportAnnual', 'Поддержка после запуска', 'тыс. ₽/год'),
  ] },
];

export const commercialGroups: Group<CommercialSettings>[] = [
  { label: 'Тариф и экономика участников', fields: [
    { key: 'hybridRate', label: 'Тариф оператора для перевозчика', unit: '₽/кВт·ч', max: 100, step: 0.01 },
    { key: 'royalty', label: 'Вознаграждение HybridCell', unit: '₽/кВт·ч', max: 100, step: 0.01 },
    { key: 'equipmentMarginPercent', label: 'Маржа от цены поставки', unit: '%', max: 100, step: 0.1 },
    { key: 'operatorReceiverShare', label: 'Доля оператора в оплате приёмников', unit: '%', max: 100, scale: 0.01, step: 0.1 },
    { key: 'marginPerHour', label: 'Прибыль за продуктивный час', unit: '₽/ч', max: 100_000 },
    { key: 'productiveShare', label: 'Доля сэкономленного времени под заказы', unit: '%', max: 100, scale: 0.01, step: 0.1 },
    { key: 'visitsPerTruck', label: 'Визитов в сутки на тягач', unit: 'визитов', min: 1, max: 30, step: 0.1 },
    { key: 'wiredChargingHours', label: 'Доступное время зарядки на своей базе', unit: 'ч/сут.', min: 1, max: 24, step: 0.5 },
    { key: 'years', label: 'Горизонт расчёта', unit: 'лет', min: 1, max: 30, integer: true },
    { key: 'discount', label: 'Ставка дисконтирования', unit: '%', max: 100, scale: 0.01, step: 0.1 },
  ] },
];

export const operatingGroups: Group<ChargingSettings>[] = [
  { label: 'Терминал и зарядка', fields: [
    { key: 'workDays', label: 'Рабочих дней в году', unit: 'дней', min: 1, max: 366, integer: true },
    { key: 'terminalHours', label: 'Рабочее окно терминала', unit: 'ч', min: 1, max: 24, step: 0.5 },
    { key: 'utilisation', label: 'Загрузка мест при расчёте', unit: '%', min: 1, max: 100, scale: 0.01 },
    { key: 'gridAt100Visits', label: 'Базовая мощность на 100 визитов', unit: 'кВт', min: 1, max: 6000 },
    { key: 'blockKW', label: 'Мощность силового комплекта', unit: 'кВт', min: 1, max: 6000 },
    { key: 'moduleKW', label: 'Максимальная мощность на модуль', unit: 'кВт', min: 1, max: 1500 },
    { key: 'wiredInputKW', label: 'Мощность проводной зарядки', unit: 'кВт', min: 1, max: 1500 },
    { key: 'wirelessEfficiency', label: 'КПД HybridCell', unit: '%', min: 1, max: 100, scale: 0.01, step: 0.1 },
    { key: 'wiredEfficiency', label: 'КПД проводной зарядки', unit: '%', min: 1, max: 100, scale: 0.01, step: 0.1 },
  ] },
  { label: 'Тягачи и маршрут', description: 'Одинаковые веса дают равные доли визитов. Доли показаны в таблице зарядки.', fields: [
    { key: 'batteryKWh', label: 'Ёмкость батареи', unit: 'кВт·ч', min: 1, max: 3000 },
    { key: 'consumptionKWhKm', label: 'Расход энергии', unit: 'кВт·ч/км', min: 0.1, max: 20, step: 0.1 },
    { key: 'nextKm', label: 'Расстояние до следующей зарядки', unit: 'км', max: 3000 },
    { key: 'reserveSOC', label: 'Резерв батареи', unit: '%', max: 100, scale: 0.01 },
    { key: 'socHigh', label: 'Высокий заряд при въезде', unit: '%', max: 100, scale: 0.01 },
    { key: 'socMedium', label: 'Средний заряд при въезде', unit: '%', max: 100, scale: 0.01 },
    { key: 'socLow', label: 'Низкий заряд при въезде', unit: '%', max: 100, scale: 0.01 },
    { key: 'highWeight', label: 'Вес группы с высоким зарядом', unit: '', max: 100, step: 0.1 },
    { key: 'mediumWeight', label: 'Вес группы со средним зарядом', unit: '', max: 100, step: 0.1 },
    { key: 'lowWeight', label: 'Вес группы с низким зарядом', unit: '', max: 100, step: 0.1 },
  ] },
];

export function FreightFields<T extends Values<T>>({ groups, value, onChange }: {
  groups: Group<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return groups.map(({ label, description, fields }) => <fieldset className="fe-input-group" key={label}>
    <legend>{label}</legend>
    {description && <p>{description}</p>}
    {fields.map(({ key, label: fieldLabel, unit, min, max, scale = 1, step, integer }) =>
      <NumberInput key={String(key)} label={fieldLabel} unit={unit} min={min} max={max} step={step}
        value={Number((value[key] / scale).toFixed(6))}
        onChange={next => onChange({ ...value, [key]: (integer ? Math.round(next) : next) * scale })}/>,
    )}
  </fieldset>);
}

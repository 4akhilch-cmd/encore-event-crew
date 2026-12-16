/**
 * @module core/ag1/season-estimate
 * Deterministic Indian seasonal weather estimate by event month and city region.
 * Used immediately in the Weather tab and Cockpit rain tile before `/api/climate`
 * responds, and as an honest fallback when `/api/climate` fails or times out.
 */

/** Qualitative rain risk band for a seasonal estimate. */
export type RainChanceBand = 'low' | 'medium' | 'high';

/** Seasonal weather outlook returned synchronously for any city + ISO date. */
export interface SeasonEstimate {
  readonly rainChance: RainChanceBand;
  readonly percent: number;
  readonly tempRange: string;
  readonly line: string;
  readonly cityLabel: string;
  readonly monthName: string;
  readonly isHeatSeason: boolean;
}

type IndiaRegion = 'south-east' | 'west-coast' | 'north-central' | 'india-average';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const SOUTH_EAST_CITIES = new Set([
  'chennai',
  'hyderabad',
  'bengaluru',
  'bangalore',
  'kochi',
  'kolkata',
  'visakhapatnam',
  'madurai',
  'coimbatore',
  'bhubaneswar',
  'thiruvananthapuram',
  'puducherry',
]);

const WEST_COAST_CITIES = new Set([
  'mumbai',
  'pune',
  'goa',
  'ahmedabad',
  'surat',
  'vadodara',
  'nashik',
]);

const NORTH_CENTRAL_CITIES = new Set([
  'delhi',
  'delhi ncr',
  'new delhi',
  'gurugram',
  'noida',
  'jaipur',
  'lucknow',
  'chandigarh',
  'indore',
  'bhopal',
  'nagpur',
  'udaipur',
  'patna',
]);

function resolveRegion(city: string | undefined): {
  readonly region: IndiaRegion;
  readonly cityLabel: string;
} {
  const trimmed = city?.trim() ?? '';
  if (!trimmed) return { region: 'india-average', cityLabel: 'India average' };
  const key = trimmed.toLowerCase();
  if (SOUTH_EAST_CITIES.has(key)) return { region: 'south-east', cityLabel: trimmed };
  if (WEST_COAST_CITIES.has(key)) return { region: 'west-coast', cityLabel: trimmed };
  if (NORTH_CENTRAL_CITIES.has(key)) return { region: 'north-central', cityLabel: trimmed };
  return { region: 'india-average', cityLabel: 'India average' };
}

function parseMonthIndex(isoDate: string): number {
  const parts = isoDate.split('-');
  const month = Number(parts[1]);
  if (!Number.isInteger(month) || month < 1 || month > 12) return 0;
  return month - 1;
}

interface SeasonMetrics {
  readonly rainChance: RainChanceBand;
  readonly percent: number;
  readonly tempRange: string;
  readonly isHeatSeason: boolean;
  readonly advice: string;
}

function summerOrWinterMetrics(monthNum: number, region: IndiaRegion): SeasonMetrics {
  if (monthNum >= 3 && monthNum <= 5) {
    const tempRange = region === 'west-coast' ? '22-35°C' : '24-40°C';
    return {
      rainChance: 'low',
      percent: 8,
      tempRange: monthNum === 3 && region === 'west-coast' ? '18-34°C' : tempRange,
      isHeatSeason: true,
      advice:
        'No rain signs for that day, so an outdoor setup is fine. Keep shade and water for the afternoon.',
    };
  }
  return {
    rainChance: 'low',
    percent: 6,
    tempRange: region === 'north-central' ? '10-23°C' : '18-29°C',
    isHeatSeason: false,
    advice: 'Crisp winter weather — outdoor events are comfortable; add warm lighting at night.',
  };
}

function seasonMetrics(monthNum: number, region: IndiaRegion): SeasonMetrics {
  if (monthNum >= 6 && monthNum <= 9) {
    const percent = region === 'west-coast' ? 72 : region === 'north-central' ? 58 : 62;
    return {
      rainChance: 'high',
      percent,
      tempRange: '24-32°C',
      isHeatSeason: false,
      advice: 'Peak monsoon season — keep a covered hall or waterproof pandal ready.',
    };
  }
  if (monthNum === 10 || monthNum === 11) {
    const isSouthEast = region === 'south-east';
    return {
      rainChance: isSouthEast ? 'medium' : 'low',
      percent: isSouthEast ? 34 : 14,
      tempRange: isSouthEast ? '22-30°C' : '18-30°C',
      isHeatSeason: false,
      advice: isSouthEast
        ? 'Northeast monsoon showers are possible — keep a quick-cover tent backup.'
        : 'Pleasant post-monsoon air — outdoor setup works well with light evening cover.',
    };
  }
  return summerOrWinterMetrics(monthNum, region);
}

/**
 * Computes a deterministic seasonal weather outlook for an Indian city and ISO date.
 * @param city Optional event city; unknown or blank falls back to "India average".
 * @param isoDate ISO `YYYY-MM-DD` event date.
 * @returns Seasonal estimate with rain band, percentage, temperature range, and readable line.
 */
export function estimateSeasonalWeather(city: string | undefined, isoDate: string): SeasonEstimate {
  const monthIdx = parseMonthIndex(isoDate);
  const monthNum = monthIdx + 1;
  const monthName = MONTH_NAMES[monthIdx] ?? 'January';
  const { region, cityLabel } = resolveRegion(city);
  const metrics = seasonMetrics(monthNum, region);
  const line = `Seasonal outlook for ${cityLabel} in ${monthName}: ${metrics.rainChance} rain chance (~${String(metrics.percent)}%), ${metrics.tempRange}. ${metrics.advice}`;
  return {
    rainChance: metrics.rainChance,
    percent: metrics.percent,
    tempRange: metrics.tempRange,
    line,
    cityLabel,
    monthName,
    isHeatSeason: metrics.isHeatSeason,
  };
}

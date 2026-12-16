import { describe, expect, it } from 'vitest';
import { estimateSeasonalWeather } from '../../src/core/ag1/season-estimate';

describe('core/ag1/season-estimate', () => {
  it('returns monsoon high rain across regions in Jun-Sep', () => {
    const mumbai = estimateSeasonalWeather('Mumbai', '2027-07-18');
    expect(mumbai.rainChance).toBe('high');
    expect(mumbai.percent).toBe(72);
    expect(mumbai.line).toContain('Mumbai in July');

    const delhi = estimateSeasonalWeather('Delhi NCR', '2027-08-10');
    expect(delhi.rainChance).toBe('high');
    expect(delhi.percent).toBe(58);

    const hyd = estimateSeasonalWeather('Hyderabad', '2027-06-15');
    expect(hyd.rainChance).toBe('high');
    expect(hyd.percent).toBe(62);
  });

  it('distinguishes Oct-Nov northeast monsoon in south/east vs north/west', () => {
    const chennai = estimateSeasonalWeather('Chennai', '2027-10-22');
    expect(chennai.rainChance).toBe('medium');
    expect(chennai.percent).toBe(34);

    const jaipur = estimateSeasonalWeather('Jaipur', '2027-11-05');
    expect(jaipur.rainChance).toBe('low');
    expect(jaipur.percent).toBe(14);
  });

  it('returns low rain with heat advice in Mar-May and crisp winter in Dec-Feb', () => {
    const pune = estimateSeasonalWeather('Pune', '2027-03-14');
    expect(pune.rainChance).toBe('low');
    expect(pune.percent).toBe(8);
    expect(pune.tempRange).toBe('18-34°C');
    expect(pune.isHeatSeason).toBe(true);
    expect(pune.line).toContain('Seasonal outlook for Pune in March');
    expect(pune.line).toContain('Keep shade and water for the afternoon.');

    const lucknowMay = estimateSeasonalWeather('Lucknow', '2027-05-10');
    expect(lucknowMay.tempRange).toBe('24-40°C');

    const delhiDec = estimateSeasonalWeather('Delhi', '2027-12-20');
    expect(delhiDec.rainChance).toBe('low');
    expect(delhiDec.tempRange).toBe('10-23°C');
  });

  it('falls back to India average for blank or unknown cities and invalid month strings', () => {
    const unknown = estimateSeasonalWeather('Shillong', '2027-01-15');
    expect(unknown.cityLabel).toBe('India average');
    expect(unknown.tempRange).toBe('18-29°C');

    const blank = estimateSeasonalWeather('   ', 'bad-date');
    expect(blank.cityLabel).toBe('India average');
    expect(blank.monthName).toBe('January');
  });
});

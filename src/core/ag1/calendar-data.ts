/**
 * @module core/ag1/calendar-data
 * Sourced 2026–2027 Indian public holiday, festival, exam-season, city-aware
 * monsoon, and peak wedding-season reference tables.
 */

/** One Indian public holiday or major festival entry. */
export interface IndianHoliday {
  readonly date: string;
  readonly name: string;
  readonly approx: boolean;
  readonly kind: 'national' | 'festival';
}

/*
 * Source (Gazetted & Restricted Holidays, Government of India — DoPT):
 * https://dopt.gov.in/notifications/gazetted-holidays
 * https://www.india.gov.in/calendar
 * Note: Lunar/regional festival dates (Holi, Eid, Raksha Bandhan, Ganesh
 * Chaturthi, Navratri, Dussehra, Diwali, Guru Nanak Jayanti) are marked
 * `approx: true` because moon-sighting / panchang dates can shift by ±1 day.
 */
/** Major Indian public holidays and festivals for 2026–2027. */
export const INDIAN_HOLIDAYS_2026_2027: readonly IndianHoliday[] = [
  // 2026
  { date: '2026-01-14', name: 'Makar Sankranti / Pongal', approx: false, kind: 'festival' },
  { date: '2026-01-26', name: 'Republic Day', approx: false, kind: 'national' },
  { date: '2026-02-15', name: 'Mahashivratri', approx: true, kind: 'festival' },
  { date: '2026-03-04', name: 'Holi', approx: true, kind: 'festival' },
  { date: '2026-03-20', name: 'Eid al-Fitr', approx: true, kind: 'festival' },
  { date: '2026-04-03', name: 'Good Friday', approx: false, kind: 'national' },
  { date: '2026-05-27', name: 'Eid al-Adha (Bakrid)', approx: true, kind: 'festival' },
  { date: '2026-08-15', name: 'Independence Day', approx: false, kind: 'national' },
  { date: '2026-08-28', name: 'Raksha Bandhan', approx: true, kind: 'festival' },
  { date: '2026-09-14', name: 'Ganesh Chaturthi', approx: true, kind: 'festival' },
  { date: '2026-10-02', name: 'Gandhi Jayanti', approx: false, kind: 'national' },
  { date: '2026-10-11', name: 'Navratri begins', approx: true, kind: 'festival' },
  { date: '2026-10-20', name: 'Dussehra (Vijayadashami)', approx: true, kind: 'festival' },
  { date: '2026-11-08', name: 'Diwali', approx: true, kind: 'festival' },
  { date: '2026-11-24', name: 'Guru Nanak Jayanti', approx: true, kind: 'festival' },
  { date: '2026-12-25', name: 'Christmas', approx: false, kind: 'national' },
  // 2027
  { date: '2027-01-14', name: 'Makar Sankranti / Pongal', approx: false, kind: 'festival' },
  { date: '2027-01-26', name: 'Republic Day', approx: false, kind: 'national' },
  { date: '2027-03-06', name: 'Mahashivratri', approx: true, kind: 'festival' },
  { date: '2027-03-10', name: 'Eid al-Fitr', approx: true, kind: 'festival' },
  { date: '2027-03-22', name: 'Holi', approx: true, kind: 'festival' },
  { date: '2027-03-26', name: 'Good Friday', approx: false, kind: 'national' },
  { date: '2027-05-17', name: 'Eid al-Adha (Bakrid)', approx: true, kind: 'festival' },
  { date: '2027-08-15', name: 'Independence Day', approx: false, kind: 'national' },
  { date: '2027-08-17', name: 'Raksha Bandhan', approx: true, kind: 'festival' },
  { date: '2027-09-04', name: 'Ganesh Chaturthi', approx: true, kind: 'festival' },
  { date: '2027-10-01', name: 'Navratri begins', approx: true, kind: 'festival' },
  { date: '2027-10-02', name: 'Gandhi Jayanti', approx: false, kind: 'national' },
  { date: '2027-10-10', name: 'Dussehra (Vijayadashami)', approx: true, kind: 'festival' },
  { date: '2027-10-29', name: 'Diwali', approx: true, kind: 'festival' },
  { date: '2027-11-14', name: 'Guru Nanak Jayanti', approx: true, kind: 'festival' },
  { date: '2027-12-25', name: 'Christmas', approx: false, kind: 'national' },
];

/*
 * Source (CBSE & Indian university academic calendars):
 * https://www.cbse.gov.in/
 */
/** Months (1-12) with major Indian board or university semester exams. */
export const EXAM_MONTHS = {
  boardExams: [2, 3, 4] as readonly number[],
  semesterExams: [4, 5, 11, 12] as readonly number[],
} as const;

/*
 * Source (India Meteorological Department normal monsoon onset/withdrawal):
 * https://mausam.imd.gov.in/
 */
/** City-aware monsoon months (1-12); default covers SW monsoon Jun–Sep. */
export const CITY_MONSOON_MONTHS: Readonly<Record<string, readonly number[]>> = {
  chennai: [10, 11, 12],
  kochi: [6, 7, 8, 9, 10],
  mumbai: [6, 7, 8, 9],
  delhi: [7, 8, 9],
  jaipur: [7, 8, 9],
  chandigarh: [7, 8, 9],
};

/** Default SW monsoon months (Jun–Sep) for cities not overridden above. */
export const DEFAULT_MONSOON_MONTHS: readonly number[] = [6, 7, 8, 9];

/*
 * Source (Traditional Indian wedding muhurat peak seasons):
 * https://www.india.gov.in/calendar
 */
/** Months (1-12) with peak Indian wedding venue & vendor demand. */
export const PEAK_WEDDING_MONTHS: readonly number[] = [1, 2, 4, 5, 11, 12];

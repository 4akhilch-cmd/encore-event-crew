import { describe, expect, it } from 'vitest';
import { parseBrief } from '../../src/core/ag1/parse-brief';
import { evaluateWhatIf } from '../../src/core/ag1/what-if';
import type { FinalPlan } from '../../src/core/types';

const TODAY = '2026-12-16';

const SAMPLE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-14',
    budget: 800_000,
    guests: 300,
    city: 'Hyderabad',
    venue: 'outdoor',
    startTime: '19:00',
    today: TODAY,
  },
  mastermind: { summary: 'Wedding plan', tasks: [] },
  schedule: [],
  budget: [
    { category: 'Venue', amount: 200_000, note: 'Lawn' },
    { category: 'Catering', amount: 300_000, note: '300 guests' },
    { category: 'Decor', amount: 150_000, note: 'Stage' },
    { category: 'Entertainment', amount: 100_000, note: 'DJ' },
    { category: 'Contingency', amount: 50_000, note: 'Reserve' },
  ],
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

describe('core/ag1/parse-brief (25+ English and Hinglish sentences)', () => {
  const cases: readonly {
    readonly name: string;
    readonly text: string;
    readonly expected: Record<string, unknown>;
  }[] = [
    {
      name: 'hero Hinglish wedding sentence',
      text: 'Mere bhai ki shaadi hai Hyderabad mein, 300 log, budget 8 lakh, 14 Feb ko, garden mein shaam 7 baje',
      expected: {
        eventType: 'wedding',
        city: 'Hyderabad',
        guests: 300,
        budget: 800_000,
        eventDate: '2027-02-14',
        venue: 'outdoor',
        startTime: '19:00',
      },
    },
    {
      name: 'English birthday with 50k and terrace',
      text: 'Planning a birthday for 45 guests in Pune on 20 Jan 2027, budget 50k on a terrace at 6:30 pm',
      expected: {
        eventType: 'birthday',
        guests: 45,
        city: 'Pune',
        eventDate: '2027-01-20',
        budget: 50_000,
        venue: 'outdoor',
        startTime: '18:30',
      },
    },
    {
      name: 'corporate summit in Bangalore alias',
      text: 'Annual tech conference in Bangalore for 250 attendees, ₹12,50,000 budget, 15/03/2027 in an auditorium at 09:30',
      expected: {
        eventType: 'conference',
        city: 'Bengaluru',
        guests: 250,
        budget: 1_250_000,
        eventDate: '2027-03-15',
        venue: 'indoor',
        startTime: '09:30',
      },
    },
    {
      name: 'office party in Mumbai with 5L shorthand',
      text: 'Office party in Bombay for around 2 hundred people, 5L budget, banquet hall, 8 pm',
      expected: {
        eventType: 'corporate',
        city: 'Mumbai',
        guests: 200,
        budget: 500_000,
        venue: 'indoor',
        startTime: '20:00',
      },
    },
    {
      name: 'Hinglish janamdin with ek lakh',
      text: 'Beti ka janamdin hai Jaipur mein, 80 mehman, ek lakh budget, subah 11 baje',
      expected: {
        eventType: 'birthday',
        city: 'Jaipur',
        guests: 80,
        budget: 100_000,
        startTime: '11:00',
      },
    },
    {
      name: 'Hinglish dhai lakh and raat 9 baje',
      text: 'Sangeet night in Delhi, 180 log, dhai lakh budget, farmhouse, raat 9 baje',
      expected: {
        eventType: 'wedding',
        city: 'Delhi',
        guests: 180,
        budget: 250_000,
        venue: 'outdoor',
        startTime: '21:00',
      },
    },
    {
      name: 'college fest maps to party',
      text: 'College fest in Chennai for 500 people, budget 4.5 lakh, open air lawn, Feb 28 2027',
      expected: {
        eventType: 'party',
        city: 'Chennai',
        guests: 500,
        budget: 450_000,
        venue: 'outdoor',
        eventDate: '2027-02-28',
      },
    },
    {
      name: 'developer meetup with relative date in 3 months',
      text: 'Community meetup in Kochi for 60 pax in 3 months, budget 75k, indoor hotel',
      expected: {
        eventType: 'meetup',
        city: 'Kochi',
        guests: 60,
        eventDate: '2027-03-16',
        budget: 75_000,
        venue: 'indoor',
      },
    },
    {
      name: 'next Saturday relative weekday',
      text: 'Housewarming party next Saturday in Kolkata for 40 guests, 60k budget',
      expected: {
        eventType: 'party',
        city: 'Kolkata',
        guests: 40,
        budget: 60_000,
        eventDate: '2026-12-26',
      },
    },
    {
      name: 'ISO date format and crore budget',
      text: 'Grand wedding in Ahmedabad on 2027-11-20 for 1000 guests, budget 1 crore, ballroom',
      expected: {
        eventType: 'wedding',
        city: 'Ahmedabad',
        eventDate: '2027-11-20',
        guests: 1000,
        budget: 10_000_000,
        venue: 'indoor',
      },
    },
    {
      name: 'in 2 weeks relative date',
      text: 'Team offsite corporate dinner in Chandigarh in 2 weeks for 35 people, budget 90000',
      expected: {
        eventType: 'corporate',
        city: 'Chandigarh',
        eventDate: '2026-12-30',
        guests: 35,
        budget: 90_000,
      },
    },
    {
      name: 'in 10 days with Lucknow and dopahar',
      text: 'Vivah reception in Lucknow in 10 days, 220 logon, 6 lakh, dopahar 1 baje',
      expected: {
        eventType: 'wedding',
        city: 'Lucknow',
        eventDate: '2026-12-26',
        guests: 220,
        budget: 600_000,
        startTime: '13:00',
      },
    },
    {
      name: 'New Delhi alias and 14th February 2027',
      text: 'Summit in New Delhi on 14th February 2027, 400 attendees, 15 lac budget, 10 am',
      expected: {
        eventType: 'conference',
        city: 'Delhi',
        eventDate: '2027-02-14',
        guests: 400,
        budget: 1_500_000,
        startTime: '10:00',
      },
    },
    {
      name: 'dedh lakh Hinglish number',
      text: 'Bday party in Hyd for 50 log, dedh lakh, rooftop, 7:30 pm',
      expected: {
        eventType: 'birthday',
        city: 'Hyderabad',
        guests: 50,
        budget: 150_000,
        venue: 'outdoor',
        startTime: '19:30',
      },
    },
    {
      name: 'panch lakh and plain baje',
      text: 'Engagement in Pune, 120 guests, panch lakh, 6 baje',
      expected: {
        eventType: 'wedding',
        city: 'Pune',
        guests: 120,
        budget: 500_000,
        startTime: '18:00',
      },
    },
    {
      name: 'Madras alias and Rs. notation',
      text: 'Networking meetup in Madras, 90 people, Rs. 1,20,000, 05-04-2027',
      expected: {
        eventType: 'meetup',
        city: 'Chennai',
        guests: 90,
        budget: 120_000,
        eventDate: '2027-04-05',
      },
    },
    {
      name: 'Calcutta alias and two hundred word guests',
      text: 'Anniversary celebration in Calcutta for two hundred guests, 3.5L, hall',
      expected: {
        eventType: 'party',
        city: 'Kolkata',
        guests: 200,
        budget: 350_000,
        venue: 'indoor',
      },
    },
    {
      name: 'Cochin alias and beach outdoor',
      text: 'Nikah ceremony in Cochin on March 10, 2027, 150 guests, 4 lakh, beach',
      expected: {
        eventType: 'wedding',
        city: 'Kochi',
        eventDate: '2027-03-10',
        guests: 150,
        budget: 400_000,
        venue: 'outdoor',
      },
    },
    {
      name: 'Blr alias and morning 9:30',
      text: 'Townhall in Blr for 120 folks, 2.5 lakh, morning 9:30, conference room',
      expected: {
        eventType: 'corporate',
        city: 'Bengaluru',
        guests: 120,
        budget: 250_000,
        startTime: '09:30',
        venue: 'indoor',
      },
    },
    {
      name: 'NCR alias and evening 6',
      text: 'Farewell party in NCR, 75 people, 80k, poolside, evening 6',
      expected: {
        eventType: 'party',
        city: 'Delhi',
        guests: 75,
        budget: 80_000,
        venue: 'outdoor',
        startTime: '18:00',
      },
    },
    {
      name: 'this Sunday relative date',
      text: 'Tech talk meetup this Sunday, 30 attendees, 15k',
      expected: {
        eventType: 'meetup',
        eventDate: '2026-12-20',
        guests: 30,
        budget: 15_000,
      },
    },
    {
      name: 'same-year future date (Dec 25)',
      text: 'Christmas party on 25 Dec for 100 guests, 2 lakh',
      expected: {
        eventType: 'party',
        eventDate: '2026-12-25',
        guests: 100,
        budget: 200_000,
      },
    },
    {
      name: 'midnight 12 am and noon 12 pm',
      text: 'New year party on 31 Dec, 12 pm, 60 guests, 1.2 lakh',
      expected: {
        eventType: 'party',
        eventDate: '2026-12-31',
        startTime: '12:00',
        guests: 60,
        budget: 120_000,
      },
    },
    {
      name: 'do lakh and ac hall',
      text: 'Mehendi in Jaipur, 100 log, do lakh, ac hall, 4 pm',
      expected: {
        eventType: 'wedding',
        city: 'Jaipur',
        guests: 100,
        budget: 200_000,
        venue: 'indoor',
        startTime: '16:00',
      },
    },
    {
      name: 'empty string returns empty fields',
      text: '   ',
      expected: {},
    },
    {
      name: 'symposium with 1.5 cr',
      text: 'International symposium in Mumbai, 2000 guests, 1.5 cr, 2027-08-12',
      expected: {
        eventType: 'conference',
        city: 'Mumbai',
        guests: 2000,
        budget: 15_000_000,
        eventDate: '2027-08-12',
      },
    },
    {
      name: 'out-of-bounds guests, budget, invalid dates and invalid times are ignored',
      text: 'Just checking 50000 people, 500 crore, ₹0500, 100 hundred, 2027-02-30, 31/02/2027, 29 Feb 2027, Feb 30 2027, in 99 months, 15 pm, subah 15 baje, 25:00',
      expected: {},
    },
    {
      name: 'ek crore budget',
      text: 'Conference in Delhi for 500 guests, ek crore budget',
      expected: {
        eventType: 'conference',
        city: 'Delhi',
        guests: 500,
        budget: 10_000_000,
      },
    },
    {
      name: 'in 5 days and 12 am',
      text: 'Party in 5 days at 12 am for 20 guests, budget 25k',
      expected: {
        eventType: 'party',
        eventDate: '2026-12-21',
        startTime: '00:00',
        guests: 20,
        budget: 25_000,
      },
    },
    {
      name: 'Hinglish agle shanivaar and dhai sau log',
      text: 'Shaadi in Jaipur agle shanivaar, dhai sau log, do lakh budget',
      expected: {
        eventType: 'wedding',
        city: 'Jaipur',
        eventDate: '2026-12-26',
        guests: 250,
        budget: 200_000,
      },
    },
    {
      name: 'Hinglish 15 tareekh and dedh lakh',
      text: 'Janamdin party 15 tareekh ko Pune mein, ek sau log, dedh lakh',
      expected: {
        eventType: 'birthday',
        eventDate: '2027-01-15',
        city: 'Pune',
        guests: 100,
        budget: 150_000,
      },
    },
    {
      name: 'Office party on Friday 1.5 lakh',
      text: 'Office party for 80 people on Friday, budget 1.5 lakh',
      expected: {
        eventType: 'corporate',
        guests: 80,
        eventDate: '2026-12-18',
        budget: 150_000,
      },
    },
    {
      name: 'Hinglish agle ravivaar and paanch sau log',
      text: 'Fest in Delhi agle ravivaar, paanch sau log, 5 lakh',
      expected: {
        eventType: 'party',
        city: 'Delhi',
        eventDate: '2026-12-27',
        guests: 500,
        budget: 500_000,
      },
    },
    {
      name: 'Hinglish is somvaar and teen sau logon',
      text: 'Meetup is somvaar in Bengaluru, teen sau logon, 3 lakh',
      expected: {
        eventType: 'meetup',
        eventDate: '2026-12-21',
        city: 'Bengaluru',
        guests: 300,
        budget: 300_000,
      },
    },
    {
      name: 'Hinglish mangalvaar and 25 tareekh',
      text: 'Birthday 25 tareekh ko, 60 log, 40k',
      expected: {
        eventType: 'birthday',
        eventDate: '2026-12-25',
        guests: 60,
        budget: 40_000,
      },
    },
    {
      name: 'Hinglish budhvaar and char sau guests',
      text: 'Corporate offsite next budhvaar in Mumbai, char sau guests, 7 lakh',
      expected: {
        eventType: 'corporate',
        eventDate: '2026-12-23',
        city: 'Mumbai',
        guests: 400,
        budget: 700_000,
      },
    },
    {
      name: 'Hinglish guruvaar and do sau log',
      text: 'Wedding sangeet agle guruvaar, do sau log, 6 lakh',
      expected: {
        eventType: 'wedding',
        eventDate: '2026-12-24',
        guests: 200,
        budget: 600_000,
      },
    },
    {
      name: 'Hinglish shukravaar and saat sau mehman',
      text: 'Vivah reception agle shukravaar in Lucknow, saat sau mehman, 9 lakh',
      expected: {
        eventType: 'wedding',
        eventDate: '2026-12-25',
        city: 'Lucknow',
        guests: 700,
        budget: 900_000,
      },
    },
    {
      name: 'Hinglish shanivar spelling and 20 tarikh',
      text: 'Party 20 tarikh ko, 120 log, 1.8 lakh',
      expected: {
        eventType: 'party',
        eventDate: '2026-12-20',
        guests: 120,
        budget: 180_000,
      },
    },
  ];

  for (const tc of cases) {
    it(`parses: ${tc.name}`, () => {
      const res = parseBrief(tc.text, TODAY);
      expect(res.fields).toEqual(tc.expected);
      for (const key of Object.keys(tc.expected)) {
        expect(res.heard[key as keyof typeof res.heard]).toBeTruthy();
      }
    });
  }
});

describe('core/ag1/what-if', () => {
  it('simulates adding 100 more guests and preserves exact budget sum', () => {
    const res = evaluateWhatIf(SAMPLE_PLAN, 'what if 100 more guests?');
    expect(res.understood).toBe(true);
    expect(res.guestsBefore).toBe(300);
    expect(res.guestsAfter).toBe(400);
    const sumAfter = res.lineDiffs.reduce((acc, r) => acc + r.after, 0);
    expect(sumAfter).toBe(800_000);
  });

  it('simulates cutting 1 lakh from budget', () => {
    const res = evaluateWhatIf(SAMPLE_PLAN, 'can we cut 1 lakh?');
    expect(res.understood).toBe(true);
    expect(res.budgetBefore).toBe(800_000);
    expect(res.budgetAfter).toBe(700_000);
    expect(res.lineDiffs.reduce((acc, r) => acc + r.after, 0)).toBe(700_000);
  });

  it('simulates rain backup by switching venue to indoor and appending rain note', () => {
    const res = evaluateWhatIf(SAMPLE_PLAN, 'what if it rains?');
    expect(res.understood).toBe(true);
    expect(res.nextInput.venue).toBe('indoor');
    expect(res.nextInput.notes).toContain('Rain backup');
  });

  it('handles fewer guests, adding budget, outdoor switch, and unknown queries', () => {
    expect(evaluateWhatIf(SAMPLE_PLAN, '50 fewer guests').guestsAfter).toBe(250);
    expect(evaluateWhatIf(SAMPLE_PLAN, '400 guests').guestsAfter).toBe(400);
    expect(evaluateWhatIf(SAMPLE_PLAN, 'add 50k').budgetAfter).toBe(850_000);
    expect(evaluateWhatIf(SAMPLE_PLAN, 'budget 5 lakh').budgetAfter).toBe(500_000);
    expect(evaluateWhatIf(SAMPLE_PLAN, 'move outdoor').nextInput.venue).toBe('outdoor');
    expect(evaluateWhatIf(SAMPLE_PLAN, 'hello world').understood).toBe(false);
    // Rain backup idempotency + tight budget alert branch
    const rainy = evaluateWhatIf(
      { ...SAMPLE_PLAN, input: { ...SAMPLE_PLAN.input, notes: 'Rain backup: already noted' } },
      'what if it rains?',
    );
    expect(rainy.nextInput.notes).toBe('Rain backup: already noted');
    const tight = evaluateWhatIf(SAMPLE_PLAN, 'budget 50k');
    expect(tight.issuesAfter.length).toBeGreaterThan(0);
    const plainRupees = evaluateWhatIf(SAMPLE_PLAN, 'cut 50000');
    expect(plainRupees.budgetAfter).toBe(750_000);

    const noNotesRain = evaluateWhatIf(
      { ...SAMPLE_PLAN, input: { ...SAMPLE_PLAN.input, notes: undefined } },
      'what if it rains?',
    );
    expect(noNotesRain.nextInput.notes).toContain('Rain backup');

    const shortNoticeWarning = evaluateWhatIf(
      {
        ...SAMPLE_PLAN,
        budget: [{ category: 'Venue', amount: 800_000, note: 'All' }],
        input: { ...SAMPLE_PLAN.input, eventDate: '2026-12-20', budget: 5_000_000, guests: 50 },
      },
      'add 10 guests',
    );
    expect(shortNoticeWarning.issuesAfter.some((i) => i.severity === 'warning')).toBe(true);
    expect(shortNoticeWarning.fallbackSentence).toContain('caution note');
  });
});

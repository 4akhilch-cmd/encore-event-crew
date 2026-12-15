import { describe, expect, it } from 'vitest';
import {
  buildGuestInviteMessage,
  buildVendorEnquiryMessage,
  buildWhatsAppKit,
} from '../../src/core/ag3/whatsapp';
import { buildWhatsAppPanel } from '../../src/ui/ag3/tab-whatsapp';
import { type FakeElement, installFakeDom, makeFixturePlan } from './ag3-test-helpers';

describe('core/ag3/whatsapp', () => {
  it('fills English and Hinglish templates including 7-day digest and vendor enquiries', () => {
    const plan = makeFixturePlan();
    const en = buildWhatsAppKit(plan, 'en');
    // 5 core + 4 non-contingency budget categories
    expect(en).toHaveLength(9);
    const digest = en.find((m) => m.id === 'weekly-digest');
    expect(digest?.text).toContain('Sign venue and rain-cover agreement');
    expect(digest?.text).toContain('Lock final caterer headcount');
    expect(digest?.text).not.toContain('Verify generator backup');

    const hi = buildWhatsAppKit(plan, 'hinglish');
    expect(hi.find((m) => m.id === 'guest-invite')?.text).toContain('Namaste');
    expect(hi.find((m) => m.id === 'thank-you')?.text).toContain('shukriya');

    const vendor = buildVendorEnquiryMessage({
      plan,
      category: 'Catering',
      budgetAmount: 180000,
      lang: 'en',
      vendorName: 'Spice Route',
    });
    expect(vendor).toContain('Hi Spice Route');
    expect(vendor).toContain('₹1,80,000');
    expect(buildGuestInviteMessage(makeFixturePlan({ city: undefined }), 'en')).toContain(
      'Hyderabad',
    );
  });

  it('handles empty weekly window and non-ISO dates gracefully', () => {
    const plan = { ...makeFixturePlan({ today: '2026-01-01', eventDate: 'TBD' }), checklist: [] };
    const kit = buildWhatsAppKit(plan, 'en');
    expect(kit.find((m) => m.id === 'weekly-digest')?.text).toContain('All caught up');

    const laterPlan = makeFixturePlan({ today: '2026-01-01' });
    const laterKit = buildWhatsAppKit(laterPlan, 'hinglish');
    expect(laterKit.find((m) => m.id === 'weekly-digest')?.text).toContain('Is hafte ke to-dos');
  });
});

describe('ui/ag3/tab-whatsapp', () => {
  it('renders chat bubbles, character counts, and switches to Hinglish', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildWhatsAppPanel(makeFixturePlan()) as unknown as FakeElement;
      expect(panel.textContent).toContain("You're warmly invited");
      expect(panel.textContent).toContain('chars');
      const hiBtn = panel.queryAll(
        (n) => n.tagName === 'BUTTON' && n.textContent === 'Hinglish',
      )[0];
      hiBtn?.click();
      expect(panel.textContent).toContain('Namaste!');
    } finally {
      cleanup();
    }
  });
});

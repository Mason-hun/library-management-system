import { describe, expect, it } from 'vitest';
import { calculateFine } from './fine-calculator.js';

describe('calculateFine', () => {
  it('charges nothing when returned on the due date', () => {
    expect(
      calculateFine(
        new Date('2026-01-10T12:00:00Z'),
        new Date('2026-01-10T12:00:00Z'),
      ),
    ).toBe(0);
  });

  it('charges the default rate for each overdue day', () => {
    expect(
      calculateFine(
        new Date('2026-01-10T12:00:00Z'),
        new Date('2026-01-13T12:00:00Z'),
      ),
    ).toBe(30);
  });

  it('charges nothing when returned before the due date', () => {
    expect(
      calculateFine(
        new Date('2026-01-10T12:00:00Z'),
        new Date('2026-01-09T12:00:00Z'),
      ),
    ).toBe(0);
  });

  it('charges a full day for a partial overdue day', () => {
    expect(
      calculateFine(
        new Date('2026-01-10T12:00:00Z'),
        new Date('2026-01-10T12:01:00Z'),
      ),
    ).toBe(10);
  });

  it('uses a custom daily rate', () => {
    expect(
      calculateFine(
        new Date('2026-01-10T12:00:00Z'),
        new Date('2026-01-12T12:00:00Z'),
        7,
      ),
    ).toBe(14);
  });
});

export interface ProrationInput {
  periodStart: Date;
  periodEnd: Date;
  changeAt: Date;
  /** What the customer paid for the current period on the old plan. */
  oldAmountCents: number;
  /** What a full period costs on the new plan. */
  newAmountCents: number;
}

export interface Proration {
  /** Share of the period left at `changeAt`, between 0 and 1. */
  unusedFraction: number;
  creditCents: number;
  chargeCents: number;
  /** chargeCents - creditCents; negative means the customer is owed a credit. */
  netCents: number;
}

export function prorate(input: ProrationInput): Proration {
  const periodMs = input.periodEnd.getTime() - input.periodStart.getTime();
  if (periodMs <= 0) {
    return { unusedFraction: 0, creditCents: 0, chargeCents: 0, netCents: 0 };
  }

  const remainingMs = Math.min(Math.max(input.periodEnd.getTime() - input.changeAt.getTime(), 0), periodMs);
  const unusedFraction = remainingMs / periodMs;
  const creditCents = Math.round(input.oldAmountCents * unusedFraction);
  const chargeCents = Math.round(input.newAmountCents * unusedFraction);

  return { unusedFraction, creditCents, chargeCents, netCents: chargeCents - creditCents };
}

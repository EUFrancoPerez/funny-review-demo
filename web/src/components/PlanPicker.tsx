import { useEffect, useState } from 'react';
import { api, formatCents, type PlanId, type PlanQuote } from '../api';

interface PlanPickerProps {
  productId: string;
  bags: number;
  value: PlanId | null;
  disabled?: boolean;
  onChange: (planId: PlanId) => void;
}

export function PlanPicker({ productId, bags, value, disabled, onChange }: PlanPickerProps) {
  const [plans, setPlans] = useState<PlanQuote[] | null>(null);

  useEffect(() => {
    let stale = false;
    api.listPlans(productId, bags).then(({ plans }) => !stale && setPlans(plans));
    return () => {
      stale = true;
    };
  }, [productId, bags]);

  if (!plans) return <p className="muted">Loading plans…</p>;

  return (
    <fieldset className="plan-picker" disabled={disabled}>
      <legend>How often should we send it?</legend>
      {plans.map((plan) => (
        <label key={plan.id} className={plan.id === value ? 'plan-card plan-card--selected' : 'plan-card'}>
          <input type="radio" name="plan" checked={plan.id === value} onChange={() => onChange(plan.id)} />
          <strong>{plan.name}</strong>
          <span className="muted">{plan.tagline}</span>
          <span>
            {formatCents(plan.price.totalCents)} per delivery · save {plan.discountPercent}%
            {plan.freeShipping && ' · free shipping'}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

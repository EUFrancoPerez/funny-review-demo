import { z } from 'zod';

/** Request schemas shared by the cart, checkout and subscription routes. */

export const GrindSchema = z.enum(['whole_bean', 'espresso', 'filter', 'french_press']);

export const ShippingAddressSchema = z.object({
  name: z.string().min(1).max(120),
  line1: z.string().min(1).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(1).max(100),
  region: z.string().min(2).max(100),
  postalCode: z.string().min(3).max(12),
  country: z.literal('US'),
});

export const PaymentMethodIdSchema = z.string().startsWith('pm_');

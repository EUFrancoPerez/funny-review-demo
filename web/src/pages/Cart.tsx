import { useEffect, useState } from 'react';
import { api, formatCents, type CartResponse } from '../api';

export function CartPage() {
  const [data, setData] = useState<CartResponse | null>(null);

  useEffect(() => {
    api.getCart().then(setData);
  }, []);

  if (!data) return <p className="muted">Loading your cart…</p>;
  if (data.cart.items.length === 0) {
    return (
      <p>
        Your cart is empty. <a href="#/">Browse beans</a>
      </p>
    );
  }

  const productsById = new Map(data.products.map((product) => [product.id, product]));

  return (
    <section>
      <h1>Your cart</h1>
      <table className="cart-table">
        <tbody>
          {data.cart.items.map((item) => {
            const product = productsById.get(item.productId);
            if (!product) return null;
            return (
              <tr key={`${item.productId}-${item.grind}`}>
                <td>
                  {product.name}
                  <span className="muted"> · {item.grind.replace('_', ' ')}</span>
                </td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={item.quantity}
                    onChange={(e) =>
                      api.updateQuantity(item.productId, item.grind, Number(e.target.value)).then(setData)
                    }
                  />
                </td>
                <td className="num">{formatCents(product.priceCents * item.quantity)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <dl className="totals">
        <dt>Subtotal</dt>
        <dd>{formatCents(data.totals.subtotalCents)}</dd>
        <dt>Shipping</dt>
        <dd>{data.totals.shippingCents === 0 ? 'Free' : formatCents(data.totals.shippingCents)}</dd>
        <dt>Total</dt>
        <dd>{formatCents(data.totals.totalCents)}</dd>
      </dl>
      <a className="button" href="#/checkout">
        Checkout
      </a>
    </section>
  );
}

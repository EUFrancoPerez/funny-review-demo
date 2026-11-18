import { useEffect, useState } from 'react';
import { api, formatCents, type Grind, type Product } from '../api';

const GRINDS: Array<{ value: Grind; label: string }> = [
  { value: 'whole_bean', label: 'Whole bean' },
  { value: 'filter', label: 'Filter' },
  { value: 'espresso', label: 'Espresso' },
  { value: 'french_press', label: 'French press' },
];

export function CatalogPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [grinds, setGrinds] = useState<Record<string, Grind>>({});
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    api.listProducts().then(({ products }) => setProducts(products));
  }, []);

  async function add(product: Product) {
    await api.addToCart(product.id, 1, grinds[product.id] ?? 'whole_bean');
    setAdded(product.name);
  }

  if (!products) return <p className="muted">Loading beans…</p>;

  return (
    <section>
      <h1>This week's roasts</h1>
      {added && (
        <p className="toast" role="status">
          Added {added} to your cart. <a href="#/cart">View cart</a>
        </p>
      )}
      <ul className="product-grid">
        {products.map((product) => (
          <li key={product.id} className="product-card">
            <h2>{product.name}</h2>
            <p className="muted">
              {product.origin} · {product.roast} roast · {product.weightGrams}g
            </p>
            <p>{product.tastingNotes.join(', ')}</p>
            <p className="price">{formatCents(product.priceCents)}</p>
            <select
              value={grinds[product.id] ?? 'whole_bean'}
              onChange={(e) => setGrinds({ ...grinds, [product.id]: e.target.value as Grind })}
            >
              {GRINDS.map((grind) => (
                <option key={grind.value} value={grind.value}>
                  {grind.label}
                </option>
              ))}
            </select>
            <button onClick={() => add(product)}>Add to cart</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

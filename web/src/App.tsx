import { useEffect, useState } from 'react';
import { CartPage } from './pages/Cart';
import { CatalogPage } from './pages/Catalog';
import { CheckoutPage } from './pages/Checkout';
import { SubscriptionSettingsPage } from './pages/SubscriptionSettings';

type Route = { name: 'catalog' | 'cart' | 'checkout' } | { name: 'subscription'; id: string };

function currentRoute(): Route {
  const [page, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'subscription' && id) return { name: 'subscription', id };
  return { name: page === 'cart' || page === 'checkout' ? page : 'catalog' };
}

export function App() {
  const [route, setRoute] = useState<Route>(currentRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="app">
      <header className="app__header">
        <a href="#/" className="app__logo">
          Brewly
        </a>
        <nav className="app__nav">
          <a href="#/">Beans</a>
          <a href="#/cart">Cart</a>
        </nav>
      </header>
      <main className="app__main">
        {route.name === 'catalog' && <CatalogPage />}
        {route.name === 'cart' && <CartPage />}
        {route.name === 'checkout' && <CheckoutPage />}
        {route.name === 'subscription' && <SubscriptionSettingsPage subscriptionId={route.id} />}
      </main>
    </div>
  );
}

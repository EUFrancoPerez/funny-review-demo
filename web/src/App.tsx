import { useEffect, useState } from 'react';
import { CartPage } from './pages/Cart';
import { CatalogPage } from './pages/Catalog';
import { CheckoutPage } from './pages/Checkout';

type Route = 'catalog' | 'cart' | 'checkout';

function currentRoute(): Route {
  const path = window.location.hash.replace(/^#\/?/, '');
  return path === 'cart' || path === 'checkout' ? path : 'catalog';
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
        {route === 'catalog' && <CatalogPage />}
        {route === 'cart' && <CartPage />}
        {route === 'checkout' && <CheckoutPage />}
      </main>
    </div>
  );
}

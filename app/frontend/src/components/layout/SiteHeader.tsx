import { Link, NavLink, useNavigate } from "react-router-dom";
import { CircleHelp, ShoppingCart, UserRound } from "lucide-react";
import { useCart } from "../../state/CartContext";
import { useTour } from "../../state/TourContext";
import { Brand } from "../brand/Brand";
import { SERVICES } from "../../lib/navigation";


export function SiteHeader() {
  const { count } = useCart();
  const tour = useTour();
  const navigate = useNavigate();

  // The tour highlights the three services on the home page, so it always starts there.
  function startTour() {
    navigate("/");
    tour.start();
  }

  return (
    <header className="site-header">
      <div className="container container--site site-header__row">
        <Brand product="Tienda" />
        <nav className="pill-nav pill-nav--services" aria-label="Servicios">
          {SERVICES.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to}>
              <Icon aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="site-header__tools pill-nav">
          <button type="button" onClick={startTour} aria-label="Descubre cómo funciona" title="Descubre cómo funciona">
            <CircleHelp aria-hidden="true" />
            <span className="hide-phone">Cómo funciona</span>
          </button>
          <NavLink to="/cuenta" aria-label="Mi cuenta">
            <UserRound aria-hidden="true" />
            <span className="hide-phone">Mi cuenta</span>
          </NavLink>
          <Link to="/carrito" className="hide-phone" data-cart-target aria-label={`Carrito, ${count} productos`}>
            <ShoppingCart aria-hidden="true" />
            Carrito
            {count > 0 && <span className="cart-count">{count}</span>}
          </Link>
        </div>
      </div>
    </header>
  );
}

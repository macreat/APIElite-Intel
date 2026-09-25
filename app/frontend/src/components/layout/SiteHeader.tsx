import { Link, NavLink, useNavigate } from "react-router-dom";
import { useCart } from "../../state/CartContext";
import { useTour } from "../../state/TourContext";
import { RegistrationMark } from "../ui/RegistrationMark";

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
        <Link to="/" className="wordmark">
          <RegistrationMark />
          Elite
        </Link>
        <nav className="site-nav" aria-label="Principal">
          <NavLink to="/recargas">Recargas</NavLink>
          <NavLink to="/impresiones">Impresiones</NavLink>
          <NavLink to="/tienda">Papelería</NavLink>
        </nav>
        <div className="site-header__tools">
          <button type="button" className="btn btn-ghost btn-sm" onClick={startTour} aria-label="Descubre cómo funciona">
            <span className="site-header__tour-label">Descubre cómo funciona</span>
            <span aria-hidden="true" className="site-header__tour-short">?</span>
          </button>
          <NavLink to="/cuenta">Mi cuenta</NavLink>
          <Link to="/carrito" aria-label={`Carrito, ${count} productos`}>
            Carrito
            {count > 0 && <span className="cart-count">{count}</span>}
          </Link>
        </div>
      </div>
    </header>
  );
}

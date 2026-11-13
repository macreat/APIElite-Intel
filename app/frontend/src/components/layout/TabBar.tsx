import { NavLink } from "react-router-dom";
import { Home, ShoppingCart } from "lucide-react";
import { useCart } from "../../state/CartContext";
import { SERVICES } from "../../lib/navigation";

/** Phones only: every section one thumb away. Hidden from 720 px up by CSS. */
export function TabBar() {
  const { count } = useCart();
  const tabs = [{ to: "/", label: "Inicio", icon: Home }, ...SERVICES.map((s) => ({ ...s, label: s.short }))];
  return (
    <nav className="tabbar" aria-label="Secciones">
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === "/"}>
          <Icon aria-hidden="true" />
          {label}
        </NavLink>
      ))}
      <NavLink to="/carrito" data-cart-target aria-label={`Carrito, ${count} productos`}>
        <ShoppingCart aria-hidden="true" />
        Carrito
        {count > 0 && <span className="cart-count">{count}</span>}
      </NavLink>
    </nav>
  );
}

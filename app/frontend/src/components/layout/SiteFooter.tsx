import { Link } from "react-router-dom";
import { openCookiePreferences } from "../../lib/consent";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container container--site stack">
        <p>Elite. Recargas, impresiones y papelería en el mostrador.</p>
        <p>Recoge tu pedido en tienda o recibe el enlace de pago si prefieres pagar en línea.</p>
        <p className="site-footer__links">
          <Link to="/cookies">Política de cookies</Link>
          <button type="button" className="site-footer__link" onClick={openCookiePreferences}>
            Preferencias de cookies
          </button>
        </p>
      </div>
    </footer>
  );
}

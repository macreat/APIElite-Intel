import { Link } from "react-router-dom";
import { openCookiePreferences } from "../../lib/consent";
import { useStoreInfo } from "../../hooks/useStoreInfo";
import { SocialLinks } from "../ui/SocialLinks";

export function SiteFooter() {
  const info = useStoreInfo();
  return (
    <footer className="site-footer">
      <div className="container container--site stack">
        <p>Elite Intel. Recargas, impresiones, papelería y servicios Bemóvil en el mostrador.</p>
        <p>
          {info?.address ?? "Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño"} · {info?.hours ?? "Lunes a viernes, 8:00 a. m. a 6:00 p. m. · Sábados y festivos, 8:00 a. m. a 3:00 p. m."}
        </p>
        <div className="site-footer__social">
          <span>Síguenos</span>
          <SocialLinks source="footer" variant="icons" />
        </div>
        <p className="site-footer__links">
          <Link to="/servicios">Servicios Bemóvil</Link>
          <Link to="/privacidad">Tratamiento de datos</Link>
          <Link to="/cookies">Política de cookies</Link>
          <button type="button" className="site-footer__link" onClick={openCookiePreferences}>
            Preferencias de cookies
          </button>
        </p>
      </div>
    </footer>
  );
}

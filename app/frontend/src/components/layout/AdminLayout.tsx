import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { BarChart3, Cpu, ListOrdered, LogOut, Percent, Smartphone, Tags } from "lucide-react";
import { useAuth } from "../../state/AuthContext";
import { AmountPrivacyProvider, AmountPrivacyToggle } from "../../state/AmountPrivacy";
import { Brand } from "../brand/Brand";

const NAV = [
  { to: "/admin", label: "Cola en vivo", icon: ListOrdered, end: true },
  { to: "/admin/catalogo", label: "Catálogo", icon: Tags },
  { to: "/admin/planes", label: "Planes", icon: Smartphone },
  { to: "/admin/tarifas", label: "Tarifas", icon: Percent },
  { to: "/admin/agente", label: "Agente", icon: Cpu },
  { to: "/admin/reportes", label: "Reportes", icon: BarChart3 },
];

/** Same shell as Elite Intel: centered brand, pill navigation, the eye that hides amounts. */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/admin/login");
  }

  return (
    <AmountPrivacyProvider>
      <a href="#admin-main" className="skip-link">
        Saltar al contenido
      </a>
      <header className="topbar">
        <div className="topbar__brand">
          <Brand product="Mostrador" to="/admin" />
        </div>
        <div className="topbar__nav">
          <div className="container container--wide topbar__nav-row">
            <nav className="pill-nav" aria-label="Mostrador">
              {NAV.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} aria-label={label}>
                  <Icon aria-hidden="true" />
                  <span className="pill-label">{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="topbar__tools">
              <span className="muted topbar__user">{user?.name ?? user?.email ?? "Personal"}</span>
              <AmountPrivacyToggle />
              <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>
      <main id="admin-main" className="admin-main">
        <div className="container container--wide">
          <Outlet />
        </div>
      </main>
    </AmountPrivacyProvider>
  );
}

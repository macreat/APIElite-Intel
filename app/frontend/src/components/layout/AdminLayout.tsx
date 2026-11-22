import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Cpu,
  Eye,
  ImagePlay,
  LineChart,
  ListOrdered,
  LogOut,
  MessageCircle,
  Percent,
  Smartphone,
  Tags,
  Users,
} from "lucide-react";
import { useAuth } from "../../state/AuthContext";
import { AmountPrivacyProvider, AmountPrivacyToggle } from "../../state/AmountPrivacy";
import { AdminSocketProvider } from "../staff/AdminSocketProvider";
import { NotificationCenter } from "../staff/NotificationCenter";
import { Brand } from "../brand/Brand";

const NAV = [
  { to: "/admin", label: "Cola en vivo", icon: ListOrdered, end: true, adminOnly: false },
  { to: "/admin/resumen", label: "Crecimiento", icon: LineChart, adminOnly: true },
  { to: "/admin/clientes", label: "Clientes", icon: Users, adminOnly: true },
  { to: "/admin/visitas", label: "Visitas", icon: Eye, adminOnly: true },
  { to: "/admin/catalogo", label: "Inventario", icon: Tags, adminOnly: false },
  { to: "/admin/planes", label: "Planes", icon: Smartphone, adminOnly: false },
  { to: "/admin/tarifas", label: "Tarifas", icon: Percent, adminOnly: false },
  { to: "/admin/whatsapp", label: "WhatsApp", icon: MessageCircle, adminOnly: false },
  { to: "/admin/contenido", label: "Conócenos", icon: ImagePlay, adminOnly: true },
  { to: "/admin/agente", label: "Agente", icon: Cpu, adminOnly: false },
  { to: "/admin/reportes", label: "Reportes", icon: BarChart3, adminOnly: false },
];

/** Same shell as Elite Intel: centered brand, pill navigation, the eye that hides amounts. */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";

  async function handleLogout() {
    await logout();
    navigate("/admin/login");
  }

  return (
    <AdminSocketProvider>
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
              <nav className="pill-nav admin-nav" aria-label="Mostrador">
                {NAV.filter((item) => isAdmin || !item.adminOnly).map(({ to, label, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} aria-label={label} title={label}>
                    <Icon aria-hidden="true" />
                    <span className="pill-label">{label}</span>
                  </NavLink>
                ))}
              </nav>
              <div className="topbar__tools">
                <span className="muted topbar__user">{user?.name ?? user?.email ?? "Personal"}</span>
                <NotificationCenter />
                <AmountPrivacyToggle />
                <button type="button" className="icon-btn" onClick={() => void handleLogout()} aria-label="Cerrar sesión" title="Cerrar sesión">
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
    </AdminSocketProvider>
  );
}

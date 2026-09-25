import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../state/AuthContext";
import { RegistrationMark } from "../ui/RegistrationMark";

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/admin/login");
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <span className="wordmark">
          <RegistrationMark />
          Elite
        </span>
        <p className="muted">{user?.name ?? user?.email ?? "Personal"}</p>
        <nav>
          <NavLink to="/admin" end>
            Cola en vivo
          </NavLink>
          <NavLink to="/admin/catalogo">Catálogo</NavLink>
          <NavLink to="/admin/planes">Planes</NavLink>
          <NavLink to="/admin/tarifas">Tarifas</NavLink>
          <NavLink to="/admin/agente">Agente</NavLink>
          <NavLink to="/admin/reportes">Reportes</NavLink>
        </nav>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
          Cerrar sesión
        </button>
      </aside>
      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  );
}

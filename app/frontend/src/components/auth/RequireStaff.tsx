import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../state/AuthContext";

/** Gate for `/admin/*`: any staff role (operator or admin) may enter. */
export function RequireStaff() {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated || !user || (user.role !== "operator" && user.role !== "admin")) {
    return <Navigate to="/admin/login" replace />;
  }
  return <Outlet />;
}

export function AdminOnly({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "admin") {
    return (
      <div className="ticket mt-4">
        <h2>Solo administradores</h2>
        <p>Tu cuenta de operador no tiene acceso a esta sección.</p>
      </div>
    );
  }
  return <>{children}</>;
}

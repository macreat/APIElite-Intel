import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui/EmptyState";

export function NotFound() {
  return (
    <div className="container mt-6 mb-6">
      <EmptyState
        title="No encontramos esta página"
        hint="Revisa el enlace o vuelve al inicio."
        action={
          <Link to="/" className="btn btn-primary">
            Ir al inicio
          </Link>
        }
      />
    </div>
  );
}

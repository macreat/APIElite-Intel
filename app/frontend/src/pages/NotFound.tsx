import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <div className="container mt-6 mb-6 text-center">
      <h1>No encontramos esta página</h1>
      <p>Revisa el enlace o vuelve al inicio.</p>
      <Link to="/" className="btn btn-primary mt-4">
        Ir al inicio
      </Link>
    </div>
  );
}

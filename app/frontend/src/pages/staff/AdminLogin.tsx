import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { staffLogin } from "../../api/auth";
import { ApiError } from "../../api/client";
import { useAuth } from "../../state/AuthContext";
import { ErrorNote } from "../../components/ui/Feedback";
import { RegistrationMark } from "../../components/ui/RegistrationMark";

export function AdminLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const tokens = await staffLogin(email, password);
      login(tokens);
      navigate("/admin");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos iniciar sesión.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="container mt-7" style={{ maxWidth: 360 }}>
      <span className="wordmark">
        <RegistrationMark />
        Elite
      </span>
      <h1 className="mt-4">Entrada de personal</h1>
      <form onSubmit={handleSubmit} className="ticket mt-4 stack">
        <div className="field">
          <label htmlFor="email">Correo</label>
          <input id="email" type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            type="password"
            className="input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        {error && <ErrorNote message={error} />}
        <button type="submit" className="btn btn-primary btn-block" disabled={working}>
          {working ? "Entrando" : "Entrar"}
        </button>
      </form>
    </div>
  );
}

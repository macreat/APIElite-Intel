import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PackageSearch, PlusCircle, Store } from "lucide-react";
import { Brand } from "../../components/brand/Brand";
import { SERVICES, TRACKING_CODE_PATTERN, normalizeTrackingCode } from "../../lib/navigation";

const SERVICE_COPY: Record<string, { id: string; body: string }> = {
  "/recargas": { id: "tour-target-recargas", body: "Claro, Movistar, Tigo y WOM. Recarga o paquete en 4 pasos." },
  "/impresiones": { id: "tour-target-impresiones", body: "PDF, Word o fotos. Ves el precio antes de pagar." },
  "/tienda": { id: "tour-target-tienda", body: "Útiles y oficina a precio de mostrador. Pides y recoges." },
};

function TrackBox() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeTrackingCode(code);
    if (!TRACKING_CODE_PATTERN.test(normalized)) {
      setError("El código tiene 6 letras y números, como K7M4QX. Está en tu confirmación.");
      return;
    }
    navigate(`/pedido/${normalized}`);
  }

  return (
    <section className="card track-box" aria-labelledby="track-title">
      <div className="row">
        <span className="icon-badge" aria-hidden="true">
          <PackageSearch />
        </span>
        <div>
          <h2 id="track-title">Sigue tu pedido</h2>
          <p className="muted" style={{ margin: 0 }}>
            Escribe el código de seguimiento que te dimos al confirmar.
          </p>
        </div>
      </div>
      <form onSubmit={submit} noValidate>
        <label htmlFor="track-code" className="sr-only">
          Código de seguimiento
        </label>
        <input
          id="track-code"
          className={`field${error ? " field--invalid" : ""}`}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setError(null);
          }}
          placeholder="K7M4QX"
          maxLength={10}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "track-error" : undefined}
        />
        <button type="submit" className="btn btn-primary">
          Ver pedido
        </button>
      </form>
      {error && (
        <p id="track-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export function Home() {
  return (
    <>
      <section className="hero">
        <div className="container container--site">
          <Brand variant="hero" />
          <p className="hero__lede">
            Pide recargas, impresiones y papelería desde tu celular. Un operador lo deja listo en el mostrador.
          </p>
          <div className="hero__cta">
            <Link to="/recargas" className="btn btn-bubble">
              <PlusCircle aria-hidden="true" />
              Hacer una recarga
            </Link>
          </div>
        </div>
      </section>

      <section className="container container--site" aria-labelledby="services-title">
        <h2 id="services-title" className="sr-only">
          Servicios
        </h2>
        <div className="tile-grid">
          {SERVICES.map(({ to, label, icon: Icon }) => (
            <Link key={to} id={SERVICE_COPY[to].id} to={to} className="card service-tile">
              <span className="icon-badge" aria-hidden="true">
                <Icon />
              </span>
              <span>
                <h3>{label}</h3>
                <p>{SERVICE_COPY[to].body}</p>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="container container--site mt-5">
        <TrackBox />
      </div>

      <section className="container container--site mt-7" aria-labelledby="how-title">
        <h2 id="how-title">Cómo funciona</h2>
        <ol className="how-steps mt-4">
          <li>
            <h3>Pides desde el celular</h3>
            <p>Eliges el servicio, completas los datos y pagas en línea o en la tienda.</p>
          </li>
          <li>
            <h3>Lo preparamos en el mostrador</h3>
            <p>Tu pedido llega al instante al computador de la tienda y un operador lo revisa.</p>
          </li>
          <li>
            <h3>Recoges o recibes el aviso</h3>
            <p>Sigues el estado en tiempo real y recoges con tu código cuando esté listo.</p>
          </li>
        </ol>
      </section>

      <section className="container container--site mt-7">
        <div className="callout">
          <Store aria-hidden="true" />
          <span>Todo pedido se recoge en el mostrador con el código que te damos al confirmar. No hay domicilios.</span>
        </div>
      </section>
    </>
  );
}

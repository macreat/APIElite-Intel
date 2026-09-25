import { Link } from "react-router-dom";

export function Home() {
  return (
    <>
      <section className="hero">
        <div className="container container--site">
          <h1 className="hero-headline">
            <span className="signature">Pide desde tu celular.</span>
            <br />
            Nosotros lo dejamos listo en el mostrador.
          </h1>
          <p className="max-w-content mt-4">
            Recargas, impresiones y papelería sin filas: eliges y pagas desde el celular, un operador prepara tu
            pedido en la tienda y tú lo recoges cuando esté listo.
          </p>
          <div className="row mt-6">
            <Link to="/recargas" className="btn btn-primary">
              Empezar una recarga
            </Link>
            <Link to="/tienda" className="btn btn-secondary">
              Ver la tienda
            </Link>
          </div>
        </div>
      </section>

      <section className="container container--site">
        <h2>Tres formas de pedir</h2>
        <div className="tile-grid mt-4">
          <Link id="tour-target-recargas" to="/recargas" className="service-tile">
            <h3>Recargas</h3>
            <p>Claro, Movistar, Tigo y WOM. Recarga o paquete, en 4 pasos.</p>
          </Link>
          <Link id="tour-target-impresiones" to="/impresiones" className="service-tile">
            <h3>Impresiones</h3>
            <p>PDF, Word, fotos. Cotización al instante, recoges con un código.</p>
          </Link>
          <Link id="tour-target-tienda" to="/tienda" className="service-tile">
            <h3>Papelería</h3>
            <p>Útiles y oficina. Búscalos, agrégalos al carrito y paga.</p>
          </Link>
        </div>
      </section>

      <section className="container container--site mt-7">
        <h2>Cómo funciona</h2>
        <ol className="how-steps mt-4">
          <li>
            <h3>Pides desde el celular</h3>
            <p>Eliges el servicio, completas los datos y pagas en línea o en la tienda.</p>
          </li>
          <li>
            <h3>Lo preparamos en el mostrador</h3>
            <p>Un operador recibe tu pedido al instante y lo deja listo.</p>
          </li>
          <li>
            <h3>Recoges o recibes el aviso</h3>
            <p>Sigues el estado en tiempo real y recoges con tu código cuando esté listo.</p>
          </li>
        </ol>
      </section>

      <section className="container container--site mt-7 mb-6">
        <div className="ticket">
          <h3>Recoge en tienda</h3>
          <p>Todo pedido se recoge en el mostrador con el código que te damos al confirmar. No hay domicilios.</p>
        </div>
      </section>
    </>
  );
}

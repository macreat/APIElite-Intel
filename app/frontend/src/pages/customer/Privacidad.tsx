import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui/PageHeader";
import { useStoreInfo } from "../../hooks/useStoreInfo";
import { whatsappLink } from "../../lib/whatsapp";

/** Data processing policy (Ley 1581 de 2012 and Decreto 1377 de 2013). */
export function Privacidad() {
  const info = useStoreInfo();
  return (
    <div className="container mt-6 mb-6 prose">
      <PageHeader title="Tratamiento de datos personales" subtitle="Qué datos pedimos, para qué y cómo ejerces tus derechos." />

      <h2>Quién responde por tus datos</h2>
      <p>
        Elite Intel, papelería y centro de servicios, {info?.address ?? "Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño"}, es responsable del
        tratamiento de los datos que nos das en este sitio.
      </p>

      <h2>Qué datos pedimos</h2>
      <ul>
        <li>Al pedir: nombre, celular y los datos del servicio (número a recargar, placa, referencia de factura).</li>
        <li>Al crear una cuenta: nombre, celular, correo y una contraseña que guardamos cifrada; nadie puede leerla.</li>
        <li>Al navegar: visitas anónimas (qué páginas y cuánto tiempo), sin cookies ni datos que te identifiquen.</li>
      </ul>

      <h2>Para qué los usamos</h2>
      <ul>
        <li>Preparar y entregar tus pedidos, y avisarte su estado por WhatsApp o SMS.</li>
        <li>Mostrarte tus pedidos cuando inicias sesión.</li>
        <li>Enviarte ofertas solo si lo autorizaste. Puedes retirar esa autorización en Mi cuenta cuando quieras.</li>
      </ul>
      <p>No vendemos ni compartimos tus datos con terceros, salvo los proveedores que hacen posible el servicio (Bemóvil, mensajería).</p>

      <h2>Tus derechos</h2>
      <p>
        Puedes conocer, actualizar, rectificar y pedir que borremos tus datos, y revocar tu autorización. Escríbenos
        {info?.whatsapp ? (
          <>
            {" "}
            por{" "}
            <a href={whatsappLink(info.whatsapp, "Hola, quiero consultar mis datos personales.")} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>{" "}
          </>
        ) : " "}
        o visítanos en la tienda. Respondemos en máximo 15 días hábiles.
      </p>
      <p>
        También puedes ver la <Link to="/cookies">política de cookies</Link>.
      </p>
    </div>
  );
}

import type { ReactNode } from "react";

export interface Service {
  id: string;
  to: string;
  name: string;
  title: string;
  specs: ReadonlyArray<readonly [string, string]>;
  body: string;
  cta: string;
}

export const SERVICES = {
  recargas: {
    id: "tour-target-recargas",
    to: "/recargas",
    name: "Recargas",
    title: "Tu celular, recargado sin hacer fila.",
    specs: [
      ["Operadores", "Claro, Movistar, Tigo y WOM"],
      ["Pasos", "Cuatro, desde tu celular"],
      ["Confirmación", "Un operador la ejecuta y te avisa"],
    ],
    body: "Eliges operador, número y plan. La orden llega al computador de la tienda con los datos listos.",
    cta: "Recargar ahora",
  },
  impresiones: {
    id: "tour-target-impresiones",
    to: "/impresiones",
    name: "Impresiones",
    title: "Sube el archivo. Recoge la hoja.",
    specs: [
      ["Formatos", "PDF, Word, JPG y PNG"],
      ["Precio", "Lo ves antes de pagar"],
      ["Retiro", "Con tu código de 4 dígitos"],
    ],
    body: "Copias, páginas, color y tamaño desde el celular. Nadie descarga nada de un chat.",
    cta: "Subir un archivo",
  },
  papeleria: {
    id: "tour-target-tienda",
    to: "/tienda",
    name: "Papelería",
    title: "El mostrador, en tu bolsillo.",
    specs: [
      ["Productos", "139 a precio de mostrador"],
      ["Pedido", "Lo apartas y lo recoges"],
      ["Existencias", "Al día con la tienda"],
    ],
    body: "Busca, agrega al carrito y pasa por tu pedido cuando esté listo.",
    cta: "Ver la papelería",
  },
} as const satisfies Record<string, Service>;

/** Eyebrow, title and spec sheet of a service: the left column of every service scene. */
export function ServiceCopy({ service, children }: { service: Service; children?: ReactNode }) {
  return (
    <div className="xp-svc__copy">
      <p className="xp-eyebrow xp-reveal-up">{service.name}</p>
      <h2 className="xp-reveal-up">{service.title}</h2>
      <dl className="xp-specs xp-reveal-up">
        {service.specs.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}

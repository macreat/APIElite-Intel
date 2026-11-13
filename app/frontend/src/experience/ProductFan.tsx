import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { Plus, ShoppingCart } from "lucide-react";
import { listProducts } from "../api/catalog";
import type { Product } from "../api/types";
import { useCart } from "../state/CartContext";
import { formatCOP } from "../lib/money";
import { inkColorFor, initialsFor } from "../lib/inkColor";
import { flyToCart } from "./flyToCart";
import { gsap, ScrollTrigger } from "./motion";

export function ProductFan({ reducedMotion }: { reducedMotion: boolean }) {
  const { dispatch, count } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [added, setAdded] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    listProducts({ pageSize: 10, inStock: false })
      .then((page) => active && setProducts(page.items.filter((product) => product.active)))
      .catch(() => active && setProducts([]));
    return () => {
      active = false;
    };
  }, []);

  // Desktop: the vertical scroll moves the card fan sideways (Rev's reel carousel).
  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track || reducedMotion || products.length === 0) return undefined;
    const media = gsap.matchMedia();
    media.add("(min-width: 900px)", () => {
      const distance = () => Math.max(0, track.scrollWidth - track.clientWidth);
      gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: () => `+=${distance()}`,
          pin: true,
          refreshPriority: 4,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      });
    });
    // Pins above this one (the operator dial) shift its position once they exist.
    const refresh = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
      cancelAnimationFrame(refresh);
      media.revert();
    };
  }, [products.length, reducedMotion]);

  // Flights in progress, cancelled with the section so nothing is left in the DOM.
  const flights = useRef<Array<() => void>>([]);
  useEffect(() => {
    const running = flights.current;
    return () => running.forEach((cancel) => cancel());
  }, []);

  function add(product: Product, event: MouseEvent<HTMLButtonElement>) {
    dispatch({ type: "add", item: { productId: product.id, name: product.name, unitPriceCop: product.price_cop } });
    setAdded(product.name);
    if (reducedMotion) return;
    const swatch = event.currentTarget.closest(".xp-card")?.querySelector<HTMLElement>(".xp-card__swatch");
    if (swatch) flights.current.push(flyToCart(swatch));
  }

  return (
    <section ref={sectionRef} className="xp-fan" aria-labelledby="fan-title">
      <div className="xp-fan__head">
        <div>
          <p className="xp-eyebrow">Papelería de mostrador</p>
          <h2 id="fan-title">Agrégalo desde aquí.</h2>
        </div>
        <div className="xp-fan__cart">
          <p className="sr-only" aria-live="polite">
            {added ? `Agregaste ${added} al carrito` : ""}
          </p>
          <Link to="/carrito" className="btn btn-secondary">
            <ShoppingCart aria-hidden="true" />
            Carrito{count > 0 ? ` (${count})` : ""}
          </Link>
          <Link to="/tienda" className="btn btn-ghost">
            Ver los 139 productos
          </Link>
        </div>
      </div>
      <div ref={trackRef} className="xp-fan__track">
        {products.map((product, index) => (
          <article
            key={product.id}
            className="xp-card"
            style={{ "--tilt": `${index % 2 === 0 ? -4 : 3}deg` } as CSSProperties}
          >
            <span
              className="product-swatch xp-card__swatch"
              style={{ "--swatch-color": inkColorFor(product.category_id ?? 0) } as CSSProperties}
              aria-hidden="true"
            >
              {initialsFor(product.name)}
            </span>
            <p className="xp-card__cat">{product.category_name ?? "Papelería"}</p>
            <h3>{product.name}</h3>
            <div className="xp-card__foot">
              <strong>{formatCOP(product.price_cop)}</strong>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={(event) => add(product, event)}
                aria-label={`Agregar ${product.name} al carrito`}
              >
                <Plus aria-hidden="true" />
                Agregar
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}


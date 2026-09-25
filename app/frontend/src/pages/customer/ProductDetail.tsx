import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getProduct } from "../../api/catalog";
import type { Product } from "../../api/types";
import { Money } from "../../components/ui/Money";
import { Spinner, ErrorNote } from "../../components/ui/Feedback";
import { inkColorFor, initialsFor } from "../../lib/inkColor";
import { useCart } from "../../state/CartContext";

export function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const { dispatch } = useCart();

  useEffect(() => {
    if (!id) return;
    getProduct(id)
      .then(setProduct)
      .catch((err) => setError(err instanceof Error ? err.message : "No encontramos este producto."));
  }, [id]);

  if (error) {
    return (
      <div className="container mt-6">
        <ErrorNote message={error} />
        <Link to="/tienda" className="btn btn-secondary mt-4">
          Volver a la tienda
        </Link>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container mt-6">
        <Spinner label="Cargando producto" />
      </div>
    );
  }

  const outOfStock = product.stock !== null && product.stock <= 0;

  return (
    <div className="container mt-6 mb-6">
      <span
        className="product-swatch max-w-content"
        style={{ "--swatch-color": inkColorFor(product.category_id ?? 0) } as React.CSSProperties}
      >
        {initialsFor(product.name)}
      </span>
      <h1 className="mt-4">{product.name}</h1>
      <p>{product.category_name}</p>
      <p>{product.description}</p>
      <p className="mt-3">
        <Money amountCop={product.price_cop} />
      </p>
      {outOfStock && <ErrorNote message="Este producto no tiene existencias por ahora." />}
      <button
        type="button"
        className="btn btn-primary mt-4"
        disabled={outOfStock}
        onClick={() => {
          dispatch({
            type: "add",
            item: { productId: product.id, name: product.name, unitPriceCop: product.price_cop },
          });
          setAdded(true);
        }}
      >
        Agregar al carrito
      </button>
      {added && (
        <p className="mt-3">
          Agregado. <Link to="/carrito">Ver carrito</Link>
        </p>
      )}
    </div>
  );
}

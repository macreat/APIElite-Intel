import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { listCategories, listProducts } from "../../api/catalog";
import type { Category, Product } from "../../api/types";
import { Money } from "../../components/ui/Money";
import { Spinner, ErrorNote } from "../../components/ui/Feedback";
import { inkColorFor, initialsFor } from "../../lib/inkColor";

const PAGE_SIZE = 24;

export function Tienda() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      listProducts({
        q: query || undefined,
        category: activeCategory ?? undefined,
        inStock: inStockOnly,
        page,
        pageSize: PAGE_SIZE,
      })
        .then((response) => {
          setProducts(response.items);
          setTotal(response.total);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar los productos."))
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, activeCategory, inStockOnly, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="container container--site mt-6 mb-6">
      <h1>Papelería</h1>
      <div className="field mt-4">
        <label htmlFor="search">Buscar</label>
        <input
          id="search"
          className="input"
          placeholder="Cuaderno, resma, marcador..."
          value={query}
          onChange={(event) => {
            setPage(1);
            setQuery(event.target.value);
          }}
        />
      </div>

      <div className="row" style={{ flexWrap: "wrap" }}>
        <button
          type="button"
          className={`chip ${activeCategory === null ? "chip--fill-cyan" : "chip--outline-muted"}`}
          onClick={() => {
            setActiveCategory(null);
            setPage(1);
          }}
        >
          Todas
        </button>
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            className={`chip ${activeCategory === category.slug ? "chip--fill-cyan" : "chip--outline-muted"}`}
            onClick={() => {
              setActiveCategory(category.slug);
              setPage(1);
            }}
          >
            {category.name} ({category.product_count})
          </button>
        ))}
      </div>

      <label className="row mt-3">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(event) => {
            setInStockOnly(event.target.checked);
            setPage(1);
          }}
        />
        Solo con existencias
      </label>

      {error && <ErrorNote message={error} />}
      {loading && <Spinner label="Cargando productos" />}

      {!loading && !error && products.length === 0 && <p className="muted mt-4">No encontramos productos con ese filtro.</p>}

      <div className="product-grid mt-4">
        {products.map((product) => (
          <Link key={product.id} to={`/tienda/${product.id}`} className="product-card">
            <span
              className="product-swatch"
              style={{ "--swatch-color": inkColorFor(product.category_id ?? 0) } as CSSProperties}
            >
              {initialsFor(product.name)}
            </span>
            <strong>{product.name}</strong>
            <Money amountCop={product.price_cop} />
            {product.stock !== null && product.stock <= product.low_stock_threshold && (
              <span className="chip chip--outline-muted">Pocas unidades</span>
            )}
          </Link>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="row mt-5 text-center">
          <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </button>
          <span>
            Página {page} de {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { adminCreateProduct, adminListCategories, adminListProducts, adminUpdateProduct } from "../../api/admin";
import type { Category, Product } from "../../api/types";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { Money } from "../../components/ui/Money";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { PageHeader } from "../../components/ui/PageHeader";

function CatalogoContent() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newCategory, setNewCategory] = useState<number | "">("");

  function loadAll() {
    setLoading(true);
    Promise.all([adminListProducts(), adminListCategories()])
      .then(([productList, categoryList]) => {
        setProducts(productList);
        setCategories(categoryList);
        setNewCategory((current) => current || (categoryList[0]?.id ?? ""));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar el catálogo."))
      .finally(() => setLoading(false));
  }

  useEffect(loadAll, []);

  async function saveProduct(product: Product, patch: Partial<Product>) {
    try {
      const updated = await adminUpdateProduct(product.id, patch);
      setProducts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar el producto.");
    }
  }

  async function createProduct() {
    if (!newName.trim() || !newPrice) return;
    try {
      const created = await adminCreateProduct({
        name: newName.trim(),
        price_cop: Number(newPrice),
        category_id: newCategory === "" ? null : newCategory,
        active: true,
      });
      setProducts((current) => [created, ...current]);
      setNewName("");
      setNewPrice("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos crear el producto.");
    }
  }

  if (loading) return <Spinner label="Cargando catálogo" />;

  return (
    <div>
      <PageHeader title="Catálogo" subtitle="Productos, precios de mostrador y existencias." />
      {error && <ErrorNote message={error} />}

      <div className="card mt-4">
        <h3>Nuevo producto</h3>
        <div className="row mt-3">
          <input className="field" placeholder="Nombre" value={newName} onChange={(event) => setNewName(event.target.value)} />
          <input
            className="field"
            placeholder="Precio"
            inputMode="numeric"
            value={newPrice}
            onChange={(event) => setNewPrice(event.target.value)}
          />
          <select className="field" value={newCategory} onChange={(event) => setNewCategory(event.target.value ? Number(event.target.value) : "")}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={createProduct}>
            Crear
          </button>
        </div>
      </div>

      <div className="card table-card mt-4">

        <table className="admin-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Categoría</th>
            <th>Precio</th>
            <th>Existencias</th>
            <th>Activo</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.id}>
              <td data-label="Nombre">
                <input
                  className="field"
                  defaultValue={product.name}
                  onBlur={(event) => {
                    if (event.target.value !== product.name) saveProduct(product, { name: event.target.value });
                  }}
                />
              </td>
              <td data-label="Categoría">{product.category_name}</td>
              <td data-label="Precio">
                <input
                  className="field"
                  defaultValue={product.price_cop}
                  inputMode="numeric"
                  onBlur={(event) => {
                    const value = Number(event.target.value);
                    if (value !== product.price_cop) saveProduct(product, { price_cop: value });
                  }}
                />
              </td>
              <td data-label="Existencias">
                <input
                  className="field"
                  defaultValue={product.stock ?? ""}
                  inputMode="numeric"
                  placeholder="Sin control"
                  onBlur={(event) => {
                    const value = event.target.value === "" ? null : Number(event.target.value);
                    if (value !== product.stock) saveProduct(product, { stock: value });
                  }}
                />
              </td>
              <td data-label="Activo">
                <button
                  type="button"
                  className={`chip ${product.active ? "chip--active" : "chip--idle"}`}
                  onClick={() => saveProduct(product, { active: !product.active })}
                >
                  {product.active ? "Activo" : "Inactivo"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <p className="muted mt-3">
        Referencia de precios totales: {products.length} productos, valor promedio{" "}
        <Money amountCop={products.length ? Math.round(products.reduce((sum, p) => sum + p.price_cop, 0) / products.length) : 0} />
      </p>
    </div>
  );
}

export function AdminCatalogo() {
  return (
    <AdminOnly>
      <CatalogoContent />
    </AdminOnly>
  );
}

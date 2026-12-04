from pydantic import BaseModel, Field


class CategoryOut(BaseModel):
    id: int
    slug: str
    name: str
    product_count: int


class ProductOut(BaseModel):
    id: int
    sku: str
    name: str
    category_id: int | None
    category_name: str | None = None
    price_cop: int
    stock: int | None
    low_stock_threshold: int
    description: str | None
    active: bool

    model_config = {"from_attributes": True}


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int


class ProductCreate(BaseModel):
    # Optional: derived from the name when the admin leaves it out.
    sku: str | None = None
    name: str
    category_id: int | None = None
    price_cop: int
    stock: int | None = None
    low_stock_threshold: int = 2
    description: str | None = None
    active: bool = True


class ProductUpdate(BaseModel):
    name: str | None = None
    category_id: int | None = None
    price_cop: int | None = None
    stock: int | None = None
    low_stock_threshold: int | None = None
    description: str | None = None
    active: bool | None = None


class CartItemIn(BaseModel):
    product_id: int
    quantity: int


class CartCheckoutRequest(BaseModel):
    items: list[CartItemIn]
    payment_method: str
    customer_name: str | None = None
    customer_phone: str | None = None
    deposit: bool = False
    # Welcome bonus code; signed-in customers get their own without typing it.
    bonus_code: str | None = Field(default=None, max_length=20)


class CartCheckoutResponse(BaseModel):
    order_id: str
    status: str
    amount: int
    currency: str = "COP"
    tracking_code: str
    pickup_code: str | None
    checkout_url: str | None = None

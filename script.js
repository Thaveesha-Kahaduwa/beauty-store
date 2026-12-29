const STORE = {
  name: "Maison Belle",
  whatsapp: "",
  currency: "LKR",
  freeDeliveryThreshold: 25000,
  deliveryCharge: 500,
  instagram: "",
  facebook: "",
  email: ""
};

const STORAGE = { cart: "maison-belle-cart", wishlist: "maison-belle-wishlist" };
const PENDING_ORDER_STORAGE = "maison-belle-pending-order";
const money = amount => new Intl.NumberFormat("en-LK", {
  style: "currency",
  currency: STORE.currency,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
}).format(Number(amount) || 0);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);
const safeImageURL = value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
};
const slugify = value => String(value || "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");
const readStoredArray = key => {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn(`Could not read ${key} from local storage.`, error);
    return [];
  }
};

let products = [];
let categories = [];
let brands = [];
let storeSettings = {};
let cart = readStoredArray(STORAGE.cart)
  .filter(item => typeof item.id === "string" && Number.isInteger(item.qty) && item.qty > 0)
  .map(item => ({ id: item.id, qty: item.qty }));
let wishlist = readStoredArray(STORAGE.wishlist).filter(id => typeof id === "string");
let activeCategory = "All";
let activeBrand = "All";
let searchTerm = "";
let toastTimer;
let catalogChannel;
let pendingOrderSubmission;

async function getOrderSubmissionKey(payload) {
  const serialized = JSON.stringify(payload);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
  const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (pendingOrderSubmission?.fingerprint === fingerprint) return pendingOrderSubmission.key;
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_ORDER_STORAGE) || "null");
    if (saved?.fingerprint === fingerprint
        && typeof saved.key === "string"
        && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.key)) {
      pendingOrderSubmission = saved;
      return saved.key;
    }
  } catch (error) {
    console.warn("Could not restore a pending order key from session storage.", error);
  }

  pendingOrderSubmission = { fingerprint, key: crypto.randomUUID() };
  try {
    sessionStorage.setItem(PENDING_ORDER_STORAGE, JSON.stringify(pendingOrderSubmission));
  } catch (error) {
    console.warn("Could not save the pending order key to session storage.", error);
  }
  return pendingOrderSubmission.key;
}

function clearOrderSubmissionKey() {
  pendingOrderSubmission = null;
  try {
    sessionStorage.removeItem(PENDING_ORDER_STORAGE);
  } catch (error) {
    console.warn("Could not clear the pending order key from session storage.", error);
  }
}

function getProduct(id) {
  return products.find(product => product.id === String(id));
}

function mapProduct(row) {
  const brand = Array.isArray(row.brands) ? row.brands[0] : row.brands;
  const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
  const groups = [];
  if (row.is_featured) groups.push("trending");
  if (row.is_new_arrival) groups.push("new");
  if (row.is_best_seller) groups.push("best");
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    brandId: row.brand_id,
    categoryId: row.category_id,
    brand: brand?.name || "Maison Belle",
    category: category?.name || "Beauty",
    categorySlug: category?.slug || "",
    price: Number(row.selling_price),
    originalPrice: Number(row.original_price),
    stock: Number(row.stock_quantity),
    desc: row.short_description || row.description || "",
    description: row.description || "",
    size: row.size || "",
    countryOfOrigin: row.country_of_origin || "",
    image: safeImageURL(row.main_image_url),
    additionalImages: Array.isArray(row.additional_images) ? row.additional_images.map(safeImageURL).filter(Boolean) : [],
    tag: row.is_best_seller ? "BESTSELLER" : row.is_new_arrival ? "JUST LANDED" : row.is_featured ? "BELLE FAVOURITE" : category?.name?.toUpperCase() || "BEAUTY",
    groups
  };
}

function discountPercent(product) {
  return product.originalPrice > product.price
    ? Math.round((1 - product.price / product.originalPrice) * 100)
    : 0;
}

function productCard(product) {
  const discount = discountPercent(product);
  const saved = wishlist.includes(product.id);
  const image = product.image
    ? `<img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.brand)} ${escapeHTML(product.name)}" loading="lazy" decoding="async">`
    : '<div class="product-image-placeholder" role="img" aria-label="Product image not added"></div>';
  return `<article class="product-card">
    <div class="product-photo">
      ${image}
      <span class="product-tag">${escapeHTML(product.tag)}</span>
      ${discount ? `<span class="discount-tag">-${discount}%</span>` : ""}
      <div class="product-actions">
        <button class="heart-button${saved ? " is-saved" : ""}" type="button" data-wishlist="${escapeHTML(product.id)}" aria-label="${saved ? "Remove from" : "Add to"} wishlist" aria-pressed="${saved}">${saved ? "♥" : "♡"}</button>
        <button class="details-button" type="button" data-details="${escapeHTML(product.id)}" aria-label="View ${escapeHTML(product.name)} details">VIEW</button>
      </div>
    </div>
    <div class="product-info">
      <span class="product-brand">${escapeHTML(product.brand)} · ${escapeHTML(product.category)}</span>
      <h3>${escapeHTML(product.name)}</h3>
      <div class="product-price-row"><span class="price-now">${money(product.price)}</span>${product.originalPrice > product.price ? `<span class="price-was">${money(product.originalPrice)}</span>` : ""}</div>
      <button class="add-button" type="button" data-add="${escapeHTML(product.id)}" ${product.stock <= 0 ? "disabled" : ""}>${product.stock <= 0 ? "OUT OF STOCK" : "ADD TO BAG +"}</button>
    </div>
  </article>`;
}

function loadingCard() {
  return '<p class="loading-state">Loading the beauty edit…</p>';
}

function renderProductList(element, list, emptyText = "No products in this collection just yet.") {
  element.innerHTML = list.length
    ? list.map(productCard).join("")
    : `<p class="empty-state">${escapeHTML(emptyText)}</p>`;
  bindProductActions(element);
}

function bindProductActions(root) {
  root.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.add)));
  root.querySelectorAll("[data-wishlist]").forEach(button => button.addEventListener("click", () => toggleWishlist(button.dataset.wishlist)));
  root.querySelectorAll("[data-details]").forEach(button => button.addEventListener("click", () => showProductDetails(button.dataset.details)));
}

function renderCatalogue() {
  const sortBy = document.getElementById("sortFilter").value;
  const filtered = products.filter(product => {
    const matchesCategory = activeCategory === "All" || product.categoryId === activeCategory;
    const matchesBrand = activeBrand === "All" || product.brandId === activeBrand;
    const searchable = `${product.name} ${product.sku} ${product.brand} ${product.category} ${product.desc}`.toLowerCase();
    return matchesCategory && matchesBrand && searchable.includes(searchTerm.toLowerCase());
  });
  if (sortBy === "price-low") filtered.sort((a, b) => a.price - b.price);
  if (sortBy === "price-high") filtered.sort((a, b) => b.price - a.price);
  if (sortBy === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
  renderProductList(document.getElementById("productGrid"), filtered, "No products match your search. Try another category or search.");
  document.getElementById("resultsCount").textContent = `${filtered.length} ${filtered.length === 1 ? "product" : "products"}${searchTerm ? ` for “${searchTerm}”` : ""}`;
  document.querySelectorAll(".filter-chip").forEach(button => button.classList.toggle("is-active", button.dataset.filter === activeCategory));
}

function renderCarousels() {
  [
    ["trendingTrack", "trending", "Featured products are on their way."],
    ["newTrack", "new", "New arrivals will appear here."],
    ["bestTrack", "best", "Best sellers will appear here."]
  ].forEach(([elementId, group, emptyText]) => {
    const list = products.filter(product => product.groups.includes(group));
    renderProductList(document.getElementById(elementId), list, emptyText);
  });
}

function renderBrands() {
  const filter = document.getElementById("brandFilter");
  filter.replaceChildren(new Option("All brands", "All"));
  brands.forEach(brand => filter.add(new Option(brand.name, brand.id)));
  document.getElementById("megaBrands").innerHTML = brands.length
    ? brands.slice(0, 12).map(brand => `<a href="#shop" data-brand-link="${escapeHTML(brand.id)}">${escapeHTML(brand.name)}</a>`).join("")
    : '<span class="muted-note">Brands will appear here.</span>';
  document.querySelectorAll("[data-brand-link]").forEach(link => link.addEventListener("click", () => {
    activeBrand = link.dataset.brandLink;
    activeCategory = "All";
    document.getElementById("brandFilter").value = activeBrand;
    renderCatalogue();
    document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
  }));
}

function renderCategories() {
  const filters = document.getElementById("categoryFilters");
  filters.innerHTML = `<button class="filter-chip${activeCategory === "All" ? " is-active" : ""}" type="button" data-filter="All">All products</button>${categories.map(category => `<button class="filter-chip${activeCategory === category.id ? " is-active" : ""}" type="button" data-filter="${escapeHTML(category.id)}">${escapeHTML(category.name)}</button>`).join("")}`;
  filters.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => setCategory(button.dataset.filter, false)));

  const menu = document.getElementById("megaCategories");
  const nav = document.getElementById("navCategories");
  menu.innerHTML = categories.length
    ? categories.slice(0, 12).map(category => `<a href="#shop" data-category-link="${escapeHTML(category.id)}">${escapeHTML(category.name)}</a>`).join("")
    : '<span class="muted-note">Categories will appear here.</span>';
  nav.innerHTML = categories.slice(0, 5).map(category => `<a href="#shop" data-category-link="${escapeHTML(category.id)}">${escapeHTML(category.name)}</a>`).join("");
  [...menu.querySelectorAll("[data-category-link]"), ...nav.querySelectorAll("[data-category-link]")].forEach(link => link.addEventListener("click", () => setCategory(link.dataset.categoryLink)));

  const grid = document.getElementById("collectionGrid");
  const tileTypes = ["skincare", "makeup", "haircare", "body", "accessories"];
  grid.innerHTML = categories.length
    ? categories.map((category, index) => {
      const tileClass = tileTypes[index % tileTypes.length];
      return `<a class="collection-tile collection-${tileClass}" href="#shop" data-category-link="${escapeHTML(category.id)}"><span>${String(index + 1).padStart(2, "0")} / THE BELLE EDIT</span><div><h3>${escapeHTML(category.name)}</h3><span class="tile-link">SHOP NOW ↗</span></div></a>`;
    }).join("")
    : '<p class="empty-state">Categories will appear here once they are added by the store team.</p>';
  categories.forEach((category, index) => {
    const tile = grid.querySelectorAll(".collection-tile")[index];
    const image = safeImageURL(category.image_url);
    if (tile && image) tile.style.backgroundImage = `linear-gradient(180deg,#1d19181a 30%,#1d19189c 100%),url("${image.replace(/["\\]/g, "")}")`;
  });
  grid.querySelectorAll("[data-category-link]").forEach(link => link.addEventListener("click", () => setCategory(link.dataset.categoryLink)));
}

function renderSettings() {
  document.querySelectorAll("[data-free-delivery-threshold]").forEach(element => {
    element.textContent = money(STORE.freeDeliveryThreshold);
  });
}

function setConnectionError(message) {
  const connection = document.getElementById("connectionMessage");
  connection.hidden = false;
  connection.textContent = message;
  document.getElementById("productGrid").innerHTML = `<p class="empty-state">${escapeHTML(message)}</p>`;
  document.getElementById("resultsCount").textContent = "The live catalogue is unavailable.";
  ["trendingTrack", "newTrack", "bestTrack"].forEach(id => {
    document.getElementById(id).innerHTML = `<p class="empty-state">${escapeHTML(message)}</p>`;
  });
}

async function fetchProducts() {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await window.maisonBelleSupabase
      .from("products")
      .select("id,name,slug,sku,brand_id,category_id,description,short_description,original_price,selling_price,stock_quantity,size,country_of_origin,main_image_url,additional_images,is_featured,is_best_seller,is_new_arrival,created_at,brands(name),categories(name,slug)")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows.map(mapProduct);
}

async function loadStorefront() {
  if (!window.maisonBelleSupabaseReady || !window.maisonBelleSupabase) {
    setConnectionError("The live store connection is not configured yet. Add the Supabase URL and publishable key, then rebuild the site.");
    return;
  }

  try {
    const [categoryResult, brandResult, settingsResult, loadedProducts] = await Promise.all([
      window.maisonBelleSupabase.from("categories").select("id,name,slug,description,image_url").eq("is_active", true).order("name"),
      window.maisonBelleSupabase.from("brands").select("id,name,country,logo_url,description").eq("is_active", true).order("name"),
      window.maisonBelleSupabase.from("store_settings").select("key,value").in("key", ["delivery_fee", "free_delivery_threshold"]),
      fetchProducts()
    ]);
    if (categoryResult.error) throw categoryResult.error;
    if (brandResult.error) throw brandResult.error;
    if (settingsResult.error) throw settingsResult.error;
    categories = categoryResult.data || [];
    brands = brandResult.data || [];
    products = loadedProducts;
    wishlist = wishlist.filter(id => getProduct(id));
    renderWishlistCount();
    storeSettings = Object.fromEntries((settingsResult.data || []).map(setting => [setting.key, Number(setting.value)]));
    if (Number.isFinite(storeSettings.delivery_fee)) STORE.deliveryCharge = storeSettings.delivery_fee;
    if (Number.isFinite(storeSettings.free_delivery_threshold)) STORE.freeDeliveryThreshold = storeSettings.free_delivery_threshold;

    activeCategory = "All";
    activeBrand = "All";
    renderCategories();
    renderBrands();
    renderSettings();
    renderCatalogue();
    renderCarousels();
    renderCart();
    document.getElementById("connectionMessage").hidden = true;
    subscribeToCatalogChanges();
  } catch (error) {
    console.error("Could not load the Supabase storefront catalogue.", error);
    setConnectionError("We couldn't load the live catalogue. Please try again shortly.");
  }
}

function subscribeToCatalogChanges() {
  if (catalogChannel || !window.maisonBelleSupabase) return;
  catalogChannel = window.maisonBelleSupabase
    .channel("maison-belle-public-catalog")
    .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => loadStorefront())
    .on("postgres_changes", { event: "*", schema: "public", table: "categories" }, () => loadStorefront())
    .on("postgres_changes", { event: "*", schema: "public", table: "brands" }, () => loadStorefront())
    .subscribe(status => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.info("Live catalog updates are unavailable; products still refresh on page load.");
      }
    });
}

function renderWishlistCount() {
  document.getElementById("wishlistCount").textContent = wishlist.length;
}

function saveState() {
  localStorage.setItem(STORAGE.cart, JSON.stringify(cart));
  localStorage.setItem(STORAGE.wishlist, JSON.stringify(wishlist));
}

function subtotal() {
  return cart.reduce((total, item) => {
    const product = getProduct(item.id);
    return total + (product ? product.price * item.qty : 0);
  }, 0);
}

function delivery() {
  const amount = subtotal();
  return amount === 0 || amount >= STORE.freeDeliveryThreshold ? 0 : STORE.deliveryCharge;
}

function renderCart() {
  const count = cart.reduce((total, item) => total + item.qty, 0);
  const amount = subtotal();
  const shipping = delivery();
  document.getElementById("cartCount").textContent = count;
  document.getElementById("drawerCount").textContent = `(${count})`;
  document.getElementById("cartSubtotal").textContent = money(amount);
  document.getElementById("deliveryCharge").textContent = shipping ? money(shipping) : amount ? "Complimentary" : money(0);
  document.getElementById("cartTotal").textContent = money(amount + shipping);
  const remaining = Math.max(0, STORE.freeDeliveryThreshold - amount);
  document.getElementById("deliveryNote").textContent = !amount
    ? `Complimentary delivery on orders over ${money(STORE.freeDeliveryThreshold)}.`
    : remaining
      ? `Add ${money(remaining)} more for complimentary delivery.`
      : "Complimentary delivery unlocked for this order.";
  const box = document.getElementById("cartItems");
  if (!cart.length) {
    box.innerHTML = '<p class="empty-bag">Your bag is waiting for something lovely.</p>';
    saveState();
    return;
  }
  box.innerHTML = cart.map(item => {
    const product = getProduct(item.id);
    if (!product) {
      return `<article class="cart-line"><div><p class="cart-product-name">This product is no longer available.</p></div><button class="remove-item" type="button" data-remove="${escapeHTML(item.id)}" aria-label="Remove unavailable product">×</button></article>`;
    }
    const image = product.image ? `<img src="${escapeHTML(product.image)}" alt="" loading="lazy">` : '<div class="cart-image-placeholder" aria-hidden="true"></div>';
    return `<article class="cart-line">
      ${image}
      <div><span class="cart-product-brand">${escapeHTML(product.brand)}</span><p class="cart-product-name">${escapeHTML(product.name)}</p>
        <span class="cart-line-price">${money(product.price * item.qty)}</span>
        <div class="quantity-control" aria-label="Quantity for ${escapeHTML(product.name)}"><button type="button" data-quantity="${escapeHTML(product.id)}" data-change="-1" aria-label="Decrease quantity">−</button><span>${item.qty}</span><button type="button" data-quantity="${escapeHTML(product.id)}" data-change="1" aria-label="Increase quantity" ${item.qty >= product.stock ? "disabled" : ""}>+</button></div>
        ${item.qty > product.stock ? '<small class="stock-warning">Quantity exceeds available stock.</small>' : ""}
      </div><button class="remove-item" type="button" data-remove="${escapeHTML(product.id)}" aria-label="Remove ${escapeHTML(product.name)}">×</button>
    </article>`;
  }).join("");
  box.querySelectorAll("[data-quantity]").forEach(button => button.addEventListener("click", () => changeQuantity(button.dataset.quantity, Number(button.dataset.change))));
  box.querySelectorAll("[data-remove]").forEach(button => button.addEventListener("click", () => removeFromCart(button.dataset.remove)));
  saveState();
}

function addToCart(id) {
  const product = getProduct(id);
  if (!product) return;
  if (product.stock <= 0) {
    showToast("This product is currently out of stock.");
    return;
  }
  const item = cart.find(entry => entry.id === product.id);
  if (item && item.qty >= product.stock) {
    showToast("Your bag already has all available stock for this product.");
    return;
  }
  if (item) item.qty += 1;
  else cart.push({ id: product.id, qty: 1 });
  renderCart();
  showToast(`${product.name} added to your bag.`);
  openCart();
}

function changeQuantity(id, amount) {
  const item = cart.find(entry => entry.id === String(id));
  const product = getProduct(id);
  if (!item || !product) return;
  item.qty += amount;
  if (item.qty <= 0) cart = cart.filter(entry => entry.id !== String(id));
  else if (item.qty > product.stock) item.qty = product.stock;
  renderCart();
}

function removeFromCart(id) {
  cart = cart.filter(item => item.id !== String(id));
  renderCart();
  showToast("Item removed from your bag.");
}

function toggleWishlist(id) {
  const product = getProduct(id);
  if (!product) return;
  wishlist = wishlist.includes(product.id)
    ? wishlist.filter(savedId => savedId !== product.id)
    : [...wishlist, product.id];
  saveState();
  renderWishlistCount();
  renderCatalogue();
  renderCarousels();
  showToast(wishlist.includes(product.id) ? "Added to your wishlist." : "Removed from your wishlist.");
}

function showWishlist() {
  activeCategory = "All";
  activeBrand = "All";
  searchTerm = "";
  document.getElementById("brandFilter").value = "All";
  document.getElementById("searchInput").value = "";
  document.getElementById("sortFilter").value = "featured";
  const chosen = products.filter(product => wishlist.includes(product.id));
  renderProductList(document.getElementById("productGrid"), chosen, "Your wishlist is empty. Save a product with the heart icon to keep it here.");
  document.getElementById("resultsCount").textContent = `${chosen.length} saved ${chosen.length === 1 ? "favourite" : "favourites"}`;
  document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
}

function showProductDetails(id) {
  const product = getProduct(id);
  if (!product) return;
  const discount = discountPercent(product);
  const image = product.image
    ? `<img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.brand)} ${escapeHTML(product.name)}">`
    : '<div class="product-image-placeholder" role="img" aria-label="Product image not added"></div>';
  const additional = product.additionalImages.map(url => `<img src="${escapeHTML(url)}" alt="${escapeHTML(product.name)} additional view">`).join("");
  document.getElementById("productDetail").innerHTML = `<div class="product-detail-layout">${image}<div><p class="eyebrow">${escapeHTML(product.brand)} · ${escapeHTML(product.category)}</p><h2 id="modalName">${escapeHTML(product.name)}</h2><div class="product-price-row"><strong>${money(product.price)}</strong>${product.originalPrice > product.price ? `<span class="price-was">${money(product.originalPrice)}</span><span class="discount-tag">-${discount}%</span>` : ""}</div><p>${escapeHTML(product.description || product.desc)}</p>${product.size ? `<p>Size: ${escapeHTML(product.size)}</p>` : ""}${product.countryOfOrigin ? `<p>Origin: ${escapeHTML(product.countryOfOrigin)}</p>` : ""}<p>${product.stock > 0 ? `${product.stock} available` : "Currently out of stock"}</p><div class="additional-product-images">${additional}</div><button class="button button-dark" type="button" data-modal-add="${escapeHTML(product.id)}" ${product.stock <= 0 ? "disabled" : ""}>${product.stock > 0 ? "ADD TO BAG" : "OUT OF STOCK"} <span>+</span></button></div></div>`;
  document.getElementById("productModal").classList.add("is-open");
  document.getElementById("productModal").setAttribute("aria-hidden", "false");
  document.getElementById("overlay").classList.add("is-visible");
  document.body.classList.add("no-scroll");
  document.querySelector("#productDetail [data-modal-add]")?.addEventListener("click", () => {
    closeProductDetails();
    addToCart(product.id);
  });
}

function closeProductDetails() {
  document.getElementById("productModal").classList.remove("is-open");
  document.getElementById("productModal").setAttribute("aria-hidden", "true");
  if (!document.getElementById("cartDrawer").classList.contains("is-open")) {
    document.getElementById("overlay").classList.remove("is-visible");
    document.body.classList.remove("no-scroll");
  }
}

function openCart() {
  closeProductDetails();
  document.getElementById("cartDrawer").classList.add("is-open");
  document.getElementById("cartDrawer").setAttribute("aria-hidden", "false");
  document.getElementById("overlay").classList.add("is-visible");
  document.body.classList.add("no-scroll");
}

function closeCart() {
  document.getElementById("cartDrawer").classList.remove("is-open");
  document.getElementById("cartDrawer").setAttribute("aria-hidden", "true");
  document.getElementById("overlay").classList.remove("is-visible");
  document.body.classList.remove("no-scroll");
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2800);
}

function setCategory(category, shouldScroll = true) {
  activeCategory = category;
  activeBrand = "All";
  searchTerm = "";
  document.getElementById("brandFilter").value = "All";
  document.getElementById("searchInput").value = "";
  renderCatalogue();
  if (shouldScroll) document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
}

async function checkout(event) {
  event.preventDefault();
  if (!cart.length) {
    showToast("Your bag is empty. Add a product first.");
    return;
  }
  if (!window.maisonBelleSupabase) {
    showToast("The live store connection is not configured yet.");
    return;
  }
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = "PLACING YOUR ORDER…";
  const details = new FormData(form);
  const payload = {
    customer_name: details.get("name"),
    phone: details.get("phone"),
    email: details.get("email") || null,
    delivery_address: details.get("address"),
    district: details.get("district"),
    notes: details.get("notes") || "",
    items: cart.map(item => ({ product_id: item.id, quantity: item.qty }))
  };
  try {
    payload.submission_key = await getOrderSubmissionKey(payload);
    const { data, error } = await window.maisonBelleSupabase.functions.invoke("submit-order", { body: payload });
    if (error) {
      const response = error.context instanceof Response ? await error.context.json().catch(() => null) : null;
      throw new Error(response?.error || error.message || "Order submission failed.");
    }
    if (!data?.order_number) throw new Error("The order service did not return a confirmation number.");
    const orderNumber = data.order_number;
    clearOrderSubmissionKey();
    cart = [];
    saveState();
    renderCart();
    form.reset();
    closeCart();
    showToast(`Order ${orderNumber}: ${data.order_status || "pending"} · payment ${data.payment_status || "pending"}.`);
    await loadStorefront();
  } catch (error) {
    console.error("Order submission failed.", error);
    showToast(error.message || "We couldn't place your order. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = "PLACE ORDER <span>↗</span>";
  }
}

function bindContactLinks() {
  const whatsappUrl = STORE.whatsapp ? `https://wa.me/${STORE.whatsapp}` : "#";
  ["footerWhatsApp", "floatingWhatsApp"].forEach(id => {
    const link = document.getElementById(id);
    link.href = whatsappUrl;
    if (!STORE.whatsapp) link.setAttribute("aria-label", "WhatsApp contact number not configured yet");
    link.addEventListener("click", event => {
      if (!STORE.whatsapp) {
        event.preventDefault();
        showToast("Add the official WhatsApp number in script.js before launch.");
      }
    });
  });
  const emailLink = document.getElementById("footerEmail");
  if (STORE.email) emailLink.href = `mailto:${STORE.email}`;
  emailLink.addEventListener("click", event => {
    if (!STORE.email) {
      event.preventDefault();
      showToast("Add your official email address before launch.");
    }
  });
  document.querySelectorAll("[data-social]").forEach(link => {
    const url = STORE[link.dataset.social];
    if (url) {
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    } else {
      link.addEventListener("click", event => {
        event.preventDefault();
        showToast(`Add your official ${link.dataset.social} URL before launch.`);
      });
    }
  });
  document.querySelectorAll("[data-contact-link]").forEach(link => link.addEventListener("click", event => {
    if (!STORE.email && !STORE.whatsapp) {
      event.preventDefault();
      showToast("Add official contact details before launch.");
    }
  }));
}

function setSlide(index) {
  const slides = [...document.querySelectorAll(".hero-slide")];
  const next = (index + slides.length) % slides.length;
  slides.forEach((slide, position) => slide.classList.toggle("is-active", position === next));
  document.querySelectorAll(".slider-dot").forEach((dot, position) => dot.classList.toggle("is-active", position === next));
  document.getElementById("slideNumber").textContent = String(next + 1).padStart(2, "0");
  currentSlide = next;
}
let currentSlide = 0;
let slideTimer;
function restartSlider() {
  clearInterval(slideTimer);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    slideTimer = setInterval(() => setSlide(currentSlide + 1), 6000);
  }
}

function bindInteractions() {
  document.getElementById("cartOpen").addEventListener("click", openCart);
  document.getElementById("cartClose").addEventListener("click", closeCart);
  document.getElementById("overlay").addEventListener("click", () => {
    closeCart();
    closeProductDetails();
  });
  document.getElementById("checkoutForm").addEventListener("submit", checkout);
  document.getElementById("modalClose").addEventListener("click", closeProductDetails);
  document.getElementById("wishlistOpen").addEventListener("click", showWishlist);
  document.getElementById("backToTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  window.addEventListener("scroll", () => document.getElementById("backToTop").classList.toggle("visible", window.scrollY > 500), { passive: true });

  document.getElementById("brandFilter").addEventListener("change", event => {
    activeBrand = event.target.value;
    renderCatalogue();
  });
  document.getElementById("sortFilter").addEventListener("change", renderCatalogue);
  document.querySelectorAll("[data-hero-category]").forEach(link => link.addEventListener("click", () => {
    const category = categories.find(item => item.slug === slugify(link.dataset.heroCategory) || item.name.toLowerCase() === link.dataset.heroCategory.toLowerCase());
    if (category) setCategory(category.id);
  }));
  document.querySelectorAll("[data-scroll]").forEach(button => button.addEventListener("click", () => {
    const track = document.getElementById(button.dataset.scroll);
    const direction = button.classList.contains("carousel-prev") ? -1 : 1;
    track.scrollBy({ left: direction * track.clientWidth * .78, behavior: "smooth" });
  }));
  document.getElementById("slidePrev").addEventListener("click", () => { setSlide(currentSlide - 1); restartSlider(); });
  document.getElementById("slideNext").addEventListener("click", () => { setSlide(currentSlide + 1); restartSlider(); });
  document.querySelectorAll(".slider-dot").forEach(button => button.addEventListener("click", () => { setSlide(Number(button.dataset.slideTo)); restartSlider(); }));

  const searchPanel = document.getElementById("searchPanel");
  const openSearch = () => {
    searchPanel.hidden = false;
    document.getElementById("searchInput").focus();
  };
  document.getElementById("searchOpen").addEventListener("click", openSearch);
  document.getElementById("mobileSearchOpen").addEventListener("click", () => {
    searchPanel.hidden = false;
    document.getElementById("mainNav").classList.remove("mobile-open");
    document.getElementById("menuButton").setAttribute("aria-expanded", "false");
    document.getElementById("searchInput").focus();
  });
  document.getElementById("searchClose").addEventListener("click", () => { searchPanel.hidden = true; });
  document.getElementById("searchInput").addEventListener("input", event => {
    searchTerm = event.target.value.trim();
    if (searchTerm) {
      activeCategory = "All";
      activeBrand = "All";
      document.getElementById("brandFilter").value = "All";
    }
    renderCatalogue();
  });
  document.getElementById("searchInput").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
      searchPanel.hidden = true;
    }
  });
  document.getElementById("menuButton").addEventListener("click", event => {
    const nav = document.getElementById("mainNav");
    const isOpen = nav.classList.toggle("mobile-open");
    event.currentTarget.setAttribute("aria-expanded", String(isOpen));
    event.currentTarget.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });
  document.querySelectorAll("#mainNav a").forEach(link => link.addEventListener("click", () => {
    document.getElementById("mainNav").classList.remove("mobile-open");
    document.getElementById("menuButton").setAttribute("aria-expanded", "false");
  }));

  document.getElementById("themeToggle").addEventListener("click", event => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    event.currentTarget.textContent = nextTheme === "dark" ? "☀" : "☾";
    event.currentTarget.setAttribute("aria-pressed", String(nextTheme === "dark"));
    event.currentTarget.setAttribute("aria-label", `Switch to ${nextTheme === "dark" ? "light" : "dark"} mode`);
    event.currentTarget.title = `Switch to ${nextTheme === "dark" ? "light" : "dark"} mode`;
    localStorage.setItem("maison-belle-theme", nextTheme);
  });
  document.getElementById("newsletterForm").addEventListener("submit", event => {
    event.preventDefault();
    document.getElementById("newsletterMessage").textContent = "Thank you for your interest. Please connect a mailing-list service before accepting subscriptions.";
    event.currentTarget.reset();
  });
}

document.getElementById("year").textContent = new Date().getFullYear();
wishlist = wishlist.filter(id => getProduct(id));
renderWishlistCount();
bindContactLinks();
bindInteractions();
renderSettings();
document.getElementById("productGrid").innerHTML = loadingCard();
["trendingTrack", "newTrack", "bestTrack"].forEach(id => {
  document.getElementById(id).innerHTML = loadingCard();
});
const savedTheme = localStorage.getItem("maison-belle-theme");
const initialTheme = savedTheme === "dark" || savedTheme === "light"
  ? savedTheme
  : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
document.documentElement.dataset.theme = initialTheme;
const themeToggle = document.getElementById("themeToggle");
themeToggle.textContent = initialTheme === "dark" ? "☀" : "☾";
themeToggle.setAttribute("aria-pressed", String(initialTheme === "dark"));
themeToggle.setAttribute("aria-label", `Switch to ${initialTheme === "dark" ? "light" : "dark"} mode`);
themeToggle.title = `Switch to ${initialTheme === "dark" ? "light" : "dark"} mode`;
restartSlider();
loadStorefront();

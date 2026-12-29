const adminClient = window.maisonBelleSupabase;
const IMAGE_BUCKET = "product-images";
const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
const adminMoney = value => new Intl.NumberFormat("en-LK", {
  style: "currency",
  currency: "LKR",
  maximumFractionDigits: 2
}).format(Number(value) || 0);
const html = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);
const slugify = value => String(value || "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");
const byId = (list, id) => list.find(item => item.id === id);

let adminUser;
let adminProducts = [];
let adminCategories = [];
let adminBrands = [];
let lowStockThreshold = 5;
let activeResourceType = "categories";
let removedAdditionalImages = [];
let toastTimeout;

function alertAdmin(message, isError = true) {
  const alert = document.getElementById("adminAlert");
  alert.textContent = message;
  alert.classList.toggle("is-error", isError);
  alert.hidden = false;
}

function hideAdminAlert() {
  document.getElementById("adminAlert").hidden = true;
}

function toast(message) {
  const element = document.getElementById("adminToast");
  element.textContent = message;
  element.classList.add("is-visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => element.classList.remove("is-visible"), 2800);
}

function showPage(name) {
  document.querySelectorAll(".admin-view").forEach(view => view.classList.toggle("is-visible", view.id === `view-${name}`));
  document.querySelectorAll(".sidebar-link[data-page]").forEach(link => link.classList.toggle("is-active", link.dataset.page === name));
  document.getElementById("pageTitle").textContent = ({
    dashboard: "Overview",
    products: "Products",
    categories: "Categories",
    brands: "Brands",
    inventory: "Inventory",
    orders: "Orders",
    settings: "Settings"
  })[name] || "Overview";
  document.getElementById("adminSidebar").classList.remove("is-open");
  hideAdminAlert();
  if (name === "dashboard") loadDashboard();
  if (name === "products") loadProducts();
  if (name === "categories") loadCategories();
  if (name === "brands") loadBrands();
  if (name === "inventory") loadInventory();
  if (name === "orders") loadOrders();
  if (name === "settings") loadSettings();
}

function rowMessage(columns, message) {
  return `<tr><td colspan="${columns}" class="table-empty">${html(message)}</td></tr>`;
}

async function assertSuccess(result, action) {
  if (result.error) {
    console.error(`${action} failed.`, result.error);
    throw new Error(result.error.message || `${action} failed.`);
  }
  return result.data;
}

async function verifyAdministrator() {
  if (!adminClient) {
    alertAdmin("Supabase is not configured. Set the public URL and publishable key, then rebuild the site.");
    document.getElementById("adminUser").textContent = "Configuration required";
    return false;
  }
  const { data: sessionData, error: sessionError } = await adminClient.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    window.location.replace("login.html");
    return false;
  }
  const { data: role, error: roleError } = await adminClient
    .from("admin_users")
    .select("role")
    .eq("user_id", sessionData.session.user.id)
    .maybeSingle();
  if (roleError || role?.role !== "admin") {
    await adminClient.auth.signOut();
    window.location.replace("login.html");
    return false;
  }
  adminUser = sessionData.session.user;
  document.getElementById("adminUser").textContent = adminUser.email || "Authorised administrator";
  return true;
}

async function loadReferences() {
  const [categoryResult, brandResult, settingsResult] = await Promise.all([
    adminClient.from("categories").select("*").order("name"),
    adminClient.from("brands").select("*").order("name"),
    adminClient.from("store_settings").select("key,value")
  ]);
  adminCategories = await assertSuccess(categoryResult, "Loading categories");
  adminBrands = await assertSuccess(brandResult, "Loading brands");
  const settings = await assertSuccess(settingsResult, "Loading store settings");
  lowStockThreshold = Number(settings.find(item => item.key === "low_stock_threshold")?.value ?? 5);
  updateCategoryAndBrandFilters();
}

function updateCategoryAndBrandFilters() {
  const categorySelects = ["productCategoryFilter", "productFormCategory"];
  categorySelects.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;
    const current = select.value;
    const first = id === "productCategoryFilter" ? "All categories" : "No category";
    select.innerHTML = `<option value="">${first}</option>${adminCategories.map(category => `<option value="${html(category.id)}">${html(category.name)}${category.is_active ? "" : " (inactive)"}</option>`).join("")}`;
    if ([...select.options].some(option => option.value === current)) select.value = current;
  });
  const brandSelects = ["productBrandFilter", "productFormBrand"];
  brandSelects.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;
    const current = select.value;
    const first = id === "productBrandFilter" ? "All brands" : "No brand";
    select.innerHTML = `<option value="">${first}</option>${adminBrands.map(brand => `<option value="${html(brand.id)}">${html(brand.name)}${brand.is_active ? "" : " (inactive)"}</option>`).join("")}`;
    if ([...select.options].some(option => option.value === current)) select.value = current;
  });
  const formCategory = document.querySelector('#productForm select[name="category_id"]');
  if (formCategory) {
    const selected = formCategory.value;
    formCategory.innerHTML = `<option value="">No category</option>${adminCategories.map(category => `<option value="${html(category.id)}">${html(category.name)}</option>`).join("")}`;
    if ([...formCategory.options].some(option => option.value === selected)) formCategory.value = selected;
  }
  const formBrand = document.querySelector('#productForm select[name="brand_id"]');
  if (formBrand) {
    const selected = formBrand.value;
    formBrand.innerHTML = `<option value="">No brand</option>${adminBrands.map(brand => `<option value="${html(brand.id)}">${html(brand.name)}</option>`).join("")}`;
    if ([...formBrand.options].some(option => option.value === selected)) formBrand.value = selected;
  }
}

async function loadAdminProducts() {
  const result = await adminClient.from("products")
    .select("id,name,slug,sku,brand_id,category_id,description,short_description,original_price,selling_price,stock_quantity,size,country_of_origin,main_image_url,additional_images,is_featured,is_best_seller,is_new_arrival,is_active,created_at,updated_at")
    .order("created_at", { ascending: false });
  adminProducts = await assertSuccess(result, "Loading products");
  return adminProducts;
}

async function loadDashboard() {
  try {
    const [productsResult, activeResult, categoryResult, brandResult, ordersResult, settingsResult] = await Promise.all([
      adminClient.from("products").select("id,stock_quantity,name,sku,is_active", { count: "exact" }),
      adminClient.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
      adminClient.from("categories").select("id", { count: "exact", head: true }).eq("is_active", true),
      adminClient.from("brands").select("id", { count: "exact", head: true }).eq("is_active", true),
      adminClient.from("orders").select("id,order_status,payment_status,total,created_at").order("created_at", { ascending: false }),
      adminClient.from("store_settings").select("key,value").eq("key", "low_stock_threshold").maybeSingle()
    ]);
    const listedProducts = await assertSuccess(productsResult, "Loading product summary");
    const orders = await assertSuccess(ordersResult, "Loading order summary");
    if (activeResult.error) throw activeResult.error;
    if (categoryResult.error) throw categoryResult.error;
    if (brandResult.error) throw brandResult.error;
    if (settingsResult.error) throw settingsResult.error;
    lowStockThreshold = Number(settingsResult.data?.value ?? 5);
    const lowStock = listedProducts.filter(product => product.is_active && product.stock_quantity <= lowStockThreshold);
    document.getElementById("statProducts").textContent = productsResult.count ?? listedProducts.length;
    document.getElementById("statActive").textContent = activeResult.count ?? "—";
    document.getElementById("statCategories").textContent = categoryResult.count ?? "—";
    document.getElementById("statBrands").textContent = brandResult.count ?? "—";
    document.getElementById("statOrders").textContent = orders.length;
    document.getElementById("statPending").textContent = orders.filter(order => order.order_status === "pending").length;
    document.getElementById("statSales").textContent = adminMoney(orders.filter(order => order.payment_status === "paid").reduce((sum, order) => sum + Number(order.total), 0));
    document.getElementById("statLowStock").textContent = lowStock.length;
    document.getElementById("lowStockTable").innerHTML = lowStock.length ? lowStock.slice(0, 8).map(product => `<tr><td><strong>${html(product.name)}</strong></td><td>${html(product.sku)}</td><td>${product.stock_quantity}</td><td><span class="status-pill ${product.stock_quantity === 0 ? "out" : "low"}">${product.stock_quantity === 0 ? "Out of stock" : "Low stock"}</span></td></tr>`).join("") : rowMessage(4, "No low-stock products to show.");
  } catch (error) {
    console.error("Could not load the dashboard.", error);
    alertAdmin(`Dashboard data could not be loaded: ${error.message}`);
  }
}

function productMatchesFilters(product) {
  const query = document.getElementById("productSearch").value.trim().toLowerCase();
  const categoryId = document.getElementById("productCategoryFilter").value;
  const brandId = document.getElementById("productBrandFilter").value;
  const stockFilter = document.getElementById("productStockFilter").value;
  const statusFilter = document.getElementById("productStatusFilter").value;
  return (!query || `${product.name} ${product.sku}`.toLowerCase().includes(query))
    && (!categoryId || product.category_id === categoryId)
    && (!brandId || product.brand_id === brandId)
    && (!statusFilter || String(product.is_active) === statusFilter)
    && (stockFilter === "in" ? product.stock_quantity > lowStockThreshold
      : stockFilter === "low" ? product.stock_quantity > 0 && product.stock_quantity <= lowStockThreshold
        : stockFilter === "out" ? product.stock_quantity === 0 : true);
}

function renderProductsTable() {
  const visible = adminProducts.filter(productMatchesFilters);
  document.getElementById("productsTable").innerHTML = visible.length ? visible.map(product => {
    const brand = byId(adminBrands, product.brand_id)?.name || "—";
    const category = byId(adminCategories, product.category_id)?.name || "—";
    const image = product.main_image_url
      ? `<img src="${html(product.main_image_url)}" alt="" loading="lazy">`
      : '<span class="table-image-placeholder"></span>';
    return `<tr>
      <td><div class="table-product"><input class="product-row-check" type="checkbox" value="${html(product.id)}" data-product-check aria-label="Select ${html(product.name)}">${image}<span><strong>${html(product.name)}</strong><small>${html(product.short_description || "")}</small></span></div></td>
      <td>${html(product.sku)}</td><td>${html(brand)}<small class="cell-subline">${html(category)}</small></td>
      <td>${adminMoney(product.selling_price)}${Number(product.original_price) > Number(product.selling_price) ? `<small class="cell-subline">was ${adminMoney(product.original_price)} · ${Math.round((1 - product.selling_price / product.original_price) * 100)}% off</small>` : ""}</td>
      <td><span class="status-pill ${product.stock_quantity === 0 ? "out" : product.stock_quantity <= lowStockThreshold ? "low" : "active"}">${product.stock_quantity}</span></td>
      <td><span class="status-pill ${product.is_active ? "active" : "inactive"}">${product.is_active ? "Active" : "Inactive"}</span></td>
      <td><div class="table-actions"><button class="table-action" data-edit-product="${html(product.id)}">Edit</button><button class="table-action danger" data-delete-product="${html(product.id)}">Delete</button></div></td>
    </tr>`;
  }).join("") : rowMessage(7, "No products match these filters.");
  document.querySelectorAll("[data-edit-product]").forEach(button => button.addEventListener("click", () => openProductDialog(button.dataset.editProduct)));
  document.querySelectorAll("[data-delete-product]").forEach(button => button.addEventListener("click", () => deleteProduct(button.dataset.deleteProduct)));
  document.querySelectorAll("#productsTable [data-product-check]").forEach(checkbox => checkbox.addEventListener("change", updateSelectedCount));
  updateSelectedCount();
}

function updateSelectedCount() {
  const count = document.querySelectorAll("#productsTable [data-product-check]:checked").length;
  document.getElementById("selectedProductsCount").textContent = `${count} selected`;
}

function openProductDialog(productId = "") {
  const form = document.getElementById("productForm");
  form.reset();
  removedAdditionalImages = [];
  document.querySelector('#productForm [name="slug"]').dataset.manual = productId ? "true" : "false";
  updateCategoryAndBrandFilters();
  document.getElementById("mainImagePreview").innerHTML = "";
  document.getElementById("additionalImagePreview").innerHTML = "";
  const product = productId ? byId(adminProducts, productId) : null;
  document.getElementById("productDialogTitle").textContent = product ? "Edit product" : "Add product";
  form.elements.id.value = product?.id || "";
  form.elements.name.value = product?.name || "";
  form.elements.slug.value = product?.slug || "";
  form.elements.sku.value = product?.sku || "";
  form.elements.brand_id.value = product?.brand_id || "";
  form.elements.category_id.value = product?.category_id || "";
  form.elements.description.value = product?.description || "";
  form.elements.short_description.value = product?.short_description || "";
  form.elements.original_price.value = product?.original_price ?? "";
  form.elements.selling_price.value = product?.selling_price ?? "";
  form.elements.stock_quantity.value = product?.stock_quantity ?? 0;
  form.elements.size.value = product?.size || "";
  form.elements.country_of_origin.value = product?.country_of_origin || "";
  form.elements.is_featured.checked = Boolean(product?.is_featured);
  form.elements.is_best_seller.checked = Boolean(product?.is_best_seller);
  form.elements.is_new_arrival.checked = Boolean(product?.is_new_arrival);
  form.elements.is_active.checked = product ? product.is_active : true;
  if (product?.main_image_url) renderImagePreview(document.getElementById("mainImagePreview"), [product.main_image_url]);
  renderAdditionalImages(product?.additional_images || []);
  document.getElementById("productDialog").showModal();
}

function renderImagePreview(element, urls, removable = false) {
  element.innerHTML = urls.map((url, index) => `<span class="preview-image"><img src="${html(url)}" alt="Product image preview">${removable ? `<button type="button" data-remove-additional="${index}" aria-label="Remove image">×</button>` : ""}</span>`).join("");
}

function renderAdditionalImages(images) {
  const kept = images.filter(url => !removedAdditionalImages.includes(url));
  renderImagePreview(document.getElementById("additionalImagePreview"), kept, true);
  document.querySelectorAll("[data-remove-additional]").forEach(button => button.addEventListener("click", () => {
    const image = kept[Number(button.dataset.removeAdditional)];
    if (image) removedAdditionalImages.push(image);
    renderAdditionalImages(images);
  }));
}

function validateImage(file) {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  if (!allowed.includes(file.type)) throw new Error("Choose a JPG, PNG, WebP or AVIF image.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Each image must be smaller than 10 MB.");
}

async function uploadImage(file, folder) {
  validateImage(file);
  const extension = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "img";
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await adminClient.storage.from(IMAGE_BUCKET).upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false
  });
  if (error) throw error;
  return adminClient.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

function bucketObjectPath(url) {
  try {
    const path = new URL(url).pathname;
    const marker = `/storage/v1/object/public/${IMAGE_BUCKET}/`;
    return path.includes(marker) ? decodeURIComponent(path.slice(path.indexOf(marker) + marker.length)) : null;
  } catch {
    return null;
  }
}

async function removeUploadedImages(urls) {
  const paths = urls.map(bucketObjectPath).filter(Boolean);
  if (!paths.length) return;
  const { error } = await adminClient.storage.from(IMAGE_BUCKET).remove(paths);
  if (error) console.warn("An unused image could not be removed from Storage.", error);
}

async function saveProduct(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const values = new FormData(form);
  const id = String(values.get("id") || "");
  const existing = id ? byId(adminProducts, id) : null;
  const originalPrice = Number(values.get("original_price"));
  const sellingPrice = Number(values.get("selling_price"));
  const quantity = Number(values.get("stock_quantity"));
  if (![originalPrice, sellingPrice, quantity].every(Number.isFinite) || originalPrice < 0 || sellingPrice < 0 || sellingPrice > originalPrice || !Number.isInteger(quantity) || quantity < 0) {
    alertAdmin("Enter valid non-negative prices and stock; selling price cannot exceed original price.");
    return;
  }
  const name = String(values.get("name")).trim();
  const slug = slugify(String(values.get("slug") || name));
  if (!slug) {
    alertAdmin("Enter a product name that can be used to create its URL slug.");
    return;
  }
  button.disabled = true;
  const uploaded = [];
  try {
    let mainImage = existing?.main_image_url || null;
    const mainFile = form.elements.main_image.files[0];
    if (mainFile) {
      mainImage = await uploadImage(mainFile, "products");
      uploaded.push(mainImage);
    }
    let additionalImages = (existing?.additional_images || []).filter(url => !removedAdditionalImages.includes(url));
    for (const file of form.elements.additional_images.files) {
      const url = await uploadImage(file, "products");
      uploaded.push(url);
      additionalImages.push(url);
    }
    const productData = {
      name,
      slug,
      sku: String(values.get("sku")).trim(),
      brand_id: values.get("brand_id") || null,
      category_id: values.get("category_id") || null,
      description: String(values.get("description") || "").trim(),
      short_description: String(values.get("short_description") || "").trim(),
      original_price: originalPrice,
      selling_price: sellingPrice,
      stock_quantity: quantity,
      size: String(values.get("size") || "").trim(),
      country_of_origin: String(values.get("country_of_origin") || "").trim(),
      main_image_url: mainImage,
      additional_images: additionalImages,
      is_featured: form.elements.is_featured.checked,
      is_best_seller: form.elements.is_best_seller.checked,
      is_new_arrival: form.elements.is_new_arrival.checked,
      is_active: form.elements.is_active.checked
    };
    const result = existing
      ? await adminClient.from("products").update(productData).eq("id", existing.id).select().single()
      : await adminClient.from("products").insert(productData).select().single();
    await assertSuccess(result, existing ? "Updating product" : "Creating product");
    const replaced = [];
    if (existing?.main_image_url && existing.main_image_url !== mainImage) replaced.push(existing.main_image_url);
    replaced.push(...removedAdditionalImages);
    await removeUploadedImages(replaced);
    document.getElementById("productDialog").close();
    removedAdditionalImages = [];
    toast(existing ? "Product updated." : "Product added.");
    await refreshManagement();
  } catch (error) {
    console.error("Could not save product.", error);
    await removeUploadedImages(uploaded);
    alertAdmin(`Product could not be saved: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

async function deleteProduct(id) {
  const product = byId(adminProducts, id);
  if (!product || !window.confirm(`Delete "${product.name}"? Its historical order lines will retain their saved name and price.`)) return;
  const { error } = await adminClient.from("products").delete().eq("id", id);
  if (error) {
    console.error("Product deletion failed.", error);
    alertAdmin(`Product was not deleted: ${error.message}`);
    return;
  }
  await removeUploadedImages([product.main_image_url, ...(product.additional_images || [])].filter(Boolean));
  toast("Product deleted.");
  await refreshManagement();
}

async function refreshManagement() {
  await loadReferences();
  await loadAdminProducts();
  renderProductsTable();
  await loadDashboard();
}

function renderResourceTables() {
  const categoryCounts = new Map();
  const brandCounts = new Map();
  adminProducts.forEach(product => {
    if (product.category_id) categoryCounts.set(product.category_id, (categoryCounts.get(product.category_id) || 0) + 1);
    if (product.brand_id) brandCounts.set(product.brand_id, (brandCounts.get(product.brand_id) || 0) + 1);
  });
  document.getElementById("categoriesTable").innerHTML = adminCategories.length ? adminCategories.map(category => `<tr><td><strong>${html(category.name)}</strong></td><td>${html(category.slug)}</td><td>${categoryCounts.get(category.id) || 0}</td><td><span class="status-pill ${category.is_active ? "active" : "inactive"}">${category.is_active ? "Active" : "Inactive"}</span></td><td><div class="table-actions"><button class="table-action" data-edit-category="${html(category.id)}">Edit</button><button class="table-action danger" data-delete-category="${html(category.id)}">Delete</button></div></td></tr>`).join("") : rowMessage(5, "No categories yet.");
  document.getElementById("brandsTable").innerHTML = adminBrands.length ? adminBrands.map(brand => `<tr><td><strong>${html(brand.name)}</strong></td><td>${html(brand.country || "—")}</td><td>${brandCounts.get(brand.id) || 0}</td><td><span class="status-pill ${brand.is_active ? "active" : "inactive"}">${brand.is_active ? "Active" : "Inactive"}</span></td><td><div class="table-actions"><button class="table-action" data-edit-brand="${html(brand.id)}">Edit</button><button class="table-action danger" data-delete-brand="${html(brand.id)}">Delete</button></div></td></tr>`).join("") : rowMessage(5, "No brands yet.");
  document.querySelectorAll("[data-edit-category]").forEach(button => button.addEventListener("click", () => openResourceDialog("categories", button.dataset.editCategory)));
  document.querySelectorAll("[data-edit-brand]").forEach(button => button.addEventListener("click", () => openResourceDialog("brands", button.dataset.editBrand)));
  document.querySelectorAll("[data-delete-category]").forEach(button => button.addEventListener("click", () => deleteResource("categories", button.dataset.deleteCategory)));
  document.querySelectorAll("[data-delete-brand]").forEach(button => button.addEventListener("click", () => deleteResource("brands", button.dataset.deleteBrand)));
}

async function loadCategories() {
  try {
    await loadReferences();
    await loadAdminProducts();
    renderResourceTables();
  } catch (error) {
    alertAdmin(`Categories could not be loaded: ${error.message}`);
  }
}

async function loadBrands() {
  try {
    await loadReferences();
    await loadAdminProducts();
    renderResourceTables();
  } catch (error) {
    alertAdmin(`Brands could not be loaded: ${error.message}`);
  }
}

function openResourceDialog(type, id = "") {
  activeResourceType = type;
  const list = type === "brands" ? adminBrands : adminCategories;
  const resource = id ? byId(list, id) : null;
  const form = document.getElementById("resourceForm");
  form.reset();
  document.querySelector('#resourceForm [name="slug"]').dataset.manual = id ? "true" : "false";
  form.elements.id.value = resource?.id || "";
  form.elements.name.value = resource?.name || "";
  form.elements.slug.value = resource?.slug || "";
  form.elements.description.value = resource?.description || "";
  form.elements.country.value = resource?.country || "";
  form.elements.is_active.checked = resource ? resource.is_active : true;
  form.elements.image.value = "";
  document.getElementById("resourceTitle").textContent = `${resource ? "Edit" : "Add"} ${type === "brands" ? "brand" : "category"}`;
  document.getElementById("resourceKicker").textContent = type === "brands" ? "THE NAMES WE LOVE" : "ORGANISE THE EDIT";
  document.getElementById("brandFields").hidden = type !== "brands";
  document.getElementById("resourceSlugLabel").hidden = type === "brands";
  document.getElementById("resourceImageLabel").hidden = false;
  const imageURL = type === "brands" ? resource?.logo_url : resource?.image_url;
  document.getElementById("resourceImagePreview").innerHTML = imageURL ? `<img src="${html(imageURL)}" alt="Current image">` : "";
  document.getElementById("resourceDialog").showModal();
}

async function saveResource(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const values = new FormData(form);
  const list = activeResourceType === "brands" ? adminBrands : adminCategories;
  const existing = values.get("id") ? byId(list, String(values.get("id"))) : null;
  const name = String(values.get("name")).trim();
  const slug = slugify(String(values.get("slug") || name));
  if (!name || (activeResourceType === "categories" && !slug)) {
    alertAdmin("A name and valid URL slug are required for categories.");
    return;
  }
  button.disabled = true;
  let uploadedURL = null;
  try {
    const file = form.elements.image.files[0];
    if (file) uploadedURL = await uploadImage(file, activeResourceType);
    const data = {
      name,
      description: String(values.get("description") || "").trim(),
      is_active: form.elements.is_active.checked
    };
    if (activeResourceType === "brands") {
      data.country = String(values.get("country") || "").trim();
      if (uploadedURL) data.logo_url = uploadedURL;
    } else {
      data.slug = slug;
      if (uploadedURL) data.image_url = uploadedURL;
    }
    const result = existing
      ? await adminClient.from(activeResourceType).update(data).eq("id", existing.id).select().single()
      : await adminClient.from(activeResourceType).insert(data).select().single();
    await assertSuccess(result, `${existing ? "Updating" : "Creating"} ${activeResourceType}`);
    const oldImage = activeResourceType === "brands" ? existing?.logo_url : existing?.image_url;
    if (uploadedURL && oldImage) await removeUploadedImages([oldImage]);
    document.getElementById("resourceDialog").close();
    toast(`${activeResourceType === "brands" ? "Brand" : "Category"} saved.`);
    await refreshManagement();
    if (activeResourceType === "categories") renderResourceTables();
    else renderResourceTables();
  } catch (error) {
    if (uploadedURL) await removeUploadedImages([uploadedURL]);
    console.error(`Could not save ${activeResourceType}.`, error);
    alertAdmin(`${activeResourceType === "brands" ? "Brand" : "Category"} could not be saved: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

async function deleteResource(type, id) {
  const resource = byId(type === "brands" ? adminBrands : adminCategories, id);
  if (!resource || !window.confirm(`Delete "${resource.name}"? Categories or brands that still have products assigned cannot be deleted.`)) return;
  const { error } = await adminClient.from(type).delete().eq("id", id);
  if (error) {
    console.error(`${type} deletion failed.`, error);
    alertAdmin(`This ${type === "brands" ? "brand" : "category"} could not be deleted: ${error.message}`);
    return;
  }
  const oldImage = type === "brands" ? resource.logo_url : resource.image_url;
  if (oldImage) await removeUploadedImages([oldImage]);
  toast(`${type === "brands" ? "Brand" : "Category"} deleted.`);
  await refreshManagement();
  renderResourceTables();
}

function renderInventory() {
  const query = document.getElementById("inventorySearch").value.trim().toLowerCase();
  const availability = document.getElementById("inventoryAvailability").value;
  const filtered = adminProducts.filter(product => {
    const matchesText = !query || `${product.name} ${product.sku}`.toLowerCase().includes(query);
    const matchesStock = availability === "low" ? product.stock_quantity > 0 && product.stock_quantity <= lowStockThreshold
      : availability === "out" ? product.stock_quantity === 0 : true;
    return matchesText && matchesStock;
  });
  document.getElementById("inventoryTable").innerHTML = filtered.length ? filtered.map(product => `<tr><td><strong>${html(product.name)}</strong></td><td>${html(product.sku)}</td><td><span class="status-pill ${product.stock_quantity === 0 ? "out" : product.stock_quantity <= lowStockThreshold ? "low" : "active"}">${product.stock_quantity}</span></td><td><div class="inline-stock"><input type="number" min="0" step="1" value="${product.stock_quantity}" aria-label="New stock for ${html(product.name)}" data-stock-value="${html(product.id)}"><input type="text" maxlength="120" placeholder="Reason" aria-label="Stock change reason" data-stock-reason="${html(product.id)}"></div></td><td><button class="table-action" data-save-stock="${html(product.id)}">SAVE STOCK</button></td></tr>`).join("") : rowMessage(5, "No products match this inventory view.");
  document.querySelectorAll("[data-save-stock]").forEach(button => button.addEventListener("click", () => updateStock(button.dataset.saveStock)));
}

async function loadInventory() {
  try {
    await loadAdminProducts();
    renderInventory();
    const { data, error } = await adminClient.from("inventory_movements")
      .select("id,product_id,quantity_delta,reason,created_at,products(name)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    document.getElementById("movementTable").innerHTML = data.length ? data.map(movement => {
      const product = Array.isArray(movement.products) ? movement.products[0] : movement.products;
      return `<tr><td>${html(product?.name || "Deleted product")}</td><td>${movement.quantity_delta > 0 ? "+" : ""}${movement.quantity_delta}</td><td>${html(movement.reason)}</td><td>${new Date(movement.created_at).toLocaleString()}</td></tr>`;
    }).join("") : rowMessage(4, "Stock adjustments will be recorded here.");
  } catch (error) {
    console.error("Inventory could not be loaded.", error);
    alertAdmin(`Inventory could not be loaded: ${error.message}`);
  }
}

async function updateStock(id) {
  const input = document.querySelector(`[data-stock-value="${CSS.escape(id)}"]`);
  const reasonInput = document.querySelector(`[data-stock-reason="${CSS.escape(id)}"]`);
  const quantity = Number(input.value);
  const reason = reasonInput.value.trim();
  if (!Number.isInteger(quantity) || quantity < 0 || !reason || reason.length > 120) {
    alertAdmin("Stock must be a non-negative whole number; include a reason of up to 120 characters.");
    return;
  }
  const { error } = await adminClient.rpc("adjust_product_stock", {
    p_product_id: id,
    p_quantity: quantity,
    p_reason: reason
  });
  if (error) {
    console.error("Stock update failed.", error);
    alertAdmin(`Stock could not be updated: ${error.message}`);
    return;
  }
  toast(`Stock updated${reasonInput.value.trim() ? `: ${reasonInput.value.trim()}` : ""}.`);
  await loadInventory();
  await loadDashboard();
}

async function loadOrders() {
  try {
    const { data, error } = await adminClient.from("orders")
      .select("id,order_number,customer_name,phone,email,delivery_address,district,subtotal,delivery_fee,total,payment_method,payment_status,order_status,notes,created_at,order_items(id,product_name_snapshot,unit_price,quantity,line_total)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const query = document.getElementById("orderSearch").value.trim().toLowerCase();
    const status = document.getElementById("orderStatusFilter").value;
    const filtered = data.filter(order => (!query || `${order.order_number} ${order.customer_name} ${order.phone}`.toLowerCase().includes(query)) && (!status || order.order_status === status));
    document.getElementById("ordersTable").innerHTML = filtered.length ? filtered.map(order => {
      const items = (order.order_items || []).map(item => `${html(item.product_name_snapshot)} × ${item.quantity}`).join("<br>");
      const cancelled = order.order_status === "cancelled";
      return `<tr><td><strong>${html(order.order_number)}</strong><small class="cell-subline">${new Date(order.created_at).toLocaleString()}</small></td><td>${html(order.customer_name)}<small class="cell-subline">${html(order.phone)}</small><small class="cell-subline">${html(order.district)}</small></td><td>${items || "—"}</td><td>${adminMoney(order.total)}</td><td><span class="status-pill ${html(order.payment_status)}">${html(order.payment_status)}</span><small class="cell-subline">${html(order.payment_method)}</small></td><td><span class="status-pill ${html(order.order_status)}">${html(order.order_status)}</span></td><td><select class="order-status-select" data-order-status="${html(order.id)}" data-order-current="${html(order.order_status)}" aria-label="New order status" ${cancelled ? "disabled" : ""}>${ORDER_STATUSES.map(value => `<option value="${value}" ${order.order_status === value ? "selected" : ""}>${value}</option>`).join("")}</select><button class="table-action" data-save-order="${html(order.id)}" ${cancelled ? "disabled" : ""}>${cancelled ? "CANCELLED" : "SAVE"}</button></td></tr>`;
    }).join("") : rowMessage(7, "No orders match this view.");
    document.querySelectorAll("[data-save-order]").forEach(button => button.addEventListener("click", () => updateOrderStatus(button.dataset.saveOrder)));
  } catch (error) {
    console.error("Orders could not be loaded.", error);
    alertAdmin(`Orders could not be loaded: ${error.message}`);
  }
}

async function updateOrderStatus(id) {
  const select = document.querySelector(`[data-order-status="${CSS.escape(id)}"]`);
  if (select.value === "cancelled"
      && !window.confirm("Cancel this order? Its reserved stock will be restored, and a cancelled order cannot be reopened.")) {
    select.value = select.dataset.orderCurrent;
    return;
  }
  const { error } = await adminClient.from("orders").update({ order_status: select.value }).eq("id", id);
  if (error) {
    console.error("Order status update failed.", error);
    alertAdmin(`Order status could not be updated: ${error.message}`);
    return;
  }
  toast("Order status updated. Payment remains unchanged.");
  await loadOrders();
  await loadDashboard();
}

async function loadSettings() {
  try {
    const { data, error } = await adminClient.from("store_settings").select("key,value");
    if (error) throw error;
    const settings = Object.fromEntries(data.map(row => [row.key, Number(row.value)]));
    document.getElementById("freeDeliveryThreshold").value = settings.free_delivery_threshold ?? 25000;
    document.getElementById("deliveryFee").value = settings.delivery_fee ?? 500;
    document.getElementById("lowStockThreshold").value = settings.low_stock_threshold ?? 5;
  } catch (error) {
    console.error("Store settings could not be loaded.", error);
    alertAdmin(`Store settings could not be loaded: ${error.message}`);
  }
}

async function saveSettings(event) {
  event.preventDefault();
  const values = [
    ["free_delivery_threshold", Number(document.getElementById("freeDeliveryThreshold").value)],
    ["delivery_fee", Number(document.getElementById("deliveryFee").value)],
    ["low_stock_threshold", Number(document.getElementById("lowStockThreshold").value)]
  ];
  if (values.some(([key, value]) => !Number.isFinite(value) || value < 0 || (key === "low_stock_threshold" && !Number.isInteger(value)))) {
    alertAdmin("Enter non-negative values; the low-stock threshold must be a whole number.");
    return;
  }
  for (const [key, value] of values) {
    const { data, error } = await adminClient.from("store_settings").update({ value }).eq("key", key).select("key").maybeSingle();
    if (error || !data) {
      console.error(`Saving ${key} failed.`, error);
      alertAdmin(`Settings could not be fully saved${error?.message ? `: ${error.message}` : "."}`);
      return;
    }
  }
  lowStockThreshold = values.find(([key]) => key === "low_stock_threshold")[1];
  toast("Store settings saved.");
  await loadDashboard();
}

async function applyBulkDiscount() {
  const percentage = Number(document.getElementById("bulkDiscount").value);
  const selectedIds = [...document.querySelectorAll("#productsTable [data-product-check]:checked")].map(input => input.value);
  if (!Number.isInteger(percentage) || percentage < 0 || percentage > 90 || !selectedIds.length) {
    alertAdmin("Select products and enter a whole-number discount between 0 and 90.");
    return;
  }
  const button = document.getElementById("applyBulkDiscount");
  button.disabled = true;
  try {
    for (const id of selectedIds) {
      const product = byId(adminProducts, id);
      if (!product) continue;
      const sellingPrice = Math.round(Number(product.original_price) * (100 - percentage)) / 100;
      const { error } = await adminClient.from("products").update({ selling_price: sellingPrice }).eq("id", id);
      if (error) throw error;
    }
    toast(`Updated prices for ${selectedIds.length} products.`);
    await refreshManagement();
  } catch (error) {
    console.error("Bulk price update failed.", error);
    alertAdmin(`Some prices may not have been updated: ${error.message}`);
    await refreshManagement();
  } finally {
    button.disabled = false;
  }
}

function bindDashboardEvents() {
  document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));
  document.querySelectorAll("[data-add-product]").forEach(button => button.addEventListener("click", () => {
    showPage("products");
    openProductDialog();
  }));
  document.querySelectorAll("[data-go-page]").forEach(button => button.addEventListener("click", () => showPage(button.dataset.goPage)));
  document.querySelectorAll("[data-add-category]").forEach(button => button.addEventListener("click", () => openResourceDialog("categories")));
  document.querySelectorAll("[data-add-brand]").forEach(button => button.addEventListener("click", () => openResourceDialog("brands")));
  document.getElementById("logoutButton").addEventListener("click", async () => {
    const { error } = await adminClient.auth.signOut();
    if (error) {
      alertAdmin(`Sign out failed: ${error.message}`);
      return;
    }
    window.location.replace("login.html");
  });
  document.getElementById("adminMenuButton").addEventListener("click", () => document.getElementById("adminSidebar").classList.toggle("is-open"));
  document.querySelectorAll("[data-close-dialog]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
  document.getElementById("productForm").addEventListener("submit", saveProduct);
  document.getElementById("resourceForm").addEventListener("submit", saveResource);
  document.getElementById("settingsForm").addEventListener("submit", saveSettings);
  document.getElementById("productSearch").addEventListener("input", renderProductsTable);
  ["productCategoryFilter", "productBrandFilter", "productStockFilter", "productStatusFilter"].forEach(id => document.getElementById(id).addEventListener("change", renderProductsTable));
  document.getElementById("inventorySearch").addEventListener("input", renderInventory);
  document.getElementById("inventoryAvailability").addEventListener("change", renderInventory);
  document.getElementById("orderSearch").addEventListener("input", loadOrders);
  document.getElementById("orderStatusFilter").addEventListener("change", loadOrders);
  document.getElementById("applyBulkDiscount").addEventListener("click", applyBulkDiscount);
  document.getElementById("selectAllProducts").addEventListener("change", event => {
    document.querySelectorAll("#productsTable [data-product-check]").forEach(input => { input.checked = event.target.checked; });
    updateSelectedCount();
  });
  document.querySelector('#productForm [name="name"]').addEventListener("input", event => {
    const slug = document.querySelector('#productForm [name="slug"]');
    if (slug.dataset.manual !== "true") slug.value = slugify(event.target.value);
  });
  document.querySelector('#productForm [name="slug"]').addEventListener("input", event => {
    event.currentTarget.dataset.manual = "true";
  });
  document.querySelector('#resourceForm [name="name"]').addEventListener("input", event => {
    const slug = document.querySelector('#resourceForm [name="slug"]');
    if (slug.dataset.manual !== "true") slug.value = slugify(event.target.value);
  });
  document.querySelector('#resourceForm [name="slug"]').addEventListener("input", event => {
    event.currentTarget.dataset.manual = "true";
  });
  document.querySelector('#productForm [name="main_image"]').addEventListener("change", event => {
    const file = event.target.files[0];
    if (file) document.getElementById("mainImagePreview").innerHTML = `<img src="${URL.createObjectURL(file)}" alt="Selected image preview">`;
  });
  document.querySelector('#productForm [name="additional_images"]').addEventListener("change", event => {
    const previews = [...event.target.files].map(file => `<img src="${URL.createObjectURL(file)}" alt="Selected additional image">`).join("");
    document.getElementById("additionalImagePreview").insertAdjacentHTML("beforeend", previews);
  });
  document.querySelector('#resourceForm [name="image"]').addEventListener("change", event => {
    const file = event.target.files[0];
    if (file) document.getElementById("resourceImagePreview").innerHTML = `<img src="${URL.createObjectURL(file)}" alt="Selected image preview">`;
  });
}

async function startDashboard() {
  bindDashboardEvents();
  if (!await verifyAdministrator()) return;
  try {
    await loadReferences();
    showPage("dashboard");
  } catch (error) {
    console.error("The admin dashboard could not start.", error);
    alertAdmin(`Store data could not be loaded: ${error.message}`);
  }
  adminClient.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") window.location.replace("login.html");
  });
}

startDashboard();

// Update these store-specific settings before accepting live orders.
const STORE = {
  name: "Maison Belle",
  whatsapp: "", // International format, digits only; leave blank until confirmed.
  currency: "LKR",
  freeDeliveryThreshold: 25000,
  deliveryCharge: 500,
  instagram: "",
  facebook: "",
  email: ""
};

// Product details and LKR prices are illustrative demo content; verify stock and pricing before launch.
const products = [
  { id: 1, name: "Hydrating Facial Cleanser", brand: "CeraVe", category: "Skincare", price: 7200, originalPrice: 8900, desc: "A gentle everyday cleansing essential to leave skin feeling fresh and comfortable.", image: "https://images.unsplash.com/photo-1556229010-6c3f2c9ca5f8?auto=format&fit=crop&w=800&q=82", tag: "BESTSELLER", groups: ["trending", "best"] },
  { id: 2, name: "Niacinamide 10% + Zinc 1%", brand: "The Ordinary", category: "Skincare", price: 5200, originalPrice: 6200, desc: "A lightweight serum made for a considered, uncomplicated skincare routine.", image: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=82", tag: "THE SKIN EDIT", groups: ["trending", "new"] },
  { id: 3, name: "Hydro Boost Water Gel", brand: "Neutrogena", category: "Skincare", price: 6356, originalPrice: 0, desc: "A refreshing gel moisturiser for your daily skincare ritual.", image: "https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=82", tag: "DAILY CARE", groups: ["trending", "best"] },
  { id: 4, name: "Colour Riche Lipstick", brand: "L'Oréal Paris", category: "Makeup", price: 7310, originalPrice: 8450, desc: "A classic colour for a lovely finishing touch, day or evening.", image: "https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=82", tag: "BEAUTY FAVOURITE", groups: ["trending", "new"] },
  { id: 5, name: "Pure Colour Lipstick", brand: "Estée Lauder", category: "Makeup", price: 17010, originalPrice: 0, desc: "An elevated finishing touch for your beauty collection.", image: "https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=800&q=82", tag: "LUXE PICK", groups: ["best"] },
  { id: 6, name: "Daily Moisturising Cream", brand: "Aveeno", category: "Body Care", price: 8181, originalPrice: 9250, desc: "Comforting moisture for everyday body care.", image: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=82", tag: "EVERYDAY CARE", groups: ["trending", "best"] },
  { id: 7, name: "Biotin & Collagen Shampoo", brand: "Xpel", category: "Haircare", price: 2690, originalPrice: 0, desc: "A haircare staple to make wash day feel like a little ritual.", image: "https://images.unsplash.com/photo-1526947425960-945c6e72858f?auto=format&fit=crop&w=800&q=82", tag: "HAIRCARE", groups: ["new"] },
  { id: 8, name: "Hyaluronic Hair Mask", brand: "Xpel", category: "Haircare", price: 3490, originalPrice: 4290, desc: "A weekly treat to bring a little extra care to your hair routine.", image: "https://images.unsplash.com/photo-1526947425960-945c6e72858f?auto=format&fit=crop&w=800&q=82", tag: "WEEKLY RITUAL", groups: ["trending"] },
  { id: 9, name: "Soft Glam Blush", brand: "e.l.f.", category: "Makeup", price: 4900, originalPrice: 0, desc: "A soft sweep of colour for an effortless everyday look.", image: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=82", tag: "JUST LANDED", groups: ["new"] },
  { id: 10, name: "Daily SPF Face Cream", brand: "Nivea", category: "Skincare", price: 4250, originalPrice: 4990, desc: "An easy-to-reach-for addition to your morning routine.", image: "https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=82", tag: "NEW ARRIVAL", groups: ["new", "best"] },
  { id: 11, name: "Gentle Body Wash", brand: "Dove", category: "Body Care", price: 2950, originalPrice: 0, desc: "A comforting, everyday essential for your bath and body ritual.", image: "https://images.unsplash.com/photo-1556229010-6c3f2c9ca5f8?auto=format&fit=crop&w=800&q=82", tag: "BODY CARE", groups: ["best"] },
  { id: 12, name: "Beauty Blending Sponge", brand: "Real Techniques", category: "Accessories", price: 3850, originalPrice: 0, desc: "A useful little extra for blending and finishing your makeup.", image: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=82", tag: "BEAUTY TOOL", groups: ["new"] }
];

const STORAGE = { cart: "maison-belle-cart", wishlist: "maison-belle-wishlist" };
const money = amount => new Intl.NumberFormat("en-LK", { style: "currency", currency: STORE.currency, maximumFractionDigits: 0 }).format(amount);
const byId = id => products.find(product => product.id === Number(id));
const readStoredArray = key => {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn(`Could not read ${key} from local storage.`, error);
    return [];
  }
};
let cart = readStoredArray(STORAGE.cart)
  .filter(item => byId(item.id) && Number.isInteger(item.qty) && item.qty > 0)
  .map(item => ({ id: Number(item.id), qty: item.qty }));
let wishlist = readStoredArray(STORAGE.wishlist).filter(id => byId(id)).map(Number);
let activeCategory = "All";
let activeBrand = "All";
let searchTerm = "";
let toastTimer;

function saveState() {
  localStorage.setItem(STORAGE.cart, JSON.stringify(cart));
  localStorage.setItem(STORAGE.wishlist, JSON.stringify(wishlist));
}

function discountPercent(product) {
  return product.originalPrice > product.price
    ? Math.round((1 - product.price / product.originalPrice) * 100)
    : 0;
}

function productCard(product) {
  const discount = discountPercent(product);
  const saved = wishlist.includes(product.id);
  return `<article class="product-card">
    <div class="product-photo">
      <img src="${product.image}" alt="${product.brand} ${product.name}" loading="lazy" decoding="async">
      <span class="product-tag">${product.tag}</span>
      ${discount ? `<span class="discount-tag">-${discount}%</span>` : ""}
      <div class="product-actions">
        <button class="heart-button${saved ? " is-saved" : ""}" type="button" data-wishlist="${product.id}" aria-label="${saved ? "Remove from" : "Add to"} wishlist" aria-pressed="${saved}">${saved ? "♥" : "♡"}</button>
        <button class="details-button" type="button" data-details="${product.id}" aria-label="View ${product.name} details">VIEW</button>
      </div>
    </div>
    <div class="product-info">
      <span class="product-brand">${product.brand} · ${product.category}</span>
      <h3>${product.name}</h3>
      <div class="product-price-row"><span class="price-now">${money(product.price)}</span>${product.originalPrice > product.price ? `<span class="price-was">${money(product.originalPrice)}</span>` : ""}</div>
      <button class="add-button" type="button" data-add="${product.id}">ADD TO BAG +</button>
    </div>
  </article>`;
}

function renderProductList(element, list) {
  element.innerHTML = list.length
    ? list.map(productCard).join("")
    : '<p class="empty-results">No products match just now. Try another category or search.</p>';
}

function renderCatalogue() {
  const brandFilter = document.getElementById("brandFilter");
  const sortBy = document.getElementById("sortFilter").value;
  const filtered = products.filter(product => {
    const matchesCategory = activeCategory === "All" || product.category === activeCategory;
    const matchesBrand = activeBrand === "All" || product.brand === activeBrand;
    const searchable = `${product.name} ${product.brand} ${product.category} ${product.desc}`.toLowerCase();
    return matchesCategory && matchesBrand && searchable.includes(searchTerm.toLowerCase());
  });
  if (sortBy === "price-low") filtered.sort((a, b) => a.price - b.price);
  if (sortBy === "price-high") filtered.sort((a, b) => b.price - a.price);
  if (sortBy === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
  renderProductList(document.getElementById("productGrid"), filtered);
  document.getElementById("resultsCount").textContent = `${filtered.length} ${filtered.length === 1 ? "product" : "products"}${searchTerm ? ` for “${searchTerm}”` : ""}`;
  document.querySelectorAll(".filter-chip").forEach(button => button.classList.toggle("is-active", button.dataset.filter === activeCategory));
  document.querySelectorAll("#productGrid [data-add]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.add)));
  document.querySelectorAll("#productGrid [data-wishlist]").forEach(button => button.addEventListener("click", () => toggleWishlist(button.dataset.wishlist)));
  document.querySelectorAll("#productGrid [data-details]").forEach(button => button.addEventListener("click", () => showProductDetails(button.dataset.details)));
}

function renderCarousels() {
  [
    ["trendingTrack", "trending"],
    ["newTrack", "new"],
    ["bestTrack", "best"]
  ].forEach(([elementId, group]) => {
    const list = products.filter(product => product.groups.includes(group));
    const element = document.getElementById(elementId);
    renderProductList(element, list);
    element.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.add)));
    element.querySelectorAll("[data-wishlist]").forEach(button => button.addEventListener("click", () => toggleWishlist(button.dataset.wishlist)));
    element.querySelectorAll("[data-details]").forEach(button => button.addEventListener("click", () => showProductDetails(button.dataset.details)));
  });
}

function renderBrandOptions() {
  const select = document.getElementById("brandFilter");
  [...new Set(products.map(product => product.brand))].sort().forEach(brand => {
    const option = document.createElement("option");
    option.value = brand;
    option.textContent = brand;
    select.append(option);
  });
}

function subtotal() {
  return cart.reduce((total, item) => total + byId(item.id).price * item.qty, 0);
}

function delivery() {
  return subtotal() === 0 || subtotal() >= STORE.freeDeliveryThreshold ? 0 : STORE.deliveryCharge;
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
    const product = byId(item.id);
    return `<article class="cart-line">
      <img src="${product.image}" alt="" loading="lazy">
      <div><span class="cart-product-brand">${product.brand}</span><p class="cart-product-name">${product.name}</p>
        <span class="cart-line-price">${money(product.price * item.qty)}</span>
        <div class="quantity-control" aria-label="Quantity for ${product.name}"><button type="button" data-quantity="${product.id}" data-change="-1" aria-label="Decrease quantity">−</button><span>${item.qty}</span><button type="button" data-quantity="${product.id}" data-change="1" aria-label="Increase quantity">+</button></div>
      </div><button class="remove-item" type="button" data-remove="${product.id}" aria-label="Remove ${product.name}">×</button>
    </article>`;
  }).join("");
  box.querySelectorAll("[data-quantity]").forEach(button => button.addEventListener("click", () => changeQuantity(button.dataset.quantity, Number(button.dataset.change))));
  box.querySelectorAll("[data-remove]").forEach(button => button.addEventListener("click", () => removeFromCart(button.dataset.remove)));
  saveState();
}

function addToCart(id) {
  const product = byId(id);
  if (!product) return;
  const item = cart.find(entry => entry.id === product.id);
  if (item) item.qty += 1;
  else cart.push({ id: product.id, qty: 1 });
  renderCart();
  showToast(`${product.name} added to your bag.`);
  openCart();
}

function changeQuantity(id, amount) {
  const item = cart.find(entry => entry.id === Number(id));
  if (!item) return;
  item.qty += amount;
  if (item.qty <= 0) cart = cart.filter(entry => entry.id !== Number(id));
  renderCart();
}

function removeFromCart(id) {
  cart = cart.filter(item => item.id !== Number(id));
  renderCart();
  showToast("Item removed from your bag.");
}

function toggleWishlist(id) {
  const product = byId(id);
  if (!product) return;
  wishlist = wishlist.includes(product.id)
    ? wishlist.filter(savedId => savedId !== product.id)
    : [...wishlist, product.id];
  saveState();
  document.getElementById("wishlistCount").textContent = wishlist.length;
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
  renderCatalogueWithWishlist();
  document.getElementById("shop").scrollIntoView({ behavior: "smooth" });
}

function renderCatalogueWithWishlist() {
  const chosen = products.filter(product => wishlist.includes(product.id));
  const grid = document.getElementById("productGrid");
  renderProductList(grid, chosen);
  document.getElementById("resultsCount").textContent = `${chosen.length} saved ${chosen.length === 1 ? "favourite" : "favourites"}`;
  grid.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.add)));
  grid.querySelectorAll("[data-wishlist]").forEach(button => button.addEventListener("click", () => toggleWishlist(button.dataset.wishlist)));
  grid.querySelectorAll("[data-details]").forEach(button => button.addEventListener("click", () => showProductDetails(button.dataset.details)));
}

function showProductDetails(id) {
  const product = byId(id);
  if (!product) return;
  const discount = discountPercent(product);
  document.getElementById("productDetail").innerHTML = `<div class="product-detail-layout"><img src="${product.image}" alt="${product.brand} ${product.name}"><div><p class="eyebrow">${product.brand} · ${product.category}</p><h2 id="modalName">${product.name}</h2><div class="product-price-row"><strong>${money(product.price)}</strong>${product.originalPrice > product.price ? `<span class="price-was">${money(product.originalPrice)}</span><span class="discount-tag">-${discount}%</span>` : ""}</div><p>${product.desc}</p><p>Product information and availability are illustrative; please confirm details before ordering.</p><button class="button button-dark" type="button" data-modal-add="${product.id}">ADD TO BAG <span>+</span></button></div></div>`;
  document.getElementById("productModal").classList.add("is-open");
  document.getElementById("productModal").setAttribute("aria-hidden", "false");
  document.getElementById("overlay").classList.add("is-visible");
  document.body.classList.add("no-scroll");
  document.querySelector("#productDetail [data-modal-add]").addEventListener("click", () => {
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
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2400);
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

function bindWhatsAppLinks() {
  const url = STORE.whatsapp ? `https://wa.me/${STORE.whatsapp}` : "#";
  ["footerWhatsApp", "floatingWhatsApp"].forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.href = url;
      if (!STORE.whatsapp) element.setAttribute("aria-label", "WhatsApp contact number not configured yet");
    }
  });
  const emailLink = document.getElementById("footerEmail");
  if (STORE.email) emailLink.href = `mailto:${STORE.email}`;
  document.querySelectorAll("[data-social]").forEach(link => {
    const url = STORE[link.dataset.social];
    if (url) {
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  });
  document.querySelectorAll("[data-contact-link]").forEach(link => {
    if (STORE.email) link.href = `mailto:${STORE.email}`;
    else if (STORE.whatsapp) link.href = `https://wa.me/${STORE.whatsapp}`;
  });
}

function checkout(event) {
  event.preventDefault();
  if (!cart.length) {
    showToast("Your bag is empty. Add a product first.");
    return;
  }
  if (!STORE.whatsapp) {
    showToast("WhatsApp ordering is ready once the store number is configured.");
    return;
  }
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const details = new FormData(form);
  const lines = cart.map(item => {
    const product = byId(item.id);
    return `• ${product.brand} — ${product.name}\n  ${item.qty} × ${money(product.price)} = ${money(product.price * item.qty)}`;
  });
  const amount = subtotal();
  const shipping = delivery();
  const message = [
    `Hello ${STORE.name}, I would like to place an order.`,
    "",
    `Name: ${details.get("name")}`,
    `Phone: ${details.get("phone")}`,
    `Delivery address: ${details.get("address")}`,
    `District: ${details.get("district")}`,
    `Order notes: ${details.get("notes") || "None"}`,
    "",
    "ORDER",
    ...lines,
    "",
    `Subtotal: ${money(amount)}`,
    `Delivery: ${shipping ? money(shipping) : "Complimentary"}`,
    `Grand total: ${money(amount + shipping)}`
  ].join("\n");
  window.open(`https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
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

document.querySelectorAll("[data-free-delivery-threshold]").forEach(element => element.textContent = money(STORE.freeDeliveryThreshold));
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("wishlistCount").textContent = wishlist.length;
renderBrandOptions();
renderCatalogue();
renderCarousels();
renderCart();
bindWhatsAppLinks();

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

document.querySelectorAll(".filter-chip").forEach(button => button.addEventListener("click", () => setCategory(button.dataset.filter, false)));
document.getElementById("brandFilter").addEventListener("change", event => {
  activeBrand = event.target.value;
  renderCatalogue();
});
document.getElementById("sortFilter").addEventListener("change", renderCatalogue);
document.querySelectorAll("[data-category-link]").forEach(link => link.addEventListener("click", () => setCategory(link.dataset.categoryLink)));
document.querySelectorAll("[data-brand-link]").forEach(link => link.addEventListener("click", () => {
  activeBrand = link.dataset.brandLink;
  activeCategory = "All";
  document.getElementById("brandFilter").value = activeBrand;
  renderCatalogue();
}));
document.querySelectorAll("[data-hero-category]").forEach(link => link.addEventListener("click", () => setCategory(link.dataset.heroCategory)));

document.querySelectorAll("[data-scroll]").forEach(button => button.addEventListener("click", () => {
  const track = document.getElementById(button.dataset.scroll);
  const direction = button.classList.contains("carousel-prev") ? -1 : 1;
  track.scrollBy({ left: direction * track.clientWidth * .78, behavior: "smooth" });
}));
document.getElementById("slidePrev").addEventListener("click", () => { setSlide(currentSlide - 1); restartSlider(); });
document.getElementById("slideNext").addEventListener("click", () => { setSlide(currentSlide + 1); restartSlider(); });
document.querySelectorAll(".slider-dot").forEach(button => button.addEventListener("click", () => { setSlide(Number(button.dataset.slideTo)); restartSlider(); }));
restartSlider();

const searchPanel = document.getElementById("searchPanel");
document.getElementById("searchOpen").addEventListener("click", () => {
  searchPanel.hidden = false;
  document.getElementById("searchInput").focus();
});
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
document.querySelectorAll("[data-social]").forEach(link => link.addEventListener("click", event => {
  if (!STORE[link.dataset.social]) {
    event.preventDefault();
    showToast(`Add your official ${link.dataset.social} URL in script.js before launch.`);
  }
}));
document.querySelectorAll("[data-contact-link]").forEach(link => link.addEventListener("click", event => {
  if (!STORE.email && !STORE.whatsapp) {
    event.preventDefault();
    showToast("Add your official contact details before launch.");
  }
}));
document.getElementById("footerEmail").addEventListener("click", event => {
  if (!STORE.email) {
    event.preventDefault();
    showToast("Add your official email address in script.js before launch.");
  }
});
document.querySelectorAll("[data-policy-link]").forEach(link => link.addEventListener("click", () => {
  document.getElementById("faqPolicies").open = true;
}));
document.getElementById("footerWhatsApp").addEventListener("click", event => {
  if (!STORE.whatsapp) {
    event.preventDefault();
    showToast("Add the official WhatsApp number in script.js before launch.");
  }
});
document.getElementById("floatingWhatsApp").addEventListener("click", event => {
  if (!STORE.whatsapp) {
    event.preventDefault();
    showToast("Add the official WhatsApp number in script.js before launch.");
  }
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

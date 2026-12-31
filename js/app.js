(() => {
  "use strict";

  const products = window.DIONNE_PRODUCTS;
  const rateUrl = "https://ve.dolarapi.com/v1/dolares/oficial";
  const state = {
    category: "Todos",
    brand: "Todas",
    color: "Todos",
    search: "",
    sort: "featured",
    cart: [],
    selectedColors: new Map()
  };
  const grid = document.getElementById("product-grid");
  const emptyState = document.getElementById("empty-state");
  const resultsCount = document.getElementById("results-count");
  const cartDrawer = document.getElementById("cart-drawer");
  const overlay = document.getElementById("overlay");
  const productDialog = document.getElementById("product-dialog");
  const checkoutDialog = document.getElementById("checkout-dialog");
  const exchangeRateStatus = document.getElementById("exchange-rate-status");
  const imageZoomDialog = document.getElementById("image-zoom-dialog");
  const zoomImage = document.getElementById("image-zoom-target");
  const toast = document.getElementById("toast");
  let rate = null;
  let zoomScale = 1;
  let toastTimer;
  const heroSlides = [
    {
      back: "assets/carteras/model-tan.jpg",
      backAlt: "Cartera marrón en una composición editorial, imagen referencial",
      front: "assets/carteras/model-green.jpg",
      frontAlt: "Cartera verde en una composición editorial, imagen referencial",
      eyebrow: "COLOR CON CARÁCTER",
      title: "Un acento inesperado.",
      description: "Una cartera especial puede cambiar todo el look. Encuentra la tuya en la colección."
    },
    {
      back: "assets/carteras/model-green.jpg",
      backAlt: "Cartera verde en una composición editorial, imagen referencial",
      front: "assets/carteras/model-tan.jpg",
      frontAlt: "Cartera marrón en una composición editorial, imagen referencial",
      eyebrow: "TONOS QUE PERDURAN",
      title: "Elegancia a tu manera.",
      description: "De los tonos tierra al color protagonista, descubre piezas para expresar tu estilo."
    }
  ];
  let heroSlideIndex = 0;

  const colors = {
    Negro: "#292725",
    Beige: "#c6aa87",
    Vino: "#780000",
    Marrón: "#73513d",
    Rosa: "#d49a9d",
    "Rosa pastel": "#dfb5b7",
    Fucsia: "#c52c76",
    Crema: "#f3e7cf",
    Rojo: "#c1121f",
    Dorado: "#c8a55d",
    Perla: "#e5ded2",
    Blanco: "#fffdf8",
    Lila: "#a997bb",
    Nude: "#cbb39d",
    Champán: "#d6c5a0",
    Plateado: "#b9b8ba"
  };
  const backgrounds = ["#eee3d7", "#e7dcd0", "#e9e0d5", "#e6ddd2", "#eee1d4", "#e9e0d7", "#e8d9d4", "#e4dcd8", "#e8e1d5", "#eee0dc", "#e6d9d5", "#e6dfdc"];
  const money = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const bsMoney = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function formatUsd(amount) {
    return `$${money.format(amount)}`;
  }

  function formatBs(amount) {
    return Number.isFinite(rate) ? `Bs. ${bsMoney.format(amount * rate)}` : "No disponible";
  }

  function colorValue(name, fallback) {
    return colors[name] || fallback || "#8a5947";
  }

  function renderExchangeRate() {
    if (Number.isFinite(rate)) {
      const updated = exchangeRateStatus.dataset.updatedAt
        ? new Intl.DateTimeFormat("es-VE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(exchangeRateStatus.dataset.updatedAt))
        : "actualizada";
      exchangeRateStatus.textContent = `Dólar BCV: Bs. ${bsMoney.format(rate)} · ${updated}`;
      exchangeRateStatus.title = "Consultar nuevamente la tasa oficial BCV";
    } else {
      exchangeRateStatus.textContent = "BCV: tasa no disponible · reintentar";
      exchangeRateStatus.title = "No se pudo consultar la tasa oficial. Pulsa para reintentar.";
    }
  }

  async function loadExchangeRate() {
    exchangeRateStatus.textContent = "Dólar BCV: consultando…";
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(rateUrl, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error(`Consulta de tasa fallida (${response.status})`);
      const result = await response.json();
      const updatedAt = new Date(result.fechaActualizacion);
      if (result.fuente !== "oficial" || !Number.isFinite(result.promedio) || result.promedio <= 0 || !Number.isFinite(updatedAt.getTime())) {
        throw new Error("La respuesta no contiene una tasa oficial válida.");
      }
      rate = result.promedio;
      exchangeRateStatus.dataset.updatedAt = updatedAt.toISOString();
    } catch (error) {
      rate = null;
      delete exchangeRateStatus.dataset.updatedAt;
      console.error("No se pudo consultar la tasa oficial BCV.", error);
    } finally {
      window.clearTimeout(timeout);
      renderExchangeRate();
      renderProducts();
      renderCart();
      if (checkoutDialog.open) updateCheckoutTotal();
    }
  }

  function getSelectedColor(product) {
    return state.selectedColors.get(product.id) || product.colors[0];
  }

  function sortedProducts() {
    let visible = products.filter((product) => {
      const selectedColor = getSelectedColor(product);
      const matchesCategory = state.category === "Todos" || product.category === state.category;
      const matchesBrand = state.brand === "Todas" || product.brand === state.brand;
      const matchesColor = state.color === "Todos" || product.colors.includes(state.color);
      const searchText = `${product.name} ${product.brand} ${product.category} ${product.colors.join(" ")}`.toLocaleLowerCase("es");
      const matchesSearch = !state.search || searchText.includes(state.search);
      return matchesCategory && matchesBrand && matchesColor && matchesSearch;
    });

    if (state.sort === "low") visible = visible.sort((a, b) => a.price - b.price);
    if (state.sort === "high") visible = visible.sort((a, b) => b.price - a.price);
    if (state.sort === "featured") visible = visible.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || a.id.localeCompare(b.id));
    return visible;
  }

  function renderProducts() {
    const visible = sortedProducts();
    resultsCount.textContent = `${visible.length} ${visible.length === 1 ? "pieza" : "piezas"}`;
    emptyState.hidden = visible.length > 0;
    grid.innerHTML = visible.map((product) => {
      const color = getSelectedColor(product);
      const visualBg = backgrounds[products.indexOf(product) % backgrounds.length];
      return `<article class="product-card" data-product-id="${product.id}">
        <div class="product-visual" style="--visual-bg:${visualBg}" data-open-product="${product.id}" tabindex="0" role="button" aria-label="Ver detalle de ${product.brand} ${product.name}">
          ${product.featured ? '<span class="product-badge">FAVORITO DIONNE</span>' : ""}
          <img src="${product.image}" alt="Foto referencial de una cartera" loading="lazy">
          <button type="button" class="quick-add" data-add-product="${product.id}">Añadir a mi selección +</button>
        </div>
        <div class="product-info">
          <p class="product-brand">${product.brand} · ${product.category}</p>
          <div class="product-name-row"><h3 class="product-name">${product.name}</h3><p class="product-price">${formatUsd(product.price)}</p></div>
          <p class="product-ves">${formatBs(product.price)}</p>
          <div class="product-swatches" aria-label="Colores disponibles">${product.colors.map((item, index) => `<button type="button" class="product-swatch${item === color ? " selected" : ""}" data-swatch-product="${product.id}" data-swatch-color="${item}" style="--swatch:${colorValue(item)}" aria-label="Elegir color ${item}" title="${item}"></button>`).join("")}</div>
        </div>
      </article>`;
    }).join("");
  }

  function renderHeroSlide() {
    const slide = heroSlides[heroSlideIndex];
    document.querySelector("[data-hero-back]").src = slide.back;
    document.querySelector("[data-hero-back]").alt = slide.backAlt;
    document.querySelector("[data-hero-front]").src = slide.front;
    document.querySelector("[data-hero-front]").alt = slide.frontAlt;
    document.getElementById("hero-feature-eyebrow").textContent = slide.eyebrow;
    document.getElementById("hero-feature-title").textContent = slide.title;
    document.getElementById("hero-feature-description").textContent = slide.description;
    document.getElementById("hero-number").textContent = `${String(heroSlideIndex + 1).padStart(2, "0")} / ${String(heroSlides.length).padStart(2, "0")}`;
    document.querySelectorAll("[data-hero-slide]").forEach((button, index) => {
      const active = index === heroSlideIndex;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function changeHeroSlide(index) {
    heroSlideIndex = (index + heroSlides.length) % heroSlides.length;
    renderHeroSlide();
  }

  function announce(message) {
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function addToCart(product, colorName) {
    const existing = state.cart.find((line) => line.id === product.id && line.color === colorName);
    if (existing) existing.quantity += 1;
    else state.cart.push({ id: product.id, color: colorName, quantity: 1 });
    renderCart();
    announce(`${product.name} (${colorName}) se añadió a tu carrito.`);
  }

  function renderCart() {
    const quantity = state.cart.reduce((sum, line) => sum + line.quantity, 0);
    const total = state.cart.reduce((sum, line) => {
      const product = products.find((item) => item.id === line.id);
      return sum + product.price * line.quantity;
    }, 0);
    document.getElementById("cart-count").textContent = quantity;
    document.getElementById("drawer-count").textContent = `(${quantity})`;
    document.getElementById("cart-subtotal-usd").textContent = formatUsd(total);
    document.getElementById("cart-subtotal-ves").textContent = formatBs(total);
    document.getElementById("cart-empty").hidden = quantity > 0;
    document.getElementById("cart-summary").hidden = quantity === 0;
    document.getElementById("cart-items").innerHTML = state.cart.map((line) => {
      const product = products.find((item) => item.id === line.id);
      return `<article class="cart-line">
        <div class="cart-thumb" style="--visual-bg:${backgrounds[products.indexOf(product) % backgrounds.length]}"><img src="${product.image}" alt="" loading="lazy"></div>
        <div class="cart-line-info"><small>${product.brand} · ${product.category}</small><h3>${product.name}</h3><p>Color: ${line.color}</p>
          <div class="quantity-control"><button type="button" data-quantity="-1" data-line="${line.id}|${line.color}" aria-label="Quitar una unidad">−</button><span>${line.quantity}</span><button type="button" data-quantity="1" data-line="${line.id}|${line.color}" aria-label="Agregar una unidad">+</button></div>
        </div>
        <div class="cart-line-end"><strong>${formatUsd(product.price * line.quantity)}</strong><small>${formatBs(product.price * line.quantity)}</small><button class="remove-item" type="button" data-remove-line="${line.id}|${line.color}">Quitar</button></div>
      </article>`;
    }).join("");
  }

  function setOverlay(open) {
    if (open) {
      overlay.hidden = false;
      requestAnimationFrame(() => overlay.classList.add("visible"));
      document.body.classList.add("locked");
    } else {
      overlay.classList.remove("visible");
      document.body.classList.remove("locked");
      window.setTimeout(() => {
        if (!overlay.classList.contains("visible")) overlay.hidden = true;
      }, 250);
    }
  }

  function openCart() {
    cartDrawer.classList.add("open");
    cartDrawer.setAttribute("aria-hidden", "false");
    setOverlay(true);
  }

  function closeCart() {
    cartDrawer.classList.remove("open");
    cartDrawer.setAttribute("aria-hidden", "true");
    setOverlay(false);
  }

  function openProduct(product) {
    const color = getSelectedColor(product);
    const visualBg = backgrounds[products.indexOf(product) % backgrounds.length];
    document.getElementById("product-dialog-content").innerHTML = `<div class="product-detail">
      <div class="detail-visual" style="--visual-bg:${visualBg}"><button type="button" class="zoom-image-button" data-open-zoom="${product.image}" aria-label="Ampliar foto referencial de ${product.name}"><img src="${product.image}" alt="Foto referencial de una cartera" loading="eager"><span>Ampliar foto ⤢</span></button></div>
      <div class="detail-copy">
        <p class="eyebrow">${product.brand} · ${product.category}</p>
        <h2>${product.name}</h2>
        <p class="detail-price">${formatUsd(product.price)}</p>
        <p class="detail-ves">${formatBs(product.price)} <span>· tasa oficial BCV del día</span></p>
        <p class="detail-reference">Foto y nombre de modelo referenciales; confirma marca, color y disponibilidad antes de comprar.</p>
        <p class="detail-description">Un diseño versátil y especial, elegido para acompañarte con estilo. Disponible en varios tonos para que encuentres el que más habla de ti.</p>
        <p class="detail-color-label">Color seleccionado: <strong id="detail-color-name">${color}</strong></p>
        <div class="detail-swatches">${product.colors.map((item) => `<button type="button" class="product-swatch${item === color ? " selected" : ""}" data-detail-color="${item}" style="--swatch:${colorValue(item)}" aria-label="Elegir ${item}" title="${item}"></button>`).join("")}</div>
        <button class="button button-dark button-wide" type="button" data-detail-add="${product.id}">Añadir al carrito <span>+</span></button>
      </div>
    </div>`;
    productDialog.showModal();
  }

  function updateCheckoutTotal() {
    const total = state.cart.reduce((sum, line) => sum + products.find((item) => item.id === line.id).price * line.quantity, 0);
    document.getElementById("checkout-total-usd").textContent = formatUsd(total);
    document.getElementById("checkout-total-ves").textContent = formatBs(total);
  }

  function openCheckout() {
    if (state.cart.length === 0) return;
    updateCheckoutTotal();
    document.getElementById("form-error").hidden = true;
    closeCart();
    checkoutDialog.showModal();
  }

  function setCategory(category) {
    state.category = category;
    document.querySelectorAll(".filter-tab").forEach((button) => button.classList.toggle("active", button.dataset.category === category));
    renderProducts();
  }

  document.getElementById("search-input").addEventListener("input", (event) => {
    state.search = event.target.value.trim().toLocaleLowerCase("es");
    renderProducts();
  });
  document.querySelectorAll("[data-hero-step]").forEach((button) => {
    button.addEventListener("click", () => changeHeroSlide(heroSlideIndex + Number(button.dataset.heroStep)));
  });
  document.querySelectorAll("[data-hero-slide]").forEach((button) => {
    button.addEventListener("click", () => changeHeroSlide(Number(button.dataset.heroSlide)));
  });
  let heroTouchStartX = null;
  document.querySelector(".hero-art").addEventListener("pointerdown", (event) => {
    heroTouchStartX = event.pointerType === "touch" ? event.clientX : null;
  });
  document.querySelector(".hero-art").addEventListener("pointerup", (event) => {
    if (heroTouchStartX === null) return;
    const distance = event.clientX - heroTouchStartX;
    heroTouchStartX = null;
    if (Math.abs(distance) > 50) changeHeroSlide(heroSlideIndex + (distance < 0 ? 1 : -1));
  });
  document.getElementById("brand-filter").addEventListener("change", (event) => {
    state.brand = event.target.value;
    renderProducts();
    renderHeroSlide();
  });
  document.getElementById("sort-select").addEventListener("change", (event) => {
    state.sort = event.target.value;
    renderProducts();
  });
  document.querySelectorAll(".filter-tab").forEach((button) => button.addEventListener("click", () => setCategory(button.dataset.category)));
  document.querySelectorAll("[data-brand-link], [data-brand-button]").forEach((button) => {
    button.addEventListener("click", () => {
      state.brand = button.dataset.brandLink || button.dataset.brandButton;
      document.getElementById("brand-filter").value = state.brand;
      renderProducts();
      document.getElementById("catalogo").scrollIntoView({ behavior: "smooth" });
    });
  });
  document.querySelectorAll("[data-color]").forEach((button) => {
    button.addEventListener("click", () => {
      state.color = button.dataset.color;
      document.querySelectorAll("[data-color]").forEach((chip) => chip.classList.toggle("selected", chip.dataset.color === state.color));
      renderProducts();
    });
  });
  grid.addEventListener("click", (event) => {
    const swatch = event.target.closest("[data-swatch-product]");
    if (swatch) {
      state.selectedColors.set(swatch.dataset.swatchProduct, swatch.dataset.swatchColor);
      renderProducts();
      return;
    }
    const addButton = event.target.closest("[data-add-product]");
    if (addButton) {
      const product = products.find((item) => item.id === addButton.dataset.addProduct);
      addToCart(product, getSelectedColor(product));
      return;
    }
    const visual = event.target.closest("[data-open-product]");
    if (visual) openProduct(products.find((item) => item.id === visual.dataset.openProduct));
  });
  grid.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-open-product]")) {
      event.preventDefault();
      openProduct(products.find((item) => item.id === event.target.dataset.openProduct));
    }
  });
  productDialog.addEventListener("click", (event) => {
    const closeButton = event.target.closest("[data-dialog-close]");
    if (closeButton) productDialog.close();
    const zoomButton = event.target.closest("[data-open-zoom]");
    if (zoomButton) {
      zoomImage.src = zoomButton.dataset.openZoom;
      zoomScale = 1;
      zoomImage.style.transform = "scale(1)";
      document.getElementById("zoom-level").textContent = "100%";
      imageZoomDialog.showModal();
      return;
    }
    const colorButton = event.target.closest("[data-detail-color]");
    if (colorButton) {
      const product = products.find((item) => item.id === productDialog.querySelector("[data-detail-add]").dataset.detailAdd);
      state.selectedColors.set(product.id, colorButton.dataset.detailColor);
      openProduct(product);
    }
    const addButton = event.target.closest("[data-detail-add]");
    if (addButton) {
      const product = products.find((item) => item.id === addButton.dataset.detailAdd);
      addToCart(product, getSelectedColor(product));
      productDialog.close();
      openCart();
    }
  });
  checkoutDialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-dialog-close]")) checkoutDialog.close();
  });
  imageZoomDialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-dialog-close]")) {
      imageZoomDialog.close();
      return;
    }
    if (event.target === zoomImage) {
      zoomScale = zoomScale >= 3 ? 1 : Math.min(3, zoomScale + 0.5);
    } else if (event.target.closest("#zoom-in")) {
      zoomScale = Math.min(3, zoomScale + 0.5);
    } else if (event.target.closest("#zoom-out")) {
      zoomScale = Math.max(1, zoomScale - 0.5);
    } else {
      return;
    }
    zoomImage.style.transform = `scale(${zoomScale})`;
    document.getElementById("zoom-level").textContent = `${Math.round(zoomScale * 100)}%`;
  });
  exchangeRateStatus.addEventListener("click", loadExchangeRate);
  document.getElementById("cart-trigger").addEventListener("click", openCart);
  document.getElementById("menu-trigger").addEventListener("click", (event) => {
    const nav = document.querySelector(".main-nav");
    const isOpen = nav.classList.toggle("open");
    event.currentTarget.setAttribute("aria-expanded", String(isOpen));
  });
  document.querySelector(".main-nav").addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      document.querySelector(".main-nav").classList.remove("open");
      document.getElementById("menu-trigger").setAttribute("aria-expanded", "false");
    }
  });
  overlay.addEventListener("click", closeCart);
  document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", closeCart));
  document.getElementById("cart-items").addEventListener("click", (event) => {
    const removeButton = event.target.closest("[data-remove-line]");
    if (removeButton) {
      const [id, color] = removeButton.dataset.removeLine.split("|");
      state.cart = state.cart.filter((line) => !(line.id === id && line.color === color));
      renderCart();
      return;
    }
    const quantityButton = event.target.closest("[data-quantity]");
    if (quantityButton) {
      const [id, color] = quantityButton.dataset.line.split("|");
      const line = state.cart.find((item) => item.id === id && item.color === color);
      line.quantity += Number(quantityButton.dataset.quantity);
      if (line.quantity < 1) state.cart = state.cart.filter((item) => item !== line);
      renderCart();
    }
  });
  document.getElementById("checkout-trigger").addEventListener("click", openCheckout);
  document.getElementById("checkout-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const whatsappNumber = window.DIONNE_WHATSAPP_NUMBER || "";
    const error = document.getElementById("form-error");
    if (!/^\d{10,15}$/.test(whatsappNumber)) {
      error.textContent = "Para habilitar el envío del pedido, configura el número de WhatsApp de la tienda (con código de país, solo números) en js/app.js.";
      error.hidden = false;
      return;
    }

    const data = new FormData(form);
    const lines = state.cart.map((line) => {
      const product = products.find((item) => item.id === line.id);
      return `• ${product.brand} ${product.name} — ${line.color} x${line.quantity}: ${formatUsd(product.price * line.quantity)}`;
    });
    const total = state.cart.reduce((sum, line) => sum + products.find((item) => item.id === line.id).price * line.quantity, 0);
    const message = [
      "Hola, Dionne. Quiero confirmar este pedido:",
      ...lines,
      `Total estimado: ${formatUsd(total)} / ${formatBs(total)}`,
      `Nombre: ${data.get("name")}`,
      `Teléfono: ${data.get("phone")}`,
      `Ciudad: ${data.get("city")}`,
      `Entrega: ${data.get("delivery")}`,
      `Dirección / referencia: ${data.get("address") || "Por coordinar"}`,
      `Pago: ${data.get("payment")}`
    ].join("\n");
    const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  });
  document.getElementById("current-year").textContent = new Date().getFullYear();

  renderProducts();
  renderCart();
  loadExchangeRate();
  window.setInterval(loadExchangeRate, 30 * 60 * 1000);
})();

// ================= CONFIGURACIÓN GENERAL =================
const CONFIG = {
  // [EDITAR ACÁ] Poné tu número con código de país sin "+" ni espacios (Argentina CABA: 54911...)
  whatsapp: "5491100000000",
  // [EDITAR ACÁ] Nombre de tu marca
  nombreMarca: "DENIM FEMME",
  // [EDITAR ACÁ] Cantidad mínima de jeans para habilitar envíos en CABA
  minimoJeans: 10,
  // [EDITAR ACÁ] PIN provisorio para probar el panel admin local
  pinAdmin: "1234",
  // [EDITAR ACÁ] Fecha fin de la cuenta regresiva (Año-Mes-DíaTHora:Minuto:Segundo)
  fechaFinPromo: "2026-12-15T23:59:59"
};

let productos = [];
let carrito = JSON.parse(localStorage.getItem("carrito_denim")) || [];
let filtroCategoria = "todos";
let filtroTalle = "todos";
let ordenActual = "destacados";
let textoBusqueda = "";

// ================= INICIO =================
document.addEventListener("DOMContentLoaded", async () => {
  configurarWhatsAppFlotante();
  iniciarCuentaRegresiva();
  iniciarSlider();
  configurarEventos();
  await cargarProductos();
  actualizarCarritoUI();
});

async function cargarProductos() {
  try {
    const res = await fetch("./data/productos.json");
    if (!res.ok) throw new Error("No se pudo leer productos.json");
    productos = await res.json();
    renderProductos();
  } catch (err) {
    document.getElementById("productGrid").innerHTML = `
      <p style="grid-column: 1/-1; padding: 20px; background: #fff; border-radius: 8px;">
        ⚠️ Para cargar <b>productos.json</b>, abrí este proyecto usando la extensión <b>Live Server</b> en Visual Studio Code.
      </p>`;
    console.error(err);
  }
}

// ================= RENDER DE CATÁLOGO =================
function renderProductos() {
  const grid = document.getElementById("productGrid");
  let lista = [...productos];

  if (filtroCategoria !== "todos") {
    lista = lista.filter(p => p.categoria === filtroCategoria);
  }
  if (filtroTalle !== "todos") {
    lista = lista.filter(p => (p.stock[filtroTalle] || 0) > 0);
  }
  if (textoBusqueda.trim() !== "") {
    const q = textoBusqueda.toLowerCase();
    lista = lista.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      p.descripcion.toLowerCase().includes(q) ||
      p.categoria.toLowerCase().includes(q)
    );
  }

  if (ordenActual === "menor") lista.sort((a, b) => a.precio - b.precio);
  if (ordenActual === "mayor") lista.sort((a, b) => b.precio - a.precio);

  if (lista.length === 0) {
    grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;padding:40px;">No se encontraron jeans con esos filtros.</p>`;
    return;
  }

  grid.innerHTML = lista.map(p => {
    const tallesHTML = Object.entries(p.stock).map(([talle, cant]) => {
      const sinStock = cant <= 0;
      return `<button class="size-chip ${sinStock ? 'out' : ''}" data-id="${p.id}" data-talle="${talle}" ${sinStock ? 'disabled' : ''}>${talle}</button>`;
    }).join("");

    const videoHTML = p.video
      ? `<span class="video-badge">🎬 Video</span>
         <video src="${p.video}" muted loop playsinline preload="none"></video>`
      : "";

    return `
      <article class="product-card" data-card-id="${p.id}">
        <div class="media-wrap" onclick="abrirModalProducto('${p.id}')">
          ${p.etiqueta ? `<span class="tag-pill">${p.etiqueta}</span>` : ""}
          <img src="${p.imagen}" alt="${p.nombre}" loading="lazy" />
          ${videoHTML}
        </div>
        <div class="card-body">
          <span class="card-cat">${p.categoria}</span>
          <h3 class="card-title">${p.nombre}</h3>
          <div class="card-price">${formatoPeso(p.precio)}</div>
          <div class="quick-sizes">${tallesHTML}</div>
          <div class="card-actions">
            <button class="btn-primary" onclick="agregarRapido('${p.id}')">+ Agregar</button>
            <button class="btn-secondary" style="margin-top:0" onclick="abrirModalProducto('${p.id}')">Ver más</button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  // Reproducir video al pasar el mouse (hover)
  grid.querySelectorAll(".media-wrap").forEach(wrap => {
    const vid = wrap.querySelector("video");
    if (!vid) return;
    wrap.addEventListener("mouseenter", () => vid.play().catch(() => {}));
    wrap.addEventListener("mouseleave", () => { vid.pause(); vid.currentTime = 0; });
  });

  // Selección rápida de talle en tarjeta
  grid.querySelectorAll(".size-chip:not(.out)").forEach(chip => {
    chip.addEventListener("click", (e) => {
      const card = e.target.closest(".product-card");
      card.querySelectorAll(".size-chip").forEach(c => c.classList.remove("selected"));
      e.target.classList.add("selected");
    });
  });
}

// ================= MODAL DE DETALLE =================
function abrirModalProducto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;

  const tallesOpts = Object.entries(p.stock)
    .filter(([, cant]) => cant > 0)
    .map(([talle, cant]) => `<option value="${talle}">Talle ${talle} (${cant} disp.)</option>`)
    .join("");

  const mediaExtra = p.video
    ? `<video src="${p.video}" controls autoplay muted loop style="margin-top:10px;"></video>`
    : "";

  document.getElementById("modalContent").innerHTML = `
    <div class="detail-grid">
      <div class="detail-media">
        <img src="${p.imagen}" alt="${p.nombre}" />
        ${mediaExtra}
      </div>
      <div>
        <span class="card-cat">${p.categoria}</span>
        <h2 style="margin:6px 0;">${p.nombre}</h2>
        <div class="card-price" style="margin-bottom:12px;">${formatoPeso(p.precio)}</div>
        <p style="margin-bottom:16px;color:#444;">${p.descripcion}</p>

        <label style="font-weight:700;font-size:0.85rem;">Elegí talle:</label>
        <select id="modalTalle" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:6px;border:1px solid #ccc;">
          ${tallesOpts}
        </select>

        <label style="font-weight:700;font-size:0.85rem;">Cantidad:</label>
        <input id="modalCant" type="number" value="1" min="1" max="50" style="width:100%;padding:10px;margin:6px 0 14px;border-radius:6px;border:1px solid #ccc;" />

        <button class="btn-primary full-width" onclick="agregarDesdeModal('${p.id}')">AGREGAR AL CARRITO</button>
        <button class="btn-secondary full-width" onclick="agregarCurva('${p.id}')">⚡ AGREGAR CURVA (1 de cada talle disponible)</button>
      </div>
    </div>
  `;

  document.getElementById("productModal").classList.remove("hidden");
}

function agregarRapido(id) {
  const card = document.querySelector(`[data-card-id="${id}"]`);
  const selected = card.querySelector(".size-chip.selected");
  if (!selected) {
    alert("Seleccioná un talle primero en la tarjeta.");
    return;
  }
  sumarAlCarrito(id, selected.dataset.talle, 1);
}

function agregarDesdeModal(id) {
  const talle = document.getElementById("modalTalle").value;
  const cant = parseInt(document.getElementById("modalCant").value, 10) || 1;
  sumarAlCarrito(id, talle, cant);
  document.getElementById("productModal").classList.add("hidden");
}

function agregarCurva(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  Object.entries(p.stock).forEach(([talle, cant]) => {
    if (cant > 0) sumarAlCarrito(id, talle, 1, false);
  });
  actualizarCarritoUI();
  document.getElementById("productModal").classList.add("hidden");
  abrirCarrito();
}

// ================= LÓGICA DEL CARRITO (MÍNIMO 10 JEANS + CABA) =================
function sumarAlCarrito(id, talle, cantidad, abrir = true) {
  const p = productos.find(x => x.id === id);
  if (!p) return;

  const stockDisp = p.stock[talle] || 0;
  const existente = carrito.find(item => item.id === id && item.talle === talle);
  const nuevaCant = (existente ? existente.cantidad : 0) + cantidad;

  if (nuevaCant > stockDisp) {
    alert(`Solo quedan ${stockDisp} unidades disponibles en talle ${talle}.`);
    return;
  }

  if (existente) {
    existente.cantidad = nuevaCant;
  } else {
    carrito.push({
      id: p.id,
      nombre: p.nombre,
      talle,
      precio: p.precio,
      imagen: p.imagen,
      cantidad
    });
  }

  guardarCarrito();
  actualizarCarritoUI();
  if (abrir) abrirCarrito();
}

function cambiarCantidad(index, delta) {
  const item = carrito[index];
  const prod = productos.find(p => p.id === item.id);
  const maxStock = prod ? (prod.stock[item.talle] || 99) : 99;

  item.cantidad += delta;
  if (item.cantidad <= 0) carrito.splice(index, 1);
  else if (item.cantidad > maxStock) {
    item.cantidad = maxStock;
    alert(`Stock máximo alcanzado (${maxStock}).`);
  }

  guardarCarrito();
  actualizarCarritoUI();
}

function actualizarCarritoUI() {
  const contenedor = document.getElementById("cartItems");
  const totalUnidades = carrito.reduce((acc, i) => acc + i.cantidad, 0);
  const subtotal = carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
  const costoEnvio = parseInt(document.getElementById("cabaZone").value, 10) || 0;
  const totalFinal = subtotal + (totalUnidades >= CONFIG.minimoJeans ? costoEnvio : 0);

  document.getElementById("cartCount").textContent = totalUnidades;
  document.getElementById("cartTotalNav").textContent = formatoPeso(subtotal);
  document.getElementById("cartSubtotal").textContent = formatoPeso(subtotal);
  document.getElementById("cartShipping").textContent = totalUnidades >= CONFIG.minimoJeans ? formatoPeso(costoEnvio) : "Bloqueado (<10)";
  document.getElementById("cartFinalTotal").textContent = formatoPeso(totalFinal);

  // Progreso hacia mínimo de 10 jeans
  const faltan = Math.max(CONFIG.minimoJeans - totalUnidades, 0);
  const pct = Math.min((totalUnidades / CONFIG.minimoJeans) * 100, 100);
  document.getElementById("minQtyBar").style.width = `${pct}%`;

  const checkoutBtn = document.getElementById("checkoutBtn");
  if (faltan > 0) {
    document.getElementById("minQtyText").innerHTML = `Llevás <strong>${totalUnidades}</strong> jeans. Te faltan <strong>${faltan}</strong> para el mínimo de envío en CABA.`;
    checkoutBtn.disabled = true;
  } else {
    document.getElementById("minQtyText").innerHTML = `✅ ¡Excelente! Alcanzaste el mínimo (${totalUnidades} jeans). Ya podés pedir envío en CABA.`;
    checkoutBtn.disabled = false;
  }

  if (carrito.length === 0) {
    contenedor.innerHTML = `<p style="color:#888;text-align:center;margin-top:30px;">Tu carrito está vacío.</p>`;
    return;
  }

  contenedor.innerHTML = carrito.map((item, idx) => `
    <div class="cart-item">
      <img src="${item.imagen}" alt="${item.nombre}" />
      <div class="cart-item-info">
        <strong>${item.nombre}</strong>
        <div>Talle: ${item.talle} • ${formatoPeso(item.precio)}</div>
        <div class="qty-controls">
          <button onclick="cambiarCantidad(${idx}, -1)">-</button>
          <span>${item.cantidad}</span>
          <button onclick="cambiarCantidad(${idx}, 1)">+</button>
        </div>
      </div>
    </div>
  `).join("");
}

function finalizarPorWhatsApp() {
  const selectZona = document.getElementById("cabaZone");
  const zonaTexto = selectZona.options[selectZona.selectedIndex].dataset.label;
  const costoEnvio = parseInt(selectZona.value, 10) || 0;
  const subtotal = carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
  const totalUnidades = carrito.reduce((acc, i) => acc + i.cantidad, 0);

  let msg = `Hola *${CONFIG.nombreMarca}*! Quiero confirmar mi pedido mayorista:\n\n`;
  carrito.forEach(i => {
    msg += `• ${i.cantidad}x ${i.nombre} (Talle ${i.talle}) - ${formatoPeso(i.precio * i.cantidad)}\n`;
  });
  msg += `\n📦 Total prendas: ${totalUnidades} jeans`;
  msg += `\n🚚 Zona CABA: ${zonaTexto} (${formatoPeso(costoEnvio)})`;
  msg += `\n💰 *TOTAL FINAL: ${formatoPeso(subtotal + costoEnvio)}*`;

  const url = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`;
  window.open(url, "_blank");
}

function guardarCarrito() {
  localStorage.setItem("carrito_denim", JSON.stringify(carrito));
}

function abrirCarrito() {
  document.getElementById("cartDrawer").classList.add("open");
  document.getElementById("cartOverlay").classList.remove("hidden");
}

function cerrarCarrito() {
  document.getElementById("cartDrawer").classList.remove("open");
  document.getElementById("cartOverlay").classList.add("hidden");
}

// ================= EVENTOS GENERALES =================
function configurarEventos() {
  document.getElementById("cartBtn").addEventListener("click", abrirCarrito);
  document.getElementById("closeCart").addEventListener("click", cerrarCarrito);
  document.getElementById("cartOverlay").addEventListener("click", cerrarCarrito);
  document.getElementById("cabaZone").addEventListener("change", actualizarCarritoUI);
  document.getElementById("checkoutBtn").addEventListener("click", finalizarPorWhatsApp);
  document.getElementById("clearCartBtn").addEventListener("click", () => {
    carrito = [];
    guardarCarrito();
    actualizarCarritoUI();
  });

  // Buscador
  document.getElementById("searchToggle").addEventListener("click", () => {
    document.getElementById("searchBar").classList.toggle("hidden");
    document.getElementById("searchInput").focus();
  });
  document.getElementById("closeSearch").addEventListener("click", () => {
    document.getElementById("searchBar").classList.add("hidden");
  });
  document.getElementById("searchInput").addEventListener("input", (e) => {
    textoBusqueda = e.target.value;
    renderProductos();
  });

  // Filtros catálogo y nav
  document.querySelectorAll(".filter-btn, .nav-link[data-cat]").forEach(btn => {
    btn.addEventListener("click", () => {
      filtroCategoria = btn.dataset.cat;
      document.querySelectorAll(".filter-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === filtroCategoria));
      renderProductos();
    });
  });

  document.getElementById("sizeFilter").addEventListener("change", (e) => {
    filtroTalle = e.target.value;
    renderProductos();
  });

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    ordenActual = e.target.value;
    renderProductos();
  });

  // Cerrar modales
  document.getElementById("closeProductModal").addEventListener("click", () => {
    document.getElementById("productModal").classList.add("hidden");
  });

  // Guía de talles + calculadora
  document.getElementById("sizeGuideBtn").addEventListener("click", () => {
    document.getElementById("sizeModal").classList.remove("hidden");
  });
  document.getElementById("closeSizeModal").addEventListener("click", () => {
    document.getElementById("sizeModal").classList.add("hidden");
  });
  document.getElementById("calcSizeBtn").addEventListener("click", () => {
    const cadera = parseFloat(document.getElementById("calcCadera").value);
    const out = document.getElementById("calcResult");
    if (!cadera) { out.textContent = "Ingresá tu medida de cadera en cm."; return; }
    let talle = 48;
    if (cadera <= 90) talle = 34;
    else if (cadera <= 94) talle = 36;
    else if (cadera <= 98) talle = 38;
    else if (cadera <= 102) talle = 40;
    else if (cadera <= 106) talle = 42;
    else if (cadera <= 111) talle = 44;
    else if (cadera <= 116) talle = 46;
    out.textContent = `👉 Tu talle recomendado es: ${talle}`;
  });

  // Mini Panel Admin
  document.getElementById("adminBtn").addEventListener("click", () => {
    document.getElementById("adminModal").classList.remove("hidden");
  });
  document.getElementById("closeAdminModal").addEventListener("click", () => {
    document.getElementById("adminModal").classList.add("hidden");
  });
  document.getElementById("adminLoginBtn").addEventListener("click", () => {
    if (document.getElementById("adminPinInput").value === CONFIG.pinAdmin) {
      document.getElementById("adminLoginBox").classList.add("hidden");
      document.getElementById("adminPanelBox").classList.remove("hidden");
    } else {
      alert("PIN incorrecto.");
    }
  });
  document.getElementById("adminForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const nuevo = {
      id: `jean-0${productos.length + 1}`,
      nombre: document.getElementById("admNombre").value,
      categoria: document.getElementById("admCat").value,
      precio: parseInt(document.getElementById("admPrecio").value, 10),
      etiqueta: "NUEVO",
      imagen: document.getElementById("admImg").value,
      video: document.getElementById("admVid").value,
      descripcion: document.getElementById("admDesc").value || "Denim mujer calidad premium.",
      stock: { "34": 5, "36": 10, "38": 10, "40": 10, "42": 8, "44": 6, "46": 4, "48": 2 }
    };
    productos.unshift(nuevo);
    renderProductos();
    const pre = document.getElementById("jsonOutput");
    pre.classList.remove("hidden");
    pre.textContent = JSON.stringify(nuevo, null, 2);
  });

  // Cookies
  if (localStorage.getItem("cookies_ok")) {
    document.getElementById("cookieBar").classList.add("hidden");
  }
  document.getElementById("acceptCookies").addEventListener("click", () => {
    localStorage.setItem("cookies_ok", "1");
    document.getElementById("cookieBar").classList.add("hidden");
  });
}

// ================= UTILIDADES =================
function formatoPeso(num) {
  return "$" + num.toLocaleString("es-AR");
}

function configurarWhatsAppFlotante() {
  const link = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent("Hola! Quiero consultar por jeans mayoristas en CABA.")}`;
  document.getElementById("whatsappFloat").href = link;
}

function iniciarCuentaRegresiva() {
  const objetivo = new Date(CONFIG.fechaFinPromo).getTime();
  const actualizar = () => {
    const diff = Math.max(objetivo - Date.now(), 0);
    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const m = Math.floor((diff / (1000 * 60)) % 60);
    const s = Math.floor((diff / 1000) % 60);
    document.getElementById("cd-days").textContent = String(d).padStart(2, "0");
    document.getElementById("cd-hours").textContent = String(h).padStart(2, "0");
    document.getElementById("cd-mins").textContent = String(m).padStart(2, "0");
    document.getElementById("cd-secs").textContent = String(s).padStart(2, "0");
  };
  actualizar();
  setInterval(actualizar, 1000);
}

function iniciarSlider() {
  const slides = document.querySelectorAll(".hero-slide");
  let actual = 0;
  const mostrar = (i) => {
    actual = (i + slides.length) % slides.length;
    slides.forEach((s, idx) => s.classList.toggle("active", idx === actual));
    document.getElementById("slideCounter").textContent = `${actual + 1}/${slides.length}`;
  };
  document.getElementById("prevSlide").addEventListener("click", () => mostrar(actual - 1));
  document.getElementById("nextSlide").addEventListener("click", () => mostrar(actual + 1));
  setInterval(() => mostrar(actual + 1), 6000);
}
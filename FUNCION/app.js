const CONFIG = {
  // [EDITAR ACÁ] Tu número de WhatsApp real (Argentina CABA: 54911...)
  whatsapp: "5491100000000",
  nombreMarca: "MORENA STYLES",
  superarCantidadJeans: 10, // Debe superar 10 (11 prendas o más)
  adminEmail: "andysandovalruiz@gmail.com",
  googleClientId: "996924824103-q5t0h75mmeth16vahbc785874ifavcf1.apps.googleusercontent.com",
  apiUrl: window.location.protocol.startsWith("http")
    ? `${window.location.origin}/api`
    : "http://localhost:3000/api"
};

const SUBCATEGORIAS = {
  todos: [
    { id: "todos", label: "Todas las prendas" },
    { id: "mom", label: "Mom & Straight" },
    { id: "wide", label: "Wide Leg & Baggy" },
    { id: "oxford", label: "Cargo & Oxford" },
    { id: "shorts", label: "Shorts Denim" },
    { id: "lino-estampado", label: "Lino Estampado" },
    { id: "lino-liso", label: "Lino Liso" },
    { id: "fibrana-poplin", label: "Fibrana & Poplin" },
    { id: "palazzo", label: "Palazzo" }
  ],
  jeans: [
    { id: "todos", label: "Todos los Jeans" },
    { id: "mom", label: "Mom & Straight" },
    { id: "wide", label: "Wide Leg & Baggy" },
    { id: "oxford", label: "Cargo & Oxford" },
    { id: "shorts", label: "Shorts Denim" }
  ],
  tela: [
    { id: "todos", label: "Todos los Pantalones de Tela" },
    { id: "lino-estampado", label: "Lino Estampado" },
    { id: "lino-liso", label: "Lino Liso" },
    { id: "fibrana-poplin", label: "Fibrana & Poplin" },
    { id: "palazzo", label: "Palazzo" }
  ]
};

let productos = [];
let carrito = JSON.parse(localStorage.getItem("carrito_morena")) || [];
let usuarioActual = JSON.parse(localStorage.getItem("usuario_morena")) || null;
let modoInvitado = sessionStorage.getItem("invitado_morena") === "1";
let filtroGrupo = "todos";
let filtroCategoria = "todos";
let filtroTalle = "todos";
let ordenActual = "destacados";
let textoBusqueda = "";
let imagenSubidaBase64 = "";

function esAdmin() {
  return Boolean(
    usuarioActual &&
    usuarioActual.email &&
    usuarioActual.email.toLowerCase() === CONFIG.adminEmail.toLowerCase()
  );
}

document.addEventListener("DOMContentLoaded", async () => {
  verificarSesion();
  inicializarGoogleLogin();
  configurarWhatsAppFlotante();
  iniciarSliderFluido();
  configurarMegaMenu();
  renderSubcategorias();
  configurarEventos();
  await cargarProductos();
  actualizarCarritoUI();
});

// ================= SESIÓN CON GOOGLE O MODO INVITADO =================
function inicializarGoogleLogin() {
  const timer = setInterval(() => {
    if (window.google && google.accounts && google.accounts.id) {
      clearInterval(timer);
      google.accounts.id.initialize({
        client_id: CONFIG.googleClientId,
        callback: manejarRespuestaGoogle
      });
      google.accounts.id.renderButton(
        document.getElementById("googleBtnContainer"),
        { theme: "filled_black", size: "large", shape: "pill", text: "continue_with", width: 290 }
      );
      const status = document.getElementById("googleStatusMsg");
      if (status) status.textContent = "Iniciá sesión en 1 clic con tu cuenta de Google.";
    }
  }, 200);
}

async function manejarRespuestaGoogle(response) {
  const payload = decodificarJWT(response.credential);
  usuarioActual = {
    google_id: payload.sub,
    nombre: payload.name,
    email: payload.email.toLowerCase(),
    foto: payload.picture
  };

  modoInvitado = false;
  sessionStorage.removeItem("invitado_morena");
  localStorage.setItem("usuario_morena", JSON.stringify(usuarioActual));

  try {
    await fetch(`${CONFIG.apiUrl}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(usuarioActual)
    });
  } catch (_) {
    console.warn("Sesión iniciada localmente.");
  }

  verificarSesion();
  renderProductos();
}

function pedirLoginParaComprar() {
  const gate = document.getElementById("googleGate");
  document.getElementById("gateTitle").textContent = "Iniciá sesión para comprar";
  document.getElementById("gateDesc").textContent = "Como invitado podés mirar todo el catálogo. Conectá tu cuenta de Google para agregar prendas al carrito.";
  document.getElementById("closeGateBtn").classList.remove("hidden");
  gate.classList.remove("hidden");
  document.body.classList.add("locked");
}

function verificarSesion() {
  const gate = document.getElementById("googleGate");
  const userChip = document.getElementById("userChip");
  const adminBtn = document.getElementById("adminBtn");
  const headerRight = document.querySelector(".header-right");

  const oldGuestBtn = document.getElementById("headerGuestLogin");
  if (oldGuestBtn) oldGuestBtn.remove();

  // Caso 1: Todavía no eligió ni Google ni Invitado
  if (!usuarioActual && !modoInvitado) {
    document.getElementById("closeGateBtn").classList.add("hidden");
    gate.classList.remove("hidden");
    document.body.classList.add("locked");
    userChip.classList.add("hidden");
    adminBtn.classList.add("hidden");
    return;
  }

  // Caso 2: Entró como Invitado
  if (!usuarioActual && modoInvitado) {
    gate.classList.add("hidden");
    document.body.classList.remove("locked");
    userChip.classList.add("hidden");
    adminBtn.classList.add("hidden");

    const btn = document.createElement("button");
    btn.id = "headerGuestLogin";
    btn.className = "guest-badge-btn";
    btn.textContent = "Invitado • Iniciar sesión";
    btn.onclick = pedirLoginParaComprar;
    headerRight.prepend(btn);
    return;
  }

  // Caso 3: Logueado con Google
  gate.classList.add("hidden");
  document.body.classList.remove("locked");

  userChip.classList.remove("hidden");
  document.getElementById("userAvatar").src =
    usuarioActual.foto || `https://ui-avatars.com/api/?name=${encodeURIComponent(usuarioActual.nombre)}`;
  document.getElementById("userNameShort").textContent = usuarioActual.nombre.split(" ")[0];

  const soyDueno = esAdmin();
  adminBtn.classList.toggle("hidden", !soyDueno);
  if (soyDueno) {
    const tag = document.getElementById("adminOwnerTag");
    if (tag) tag.textContent = `Administrador verificado: ${usuarioActual.email}`;
  }
}

function decodificarJWT(token) {
  const base64Url = token.split(".")[1];
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(decodeURIComponent(atob(base64).split("").map(c =>
    "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)
  ).join("")));
}

// ================= CARGA DE PRODUCTOS =================
async function cargarProductos() {
  try {
    const resApi = await fetch(`${CONFIG.apiUrl}/productos`);
    if (resApi.ok) {
      const dataApi = await resApi.json();
      productos = dataApi;
      renderProductos();
      if (esAdmin()) renderAdminListaProductos();
      return;
    }
  } catch (_) {}

  try {
    const res = await fetch("./DATA/productos.json");
    productos = await res.json();
    renderProductos();
  } catch (err) {
    console.error("Error cargando catálogo:", err);
  }
}

// ================= NAVEGACIÓN, LÍNEAS Y SUBCATEGORÍAS =================
function configurarMegaMenu() {
  document.querySelectorAll(".has-megamenu").forEach(menu => {
    const previewImg = menu.querySelector(".mega-preview-img");
    menu.querySelectorAll(".mega-link").forEach(link => {
      link.addEventListener("mouseenter", () => {
        if (link.dataset.preview && previewImg) previewImg.src = link.dataset.preview;
      });
      link.addEventListener("click", () => {
        aplicarFiltros(link.dataset.grupo || "todos", link.dataset.cat || "todos");
      });
    });
  });

  document.querySelectorAll(".open-size-modal").forEach(btn => {
    btn.addEventListener("click", () => document.getElementById("sizeModal").classList.remove("hidden"));
  });
}

function seleccionarLinea(grupo) {
  aplicarFiltros(grupo, "todos");
}

function aplicarFiltros(grupo, cat) {
  filtroGrupo = grupo || "todos";
  filtroCategoria = cat || "todos";

  document.querySelectorAll(".line-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.grupo === filtroGrupo);
  });

  renderSubcategorias();
  document.getElementById("mainNav").classList.remove("mobile-open");
  renderProductos();
}

function renderSubcategorias() {
  const cont = document.getElementById("subCatPills");
  if (!cont) return;
  const lista = SUBCATEGORIAS[filtroGrupo] || SUBCATEGORIAS.todos;
  cont.innerHTML = lista.map(sub => `
    <button class="filter-btn ${filtroCategoria === sub.id ? "active" : ""}" data-cat="${sub.id}">
      ${sub.label}
    </button>
  `).join("");

  cont.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      filtroCategoria = btn.dataset.cat;
      cont.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderProductos();
    });
  });
}

function renderProductos() {
  const grid = document.getElementById("productGrid");
  let lista = [...productos];

  if (filtroGrupo !== "todos") {
    lista = lista.filter(p => (p.grupo || "jeans") === filtroGrupo);
  }
  if (filtroCategoria !== "todos") {
    lista = lista.filter(p => p.categoria === filtroCategoria);
  }
  if (filtroTalle !== "todos") {
    lista = lista.filter(p => (p.stock && p.stock[filtroTalle] ? p.stock[filtroTalle] : 0) > 0);
  }
  if (textoBusqueda.trim() !== "") {
    const q = textoBusqueda.toLowerCase();
    lista = lista.filter(p =>
      (p.nombre || "").toLowerCase().includes(q) ||
      (p.descripcion || "").toLowerCase().includes(q) ||
      (p.categoria || "").toLowerCase().includes(q)
    );
  }

  if (ordenActual === "menor") lista.sort((a, b) => a.precio - b.precio);
  if (ordenActual === "mayor") lista.sort((a, b) => b.precio - a.precio);

  if (lista.length === 0) {
    grid.innerHTML = `<p class="muted" style="grid-column:1/-1;text-align:center;padding:30px 0;">No hay prendas publicadas en esta categoría todavía.</p>`;
    return;
  }

  const soyDueno = esAdmin();

  grid.innerHTML = lista.map(p => {
    const stockObj = p.stock || {};
    const tallesOrdenados = ["36", "38", "40", "42", "44", "46", "48"];
    const tallesHTML = tallesOrdenados.map(talle => {
      const cant = stockObj[talle] || 0;
      const sinStock = cant <= 0;
      return `<button class="size-chip ${sinStock ? "out" : ""}" data-talle="${talle}" ${sinStock ? "disabled" : ""}>${talle}</button>`;
    }).join("");

    const videoHTML = p.video
      ? `<span class="video-badge">🎬 Video</span><video src="${p.video}" muted loop playsinline preload="none"></video>`
      : "";

    const adminDeleteCardBtn = soyDueno
      ? `<button class="btn-secondary" style="margin-top:6px;width:100%;border-color:#d93025;color:#d93025;" onclick="borrarProducto('${p.id}')">🗑 Borrar prenda</button>`
      : "";

    return `
      <article class="product-card" data-card-id="${p.id}">
        <div class="media-wrap" onclick="abrirModalProducto('${p.id}')">
          ${p.etiqueta ? `<span class="tag-pill">${p.etiqueta}</span>` : ""}
          <img src="${p.imagen}" alt="${p.nombre}" loading="lazy" />
          ${videoHTML}
        </div>
        <div class="card-body">
          <span class="card-cat">${p.grupo === "tela" ? "PANTALÓN DE TELA" : "JEANS"} • ${p.categoria}</span>
          <h3 class="card-title" style="cursor:pointer;" onclick="abrirModalProducto('${p.id}')">${p.nombre}</h3>
          <div class="card-price">${formatoPeso(p.precio)}</div>
          <div class="quick-sizes">${tallesHTML}</div>
          <div class="card-actions">
            <button class="btn-primary" onclick="agregarRapido('${p.id}')">+ Agregar</button>
            <button class="btn-secondary" style="margin-top:0" onclick="abrirModalProducto('${p.id}')">Ver descripción</button>
          </div>
          ${adminDeleteCardBtn}
        </div>
      </article>`;
  }).join("");

  grid.querySelectorAll(".media-wrap").forEach(wrap => {
    const vid = wrap.querySelector("video");
    if (!vid) return;
    wrap.addEventListener("mouseenter", () => vid.play().catch(() => {}));
    wrap.addEventListener("mouseleave", () => { vid.pause(); vid.currentTime = 0; });
  });

  grid.querySelectorAll(".size-chip:not(.out)").forEach(chip => {
    chip.addEventListener("click", (e) => {
      const card = e.target.closest(".product-card");
      card.querySelectorAll(".size-chip").forEach(c => c.classList.remove("selected"));
      e.target.classList.add("selected");
    });
  });
}

// ================= DETALLE Y DESCRIPCIÓN DE PRENDA =================
function abrirModalProducto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  const tallesOrdenados = ["36", "38", "40", "42", "44", "46", "48"];
  const tallesOpts = tallesOrdenados
    .filter(t => (p.stock && p.stock[t] ? p.stock[t] : 0) > 0)
    .map(t => `<option value="${t}">Talle ${t} (${p.stock[t]} disp.)</option>`)
    .join("");
  const mediaExtra = p.video
    ? `<video src="${p.video}" controls autoplay muted loop style="margin-top:10px;width:100%;border-radius:8px;"></video>`
    : "";

  document.getElementById("modalContent").innerHTML = `
    <div class="detail-grid">
      <div class="detail-media"><img src="${p.imagen}" alt="${p.nombre}" />${mediaExtra}</div>
      <div>
        <span class="card-cat">${p.grupo === "tela" ? "PANTALÓN DE TELA" : "JEANS"} • ${p.categoria}</span>
        <h2 style="margin:6px 0;">${p.nombre}</h2>
        <div class="card-price" style="margin-bottom:12px;">${formatoPeso(p.precio)}</div>
        <p style="margin-bottom:16px;color:#444;line-height:1.55;">${p.descripcion || "Confección mayorista MORENA STYLES."}</p>
        <label style="font-weight:700;font-size:0.85rem;">Talle (36 al 48):</label>
        <select id="modalTalle" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:6px;border:1px solid #ccc;">${tallesOpts}</select>
        <label style="font-weight:700;font-size:0.85rem;">Cantidad:</label>
        <input id="modalCant" type="number" value="1" min="1" max="100000" style="width:100%;padding:10px;margin:6px 0 14px;border-radius:6px;border:1px solid #ccc;" />
        <button class="btn-primary full-width" onclick="agregarDesdeModal('${p.id}')">AGREGAR AL CARRITO</button>
        <button class="btn-secondary full-width" onclick="agregarCurva('${p.id}')">⚡ AGREGAR CURVA COMPLETA (36 AL 48)</button>
      </div>
    </div>`;
  document.getElementById("productModal").classList.remove("hidden");
}

// ================= CARRITO Y PEDIDOS =================
function agregarRapido(id) {
  if (!usuarioActual) { pedirLoginParaComprar(); return; }
  const card = document.querySelector(`[data-card-id="${id}"]`);
  const selected = card.querySelector(".size-chip.selected");
  if (!selected) { alert("Seleccioná un talle primero en la tarjeta."); return; }
  sumarAlCarrito(id, selected.dataset.talle, 1);
}

function agregarDesdeModal(id) {
  if (!usuarioActual) {
    document.getElementById("productModal").classList.add("hidden");
    pedirLoginParaComprar();
    return;
  }
  const talle = document.getElementById("modalTalle").value;
  const cant = parseInt(document.getElementById("modalCant").value, 10) || 1;
  sumarAlCarrito(id, talle, cant);
  document.getElementById("productModal").classList.add("hidden");
}

function agregarCurva(id) {
  if (!usuarioActual) {
    document.getElementById("productModal").classList.add("hidden");
    pedirLoginParaComprar();
    return;
  }
  const p = productos.find(x => x.id === id);
  if (!p) return;
  ["36", "38", "40", "42", "44", "46", "48"].forEach(t => {
    if ((p.stock[t] || 0) > 0) sumarAlCarrito(id, t, 1, false);
  });
  actualizarCarritoUI();
  document.getElementById("productModal").classList.add("hidden");
  abrirCarrito();
}

function sumarAlCarrito(id, talle, cantidad, abrir = true) {
  if (!usuarioActual) { pedirLoginParaComprar(); return; }
  const p = productos.find(x => x.id === id);
  if (!p) return;
  const stockDisp = p.stock[talle] || 0;
  const existente = carrito.find(item => item.id === id && item.talle === talle);
  const nuevaCant = (existente ? existente.cantidad : 0) + cantidad;
  if (nuevaCant > stockDisp) { alert(`Solo quedan ${stockDisp} unidades disponibles en talle ${talle}.`); return; }

  if (existente) existente.cantidad = nuevaCant;
  else carrito.push({ id: p.id, nombre: p.nombre, talle, precio: p.precio, imagen: p.imagen, cantidad });

  localStorage.setItem("carrito_morena", JSON.stringify(carrito));
  actualizarCarritoUI();
  if (abrir) abrirCarrito();
}

function cambiarCantidad(index, delta) {
  const item = carrito[index];
  const prod = productos.find(p => p.id === item.id);
  const maxStock = prod ? (prod.stock[item.talle] || 100000) : 100000;
  item.cantidad += delta;
  if (item.cantidad <= 0) carrito.splice(index, 1);
  else if (item.cantidad > maxStock) item.cantidad = maxStock;
  localStorage.setItem("carrito_morena", JSON.stringify(carrito));
  actualizarCarritoUI();
}

function actualizarCarritoUI() {
  const contenedor = document.getElementById("cartItems");
  const totalUnidades = carrito.reduce((acc, i) => acc + i.cantidad, 0);
  const subtotal = carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
  const costoEnvio = parseInt(document.getElementById("cabaZone").value, 10) || 0;

  const habilitadoCABA = totalUnidades > CONFIG.superarCantidadJeans;
  const totalFinal = subtotal + (habilitadoCABA ? costoEnvio : 0);

  document.getElementById("cartCount").textContent = totalUnidades;
  document.getElementById("cartTotalNav").textContent = formatoPeso(subtotal);
  document.getElementById("cartSubtotal").textContent = formatoPeso(subtotal);
  document.getElementById("cartShipping").textContent = habilitadoCABA ? formatoPeso(costoEnvio) : "Bloqueado (≤10)";
  document.getElementById("cartFinalTotal").textContent = formatoPeso(totalFinal);

  const objetivoMinimo = CONFIG.superarCantidadJeans + 1;
  const faltan = Math.max(objetivoMinimo - totalUnidades, 0);
  document.getElementById("minQtyBar").style.width = `${Math.min((totalUnidades / objetivoMinimo) * 100, 100)}%`;

  const checkoutBtn = document.getElementById("checkoutBtn");
  if (!habilitadoCABA) {
    document.getElementById("minQtyText").innerHTML =
      `Llevás <strong>${totalUnidades}</strong> prendas. Debe superar las 10 (te falta${faltan === 1 ? "" : "n"} <strong>${faltan}</strong>) para envío en CABA.`;
    checkoutBtn.disabled = true;
  } else {
    document.getElementById("minQtyText").innerHTML =
      `✅ ¡Habilitado! Llevás <strong>${totalUnidades}</strong> prendas (supera 10). Envío disponible en CABA.`;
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
    </div>`).join("");
}

async function finalizarPedidoCompleto() {
  if (!usuarioActual) { cerrarCarrito(); pedirLoginParaComprar(); return; }

  const selectZona = document.getElementById("cabaZone");
  const zonaTexto = selectZona.options[selectZona.selectedIndex].dataset.label;
  const costoEnvio = parseInt(selectZona.value, 10) || 0;
  const subtotal = carrito.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
  const totalUnidades = carrito.reduce((acc, i) => acc + i.cantidad, 0);

  try {
    await fetch(`${CONFIG.apiUrl}/pedidos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email_cliente: usuarioActual.email,
        nombre_cliente: usuarioActual.nombre,
        zona: zonaTexto,
        costo_envio: costoEnvio,
        subtotal,
        total_unidades: totalUnidades,
        items: carrito
      })
    });
  } catch (_) {
    console.warn("Pedido enviado por WhatsApp.");
  }

  let msg = `Hola *${CONFIG.nombreMarca}*! Soy *${usuarioActual.nombre}* (${usuarioActual.email}). Quiero confirmar mi pedido mayorista:\n\n`;
  carrito.forEach(i => { msg += `• ${i.cantidad}x ${i.nombre} (Talle ${i.talle}) - ${formatoPeso(i.precio * i.cantidad)}\n`; });
  msg += `\n📦 Total prendas: ${totalUnidades}\n🚚 Zona CABA: ${zonaTexto} (${formatoPeso(costoEnvio)})\n💰 *TOTAL FINAL: ${formatoPeso(subtotal + costoEnvio)}*`;

  window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank");
}

function abrirCarrito() {
  if (!usuarioActual) { pedirLoginParaComprar(); return; }
  document.getElementById("cartDrawer").classList.add("open");
  document.getElementById("cartOverlay").classList.remove("hidden");
}
function cerrarCarrito() {
  document.getElementById("cartDrawer").classList.remove("open");
  document.getElementById("cartOverlay").classList.add("hidden");
}

// ================= PANEL ADMIN (COMPRIMIR FOTO Y BORRAR PRENDAS) =================
function comprimirImagenArchivo(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxAncho = 900;
        const escala = Math.min(1, maxAncho / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderAdminListaProductos() {
  const cont = document.getElementById("adminProductList");
  if (!cont) return;
  if (productos.length === 0) {
    cont.innerHTML = `<p class="muted">No hay prendas cargadas todavía.</p>`;
    return;
  }

  cont.innerHTML = productos.map(p => `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px;border:1px solid #e2e2e2;border-radius:8px;">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;">
        <img src="${p.imagen}" alt="${p.nombre}" style="width:46px;height:46px;object-fit:cover;border-radius:6px;flex-shrink:0;" />
        <div style="min-width:0;">
          <strong style="display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.nombre}</strong>
          <span style="font-size:12px;color:#666;">${formatoPeso(p.precio)} • ${p.categoria}</span>
        </div>
      </div>
      <button type="button" onclick="borrarProducto('${p.id}')" style="background:#d93025;color:#fff;border:none;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;flex-shrink:0;">
        🗑 Borrar
      </button>
    </div>
  `).join("");
}

async function borrarProducto(id) {
  if (!esAdmin()) {
    alert("Solo el administrador puede borrar prendas.");
    return;
  }
  const prod = productos.find(p => p.id === id);
  const confirmar = confirm(`¿Seguro que querés borrar "${prod ? prod.nombre : "esta prenda"}" de la tienda?`);
  if (!confirmar) return;

  try {
    const res = await fetch(`${CONFIG.apiUrl}/productos/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-admin-email": usuarioActual.email }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      alert(errData.error || "No se pudo borrar en el servidor.");
      return;
    }
    productos = productos.filter(p => p.id !== id);
    renderProductos();
    renderAdminListaProductos();
  } catch (err) {
    alert("Error de conexión al intentar borrar la prenda.");
  }
}

// ================= EVENTOS GENERALES =================
function configurarEventos() {
  document.getElementById("guestEnterBtn").addEventListener("click", () => {
    modoInvitado = true;
    sessionStorage.setItem("invitado_morena", "1");
    verificarSesion();
  });

  document.getElementById("closeGateBtn").addEventListener("click", () => {
    document.getElementById("googleGate").classList.add("hidden");
    document.body.classList.remove("locked");
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("usuario_morena");
    sessionStorage.removeItem("invitado_morena");
    usuarioActual = null;
    modoInvitado = false;
    verificarSesion();
    renderProductos();
  });

  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    document.getElementById("mainNav").classList.toggle("mobile-open");
  });

  document.getElementById("cartBtn").addEventListener("click", abrirCarrito);
  document.getElementById("closeCart").addEventListener("click", cerrarCarrito);
  document.getElementById("cartOverlay").addEventListener("click", cerrarCarrito);
  document.getElementById("cabaZone").addEventListener("change", actualizarCarritoUI);
  document.getElementById("checkoutBtn").addEventListener("click", finalizarPedidoCompleto);
  document.getElementById("clearCartBtn").addEventListener("click", () => {
    carrito = [];
    localStorage.setItem("carrito_morena", JSON.stringify(carrito));
    actualizarCarritoUI();
  });

  document.getElementById("searchToggle").addEventListener("click", () => {
    document.getElementById("searchBar").classList.toggle("hidden");
    document.getElementById("searchInput").focus();
  });
  document.getElementById("closeSearch").addEventListener("click", () => document.getElementById("searchBar").classList.add("hidden"));
  document.getElementById("searchInput").addEventListener("input", (e) => { textoBusqueda = e.target.value; renderProductos(); });

  // Pestañas de línea (Todo / Jeans / Pantalones de Tela)
  document.querySelectorAll(".line-tab").forEach(tab => {
    tab.addEventListener("click", () => aplicarFiltros(tab.dataset.grupo, "todos"));
  });

  // Links del menú y tarjetas rápidas
  document.querySelectorAll(".nav-link[data-cat], .fit-card").forEach(btn => {
    btn.addEventListener("click", () => {
      aplicarFiltros(btn.dataset.grupo || "todos", btn.dataset.cat || "todos");
      if (btn.classList.contains("fit-card")) {
        document.getElementById("catalogo").scrollIntoView({ behavior: "smooth" });
      }
    });
  });

  document.getElementById("sizeFilter").addEventListener("change", (e) => { filtroTalle = e.target.value; renderProductos(); });
  document.getElementById("sortSelect").addEventListener("change", (e) => { ordenActual = e.target.value; renderProductos(); });
  document.getElementById("closeProductModal").addEventListener("click", () => document.getElementById("productModal").classList.add("hidden"));
  document.getElementById("sizeGuideBtn").addEventListener("click", () => document.getElementById("sizeModal").classList.remove("hidden"));
  document.getElementById("closeSizeModal").addEventListener("click", () => document.getElementById("sizeModal").classList.add("hidden"));

  // Calculadora de talles (36 al 48)
  document.getElementById("calcSizeBtn").addEventListener("click", () => {
    const cadera = parseFloat(document.getElementById("calcCadera").value);
    const out = document.getElementById("calcResult");
    if (!cadera) { out.textContent = "Ingresá tu medida de cadera en cm."; return; }
    let talle = 48;
    if (cadera <= 94) talle = 36;
    else if (cadera <= 98) talle = 38;
    else if (cadera <= 102) talle = 40;
    else if (cadera <= 106) talle = 42;
    else if (cadera <= 111) talle = 44;
    else if (cadera <= 116) talle = 46;
    out.textContent = `👉 Tu talle recomendado es: ${talle}`;
  });

  // Abrir / cerrar Panel Admin
  document.getElementById("adminBtn").addEventListener("click", () => {
    if (!esAdmin()) return;
    renderAdminListaProductos();
    document.getElementById("adminModal").classList.remove("hidden");
  });
  document.getElementById("closeAdminModal").addEventListener("click", () => {
    document.getElementById("adminModal").classList.add("hidden");
  });

  // Vista previa al elegir foto desde celular o PC
  const fileInput = document.getElementById("admFile");
  if (fileInput) {
    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      imagenSubidaBase64 = await comprimirImagenArchivo(file);
      const prev = document.getElementById("admPreview");
      if (prev) {
        prev.src = imagenSubidaBase64;
        prev.classList.remove("hidden");
      }
    });
  }

  // Guardar nueva prenda (solo Admin)
  document.getElementById("adminForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!esAdmin()) return;

    const imagenFinal = imagenSubidaBase64 || document.getElementById("admImg").value.trim();
    if (!imagenFinal) {
      alert("Elegí una foto de tu galería o pegá una ruta de imagen.");
      return;
    }

    const grupoSel = document.getElementById("admGrupo").value;
    const nuevo = {
      id: `${grupoSel}-${Date.now().toString().slice(-5)}`,
      nombre: document.getElementById("admNombre").value.trim(),
      grupo: grupoSel,
      categoria: document.getElementById("admCat").value,
      precio: parseInt(document.getElementById("admPrecio").value, 10),
      etiqueta: "NUEVO",
      imagen: imagenFinal,
      video: document.getElementById("admVid").value.trim(),
      descripcion: document.getElementById("admDesc").value.trim() || "Confección mujer MORENA STYLES calidad premium.",
      stock: { "36": 10, "38": 12, "40": 12, "42": 10, "44": 8, "46": 6, "48": 4 }
    };

    const msgBox = document.getElementById("adminSuccessMsg");
    try {
      const r = await fetch(`${CONFIG.apiUrl}/productos`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-email": usuarioActual.email },
        body: JSON.stringify(nuevo)
      });
      if (!r.ok) {
        const errData = await r.json().catch(() => ({}));
        msgBox.textContent = `⚠️ ${errData.error || "No autorizado por el servidor."}`;
        msgBox.classList.remove("hidden");
        return;
      }
      msgBox.textContent = "✅ Prenda publicada y guardada en la tienda.";
    } catch (_) {
      msgBox.textContent = "⚠️ Error de red al guardar en la base de datos.";
      msgBox.classList.remove("hidden");
      return;
    }

    msgBox.classList.remove("hidden");
    productos.unshift(nuevo);
    renderProductos();
    renderAdminListaProductos();

    e.target.reset();
    imagenSubidaBase64 = "";
    const prev = document.getElementById("admPreview");
    if (prev) {
      prev.src = "";
      prev.classList.add("hidden");
    }
  });
}

function formatoPeso(num) { return "$" + Number(num || 0).toLocaleString("es-AR"); }

function configurarWhatsAppFlotante() {
  document.getElementById("whatsappFloat").href =
    `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent("Hola MORENA STYLES! Quiero consultar por prendas mayoristas en CABA.")}`;
}

function iniciarSliderFluido() {
  const slides = document.querySelectorAll(".hero-slide");
  const bar = document.getElementById("heroProgressBar");
  let actual = 0;
  let progreso = 0;

  const mostrar = (i) => {
    actual = (i + slides.length) % slides.length;
    slides.forEach((s, idx) => s.classList.toggle("active", idx === actual));
    document.getElementById("slideCounter").textContent = `${actual + 1} / ${slides.length}`;
    progreso = 0;
  };

  document.getElementById("prevSlide").addEventListener("click", () => mostrar(actual - 1));
  document.getElementById("nextSlide").addEventListener("click", () => mostrar(actual + 1));

  setInterval(() => {
    progreso += 2;
    if (bar) bar.style.width = `${progreso}%`;
    if (progreso >= 100) mostrar(actual + 1);
  }, 130);
}
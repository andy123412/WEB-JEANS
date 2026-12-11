const CONFIG = {
  // [EDITAR ACÁ] Tu número de WhatsApp real (Argentina CABA: 54911...)
  whatsapp: "5491100000000",
  nombreMarca: "MORENA STYLES",
  superarCantidadJeans: 10, // Debe superar 10 (11 prendas o más)
  maxFotosPorPrenda: 10,
  adminEmail: "andysandovalruiz@gmail.com",
  googleClientId: "996924824103-q5t0h75mmeth16vahbc785874ifavcf1.apps.googleusercontent.com",
  apiUrl: window.location.protocol.startsWith("http")
    ? `${window.location.origin}/api`
    : "http://localhost:3000/api"
};

const SUBCATEGORIAS = {
  todos: [
    { id: "todos", label: "Todas las prendas" },
    { id: "mom", label: "Jeans Mom & Straight" },
    { id: "wide", label: "Jeans Wide Leg & Baggy" },
    { id: "oxford", label: "Jeans Cargo & Oxford" },
    { id: "shorts", label: "Shorts Denim" },
    { id: "poplin", label: "Pantalón Poplin" },
    { id: "fibrana", label: "Pantalón Fibrana" },
    { id: "lino-estampado", label: "Lino Estampado" },
    { id: "lino-liso", label: "Lino Liso" },
    { id: "palazzo", label: "Palazzo" },
    { id: "remera-lisa", label: "Remeras Lisas" },
    { id: "remera-estampada", label: "Remeras Estampadas" },
    { id: "remera-oversize", label: "Remeras Oversize" }
  ],
  jeans: [
    { id: "todos", label: "Todos los Jeans (36-48)" },
    { id: "mom", label: "Mom & Straight" },
    { id: "wide", label: "Wide Leg & Baggy" },
    { id: "oxford", label: "Cargo & Oxford" },
    { id: "shorts", label: "Shorts Denim" }
  ],
  tela: [
    { id: "todos", label: "Todo Pantalón Poplin & Tela (1-5)" },
    { id: "poplin", label: "Poplin" },
    { id: "fibrana", label: "Fibrana" },
    { id: "lino-estampado", label: "Lino Estampado" },
    { id: "lino-liso", label: "Lino Liso" },
    { id: "palazzo", label: "Palazzo" }
  ],
  remeras: [
    { id: "todos", label: "Todas las Remeras Algodón Peinado (1-5)" },
    { id: "remera-lisa", label: "Remera Lisa" },
    { id: "remera-estampada", label: "Remera Estampada" },
    { id: "remera-oversize", label: "Oversize & Básicas" }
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
let imagenesSubidasBase64 = [];

function esAdmin() {
  return Boolean(
    usuarioActual &&
    usuarioActual.email &&
    usuarioActual.email.toLowerCase() === CONFIG.adminEmail.toLowerCase()
  );
}

function obtenerTallesDePrenda(p) {
  const grupo = (p && p.grupo) || "jeans";
  if (grupo === "jeans") {
    return ["36", "38", "40", "42", "44", "46", "48"];
  }
  // Pantalón Poplin/Fibrana/Tela y Remeras Algodón Peinado: talles 1 al 5
  return ["1", "2", "3", "4", "5"];
}

function obtenerEtiquetaGrupo(grupo) {
  if (grupo === "tela") return "PANTALÓN POPLIN & TELA";
  if (grupo === "remeras") return "REMERAS ALGODÓN PEINADO";
  return "JEANS";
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

  if (!usuarioActual && !modoInvitado) {
    document.getElementById("closeGateBtn").classList.add("hidden");
    gate.classList.remove("hidden");
    document.body.classList.add("locked");
    userChip.classList.add("hidden");
    adminBtn.classList.add("hidden");
    return;
  }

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
    lista = lista.filter(p => {
      const tallesValidos = obtenerTallesDePrenda(p);
      return tallesValidos.includes(filtroTalle) && (p.stock && p.stock[filtroTalle] ? p.stock[filtroTalle] : 0) > 0;
    });
  }
  if (textoBusqueda.trim() !== "") {
    const q = textoBusqueda.toLowerCase();
    lista = lista.filter(p =>
      (p.nombre || "").toLowerCase().includes(q) ||
      (p.descripcion || "").toLowerCase().includes(q) ||
      (p.categoria || "").toLowerCase().includes(q) ||
      obtenerEtiquetaGrupo(p.grupo).toLowerCase().includes(q)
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
    const tallesOrdenados = obtenerTallesDePrenda(p);
    const tallesHTML = tallesOrdenados.map(talle => {
      const cant = stockObj[talle] !== undefined ? stockObj[talle] : 10;
      const sinStock = cant <= 0;
      return `<button class="size-chip ${sinStock ? "out" : ""}" data-talle="${talle}" ${sinStock ? "disabled" : ""}>${talle}</button>`;
    }).join("");

    const listaImgs = Array.isArray(p.imagenes) && p.imagenes.length > 0 ? p.imagenes : [p.imagen];
    const badgeFotos = listaImgs.length > 1
      ? `<span class="photo-count-badge">📷 ${listaImgs.length} fotos</span>`
      : "";

    const videoHTML = p.video
      ? `<span class="video-badge">🎬 Video</span><video src="${p.video}" muted loop playsinline preload="none"></video>`
      : "";

    const adminDeleteCardBtn = soyDueno
      ? `<button class="btn-secondary" style="margin-top:6px;width:100%;border-color:#d93025;color:#d93025;" onclick="borrarProducto('${p.id}')">🗑 Borrar prenda</button>`
      : "";

    const rangoTexto = (p.grupo || "jeans") === "jeans" ? "Talles 36 al 48" : "Talles 1 al 5";

    return `
      <article class="product-card" data-card-id="${p.id}">
        <div class="media-wrap" onclick="abrirModalProducto('${p.id}')">
          ${p.etiqueta ? `<span class="tag-pill">${p.etiqueta}</span>` : ""}
          <img src="${listaImgs[0]}" alt="${p.nombre}" loading="lazy" />
          ${badgeFotos}
          ${videoHTML}
        </div>
        <div class="card-body">
          <span class="card-cat">${obtenerEtiquetaGrupo(p.grupo)} • ${rangoTexto}</span>
          <h3 class="card-title" style="cursor:pointer;" onclick="abrirModalProducto('${p.id}')">${p.nombre}</h3>
          <div class="card-price">${formatoPeso(p.precio)}</div>
          <div class="quick-sizes">${tallesHTML}</div>
          <div class="card-actions">
            <button class="btn-primary" onclick="agregarRapido('${p.id}')">+ Agregar</button>
            <button class="btn-secondary" style="margin-top:0" onclick="abrirModalProducto('${p.id}')">Ver fotos y desc.</button>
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

// ================= MODAL CON CARRUSEL ARRASTRABLE + ZOOM =================
function abrirModalProducto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;

  const listaImgs = Array.isArray(p.imagenes) && p.imagenes.length > 0
    ? p.imagenes
    : (p.imagen ? [p.imagen] : []);

  const tallesOrdenados = obtenerTallesDePrenda(p);
  const rangoLabel = (p.grupo || "jeans") === "jeans" ? "36 al 48" : "1 al 5";

  const tallesOpts = tallesOrdenados
    .filter(t => (p.stock && p.stock[t] !== undefined ? p.stock[t] : 10) > 0)
    .map(t => `<option value="${t}">Talle ${t} (${p.stock && p.stock[t] !== undefined ? p.stock[t] : 10} disp.)</option>`)
    .join("");

  const slidesHTML = listaImgs.map((src, idx) => `
    <div class="carousel-slide">
      <img src="${src}" alt="${p.nombre} foto ${idx + 1}" />
    </div>
  `).join("");

  const flechasHTML = listaImgs.length > 1
    ? `<button type="button" class="carousel-nav prev" id="carPrev">❮</button>
       <button type="button" class="carousel-nav next" id="carNext">❯</button>`
    : "";

  const thumbsHTML = listaImgs.length > 1
    ? `<div class="carousel-thumbs">
        ${listaImgs.map((src, idx) => `
          <img src="${src}" class="carousel-thumb ${idx === 0 ? "active" : ""}" data-idx="${idx}" alt="Miniatura ${idx + 1}" />
        `).join("")}
       </div>
       <p class="carousel-hint">👆 Arrastrá la foto hacia los lados para ver las ${listaImgs.length} imágenes</p>`
    : `<p class="carousel-hint">🔍 Tocá "Zoom" para acercar y arrastrar la imagen</p>`;

  const mediaExtra = p.video
    ? `<video src="${p.video}" controls autoplay muted loop style="margin-top:10px;width:100%;border-radius:8px;"></video>`
    : "";

  document.getElementById("modalContent").innerHTML = `
    <div class="detail-grid">
      <div class="detail-media">
        <div class="carousel-box" id="carouselBox">
          <span class="carousel-counter" id="carCounter">1 / ${listaImgs.length}</span>
          ${flechasHTML}
          <div class="carousel-track" id="carouselTrack">
            ${slidesHTML}
          </div>
          <button type="button" class="carousel-zoom-btn" id="carZoomBtn">🔍 Zoom</button>
        </div>
        ${thumbsHTML}
        ${mediaExtra}
      </div>
      <div>
        <span class="card-cat">${obtenerEtiquetaGrupo(p.grupo)} • ${p.categoria}</span>
        <h2 style="margin:6px 0;">${p.nombre}</h2>
        <div class="card-price" style="margin-bottom:12px;">${formatoPeso(p.precio)}</div>
        <p style="margin-bottom:16px;color:#444;line-height:1.55;">${p.descripcion || "Confección mayorista MORENA STYLES."}</p>
        <label style="font-weight:700;font-size:0.85rem;">Talle (${rangoLabel}):</label>
        <select id="modalTalle" style="width:100%;padding:10px;margin:6px 0 12px;border-radius:6px;border:1px solid #ccc;">${tallesOpts}</select>
        <label style="font-weight:700;font-size:0.85rem;">Cantidad:</label>
        <input id="modalCant" type="number" value="1" min="1" max="100000" style="width:100%;padding:10px;margin:6px 0 14px;border-radius:6px;border:1px solid #ccc;" />
        <button class="btn-primary full-width" onclick="agregarDesdeModal('${p.id}')">AGREGAR AL CARRITO</button>
        <button class="btn-secondary full-width" onclick="agregarCurva('${p.id}')">⚡ AGREGAR CURVA COMPLETA (${rangoLabel.toUpperCase()})</button>
      </div>
    </div>`;

  document.getElementById("productModal").classList.remove("hidden");
  inicializarCarruselModal(listaImgs.length);
}

function inicializarCarruselModal(totalSlides) {
  const box = document.getElementById("carouselBox");
  const track = document.getElementById("carouselTrack");
  const counter = document.getElementById("carCounter");
  const zoomBtn = document.getElementById("carZoomBtn");
  const thumbs = document.querySelectorAll(".carousel-thumb");
  if (!box || !track) return;

  let indice = 0;
  let zoomed = false;
  let arrastrando = false;
  let startX = 0;
  let startY = 0;
  let deltaX = 0;
  let panX = 0;
  let panY = 0;

  const actualizarVista = () => {
    track.style.transition = "transform 0.28s ease-out";
    track.style.transform = `translateX(-${indice * 100}%)`;
    if (counter) counter.textContent = `${indice + 1} / ${totalSlides}`;
    thumbs.forEach((t, i) => t.classList.toggle("active", i === indice));
    resetearZoom();
  };

  const resetearZoom = () => {
    zoomed = false;
    panX = 0;
    panY = 0;
    track.querySelectorAll("img").forEach(img => {
      img.style.transform = "scale(1) translate(0px, 0px)";
    });
    if (zoomBtn) zoomBtn.textContent = "🔍 Zoom";
  };

  const aplicarPanZoom = () => {
    const imgActual = track.querySelectorAll("img")[indice];
    if (imgActual) {
      imgActual.style.transform = `scale(2) translate(${panX}px, ${panY}px)`;
    }
  };

  if (zoomBtn) {
    zoomBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!zoomed) {
        zoomed = true;
        panX = 0;
        panY = 0;
        aplicarPanZoom();
        zoomBtn.textContent = "➖ Alejar";
      } else {
        resetearZoom();
      }
    });
  }

  const prevBtn = document.getElementById("carPrev");
  const nextBtn = document.getElementById("carNext");
  if (prevBtn) prevBtn.addEventListener("click", (e) => { e.stopPropagation(); indice = (indice - 1 + totalSlides) % totalSlides; actualizarVista(); });
  if (nextBtn) nextBtn.addEventListener("click", (e) => { e.stopPropagation(); indice = (indice + 1) % totalSlides; actualizarVista(); });

  thumbs.forEach(thumb => {
    thumb.addEventListener("click", () => {
      indice = parseInt(thumb.dataset.idx, 10) || 0;
      actualizarVista();
    });
  });

  const iniciarArrastre = (x, y) => {
    arrastrando = true;
    startX = x;
    startY = y;
    deltaX = 0;
    if (!zoomed) track.style.transition = "none";
  };

  const moverArrastre = (x, y) => {
    if (!arrastrando) return;
    deltaX = x - startX;
    const deltaY = y - startY;

    if (zoomed) {
      panX = Math.max(-90, Math.min(90, panX + deltaX * 0.5));
      panY = Math.max(-90, Math.min(90, panY + deltaY * 0.5));
      startX = x;
      startY = y;
      aplicarPanZoom();
      return;
    }

    if (totalSlides > 1) {
      const porcentaje = (deltaX / box.offsetWidth) * 100;
      track.style.transform = `translateX(calc(-${indice * 100}% + ${porcentaje}%))`;
    }
  };

  const terminarArrastre = () => {
    if (!arrastrando) return;
    arrastrando = false;
    if (zoomed) return;

    const umbral = box.offsetWidth * 0.18;
    if (totalSlides > 1) {
      if (deltaX < -umbral && indice < totalSlides - 1) indice++;
      else if (deltaX > umbral && indice > 0) indice--;
    }
    actualizarVista();
  };

  box.addEventListener("touchstart", (e) => iniciarArrastre(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  box.addEventListener("touchmove", (e) => {
    if (zoomed || Math.abs(e.touches[0].clientX - startX) > 10) e.preventDefault();
    moverArrastre(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });
  box.addEventListener("touchend", terminarArrastre);

  box.addEventListener("mousedown", (e) => {
    if (e.target.tagName === "BUTTON") return;
    iniciarArrastre(e.clientX, e.clientY);
  });
  window.addEventListener("mousemove", (e) => moverArrastre(e.clientX, e.clientY));
  window.addEventListener("mouseup", terminarArrastre);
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
  obtenerTallesDePrenda(p).forEach(t => {
    const disp = p.stock && p.stock[t] !== undefined ? p.stock[t] : 10;
    if (disp > 0) sumarAlCarrito(id, t, 1, false);
  });
  actualizarCarritoUI();
  document.getElementById("productModal").classList.add("hidden");
  abrirCarrito();
}

function sumarAlCarrito(id, talle, cantidad, abrir = true) {
  if (!usuarioActual) { pedirLoginParaComprar(); return; }
  const p = productos.find(x => x.id === id);
  if (!p) return;
  const stockDisp = p.stock && p.stock[talle] !== undefined ? p.stock[talle] : 10;
  const existente = carrito.find(item => item.id === id && item.talle === talle);
  const nuevaCant = (existente ? existente.cantidad : 0) + cantidad;
  if (nuevaCant > stockDisp) { alert(`Solo quedan ${stockDisp} unidades disponibles en talle ${talle}.`); return; }

  const fotoPrincipal = (Array.isArray(p.imagenes) && p.imagenes[0]) ? p.imagenes[0] : p.imagen;
  if (existente) existente.cantidad = nuevaCant;
  else carrito.push({ id: p.id, nombre: p.nombre, talle, precio: p.precio, imagen: fotoPrincipal, cantidad });

  localStorage.setItem("carrito_morena", JSON.stringify(carrito));
  actualizarCarritoUI();
  if (abrir) abrirCarrito();
}

function cambiarCantidad(index, delta) {
  const item = carrito[index];
  const prod = productos.find(p => p.id === item.id);
  const maxStock = prod && prod.stock && prod.stock[item.talle] !== undefined ? prod.stock[item.talle] : 100000;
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

// ================= PANEL ADMIN (SUBIR HASTA 10 FOTOS Y BORRAR PRENDAS) =================
function comprimirImagenArchivo(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxAncho = 800;
        const escala = Math.min(1, maxAncho / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderAdminPreviews() {
  const cont = document.getElementById("admPreviewList");
  const countEl = document.getElementById("admPhotoCount");
  if (countEl) countEl.textContent = `Fotos cargadas: ${imagenesSubidasBase64.length} / ${CONFIG.maxFotosPorPrenda}`;
  if (!cont) return;

  cont.innerHTML = imagenesSubidasBase64.map((src, idx) => `
    <div style="position:relative;width:74px;height:74px;">
      <img src="${src}" alt="Foto ${idx + 1}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;border:1px solid #ccc;" />
      <span style="position:absolute;bottom:2px;left:4px;background:rgba(0,0,0,0.7);color:#fff;font-size:10px;padding:1px 5px;border-radius:4px;">#${idx + 1}</span>
      <button type="button" onclick="quitarFotoAdmin(${idx})" style="position:absolute;top:-6px;right:-6px;background:#d93025;color:#fff;border:none;width:20px;height:20px;border-radius:50%;font-size:11px;cursor:pointer;">✕</button>
    </div>
  `).join("");
}

function quitarFotoAdmin(idx) {
  imagenesSubidasBase64.splice(idx, 1);
  renderAdminPreviews();
}

function renderAdminListaProductos() {
  const cont = document.getElementById("adminProductList");
  if (!cont) return;
  if (productos.length === 0) {
    cont.innerHTML = `<p class="muted">No hay prendas cargadas todavía.</p>`;
    return;
  }

  cont.innerHTML = productos.map(p => {
    const cantFotos = Array.isArray(p.imagenes) && p.imagenes.length ? p.imagenes.length : 1;
    const rango = (p.grupo || "jeans") === "jeans" ? "36-48" : "1-5";
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px;border:1px solid #e2e2e2;border-radius:8px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <img src="${p.imagen}" alt="${p.nombre}" style="width:46px;height:46px;object-fit:cover;border-radius:6px;flex-shrink:0;" />
          <div style="min-width:0;">
            <strong style="display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.nombre}</strong>
            <span style="font-size:12px;color:#666;">${formatoPeso(p.precio)} • Talles ${rango} • ${cantFotos} foto${cantFotos > 1 ? "s" : ""}</span>
          </div>
        </div>
        <button type="button" onclick="borrarProducto('${p.id}')" style="background:#d93025;color:#fff;border:none;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;flex-shrink:0;">
          🗑 Borrar
        </button>
      </div>
    `;
  }).join("");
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

  document.querySelectorAll(".line-tab").forEach(tab => {
    tab.addEventListener("click", () => aplicarFiltros(tab.dataset.grupo, "todos"));
  });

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
    out.textContent = `👉 Tu talle de Jean recomendado es: ${talle}`;
  });

  // Sincroniza subcategoría por defecto al cambiar de línea en el Admin
  const admGrupoSel = document.getElementById("admGrupo");
  const admCatSel = document.getElementById("admCat");
  if (admGrupoSel && admCatSel) {
    admGrupoSel.addEventListener("change", () => {
      if (admGrupoSel.value === "jeans") admCatSel.value = "mom";
      else if (admGrupoSel.value === "tela") admCatSel.value = "poplin";
      else if (admGrupoSel.value === "remeras") admCatSel.value = "remera-lisa";
    });
  }

  document.getElementById("adminBtn").addEventListener("click", () => {
    if (!esAdmin()) return;
    renderAdminListaProductos();
    renderAdminPreviews();
    document.getElementById("adminModal").classList.remove("hidden");
  });
  document.getElementById("closeAdminModal").addEventListener("click", () => {
    document.getElementById("adminModal").classList.add("hidden");
  });

  // Selección de hasta 10 fotos desde galería o PC
  const filesInput = document.getElementById("admFiles");
  if (filesInput) {
    filesInput.addEventListener("change", async (e) => {
      const archivos = Array.from(e.target.files || []);
      if (!archivos.length) return;

      const disponibles = CONFIG.maxFotosPorPrenda - imagenesSubidasBase64.length;
      if (disponibles <= 0) {
        alert(`Ya cargaste el máximo de ${CONFIG.maxFotosPorPrenda} fotos. Borrá alguna con la ✕ si querés cambiarla.`);
        e.target.value = "";
        return;
      }

      if (archivos.length > disponibles) {
        alert(`Solo se agregarán ${disponibles} foto${disponibles > 1 ? "s" : ""} para completar el límite de ${CONFIG.maxFotosPorPrenda}.`);
      }

      for (const file of archivos.slice(0, disponibles)) {
        const b64 = await comprimirImagenArchivo(file);
        imagenesSubidasBase64.push(b64);
      }

      e.target.value = "";
      renderAdminPreviews();
    });
  }

  // Guardar nueva prenda con los talles correspondientes a su línea
  document.getElementById("adminForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!esAdmin()) return;

    const rutasManuales = document.getElementById("admImg").value
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    const listaImagenes = imagenesSubidasBase64.length > 0
      ? [...imagenesSubidasBase64]
      : rutasManuales.slice(0, CONFIG.maxFotosPorPrenda);

    if (listaImagenes.length === 0) {
      alert(`Elegí al menos 1 foto de tu galería (hasta ${CONFIG.maxFotosPorPrenda}) o pegá una ruta de imagen.`);
      return;
    }

    const grupoSel = document.getElementById("admGrupo").value;
    const stockSegunLinea = grupoSel === "jeans"
      ? { "36": 10, "38": 12, "40": 12, "42": 10, "44": 8, "46": 6, "48": 4 }
      : { "1": 10, "2": 12, "3": 12, "4": 10, "5": 8 };

    const nuevo = {
      id: `${grupoSel}-${Date.now().toString().slice(-5)}`,
      nombre: document.getElementById("admNombre").value.trim(),
      grupo: grupoSel,
      categoria: document.getElementById("admCat").value,
      precio: parseInt(document.getElementById("admPrecio").value, 10),
      etiqueta: "NUEVO",
      imagen: listaImagenes[0],
      imagenes: listaImagenes,
      video: document.getElementById("admVid").value.trim(),
      descripcion: document.getElementById("admDesc").value.trim() || "Confección mujer MORENA STYLES calidad premium.",
      stock: stockSegunLinea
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
      msgBox.textContent = `✅ Prenda publicada con ${listaImagenes.length} foto${listaImagenes.length > 1 ? "s" : ""}.`;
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
    imagenesSubidasBase64 = [];
    renderAdminPreviews();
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
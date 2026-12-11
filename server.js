const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json({ limit: "35mb" }));
app.use(express.static("."));

const ADMIN_EMAIL = "andysandovalruiz@gmail.com";
const MAX_FOTOS = 10;

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/morena_styles";

function esAdmin(req) {
  return (req.headers["x-admin-email"] || "").trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

function crearStockPorDefecto(grupo) {
  if (grupo === "jeans") {
    return { "36": 10, "38": 12, "40": 12, "42": 10, "44": 8, "46": 6, "48": 4 };
  }
  // Pantalón Poplin/Fibrana/Tela y Remeras Algodón Peinado: talles 1 al 5
  return { "1": 10, "2": 12, "3": 12, "4": 10, "5": 8 };
}

function normalizarStockSegunGrupo(grupo, stockRaw) {
  const s = stockRaw || {};
  if (grupo === "jeans") {
    return {
      "36": Number(s["36"] ?? 10),
      "38": Number(s["38"] ?? 12),
      "40": Number(s["40"] ?? 12),
      "42": Number(s["42"] ?? 10),
      "44": Number(s["44"] ?? 8),
      "46": Number(s["46"] ?? 6),
      "48": Number(s["48"] ?? 4)
    };
  }
  return {
    "1": Number(s["1"] ?? 10),
    "2": Number(s["2"] ?? 12),
    "3": Number(s["3"] ?? 12),
    "4": Number(s["4"] ?? 10),
    "5": Number(s["5"] ?? 8)
  };
}

// ================= MODELOS DE MONGODB =================

const clienteSchema = new mongoose.Schema({
  google_id: { type: String, required: true, unique: true },
  nombre: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  foto_url: String,
  cantidad_ingresos: { type: Number, default: 1 },
  primer_ingreso: { type: Date, default: Date.now },
  ultimo_ingreso: { type: Date, default: Date.now }
});

const productoSchema = new mongoose.Schema({
  codigo: { type: String, required: true, unique: true },
  nombre: { type: String, required: true },
  grupo: { type: String, enum: ["jeans", "tela", "remeras"], default: "jeans" },
  categoria: { type: String, required: true },
  precio: { type: Number, required: true },
  etiqueta: String,
  imagen_url: { type: String, required: true },
  imagenes: { type: [String], default: [] },
  video_url: { type: String, default: "" },
  descripcion: String,
  activo: { type: Boolean, default: true },
  stock: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

const historialStockSchema = new mongoose.Schema({
  codigo_producto: String,
  nombre_producto: String,
  talle: String,
  tipo: { type: String, enum: ["VENTA", "REPOSICION", "CANCELACION"], required: true },
  cantidad: Number,
  stock_resultante: Number,
  fecha: { type: Date, default: Date.now }
});

const pedidoSchema = new mongoose.Schema({
  cliente_nombre: { type: String, required: true },
  cliente_email: { type: String, required: true },
  zona_caba: { type: String, required: true },
  total_unidades: { type: Number, required: true },
  subtotal: { type: Number, required: true },
  costo_envio: { type: Number, required: true },
  total_final: { type: Number, required: true },
  estado: { type: String, enum: ["PENDIENTE", "PAGADO", "ENVIADO", "CANCELADO"], default: "PENDIENTE" },
  items: [
    {
      codigo: String,
      nombre: String,
      talle: String,
      cantidad: Number,
      precio_unitario: Number
    }
  ],
  fecha_pedido: { type: Date, default: Date.now }
});

const Cliente = mongoose.model("Cliente", clienteSchema);
const Producto = mongoose.model("Producto", productoSchema);
const HistorialStock = mongoose.model("HistorialStock", historialStockSchema);
const Pedido = mongoose.model("Pedido", pedidoSchema);

// ================= CARGA INICIAL AUTOMÁTICA =================
async function cargarCatalogoInicialSiEstaVacio() {
  const cantidad = await Producto.countDocuments();
  if (cantidad > 0) return;

  try {
    const rutaJson = path.join(__dirname, "DATA", "productos.json");
    const raw = fs.readFileSync(rutaJson, "utf-8");
    const lista = JSON.parse(raw);

    const docs = lista.map(p => {
      const grupo = p.grupo || "jeans";
      return {
        codigo: p.id,
        nombre: p.nombre,
        grupo,
        categoria: p.categoria,
        precio: p.precio,
        etiqueta: p.etiqueta,
        imagen_url: p.imagen,
        imagenes: Array.isArray(p.imagenes) && p.imagenes.length ? p.imagenes.slice(0, MAX_FOTOS) : [p.imagen],
        video_url: p.video || "",
        descripcion: p.descripcion,
        stock: normalizarStockSegunGrupo(grupo, p.stock)
      };
    });

    await Producto.insertMany(docs);
    console.log("Catálogo inicial cargado automáticamente en MongoDB.");
  } catch (err) {
    console.warn("No se pudo precargar DATA/productos.json:", err.message);
  }
}

// ================= RUTAS DE LA API =================

app.post("/api/auth/google", async (req, res) => {
  try {
    const { google_id, nombre, email, foto } = req.body;
    await Cliente.findOneAndUpdate(
      { email: email.toLowerCase() },
      {
        $set: { google_id, nombre, foto_url: foto, ultimo_ingreso: new Date() },$inc: { cantidad_ingresos: 1 }
      },
      { upsert: true, new: true }
    );
    res.json({ ok: true, esAdmin: email.toLowerCase() === ADMIN_EMAIL.toLowerCase() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/productos", async (req, res) => {
  try {
    const prods = await Producto.find({ activo: true }).sort({ createdAt: -1 });
    const resultado = prods.map(p => {
      const grupo = p.grupo || "jeans";
      const listaImgs = Array.isArray(p.imagenes) && p.imagenes.length > 0
        ? p.imagenes
        : (p.imagen_url ? [p.imagen_url] : []);
      return {
        id: p.codigo,
        nombre: p.nombre,
        grupo,
        categoria: p.categoria,
        precio: p.precio,
        etiqueta: p.etiqueta,
        imagen: listaImgs[0] || "",
        imagenes: listaImgs,
        video: p.video_url || "",
        descripcion: p.descripcion,
        stock: normalizarStockSegunGrupo(grupo, p.stock)
      };
    });
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/productos", async (req, res) => {
  if (!esAdmin(req)) {
    return res.status(403).json({ error: "Acceso denegado: solo el administrador puede publicar." });
  }

  try {
    const { id, nombre, grupo, categoria, precio, etiqueta, imagen, imagenes, video, descripcion, stock } = req.body;
    const grupoFinal = ["jeans", "tela", "remeras"].includes(grupo) ? grupo : "jeans";
    const listaImgs = Array.isArray(imagenes) && imagenes.length > 0
      ? imagenes.slice(0, MAX_FOTOS)
      : (imagen ? [imagen] : []);

    if (listaImgs.length === 0) {
      return res.status(400).json({ error: "Debés cargar al menos 1 foto de la prenda." });
    }

    const stockFinal = stock && Object.keys(stock).length
      ? normalizarStockSegunGrupo(grupoFinal, stock)
      : crearStockPorDefecto(grupoFinal);

    await Producto.create({
      codigo: id || `${grupoFinal}-${Date.now()}`,
      nombre,
      grupo: grupoFinal,
      categoria,
      precio: Number(precio),
      etiqueta: etiqueta || "NUEVO",
      imagen_url: listaImgs[0],
      imagenes: listaImgs,
      video_url: video || "",
      descripcion: descripcion || "",
      stock: stockFinal
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/productos/:id", async (req, res) => {
  if (!esAdmin(req)) {
    return res.status(403).json({ error: "Acceso denegado: solo el administrador puede borrar." });
  }

  try {
    const eliminado = await Producto.findOneAndDelete({ codigo: req.params.id });
    if (!eliminado) {
      return res.status(404).json({ error: "Prenda no encontrada." });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/pedidos", async (req, res) => {
  const { email_cliente, nombre_cliente, zona, costo_envio, subtotal, total_unidades, items } = req.body;

  if (total_unidades <= 10) {
    return res.status(400).json({ error: "El pedido debe superar las 10 prendas para envío en CABA." });
  }

  const descontados = [];

  try {
    for (const item of items) {
      const campoStock = `stock.${item.talle}`;
      const actualizado = await Producto.findOneAndUpdate(
        { codigo: item.id, [campoStock]: { $gte: item.cantidad } },
        { $inc: { [campoStock]: -item.cantidad } },
        { new: true }
      );

      if (!actualizado) {
        throw new Error(`Stock insuficiente para ${item.nombre} en talle ${item.talle}.`);
      }

      descontados.push({
        codigo: item.id,
        nombre: item.nombre,
        talle: item.talle,
        cantidad: item.cantidad,
        stock_restante: actualizado.stock[item.talle]
      });
    }

    const nuevoPedido = await Pedido.create({
      cliente_nombre: nombre_cliente,
      cliente_email: email_cliente,
      zona_caba: zona,
      total_unidades,
      subtotal,
      costo_envio,
      total_final: subtotal + costo_envio,
      items: items.map(i => ({
        codigo: i.id,
        nombre: i.nombre,
        talle: i.talle,
        cantidad: i.cantidad,
        precio_unitario: i.precio
      }))
    });

    await HistorialStock.insertMany(
      descontados.map(d => ({
        codigo_producto: d.codigo,
        nombre_producto: d.nombre,
        talle: d.talle,
        tipo: "VENTA",
        cantidad: -d.cantidad,
        stock_resultante: d.stock_restante
      }))
    );

    res.json({ ok: true, id_pedido: nuevoPedido._id });
  } catch (err) {
    for (const rev of descontados) {
      await Producto.updateOne(
        { codigo: rev.codigo },
        { $inc: { [`stock.${rev.talle}`]: rev.cantidad } }
      );
    }
    res.status(400).json({ error: err.message });
  }
});

// ================= CONEXIÓN Y ARRANQUE =================
const PORT = process.env.PORT || 3000;

mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log("Conectado a MongoDB correctamente.");
    await cargarCatalogoInicialSiEstaVacio();
    app.listen(PORT, () => console.log(`MORENA STYLES funcionando en http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error("Error conectando a MongoDB:", err.message);
  });
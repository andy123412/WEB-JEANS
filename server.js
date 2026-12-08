const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("."));

// [EDITAR ACÁ] Tu correo Gmail dueño (el único autorizado para el panel Admin)
const ADMIN_EMAIL = "andysandovalruiz@gmail.com";

// Link de conexión: toma el de Render/Atlas en producción o usa MongoDB local si probás en tu PC
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/morena_styles";

// ================= MODELOS DE MONGODB (COLECCIONES) =================

// 1. Clientes registrados con Google
const clienteSchema = new mongoose.Schema({
  google_id: { type: String, required: true, unique: true },
  nombre: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  foto_url: String,
  cantidad_ingresos: { type: Number, default: 1 },
  primer_ingreso: { type: Date, default: Date.now },
  ultimo_ingreso: { type: Date, default: Date.now }
});

// 2. Catálogo de Jeans y Pantalones de Tela (talles 36 al 48)
const productoSchema = new mongoose.Schema({
  codigo: { type: String, required: true, unique: true },
  nombre: { type: String, required: true },
  grupo: { type: String, enum: ["jeans", "tela"], default: "jeans" },
  categoria: { type: String, required: true },
  precio: { type: Number, required: true },
  etiqueta: String,
  imagen_url: { type: String, required: true },
  video_url: { type: String, default: "" },
  descripcion: String,
  activo: { type: Boolean, default: true },
  stock: {
    "36": { type: Number, default: 0 },
    "38": { type: Number, default: 0 },
    "40": { type: Number, default: 0 },
    "42": { type: Number, default: 0 },
    "44": { type: Number, default: 0 },
    "46": { type: Number, default: 0 },
    "48": { type: Number, default: 0 }
  }
}, { timestamps: true });

// 3. Historial de movimientos de stock
const historialStockSchema = new mongoose.Schema({
  codigo_producto: String,
  nombre_producto: String,
  talle: String,
  tipo: { type: String, enum: ["VENTA", "REPOSICION", "CANCELACION"], required: true },
  cantidad: Number,
  stock_resultante: Number,
  fecha: { type: Date, default: Date.now }
});

// 4. Pedidos mayoristas CABA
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

// ================= CARGA INICIAL AUTOMÁTICA DESDE productos.json =================
async function cargarCatalogoInicialSiEstaVacio() {
  const cantidad = await Producto.countDocuments();
  if (cantidad > 0) return;

  try {
    const rutaJson = path.join(__dirname, "DATA", "productos.json");
    const raw = fs.readFileSync(rutaJson, "utf-8");
    const lista = JSON.parse(raw);

    const docs = lista.map(p => ({
      codigo: p.id,
      nombre: p.nombre,
      grupo: p.grupo || "jeans",
      categoria: p.categoria,
      precio: p.precio,
      etiqueta: p.etiqueta,
      imagen_url: p.imagen,
      video_url: p.video || "",
      descripcion: p.descripcion,
      stock: p.stock
    }));

    await Producto.insertMany(docs);
    console.log("Catálogo inicial cargado automáticamente en MongoDB.");
  } catch (err) {
    console.warn("No se pudo precargar DATA/productos.json:", err.message);
  }
}

// ================= RUTAS DE LA API =================

// 1. Registrar o actualizar cliente que entra con Google
app.post("/api/auth/google", async (req, res) => {
  try {
    const { google_id, nombre, email, foto } = req.body;
    await Cliente.findOneAndUpdate(
      { email: email.toLowerCase() },
      {
        $set: { google_id, nombre, foto_url: foto, ultimo_ingreso: new Date() },
        $inc: { cantidad_ingresos: 1 }
      },
      { upsert: true, new: true }
    );
    res.json({ ok: true, esAdmin: email.toLowerCase() === ADMIN_EMAIL.toLowerCase() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Obtener todos los productos activos con su stock en vivo
app.get("/api/productos", async (req, res) => {
  try {
    const prods = await Producto.find({ activo: true }).sort({ createdAt: -1 });
    const resultado = prods.map(p => ({
      id: p.codigo,
      nombre: p.nombre,
      grupo: p.grupo,
      categoria: p.categoria,
      precio: p.precio,
      etiqueta: p.etiqueta,
      imagen: p.imagen_url,
      video: p.video_url || "",
      descripcion: p.descripcion,
      stock: p.stock
    }));
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Crear nuevo producto desde el Panel Admin (solo dueño)
app.post("/api/productos", async (req, res) => {
  if ((req.headers["x-admin-email"] || "").toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return res.status(403).json({ error: "Acceso denegado: no sos el administrador." });
  }

  try {
    const { id, nombre, grupo, categoria, precio, etiqueta, imagen, video, descripcion, stock } = req.body;
    const stockLimpio = { ...stock };
    delete stockLimpio["34"]; // Asegura que nunca exista talle 34

    await Producto.create({
      codigo: id,
      nombre,
      grupo: grupo || "jeans",
      categoria,
      precio,
      etiqueta,
      imagen_url: imagen,
      video_url: video || "",
      descripcion,
      stock: stockLimpio
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Registrar pedido, validar (>10 prendas) y descontar stock atómicamente
app.post("/api/pedidos", async (req, res) => {
  const { email_cliente, nombre_cliente, zona, costo_envio, subtotal, total_unidades, items } = req.body;

  if (total_unidades <= 10) {
    return res.status(400).json({ error: "El pedido debe superar las 10 prendas para envío en CABA." });
  }

  const descontados = [];

  try {
    // Descuenta cada prenda solo si hay stock suficiente en ese talle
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

    // Guarda el pedido confirmado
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

    // Registra auditoría de stock (equivalente al trigger de historial)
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
    // Si falló algún talle a mitad del pedido, devuelve el stock ya descontado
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
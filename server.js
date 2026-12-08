const express = require("express");
const mysql = require("mysql2/promise");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("."));

const ADMIN_EMAIL = "andysandovalruiz@gmail.com";

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "denim_femme_db"
});

app.post("/api/auth/google", async (req, res) => {
  try {
    const { google_id, nombre, email, foto } = req.body;
    await pool.query(
      `INSERT INTO clientes_google (google_id, nombre, email, foto_url)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         nombre = VALUES(nombre),
         foto_url = VALUES(foto_url),
         cantidad_ingresos = cantidad_ingresos + 1`,
      [google_id, nombre, email, foto]
    );
    res.json({ ok: true, esAdmin: email.toLowerCase() === ADMIN_EMAIL.toLowerCase() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/productos", async (req, res) => {
  try {
    const [prods] = await pool.query("SELECT * FROM productos WHERE activo = 1 ORDER BY id_producto DESC");
    const [stocks] = await pool.query("SELECT * FROM variantes_stock");

    const resultado = prods.map(p => {
      const mapaStock = {};
      stocks.filter(s => s.id_producto === p.id_producto).forEach(s => { mapaStock[s.talle] = s.stock_actual; });
      return {
        id: p.codigo,
        nombre: p.nombre,
        grupo: p.grupo || "jeans",
        categoria: p.categoria,
        precio: Number(p.precio),
        etiqueta: p.etiqueta,
        imagen: p.imagen_url,
        video: p.video_url || "",
        descripcion: p.descripcion,
        stock: mapaStock
      };
    });
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/productos", async (req, res) => {
  if ((req.headers["x-admin-email"] || "").toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return res.status(403).json({ error: "Acceso denegado." });
  }
  try {
    const { id, nombre, grupo, categoria, precio, etiqueta, imagen, video, descripcion, stock } = req.body;
    const [ins] = await pool.query(
      "INSERT INTO productos (codigo, nombre, grupo, categoria, precio, etiqueta, imagen_url, video_url, descripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, nombre, grupo || "jeans", categoria, precio, etiqueta, imagen, video, descripcion]
    );
    for (const [talle, cant] of Object.entries(stock)) {
      if (talle === "34") continue;
      await pool.query("INSERT INTO variantes_stock (id_producto, talle, stock_actual) VALUES (?, ?, ?)", [ins.insertId, talle, cant]);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/pedidos", async (req, res) => {
  const { email_cliente, nombre_cliente, zona, costo_envio, subtotal, total_unidades, items } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [ped] = await conn.query(
      `INSERT INTO pedidos (cliente_nombre, cliente_whatsapp, direccion_caba, id_zona, total_unidades, subtotal, costo_envio, total_final)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
      [nombre_cliente, email_cliente, zona, total_unidades, subtotal, costo_envio, subtotal + costo_envio]
    );
    for (const item of items) {
      const [[variante]] = await conn.query(
        `SELECT vs.id_variante FROM variantes_stock vs
         INNER JOIN productos p ON p.id_producto = vs.id_producto
         WHERE p.codigo = ? AND vs.talle = ?`,
        [item.id, item.talle]
      );
      if (variante) {
        await conn.query(
          "INSERT INTO detalle_pedidos (id_pedido, id_variante, cantidad, precio_unitario) VALUES (?, ?, ?, ?)",
          [ped.insertId, variante.id_variante, item.cantidad, item.precio]
        );
      }
    }
    await conn.commit();
    res.json({ ok: true, id_pedido: ped.insertId });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`MORENA STYLES funcionando en http://localhost:${PORT}`));
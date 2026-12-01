CREATE DATABASE IF NOT EXISTS denim_femme_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE denim_femme_db;

-- 1. USUARIOS ADMINISTRADORES
CREATE TABLE usuarios_admin (
  id_admin INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  rol ENUM('SUPERADMIN', 'EDITOR') DEFAULT 'SUPERADMIN',
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. CATÁLOGO DE JEANS
CREATE TABLE productos (
  id_producto INT AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(30) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  categoria ENUM('mom', 'wide', 'oxford', 'shorts') NOT NULL,
  precio DECIMAL(10,2) NOT NULL,
  etiqueta VARCHAR(30),
  imagen_url VARCHAR(255) NOT NULL,
  video_url VARCHAR(255),
  descripcion TEXT,
  activo TINYINT(1) DEFAULT 1,
  actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 3. STOCK POR TALLE (EL CORAZÓN DEL INVENTARIO)
CREATE TABLE variantes_stock (
  id_variante INT AUTO_INCREMENT PRIMARY KEY,
  id_producto INT NOT NULL,
  talle ENUM('34','36','38','40','42','44','46','48') NOT NULL,
  stock_actual INT NOT NULL DEFAULT 0,
  stock_minimo INT NOT NULL DEFAULT 3,
  UNIQUE KEY uk_prod_talle (id_producto, talle),
  FOREIGN KEY (id_producto) REFERENCES productos(id_producto) ON DELETE CASCADE
);

-- 4. ZONAS DE ENVÍO EXCLUSIVAS CABA
CREATE TABLE zonas_envio_caba (
  id_zona INT AUTO_INCREMENT PRIMARY KEY,
  nombre_zona VARCHAR(100) NOT NULL,
  barrios VARCHAR(255) NOT NULL,
  costo_envio DECIMAL(10,2) NOT NULL
);

-- 5. PEDIDOS Y DETALLE
CREATE TABLE pedidos (
  id_pedido INT AUTO_INCREMENT PRIMARY KEY,
  cliente_nombre VARCHAR(100) NOT NULL,
  cliente_whatsapp VARCHAR(30) NOT NULL,
  direccion_caba VARCHAR(180) NOT NULL,
  id_zona INT NOT NULL,
  total_unidades INT NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  costo_envio DECIMAL(10,2) NOT NULL,
  total_final DECIMAL(12,2) NOT NULL,
  estado ENUM('PENDIENTE','PAGADO','ENVIADO','CANCELADO') DEFAULT 'PENDIENTE',
  fecha_pedido TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_zona) REFERENCES zonas_envio_caba(id_zona)
);

CREATE TABLE detalle_pedidos (
  id_detalle INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido INT NOT NULL,
  id_variante INT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (id_pedido) REFERENCES pedidos(id_pedido) ON DELETE CASCADE,
  FOREIGN KEY (id_variante) REFERENCES variantes_stock(id_variante)
);

-- 6. AUDITORÍA DE MOVIMIENTOS DE STOCK EN TIEMPO REAL
CREATE TABLE historial_stock (
  id_mov INT AUTO_INCREMENT PRIMARY KEY,
  id_variante INT NOT NULL,
  tipo ENUM('VENTA', 'REPOSICION', 'CANCELACION', 'AJUSTE_ADMIN') NOT NULL,
  cantidad INT NOT NULL,
  stock_resultante INT NOT NULL,
  fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_variante) REFERENCES variantes_stock(id_variante)
);

-- ================= TRIGGERS EN TIEMPO VIVO =================
DELIMITER //

-- TRIGGER 1: Impide vender si no hay stock suficiente en ese talle
CREATE TRIGGER trg_validar_stock_antes_venta
BEFORE INSERT ON detalle_pedidos
FOR EACH ROW
BEGIN
  DECLARE v_stock INT;
  SELECT stock_actual INTO v_stock
  FROM variantes_stock
  WHERE id_variante = NEW.id_variante
  FOR UPDATE;

  IF v_stock < NEW.cantidad THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Stock insuficiente para el talle seleccionado.';
  END IF;
END //

-- TRIGGER 2: Descuenta stock automáticamente y guarda historial al vender
CREATE TRIGGER trg_descontar_stock_vivo
AFTER INSERT ON detalle_pedidos
FOR EACH ROW
BEGIN
  DECLARE v_nuevo_stock INT;

  UPDATE variantes_stock
  SET stock_actual = stock_actual - NEW.cantidad
  WHERE id_variante = NEW.id_variante;

  SELECT stock_actual INTO v_nuevo_stock
  FROM variantes_stock
  WHERE id_variante = NEW.id_variante;

  INSERT INTO historial_stock (id_variante, tipo, cantidad, stock_resultante)
  VALUES (NEW.id_variante, 'VENTA', -NEW.cantidad, v_nuevo_stock);
END //

-- TRIGGER 3: Si un pedido pasa a CANCELADO, devuelve todo el stock solo
CREATE TRIGGER trg_reponer_stock_cancelacion
AFTER UPDATE ON pedidos
FOR EACH ROW
BEGIN
  IF OLD.estado <> 'CANCELADO' AND NEW.estado = 'CANCELADO' THEN
    UPDATE variantes_stock vs
    INNER JOIN detalle_pedidos dp ON dp.id_variante = vs.id_variante
    SET vs.stock_actual = vs.stock_actual + dp.cantidad
    WHERE dp.id_pedido = NEW.id_pedido;

    INSERT INTO historial_stock (id_variante, tipo, cantidad, stock_resultante)
    SELECT dp.id_variante, 'CANCELACION', dp.cantidad, vs.stock_actual
    FROM detalle_pedidos dp
    INNER JOIN variantes_stock vs ON vs.id_variante = dp.id_variante
    WHERE dp.id_pedido = NEW.id_pedido;
  END IF;
END //

-- PROCEDIMIENTO ALMACENADO: Valida mínimo de 10 unidades antes de crear pedido
CREATE PROCEDURE sp_crear_pedido_caba (
  IN p_nombre VARCHAR(100),
  IN p_whatsapp VARCHAR(30),
  IN p_direccion VARCHAR(180),
  IN p_id_zona INT,
  IN p_total_unidades INT,
  IN p_subtotal DECIMAL(12,2),
  OUT p_id_pedido INT
)
BEGIN
  DECLARE v_envio DECIMAL(10,2);

  IF p_total_unidades < 10 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'El pedido mínimo para envíos en CABA es de 10 jeans.';
  END IF;

  SELECT costo_envio INTO v_envio FROM zonas_envio_caba WHERE id_zona = p_id_zona;

  INSERT INTO pedidos (
    cliente_nombre, cliente_whatsapp, direccion_caba, id_zona,
    total_unidades, subtotal, costo_envio, total_final
  )
  VALUES (
    p_nombre, p_whatsapp, p_direccion, p_id_zona,
    p_total_unidades, p_subtotal, v_envio, p_subtotal + v_envio
  );

  SET p_id_pedido = LAST_INSERT_ID();
END //

DELIMITER ;

-- ================= VISTAS PARA TU PANEL ADMIN =================

-- Vista 1: Catálogo vivo con stock total por modelo
CREATE OR REPLACE VIEW vista_catalogo_vivo AS
SELECT
  p.id_producto, p.codigo, p.nombre, p.categoria, p.precio,
  SUM(vs.stock_actual) AS stock_total,
  p.imagen_url, p.video_url
FROM productos p
LEFT JOIN variantes_stock vs ON vs.id_producto = p.id_producto
WHERE p.activo = 1
GROUP BY p.id_producto;

-- Vista 2: Alertas de stock crítico (talles que se están quedando sin prendas)
CREATE OR REPLACE VIEW vista_stock_critico AS
SELECT
  p.codigo, p.nombre, vs.talle, vs.stock_actual, vs.stock_minimo
FROM variantes_stock vs
INNER JOIN productos p ON p.id_producto = vs.id_producto
WHERE vs.stock_actual <= vs.stock_minimo
ORDER BY vs.stock_actual ASC;

-- Vista 3: Facturación agrupada por zona de CABA
CREATE OR REPLACE VIEW vista_ventas_caba AS
SELECT
  z.nombre_zona,
  COUNT(pe.id_pedido) AS cantidad_pedidos,
  SUM(pe.total_unidades) AS jeans_vendidos,
  SUM(pe.total_final) AS recaudacion_total
FROM pedidos pe
INNER JOIN zonas_envio_caba z ON z.id_zona = pe.id_zona
WHERE pe.estado <> 'CANCELADO'
GROUP BY z.id_zona;

-- Datos iniciales de zonas CABA
INSERT INTO zonas_envio_caba (nombre_zona, barrios, costo_envio) VALUES
('Retiro Showroom', 'Flores', 0.00),
('CABA Zona 1', 'Flores, Caballito, Almagro, Boedo', 4500.00),
('CABA Zona 2', 'Palermo, Recoleta, Belgrano, Colegiales', 5500.00),
('CABA Zona 3', 'Microcentro, San Telmo, Puerto Madero', 5800.00),
('CABA Zona 4', 'Devoto, Villa Urquiza, Liniers, Mataderos, Barracas', 6500.00);
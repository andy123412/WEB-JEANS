CREATE DATABASE IF NOT EXISTS denim_femme_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE denim_femme_db;

CREATE TABLE IF NOT EXISTS clientes_google (
  id_cliente INT AUTO_INCREMENT PRIMARY KEY,
  google_id VARCHAR(100) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  foto_url VARCHAR(255),
  cantidad_ingresos INT DEFAULT 1,
  primer_ingreso TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ultimo_ingreso TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS productos (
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

CREATE TABLE IF NOT EXISTS variantes_stock (
  id_variante INT AUTO_INCREMENT PRIMARY KEY,
  id_producto INT NOT NULL,
  talle ENUM('34','36','38','40','42','44','46','48') NOT NULL,
  stock_actual INT NOT NULL DEFAULT 0,
  stock_minimo INT NOT NULL DEFAULT 3,
  UNIQUE KEY uk_prod_talle (id_producto, talle),
  FOREIGN KEY (id_producto) REFERENCES productos(id_producto) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS zonas_envio_caba (
  id_zona INT AUTO_INCREMENT PRIMARY KEY,
  nombre_zona VARCHAR(100) NOT NULL,
  barrios VARCHAR(255) NOT NULL,
  costo_envio DECIMAL(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS pedidos (
  id_pedido INT AUTO_INCREMENT PRIMARY KEY,
  cliente_nombre VARCHAR(100) NOT NULL,
  cliente_whatsapp VARCHAR(120) NOT NULL,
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

CREATE TABLE IF NOT EXISTS detalle_pedidos (
  id_detalle INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido INT NOT NULL,
  id_variante INT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (id_pedido) REFERENCES pedidos(id_pedido) ON DELETE CASCADE,
  FOREIGN KEY (id_variante) REFERENCES variantes_stock(id_variante)
);

CREATE TABLE IF NOT EXISTS historial_stock (
  id_mov INT AUTO_INCREMENT PRIMARY KEY,
  id_variante INT NOT NULL,
  tipo ENUM('VENTA', 'REPOSICION', 'CANCELACION', 'AJUSTE_ADMIN') NOT NULL,
  cantidad INT NOT NULL,
  stock_resultante INT NOT NULL,
  fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_variante) REFERENCES variantes_stock(id_variante)
);

DELIMITER //

CREATE TRIGGER trg_validar_stock_antes_venta
BEFORE INSERT ON detalle_pedidos
FOR EACH ROW
BEGIN
  DECLARE v_stock INT;
  SELECT stock_actual INTO v_stock FROM variantes_stock WHERE id_variante = NEW.id_variante FOR UPDATE;
  IF v_stock < NEW.cantidad THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Stock insuficiente para el talle seleccionado.';
  END IF;
END //

CREATE TRIGGER trg_descontar_stock_vivo
AFTER INSERT ON detalle_pedidos
FOR EACH ROW
BEGIN
  DECLARE v_nuevo_stock INT;
  UPDATE variantes_stock SET stock_actual = stock_actual - NEW.cantidad WHERE id_variante = NEW.id_variante;
  SELECT stock_actual INTO v_nuevo_stock FROM variantes_stock WHERE id_variante = NEW.id_variante;
  INSERT INTO historial_stock (id_variante, tipo, cantidad, stock_resultante)
  VALUES (NEW.id_variante, 'VENTA', -NEW.cantidad, v_nuevo_stock);
END //

CREATE TRIGGER trg_reponer_stock_cancelacion
AFTER UPDATE ON pedidos
FOR EACH ROW
BEGIN
  IF OLD.estado <> 'CANCELADO' AND NEW.estado = 'CANCELADO' THEN
    UPDATE variantes_stock vs
    INNER JOIN detalle_pedidos dp ON dp.id_variante = vs.id_variante
    SET vs.stock_actual = vs.stock_actual + dp.cantidad
    WHERE dp.id_pedido = NEW.id_pedido;
  END IF;
END //

DELIMITER ;

CREATE OR REPLACE VIEW vista_catalogo_vivo AS
SELECT p.id_producto, p.codigo, p.nombre, p.categoria, p.precio, SUM(vs.stock_actual) AS stock_total
FROM productos p
LEFT JOIN variantes_stock vs ON vs.id_producto = p.id_producto
WHERE p.activo = 1
GROUP BY p.id_producto;

CREATE OR REPLACE VIEW vista_stock_critico AS
SELECT p.codigo, p.nombre, vs.talle, vs.stock_actual
FROM variantes_stock vs
INNER JOIN productos p ON p.id_producto = vs.id_producto
WHERE vs.stock_actual <= vs.stock_minimo;

INSERT IGNORE INTO zonas_envio_caba (id_zona, nombre_zona, barrios, costo_envio) VALUES
(1, 'Retiro Showroom', 'Flores', 0.00),
(2, 'CABA Zona 1', 'Flores, Caballito, Almagro, Boedo', 4500.00),
(3, 'CABA Zona 2', 'Palermo, Recoleta, Belgrano, Colegiales', 5500.00),
(4, 'CABA Zona 3', 'Microcentro, San Telmo, Puerto Madero', 5800.00),
(5, 'CABA Zona 4', 'Devoto, Villa Urquiza, Liniers, Mataderos, Barracas', 6500.00);
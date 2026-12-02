-- Whopper King — ER base (compañero) + ajustes Cognito / Ley 1581
-- Sin contraseñas en BD. Cliente ligado a cognito_sub.

CREATE TABLE IF NOT EXISTS seleccionable (
   id_seleccionable     SERIAL PRIMARY KEY,
   tipo                 VARCHAR(30)  NOT NULL,
   nombre               VARCHAR(150) NOT NULL,
   precio               NUMERIC(10,2) NOT NULL,
   descripcion          TEXT,
   categoria            VARCHAR(100),
   subcategoria         VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS cliente (
   id_cliente           SERIAL PRIMARY KEY,
   cognito_sub          VARCHAR(64)  NOT NULL UNIQUE,
   correo               VARCHAR(150) NOT NULL UNIQUE,
   nombre               VARCHAR(100) NOT NULL,
   telefono             VARCHAR(20),
   creado_en            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS personal (
   id_personal          SERIAL PRIMARY KEY,
   cognito_sub          VARCHAR(64)  UNIQUE,
   nombre               VARCHAR(100) NOT NULL,
   correo               VARCHAR(150) NOT NULL UNIQUE,
   telefono             VARCHAR(20),
   rol                  VARCHAR(50)  NOT NULL
);

CREATE TABLE IF NOT EXISTS direccion (
   id_direccion         SERIAL PRIMARY KEY,
   nombre               VARCHAR(100) NOT NULL,
   direccion            VARCHAR(255) NOT NULL,
   barrio               VARCHAR(100),
   apartamento          VARCHAR(50),
   indicacion_adicional TEXT,
   predeterminado       BOOLEAN      NOT NULL DEFAULT FALSE,
   id_cliente           INT4         NOT NULL REFERENCES cliente (id_cliente) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS producto (
   id_producto          SERIAL PRIMARY KEY,
   tipo                 VARCHAR(20)  NOT NULL,
   id_seleccionable     INT4         NOT NULL REFERENCES seleccionable (id_seleccionable) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS combo (
   id_combo             SERIAL PRIMARY KEY,
   id_seleccionable     INT4         NOT NULL REFERENCES seleccionable (id_seleccionable) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS detalle_combo (
   id_combo             INT4 NOT NULL REFERENCES combo (id_combo) ON DELETE CASCADE ON UPDATE CASCADE,
   id_producto          INT4 NOT NULL REFERENCES producto (id_producto) ON DELETE CASCADE ON UPDATE CASCADE,
   cantidad             INT4 NOT NULL,
   PRIMARY KEY (id_combo, id_producto)
);

CREATE TABLE IF NOT EXISTS pedido (
   id_pedido            SERIAL PRIMARY KEY,
   id_cliente           INT4         NOT NULL REFERENCES cliente (id_cliente) ON DELETE CASCADE ON UPDATE CASCADE,
   total                NUMERIC(12,2) NOT NULL,
   fecha                TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
   numero_pedido        VARCHAR(50)  NOT NULL UNIQUE,
   lugar                VARCHAR(20),
   numero_mesa          VARCHAR(10),
   estado               VARCHAR(30)  NOT NULL DEFAULT 'recibido'
);

CREATE TABLE IF NOT EXISTS detalle_pedido (
   id_detalle           SERIAL PRIMARY KEY,
   id_pedido            INT4 NOT NULL REFERENCES pedido (id_pedido) ON DELETE CASCADE ON UPDATE CASCADE,
   id_seleccionable     INT4 NOT NULL REFERENCES seleccionable (id_seleccionable) ON DELETE CASCADE ON UPDATE CASCADE,
   cantidad             INT4 NOT NULL,
   precio_unitario      NUMERIC(10,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pqrs (
   id_pqrs              SERIAL PRIMARY KEY,
   tipo                 VARCHAR(30)  NOT NULL,
   descripcion          TEXT         NOT NULL,
   evidencia            TEXT,
   num_radicado         VARCHAR(50)  NOT NULL UNIQUE,
   id_cliente           INT4         NOT NULL REFERENCES cliente (id_cliente) ON DELETE CASCADE ON UPDATE CASCADE,
   creado_en            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Admin / inventario (montado, sin usar en flujo cliente aún)
CREATE TABLE IF NOT EXISTS proveedor (
   id_proveedor         SERIAL PRIMARY KEY,
   nombre               VARCHAR(150) NOT NULL
);

CREATE TABLE IF NOT EXISTS insumo (
   id_insumo            SERIAL PRIMARY KEY,
   nombre               VARCHAR(150) NOT NULL,
   cantidad_actual      NUMERIC(10,3) NOT NULL,
   stock_minimo         NUMERIC(10,3) NOT NULL,
   unidad               VARCHAR(30)  NOT NULL,
   id_producto          INT4 REFERENCES producto (id_producto) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS detalle_receta (
   id_producto          INT4 NOT NULL REFERENCES producto (id_producto) ON DELETE CASCADE ON UPDATE CASCADE,
   id_insumo            INT4 NOT NULL REFERENCES insumo (id_insumo) ON DELETE CASCADE ON UPDATE CASCADE,
   cantidad_receta      NUMERIC(10,3) NOT NULL,
   PRIMARY KEY (id_producto, id_insumo)
);

CREATE TABLE IF NOT EXISTS modificacion_pedido (
   id_modificacion_pedido SERIAL PRIMARY KEY,
   id_detalle           INT4 NOT NULL REFERENCES detalle_pedido (id_detalle) ON DELETE CASCADE ON UPDATE CASCADE,
   id_insumo            INT4 NOT NULL REFERENCES insumo (id_insumo) ON DELETE CASCADE ON UPDATE CASCADE,
   tipo                 VARCHAR(15) NOT NULL,
   cantidad             NUMERIC(10,3) NOT NULL
);

CREATE TABLE IF NOT EXISTS lote (
   id_lote              SERIAL PRIMARY KEY,
   num_lote             VARCHAR(50),
   cantidad             NUMERIC(10,3) NOT NULL,
   fecha                DATE NOT NULL,
   vencimiento          DATE,
   id_insumo            INT4 NOT NULL REFERENCES insumo (id_insumo) ON DELETE CASCADE ON UPDATE CASCADE,
   id_proveedor         INT4 NOT NULL REFERENCES proveedor (id_proveedor) ON DELETE RESTRICT ON UPDATE CASCADE,
   id_personal          INT4 NOT NULL REFERENCES personal (id_personal) ON DELETE RESTRICT ON UPDATE CASCADE,
   id_modificacion_pedido INT4 REFERENCES modificacion_pedido (id_modificacion_pedido) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS modificacion_lote (
   id_modificacion_lote SERIAL PRIMARY KEY,
   numero_mod           VARCHAR(50) NOT NULL,
   cantidad_anterior    NUMERIC(10,3) NOT NULL,
   cantidad_corregida   NUMERIC(10,3) NOT NULL,
   motivo               TEXT NOT NULL,
   fecha                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
   id_lote              INT4 NOT NULL REFERENCES lote (id_lote) ON DELETE CASCADE ON UPDATE CASCADE,
   id_personal          INT4 NOT NULL REFERENCES personal (id_personal) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cliente_cognito ON cliente (cognito_sub);
CREATE INDEX IF NOT EXISTS idx_pedido_cliente ON pedido (id_cliente);
CREATE INDEX IF NOT EXISTS idx_seleccionable_categoria ON seleccionable (categoria);

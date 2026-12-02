-- Un ciclo puede recibir compras posteriores a la emisión de su primer listado.
-- El número sigue siendo único por tienda y cada compra/cuota se lista una sola vez.
ALTER TABLE listado_pago DROP CONSTRAINT IF EXISTS uq_listado_cliente_corte;
CREATE INDEX IF NOT EXISTS ix_listado_cliente_ciclo ON listado_pago (cliente_id, fecha_corte, fecha_pago);

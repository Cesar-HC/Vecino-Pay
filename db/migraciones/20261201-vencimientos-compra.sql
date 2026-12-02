-- Permite vencimientos distintos para el mismo cliente y corte, sin borrar registros.
BEGIN;
ALTER TABLE listado_pago DROP CONSTRAINT IF EXISTS uq_listado_cliente_corte;
ALTER TABLE listado_pago ADD CONSTRAINT uq_listado_cliente_corte
  UNIQUE (cliente_id, fecha_corte, fecha_pago);
COMMIT;

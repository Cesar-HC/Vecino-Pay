-- Actualización de bases existentes: conserva compras, cuotas y pagos.
BEGIN;
ALTER TABLE compra DROP CONSTRAINT IF EXISTS ck_compra_campos_cuotas;
ALTER TABLE compra DROP COLUMN IF EXISTS tcea, DROP COLUMN IF EXISTS van;
ALTER TABLE compra ADD CONSTRAINT ck_compra_campos_cuotas CHECK (
  (modalidad = 'CUOTAS' AND num_cuotas IS NOT NULL AND dias_gracia IS NOT NULL
    AND capital_capitalizado IS NOT NULL AND tem IS NOT NULL AND cuota_fija IS NOT NULL)
  OR (modalidad = 'FIN_MES' AND num_cuotas IS NULL AND dias_gracia IS NULL
    AND capital_capitalizado IS NULL AND tem IS NULL AND cuota_fija IS NULL)
);
COMMIT;

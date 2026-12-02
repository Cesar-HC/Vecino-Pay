-- Los contratos ya guardados mantienen su calendario financiero original.
ALTER TABLE compra ADD COLUMN IF NOT EXISTS convencion_cuotas VARCHAR(8) NOT NULL DEFAULT 'REAL_360';
ALTER TABLE compra DROP CONSTRAINT IF EXISTS ck_compra_convencion_cuotas;
ALTER TABLE compra ADD CONSTRAINT ck_compra_convencion_cuotas CHECK (convencion_cuotas IN ('MES_30', 'REAL_360'));

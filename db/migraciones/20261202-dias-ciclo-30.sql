ALTER TABLE cliente DROP CONSTRAINT IF EXISTS ck_cliente_dia_corte;
ALTER TABLE cliente ADD CONSTRAINT ck_cliente_dia_corte CHECK (dia_corte BETWEEN 1 AND 30);
ALTER TABLE cliente DROP CONSTRAINT IF EXISTS ck_cliente_dia_pago;
ALTER TABLE cliente ADD CONSTRAINT ck_cliente_dia_pago CHECK (dia_pago BETWEEN 1 AND 30);

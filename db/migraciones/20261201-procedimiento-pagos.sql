ALTER TABLE pago ADD COLUMN IF NOT EXISTS calculo_detalle JSONB NULL;
GRANT UPDATE (calculo_detalle) ON pago TO :"app_user";

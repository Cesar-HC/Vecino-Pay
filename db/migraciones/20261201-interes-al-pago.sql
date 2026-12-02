-- Ajuste del interés y días de los ítems al confirmar el pago efectivo.
-- El capital y las referencias de los ítems conservan sus permisos anteriores.
GRANT UPDATE (dias, interes, total) ON listado_item TO :"app_user";

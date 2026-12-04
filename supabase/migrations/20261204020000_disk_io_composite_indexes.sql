-- Índices compostos seguros para eliminar Sequential Scans e reduzir Disk IO no Supabase
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'fuel_supply_orders' AND column_name = 'created_at'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_fuel_supply_orders_inst_created
      ON public.fuel_supply_orders (institution_id, created_at DESC);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'institution_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_orders_inst
      ON public.orders (institution_id);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'controls' AND column_name = 'institution_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_controls_inst
      ON public.controls (institution_id);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'institution_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_departments_inst
      ON public.departments (institution_id);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'institutional_drive_files' AND column_name = 'created_at'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_institutional_drive_files_inst_created
      ON public.institutional_drive_files (institution_id, created_at DESC);
  END IF;
END $$;

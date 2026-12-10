-- Catálogo reutilizable de Contenedores de Estante (SIGA-FMO)
-- Nomenclatura estándar: [Estante][Fila] o [Estante][Fila]-[Columna].[Caja] (ej. D3-4.3)

CREATE TABLE IF NOT EXISTS public.contenedores_estante (
  id BIGSERIAL PRIMARY KEY,
  codigo TEXT UNIQUE NOT NULL,
  estante TEXT,
  fila INTEGER,
  columna INTEGER,
  caja INTEGER,
  etiqueta TEXT,
  sede TEXT DEFAULT 'Medellín',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contenedores_estante_codigo
  ON public.contenedores_estante (codigo);

CREATE INDEX IF NOT EXISTS idx_contenedores_estante_estante_fila
  ON public.contenedores_estante (estante, fila);

ALTER TABLE public.contenedores_estante ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'contenedores_estante'
      AND policyname = 'contenedores_estante_select_all'
  ) THEN
    CREATE POLICY contenedores_estante_select_all
      ON public.contenedores_estante
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'contenedores_estante'
      AND policyname = 'contenedores_estante_write_auth'
  ) THEN
    CREATE POLICY contenedores_estante_write_auth
      ON public.contenedores_estante
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

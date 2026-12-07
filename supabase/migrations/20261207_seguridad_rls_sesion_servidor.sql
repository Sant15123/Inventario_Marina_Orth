-- =====================================================================
-- SIGA-FMO · Seguridad RLS con sesión emitida por el servidor
-- Fecha: 2026-12-07
--
-- QUÉ HACE
--   Antes: muchas tablas tenían reglas "TO public USING (true)", es decir,
--   cualquiera con la llave pública de Supabase (que va dentro de la página)
--   podía leer, crear, modificar y borrar, incluida la tabla perfiles
--   (contraseñas cifradas y roles).
--
--   Ahora:
--   1. El rol anónimo (anon) no puede leer ni escribir ninguna tabla.
--   2. Solo entran usuarios con el token que emite el backend al iniciar sesión
--      (role = authenticated, firmado con el JWT Secret del proyecto).
--   3. Usuarios con sesión: pueden leer, crear y actualizar como hasta ahora.
--      Borrar: solo Administrador (y en proveedores, también Coordinador).
--   4. historial_movimientos: solo leer y agregar (nadie lo modifica ni lo borra desde la página).
--   5. perfiles: nadie lee la contraseña; cada persona actualiza solo su propio
--      perfil (teléfono, foto...) y no puede cambiarse rol, estado, documento,
--      correo ni proyectos. El Administrador puede editar perfiles.
--      Crear/borrar perfiles solo desde el backend.
--   6. Vistas con security_invoker (respetan RLS) y funciones sin acceso anónimo.
--   7. Bucket "avatars": subir/actualizar solo con sesión.
--
-- ANTES DE EJECUTAR
--   - SUPABASE_JWT_SECRET debe estar configurada en Render y desplegados el
--     backend y la página nuevos (si no, la página dejará de leer Supabase).
--   - El backend se conecta con DATABASE_URL (rol postgres): no le afecta RLS.
--
-- CÓMO EJECUTAR
--   Supabase → SQL Editor → pegar todo este archivo → Run.
--   Se ejecuta en una sola transacción: si algo falla, no se aplica nada.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 0. Función auxiliar: rol de SIGA dentro del token (claim app_rol)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_rol()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'app_rol', ''))
$$;

-- ---------------------------------------------------------------------
-- 1. Todas las tablas del esquema public: RLS activo, sin reglas viejas,
--    sin acceso anónimo y reglas base para usuarios con sesión.
-- ---------------------------------------------------------------------
DO $$
DECLARE
  t record;
  p record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);

    FOR p IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t.relname
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t.relname);
    END LOOP;

    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t.relname);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t.relname);

    EXECUTE format('CREATE POLICY siga_select ON public.%I FOR SELECT TO authenticated USING (true)', t.relname);
    EXECUTE format('CREATE POLICY siga_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (true)', t.relname);
    EXECUTE format('CREATE POLICY siga_update ON public.%I FOR UPDATE TO authenticated USING (true) WITH CHECK (true)', t.relname);
    EXECUTE format('CREATE POLICY siga_delete ON public.%I FOR DELETE TO authenticated USING (public.siga_rol() = ''administrador'')', t.relname);
  END LOOP;
END $$;

-- Secuencias: sin acceso anónimo
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- ---------------------------------------------------------------------
-- 2. historial_movimientos: auditoría inmutable desde la página
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.historial_movimientos') IS NOT NULL THEN
    DROP POLICY IF EXISTS siga_update ON public.historial_movimientos;
    DROP POLICY IF EXISTS siga_delete ON public.historial_movimientos;
    REVOKE UPDATE, DELETE ON public.historial_movimientos FROM authenticated;
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 3. proveedores_recomendados: también puede borrar el Coordinador
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.proveedores_recomendados') IS NOT NULL THEN
    DROP POLICY IF EXISTS siga_delete ON public.proveedores_recomendados;
    CREATE POLICY siga_delete ON public.proveedores_recomendados
      FOR DELETE TO authenticated
      USING (public.siga_rol() IN ('administrador', 'coordinador'));
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 4. Contraseñas: ninguna columna de contraseña se puede leer ni escribir
--    desde la página, en ninguna tabla (perfiles, usuarios, etc.)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  t record;
  cols_lectura text;
  cols_edicion text;
BEGIN
  FOR t IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    JOIN pg_class pc ON pc.relname = c.table_name
    JOIN pg_namespace n ON n.oid = pc.relnamespace AND n.nspname = c.table_schema
    WHERE c.table_schema = 'public'
      AND pc.relkind IN ('r', 'p', 'v')
      AND (c.column_name ILIKE '%password%' OR c.column_name ILIKE '%contrasena%' OR c.column_name ILIKE '%contraseña%')
  LOOP
    SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
      INTO cols_lectura
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = t.table_name
      AND column_name NOT ILIKE '%password%'
      AND column_name NOT ILIKE '%contrasena%'
      AND column_name NOT ILIKE '%contraseña%';

    SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
      INTO cols_edicion
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = t.table_name
      AND column_name NOT ILIKE '%password%'
      AND column_name NOT ILIKE '%contrasena%'
      AND column_name NOT ILIKE '%contraseña%'
      AND column_name <> 'id';

    EXECUTE format('REVOKE SELECT, INSERT, UPDATE ON public.%I FROM authenticated', t.table_name);
    IF cols_lectura IS NOT NULL THEN
      EXECUTE format('GRANT SELECT (%s) ON public.%I TO authenticated', cols_lectura, t.table_name);
    END IF;
    IF cols_edicion IS NOT NULL THEN
      EXECUTE format('GRANT UPDATE (%s) ON public.%I TO authenticated', cols_edicion, t.table_name);
    END IF;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- 5. perfiles: cada quien edita solo su perfil; crear/borrar solo el backend
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.perfiles') IS NULL THEN
    RETURN;
  END IF;

  REVOKE INSERT, DELETE ON public.perfiles FROM authenticated;
  DROP POLICY IF EXISTS siga_insert ON public.perfiles;
  DROP POLICY IF EXISTS siga_delete ON public.perfiles;

  -- Actualizar: el Administrador cualquiera; los demás solo su propio perfil
  DROP POLICY IF EXISTS siga_update ON public.perfiles;
  CREATE POLICY siga_update ON public.perfiles
    FOR UPDATE TO authenticated
    USING (public.siga_rol() = 'administrador' OR id::text = (auth.jwt() ->> 'sub'))
    WITH CHECK (public.siga_rol() = 'administrador' OR id::text = (auth.jwt() ->> 'sub'));
END $$;

-- Un usuario que no es Administrador no puede cambiar campos sensibles de su perfil
CREATE OR REPLACE FUNCTION public.siga_proteger_campos_perfil()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  campo text;
  campos_protegidos text[] := ARRAY['rol', 'activo', 'documento', 'email', 'proyectos_asignados'];
BEGIN
  -- Solo aplica a peticiones de la página (Supabase); el backend usa el rol postgres
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF public.siga_rol() = 'administrador' THEN
    RETURN NEW;
  END IF;

  FOREACH campo IN ARRAY campos_protegidos LOOP
    IF (to_jsonb(NEW) -> campo) IS DISTINCT FROM (to_jsonb(OLD) -> campo) THEN
      RAISE EXCEPTION 'No tienes permiso para modificar el campo "%" de un perfil.', campo
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.perfiles') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_siga_proteger_campos_perfil ON public.perfiles;
    CREATE TRIGGER trg_siga_proteger_campos_perfil
      BEFORE UPDATE ON public.perfiles
      FOR EACH ROW EXECUTE FUNCTION public.siga_proteger_campos_perfil();
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 6. Vistas: que respeten RLS (security_invoker) y sin acceso anónimo
-- ---------------------------------------------------------------------
DO $$
DECLARE
  v record;
BEGIN
  FOR v IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v.relname);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', v.relname);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- 7. Funciones: sin ejecución anónima
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

-- Objetos que se creen en el futuro: tampoco quedan abiertos al rol anónimo
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;

-- ---------------------------------------------------------------------
-- 8. Storage · bucket "avatars": escribir solo con sesión
--    (la lectura pública de imágenes no cambia)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  p record;
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN
    RETURN;
  END IF;

  -- Quitar reglas de escritura del bucket avatars que admitían al rol anónimo/public
  FOR p IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
      AND (roles && ARRAY['anon', 'public']::name[])
      AND (coalesce(qual, '') ILIKE '%avatars%' OR coalesce(with_check, '') ILIKE '%avatars%')
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
  END LOOP;

  DROP POLICY IF EXISTS siga_avatars_insert ON storage.objects;
  DROP POLICY IF EXISTS siga_avatars_update ON storage.objects;
  DROP POLICY IF EXISTS siga_avatars_select ON storage.objects;

  CREATE POLICY siga_avatars_select ON storage.objects
    FOR SELECT TO authenticated USING (bucket_id = 'avatars');
  CREATE POLICY siga_avatars_insert ON storage.objects
    FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');
  CREATE POLICY siga_avatars_update ON storage.objects
    FOR UPDATE TO authenticated USING (bucket_id = 'avatars') WITH CHECK (bucket_id = 'avatars');
END $$;

COMMIT;

-- =====================================================================
-- VERIFICACIÓN (opcional, ejecutar después)
--   1) No debe quedar ninguna regla para anon/public en el esquema public:
--      SELECT tablename, policyname, roles FROM pg_policies
--      WHERE schemaname = 'public' AND roles && ARRAY['anon','public']::name[];
--   2) Tablas sin RLS (debe salir vacío):
--      SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
--      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity;
-- =====================================================================

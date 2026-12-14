-- Ejecutar en Lovable Cloud → Database → SQL editor si la migración 0014 no se aplicó al sincronizar.
-- Códigos de gremio impredecibles: 16 caracteres con azar criptográfico (pgcrypto). Idempotente.
CREATE OR REPLACE FUNCTION public.new_guild_code()
RETURNS text LANGUAGE plpgsql VOLATILE SET search_path = public, extensions AS $$
DECLARE
  _alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  _code text := '';
  _bytes bytea;
  _b int;
BEGIN
  WHILE length(_code) < 16 LOOP
    _bytes := extensions.gen_random_bytes(32);
    FOR i IN 0..31 LOOP
      _b := get_byte(_bytes, i);
      -- Rechazo para que cada carácter sea igual de probable (31 * 8 = 248).
      IF _b < 248 AND length(_code) < 16 THEN
        _code := _code || substr(_alphabet, 1 + (_b % 31), 1);
      END IF;
    END LOOP;
  END LOOP;
  RETURN _code;
END $$;
REVOKE ALL ON FUNCTION public.new_guild_code() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.guilds DROP CONSTRAINT IF EXISTS guilds_code_check;
UPDATE public.guilds SET code = public.new_guild_code() WHERE code !~ '^[A-HJKMNP-Z2-9]{16}$';
ALTER TABLE public.guilds ADD CONSTRAINT guilds_code_check CHECK (code ~ '^[A-HJKMNP-Z2-9]{16}$');

CREATE OR REPLACE FUNCTION public.create_guild(_name text, _emblem text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _code text;
  _gid uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'No autenticado'; END IF;
  IF EXISTS (SELECT 1 FROM public.guild_members WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'Ya perteneces a un gremio';
  END IF;
  LOOP
    _code := public.new_guild_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.guilds WHERE code = _code);
  END LOOP;
  INSERT INTO public.guilds (name, code, emblem, created_by) VALUES (btrim(_name), _code, _emblem, _uid) RETURNING id INTO _gid;
  INSERT INTO public.guild_members (guild_id, user_id) VALUES (_gid, _uid);
  RETURN _code;
END $$;

CREATE OR REPLACE FUNCTION public.join_guild(_code text)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _norm text := upper(regexp_replace(coalesce(_code, ''), '[\s-]', '', 'g'));
  _gid uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'No autenticado'; END IF;
  IF _norm !~ '^[A-HJKMNP-Z2-9]{16}$' THEN RAISE EXCEPTION 'Código de gremio no encontrado'; END IF;
  IF EXISTS (SELECT 1 FROM public.guild_members WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'Ya perteneces a un gremio';
  END IF;
  SELECT id INTO _gid FROM public.guilds WHERE code = _norm FOR UPDATE;
  IF _gid IS NULL THEN RAISE EXCEPTION 'Código de gremio no encontrado'; END IF;
  IF (SELECT count(*) FROM public.guild_members WHERE guild_id = _gid) >= 5 THEN
    RAISE EXCEPTION 'El gremio ya está completo';
  END IF;
  INSERT INTO public.guild_members (guild_id, user_id) VALUES (_gid, _uid);
  RETURN _gid;
END $$;
REVOKE ALL ON FUNCTION public.create_guild(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_guild(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_guild(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_guild(text) TO authenticated;
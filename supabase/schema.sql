-- PASSO 1 DE 2. Rode este script no SQL Editor e depois rode 002_login.sql.
--
-- Este arquivo cria a tabela events, o Realtime e políticas ABERTAS (qualquer
-- portador da anon key lê e grava). Ele é a base do modo antigo e sozinho NÃO
-- protege os dados.
--
-- O 002_login.sql substitui essas políticas por RLS baseado em auth.uid() e
-- orca_membros: só usuários autenticados e cadastrados leem/gravam, e só os
-- eventos da própria família. Para uma instalação nova, rode os dois em ordem.
-- Se o banco já está em uso, rode só o 002_login.sql.

-- 1. Cria a tabela events (Apenas Append)
CREATE TABLE IF NOT EXISTS public.events (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    family_id text NOT NULL,
    event_type text NOT NULL,
    payload jsonb NOT NULL,
    device_ts bigint NOT NULL,
    client_id text
);

-- 2. Ativa o Row Level Security. As políticas abaixo são PROVISÓRIAS: o
--    002_login.sql as remove e cria orca_ler/orca_gravar.
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

-- 3. Política provisória de INSERT (o 002_login.sql substitui)
CREATE POLICY "Enable insert for all users" ON public.events
    FOR INSERT
    WITH CHECK (true);

-- 4. Política provisória de SELECT (o 002_login.sql substitui)
CREATE POLICY "Enable read access for all users" ON public.events
    FOR SELECT
    USING (true);

-- 5. Ativa o Realtime para a tabela events! (Esse é crucial)
BEGIN;
  DROP PUBLICATION IF EXISTS supabase_realtime;
  CREATE PUBLICATION supabase_realtime;
COMMIT;
ALTER PUBLICATION supabase_realtime ADD TABLE public.events;

-- Fim do passo 1. Agora rode supabase/002_login.sql para fechar a tabela,
-- criar orca_membros e exigir login.

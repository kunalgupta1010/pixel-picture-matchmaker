DROP POLICY IF EXISTS "network config is public" ON public.network_config;
CREATE POLICY "public can read active network config"
ON public.network_config
FOR SELECT
TO anon, authenticated
USING (id = 1);
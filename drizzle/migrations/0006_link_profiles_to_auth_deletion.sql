ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_auth_user_fk
  FOREIGN KEY (id) REFERENCES auth.users(id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.profiles
  VALIDATE CONSTRAINT profiles_auth_user_fk;
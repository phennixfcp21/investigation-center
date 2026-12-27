// Configuration publique Supabase.
// Une clé "publishable" peut être utilisée dans le navigateur.
// Ne jamais mettre ici une clé secret ou service_role.
const SUPABASE_URL = "https://spzmysauujigcwjlqmtd.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_a6b0cLCCKzEV5A-OfvGtQQ_cRlVwDXG";

if (!window.supabase) {
  console.error("La bibliothèque Supabase n'a pas été chargée.");
} else {
  window.db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );
}

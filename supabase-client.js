(function () {
  const config = window.MAISON_BELLE_SUPABASE_CONFIG || {};
  const sdk = window.supabase;
  const ready = Boolean(config.url && config.publishableKey && sdk?.createClient);

  window.maisonBelleSupabase = ready
    ? sdk.createClient(config.url, config.publishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    })
    : null;
  window.maisonBelleSupabaseReady = ready;
})();

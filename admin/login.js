const form = document.getElementById("loginForm");
const message = document.getElementById("loginMessage");

function showLoginMessage(text, isError = true) {
  message.textContent = text;
  message.classList.toggle("error-message", isError);
  message.classList.toggle("success-message", !isError);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!window.maisonBelleSupabase) {
    showLoginMessage("Store connection is not configured. Complete the environment setup and rebuild the site.");
    return;
  }
  const submitButton = form.querySelector("button");
  submitButton.disabled = true;
  showLoginMessage("Signing in…", false);
  const values = new FormData(form);
  const { data, error } = await window.maisonBelleSupabase.auth.signInWithPassword({
    email: String(values.get("email")).trim(),
    password: String(values.get("password"))
  });
  submitButton.disabled = false;
  if (error || !data.session) {
    showLoginMessage(error?.message || "Sign-in could not be completed.");
    return;
  }
  const { data: admin, error: roleError } = await window.maisonBelleSupabase
    .from("admin_users")
    .select("role")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (roleError || admin?.role !== "admin") {
    await window.maisonBelleSupabase.auth.signOut();
    showLoginMessage("This account is not authorised for store administration.");
    return;
  }
  window.location.replace("index.html");
});

if (window.maisonBelleSupabase) {
  window.maisonBelleSupabase.auth.getSession().then(async ({ data }) => {
    if (!data.session) return;
    const { data: admin } = await window.maisonBelleSupabase
      .from("admin_users")
      .select("role")
      .eq("user_id", data.session.user.id)
      .maybeSingle();
    if (admin?.role === "admin") window.location.replace("index.html");
    else await window.maisonBelleSupabase.auth.signOut();
  });
}

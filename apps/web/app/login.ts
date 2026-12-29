import { PublicClientApplication } from "@azure/msal-browser";
async function start() {
  const config = await fetch("/api/config", { cache: "no-store" });
  if (!config.ok) throw Error("Entra-Konfiguration fehlt.");
  const { tenant, api, spa } = await config.json();
  const auth = new PublicClientApplication({
    auth: {
      clientId: spa,
      authority: "https://login.microsoftonline.com/" + tenant,
      redirectUri: location.origin + "/auth",
      postLogoutRedirectUri: location.origin,
    },
    cache: { cacheLocation: "sessionStorage" },
  });
  await auth.initialize();
  const result = await auth.handleRedirectPromise();
  if (result) auth.setActiveAccount(result.account);
  return { auth, scopes: ["api://" + api + "/access_as_user"] };
}
let pending: ReturnType<typeof start> | undefined;
function ready() {
  return (pending ??= start());
}
export async function login() {
  try {
    const { auth, scopes } = await ready();
    await auth.loginRedirect({ scopes, prompt: "select_account" });
  } catch {
    alert("Anmeldung fehlgeschlagen. Bitte Entra-Konfiguration prüfen.");
  }
}
export async function logout() {
  const { auth } = await ready();
  await auth.logoutRedirect({ account: auth.getActiveAccount() });
}
export async function bearer() {
  const { auth, scopes } = await ready();
  const account = auth.getActiveAccount();
  if (!account) throw Error("Bitte mit dem Kanzleikonto anmelden.");
  try {
    return (
      "Bearer " +
      (await auth.acquireTokenSilent({ scopes, account })).accessToken
    );
  } catch {
    throw Error("Bitte erneut anmelden.");
  }
}

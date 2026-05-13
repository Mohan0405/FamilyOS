/**
 * Web stub for use-secure-auth.
 * Face ID / biometrics don't exist in a browser — auto-authenticate so
 * Finance and Vault are accessible on web without a prompt.
 */
export function useSecureAuth() {
  return {
    isAuthenticated:  true,
    isAuthenticating: false,
    authenticate:     async () => true,
    lock:             () => {},
  };
}

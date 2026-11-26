export const oauthProviders = {
  github: {
    name: "GitHub", host: "github.com", path: "/login/oauth/authorize",
    tauri: "open_github_authorization", native: "openGitHubAuthorization",
  },
  google: {
    name: "Google", host: "accounts.google.com", path: "/o/oauth2/v2/auth",
    tauri: "open_google_authorization", native: "openGoogleAuthorization",
  },
  discord: {
    name: "Discord", host: "discord.com", path: "/oauth2/authorize",
    tauri: "open_discord_authorization", native: "openDiscordAuthorization",
  },
  qq: {
    name: "QQ", host: "graph.qq.com", path: "/oauth2.0/authorize",
    tauri: "open_qq_authorization", native: "openQqAuthorization", emailRegistration: true,
  },
  linuxdo: {
    name: "LINUX DO", host: "connect.linux.do", path: "/oauth2/authorize",
    tauri: "open_linux_do_authorization", native: "openLinuxDoAuthorization", emailRegistration: true,
  },
} as const;

export type OAuthProviderName = keyof typeof oauthProviders;
export const oauthProviderNames = Object.keys(oauthProviders) as OAuthProviderName[];

export function requiresOAuthRegistrationEmail(provider: OAuthProviderName): boolean {
  return "emailRegistration" in oauthProviders[provider];
}

export function isOAuthProviderName(value: unknown): value is OAuthProviderName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(oauthProviders, value);
}

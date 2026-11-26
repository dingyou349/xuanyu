package com.horosa.mobile
import java.net.URI
object NavigationPolicy {
    private const val GITHUB_AUTHORIZATION_ENDPOINT = "https://github.com/login/oauth/authorize"
    private const val GITHUB_AUTHORIZATION_ENDPOINT_DEFAULT_PORT = "https://github.com:443/login/oauth/authorize"
    private const val GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
    private const val GOOGLE_AUTHORIZATION_ENDPOINT_DEFAULT_PORT = "https://accounts.google.com:443/o/oauth2/v2/auth"
    private const val DISCORD_AUTHORIZATION_ENDPOINT = "https://discord.com/oauth2/authorize"
    private const val DISCORD_AUTHORIZATION_ENDPOINT_DEFAULT_PORT = "https://discord.com:443/oauth2/authorize"
    private const val QQ_AUTHORIZATION_ENDPOINT = "https://graph.qq.com/oauth2.0/authorize"
    private const val QQ_AUTHORIZATION_ENDPOINT_DEFAULT_PORT = "https://graph.qq.com:443/oauth2.0/authorize"
    private const val LINUX_DO_AUTHORIZATION_ENDPOINT = "https://connect.linux.do/oauth2/authorize"
    private const val LINUX_DO_AUTHORIZATION_ENDPOINT_DEFAULT_PORT = "https://connect.linux.do:443/oauth2/authorize"
    private val invalidAuthorizationQuery = Regex("""[^-A-Za-z0-9._~!$&'()*+,;=:@/?%]|%(?![0-9A-Fa-f]{2})""")

    fun githubAuthorization(url: String): Boolean =
        oauthAuthorization(url, GITHUB_AUTHORIZATION_ENDPOINT, GITHUB_AUTHORIZATION_ENDPOINT_DEFAULT_PORT)

    fun googleAuthorization(url: String): Boolean =
        oauthAuthorization(url, GOOGLE_AUTHORIZATION_ENDPOINT, GOOGLE_AUTHORIZATION_ENDPOINT_DEFAULT_PORT)

    fun discordAuthorization(url: String): Boolean =
        oauthAuthorization(url, DISCORD_AUTHORIZATION_ENDPOINT, DISCORD_AUTHORIZATION_ENDPOINT_DEFAULT_PORT)

    fun qqAuthorization(url: String): Boolean =
        oauthAuthorization(url, QQ_AUTHORIZATION_ENDPOINT, QQ_AUTHORIZATION_ENDPOINT_DEFAULT_PORT)

    fun linuxDoAuthorization(url: String): Boolean =
        oauthAuthorization(url, LINUX_DO_AUTHORIZATION_ENDPOINT, LINUX_DO_AUTHORIZATION_ENDPOINT_DEFAULT_PORT)

    private fun oauthAuthorization(url: String, endpoint: String, endpointWithPort: String): Boolean {
        if (url.length > 4096) return false
        val base = url.substringBefore('?')
        return (base == endpoint || base == endpointWithPort) &&
            !invalidAuthorizationQuery.containsMatchIn(url.substringAfter('?', ""))
    }

    fun local(url: String): Boolean = runCatching {
        val u = URI(url)
        u.scheme == "https" && u.host == "appassets.androidplatform.net" && u.userInfo == null &&
            u.port == -1 && u.path.startsWith("/assets/web/")
    }.getOrDefault(false)
    fun external(url: String): Boolean = runCatching {
        val u = URI(url)
        val hosts = setOf("mclient.alipay.com", "openapi.alipay.com", "mapi.alipay.com", "qr.alipay.com", "cashier.alipay.com", "render.alipay.com", "wx.tenpay.com", "pay.weixin.qq.com")
        u.scheme == "https" && u.host in hosts && u.userInfo == null && (u.port == -1 || u.port == 443)
    }.getOrDefault(false)
}

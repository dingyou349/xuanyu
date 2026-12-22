package app.xuanyu.client
import org.junit.Assert.*
import org.junit.Test
class NavigationPolicyTest {
    @Test fun rejectsSpoofedOriginsAndProtocols() {
        assertTrue(NavigationPolicy.local("https://appassets.androidplatform.net/assets/web/index.html"))
        assertFalse(NavigationPolicy.local("https://appassets.androidplatform.net.evil.test/assets/web/index.html"))
        assertFalse(NavigationPolicy.external("javascript:alert(1)"))
        assertFalse(NavigationPolicy.external("https://github.com/dingyou349/xuanyu/releases"))
        assertTrue(NavigationPolicy.external("https://github.com/dingyou349/xuanyu/releases"))
        assertFalse(NavigationPolicy.external("https://github.com/dingyou349/xuanyu/releases"))
        assertTrue(NavigationPolicy.external("https://github.com/dingyou349/xuanyu"))
        assertTrue(NavigationPolicy.external("https://github.com/dingyou349/xuanyu"))
        assertFalse(NavigationPolicy.external("http://www.16688.com.cn/shop/demo"))
        assertFalse(NavigationPolicy.external("https://github.com/dingyou349/xuanyu"))
        assertFalse(NavigationPolicy.external("https://github.com/dingyou349/xuanyu"))
        assertFalse(NavigationPolicy.external("https://github.com/dingyou349/xuanyu"))
    }

    @Test fun githubAuthorizationHasItsOwnCanonicalDestination() {
        val endpoint = "https://github.com/login/oauth/authorize"
        val authorization = "$endpoint?client_id=fixture&state=synthetic&redirect_uri=https%3A%2F%2Fxuanyu.example"
        val longest = "$endpoint?" + "q".repeat(4095 - endpoint.length)
        assertTrue(NavigationPolicy.githubAuthorization(authorization))
        assertTrue(NavigationPolicy.githubAuthorization(authorization.replace("github.com", "github.com:443")))
        assertTrue(NavigationPolicy.githubAuthorization(longest))
        for (url in listOf(
            longest + "q", "$endpoint#", "$endpoint?state=%qq", "$endpoint?state=a b",
            "https://name@github.com/login/oauth/authorize", "https://github.com:00443/login/oauth/authorize",
            "https://github.com.example.test/login/oauth/authorize", "https://github.com/login/oauth/token",
            "http://github.com/login/oauth/authorize", "https://github.com/login/../login/oauth/authorize"
        )) assertFalse(url, NavigationPolicy.githubAuthorization(url))
        assertFalse(NavigationPolicy.external(authorization))
        assertFalse(NavigationPolicy.githubAuthorization("https://github.com/dingyou349/xuanyu/releases"))
    }

    @Test fun googleAuthorizationHasItsOwnCanonicalDestination() {
        val endpoint = "https://accounts.google.com/o/oauth2/v2/auth"
        val url = "$endpoint?client_id=fixture&state=synthetic"
        assertTrue(NavigationPolicy.googleAuthorization(url))
        assertFalse(NavigationPolicy.githubAuthorization(url))
        assertFalse(NavigationPolicy.external(url))
        assertFalse(NavigationPolicy.googleAuthorization(url.replace("accounts.google.com", "accounts.google.com.example.test")))
        assertFalse(NavigationPolicy.googleAuthorization("$endpoint#fake"))
    }

    @Test fun discordAuthorizationHasItsOwnCanonicalDestination() {
        val endpoint = "https://discord.com/oauth2/authorize"
        val url = "$endpoint?client_id=fixture&state=synthetic"
        assertTrue(NavigationPolicy.discordAuthorization(url))
        assertTrue(NavigationPolicy.discordAuthorization(url.replace("discord.com", "discord.com:443")))
        for (invalid in listOf(
            url.replace("https:", "http:"), url.replace("discord.com", "discord.com.example.test"),
            url.replace("discord.com", "discord.com:444"), url.replace("/authorize", "/token"),
            "$url#fragment", "$url&invalid=%xx"
        )) assertFalse(invalid, NavigationPolicy.discordAuthorization(invalid))
        assertFalse(NavigationPolicy.external(url))
        assertFalse(NavigationPolicy.githubAuthorization(url))
        assertFalse(NavigationPolicy.googleAuthorization(url))
    }

    @Test fun qqAuthorizationHasItsOwnCanonicalDestination() {
        val url = "https://graph.qq.com/oauth2.0/authorize?client_id=1234&display=mobile"
        assertTrue(NavigationPolicy.qqAuthorization(url))
        assertTrue(NavigationPolicy.qqAuthorization(url.replace("graph.qq.com", "graph.qq.com:443")))
        for (invalid in listOf(
            url.replace("https:", "http:"), url.replace("graph.qq.com", "graph.qq.com.example.test"),
            url.replace("graph.qq.com", "graph.qq.com:444"), url.replace("/authorize", "/token"),
            "$url#fragment"
        )) assertFalse(invalid, NavigationPolicy.qqAuthorization(invalid))
        assertFalse(NavigationPolicy.external(url))
    }

    @Test fun linuxDoAuthorizationHasItsOwnCanonicalDestination() {
        val url = "https://connect.linux.do/oauth2/authorize?client_id=fixture&response_type=code"
        assertTrue(NavigationPolicy.linuxDoAuthorization(url))
        assertTrue(NavigationPolicy.linuxDoAuthorization(url.replace("connect.linux.do", "connect.linux.do:443")))
        for (invalid in listOf(
            url.replace("https:", "http:"), url.replace("connect.linux.do", "connect.linuxdo.org"),
            url.replace("connect.linux.do", "connect.linux.do.example.test"), url.replace("/authorize", "/token"),
            "$url#fragment"
        )) assertFalse(invalid, NavigationPolicy.linuxDoAuthorization(invalid))
        assertFalse(NavigationPolicy.external(url))
    }
}

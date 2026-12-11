package com.aurora.launcher.util

import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import org.json.JSONObject

/**
 * HTTPS-only fetch used by the market provider when CORS blocks the WebView.
 * Blocks loopback/private hosts (SSRF guard) and caps the response at 2 MB.
 */
class HttpFetcher {
    data class Response(val status: Int, val headers: Map<String, String>, val body: String)

    fun fetch(method: String, url: String, headers: Map<String, String>, body: String?, timeoutMs: Int): Response {
        val uri = URL(url)
        require(uri.protocol.equals("https", ignoreCase = true)) { "Only https URLs are allowed" }
        val addresses = InetAddress.getAllByName(uri.host)
        for (address in addresses) {
            require(!address.isLoopbackAddress && !address.isSiteLocalAddress && !address.isLinkLocalAddress) {
                "Private/loopback hosts are not allowed"
            }
        }
        val safeTimeout = timeoutMs.coerceIn(1000, 30_000)
        val connection = (uri.openConnection() as HttpURLConnection).apply {
            requestMethod = method.uppercase()
            connectTimeout = safeTimeout
            readTimeout = safeTimeout
            instanceFollowRedirects = false
            setRequestProperty("User-Agent", "AuroraLauncher/1.0 (Android)")
            headers.forEach { (k, v) -> if (k.isNotBlank()) setRequestProperty(k, v) }
            if (body != null && method.uppercase() != "GET") {
                doOutput = true
                outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
        }
        try {
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val output = ByteArrayOutputStream()
            stream?.use { input ->
                val buffer = ByteArray(16 * 1024)
                var total = 0
                while (true) {
                    val read = input.read(buffer)
                    if (read <= 0) break
                    total += read
                    if (total > MAX_BYTES) break
                    output.write(buffer, 0, read)
                }
            }
            val responseHeaders = connection.headerFields
                .filterKeys { it != null }
                .mapValues { (_, v) -> v.joinToString(", ") }
            return Response(status, responseHeaders, output.toString("UTF-8"))
        } finally {
            connection.disconnect()
        }
    }

    fun asJson(response: Response): JSONObject = JSONObject()
        .put("status", response.status)
        .put("headers", JSONObject(response.headers as Map<*, *>))
        .put("body", response.body)

    companion object {
        private const val MAX_BYTES = 2 * 1024 * 1024
    }
}

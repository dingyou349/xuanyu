package app.xuanyu.client

import java.math.BigInteger
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Base64

/**
 * Pure Kotlin Minisign (RFC 8032 Ed25519 + RFC 7693 Blake2b-512) verifier.
 *
 * Compatible with `minisign` / `tauri signer` / Rust `minisign-verify` across Android API 26+
 * and standard JVM unit tests with zero external crypto dependencies.
 */
object MinisignVerifier {
    private val P: BigInteger = BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19))
    private val L: BigInteger = BigInteger.ONE.shiftLeft(252)
        .add(BigInteger("27742317777372353535851937790883648493"))
    private val D: BigInteger = BigInteger.valueOf(-121665)
        .multiply(BigInteger.valueOf(121666).modInverse(P))
        .mod(P)
    private val I: BigInteger = BigInteger.valueOf(2).modPow(P.subtract(BigInteger.ONE).shiftRight(2), P)
    private val BY: BigInteger = BigInteger.valueOf(4).multiply(BigInteger.valueOf(5).modInverse(P)).mod(P)
    private val BX: BigInteger = recoverX(BY, false)
    private val BASE_POINT = Point(BX, BY, BigInteger.ONE, BX.multiply(BY).mod(P))

    private data class Point(
        val x: BigInteger,
        val y: BigInteger,
        val z: BigInteger,
        val t: BigInteger,
    )

    private val NEUTRAL = Point(BigInteger.ZERO, BigInteger.ONE, BigInteger.ONE, BigInteger.ZERO)

    /**
     * Verify a Minisign signature against [message].
     *
     * [publicKeyBase64] and [signatureBase64] follow the Tauri / Xuanyu feed convention:
     * Base64-encoded ASCII text of `.pub` and `.sig` files (or raw multi-line `.pub`/`.sig` text).
     */
    fun verify(message: ByteArray, signatureBase64: String, publicKeyBase64: String): Boolean {
        return runCatching {
            val pubText = decodeMaybeBase64Text(publicKeyBase64)
            val sigText = decodeMaybeBase64Text(signatureBase64)
            verifyRawText(message, sigText, pubText)
        }.getOrDefault(false)
    }

    internal fun verifyRawText(message: ByteArray, sigText: String, pubText: String): Boolean {
        val pubLines = pubText.trim().lines().map { it.trim() }.filter { it.isNotEmpty() }
        val sigLines = sigText.trim().lines().map { it.trim() }.filter { it.isNotEmpty() }
        if (pubLines.size < 2 || sigLines.size < 2) return false

        val pubRaw = Base64.getDecoder().decode(pubLines[1])
        if (pubRaw.size != 42 || pubRaw[0] != 'E'.code.toByte() || pubRaw[1] != 'd'.code.toByte()) {
            return false
        }
        val pubKeyId = pubRaw.copyOfRange(2, 10)
        val pubKeyBytes = pubRaw.copyOfRange(10, 42)

        val sigRaw = Base64.getDecoder().decode(sigLines[1])
        if (sigRaw.size != 74) return false
        val alg0 = sigRaw[0]
        val alg1 = sigRaw[1]
        val prehashed = when {
            alg0 == 'E'.code.toByte() && alg1 == 'D'.code.toByte() -> true
            alg0 == 'E'.code.toByte() && alg1 == 'd'.code.toByte() -> false
            else -> return false
        }
        val sigKeyId = sigRaw.copyOfRange(2, 10)
        if (!pubKeyId.contentEquals(sigKeyId)) return false
        val signature = sigRaw.copyOfRange(10, 74)

        val payload = if (prehashed) blake2b512(message) else message
        if (!ed25519Verify(payload, signature, pubKeyBytes)) return false

        // If a trusted comment and global signature are present, verify them too.
        if (sigLines.size >= 4 && sigLines[2].startsWith("trusted comment:")) {
            val trustedComment = sigLines[2].removePrefix("trusted comment:").trimStart()
            val globalSig = Base64.getDecoder().decode(sigLines[3])
            if (globalSig.size != 64) return false
            val commentBytes = trustedComment.toByteArray(StandardCharsets.UTF_8)
            val globalInput = ByteArray(signature.size + commentBytes.size)
            System.arraycopy(signature, 0, globalInput, 0, signature.size)
            System.arraycopy(commentBytes, 0, globalInput, signature.size, commentBytes.size)
            if (!ed25519Verify(globalInput, globalSig, pubKeyBytes)) return false
        }
        return true
    }

    private fun decodeMaybeBase64Text(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.contains('\n') || trimmed.startsWith("untrusted comment:")) {
            return trimmed
        }
        val decoded = Base64.getDecoder().decode(trimmed)
        return String(decoded, StandardCharsets.UTF_8)
    }

    internal fun ed25519Verify(message: ByteArray, signature: ByteArray, publicKey: ByteArray): Boolean {
        if (signature.size != 64 || publicKey.size != 32) return false
        val rBytes = signature.copyOfRange(0, 32)
        val sBytes = signature.copyOfRange(32, 64)
        val s = fromLittleEndian(sBytes)
        if (s < BigInteger.ZERO || s >= L) return false

        val aPoint = decodePoint(publicKey) ?: return false
        val rPoint = decodePoint(rBytes) ?: return false

        val sha = MessageDigest.getInstance("SHA-512")
        sha.update(rBytes)
        sha.update(publicKey)
        sha.update(message)
        val k = fromLittleEndian(sha.digest()).mod(L)

        val lhs = scalarMult(BASE_POINT, s)
        val rhs = pointAdd(rPoint, scalarMult(aPoint, k))
        return pointsEqual(lhs, rhs)
    }

    private fun fromLittleEndian(bytes: ByteArray): BigInteger {
        val rev = ByteArray(bytes.size)
        for (i in bytes.indices) {
            rev[bytes.size - 1 - i] = bytes[i]
        }
        return BigInteger(1, rev)
    }

    private fun recoverX(y: BigInteger, sign: Boolean): BigInteger {
        val y2 = y.multiply(y).mod(P)
        val u = y2.subtract(BigInteger.ONE).mod(P)
        val v = D.multiply(y2).add(BigInteger.ONE).mod(P)
        val x2 = u.multiply(v.modInverse(P)).mod(P)
        if (x2 == BigInteger.ZERO) {
            require(!sign) { "invalid compressed point" }
            return BigInteger.ZERO
        }
        var x = x2.modPow(P.add(BigInteger.valueOf(3)).shiftRight(3), P)
        if (x.multiply(x).subtract(x2).mod(P) != BigInteger.ZERO) {
            x = x.multiply(I).mod(P)
        }
        require(x.multiply(x).subtract(x2).mod(P) == BigInteger.ZERO) { "point not on curve" }
        if (x.testBit(0) != sign) {
            x = P.subtract(x).mod(P)
        }
        return x
    }

    private fun decodePoint(encoded: ByteArray): Point? {
        if (encoded.size != 32) return null
        val sign = (encoded[31].toInt() and 0x80) != 0
        val copy = encoded.copyOf()
        copy[31] = (copy[31].toInt() and 0x7F).toByte()
        val y = fromLittleEndian(copy)
        if (y >= P) return null
        val x = runCatching { recoverX(y, sign) }.getOrNull() ?: return null
        return Point(x, y, BigInteger.ONE, x.multiply(y).mod(P))
    }

    private fun pointAdd(p: Point, q: Point): Point {
        val a = p.y.subtract(p.x).multiply(q.y.subtract(q.x)).mod(P)
        val b = p.y.add(p.x).multiply(q.y.add(q.x)).mod(P)
        val c = BigInteger.TWO.multiply(p.t).multiply(q.t).multiply(D).mod(P)
        val d = BigInteger.TWO.multiply(p.z).multiply(q.z).mod(P)
        val e = b.subtract(a).mod(P)
        val f = d.subtract(c).mod(P)
        val g = d.add(c).mod(P)
        val h = b.add(a).mod(P)
        return Point(
            x = e.multiply(f).mod(P),
            y = g.multiply(h).mod(P),
            z = f.multiply(g).mod(P),
            t = e.multiply(h).mod(P),
        )
    }

    private fun scalarMult(point: Point, scalar: BigInteger): Point {
        var r = NEUTRAL
        var q = point
        var k = scalar
        while (k > BigInteger.ZERO) {
            if (k.testBit(0)) {
                r = pointAdd(r, q)
            }
            q = pointAdd(q, q)
            k = k.shiftRight(1)
        }
        return r
    }

    private fun pointsEqual(p: Point, q: Point): Boolean {
        val xEq = p.x.multiply(q.z).subtract(q.x.multiply(p.z)).mod(P) == BigInteger.ZERO
        val yEq = p.y.multiply(q.z).subtract(q.y.multiply(p.z)).mod(P) == BigInteger.ZERO
        return xEq && yEq
    }

    // RFC 7693 BLAKE2b-512 (unkeyed, 64-byte digest)
    private val BLAKE2B_IV = longArrayOf(
        0x6a09e667f3bcc908L, -0x4498517a7b3558c5L, 0x3c6ef372fe94f82bL, -0x5ab00ac5a0e2c90fL,
        0x510e527fade682d1L, -0x64fa9773d4c193e1L, 0x1f83d9abfb41bd6bL, 0x5be0cd19137e2179L,
    )

    private val SIGMA = arrayOf(
        intArrayOf(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15),
        intArrayOf(14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3),
        intArrayOf(11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4),
        intArrayOf(7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8),
        intArrayOf(9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13),
        intArrayOf(2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9),
        intArrayOf(12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11),
        intArrayOf(13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10),
        intArrayOf(6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5),
        intArrayOf(10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0),
    )

    internal fun blake2b512(input: ByteArray): ByteArray {
        val h = BLAKE2B_IV.copyOf()
        h[0] = h[0] xor 0x01010040L
        var offset = 0
        var total = 0L
        val block = ByteArray(128)
        while (input.size - offset > 128) {
            System.arraycopy(input, offset, block, 0, 128)
            offset += 128
            total += 128
            blake2bCompress(h, block, total, false)
        }
        val rem = input.size - offset
        block.fill(0)
        if (rem > 0) System.arraycopy(input, offset, block, 0, rem)
        total += rem
        blake2bCompress(h, block, total, true)

        val out = ByteArray(64)
        for (i in 0 until 8) {
            val v = h[i]
            for (b in 0 until 8) {
                out[i * 8 + b] = ((v ushr (b * 8)) and 0xFFL).toByte()
            }
        }
        return out
    }

    private fun blake2bCompress(h: LongArray, block: ByteArray, t: Long, last: Boolean) {
        val m = LongArray(16)
        for (i in 0 until 16) {
            var v = 0L
            for (b in 0 until 8) {
                v = v or ((block[i * 8 + b].toLong() and 0xFFL) shl (b * 8))
            }
            m[i] = v
        }
        val v = LongArray(16)
        for (i in 0 until 8) {
            v[i] = h[i]
            v[i + 8] = BLAKE2B_IV[i]
        }
        v[12] = v[12] xor t
        if (last) v[14] = v[14].inv()

        fun mix(a: Int, b: Int, c: Int, d: Int, x: Long, y: Long) {
            v[a] = v[a] + v[b] + x
            v[d] = java.lang.Long.rotateRight(v[d] xor v[a], 32)
            v[c] = v[c] + v[d]
            v[b] = java.lang.Long.rotateRight(v[b] xor v[c], 24)
            v[a] = v[a] + v[b] + y
            v[d] = java.lang.Long.rotateRight(v[d] xor v[a], 16)
            v[c] = v[c] + v[d]
            v[b] = java.lang.Long.rotateRight(v[b] xor v[c], 63)
        }

        for (round in 0 until 12) {
            val s = SIGMA[round % 10]
            mix(0, 4, 8, 12, m[s[0]], m[s[1]])
            mix(1, 5, 9, 13, m[s[2]], m[s[3]])
            mix(2, 6, 10, 14, m[s[4]], m[s[5]])
            mix(3, 7, 11, 15, m[s[6]], m[s[7]])
            mix(0, 5, 10, 15, m[s[8]], m[s[9]])
            mix(1, 6, 11, 12, m[s[10]], m[s[11]])
            mix(2, 7, 8, 13, m[s[12]], m[s[13]])
            mix(3, 4, 9, 14, m[s[14]], m[s[15]])
        }
        for (i in 0 until 8) {
            h[i] = h[i] xor v[i] xor v[i + 8]
        }
    }
}

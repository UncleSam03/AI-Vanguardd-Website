package com.appareldrop.shop

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class MerchItem(
    val id: Int,
    val name: String,
    val description: String,
    val priceCents: Int,
    val currency: String,
    val category: String,
    val sizes: String,
    val imageUrl: String?,
    val inStock: Boolean
)

data class ShopUpdate(
    val id: Int,
    val title: String,
    val body: String,
    val pinned: Boolean,
    val createdAt: String
)

data class UserProfile(
    val id: Int,
    val fullName: String,
    val email: String
)

data class AuthResult(
    val token: String,
    val user: UserProfile
)

data class OwnerStats(
    val merchCount: Int,
    val inStockCount: Int,
    val updatesCount: Int,
    val usersCount: Int
)

object ApiClient {
    private val baseUrl = BuildConfig.API_BASE_URL.trimEnd('/')

    private suspend fun request(
        path: String,
        method: String = "GET",
        jsonBody: JSONObject? = null,
        ownerKey: String? = null,
        sessionToken: String? = null
    ): JSONObject = withContext(Dispatchers.IO) {
        val url = URL("$baseUrl$path")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 8000
            readTimeout = 8000
            setRequestProperty("Accept", "application/json")
            if (!ownerKey.isNullOrBlank()) {
                setRequestProperty("X-Owner-Key", ownerKey)
            }
            if (!sessionToken.isNullOrBlank()) {
                setRequestProperty("X-Session-Token", sessionToken)
            }
            if (jsonBody != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                OutputStreamWriter(outputStream).use { it.write(jsonBody.toString()) }
            }
        }

        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.let { BufferedReader(InputStreamReader(it)).use { r -> r.readText() } } ?: "{}"
        val parsed = JSONObject(text)
        if (code !in 200..299) {
            throw IllegalStateException(parsed.optString("error", "Request failed ($code)"))
        }
        parsed
    }

    suspend fun fetchMerch(category: String = "All"): List<MerchItem> {
        val query = if (category != "All") "?category=$category" else ""
        val json = request("/api/merch$query")
        val arr = json.optJSONArray("merch") ?: JSONArray()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                add(
                    MerchItem(
                        id = o.getInt("id"),
                        name = o.getString("name"),
                        description = o.optString("description", ""),
                        priceCents = o.getInt("price_cents"),
                        currency = o.optString("currency", "USD"),
                        category = o.optString("category", "Apparel"),
                        sizes = o.optString("sizes", "S,M,L,XL"),
                        imageUrl = if (o.isNull("image_url")) null else o.optString("image_url"),
                        inStock = o.optInt("in_stock", 1) == 1
                    )
                )
            }
        }
    }

    suspend fun fetchUpdates(): List<ShopUpdate> {
        val json = request("/api/updates")
        val arr = json.optJSONArray("updates") ?: JSONArray()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                add(
                    ShopUpdate(
                        id = o.getInt("id"),
                        title = o.getString("title"),
                        body = o.getString("body"),
                        pinned = o.optInt("pinned", 0) == 1,
                        createdAt = o.optString("created_at", "")
                    )
                )
            }
        }
    }

    suspend fun signUp(fullName: String, email: String, password: String): AuthResult {
        val payload = JSONObject()
            .put("full_name", fullName)
            .put("email", email)
            .put("password", password)
        val json = request("/api/auth/signup", method = "POST", jsonBody = payload)
        val u = json.getJSONObject("user")
        return AuthResult(
            token = json.getString("token"),
            user = UserProfile(u.getInt("id"), u.getString("full_name"), u.getString("email"))
        )
    }

    suspend fun login(email: String, password: String): AuthResult {
        val payload = JSONObject().put("email", email).put("password", password)
        val json = request("/api/auth/login", method = "POST", jsonBody = payload)
        val u = json.getJSONObject("user")
        return AuthResult(
            token = json.getString("token"),
            user = UserProfile(u.getInt("id"), u.getString("full_name"), u.getString("email"))
        )
    }

    suspend fun verifyOwner(ownerKey: String) {
        request("/api/owner/verify", method = "POST", ownerKey = ownerKey)
    }

    suspend fun fetchOwnerStats(ownerKey: String): OwnerStats {
        val json = request("/api/owner/stats", ownerKey = ownerKey)
        return OwnerStats(
            merchCount = json.optInt("merchCount", 0),
            inStockCount = json.optInt("inStockCount", 0),
            updatesCount = json.optInt("updatesCount", 0),
            usersCount = json.optInt("usersCount", 0)
        )
    }

    suspend fun publishUpdate(ownerKey: String, title: String, body: String, pinned: Boolean) {
        val payload = JSONObject()
            .put("title", title)
            .put("body", body)
            .put("pinned", pinned)
        request("/api/updates", method = "POST", jsonBody = payload, ownerKey = ownerKey)
    }

    suspend fun deleteUpdate(ownerKey: String, id: Int) {
        request("/api/updates/$id", method = "DELETE", ownerKey = ownerKey)
    }

    suspend fun addMerch(
        ownerKey: String,
        name: String,
        description: String,
        priceCents: Int,
        category: String,
        sizes: String
    ) {
        val payload = JSONObject()
            .put("name", name)
            .put("description", description)
            .put("price_cents", priceCents)
            .put("category", category)
            .put("sizes", sizes)
            .put("in_stock", true)
        request("/api/merch", method = "POST", jsonBody = payload, ownerKey = ownerKey)
    }

    suspend fun toggleMerchStock(ownerKey: String, id: Int, inStock: Boolean) {
        val payload = JSONObject().put("in_stock", inStock)
        request("/api/merch/$id", method = "PATCH", jsonBody = payload, ownerKey = ownerKey)
    }

    suspend fun deleteMerch(ownerKey: String, id: Int) {
        request("/api/merch/$id", method = "DELETE", ownerKey = ownerKey)
    }
}

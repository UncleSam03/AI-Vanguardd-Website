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

data class ShopSettings(
    val shopName: String,
    val currency: String,
    val paymentDetails: String
)

data class MerchItem(
    val id: Int,
    val name: String,
    val description: String,
    val priceCents: Int,
    val salePriceCents: Int?,
    val currency: String,
    val category: String,
    val sizes: String,
    val imageUrl: String?,
    val status: String
)

data class ShopUpdate(
    val id: Int,
    val title: String,
    val body: String,
    val pinned: Boolean,
    val createdAt: String
)

data class ShopNotification(
    val id: Int,
    val type: String,
    val title: String,
    val body: String
)

data class UserProfile(
    val id: Int,
    val fullName: String,
    val email: String,
    val phone: String,
    val notificationsEnabled: Boolean
)

data class AuthResult(
    val role: String,
    val token: String?,
    val ownerKey: String?,
    val user: UserProfile
)

data class OwnerStats(
    val merchCount: Int,
    val inStockCount: Int,
    val updatesCount: Int,
    val usersCount: Int
)

data class ShopOrder(
    val id: Int,
    val customerName: String,
    val customerPhone: String,
    val totalCents: Int,
    val currency: String,
    val fulfillmentType: String,
    val proofUrl: String?,
    val status: String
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
            if (!ownerKey.isNullOrBlank()) setRequestProperty("X-Owner-Key", ownerKey)
            if (!sessionToken.isNullOrBlank()) setRequestProperty("X-Session-Token", sessionToken)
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

    suspend fun fetchSettings(): ShopSettings {
        val json = request("/api/settings")
        return ShopSettings(
            shopName = json.optString("shopName", "Fides Apparell"),
            currency = json.optString("currency", "ZAR"),
            paymentDetails = json.optString("paymentDetails", "")
        )
    }

    suspend fun updateSettings(ownerKey: String, currency: String, paymentDetails: String) {
        val payload = JSONObject()
            .put("currency", currency)
            .put("paymentDetails", paymentDetails)
        request("/api/settings", method = "PATCH", jsonBody = payload, ownerKey = ownerKey)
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
                        salePriceCents = if (o.isNull("sale_price_cents")) null else o.optInt("sale_price_cents"),
                        currency = o.optString("currency", "ZAR"),
                        category = o.optString("category", "Apparel"),
                        sizes = o.optString("sizes", "S,M,L,XL"),
                        imageUrl = if (o.isNull("image_url")) null else o.optString("image_url"),
                        status = o.optString("status", if (o.optInt("in_stock", 1) == 1) "in_stock" else "out_of_stock")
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

    suspend fun fetchNotifications(): List<ShopNotification> {
        val json = request("/api/notifications")
        val arr = json.optJSONArray("notifications") ?: JSONArray()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                add(
                    ShopNotification(
                        id = o.getInt("id"),
                        type = o.optString("type", "new_item"),
                        title = o.getString("title"),
                        body = o.getString("body")
                    )
                )
            }
        }
    }

    suspend fun signUp(email: String, fullName: String, phone: String, password: String): AuthResult {
        val payload = JSONObject()
            .put("email", email)
            .put("full_name", fullName)
            .put("phone", phone)
            .put("password", password)
        val json = request("/api/auth/signup", method = "POST", jsonBody = payload)
        val u = json.getJSONObject("user")
        return AuthResult(
            role = "customer",
            token = json.getString("token"),
            ownerKey = null,
            user = UserProfile(
                id = u.getInt("id"),
                fullName = u.getString("full_name"),
                email = u.getString("email"),
                phone = u.optString("phone", ""),
                notificationsEnabled = u.optInt("notifications_enabled", 0) == 1
            )
        )
    }

    suspend fun login(email: String, password: String): AuthResult {
        val payload = JSONObject().put("email", email).put("password", password)
        val json = request("/api/auth/login", method = "POST", jsonBody = payload)
        val role = json.optString("role", "customer")
        val u = json.getJSONObject("user")
        return AuthResult(
            role = role,
            token = if (json.isNull("token")) null else json.optString("token"),
            ownerKey = if (json.isNull("ownerKey")) null else json.optString("ownerKey"),
            user = UserProfile(
                id = u.getInt("id"),
                fullName = u.getString("full_name"),
                email = u.getString("email"),
                phone = u.optString("phone", ""),
                notificationsEnabled = u.optInt("notifications_enabled", 0) == 1
            )
        )
    }

    suspend fun setNotifications(sessionToken: String, enabled: Boolean): Boolean {
        val payload = JSONObject().put("enabled", enabled)
        val json = request("/api/auth/notifications", method = "PATCH", jsonBody = payload, sessionToken = sessionToken)
        return json.optInt("notifications_enabled", 0) == 1
    }

    suspend fun completeOnboarding(sessionToken: String, fullName: String, phone: String): UserProfile {
        val payload = JSONObject().put("full_name", fullName).put("phone", phone)
        val json = request("/api/auth/onboarding", method = "PATCH", jsonBody = payload, sessionToken = sessionToken)
        val u = json.getJSONObject("user")
        return UserProfile(
            id = u.getInt("id"),
            fullName = u.getString("full_name"),
            email = u.getString("email"),
            phone = u.optString("phone", ""),
            notificationsEnabled = u.optInt("notifications_enabled", 0) == 1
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

    suspend fun fetchOwnerUsers(ownerKey: String): List<UserProfile> {
        val json = request("/api/owner/users", ownerKey = ownerKey)
        val arr = json.optJSONArray("users") ?: JSONArray()
        return buildList {
            for (i in 0 until arr.length()) {
                val u = arr.getJSONObject(i)
                add(
                    UserProfile(
                        id = u.getInt("id"),
                        fullName = u.optString("full_name", ""),
                        email = u.optString("email", ""),
                        phone = u.optString("phone", ""),
                        notificationsEnabled = u.optInt("notifications_enabled", 0) == 1
                    )
                )
            }
        }
    }

    suspend fun publishUpdate(ownerKey: String, title: String, body: String, pinned: Boolean) {
        val payload = JSONObject().put("title", title).put("body", body).put("pinned", pinned)
        request("/api/updates", method = "POST", jsonBody = payload, ownerKey = ownerKey)
    }

    suspend fun deleteUpdate(ownerKey: String, id: Int) {
        request("/api/updates/$id", method = "DELETE", ownerKey = ownerKey)
    }

    suspend fun uploadImage(ownerKey: String, bytes: ByteArray, contentType: String = "image/jpeg"): String = withContext(Dispatchers.IO) {
        val url = URL("$baseUrl/api/upload")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 15000
            readTimeout = 15000
            setRequestProperty("Content-Type", contentType)
            setRequestProperty("X-Owner-Key", ownerKey)
            outputStream.use { it.write(bytes) }
        }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.let { BufferedReader(InputStreamReader(it)).use { r -> r.readText() } } ?: "{}"
        val parsed = JSONObject(text)
        if (code !in 200..299) throw IllegalStateException(parsed.optString("error", "Upload failed ($code)"))
        parsed.getString("imageUrl")
    }

    suspend fun addMerch(
        ownerKey: String,
        name: String,
        description: String,
        priceCents: Int,
        salePriceCents: Int?,
        category: String,
        sizes: String,
        status: String,
        imageUrl: String? = null
    ) {
        val payload = JSONObject()
            .put("name", name)
            .put("description", description)
            .put("price_cents", priceCents)
            .put("category", category)
            .put("sizes", sizes)
            .put("status", status)
        if (salePriceCents != null) payload.put("sale_price_cents", salePriceCents)
        if (!imageUrl.isNullOrBlank()) payload.put("image_url", imageUrl)
        request("/api/merch", method = "POST", jsonBody = payload, ownerKey = ownerKey)
    }

    suspend fun updateMerchStatus(ownerKey: String, id: Int, status: String) {
        val payload = JSONObject().put("status", status)
        request("/api/merch/$id", method = "PATCH", jsonBody = payload, ownerKey = ownerKey)
    }

    suspend fun deleteMerch(ownerKey: String, id: Int) {
        request("/api/merch/$id", method = "DELETE", ownerKey = ownerKey)
    }

    suspend fun uploadProof(bytes: ByteArray, contentType: String = "image/jpeg"): String = withContext(Dispatchers.IO) {
        val url = URL("$baseUrl/api/orders/proof")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 15000
            readTimeout = 15000
            setRequestProperty("Content-Type", contentType)
            outputStream.use { it.write(bytes) }
        }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.let { BufferedReader(InputStreamReader(it)).use { r -> r.readText() } } ?: "{}"
        val parsed = JSONObject(text)
        if (code !in 200..299) throw IllegalStateException(parsed.optString("error", "Upload failed ($code)"))
        parsed.getString("imageUrl")
    }

    suspend fun placeOrder(
        sessionToken: String?,
        name: String,
        email: String,
        phone: String,
        itemsJson: JSONArray,
        proofUrl: String?
    ) {
        val payload = JSONObject()
            .put("customer_name", name)
            .put("customer_email", email)
            .put("customer_phone", phone)
            .put("fulfillment_type", "pickup")
            .put("items", itemsJson)
        if (!proofUrl.isNullOrBlank()) payload.put("proof_url", proofUrl)
        request("/api/orders", method = "POST", jsonBody = payload, sessionToken = sessionToken)
    }

    suspend fun fetchOrders(ownerKey: String): List<ShopOrder> {
        val json = request("/api/orders", ownerKey = ownerKey)
        val arr = json.optJSONArray("orders") ?: JSONArray()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                add(
                    ShopOrder(
                        id = o.getInt("id"),
                        customerName = o.optString("customer_name", ""),
                        customerPhone = o.optString("customer_phone", ""),
                        totalCents = o.optInt("total_cents", 0),
                        currency = o.optString("currency", "ZAR"),
                        fulfillmentType = o.optString("fulfillment_type", "pickup"),
                        proofUrl = if (o.isNull("proof_url")) null else o.optString("proof_url"),
                        status = o.optString("status", "pending_payment")
                    )
                )
            }
        }
    }
}

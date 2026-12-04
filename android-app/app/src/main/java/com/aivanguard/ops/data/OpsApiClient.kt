package com.aivanguard.ops.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class PasscodeRequiredException : Exception("Operator passcode required")
class ApiException(message: String) : Exception(message)

class OpsApiClient(private val settings: SettingsStore) {

    private suspend fun request(
        method: String,
        path: String,
        body: JSONObject? = null,
        timeoutMs: Int = 25000
    ): JSONObject = withContext(Dispatchers.IO) {
        val cleanBase = settings.apiBaseUrl.trim().trimEnd('/')
        val cleanPath = if (path.startsWith("/")) path else "/$path"
        val url = URL("$cleanBase$cleanPath")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 10000
            readTimeout = timeoutMs
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            val passcode = settings.opsPasscode
            if (passcode.isNotBlank()) {
                setRequestProperty("X-Ops-Passcode", passcode)
            }
            if (body != null) {
                doOutput = true
            }
        }

        try {
            if (body != null) {
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(body.toString())
                }
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let {
                BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use { r -> r.readText() }
            } ?: "{}"

            val json = try {
                JSONObject(text)
            } catch (_: Exception) {
                JSONObject().put("raw", text)
            }

            if (code == 401 || json.optString("error") == "PASSCODE_REQUIRED") {
                throw PasscodeRequiredException()
            }
            if (code !in 200..299) {
                throw ApiException(json.optString("error", "HTTP $code"))
            }
            json
        } finally {
            conn.disconnect()
        }
    }

    suspend fun fetchOverview(): OverviewData {
        val j = request("GET", "/overview")
        val quota = j.optJSONObject("emailQuota")
        return OverviewData(
            storageMode = j.optString("storageMode", "cloud"),
            totalLeads = j.optInt("totalLeads", 0),
            qualifiedLeads = j.optInt("qualifiedLeads", 0),
            previewsLive = j.optInt("previewsLive", 0),
            activeTenantsCount = j.optInt("activeTenantsCount", 0),
            totalBookings = j.optInt("totalBookings", 0),
            outreachQueued = j.optInt("outreachQueued", 0),
            outreachSent = j.optInt("outreachSent", 0),
            outreachReplied = j.optInt("outreachReplied", 0),
            replyRatePct = j.optDouble("replyRatePct", 0.0),
            studioSubmissions = j.optInt("studioSubmissions", 0),
            collectedGbp = j.optInt("collectedGbp", 0),
            pendingGbp = j.optInt("pendingGbp", 0),
            overdueGbp = j.optInt("overdueGbp", 0),
            mrrGbp = j.optInt("mrrGbp", 0),
            projectedAnnualGbp = j.optInt("projectedAnnualGbp", 0),
            emailSentToday = quota?.optInt("sentToday", 0) ?: 0,
            emailDailyCap = quota?.optInt("dailyCap", 25) ?: 25,
            lastAutonomousCycleAt = j.optString("lastAutonomousCycleAt", "").ifBlank { null },
            lastSyncAt = j.optString("lastSyncAt", "").ifBlank { null }
        )
    }

    suspend fun fetchServicesStatus(): ServicesStatus {
        val j = request("GET", "/services/status")
        val mon = j.optJSONObject("monitorApi")
        val rec = j.optJSONObject("receptionistBot")
        val mail = j.optJSONObject("mailerService")
        val tg = j.optJSONObject("telegramBot")
        return ServicesStatus(
            apiOnline = mon?.optBoolean("online", false) ?: false,
            apiDetail = mon?.optString("detail", "") ?: "",
            receptionistOnline = rec?.optBoolean("online", false) ?: false,
            receptionistDetail = rec?.optString("detail", "") ?: "",
            mailerOnline = mail?.optBoolean("online", false) ?: false,
            mailerDetail = mail?.optString("detail", "") ?: "",
            telegramOnline = tg?.optBoolean("online", false) ?: false,
            telegramDetail = tg?.optString("detail", "") ?: ""
        )
    }

    suspend fun fetchLeads(): List<LeadItem> {
        val arr = request("GET", "/leads").optJSONArray("items") ?: JSONArray()
        return (0 until arr.length()).map { idx ->
            val o = arr.getJSONObject(idx)
            LeadItem(
                id = o.optString("id"),
                slug = o.optString("slug"),
                businessName = o.optString("businessName"),
                trade = o.optString("trade"),
                city = o.optString("city"),
                postcodeArea = o.optString("postcodeArea"),
                entityType = o.optString("entityType", "sole_trader"),
                estimatedAnnualGbp = o.optInt("estimatedAnnualGbp", 0),
                gapScore = o.optInt("gapScore", 0),
                gapBadge = o.optString("gapBadge", "No Website"),
                phone = o.optString("phone", "").ifBlank { null },
                email = o.optString("email", "").ifBlank { null },
                previewUrl = o.optString("previewUrl"),
                previewLive = o.optBoolean("previewLive", false),
                stage = o.optString("stage", "qualified")
            )
        }
    }

    suspend fun fetchOutbox(): List<OutboxItem> {
        val arr = request("GET", "/outbox").optJSONArray("items") ?: JSONArray()
        return (0 until arr.length()).map { idx ->
            val o = arr.getJSONObject(idx)
            val mail = o.optJSONObject("b2bEmail")
            val links = o.optJSONObject("deepLinks")
            OutboxItem(
                id = o.optString("id"),
                slug = o.optString("slug"),
                businessName = o.optString("businessName"),
                city = o.optString("city"),
                trade = o.optString("trade"),
                entityType = o.optString("entityType", "sole_trader"),
                status = o.optString("status", "queued"),
                previewUrl = o.optString("previewUrl"),
                studioUrl = o.optString("studioUrl"),
                emailTo = mail?.optString("to", "")?.ifBlank { null },
                emailSubject = mail?.optString("subject", "")?.ifBlank { null },
                emailBlockedReason = o.optString("emailBlockedReason", "").ifBlank { null },
                whatsappMsg = o.optString("whatsappMsg"),
                facebookDm = o.optString("facebookDm"),
                whatsappLink = links?.optString("whatsapp", "")?.ifBlank { null },
                facebookLink = links?.optString("facebook", "")?.ifBlank { null }
            )
        }
    }

    suspend fun fetchSubmissions(): List<SubmissionItem> {
        val arr = request("GET", "/submissions").optJSONArray("items") ?: JSONArray()
        return (0 until arr.length()).map { idx ->
            val o = arr.getJSONObject(idx)
            SubmissionItem(
                id = o.optString("id"),
                templateId = o.optString("templateId", "tpl-001"),
                businessName = o.optString("businessName"),
                slug = o.optString("slug"),
                trade = o.optString("trade"),
                city = o.optString("city"),
                plan = o.optString("plan", "starter"),
                monthlyGbp = o.optInt("monthlyGbp", 149),
                status = o.optString("status", "new"),
                contactEmail = o.optString("contactEmail"),
                whatsapp = o.optString("whatsapp"),
                customNote = o.optString("customNote")
            )
        }
    }

    suspend fun fetchTenants(): List<TenantItem> {
        val arr = request("GET", "/tenants").optJSONArray("items") ?: JSONArray()
        return (0 until arr.length()).map { idx ->
            val o = arr.getJSONObject(idx)
            TenantItem(
                id = o.optString("id"),
                slug = o.optString("slug"),
                businessName = o.optString("businessName"),
                trade = o.optString("trade"),
                city = o.optString("city"),
                plan = o.optString("plan", "starter"),
                monthlyGbp = o.optInt("monthlyGbp", 149),
                status = o.optString("status", "active"),
                liveUrl = o.optString("liveUrl")
            )
        }
    }

    suspend fun fetchInvoices(): List<InvoiceItem> {
        val arr = request("GET", "/invoices").optJSONArray("items") ?: JSONArray()
        return (0 until arr.length()).map { idx ->
            val o = arr.getJSONObject(idx)
            InvoiceItem(
                id = o.optString("id"),
                invoiceNumber = o.optString("invoiceNumber"),
                service = o.optString("service", "trades"),
                plan = o.optString("plan", "starter"),
                clientName = o.optString("clientName"),
                clientEmail = o.optString("clientEmail"),
                amountGbp = o.optInt("amountGbp", 149),
                billingCycle = o.optString("billingCycle", "monthly"),
                status = o.optString("status", "draft"),
                paymentMethod = o.optString("paymentMethod", "bank_transfer"),
                checkoutUrl = o.optString("checkoutUrl", "").ifBlank { null },
                issuedAt = o.optString("issuedAt")
            )
        }
    }

    suspend fun fetchEvents(limit: Int = 40): List<EventItem> {
        val arr = request("GET", "/events?limit=$limit").optJSONArray("items") ?: JSONArray()
        return (0 until arr.length()).map { idx ->
            val o = arr.getJSONObject(idx)
            EventItem(
                id = o.optString("id"),
                type = o.optString("type"),
                source = o.optString("source"),
                severity = o.optString("severity", "info"),
                message = o.optString("message"),
                timestamp = o.optString("timestamp")
            )
        }
    }

    suspend fun runAgentTask(task: String, city: String = ""): JSONObject {
        val body = JSONObject().put("task", task)
        if (city.isNotBlank()) body.put("city", city.trim())
        return request("POST", "/agents/run", body, timeoutMs = 55000)
    }

    suspend fun sendOutboxEmail(slugOrId: String): JSONObject =
        request("POST", "/outbox/$slugOrId/send", JSONObject(), timeoutMs = 20000)

    suspend fun updateOutboxStatus(id: String, status: String): JSONObject =
        request("PATCH", "/outbox/$id", JSONObject().put("status", status))

    suspend fun updateLeadStage(id: String, stage: String): JSONObject =
        request("PATCH", "/leads/$id", JSONObject().put("stage", stage))

    suspend fun createLead(
        businessName: String,
        trade: String,
        city: String,
        entityType: String,
        phone: String,
        email: String
    ): JSONObject {
        val body = JSONObject()
            .put("businessName", businessName)
            .put("trade", trade)
            .put("city", city)
            .put("entityType", entityType)
            .put("phone", phone)
            .put("email", email)
        return request("POST", "/leads", body)
    }

    suspend fun fulfillTenant(submissionId: String, slug: String): JSONObject =
        request(
            "POST",
            "/tenants/fulfill",
            JSONObject().put("submissionId", submissionId).put("slug", slug),
            timeoutMs = 25000
        )

    suspend fun createInvoice(
        service: String,
        plan: String,
        clientName: String,
        clientEmail: String,
        amountGbp: Int,
        sendEmailNow: Boolean
    ): JSONObject {
        val body = JSONObject()
            .put("service", service)
            .put("plan", plan)
            .put("clientName", clientName)
            .put("clientEmail", clientEmail)
            .put("amountGbp", amountGbp)
            .put("sendEmailNow", sendEmailNow)
        return request("POST", "/invoices", body)
    }

    suspend fun markInvoicePaid(id: String): JSONObject =
        request("PATCH", "/invoices/$id", JSONObject().put("status", "paid"))

    suspend fun emailInvoice(id: String): JSONObject =
        request("POST", "/invoices/$id/send", JSONObject())
}

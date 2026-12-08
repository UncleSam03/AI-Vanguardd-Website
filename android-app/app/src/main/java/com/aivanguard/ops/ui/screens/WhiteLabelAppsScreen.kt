package com.aivanguard.ops.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class AppRequestItem(
    val id: String,
    val brandName: String,
    val ownerName: String,
    val email: String,
    val phone: String,
    val currency: String,
    val logoUrl: String,
    val primaryColor: String,
    val accentColor: String,
    val notes: String,
    val status: String
)

data class ProvisionedStoreInfo(
    val shopName: String,
    val liveUrl: String,
    val ownerEmail: String,
    val tempPassword: String,
    val apkBuildTriggered: Boolean,
    val apkBuildError: String
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WhiteLabelAppsScreen(onClose: () -> Unit) {
    var requests by remember { mutableStateOf<List<AppRequestItem>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var busyId by remember { mutableStateOf<String?>(null) }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }
    var provisioned by remember { mutableStateOf<ProvisionedStoreInfo?>(null) }

    val scope = rememberCoroutineScope()
    val context = androidx.compose.ui.platform.LocalContext.current

    fun loadRequests() {
        scope.launch {
            loading = true
            try {
                val list = withContext(Dispatchers.IO) {
                    val conn = (URL("https://aivanguardd.com/api/app-requests").openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 10000
                        readTimeout = 10000
                    }
                    val text = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                    val arr = JSONObject(text).optJSONArray("requests") ?: JSONArray()
                    buildList {
                        for (i in 0 until arr.length()) {
                            val o = arr.getJSONObject(i)
                            add(
                                AppRequestItem(
                                    id = o.optString("id", ""),
                                    brandName = o.optString("brandName", ""),
                                    ownerName = o.optString("ownerName", ""),
                                    email = o.optString("email", ""),
                                    phone = o.optString("phone", ""),
                                    currency = o.optString("currency", "ZAR"),
                                    logoUrl = o.optString("logoUrl", ""),
                                    primaryColor = o.optString("primaryColor", "#111111"),
                                    accentColor = o.optString("accentColor", "#6366f1"),
                                    notes = o.optString("notes", ""),
                                    status = o.optString("status", "new")
                                )
                            )
                        }
                    }
                }
                requests = list
            } catch (e: Exception) {
                isError = true
                statusMsg = e.message ?: "Failed to load requests"
            } finally {
                loading = false
            }
        }
    }

    suspend fun patchRequestStatus(id: String, status: String) {
        withContext(Dispatchers.IO) {
            val conn = (URL("https://aivanguardd.com/api/app-requests").openConnection() as HttpURLConnection).apply {
                requestMethod = "PATCH"
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                connectTimeout = 10000
                readTimeout = 10000
            }
            val body = JSONObject().put("id", id).put("status", status).toString()
            OutputStreamWriter(conn.outputStream).use { it.write(body) }
            conn.responseCode
        }
    }

    fun approveAndCreateStore(r: AppRequestItem) {
        scope.launch {
            busyId = r.id
            isError = false
            provisioned = null
            statusMsg = "Creating store for ${r.brandName}..."
            try {
                val result = withContext(Dispatchers.IO) {
                    val conn = (URL("https://aivanguardd.com/api/provision-tenant").openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json")
                        connectTimeout = 15000
                        readTimeout = 15000
                    }
                    val payload = JSONObject()
                        .put("brandName", r.brandName)
                        .put("ownerName", r.ownerName)
                        .put("email", r.email)
                        .put("currency", r.currency)
                        .put("logoUrl", r.logoUrl)
                        .put("primaryColor", r.primaryColor)
                        .put("accentColor", r.accentColor)
                        .toString()
                    OutputStreamWriter(conn.outputStream).use { it.write(payload) }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val respText = BufferedReader(InputStreamReader(stream)).use { it.readText() }
                    val json = JSONObject(respText)
                    if (code !in 200..299) {
                        throw Exception(json.optString("error", "Failed to create store (HTTP $code)"))
                    }
                    ProvisionedStoreInfo(
                        shopName = json.optString("shopName", r.brandName),
                        liveUrl = json.optString("liveUrl", ""),
                        ownerEmail = json.optString("ownerEmail", r.email),
                        tempPassword = json.optString("tempPassword", ""),
                        apkBuildTriggered = json.optBoolean("apkBuildTriggered", false),
                        apkBuildError = json.optString("apkBuildError", "")
                    )
                }
                patchRequestStatus(r.id, "live")
                provisioned = result
                statusMsg = "${result.shopName} is live!"
                loadRequests()
            } catch (e: Exception) {
                isError = true
                statusMsg = e.message ?: "Provisioning failed"
            } finally {
                busyId = null
            }
        }
    }

    fun togglePauseStore(r: AppRequestItem) {
        scope.launch {
            val nextPaused = r.status != "paused"
            busyId = r.id
            isError = false
            statusMsg = "${if (nextPaused) "Pausing" else "Reactivating"} ${r.brandName}..."
            try {
                withContext(Dispatchers.IO) {
                    val conn = (URL("https://aivanguardd.com/api/toggle-tenant-status").openConnection() as HttpURLConnection).apply {
                        requestMethod = "PATCH"
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json")
                        connectTimeout = 10000
                        readTimeout = 10000
                    }
                    val payload = JSONObject()
                        .put("brandName", r.brandName)
                        .put("status", if (nextPaused) "paused" else "active")
                        .toString()
                    OutputStreamWriter(conn.outputStream).use { it.write(payload) }
                    val code = conn.responseCode
                    if (code !in 200..299) {
                        val errText = BufferedReader(InputStreamReader(conn.errorStream)).use { it.readText() }
                        throw Exception(JSONObject(errText).optString("error", "Status update failed"))
                    }
                }
                patchRequestStatus(r.id, if (nextPaused) "paused" else "live")
                statusMsg = "${r.brandName} is now ${if (nextPaused) "paused" else "live"}."
                loadRequests()
            } catch (e: Exception) {
                isError = true
                statusMsg = e.message ?: "Failed to update status"
            } finally {
                busyId = null
            }
        }
    }

    fun buildShareText(info: ProvisionedStoreInfo): String =
        "Hi! Your ${info.shopName} store is live:\n" +
            "Store URL: ${info.liveUrl}\n" +
            "Owner Email: ${info.ownerEmail}\n" +
            "Password: ${info.tempPassword}"

    LaunchedEffect(Unit) { loadRequests() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("White-Label Apps") },
                actions = {
                    IconButton(onClick = { loadRequests() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                    }
                    IconButton(onClick = onClose) {
                        Icon(Icons.Default.Close, contentDescription = "Close")
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.padding(padding).fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (loading) {
                item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
            }

            statusMsg?.let { msg ->
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(
                            containerColor = if (isError) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.secondaryContainer
                        )
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(msg, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
                            provisioned?.let { info ->
                                Text("URL: ${info.liveUrl}", style = MaterialTheme.typography.bodySmall)
                                Text("Email: ${info.ownerEmail}", style = MaterialTheme.typography.bodySmall)
                                Text("Password: ${info.tempPassword}", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                                Text(
                                    if (info.apkBuildTriggered) "Android APK: Building (~2-3 mins)"
                                    else "Android APK: ${info.apkBuildError.ifBlank { "Not triggered" }}",
                                    style = MaterialTheme.typography.labelSmall
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(onClick = {
                                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                        cm.setPrimaryClip(ClipData.newPlainText("Store Details", buildShareText(info)))
                                        statusMsg = "Copied ${info.shopName} details!"
                                    }) {
                                        Text("Copy Details")
                                    }
                                    OutlinedButton(onClick = {
                                        val intent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_TEXT, buildShareText(info))
                                        }
                                        context.startActivity(Intent.createChooser(intent, "Send Store Details"))
                                    }) {
                                        Text("Share")
                                    }
                                }
                            }
                        }
                    }
                }
            }

            item {
                Text("Incoming White-Label Requests", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }

            if (requests.isEmpty()) {
                item { Text("No white-label app requests yet.", style = MaterialTheme.typography.bodySmall) }
            } else {
                items(requests, key = { it.id }) { r ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(r.brandName, fontWeight = FontWeight.Bold)
                                Text("${r.currency} · ${r.status}", style = MaterialTheme.typography.labelSmall)
                            }
                            Text(
                                "${r.ownerName} · ${r.email}" + if (r.phone.isNotBlank()) " · ${r.phone}" else "",
                                style = MaterialTheme.typography.bodySmall
                            )
                            if (r.notes.isNotBlank()) {
                                Text(r.notes, style = MaterialTheme.typography.bodySmall)
                            }
                            Spacer(Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { approveAndCreateStore(r) },
                                    enabled = busyId != r.id
                                ) {
                                    Text(if (busyId == r.id) "Creating..." else "Approve & Create Store")
                                }
                                if (r.status == "live" || r.status == "paused") {
                                    OutlinedButton(
                                        onClick = { togglePauseStore(r) },
                                        enabled = busyId != r.id
                                    ) {
                                        Text(if (r.status == "paused") "Reactivate" else "Pause")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

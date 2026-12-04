package com.aivanguard.ops.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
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
    val notes: String,
    val status: String
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WhiteLabelAppsScreen(onClose: () -> Unit) {
    var requests by remember { mutableStateOf<List<AppRequestItem>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }

    var apiUrl by remember { mutableStateOf("https://apparel-shop-api.samukeliso.workers.dev") }
    var masterKey by remember { mutableStateOf("") }
    var ownerEmail by remember { mutableStateOf("") }
    var ownerPassword by remember { mutableStateOf("") }
    var statusMsg by remember { mutableStateOf<String?>(null) }

    val scope = rememberCoroutineScope()
    val context = androidx.compose.ui.platform.LocalContext.current

    fun loadRequests() {
        scope.launch {
            loading = true
            try {
                val list = withContext(Dispatchers.IO) {
                    val conn = (URL("https://aivanguardd.com/api/app-requests").openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 8000
                        readTimeout = 8000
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
                                    notes = o.optString("notes", ""),
                                    status = o.optString("status", "new")
                                )
                            )
                        }
                    }
                }
                requests = list
            } catch (e: Exception) {
                statusMsg = e.message
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) { loadRequests() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("White-Label Apps & Owners") },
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
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Text(msg, modifier = Modifier.padding(12.dp), style = MaterialTheme.typography.bodySmall)
                    }
                }
            }

            item {
                Text("Incoming App Requests", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }

            if (requests.isEmpty()) {
                item { Text("No white-label app requests yet.", style = MaterialTheme.typography.bodySmall) }
            } else {
                items(requests, key = { it.id }) { r ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(r.brandName, fontWeight = FontWeight.Bold)
                                Text("${r.currency} · ${r.status}", style = MaterialTheme.typography.labelSmall)
                            }
                            Text("${r.ownerName} · ${r.email}", style = MaterialTheme.typography.bodySmall)
                            if (r.notes.isNotBlank()) Text(r.notes, style = MaterialTheme.typography.bodySmall)
                            Spacer(Modifier.height(6.dp))
                            TextButton(onClick = { ownerEmail = r.email }) { Text("Use Email Below") }
                        }
                    }
                }
            }

            item {
                HorizontalDivider()
                Spacer(Modifier.height(6.dp))
                Text("Issue / Update Owner Credentials", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = apiUrl, onValueChange = { apiUrl = it }, label = { Text("Store Worker API URL") }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = masterKey, onValueChange = { masterKey = it }, label = { Text("Master OWNER_KEY") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = ownerEmail, onValueChange = { ownerEmail = it }, label = { Text("Owner Email") }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = ownerPassword, onValueChange = { ownerPassword = it }, label = { Text("Temporary Password (min 6 chars)") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = {
                        scope.launch {
                            try {
                                val (msg, mailto) = withContext(Dispatchers.IO) {
                                    val conn = (URL("https://aivanguardd.com/api/owner-credentials").openConnection() as HttpURLConnection).apply {
                                        requestMethod = "POST"
                                        doOutput = true
                                        setRequestProperty("Content-Type", "application/json")
                                        OutputStreamWriter(outputStream).use {
                                            it.write(
                                                JSONObject()
                                                    .put("apiUrl", apiUrl.trim())
                                                    .put("masterKey", masterKey.trim())
                                                    .put("ownerEmail", ownerEmail.trim())
                                                    .put("ownerPassword", ownerPassword)
                                                    .toString()
                                            )
                                        }
                                    }
                                    val code = conn.responseCode
                                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                                    val body = BufferedReader(InputStreamReader(stream)).use { it.readText() }
                                    val parsed = JSONObject(body)
                                    if (code !in 200..299) throw IllegalStateException(parsed.optString("error", "Failed ($code)"))
                                    val emailed = parsed.optBoolean("emailed", false)
                                    val mailtoUrl = parsed.optString("mailtoUrl", "")
                                    val label = if (emailed) "Credentials set & emailed to ${parsed.optString("ownerEmail")}!" else "Credentials set for ${parsed.optString("ownerEmail")}!"
                                    label to mailtoUrl
                                }
                                statusMsg = msg
                                ownerPassword = ""
                                if (mailto.isNotBlank() && !msg.contains("emailed")) {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(mailto)))
                                }
                            } catch (e: Exception) {
                                statusMsg = e.message
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Set & Email Owner Credentials")
                }
            }
        }
    }
}

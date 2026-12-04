package com.aivanguard.ops.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp

@Composable
fun PasscodeDialog(
    errorMessage: String?,
    onUnlock: (String) -> Unit
) {
    var code by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = {},
        title = { Text("Unlock AI Vanguard HQ") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(errorMessage ?: "Enter your OPS_PASSCODE to connect to your Cloud HQ.")
                OutlinedTextField(
                    value = code,
                    onValueChange = { code = it },
                    label = { Text("Operator Passcode") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(onClick = { if (code.isNotBlank()) onUnlock(code) }) {
                Text("Unlock")
            }
        }
    )
}

@Composable
fun SettingsDialog(
    initialApiBase: String,
    initialNotifications: Boolean,
    initialBiometricLock: Boolean,
    onDismiss: () -> Unit,
    onSave: (String, String, Boolean, Boolean) -> Unit,
    onTestNotification: () -> Unit
) {
    var apiBase by remember { mutableStateOf(initialApiBase) }
    var passcode by remember { mutableStateOf("") }
    var notifications by remember { mutableStateOf(initialNotifications) }
    var biometricLock by remember { mutableStateOf(initialBiometricLock) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Cloud Connection & Alerts") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = apiBase,
                    onValueChange = { apiBase = it },
                    label = { Text("Cloud API URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = passcode,
                    onValueChange = { passcode = it },
                    label = { Text("Update OPS_PASSCODE (optional)") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Biometric Unlock (Fingerprint/Face)")
                    Switch(checked = biometricLock, onCheckedChange = { biometricLock = it })
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Background Push Alerts (15m)")
                    Switch(checked = notifications, onCheckedChange = { notifications = it })
                }
                OutlinedButton(onClick = onTestNotification, modifier = Modifier.fillMaxWidth()) {
                    Text("Send Test Android Notification")
                }
            }
        },
        confirmButton = {
            Button(onClick = { onSave(apiBase, passcode, notifications, biometricLock) }) {
                Text("Save")
            }
        },
        dismissButton = {
            OutlinedButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}

@Composable
fun AddLeadDialog(
    onDismiss: () -> Unit,
    onConfirm: (String, String, String, String, String, String) -> Unit
) {
    var businessName by remember { mutableStateOf("") }
    var trade by remember { mutableStateOf("Plumbing & Heating") }
    var city by remember { mutableStateOf("Manchester") }
    var isLtd by remember { mutableStateOf(true) }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add UK/IE Trade Lead") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = businessName, onValueChange = { businessName = it }, label = { Text("Business Name") }, singleLine = true)
                OutlinedTextField(value = trade, onValueChange = { trade = it }, label = { Text("Trade") }, singleLine = true)
                OutlinedTextField(value = city, onValueChange = { city = it }, label = { Text("City") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = isLtd, onClick = { isLtd = true }, label = { Text("Ltd (Email OK)") })
                    FilterChip(selected = !isLtd, onClick = { isLtd = false }, label = { Text("Sole Trader") })
                }
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone / WhatsApp") }, singleLine = true)
                if (isLtd) {
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Corporate Email") }, singleLine = true)
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                if (businessName.isNotBlank()) {
                    onConfirm(businessName, trade, city, if (isLtd) "corporate_ltd" else "sole_trader", phone, email)
                }
            }) { Text("Save Lead") }
        },
        dismissButton = {
            OutlinedButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun CreateInvoiceDialog(
    onDismiss: () -> Unit,
    onConfirm: (String, String, String, String, Int, Boolean) -> Unit
) {
    var service by remember { mutableStateOf("trades") }
    var plan by remember { mutableStateOf("starter") }
    var clientName by remember { mutableStateOf("") }
    var clientEmail by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("149") }
    var sendNow by remember { mutableStateOf(true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Issue GBP (£) Invoice") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = service == "trades" && plan == "starter", onClick = {
                        service = "trades"; plan = "starter"; amount = "149"
                    }, label = { Text("£149/mo") })
                    FilterChip(selected = service == "trades" && plan == "growth", onClick = {
                        service = "trades"; plan = "growth"; amount = "249"
                    }, label = { Text("£249/mo") })
                    FilterChip(selected = service == "csv", onClick = {
                        service = "csv"; plan = "sprint"; amount = "160"
                    }, label = { Text("£160 CSV") })
                }
                OutlinedTextField(value = clientName, onValueChange = { clientName = it }, label = { Text("Client Name") }, singleLine = true)
                OutlinedTextField(value = clientEmail, onValueChange = { clientEmail = it }, label = { Text("Client Email") }, singleLine = true)
                OutlinedTextField(
                    value = amount,
                    onValueChange = { amount = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Amount (GBP)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Email invoice immediately")
                    Switch(checked = sendNow, onCheckedChange = { sendNow = it })
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                if (clientName.isNotBlank()) {
                    onConfirm(service, plan, clientName, clientEmail, amount.toIntOrNull() ?: 149, sendNow)
                }
            }) { Text("Issue Invoice") }
        },
        dismissButton = {
            OutlinedButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

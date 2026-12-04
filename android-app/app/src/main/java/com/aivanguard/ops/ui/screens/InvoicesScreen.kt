package com.aivanguard.ops.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.aivanguard.ops.data.InvoiceItem
import com.aivanguard.ops.ui.theme.Amber500
import com.aivanguard.ops.ui.theme.Emerald500
import com.aivanguard.ops.ui.theme.Rose500

@Composable
fun InvoicesScreen(
    invoices: List<InvoiceItem>,
    busyAction: String?,
    onCreateInvoice: (String, String, String, String, Int, Boolean) -> Unit,
    onMarkPaid: (String) -> Unit,
    onEmailInvoice: (String) -> Unit
) {
    var showCreate by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(onClick = { showCreate = true }) {
                Icon(Icons.Default.Add, contentDescription = "New GBP Invoice")
            }
        }
    ) { pad ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(pad),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                Text(
                    text = "GBP (£) Invoices & Standing Orders",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Payoneer UK Faster Payments · Paddle/Dodo Card · Skrill",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (invoices.isEmpty()) {
                item {
                    Text(
                        text = "No GBP invoices yet. Tap + to issue your first invoice.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                items(invoices, key = { it.id }) { inv ->
                    val statusColor = when (inv.status) {
                        "paid" -> Emerald500
                        "overdue" -> Rose500
                        else -> Amber500
                    }
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(inv.invoiceNumber, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                Surface(color = statusColor.copy(alpha = 0.15f), shape = RoundedCornerShape(16.dp)) {
                                    Text(
                                        text = inv.status.uppercase(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = statusColor,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            }
                            Text("${inv.clientName} · £${inv.amountGbp} GBP (${inv.billingCycle})", style = MaterialTheme.typography.bodyMedium)
                            if (inv.clientEmail.isNotBlank()) {
                                Text(inv.clientEmail, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 4.dp)) {
                                if (inv.status != "paid") {
                                    Button(
                                        onClick = { onMarkPaid(inv.id) },
                                        enabled = busyAction == null
                                    ) {
                                        Icon(Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(Modifier.size(4.dp))
                                        Text("Mark Paid & Fulfill")
                                    }
                                }
                                if (inv.clientEmail.isNotBlank()) {
                                    OutlinedButton(
                                        onClick = { onEmailInvoice(inv.id) },
                                        enabled = busyAction == null
                                    ) {
                                        Icon(Icons.Default.Email, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(Modifier.size(4.dp))
                                        Text("Email")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        CreateInvoiceDialog(
            onDismiss = { showCreate = false },
            onConfirm = { service, plan, clientName, clientEmail, amountGbp, sendNow ->
                onCreateInvoice(service, plan, clientName, clientEmail, amountGbp, sendNow)
                showCreate = false
            }
        )
    }
}

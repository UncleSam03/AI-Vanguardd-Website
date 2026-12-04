package com.aivanguard.ops

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Alignment
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Mail
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Smartphone
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.viewmodel.compose.viewModel
import com.aivanguard.ops.auth.BiometricAuthHelper
import com.aivanguard.ops.data.SettingsStore
import com.aivanguard.ops.ui.OpsViewModel
import com.aivanguard.ops.ui.screens.BuildsAndClientsScreen
import com.aivanguard.ops.ui.screens.InvoicesScreen
import com.aivanguard.ops.ui.screens.LeadsScreen
import com.aivanguard.ops.ui.screens.OutboxScreen
import com.aivanguard.ops.ui.screens.OverviewScreen
import com.aivanguard.ops.ui.screens.PasscodeDialog
import com.aivanguard.ops.ui.screens.SettingsDialog
import com.aivanguard.ops.ui.screens.WhiteLabelAppsScreen
import com.aivanguard.ops.ui.theme.AIVanguardTheme
import com.aivanguard.ops.worker.OpsAlertWorker

class MainActivity : FragmentActivity() {
    private val notifPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* granted or denied gracefully */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        OpsAlertWorker.schedule(this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        val settings = SettingsStore(this)
        val shouldRequireBiometric =
            settings.biometricLockEnabled && BiometricAuthHelper.isDeviceAuthAvailable(this)

        setContent {
            AIVanguardTheme(darkTheme = true) {
                var unlocked by remember { mutableStateOf(!shouldRequireBiometric) }
                var authError by remember { mutableStateOf<String?>(null) }

                LaunchedEffect(Unit) {
                    if (!unlocked) {
                        BiometricAuthHelper.authenticate(
                            activity = this@MainActivity,
                            onSuccess = { unlocked = true },
                            onError = { msg -> authError = msg }
                        )
                    }
                }

                if (unlocked) {
                    OpsAppRoot()
                } else {
                    BiometricLockScreen(
                        errorMessage = authError,
                        onRetry = {
                            authError = null
                            BiometricAuthHelper.authenticate(
                                activity = this@MainActivity,
                                onSuccess = { unlocked = true },
                                onError = { msg -> authError = msg }
                            )
                        }
                    )
                }
            }
        }
    }
}

@Composable
fun BiometricLockScreen(
    errorMessage: String?,
    onRetry: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(32.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = Icons.Default.Fingerprint,
                contentDescription = "Biometric Lock",
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(72.dp)
            )
            Spacer(Modifier.size(20.dp))
            Text(
                text = "AI Vanguard Ops",
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.size(8.dp))
            Text(
                text = errorMessage ?: "Verify with your fingerprint, face, or device PIN to access Cloud HQ.",
                style = MaterialTheme.typography.bodyMedium,
                color = if (errorMessage != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Spacer(Modifier.size(24.dp))
            Button(onClick = onRetry) {
                Icon(Icons.Default.Fingerprint, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.size(8.dp))
                Text("Unlock with Biometrics")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OpsAppRoot(vm: OpsViewModel = viewModel()) {
    val state by vm.state.collectAsState()
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }
    var selectedTab by remember { mutableIntStateOf(0) }
    var showSettings by remember { mutableStateOf(false) }
    var showWhiteLabelApps by remember { mutableStateOf(false) }

    LaunchedEffect(state.toastMessage) {
        val msg = state.toastMessage
        if (msg != null) {
            snackbarHostState.showSnackbar(msg)
            vm.clearToast()
        }
    }

    val tabs = listOf(
        "HQ" to Icons.Default.Dashboard,
        "Leads" to Icons.Default.Groups,
        "Outbox" to Icons.Default.Mail,
        "Builds" to Icons.Default.Build,
        "GBP" to Icons.Default.Receipt
    )

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = { Text("AI Vanguard Ops") },
                actions = {
                    IconButton(onClick = { showWhiteLabelApps = true }) {
                        Icon(Icons.Default.Smartphone, contentDescription = "White-Label Apps")
                    }
                    IconButton(onClick = { vm.refreshAll() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                    }
                    IconButton(onClick = { showSettings = true }) {
                        Icon(Icons.Default.Settings, contentDescription = "Settings")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                tabs.forEachIndexed { idx, (label, icon) ->
                    NavigationBarItem(
                        selected = selectedTab == idx,
                        onClick = { selectedTab = idx },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label) }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            if (state.loading || state.busyAction != null) {
                LinearProgressIndicator(
                    modifier = Modifier
                        .fillMaxWidth()
                        .align(Alignment.TopCenter)
                )
            }

            when (selectedTab) {
                0 -> OverviewScreen(state = state, onRunAgent = { vm.runAgent(it) })
                1 -> LeadsScreen(
                    leads = state.leads,
                    onAddLead = { n, t, c, e, p, m -> vm.createLead(n, t, c, e, p, m) },
                    onUpdateStage = { id, st -> vm.updateLeadStage(id, st) }
                )
                2 -> OutboxScreen(
                    outbox = state.outbox,
                    busyAction = state.busyAction,
                    onSendEmail = { vm.sendOutboxEmail(it) },
                    onUpdateStatus = { id, st -> vm.updateOutboxStatus(id, st) }
                )
                3 -> BuildsAndClientsScreen(
                    submissions = state.submissions,
                    tenants = state.tenants,
                    busyAction = state.busyAction,
                    onFulfill = { subId, slug -> vm.fulfillTenant(subId, slug) }
                )
                4 -> InvoicesScreen(
                    invoices = state.invoices,
                    busyAction = state.busyAction,
                    onCreateInvoice = { s, p, n, e, a, send -> vm.createInvoice(s, p, n, e, a, send) },
                    onMarkPaid = { vm.markInvoicePaid(it) },
                    onEmailInvoice = { vm.emailInvoice(it) }
                )
            }
        }
    }

    if (state.passcodeRequired) {
        PasscodeDialog(
            errorMessage = state.errorMessage,
            onUnlock = { vm.unlockWithPasscode(it) }
        )
    }

    if (showWhiteLabelApps) {
        WhiteLabelAppsScreen(onClose = { showWhiteLabelApps = false })
    }

    if (showSettings) {
        SettingsDialog(
            initialApiBase = state.apiBaseUrl,
            initialNotifications = state.notificationsEnabled,
            initialBiometricLock = state.biometricLockEnabled,
            onDismiss = { showSettings = false },
            onSave = { url, code, notif, bio ->
                vm.saveSettings(url, code, notif, bio)
                showSettings = false
            },
            onTestNotification = {
                OpsAlertWorker.showNotification(
                    context,
                    title = "AI Vanguard Ops",
                    body = "Background Android alerts are active! You will be notified here of £149/£249 payments and live client bookings."
                )
            }
        )
    }
}

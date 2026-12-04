package com.aivanguard.ops.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.aivanguard.ops.data.EventItem
import com.aivanguard.ops.data.InvoiceItem
import com.aivanguard.ops.data.LeadItem
import com.aivanguard.ops.data.OpsApiClient
import com.aivanguard.ops.data.OutboxItem
import com.aivanguard.ops.data.OverviewData
import com.aivanguard.ops.data.PasscodeRequiredException
import com.aivanguard.ops.data.ServicesStatus
import com.aivanguard.ops.data.SettingsStore
import com.aivanguard.ops.data.SubmissionItem
import com.aivanguard.ops.data.TenantItem
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class OpsUiState(
    val loading: Boolean = true,
    val busyAction: String? = null,
    val passcodeRequired: Boolean = false,
    val errorMessage: String? = null,
    val toastMessage: String? = null,
    val overview: OverviewData = OverviewData(),
    val services: ServicesStatus = ServicesStatus(),
    val leads: List<LeadItem> = emptyList(),
    val outbox: List<OutboxItem> = emptyList(),
    val submissions: List<SubmissionItem> = emptyList(),
    val tenants: List<TenantItem> = emptyList(),
    val invoices: List<InvoiceItem> = emptyList(),
    val events: List<EventItem> = emptyList(),
    val apiBaseUrl: String = SettingsStore.DEFAULT_API_BASE,
    val notificationsEnabled: Boolean = true,
    val biometricLockEnabled: Boolean = true
)

class OpsViewModel(application: Application) : AndroidViewModel(application) {
    val settings = SettingsStore(application)
    private val api = OpsApiClient(settings)

    private val _state = MutableStateFlow(
        OpsUiState(
            apiBaseUrl = settings.apiBaseUrl,
            notificationsEnabled = settings.notificationsEnabled,
            biometricLockEnabled = settings.biometricLockEnabled
        )
    )
    val state: StateFlow<OpsUiState> = _state.asStateFlow()

    init {
        refreshAll()
    }

    fun clearToast() {
        _state.update { it.copy(toastMessage = null) }
    }

    fun refreshAll(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent) _state.update { it.copy(loading = true, errorMessage = null) }
            try {
                val ovDef = async { api.fetchOverview() }
                val svcDef = async { api.fetchServicesStatus() }
                val leadsDef = async { api.fetchLeads() }
                val outDef = async { api.fetchOutbox() }
                val subDef = async { api.fetchSubmissions() }
                val tenDef = async { api.fetchTenants() }
                val invDef = async { api.fetchInvoices() }
                val evtDef = async { api.fetchEvents(40) }

                val events = evtDef.await()
                if (events.isNotEmpty()) {
                    settings.lastSeenEventId = events.first().id
                }

                _state.update {
                    it.copy(
                        loading = false,
                        passcodeRequired = false,
                        errorMessage = null,
                        overview = ovDef.await(),
                        services = svcDef.await(),
                        leads = leadsDef.await(),
                        outbox = outDef.await(),
                        submissions = subDef.await(),
                        tenants = tenDef.await(),
                        invoices = invDef.await(),
                        events = events
                    )
                }
            } catch (_: PasscodeRequiredException) {
                _state.update {
                    it.copy(
                        loading = false,
                        passcodeRequired = true,
                        errorMessage = "Enter your OPS_PASSCODE to unlock Cloud HQ."
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        errorMessage = e.message ?: "Network error connecting to Cloud API"
                    )
                }
            }
        }
    }

    fun unlockWithPasscode(passcode: String) {
        settings.opsPasscode = passcode
        refreshAll()
    }

    fun saveSettings(
        apiBaseUrl: String,
        passcode: String,
        notificationsEnabled: Boolean,
        biometricLockEnabled: Boolean
    ) {
        settings.apiBaseUrl = apiBaseUrl.ifBlank { SettingsStore.DEFAULT_API_BASE }
        if (passcode.isNotBlank()) settings.opsPasscode = passcode
        settings.notificationsEnabled = notificationsEnabled
        settings.biometricLockEnabled = biometricLockEnabled
        _state.update {
            it.copy(
                apiBaseUrl = settings.apiBaseUrl,
                notificationsEnabled = notificationsEnabled,
                biometricLockEnabled = biometricLockEnabled,
                toastMessage = "Settings saved."
            )
        }
        refreshAll()
    }

    fun runAgent(task: String, city: String = "") {
        viewModelScope.launch {
            _state.update { it.copy(busyAction = task) }
            try {
                api.runAgentTask(task, city)
                _state.update { it.copy(busyAction = null, toastMessage = "Completed: $task") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(busyAction = null, toastMessage = "Error: ${e.message}") }
            }
        }
    }

    fun sendOutboxEmail(slugOrId: String) {
        viewModelScope.launch {
            _state.update { it.copy(busyAction = "send:$slugOrId") }
            try {
                api.sendOutboxEmail(slugOrId)
                _state.update { it.copy(busyAction = null, toastMessage = "Corporate Ltd email dispatched!") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(busyAction = null, toastMessage = "Send failed: ${e.message}") }
            }
        }
    }

    fun updateOutboxStatus(id: String, status: String) {
        viewModelScope.launch {
            try {
                api.updateOutboxStatus(id, status)
                _state.update { it.copy(toastMessage = "Outbox -> $status") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(toastMessage = "Update failed: ${e.message}") }
            }
        }
    }

    fun updateLeadStage(id: String, stage: String) {
        viewModelScope.launch {
            try {
                api.updateLeadStage(id, stage)
                _state.update { it.copy(toastMessage = "Lead stage -> $stage") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(toastMessage = "Lead update failed: ${e.message}") }
            }
        }
    }

    fun createLead(businessName: String, trade: String, city: String, entityType: String, phone: String, email: String) {
        viewModelScope.launch {
            try {
                api.createLead(businessName, trade, city, entityType, phone, email)
                _state.update { it.copy(toastMessage = "Added lead: $businessName") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(toastMessage = "Failed: ${e.message}") }
            }
        }
    }

    fun fulfillTenant(submissionId: String, slug: String) {
        viewModelScope.launch {
            _state.update { it.copy(busyAction = "fulfill:$submissionId") }
            try {
                val res = api.fulfillTenant(submissionId, slug)
                val url = res.optString("liveUrl", "")
                _state.update { it.copy(busyAction = null, toastMessage = "Live site active: $url") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(busyAction = null, toastMessage = "Fulfill failed: ${e.message}") }
            }
        }
    }

    fun createInvoice(service: String, plan: String, clientName: String, clientEmail: String, amountGbp: Int, sendNow: Boolean) {
        viewModelScope.launch {
            try {
                api.createInvoice(service, plan, clientName, clientEmail, amountGbp, sendNow)
                _state.update { it.copy(toastMessage = "Issued £$amountGbp GBP invoice for $clientName") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(toastMessage = "Invoice failed: ${e.message}") }
            }
        }
    }

    fun markInvoicePaid(id: String) {
        viewModelScope.launch {
            _state.update { it.copy(busyAction = "paid:$id") }
            try {
                api.markInvoicePaid(id)
                _state.update { it.copy(busyAction = null, toastMessage = "Marked PAID & auto-fulfilled!") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(busyAction = null, toastMessage = "Error: ${e.message}") }
            }
        }
    }

    fun emailInvoice(id: String) {
        viewModelScope.launch {
            _state.update { it.copy(busyAction = "mail:$id") }
            try {
                api.emailInvoice(id)
                _state.update { it.copy(busyAction = null, toastMessage = "Invoice/receipt emailed!") }
                refreshAll(silent = true)
            } catch (e: Exception) {
                _state.update { it.copy(busyAction = null, toastMessage = "Email error: ${e.message}") }
            }
        }
    }
}

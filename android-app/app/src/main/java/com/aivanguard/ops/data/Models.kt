package com.aivanguard.ops.data

data class OverviewData(
    val storageMode: String = "unknown",
    val totalLeads: Int = 0,
    val qualifiedLeads: Int = 0,
    val previewsLive: Int = 0,
    val activeTenantsCount: Int = 0,
    val totalBookings: Int = 0,
    val outreachQueued: Int = 0,
    val outreachSent: Int = 0,
    val outreachReplied: Int = 0,
    val replyRatePct: Double = 0.0,
    val studioSubmissions: Int = 0,
    val collectedGbp: Int = 0,
    val pendingGbp: Int = 0,
    val overdueGbp: Int = 0,
    val mrrGbp: Int = 0,
    val projectedAnnualGbp: Int = 0,
    val emailSentToday: Int = 0,
    val emailDailyCap: Int = 25,
    val lastAutonomousCycleAt: String? = null,
    val lastSyncAt: String? = null
)

data class ServicesStatus(
    val apiOnline: Boolean = false,
    val apiDetail: String = "",
    val receptionistOnline: Boolean = false,
    val receptionistDetail: String = "",
    val mailerOnline: Boolean = false,
    val mailerDetail: String = "",
    val telegramOnline: Boolean = false,
    val telegramDetail: String = ""
)

data class LeadItem(
    val id: String,
    val slug: String,
    val businessName: String,
    val trade: String,
    val city: String,
    val postcodeArea: String,
    val entityType: String,
    val estimatedAnnualGbp: Int,
    val gapScore: Int,
    val gapBadge: String,
    val phone: String?,
    val email: String?,
    val previewUrl: String,
    val previewLive: Boolean,
    val stage: String
)

data class OutboxItem(
    val id: String,
    val slug: String,
    val businessName: String,
    val city: String,
    val trade: String,
    val entityType: String,
    val status: String,
    val previewUrl: String,
    val studioUrl: String,
    val emailTo: String?,
    val emailSubject: String?,
    val emailBlockedReason: String?,
    val whatsappMsg: String,
    val facebookDm: String,
    val whatsappLink: String?,
    val facebookLink: String?
)

data class SubmissionItem(
    val id: String,
    val templateId: String,
    val businessName: String,
    val slug: String,
    val trade: String,
    val city: String,
    val plan: String,
    val monthlyGbp: Int,
    val status: String,
    val contactEmail: String,
    val whatsapp: String,
    val customNote: String
)

data class TenantItem(
    val id: String,
    val slug: String,
    val businessName: String,
    val trade: String,
    val city: String,
    val plan: String,
    val monthlyGbp: Int,
    val status: String,
    val liveUrl: String
)

data class InvoiceItem(
    val id: String,
    val invoiceNumber: String,
    val service: String,
    val plan: String,
    val clientName: String,
    val clientEmail: String,
    val amountGbp: Int,
    val billingCycle: String,
    val status: String,
    val paymentMethod: String,
    val checkoutUrl: String?,
    val issuedAt: String
)

data class EventItem(
    val id: String,
    val type: String,
    val source: String,
    val severity: String,
    val message: String,
    val timestamp: String
)

package com.appareldrop.shop

import android.content.Context
import android.net.Uri
import android.os.Bundle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Checkroom
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

data class CartLine(
    val item: MerchItem,
    val size: String,
    val qty: Int
)

fun formatMoney(cents: Int, currency: String): String {
    val prefix = when (currency) {
        "ZAR" -> "R"
        "BWP" -> "P"
        "SZL" -> "E"
        else -> "$currency "
    }
    return "$prefix${"%.2f".format(cents / 100.0)}"
}

fun statusLabel(status: String): String = when (status) {
    "on_sale" -> "On Sale"
    "limited_stock" -> "Limited Stock"
    "pre_order" -> "Pre-Order"
    "out_of_stock" -> "Out of Stock"
    else -> "In Stock"
}

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DropAlertWorker.schedule(this)
        setContent {
            val prefs = remember { getSharedPreferences("fides_prefs", Context.MODE_PRIVATE) }
            var isDarkTheme by remember { mutableStateOf(prefs.getBoolean("darkTheme", false)) }
            MaterialTheme(
                colorScheme = if (isDarkTheme) {
                    darkColorScheme(
                        primary = Color(0xFF3B82F6),
                        onPrimary = Color.White,
                        secondary = Color(0xFF1E3A8A),
                        background = Color(0xFF050507),
                        surface = Color(0xFF121216),
                        surfaceVariant = Color(0xFF1C1C22),
                        outline = Color(0x26FFFFFF)
                    )
                } else {
                    lightColorScheme(
                        primary = Color(0xFF1D4ED8),
                        onPrimary = Color.White,
                        secondary = Color(0xFF0F172A),
                        background = Color(0xFFF2F3F7),
                        surface = Color(0xFFFFFFFF),
                        surfaceVariant = Color(0xFFE9EBF2),
                        outline = Color(0x1A000000)
                    )
                }
            ) {
                FidesApparellApp(
                    isDarkTheme = isDarkTheme,
                    onToggleTheme = {
                        isDarkTheme = !isDarkTheme
                        prefs.edit().putBoolean("darkTheme", isDarkTheme).apply()
                    }
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FidesApparellApp(isDarkTheme: Boolean = false, onToggleTheme: () -> Unit = {}) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val prefs = remember { context.getSharedPreferences("fides_prefs", Context.MODE_PRIVATE) }

    var selectedTab by remember { mutableIntStateOf(0) }
    var showAccountSheet by remember { mutableStateOf(false) }
    var settings by remember { mutableStateOf(ShopSettings("Fides Apparell", "ZAR", "")) }
    var merch by remember { mutableStateOf<List<MerchItem>>(emptyList()) }
    var updates by remember { mutableStateOf<List<ShopUpdate>>(emptyList()) }
    var notifications by remember { mutableStateOf<List<ShopNotification>>(emptyList()) }
    var cart by remember { mutableStateOf<List<CartLine>>(emptyList()) }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    var sessionToken by remember { mutableStateOf(prefs.getString("sessionToken", null)) }
    var currentUser by remember {
        val name = prefs.getString("userName", null)
        val email = prefs.getString("userEmail", null)
        mutableStateOf(
            if (name != null && email != null)
                UserProfile(0, name, email, prefs.getString("userPhone", "") ?: "", prefs.getBoolean("userNotif", false))
            else null
        )
    }
    var ownerKey by remember { mutableStateOf(prefs.getString("ownerKey", "") ?: "") }
    var ownerUnlocked by remember { mutableStateOf(ownerKey.isNotBlank()) }
    var ownerStats by remember { mutableStateOf<OwnerStats?>(null) }
    var biometricEnabled by remember { mutableStateOf(prefs.getBoolean("biometricEnabled", false)) }
    var biometricLocked by remember { mutableStateOf(biometricEnabled && (sessionToken != null || ownerUnlocked)) }

    fun triggerBiometricPrompt() {
        val activity = context as? FragmentActivity ?: return
        val executor = ContextCompat.getMainExecutor(activity)
        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    biometricLocked = false
                }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    statusMessage = errString.toString()
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock Fides Apparell")
            .setSubtitle("Use your fingerprint, face, or device PIN")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            .build()
        prompt.authenticate(info)
    }

    LaunchedEffect(biometricLocked) {
        if (biometricLocked) triggerBiometricPrompt()
    }

    val scope = rememberCoroutineScope()

    fun refreshAll() {
        scope.launch {
            try {
                settings = ApiClient.fetchSettings()
                merch = ApiClient.fetchMerch()
                updates = ApiClient.fetchUpdates()
                notifications = ApiClient.fetchNotifications()
                if (ownerUnlocked) {
                    ownerStats = ApiClient.fetchOwnerStats(ownerKey)
                }
                statusMessage = null
            } catch (e: Exception) {
                statusMessage = e.message ?: "API unreachable"
            }
        }
    }

    LaunchedEffect(Unit) { refreshAll() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable {
                            if (currentUser != null || ownerUnlocked) showAccountSheet = true
                        }
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.app_icon),
                            contentDescription = "Fides Apparell",
                            modifier = Modifier.size(34.dp).clip(RoundedCornerShape(8.dp))
                        )
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text(settings.shopName, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                            currentUser?.let {
                                Text("Hi, ${it.fullName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                },
                actions = {
                    if (currentUser != null || ownerUnlocked) {
                        TextButton(onClick = { refreshAll() }) { Text("Refresh") }
                    }
                }
            )
        },
        bottomBar = {
            if (currentUser != null || ownerUnlocked) {
                NavigationBar {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.Checkroom, contentDescription = "Merch") },
                    label = { Text("Merch") }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.Campaign, contentDescription = "Updates") },
                    label = { Text("Updates") }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Default.ShoppingCart, contentDescription = "Cart") },
                    label = { Text("Cart (${cart.sumOf { it.qty }})") }
                )
                if (ownerUnlocked) {
                    NavigationBarItem(
                        selected = selectedTab == 4,
                        onClick = { selectedTab = 4 },
                        icon = { Icon(Icons.Default.Storefront, contentDescription = "Dashboard") },
                        label = { Text("Dashboard") }
                    )
                }
            }
            }
        }
    ) { padding ->
        if (showAccountSheet && (currentUser != null || ownerUnlocked)) {
            AlertDialog(
                onDismissRequest = { showAccountSheet = false },
                title = { Text(if (ownerUnlocked) "Store Owner" else (currentUser?.fullName ?: "Account")) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(if (ownerUnlocked) ownerKey.substringBefore(":") else (currentUser?.email ?: ""))
                        currentUser?.phone?.takeIf { it.isNotBlank() }?.let { Text(it) }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Biometric Unlock")
                            Switch(
                                checked = biometricEnabled,
                                onCheckedChange = { enabled ->
                                    biometricEnabled = enabled
                                    prefs.edit().putBoolean("biometricEnabled", enabled).apply()
                                }
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Dark Glass Mode")
                            Switch(checked = isDarkTheme, onCheckedChange = { onToggleTheme() })
                        }
                    }
                },
                confirmButton = {
                    Button(onClick = {
                        prefs.edit().clear().apply()
                        sessionToken = null
                        currentUser = null
                        ownerUnlocked = false
                        ownerKey = ""
                        showAccountSheet = false
                        selectedTab = 0
                    }) { Text("Log Out") }
                },
                dismissButton = {
                    TextButton(onClick = { showAccountSheet = false }) { Text("Close") }
                }
            )
        }
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {
            statusMessage?.let { msg ->
                Surface(
                    color = Color(0x33E5A93C),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
                    shape = MaterialTheme.shapes.medium
                ) {
                    Text(msg, modifier = Modifier.padding(10.dp), style = MaterialTheme.typography.bodySmall)
                }
            }

            if (biometricLocked) {
                Column(
                    modifier = Modifier.fillMaxSize().padding(24.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("Fides Apparell Locked", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { triggerBiometricPrompt() }) {
                        Text("Unlock with Biometrics")
                    }
                }
            } else if (currentUser == null && !ownerUnlocked) {
                AccountScreen(
                    currentUser = null,
                    onSignUp = { email, name, phone, pass ->
                        scope.launch {
                            try {
                                val res = ApiClient.signUp(email, name, phone, pass)
                                prefs.edit()
                                    .putString("sessionToken", res.token)
                                    .putString("userName", res.user.fullName)
                                    .putString("userEmail", res.user.email)
                                    .putString("userPhone", res.user.phone)
                                    .apply()
                                sessionToken = res.token
                                currentUser = res.user
                                selectedTab = 0
                                statusMessage = "Welcome to Fides Apparell, ${res.user.fullName}!"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onLogin = { email, pass ->
                        scope.launch {
                            try {
                                val res = ApiClient.login(email, pass)
                                if (res.role == "owner" && !res.ownerKey.isNullOrBlank()) {
                                    prefs.edit().putString("ownerKey", res.ownerKey).apply()
                                    ownerKey = res.ownerKey
                                    ownerUnlocked = true
                                    ownerStats = ApiClient.fetchOwnerStats(res.ownerKey)
                                    selectedTab = 4
                                    statusMessage = "Welcome to your Owner Dashboard"
                                } else {
                                    prefs.edit()
                                        .putString("sessionToken", res.token)
                                        .putString("userName", res.user.fullName)
                                        .putString("userEmail", res.user.email)
                                        .putString("userPhone", res.user.phone)
                                        .apply()
                                    sessionToken = res.token
                                    currentUser = res.user
                                    selectedTab = 0
                                    statusMessage = "Signed in as ${res.user.fullName}"
                                }
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onOwnerLogin = { key ->
                        scope.launch {
                            try {
                                ApiClient.verifyOwner(key)
                                ownerKey = key
                                ownerUnlocked = true
                                ownerStats = ApiClient.fetchOwnerStats(key)
                                selectedTab = 4
                                statusMessage = "Welcome to your Owner Dashboard"
                            } catch (e: Exception) {
                                statusMessage = e.message ?: "Invalid owner credentials"
                            }
                        }
                    },
                    onToggleNotifications = {},
                    onSignOut = {}
                )
            } else when (selectedTab) {
                0 -> MerchScreen(
                    items = merch,
                    currency = settings.currency,
                    onAddToCart = { item, size ->
                        val existing = cart.find { it.item.id == item.id && it.size == size }
                        cart = if (existing != null) {
                            cart.map { if (it.item.id == item.id && it.size == size) it.copy(qty = it.qty + 1) else it }
                        } else {
                            cart + CartLine(item, size, 1)
                        }
                        statusMessage = "Added ${item.name} ($size) to cart"
                    }
                )
                1 -> UpdatesScreen(updates, notifications)
                2 -> CartScreen(
                    cart = cart,
                    currency = settings.currency,
                    paymentDetails = settings.paymentDetails,
                    onDelta = { idx, delta ->
                        cart = cart.mapIndexedNotNull { i, line ->
                            if (i != idx) line else {
                                val next = line.qty + delta
                                if (next <= 0) null else line.copy(qty = next)
                            }
                        }
                    },
                    onConfirm = {
                        statusMessage = "Use the store payment details shown above to complete your order!"
                    }
                )
                3 -> AccountScreen(
                    currentUser = currentUser,
                    onSignUp = { email, name, phone, pass ->
                        scope.launch {
                            try {
                                val res = ApiClient.signUp(email, name, phone, pass)
                                sessionToken = res.token
                                currentUser = res.user
                                statusMessage = "Welcome to Fides Apparell, ${res.user.fullName}!"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onLogin = { email, pass ->
                        scope.launch {
                            try {
                                val res = ApiClient.login(email, pass)
                                sessionToken = res.token
                                currentUser = res.user
                                statusMessage = "Signed in as ${res.user.fullName}"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onOwnerLogin = { key ->
                        scope.launch {
                            try {
                                ApiClient.verifyOwner(key)
                                ownerKey = key
                                ownerUnlocked = true
                                ownerStats = ApiClient.fetchOwnerStats(key)
                                selectedTab = 4 // Automatically take owner to dedicated dashboard
                                statusMessage = "Welcome to your Owner Dashboard"
                            } catch (e: Exception) {
                                statusMessage = e.message ?: "Invalid owner credentials"
                            }
                        }
                    },
                    onToggleNotifications = { enabled ->
                        val token = sessionToken ?: return@AccountScreen
                        scope.launch {
                            try {
                                val next = ApiClient.setNotifications(token, enabled)
                                currentUser = currentUser?.copy(notificationsEnabled = next)
                                statusMessage = if (next) "Drop & sale notifications enabled!" else "Notifications disabled"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onSignOut = {
                        sessionToken = null
                        currentUser = null
                        statusMessage = "Signed out"
                    }
                )
                4 -> OwnerDashboardScreen(
                    ownerKey = ownerKey,
                    settings = settings,
                    stats = ownerStats,
                    merch = merch,
                    updates = updates,
                    onSaveSettings = { currency, payment ->
                        scope.launch {
                            try {
                                ApiClient.updateSettings(ownerKey, currency, payment)
                                refreshAll()
                                statusMessage = "Currency & payment details saved!"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onPublishUpdate = { title, body, pinned ->
                        scope.launch {
                            try {
                                ApiClient.publishUpdate(ownerKey, title, body, pinned)
                                refreshAll()
                                statusMessage = "Update published!"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onAddMerch = { name, desc, priceDollars, saleDollars, category, sizes, status, imageUri ->
                        scope.launch {
                            try {
                                val uploadedUrl = imageUri?.let { uri ->
                                    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                                    val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                                    if (bytes != null) ApiClient.uploadImage(ownerKey, bytes, mime) else null
                                }
                                val cents = ((priceDollars.toDoubleOrNull() ?: 0.0) * 100).toInt()
                                val saleCents = saleDollars.toDoubleOrNull()?.let { (it * 100).toInt() }
                                ApiClient.addMerch(ownerKey, name, desc, cents, saleCents, category, sizes, status, uploadedUrl)
                                refreshAll()
                                statusMessage = "Merch added!"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onChangeStatus = { id, status ->
                        scope.launch {
                            try {
                                ApiClient.updateMerchStatus(ownerKey, id, status)
                                refreshAll()
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onDeleteMerch = { id ->
                        scope.launch {
                            try {
                                ApiClient.deleteMerch(ownerKey, id)
                                refreshAll()
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onDeleteUpdate = { id ->
                        scope.launch {
                            try {
                                ApiClient.deleteUpdate(ownerKey, id)
                                refreshAll()
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onLock = {
                        ownerUnlocked = false
                        ownerKey = ""
                        selectedTab = 0
                    }
                )
            }
        }
    }
}

@Composable
fun MerchScreen(items: List<MerchItem>, currency: String, onAddToCart: (MerchItem, String) -> Unit) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        items(items, key = { it.id }) { item ->
            val sizes = remember(item.sizes) { item.sizes.split(",").map { it.trim() }.filter { it.isNotEmpty() }.ifEmpty { listOf("One Size") } }
            var selectedSize by remember { mutableStateOf(sizes.first()) }
            val isOut = item.status == "out_of_stock"
            val isSale = item.status == "on_sale" && item.salePriceCents != null

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(item.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (isSale) {
                                Text(
                                    formatMoney(item.priceCents, currency),
                                    style = MaterialTheme.typography.bodySmall,
                                    textDecoration = TextDecoration.LineThrough,
                                    modifier = Modifier.padding(end = 6.dp)
                                )
                                Text(
                                    formatMoney(item.salePriceCents!!, currency),
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.Bold
                                )
                            } else {
                                Text(
                                    formatMoney(item.priceCents, currency),
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                    if (item.description.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(item.description, style = MaterialTheme.typography.bodyMedium)
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(statusLabel(item.status), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        Button(
                            onClick = { onAddToCart(item, selectedSize) },
                            enabled = !isOut
                        ) {
                            Text(if (item.status == "pre_order") "Pre-Order ($selectedSize)" else if (isOut) "Sold Out" else "Add ($selectedSize)")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun UpdatesScreen(updates: List<ShopUpdate>, notifications: List<ShopNotification>) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (notifications.isNotEmpty()) {
            item {
                Text("Drop & Sale Alerts", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
            items(notifications.take(5), key = { "n-${it.id}" }) { n ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(n.title, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        Text(n.body, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        item {
            Text("Shop Updates", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        items(updates, key = { it.id }) { u ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(u.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        if (u.pinned) Text("PINNED", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelSmall)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(u.body, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
fun CartScreen(
    cart: List<CartLine>,
    currency: String,
    paymentDetails: String,
    onDelta: (Int, Int) -> Unit,
    onConfirm: () -> Unit
) {
    val totalCents = cart.sumOf { line ->
        val unit = if (line.item.status == "on_sale" && line.item.salePriceCents != null) line.item.salePriceCents else line.item.priceCents
        unit * line.qty
    }
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (cart.isEmpty()) {
            item { Text("Your cart is empty. Add merch from the storefront!") }
        } else {
            items(cart.size) { idx ->
                val line = cart[idx]
                Card(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.padding(12.dp).fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("${line.item.name} (${line.size})", fontWeight = FontWeight.Bold)
                            Text(formatMoney(line.item.priceCents, currency), style = MaterialTheme.typography.bodySmall)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            TextButton(onClick = { onDelta(idx, -1) }) { Text("-") }
                            Text("${line.qty}", fontWeight = FontWeight.Bold)
                            TextButton(onClick = { onDelta(idx, 1) }) { Text("+") }
                        }
                    }
                }
            }
            item {
                HorizontalDivider()
                Spacer(Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Total", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(formatMoney(totalCents, currency), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                }
                Spacer(Modifier.height(12.dp))
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text("Store Payment Details", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.height(4.dp))
                        Text(paymentDetails.ifBlank { "Owner has not added payment details yet." }, style = MaterialTheme.typography.bodySmall)
                    }
                }
                Spacer(Modifier.height(12.dp))
                Button(onClick = onConfirm, modifier = Modifier.fillMaxWidth()) {
                    Text("Confirm Order Summary")
                }
            }
        }
    }
}

@Composable
fun AccountScreen(
    currentUser: UserProfile?,
    onSignUp: (String, String, String, String) -> Unit,
    onLogin: (String, String) -> Unit,
    onOwnerLogin: (String) -> Unit,
    onToggleNotifications: (Boolean) -> Unit,
    onSignOut: () -> Unit
) {
    var mode by remember { mutableStateOf("signup") } // signup | login | owner
    var email by remember { mutableStateOf("") }
    var fullName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var ownerCreds by remember { mutableStateOf("") }
    var agreedToTerms by remember { mutableStateOf(true) }
    var showLegalDialog by remember { mutableStateOf(false) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        item {
            Image(
                painter = painterResource(id = R.drawable.app_icon),
                contentDescription = "Fides Apparell",
                modifier = Modifier.size(72.dp).clip(RoundedCornerShape(18.dp))
            )
            Spacer(Modifier.height(8.dp))
            if (currentUser != null) {
                Text("Welcome, ${currentUser.fullName}", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(currentUser.email, style = MaterialTheme.typography.bodyMedium)
                if (currentUser.phone.isNotBlank()) Text(currentUser.phone, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(12.dp))
                Card(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.padding(14.dp).fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Drop & Sale Notifications", fontWeight = FontWeight.Bold)
                            Text("Get notified when new items or sales drop", style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(
                            checked = currentUser.notificationsEnabled,
                            onCheckedChange = { onToggleNotifications(it) }
                        )
                    }
                }
                Spacer(Modifier.height(12.dp))
                OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) { Text("Sign Out") }
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    FilterChip(selected = mode == "signup", onClick = { mode = "signup" }, label = { Text("Sign Up") }, modifier = Modifier.weight(1f))
                    FilterChip(selected = mode == "login", onClick = { mode = "login" }, label = { Text("Sign In") }, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))

                run {
                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email Address") }, modifier = Modifier.fillMaxWidth())
                    if (mode == "signup") {
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("Full Name") }, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone Number") }, modifier = Modifier.fillMaxWidth())
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password (min 6 chars)") },
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            TextButton(onClick = { showPassword = !showPassword }) {
                                Text(if (showPassword) "Hide" else "Show")
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (mode == "signup") {
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = confirmPassword,
                            onValueChange = { confirmPassword = it },
                            label = { Text("Confirm Password") },
                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(6.dp))
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                            Checkbox(checked = agreedToTerms, onCheckedChange = { agreedToTerms = it })
                            TextButton(onClick = { showLegalDialog = true }) {
                                Text("I agree to Terms of Use & Privacy Policy")
                            }
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Button(
                        onClick = {
                            if (mode == "signup") {
                                if (agreedToTerms && password == confirmPassword && email.isNotBlank() && fullName.isNotBlank() && phone.isNotBlank()) {
                                    onSignUp(email, fullName, phone, password)
                                }
                            } else {
                                if (email.isNotBlank() && password.isNotBlank()) onLogin(email, password)
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (mode == "signup") "Create Account" else "Sign In") }
                    TextButton(onClick = { showLegalDialog = true }) {
                        Text("Terms of Use & Privacy Policy (Users & Owners)")
                    }
                }
            }
        }
    }

    if (showLegalDialog) {
        AlertDialog(
            onDismissRequest = { showLegalDialog = false },
            title = { Text("Terms of Use & Privacy Policy") },
            text = {
                Text(
                    "1. Customers: Your email, name, and phone number are used to process orders, pre-orders, and delivery/pickup updates. Drop & sale notifications are opt-in.\n\n" +
                    "2. Payments: Payments go directly to the store owner via the details shown in the Cart.\n\n" +
                    "3. Store Owners: Owners are responsible for accurate pricing, stock statuses, order fulfillment, and keeping credentials confidential."
                )
            },
            confirmButton = {
                TextButton(onClick = { showLegalDialog = false }) { Text("Close") }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OwnerDashboardScreen(
    ownerKey: String,
    settings: ShopSettings,
    stats: OwnerStats?,
    merch: List<MerchItem>,
    updates: List<ShopUpdate>,
    onSaveSettings: (String, String) -> Unit,
    onPublishUpdate: (String, String, Boolean) -> Unit,
    onAddMerch: (String, String, String, String, String, String, String, Uri?) -> Unit,
    onChangeStatus: (Int, String) -> Unit,
    onDeleteMerch: (Int) -> Unit,
    onDeleteUpdate: (Int) -> Unit,
    onLock: () -> Unit
) {
    var selectedCurrency by remember(settings.currency) { mutableStateOf(settings.currency) }
    var paymentText by remember(settings.paymentDetails) { mutableStateOf(settings.paymentDetails) }

    var updateTitle by remember { mutableStateOf("") }
    var updateBody by remember { mutableStateOf("") }
    var updatePinned by remember { mutableStateOf(false) }

    var merchName by remember { mutableStateOf("") }
    var merchDesc by remember { mutableStateOf("") }
    var merchPrice by remember { mutableStateOf("") }
    var merchSalePrice by remember { mutableStateOf("") }
    var merchCategory by remember { mutableStateOf("Apparel") }
    var merchSizes by remember { mutableStateOf("S,M,L,XL") }
    var merchStatus by remember { mutableStateOf("in_stock") }
    var selectedImageUri by remember { mutableStateOf<Uri?>(null) }
    var showUsersDialog by remember { mutableStateOf(false) }
    var registeredUsers by remember { mutableStateOf<List<UserProfile>>(emptyList()) }
    val dashScope = rememberCoroutineScope()
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        selectedImageUri = uri
    }

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Owner Dashboard", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                TextButton(onClick = onLock) { Text("Lock") }
            }
        }

        stats?.let { s ->
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    StatBox("Merch", s.merchCount, Modifier.weight(1f))
                    StatBox("Available", s.inStockCount, Modifier.weight(1f))
                    StatBox("Updates", s.updatesCount, Modifier.weight(1f))
                    StatBox("Users", s.usersCount, Modifier.weight(1f).clickable {
                        dashScope.launch {
                            registeredUsers = runCatching { ApiClient.fetchOwnerUsers(ownerKey) }.getOrDefault(emptyList())
                            showUsersDialog = true
                        }
                    })
                }
            }
        }

        item {
            Text("Currency & Payment Details", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                listOf("ZAR" to "Rands (ZAR)", "BWP" to "Pula (BWP)", "SZL" to "Emalangeni (SZL)").forEach { (code, label) ->
                    FilterChip(
                        selected = selectedCurrency == code,
                        onClick = { selectedCurrency = code },
                        label = { Text(label) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = paymentText, onValueChange = { paymentText = it }, label = { Text("Payment Details") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Button(onClick = { onSaveSettings(selectedCurrency, paymentText) }, modifier = Modifier.fillMaxWidth()) {
                Text("Save Currency & Payment")
            }
        }

        item {
            HorizontalDivider()
            Spacer(Modifier.height(6.dp))
            Text("Post Shop Update", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = updateTitle, onValueChange = { updateTitle = it }, label = { Text("Title") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = updateBody, onValueChange = { updateBody = it }, label = { Text("Message") }, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = updatePinned, onCheckedChange = { updatePinned = it })
                Text("Pin to top")
            }
            Button(
                onClick = {
                    if (updateTitle.isNotBlank() && updateBody.isNotBlank()) {
                        onPublishUpdate(updateTitle, updateBody, updatePinned)
                        updateTitle = ""
                        updateBody = ""
                        updatePinned = false
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) { Text("Publish Update") }
        }

        item {
            HorizontalDivider()
            Spacer(Modifier.height(6.dp))
            Text("Add Merch Item", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = merchName, onValueChange = { merchName = it }, label = { Text("Item Name") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = merchDesc, onValueChange = { merchDesc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = merchPrice, onValueChange = { merchPrice = it }, label = { Text("Price") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = merchSalePrice, onValueChange = { merchSalePrice = it }, label = { Text("Sale Price (optional)") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = merchCategory, onValueChange = { merchCategory = it }, label = { Text("Category") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = merchSizes, onValueChange = { merchSizes = it }, label = { Text("Sizes") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth()) {
                listOf("in_stock" to "Stock", "on_sale" to "Sale", "limited_stock" to "Limited", "pre_order" to "Pre-Order").forEach { (st, lbl) ->
                    FilterChip(selected = merchStatus == st, onClick = { merchStatus = st }, label = { Text(lbl) })
                }
            }
            Spacer(Modifier.height(6.dp))
            OutlinedButton(onClick = { imagePicker.launch("image/*") }, modifier = Modifier.fillMaxWidth()) {
                Text(if (selectedImageUri != null) "Merch Photo Selected ✓" else "Pick Merch Photo")
            }
            Spacer(Modifier.height(6.dp))
            Button(
                onClick = {
                    if (merchName.isNotBlank() && merchPrice.isNotBlank()) {
                        onAddMerch(merchName, merchDesc, merchPrice, merchSalePrice, merchCategory, merchSizes, merchStatus, selectedImageUri)
                        merchName = ""
                        merchDesc = ""
                        merchPrice = ""
                        merchSalePrice = ""
                        selectedImageUri = null
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) { Text("Upload & Add Merch") }
        }

        item {
            HorizontalDivider()
            Text("Manage Merch Statuses", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        items(merch, key = { "m-${it.id}" }) { m ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(m.name, fontWeight = FontWeight.Bold)
                        TextButton(onClick = { onDeleteMerch(m.id) }) { Text("Delete", color = Color(0xFFFCA5A5)) }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf("in_stock" to "In Stock", "on_sale" to "Sale", "limited_stock" to "Limited", "pre_order" to "Pre-Order", "out_of_stock" to "Out").forEach { (st, lbl) ->
                            FilterChip(selected = m.status == st, onClick = { onChangeStatus(m.id, st) }, label = { Text(lbl) })
                        }
                    }
                }
            }
        }

        item {
            HorizontalDivider()
            Text("Manage Updates", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        items(updates, key = { "u-${it.id}" }) { u ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(u.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    TextButton(onClick = { onDeleteUpdate(u.id) }) { Text("Delete", color = Color(0xFFFCA5A5)) }
                }
            }
        }
    }

    if (showUsersDialog) {
        ModalBottomSheet(onDismissRequest = { showUsersDialog = false }) {
            Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Registered Users (${registeredUsers.size})",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold
                    )
                    TextButton(onClick = { showUsersDialog = false }) { Text("Done") }
                }
                Spacer(Modifier.height(10.dp))
                if (registeredUsers.isEmpty()) {
                    Text("No registered users yet.", style = MaterialTheme.typography.bodyMedium)
                } else {
                    LazyColumn(
                        modifier = Modifier.heightIn(max = 380.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(registeredUsers, key = { it.id }) { u ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier.padding(14.dp).fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Surface(
                                        color = MaterialTheme.colorScheme.primary,
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.size(40.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Text(
                                                u.fullName.take(1).uppercase(),
                                                color = MaterialTheme.colorScheme.onPrimary,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(u.fullName, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                                        Text(u.email, style = MaterialTheme.typography.bodySmall)
                                        if (u.phone.isNotBlank()) {
                                            Text(u.phone, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(20.dp))
            }
        }
    }
}

@Composable
fun StatBox(label: String, value: Int, modifier: Modifier = Modifier) {
    Card(modifier = modifier) {
        Column(modifier = Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value.toString(), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.labelSmall)
        }
    }
}

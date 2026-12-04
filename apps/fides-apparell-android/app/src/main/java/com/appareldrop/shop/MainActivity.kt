package com.appareldrop.shop

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Checkroom
import androidx.compose.material.icons.filled.Person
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
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Color(0xFFE5A93C),
                    onPrimary = Color(0xFF141416),
                    background = Color(0xFF0E0E10),
                    surface = Color(0xFF18181C)
                )
            ) {
                FidesApparellApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FidesApparellApp() {
    var selectedTab by remember { mutableIntStateOf(0) }
    var merch by remember { mutableStateOf<List<MerchItem>>(emptyList()) }
    var updates by remember { mutableStateOf<List<ShopUpdate>>(emptyList()) }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    var currentUser by remember { mutableStateOf<UserProfile?>(null) }
    var ownerKey by remember { mutableStateOf("") }
    var ownerUnlocked by remember { mutableStateOf(false) }
    var ownerStats by remember { mutableStateOf<OwnerStats?>(null) }

    val scope = rememberCoroutineScope()

    fun refreshAll() {
        scope.launch {
            try {
                merch = ApiClient.fetchMerch()
                updates = ApiClient.fetchUpdates()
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
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Image(
                            painter = painterResource(id = R.drawable.app_icon),
                            contentDescription = "Fides Apparell",
                            modifier = Modifier.size(34.dp).clip(RoundedCornerShape(8.dp))
                        )
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text("Fides Apparell", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                            currentUser?.let {
                                Text("Hi, ${it.fullName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                },
                actions = {
                    TextButton(onClick = { refreshAll() }) { Text("Refresh") }
                }
            )
        },
        bottomBar = {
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
                    icon = { Icon(Icons.Default.Person, contentDescription = "Sign Up") },
                    label = { Text("Sign Up") }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Default.Storefront, contentDescription = "Owner") },
                    label = { Text("Owner") }
                )
            }
        }
    ) { padding ->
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

            when (selectedTab) {
                0 -> MerchScreen(merch)
                1 -> UpdatesScreen(updates)
                2 -> SignUpScreen(
                    currentUser = currentUser,
                    onSignUp = { name, email, pass ->
                        scope.launch {
                            try {
                                val res = ApiClient.signUp(name, email, pass)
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
                                currentUser = res.user
                                statusMessage = "Signed in as ${res.user.fullName}"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onSignOut = {
                        currentUser = null
                        statusMessage = "Signed out"
                    }
                )
                3 -> OwnerDashboardScreen(
                    ownerKey = ownerKey,
                    ownerUnlocked = ownerUnlocked,
                    stats = ownerStats,
                    merch = merch,
                    updates = updates,
                    onKeyChange = { ownerKey = it },
                    onUnlock = {
                        scope.launch {
                            try {
                                ApiClient.verifyOwner(ownerKey)
                                ownerUnlocked = true
                                ownerStats = ApiClient.fetchOwnerStats(ownerKey)
                                statusMessage = "Owner Dashboard unlocked"
                            } catch (e: Exception) {
                                statusMessage = e.message ?: "Invalid owner key"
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
                    onAddMerch = { name, desc, priceDollars, category, sizes ->
                        scope.launch {
                            try {
                                val cents = ((priceDollars.toDoubleOrNull() ?: 0.0) * 100).toInt()
                                ApiClient.addMerch(ownerKey, name, desc, cents, category, sizes)
                                refreshAll()
                                statusMessage = "Merch added!"
                            } catch (e: Exception) {
                                statusMessage = e.message
                            }
                        }
                    },
                    onToggleStock = { id, nextInStock ->
                        scope.launch {
                            try {
                                ApiClient.toggleMerchStock(ownerKey, id, nextInStock)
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
                    }
                )
            }
        }
    }
}

@Composable
fun MerchScreen(items: List<MerchItem>) {
    val formatter = remember { NumberFormat.getCurrencyInstance(Locale.US) }
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        items(items, key = { it.id }) { item ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(item.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(
                            formatter.format(item.priceCents / 100.0),
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    if (item.description.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(item.description, style = MaterialTheme.typography.bodyMedium)
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Sizes: ${item.sizes}", style = MaterialTheme.typography.labelMedium)
                        Text(
                            if (item.inStock) "In Stock" else "Sold Out",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (item.inStock) Color(0xFF86EFAC) else Color(0xFFFCA5A5)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun UpdatesScreen(updates: List<ShopUpdate>) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        items(updates, key = { it.id }) { u ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(u.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        if (u.pinned) {
                            Text("PINNED", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(u.body, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
fun SignUpScreen(
    currentUser: UserProfile?,
    onSignUp: (String, String, String) -> Unit,
    onLogin: (String, String) -> Unit,
    onSignOut: () -> Unit
) {
    var isSignUp by remember { mutableStateOf(true) }
    var fullName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }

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
                Spacer(Modifier.height(16.dp))
                OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth()) {
                    Text("Sign Out")
                }
            } else {
                Text(
                    if (isSignUp) "Join Fides Apparell" else "Sign In",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    FilterChip(selected = isSignUp, onClick = { isSignUp = true }, label = { Text("Sign Up") }, modifier = Modifier.weight(1f))
                    FilterChip(selected = !isSignUp, onClick = { isSignUp = false }, label = { Text("Sign In") }, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                if (isSignUp) {
                    OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("Full Name") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                }
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password (min 6 chars)") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                if (isSignUp) {
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(value = confirmPassword, onValueChange = { confirmPassword = it }, label = { Text("Confirm Password") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                }
                Spacer(Modifier.height(12.dp))
                Button(
                    onClick = {
                        if (isSignUp) {
                            if (password == confirmPassword && fullName.isNotBlank() && email.isNotBlank()) {
                                onSignUp(fullName, email, password)
                            }
                        } else {
                            if (email.isNotBlank() && password.isNotBlank()) {
                                onLogin(email, password)
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (isSignUp) "Create Account" else "Sign In")
                }
            }
        }
    }
}

@Composable
fun OwnerDashboardScreen(
    ownerKey: String,
    ownerUnlocked: Boolean,
    stats: OwnerStats?,
    merch: List<MerchItem>,
    updates: List<ShopUpdate>,
    onKeyChange: (String) -> Unit,
    onUnlock: () -> Unit,
    onPublishUpdate: (String, String, Boolean) -> Unit,
    onAddMerch: (String, String, String, String, String) -> Unit,
    onToggleStock: (Int, Boolean) -> Unit,
    onDeleteMerch: (Int) -> Unit,
    onDeleteUpdate: (Int) -> Unit
) {
    var updateTitle by remember { mutableStateOf("") }
    var updateBody by remember { mutableStateOf("") }
    var updatePinned by remember { mutableStateOf(false) }

    var merchName by remember { mutableStateOf("") }
    var merchDesc by remember { mutableStateOf("") }
    var merchPrice by remember { mutableStateOf("") }
    var merchCategory by remember { mutableStateOf("Apparel") }
    var merchSizes by remember { mutableStateOf("S,M,L,XL") }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (!ownerUnlocked) {
            item {
                OutlinedTextField(
                    value = ownerKey,
                    onValueChange = onKeyChange,
                    label = { Text("Owner Key") },
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(8.dp))
                Button(onClick = onUnlock, modifier = Modifier.fillMaxWidth()) {
                    Text("Unlock Owner Dashboard")
                }
            }
        } else {
            stats?.let { s ->
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        StatBox("Merch", s.merchCount, Modifier.weight(1f))
                        StatBox("In Stock", s.inStockCount, Modifier.weight(1f))
                        StatBox("Updates", s.updatesCount, Modifier.weight(1f))
                        StatBox("Users", s.usersCount, Modifier.weight(1f))
                    }
                }
            }

            item {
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
                OutlinedTextField(value = merchPrice, onValueChange = { merchPrice = it }, label = { Text("Price (USD, e.g. 39.99)") }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = merchCategory, onValueChange = { merchCategory = it }, label = { Text("Category") }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = merchSizes, onValueChange = { merchSizes = it }, label = { Text("Sizes") }, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = {
                        if (merchName.isNotBlank() && merchPrice.isNotBlank()) {
                            onAddMerch(merchName, merchDesc, merchPrice, merchCategory, merchSizes)
                            merchName = ""
                            merchDesc = ""
                            merchPrice = ""
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Add Merch") }
            }

            item {
                HorizontalDivider()
                Text("Manage Merch", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
            items(merch, key = { "m-${it.id}" }) { m ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.padding(12.dp).fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(m.name, fontWeight = FontWeight.Bold)
                            Text(if (m.inStock) "In Stock" else "Sold Out", style = MaterialTheme.typography.labelSmall)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            TextButton(onClick = { onToggleStock(m.id, !m.inStock) }) {
                                Text(if (m.inStock) "Sold Out" else "Restock")
                            }
                            TextButton(onClick = { onDeleteMerch(m.id) }) {
                                Text("Delete", color = Color(0xFFFCA5A5))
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
                        TextButton(onClick = { onDeleteUpdate(u.id) }) {
                            Text("Delete", color = Color(0xFFFCA5A5))
                        }
                    }
                }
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

package com.aivanguard.ops.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val TealAccent = Color(0xFF0D9488)
val TealBright = Color(0xFF14B8A6)
val Zinc950 = Color(0xFF09090B)
val Zinc900 = Color(0xFF18181B)
val Zinc800 = Color(0xFF27272A)
val Zinc400 = Color(0xFFA1A1AA)
val Zinc100 = Color(0xFFF4F4F5)
val Emerald500 = Color(0xFF10B981)
val Amber500 = Color(0xFFF59E0B)
val Rose500 = Color(0xFFF43F5E)

private val DarkColors = darkColorScheme(
    primary = TealBright,
    onPrimary = Zinc950,
    secondary = TealAccent,
    background = Zinc950,
    onBackground = Zinc100,
    surface = Zinc900,
    onSurface = Zinc100,
    surfaceVariant = Zinc800,
    onSurfaceVariant = Zinc400,
    outline = Zinc800,
    error = Rose500
)

private val LightColors = lightColorScheme(
    primary = TealAccent,
    onPrimary = Color.White,
    secondary = TealBright,
    background = Color(0xFFFAFAFA),
    onBackground = Zinc950,
    surface = Color.White,
    onSurface = Zinc950,
    surfaceVariant = Zinc100,
    onSurfaceVariant = Color(0xFF52525B),
    outline = Color(0xFFE4E4E7),
    error = Rose500
)

@Composable
fun AIVanguardTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}

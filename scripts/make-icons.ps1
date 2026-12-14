# Generates build/icon.png (512), build/icon256.png (256), build/tray.png (32).
# Run: powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path (Join-Path $PSScriptRoot '..') 'build'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
}

function Draw-NixieIcon([int]$size, [string]$file) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.ScaleTransform($size / 512.0, $size / 512.0)

    # background: dark rounded square
    $bgPath = New-RoundedRectPath 8 8 496 496 108
    $bgBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 14, 12, 10))
    $g.FillPath($bgBrush, $bgPath)
    $borderPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(40, 255, 255, 255)), 4
    $g.DrawPath($borderPen, $bgPath)

    # amber glow behind the digits
    $glowRect = New-Object System.Drawing.RectangleF 96,100,320,320
    $c0 = [System.Drawing.Color]::FromArgb(150, 255, 168, 60)
    $c1 = [System.Drawing.Color]::FromArgb(0, 255, 168, 60)
    $glow = New-Object System.Drawing.Drawing2D.GraphicsPath
    $glow.AddEllipse($glowRect)
    $rg = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
    $rg.CenterColor = $c0
    $rg.SurroundColors = @($c1)
    $rg.FocusScales = New-Object System.Drawing.PointF(0.5, 0.5)
    $g.FillPath($rg, $glow)

    # digit "12" with glow
    # NOTE: the RectangleF DrawString overload renders only the FIRST character of
    # a multi-char string when called from PowerShell (binder quirk). The x,y
    # overload renders the whole string, and with Center alignment it centers on
    # the point — so draw "12" once at the tube center (256, 260).
    $font = New-Object System.Drawing.Font 'Georgia', 190, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = [System.Drawing.StringAlignment]::Center
    $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
    $fmt.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap

    # halo passes
    for ($i = 5; $i -ge 1; $i--) {
        $a = [int](30 * (6 - $i))
        $haloBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($a, 255, 176, 64))
        $g.DrawString('12', $font, $haloBrush, 256, 260, $fmt)
    }
    # glow shadow pass
    $shadow = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 214, 150))
    $g.DrawString('12', $font, $shadow, 256, 260, $fmt)
    # hot core
    $coreBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 244, 224))
    $g.DrawString('12', $font, $coreBrush, 256, 260, $fmt)

    # tube envelope capsule outline
    $tubePath = New-RoundedRectPath 136 76 240 372 118
    $tubePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(90, 255, 255, 255)), 6
    $g.DrawPath($tubePen, $tubePath)
    # glass streak
    $streakPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(60, 255, 255, 255)), 10
    $streakPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $streakPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($streakPen, 172, 130, 172, 300)

    # collar + socket hint
    $metalBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 90, 96, 104))
    $g.FillRectangle($metalBrush, 216, 440, 80, 18)
    $sockBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 30, 26, 22))
    $g.FillRectangle($sockBrush, 224, 456, 64, 26)

    $g.Dispose()
    $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "wrote $file"
}

Draw-NixieIcon 512 (Join-Path $outDir 'icon.png')
Draw-NixieIcon 256 (Join-Path $outDir 'icon256.png')

# tray icon: 32px — dark rounded square, amber glow, tiny "12"
$bmp = New-Object System.Drawing.Bitmap(32, 32)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$bgPath = New-RoundedRectPath 1 1 30 30 7
$bgBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 20, 16, 12))
$g.FillPath($bgBrush, $bgPath)
$glowRect = New-Object System.Drawing.RectangleF 6,8,20,20
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse($glowRect)
$rg = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
$rg.CenterColor = [System.Drawing.Color]::FromArgb(200, 255, 176, 64)
$rg.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 255, 176, 64))
$g.FillPath($rg, $glow)
$font = New-Object System.Drawing.Font 'Georgia', 13, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = [System.Drawing.StringAlignment]::Center
$fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
$fmt.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
$rect = New-Object System.Drawing.RectangleF 2,5,28,22
$tb = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 236, 200))
$g.DrawString('12', $font, $tb, 16, 16, $fmt)
$g.Dispose()
$bmp.Save((Join-Path $outDir 'tray.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "wrote tray.png"

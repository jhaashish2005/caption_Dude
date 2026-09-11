# Downloads the bundled caption fonts (Google Fonts static TTFs) for both the
# frontend preview (frontend/public/fonts) and the libass burn (backend/fonts).
# Source: google-webfonts-helper (gwfh.mranftl.com). Re-run after adding a new
# family to frontend/src/fonts.ts.
param(
  [string]$FrontendDir = "D:\project\syncaption\frontend\public\fonts",
  [string]$BackendDir   = "D:\project\syncaption\backend\fonts"
)
$ErrorActionPreference = "Stop"
$temp = Join-Path $env:TEMP "syncaption_fonts"
New-Item -ItemType Directory -Force -Path $temp, $FrontendDir, $BackendDir | Out-Null

function Get-Font {
  param([string]$Slug, [string]$Variant)
  $url = "https://gwfh.mranftl.com/api/fonts/$Slug`?download=zip&subsets=latin&variants=$Variant&formats=ttf"
  $zip = Join-Path $temp "$Slug-$Variant.zip"
  try {
    Invoke-WebRequest -Uri $url -OutFile $zip -TimeoutSec 60
  } catch {
    Write-Warning "download failed $Slug/$Variant :: $($_.Exception.Message)"
    return $null
  }
  $dest = "$temp\$Slug-$Variant"
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  try { Expand-Archive -Path $zip -DestinationPath $dest -Force } catch {
    Write-Warning "expand failed $Slug/$Variant :: $($_.Exception.Message)"
    return $null
  }
  $ttf = Get-ChildItem -Path $dest -Filter *.ttf -Recurse | Select-Object -First 1
  if (-not $ttf) { Write-Warning "no ttf for $Slug/$Variant"; return $null }
  foreach ($target in @($FrontendDir, $BackendDir)) {
    Copy-Item $ttf.FullName (Join-Path $target "$Slug-$Variant.ttf") -Force
  }
  Write-Output "ok  $Slug-$Variant  ($([math]::Round($ttf.Length / 1kb)) KB)"
  return $ttf.FullName
}

# slug, name, has-bold
$families = @(
  @("montserrat",        "Montserrat",        $true),
  @("poppins",           "Poppins",           $true),
  @("roboto",            "Roboto",            $true),
  @("open-sans",         "Open Sans",         $true),
  @("lato",              "Lato",              $true),
  @("nunito-sans",       "Nunito Sans",       $true),
  @("raleway",           "Raleway",           $true),
  @("bebas-neue",        "Bebas Neue",        $false),
  @("anton",             "Anton",             $false),
  @("oswald",            "Oswald",            $true),
  @("archivo",           "Archivo",           $true),
  @("inter",             "Inter",             $true),
  @("barlow",            "Barlow",            $true),
  @("teko",              "Teko",              $true),
  @("josefin-sans",      "Josefin Sans",      $true),
  @("space-grotesk",     "Space Grotesk",     $true),
  @("ubuntu",            "Ubuntu",            $true),
  @("playfair-display",  "Playfair Display",  $true),
  @("merriweather",      "Merriweather",      $true),
  @("comfortaa",         "Comfortaa",         $true),
  @("dancing-script",    "Dancing Script",    $true),
  @("pacifico",          "Pacifico",          $false),
  @("permanent-marker",  "Permanent Marker",  $false),
  @("bangers",           "Bangers",           $false)
)

foreach ($f in $families) {
  Get-Font -Slug $f[0] -Variant "regular"
  if ($f[2]) { Get-Font -Slug $f[0] -Variant "700" }
  Start-Sleep -Milliseconds 400
}
Write-Output "done -> $FrontendDir / $BackendDir"
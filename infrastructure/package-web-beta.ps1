$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$release = Join-Path $root ('.local-tools/beta-' + [Guid]::NewGuid().ToString('N'))
$server = Join-Path $release 'apps/server'
$archive = Join-Path $root '.local-tools/going-once-web-beta.tar.gz'
New-Item -ItemType Directory -Path "$server/src" -Force | Out-Null
Copy-Item -LiteralPath "$root/apps/server/src/app.ts" -Destination "$server/src/app.ts"
$priorApi = $env:EXPO_PUBLIC_API_URL
$priorBeta = $env:GOING_ONCE_WEB_BETA
Push-Location "$root/apps/mobile"
try {
    $env:GOING_ONCE_WEB_BETA = '1'
    $env:EXPO_PUBLIC_API_URL = 'https://going-once.adam-automation.com'
    & "$root/node_modules/.bin/expo.cmd" export --platform web --output-dir "$server/public/play"
    if ($LASTEXITCODE) { throw 'Expo web export failed.' }
    tar.exe -czf $archive -C $release apps
    if ($LASTEXITCODE) { throw 'Could not package web beta.' }
    Get-FileHash -LiteralPath $archive
} finally {
    $env:EXPO_PUBLIC_API_URL = $priorApi
    $env:GOING_ONCE_WEB_BETA = $priorBeta
    Pop-Location
}

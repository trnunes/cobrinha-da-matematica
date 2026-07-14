$ErrorActionPreference = "Stop"

$previousHost = $env:VITE_PARTYKIT_HOST
$env:VITE_PARTYKIT_HOST = "cobrinha-arena.trnunes.partykit.dev"

try {
  npm.cmd run build
  npx.cmd partykit deploy
} finally {
  if ($null -eq $previousHost) {
    Remove-Item Env:\VITE_PARTYKIT_HOST -ErrorAction SilentlyContinue
  } else {
    $env:VITE_PARTYKIT_HOST = $previousHost
  }
}

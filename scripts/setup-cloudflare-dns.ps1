param(
  [string]$Domain = "aprendafazendo.net",
  [string]$AccountId = $env:CLOUDFLARE_ACCOUNT_ID
)

$ErrorActionPreference = "Stop"

$cloudflareApiToken = "$env:CLOUDFLARE_API_TOKEN".Trim()

if ($cloudflareApiToken -match "^Bearer\s+(.+)$") {
  $cloudflareApiToken = $Matches[1].Trim()
}

$cloudflareApiToken = $cloudflareApiToken.Trim([char[]]@('"', "'"))

if (-not $cloudflareApiToken) {
  throw "Set CLOUDFLARE_API_TOKEN before running this script. The token needs Zone:Zone:Edit and Zone:DNS:Edit."
}

if (-not $AccountId) {
  throw "Set CLOUDFLARE_ACCOUNT_ID before running this script."
}

$headers = @{
  Authorization = "Bearer $cloudflareApiToken"
  "Content-Type" = "application/json"
}

function Invoke-CloudflareApi {
  param(
    [Parameter(Mandatory = $true)][string]$Method,
    [Parameter(Mandatory = $true)][string]$Path,
    [object]$Body = $null
  )

  $uri = "https://api.cloudflare.com/client/v4$Path"
  $params = @{
    Uri = $uri
    Method = $Method
    Headers = $headers
  }

  if ($null -ne $Body) {
    $params.Body = ($Body | ConvertTo-Json -Depth 10)
  }

  try {
    $response = Invoke-RestMethod @params
  } catch {
    $status = ""
    $bodyText = ""

    if ($_.Exception.Response) {
      try {
        $status = " HTTP $([int]$_.Exception.Response.StatusCode) $($_.Exception.Response.StatusDescription)"
        $stream = $_.Exception.Response.GetResponseStream()
        if ($stream) {
          $reader = [System.IO.StreamReader]::new($stream)
          $bodyText = $reader.ReadToEnd()
        }
      } catch {
        $bodyText = ""
      }
    }

    if (-not $bodyText) {
      $bodyText = $_.Exception.Message
    }

    throw "Cloudflare API failed:$status $Method $Path`n$bodyText"
  }

  if (-not $response.success) {
    throw ($response.errors | ConvertTo-Json -Depth 10)
  }

  return $response
}

function Get-Zone {
  $encoded = [uri]::EscapeDataString($Domain)
  $response = Invoke-CloudflareApi -Method "GET" -Path "/zones?name=$encoded"
  return @($response.result)[0]
}

function Ensure-Zone {
  $zone = Get-Zone

  if ($zone) {
    Write-Host "Zone already exists: $($zone.name) [$($zone.id)] status=$($zone.status)"
    return $zone
  }

  Write-Host "Creating Cloudflare zone: $Domain"
  $body = @{
    name = $Domain
    account = @{ id = $AccountId }
    type = "full"
  }

  $response = Invoke-CloudflareApi -Method "POST" -Path "/zones" -Body $body
  return $response.result
}

function Ensure-DnsRecord {
  param(
    [Parameter(Mandatory = $true)][string]$ZoneId,
    [Parameter(Mandatory = $true)][string]$Type,
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Content
  )

  $fqdn = if ($Name -eq "@") { $Domain } else { "$Name.$Domain" }
  $queryName = [uri]::EscapeDataString($fqdn)
  $queryType = [uri]::EscapeDataString($Type)
  $records = Invoke-CloudflareApi -Method "GET" -Path "/zones/$ZoneId/dns_records?name=$queryName&type=$queryType"
  $existing = @($records.result) | Where-Object { $_.content -eq $Content } | Select-Object -First 1

  if ($existing) {
    Write-Host "DNS ok: $Type $fqdn -> $Content"
    return
  }

  Write-Host "Creating DNS: $Type $fqdn -> $Content"
  $body = @{
    type = $Type
    name = $fqdn
    content = $Content
    ttl = 3600
    proxied = $false
  }

  [void](Invoke-CloudflareApi -Method "POST" -Path "/zones/$ZoneId/dns_records" -Body $body)
}

$zone = Ensure-Zone
$zoneId = $zone.id

Ensure-DnsRecord -ZoneId $zoneId -Type "A" -Name "@" -Content "3.33.251.168"
Ensure-DnsRecord -ZoneId $zoneId -Type "A" -Name "@" -Content "15.197.225.128"
Ensure-DnsRecord -ZoneId $zoneId -Type "CNAME" -Name "www" -Content "rocky-mosquito-ekid1obrdnxcayqf4zri84oa.herokudns.com"

$zone = Get-Zone

Write-Host ""
Write-Host "Cloudflare zone is ready for nameserver delegation."
Write-Host "Status: $($zone.status)"
Write-Host "Change nameservers at GoDaddy to:"
@($zone.name_servers) | ForEach-Object { Write-Host "  $_" }
Write-Host ""
Write-Host "Do not change GoDaddy nameservers until these values are visible in the Cloudflare dashboard."

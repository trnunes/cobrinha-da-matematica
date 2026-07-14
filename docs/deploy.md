# Deploy Runbook

Production currently uses PartyKit's managed domain:

```text
https://cobrinha-arena.trnunes.partykit.dev/
```

The custom domain `cobrinha.aprendafazendo.net` is not active yet.

## Required Build Setting

Production builds must set:

```text
VITE_PARTYKIT_HOST=cobrinha-arena.trnunes.partykit.dev
```

Without this, the static production bundle can hide the Online button because
`StartScene` only exposes Online mode when a PartyKit host is known.

## Deploy Command

Preferred:

```powershell
npm.cmd run deploy:prod
```

This deploys both:

- static client assets from `dist/`
- PartyKit server from `party/arena-server.ts`

## Pre-Deploy Checks

Run:

```powershell
npm.cmd run verify
```

Expected:

- all Vitest tests pass
- TypeScript and Vite production build pass

## Post-Deploy Checks

Check the page:

```powershell
curl.exe -I https://cobrinha-arena.trnunes.partykit.dev/
```

Expected:

```text
HTTP/1.1 200 OK
```

Check the live WebSocket:

```powershell
npm.cmd run verify:deployed
```

Expected:

```text
open
welcome ...
```

If no script is available, use:

```powershell
node -e "const ws = new WebSocket('wss://cobrinha-arena.trnunes.partykit.dev/parties/main/main'); const t=setTimeout(()=>process.exit(1),8000); ws.addEventListener('open',()=>{console.log('open'); ws.send(JSON.stringify({t:'join',name:'DeployCheck',level:'praticando',challengeKind:'math'}));}); ws.addEventListener('message',(ev)=>{console.log(String(ev.data).slice(0,180)); clearTimeout(t); ws.close(); setTimeout(()=>process.exit(0),50);}); ws.addEventListener('error',()=>process.exit(1));"
```

## Cache Notes

Right after deploy, a browser or edge cache may briefly show stale assets. If
needed, test with a cache buster:

```text
https://cobrinha-arena.trnunes.partykit.dev/?v=<short-label>
```

The query parameter is not required for normal play.

## Custom Domain Notes

PartyKit supports deploying to a Cloudflare-backed custom domain with:

```powershell
npx.cmd partykit deploy --domain cobrinha.aprendafazendo.net
```

That path requires valid Cloudflare credentials:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

The previous token tried in this repo returned `401 Unauthorized` from
Cloudflare's token verification endpoint, so custom-domain deployment is blocked
until a fresh valid token is provided.

Do not run `scripts/setup-cloudflare-dns.ps1` without reviewing it first. It
targets the apex/`www` DNS setup and includes Heroku-style records, not the
current PartyKit managed domain path.

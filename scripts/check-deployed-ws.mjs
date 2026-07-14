const url = process.env.PARTYKIT_WS_URL ?? "wss://cobrinha-arena.trnunes.partykit.dev/parties/main/main";

const ws = new WebSocket(url);
const timeout = setTimeout(() => {
  console.error("timeout");
  try {
    ws.close();
  } catch {
    // ignore close failures during timeout
  }
  process.exit(1);
}, 8000);

ws.addEventListener("open", () => {
  console.log("open");
  ws.send(
    JSON.stringify({
      t: "join",
      name: "DeployCheck",
      level: "praticando",
      challengeKind: "math",
    }),
  );
});

ws.addEventListener("message", (ev) => {
  const text = String(ev.data);
  console.log(text.slice(0, 220));
  clearTimeout(timeout);
  ws.close();
  setTimeout(() => process.exit(0), 50);
});

ws.addEventListener("error", () => {
  console.error("error");
  clearTimeout(timeout);
  process.exit(1);
});

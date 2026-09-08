import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeSimConfig, DEFAULT_COLLISION } from "../game/constants";

const socketState = vi.hoisted(() => {
  class MockPartySocket extends EventTarget {
    readonly sent: string[] = [];
    readyState = 1;

    constructor(_options: unknown) {
      super();
      instances.push(this);
    }

    send(message: string): void {
      this.sent.push(message);
    }

    close(): void {}
  }

  const instances: MockPartySocket[] = [];
  return { MockPartySocket, instances };
});

vi.mock("partysocket", () => ({ default: socketState.MockPartySocket }));

import { SocketTransport, STEER_SEND_INTERVAL_MS } from "./SocketTransport";

describe("SocketTransport", () => {
  beforeEach(() => {
    socketState.instances.length = 0;
    vi.stubGlobal("WebSocket", { OPEN: 1 });
  });

  it("coalesces steering to the latest direction at 20 Hz", () => {
    const transport = new SocketTransport("example.test", "praticando", "math");
    transport.start("Jogador");
    const socket = socketState.instances[0];
    socket.dispatchEvent(new Event("open"));
    socket.sent.length = 0;

    transport.sendSteer(0.25);
    transport.sendSteer(0.75);
    transport.update(STEER_SEND_INTERVAL_MS - 1);
    expect(socket.sent).toEqual([]);

    transport.update(1);
    expect(socket.sent.map((message) => JSON.parse(message))).toEqual([
      { t: "steer", angle: 0.75 },
    ]);

    transport.update(STEER_SEND_INTERVAL_MS);
    expect(socket.sent).toHaveLength(1);
  });

  it("passes the server snapshot cadence through the ready handshake", () => {
    const transport = new SocketTransport("example.test", "praticando", "math");
    const ready = vi.fn();
    transport.onReady(ready);
    transport.start("Jogador");
    const socket = socketState.instances[0];
    const config = makeSimConfig(DEFAULT_COLLISION, 44);

    socket.dispatchEvent(
      new MessageEvent("message", {
        data: JSON.stringify({
          t: "welcome",
          selfId: "p1",
          level: "praticando",
          config,
          snapshotHz: 15,
        }),
      }),
    );

    expect(ready).toHaveBeenCalledWith({
      selfId: "p1",
      level: "praticando",
      config,
      snapshotHz: 15,
    });
  });
});

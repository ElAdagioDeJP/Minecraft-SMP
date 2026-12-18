import fs from "node:fs";
import net from "node:net";
import { env } from "./env";

/**
 * Cliente RCON de Minecraft por TCP (protocolo Source RCON).
 *
 * Paquete: int32 LE length | int32 LE id | int32 LE type |
 *          payload (utf-8) + 0x00 + 0x00   (length = 4 + 4 + payload + 2)
 * Auth:    type 3 con la contraseña. Éxito: type 2 con el mismo id;
 *          error: id = -1.
 * Comando: type 2. La respuesta llega en paquetes type 0.
 *
 * rconCommand() abre una conexión, autentica, ejecuta UN comando y cierra.
 * Cualquier error (red, timeout, auth) devuelve null. Nunca se filtra
 * la contraseña en errores ni logs.
 */

export const RCON_AUTH_ID = 1;
const TYPE_RESPONSE = 0;
const TYPE_COMMAND = 2;
const TYPE_AUTH = 3;
const TYPE_AUTH_RESPONSE = 2;

/** Construye un paquete RCON listo para enviar por el socket. */
export function buildRconPacket(
  id: number,
  type: number,
  payload: string,
): Buffer<ArrayBuffer> {
  const body = Buffer.from(payload, "utf-8");
  const length = 4 + 4 + body.length + 2;
  const packet = Buffer.alloc(4 + length);
  packet.writeInt32LE(length, 0);
  packet.writeInt32LE(id, 4);
  packet.writeInt32LE(type, 8);
  body.copy(packet, 12);
  packet[12 + body.length] = 0;
  packet[12 + body.length + 1] = 0;
  return packet;
}

interface RconPacket {
  id: number;
  type: number;
  payload: string;
}

/** Extrae los paquetes completos de un buffer acumulado. */
function drainPackets(buffer: Buffer): { packets: RconPacket[]; rest: Buffer } {
  const packets: RconPacket[] = [];
  let rest = buffer;
  for (;;) {
    if (rest.length < 4) break;
    const length = rest.readInt32LE(0);
    // length = id(4) + type(4) + payload + 2 nulos; debe ser >= 10.
    if (length < 10 || length > 10 * 1024 * 1024) {
      // Paquete inválido: descartar todo para no desincronizar el lector.
      return { packets, rest: Buffer.alloc(0) };
    }
    if (rest.length < 4 + length) break;
    const id = rest.readInt32LE(4);
    const type = rest.readInt32LE(8);
    const payloadEnd = 4 + length - 2;
    const rawPayload = rest
      .subarray(12, Math.max(12, payloadEnd))
      .toString("utf-8");
    const nulIndex = rawPayload.indexOf("\0");
    const payload =
      nulIndex >= 0 ? rawPayload.slice(0, nulIndex) : rawPayload;
    packets.push({ id, type, payload });
    rest = rest.subarray(4 + length);
  }
  return { packets, rest: Buffer.from(rest) };
}

/**
 * Contraseña RCON: env RCON_PASSWORD si está definida y no vacía;
 * en caso contrario el archivo RCON_PASSWORD_FILE (recortado).
 */
export function getRconPassword(): string {
  if (env.RCON_PASSWORD) return env.RCON_PASSWORD;
  try {
    return fs.readFileSync(env.RCON_PASSWORD_FILE, "utf-8").trim();
  } catch {
    return "";
  }
}

export async function rconCommand(
  command: string,
  timeoutMs = 6000,
): Promise<string | null> {
  const password = getRconPassword();
  if (!password) return null;

  const cmdId = 2;
  // Paquete centinela vacío tras el comando: el servidor real responde
  // también a él, lo que permite saber cuándo terminó una respuesta
  // potencialmente partida en varios paquetes. Si un servidor simple
  // no responde al centinela, se resuelve con lo recibido al llegar
  // el primer paquete de respuesta tras una breve espera (fallback).
  const sentinelId = 3;

  return await new Promise<string | null>((resolve) => {
    let settled = false;
    let buffer: Buffer = Buffer.alloc(0);
    let authenticated = false;
    let collected = "";
    let gotCommandPacket = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const socket = new net.Socket();
    socket.setNoDelay(true);

    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(overallTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      try {
        socket.destroy();
      } catch {
        // Sin efecto.
      }
      resolve(value);
    };

    const overallTimer = setTimeout(() => finish(null), timeoutMs);
    overallTimer.unref?.();

    const scheduleFallback = () => {
      if (gotCommandPacket || fallbackTimer) return;
      gotCommandPacket = true;
      fallbackTimer = setTimeout(() => {
        finish(collected);
      }, 400);
      fallbackTimer.unref?.();
    };

    socket.setTimeout(timeoutMs, () => finish(gotCommandPacket ? collected : null));

    socket.once("error", () => {
      finish(gotCommandPacket ? collected : null);
    });

    socket.once("end", () => {
      finish(gotCommandPacket ? collected : null);
    });
    socket.once("close", () => {
      finish(gotCommandPacket ? collected : null);
    });

    socket.on("data", (chunk: Buffer) => {
      if (settled) return;
      buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
      let drained: { packets: RconPacket[]; rest: Buffer };
      try {
        drained = drainPackets(buffer);
      } catch {
        finish(null);
        return;
      }
      buffer = drained.rest;

      for (const pkt of drained.packets) {
        if (!authenticated) {
          if (pkt.id === -1) {
            finish(null);
            return;
          }
          if (pkt.id === RCON_AUTH_ID && pkt.type === TYPE_AUTH_RESPONSE) {
            authenticated = true;
            try {
              socket.write(buildRconPacket(cmdId, TYPE_COMMAND, command));
              socket.write(buildRconPacket(sentinelId, TYPE_RESPONSE, ""));
            } catch {
              finish(null);
              return;
            }
          }
          continue;
        }

        if (pkt.id === sentinelId) {
          finish(collected);
          return;
        }
        if (pkt.id === cmdId && pkt.type === TYPE_RESPONSE) {
          collected += pkt.payload;
          scheduleFallback();
        }
      }
    });

    try {
      socket.connect(env.RCON_PORT, env.RCON_HOST, () => {
        try {
          socket.write(buildRconPacket(RCON_AUTH_ID, TYPE_AUTH, password));
        } catch {
          finish(null);
        }
      });
    } catch {
      finish(null);
    }
  });
}

/** Alias corto (equivalente a rconCommand). */
export const rcon = rconCommand;

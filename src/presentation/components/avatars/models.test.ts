import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { gunzipModel } from "./models";

const glb = new TextEncoder().encode("glTF modelo de prueba");
const toBuffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

describe("gunzipModel", () => {
  it("descomprime un .glb.gz", async () => {
    const out = await gunzipModel(toBuffer(gzipSync(glb)));
    expect(new Uint8Array(out)).toEqual(glb);
  });
  it("deja igual un modelo que el servidor ya envió descomprimido", async () => {
    const out = await gunzipModel(toBuffer(glb));
    expect(new Uint8Array(out)).toEqual(glb);
  });
});

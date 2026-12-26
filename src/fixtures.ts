import type { Contract } from "./contract.ts";

/** Independent fixed expected SHA-256 values are defined below. */
export const samples = {
  north: {
    label: "North region",
    body: "id,customer,total\r\nN-101,\"Aster, Ltd.\",125\r\nN-102,Orchid,275\r\n",
    ids: ["N-101", "N-102"],
    hash: "1ee616c0c3571f797b17ad2942568ecf8cfcc1e749a10b2dd3a49d92024af264"
  },
  south: {
    label: "South region",
    body: "id,customer,total\r\nS-201,\"Jade, Ltd.\",325\r\nS-202,Lilac,475\r\n",
    ids: ["S-201", "S-202"],
    hash: "60dd37f9e807f4b18d0e787e7199d858e5878ccb158909d3b826dbca7d7a1143"
  }
} as const;
export type Sample = keyof typeof samples;

export function bytesFor(sample: Sample): Uint8Array {
  return new TextEncoder().encode(samples[sample].body);
}
export function contractFor(sample: Sample): Contract {
  return {
    filename: "report.csv",
    headers: ["id", "customer", "total"],
    ids: samples[sample].ids,
    sha256: samples[sample].hash
  };
}

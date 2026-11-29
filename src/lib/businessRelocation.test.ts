import { expect, it } from "vitest";
import { parseBusinessRelocation } from "./businessRelocation";
const request = "Business relocation: restaurant c9af0744-d7b5-4291-9a37-345cf013a1b9 — Restaurant\nGPS: 28.420000, 70.300000; accuracy 12m\nNew address";
it("keeps the requested GPS separate from saved business coordinates", () => expect(parseBusinessRelocation(request)).toEqual({ kind: "restaurant", id: "c9af0744-d7b5-4291-9a37-345cf013a1b9", lat: 28.42, lng: 70.3, accuracy: 12 }));
it("ordinary support messages cannot become relocation approvals", () => expect(parseBusinessRelocation("GPS: 28.420000, 70.300000; accuracy 12m")).toBeNull());
it("out of range coordinates are rejected", () => expect(parseBusinessRelocation(request.replace("28.420000", "98.420000"))).toBeNull());

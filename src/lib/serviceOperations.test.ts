import { describe, it, expect } from "vitest";
import { bookingInGroup, restoreStaffPayload, validInspectionFee } from "./serviceOperations";
describe("Service operations", () => {
  it("keeps zero and manually adjusted fees valid", () => { for (const fee of ["0", "200", "300", "500", "50.25"]) expect(validInspectionFee(fee)).toBe(true); });
  it("rejects unfinished, negative and invalid fee values", () => { for (const fee of ["", "-1", "NaN", "Infinity", "1.234", "10000000000", " "]) expect(validInspectionFee(fee)).toBe(false); });
  it("keeps closed jobs out of pending and active lists", () => { for (const status of ["completed", "cancelled"]) { expect(bookingInGroup(status,"history")).toBe(true); expect(bookingInGroup(status,"pending")).toBe(false); expect(bookingInGroup(status,"active")).toBe(false); } });
  it("separates waiting jobs from assigned/working jobs", () => { expect(bookingInGroup("pending","pending")).toBe(true); expect(bookingInGroup("pending","active")).toBe(false); for (const status of ["confirmed","in_progress"]) { expect(bookingInGroup(status,"active")).toBe(true); expect(bookingInGroup(status,"pending")).toBe(false); } });
  it("restores without changing scope or supervisor", () => { expect(restoreStaffPayload("test",{nationwide:true,supervisor_id:"manager",region:"RYK",suspended:true})).toEqual({_user_id:"test",_nationwide:true,_suspended:false,_reason:"Restored by owner from team card",_supervisor_id:"manager",_region:"RYK"}); });
});

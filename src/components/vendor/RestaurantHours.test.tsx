import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import RestaurantHours from "./RestaurantHours";
const api=vi.hoisted(()=>({ update:vi.fn(), eq:vi.fn(), select:vi.fn(), single:vi.fn(), success:vi.fn(), error:vi.fn() }));
vi.mock("@/hooks/useAuth",()=>({useAuth:()=>({user:{id:"owner"}})}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{from:()=>api}}));
vi.mock("@/lib/i18n/tr",()=>({tr:(en:string)=>en}));
vi.mock("sonner",()=>({toast:{success:api.success,error:api.error}}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
const setup=()=>{api.update.mockReturnValue(api);api.eq.mockReturnValue(api);api.select.mockReturnValue(api);};
it("writes only opening/closing hours for the authenticated owner, allowing overnight",async()=>{
 setup();api.single.mockResolvedValue({data:{id:"restaurant",opening_time:"11:00",closing_time:"01:00"},error:null});const saved=vi.fn();
 render(<RestaurantHours id="restaurant" opening="11:00" closing="22:00" onSaved={saved}/>);
 fireEvent.change(screen.getByLabelText("Closing time"),{target:{value:"01:00"}});fireEvent.click(screen.getByRole("button",{name:"Save hours"}));
 await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1));expect(api.update).toHaveBeenCalledWith({opening_time:"11:00",closing_time:"01:00"});expect(api.eq).toHaveBeenCalledWith("owner_id","owner");
});
it("server refusal preserves the hours draft and never reports success",async()=>{
 setup();api.single.mockResolvedValue({data:null,error:{message:'record "new" has no field "category"'}});const saved=vi.fn();
 render(<RestaurantHours id="restaurant" opening="11:00" closing="22:00" onSaved={saved}/>);
 fireEvent.change(screen.getByLabelText("Closing time"),{target:{value:"01:00"}});fireEvent.click(screen.getByRole("button",{name:"Save hours"}));
 await waitFor(()=>expect(api.error).toHaveBeenCalled());expect(saved).not.toHaveBeenCalled();expect(api.success).not.toHaveBeenCalled();expect(screen.getByLabelText("Closing time")).toHaveValue("01:00");
});

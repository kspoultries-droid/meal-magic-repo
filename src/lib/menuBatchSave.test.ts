import { beforeEach, expect, it, vi } from 'vitest';
import { saveMenuBatch } from './menuBatchSave';
const mocks=vi.hoisted(()=>({from:vi.fn(),read:vi.fn(),insert:vi.fn(),single:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:mocks.from}}));
const item={name:'Karahi',unit:'Half',price:900,category:'Karahi',description:''};
beforeEach(()=>{
 vi.clearAllMocks();mocks.read.mockResolvedValue({data:[],error:null});mocks.single.mockResolvedValue({data:[{id:'saved'}],error:null});
 mocks.from.mockImplementation(()=>({select:()=>({eq:()=>({limit:mocks.read})}),insert:mocks.insert}));mocks.insert.mockReturnValue({select:mocks.single});
});
it('fails closed when current restaurant menu cannot be read',async()=>{mocks.read.mockResolvedValue({data:null,error:new Error('denied')});await expect(saveMenuBatch('restaurant',[item])).rejects.toThrow('denied');expect(mocks.insert).not.toHaveBeenCalled();});
it('rechecks current rows for a duplicate appearing after preview',async()=>{mocks.read.mockResolvedValue({data:[{name:'Karahi',variants:[{label:'Half'}]}],error:null});await expect(saveMenuBatch('restaurant',[item])).rejects.toThrow('Duplicate');expect(mocks.insert).not.toHaveBeenCalled();});
it('writes own serving price and requires returned IDs',async()=>{await saveMenuBatch('restaurant',[item]);expect(mocks.insert).toHaveBeenCalledWith([{restaurant_id:'restaurant',name:'Karahi',description:'',price:900,category:'Karahi',variants:[{id:'base',label:'Half',price:900}]}]);});
it('does not claim success if acknowledgement misses rows',async()=>{mocks.single.mockResolvedValue({data:[],error:null});await expect(saveMenuBatch('restaurant',[item])).rejects.toThrow('acknowledgement');});

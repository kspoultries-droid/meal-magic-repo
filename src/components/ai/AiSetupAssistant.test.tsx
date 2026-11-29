import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiSetupAssistant from './AiSetupAssistant';
const mocks=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:mocks.invoke}}}));
vi.mock('@/components/media/CameraPhotoButton',()=>({default:()=>null}));
vi.mock('@/lib/i18n/tr',()=>({tr:(en:string)=>en}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
const item={name:'Chicken Biryani',name_ur:'چکن بریانی',price:350,unit:'Half',category:'Biryani & Rice',description:''};
async function scan(){
 fireEvent.click(screen.getByRole('button',{name:'اسمارٹ مینو اسکینر'}));
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'Biryani 350'}});
 fireEvent.change(screen.getByRole('spinbutton',{name:'Expected dishes'}),{target:{value:'3'}});
 fireEvent.click(screen.getByRole('button',{name:'تیار کریں'}));
 await screen.findByRole('textbox',{name:'Dish name 1'});
}
describe('scan review safety',()=>{
 it('requires review and reports an incomplete extraction',async()=>{
  mocks.invoke.mockResolvedValue({data:{items:[item],remaining:2}});
  const save=vi.fn().mockResolvedValue(undefined);render(<AiSetupAssistant kind="menu" onSave={save}/>);await scan();
  expect(screen.getByRole('alert').textContent).toContain('Count differs');
  const button=screen.getByRole('button',{name:'1 چیزیں محفوظ کریں'});expect(button).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(button);
  await waitFor(()=>expect(save).toHaveBeenCalledWith([item]));
 });
 it('retains editable draft when authorized save fails',async()=>{
  mocks.invoke.mockResolvedValue({data:{items:[item],remaining:2}});
  const save=vi.fn().mockRejectedValue(new Error('read denied'));render(<AiSetupAssistant kind="menu" onSave={save}/>);await scan();
  fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'1 چیزیں محفوظ کریں'}));
  await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('textbox',{name:'Dish name 1'})).toHaveValue('Chicken Biryani');
 });
 it('blocks existing same-name serving before writing',async()=>{
  mocks.invoke.mockResolvedValue({data:{items:[item],remaining:2}});
  const save=vi.fn();render(<AiSetupAssistant kind="menu" existingMenu={[{name:'Chicken Biryani',variants:[{label:'Half'}]}]} onSave={save}/>);await scan();
  fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'1 چیزیں محفوظ کریں'}));
  expect(save).not.toHaveBeenCalled();
 });
});

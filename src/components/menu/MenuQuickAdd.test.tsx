import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import MenuQuickAdd from './MenuQuickAdd';
vi.mock('@/lib/i18n/tr',()=>({tr:(en:string)=>en}));
afterEach(cleanup);
async function prepare(){fireEvent.click(screen.getByRole('button',{name:'Quick menu'}));fireEvent.change(screen.getByRole('textbox',{name:'Search dish names'}),{target:{value:'Zinger Burger'}});fireEvent.click(screen.getByLabelText('Zinger Burger',{exact:true}));fireEvent.click(screen.getByRole('button',{name:'Review 1 dishes'}));fireEvent.change(screen.getByRole('spinbutton',{name:'Price 1'}),{target:{value:'350'}});}
it('prepares a restaurant-priced draft and retains it after failure',async()=>{
 const save=vi.fn().mockRejectedValue(new Error('denied'));render(<MenuQuickAdd existing={[]} onSave={save}/>);await prepare();fireEvent.click(screen.getByRole('button',{name:'Save 1 dishes'}));await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));expect(save.mock.calls[0][0][0]).toMatchObject({name:'Zinger Burger',price:350,unit:''});expect(screen.getByRole('spinbutton',{name:'Price 1'})).toHaveValue(350);
});
it('does not write a known duplicate from the master picker',async()=>{
 const save=vi.fn();render(<MenuQuickAdd existing={[{name:'Zinger Burger'}]} onSave={save}/>);await prepare();fireEvent.click(screen.getByRole('button',{name:'Save 1 dishes'}));expect(save).not.toHaveBeenCalled();
});

import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { tr } from '@/lib/i18n/tr';
import { cashAmount } from '@/lib/serviceCash';
import ServiceCashSummary from '@/components/services/ServiceCashSummary';
import { Card,CardContent,CardHeader,CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog,DialogContent,DialogHeader,DialogTitle } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
const SIZE=25;
export default function ServiceCashControl(){
 const client=useQueryClient();const [params,setParams]=useSearchParams();const page=Math.max(1,Math.floor(Number(params.get('cashPage'))||1));
 const [limit,setLimit]=useState(''),[reason,setReason]=useState(''),[selected,setSelected]=useState<{id:string;name:string}|null>(null);
 const [booking,setBooking]=useState(''),[amount,setAmount]=useState(''),[reference,setReference]=useState(''),[note,setNote]=useState(''),[confirmed,setConfirmed]=useState(false);
 const [operation,setOperation]=useState<'collection'|'remittance'>('collection'),[busy,setBusy]=useState(false);const lock=useRef(false);
 const policy=useQuery({queryKey:['service-cash-policy'],queryFn:async()=>{const r=await supabase.from('service_cash_policy').select('cash_limit,revision').eq('singleton',true).single();if(r.error)throw r.error;return r.data;}});
 const providers=useQuery({queryKey:['service-cash-providers',page],queryFn:async()=>{const r=await supabase.from('service_providers').select('id,name',{count:'exact'}).order('name').order('id').range((page-1)*SIZE,page*SIZE-1);if(r.error)throw r.error;return r;}});
 const journal=useQuery({queryKey:['service-cash-journal',selected?.id],enabled:!!selected,queryFn:async()=>{const r=await supabase.from('service_cash_journal').select('id,kind,amount,reference,created_at').eq('provider_id',selected!.id).order('created_at',{ascending:false}).limit(25);if(r.error)throw r.error;return r.data;}});
 const run=async(fn:()=>PromiseLike<{data:unknown;error:unknown}>,success:string,matches:(data:any)=>boolean)=>{if(lock.current)return;lock.current=true;setBusy(true);try{const r=await fn();if(r.error)throw r.error;if(!r.data||!matches(r.data))throw new Error(tr('No confirmed record returned','تصدیق شدہ ریکارڈ واپس نہیں آیا'));toast.success(success);await Promise.all([client.invalidateQueries({queryKey:['service-cash-policy']}),client.invalidateQueries({queryKey:['service-cash-summary']}),client.invalidateQueries({queryKey:['service-cash-journal']})]);setConfirmed(false);}catch(e:any){toast.error(e.message||tr('Could not save; draft retained','محفوظ نہیں ہوا؛ مسودہ برقرار ہے'));}finally{lock.current=false;setBusy(false);}};
 const valid=cashAmount(amount)!=null&&reference.trim().length>=3&&note.trim().length>=5&&confirmed&&(operation==='remittance'||/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(booking));
 const changePage=(n:number)=>setParams(p=>{const next=new URLSearchParams(p);next.set('cashPage',String(n));return next;});
 return <Card><CardHeader><CardTitle>{tr('Provider cash control','کاریگر کیش کنٹرول')}</CardTitle></CardHeader><CardContent className="space-y-4">
 <p className="text-sm text-muted-foreground">{tr('Only an active admin can confirm custody or money actually received by EasyLife. This does not capture customer payments, deduct commission or pay providers. Active and unresolved bills reserve capacity conservatively; they are not declared cash debt.','صرف فعال ایڈمن کیش تحویل یا EasyLife کو واقعی موصول رقم کی تصدیق کر سکتا ہے۔ یہاں گاہک کی ادائیگی، کمیشن یا کاریگر کی ادائیگی خودکار نہیں بدلتی۔ جاری اور غیر واضح بل احتیاطاً گنجائش محفوظ رکھتے ہیں، انہیں نقد قرض نہیں کہا جاتا۔')}</p>
 {policy.error&&<p role="alert">{tr('Cash policy could not refresh','کیش پالیسی تازہ نہیں ہوئی')}</p>}
 {policy.data&&<p>{tr('Current cash limit','موجودہ کیش حد')}: {policy.data.cash_limit==null?tr('Not activated; no default amount','فعال نہیں؛ کوئی خودکار رقم مقرر نہیں'): `Rs ${policy.data.cash_limit}`}</p>}
 <label className="block text-sm">{tr('New cash limit (Rs)','نئی کیش حد (Rs)')}<Input type="number" min="0.01" step="0.01" value={limit} onChange={e=>setLimit(e.target.value)}/></label>
 <label className="block text-sm">{tr('Policy change reason','پالیسی بدلنے کی وجہ')}<Input value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <Button disabled={busy||!policy.data||policy.isFetching||cashAmount(limit)==null||reason.trim().length<5} onClick={()=>void run(()=>supabase.rpc('set_service_cash_limit',{_limit:cashAmount(limit)!,_expected_revision:policy.data!.revision,_reason:reason}),tr('Cash limit saved','کیش حد محفوظ ہو گئی'),data=>Number(data.cash_limit)===cashAmount(limit)&&data.revision===policy.data!.revision+1)}>{tr('Save cash limit','کیش حد محفوظ کریں')}</Button>
 <Button variant="outline" disabled={busy||policy.isFetching||providers.isFetching} onClick={()=>{void policy.refetch();void providers.refetch();}}>{tr('Refresh cash control','کیش کنٹرول تازہ کریں')}</Button>
 {providers.isLoading&&<p>{tr('Loading…','لوڈ ہو رہا ہے…')}</p>}{providers.error&&<p role="alert">{tr('Providers could not refresh','کاریگر تازہ نہیں ہوئے')}</p>}
 {providers.data?.data.map(p=><div key={p.id} className="flex justify-between gap-2 border rounded-lg p-3"><b><bdi>{p.name}</bdi></b><Button variant="outline" onClick={()=>{setSelected(p);setBooking('');setAmount('');setReference('');setNote('');setConfirmed(false);}}>{tr('Cash record','کیش ریکارڈ')}</Button></div>)}
 {providers.data&&!providers.data.data.length&&<p>{tr('No providers on this page','اس صفحے پر کوئی کاریگر نہیں')}</p>}
 <div className="flex justify-between items-center gap-2"><Button variant="outline" disabled={page===1||providers.isFetching} onClick={()=>changePage(page-1)}>{tr('Previous','پچھلا')}</Button><span>{page} / {Math.max(1,Math.ceil((providers.data?.count||0)/SIZE))}</span><Button variant="outline" disabled={!providers.data||page*SIZE>=(providers.data.count||0)||providers.isFetching} onClick={()=>changePage(page+1)}>{tr('Next','اگلا')}</Button></div>
 <Dialog open={!!selected} onOpenChange={v=>{if(!v&&!busy)setSelected(null);}}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{tr('Cash record','کیش ریکارڈ')} — <bdi>{selected?.name}</bdi></DialogTitle></DialogHeader>{selected&&<><ServiceCashSummary providerId={selected.id}/>
 <label>{tr('Record type','اندراج کی قسم')}<select aria-label={tr('Record type','اندراج کی قسم')} className="block w-full border rounded p-2 bg-background" value={operation} onChange={e=>{setOperation(e.target.value as any);setConfirmed(false);}}><option value="collection">{tr('Confirmed customer cash custody','گاہک کی رقم کی مصدقہ تحویل')}</option><option value="remittance">{tr('Money received by EasyLife','EasyLife کو موصول رقم')}</option></select></label>
 {operation==='collection'&&<label>{tr('Completed booking ID','مکمل بکنگ کی شناخت')}<Input value={booking} onChange={e=>{setBooking(e.target.value.trim());setConfirmed(false);}}/></label>}
 <label>{tr('Confirmed amount (Rs)','مصدقہ رقم (Rs)')}<Input type="number" min="0.01" step="0.01" value={amount} onChange={e=>{setAmount(e.target.value);setConfirmed(false);}}/></label>
 <label>{tr('Confirmation / receipt reference','تصدیق / رسید کا حوالہ')}<Input value={reference} onChange={e=>{setReference(e.target.value);setConfirmed(false);}}/></label>
 <label>{tr('Verification note','تصدیق کی تفصیل')}<Input value={note} onChange={e=>{setNote(e.target.value);setConfirmed(false);}}/></label>
 <label className="flex gap-2 text-sm"><Checkbox checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)}/>{operation==='collection'?tr('I verified this exact customer cash is held by this provider','میں نے تصدیق کی ہے کہ گاہک کی یہ پوری نقد رقم اسی کاریگر کے پاس ہے'):tr('I verified EasyLife actually received this money; a receipt alone is not enough','میں نے تصدیق کی ہے کہ EasyLife کو یہ رقم واقعی موصول ہوئی؛ صرف رسید کافی نہیں')}</label>
 <Button disabled={busy||!valid} onClick={()=>void run(()=>operation==='collection'?supabase.rpc('record_service_cash_collection',{_booking_id:booking,_provider_id:selected.id,_expected_amount:cashAmount(amount)!,_reference:reference,_note:note}):supabase.rpc('record_service_cash_remittance',{_provider_id:selected.id,_amount:cashAmount(amount)!,_reference:reference,_note:note}),tr('Confirmed custody record saved','تصدیق شدہ تحویل کا ریکارڈ محفوظ ہو گیا'),data=>data.provider_id===selected.id&&Number(data.amount)===cashAmount(amount)&&data.kind===operation&&(operation!=='collection'||data.booking_id===booking))}>{tr('Save confirmed cash record','تصدیق شدہ کیش ریکارڈ محفوظ کریں')}</Button>
 <h3 className="font-bold">{tr('Latest 25 custody records','تحویل کے تازہ ترین 25 اندراج')}</h3>{journal.error&&<p role="alert">{tr('Journal could not refresh','کیش اندراج تازہ نہیں ہوئے')}</p>}{journal.data?.map(j=><p key={j.id} className="text-xs border-b py-2">{j.kind==='collection'?tr('Customer cash custody','گاہک کی رقم کی تحویل'):tr('EasyLife received','EasyLife کو موصول')} · Rs {j.amount} · <bdi>{j.reference}</bdi></p>)}</>}</DialogContent></Dialog>
 </CardContent></Card>;
}

import {trpc} from "@/lib/trpc";
export function AgreementGatePanel({accountId,onAuthorized}:{accountId:number;onAuthorized?:()=>void}) {
  const status=trpc.clientBilling.adminAgreementStatus.useQuery({accountId},{retry:false,refetchOnWindowFocus:true});
  const prepare=trpc.clientBilling.adminPrepareAgreement.useMutation({onSuccess:()=>void status.refetch()});
  const activate=trpc.clientBilling.adminUpdateAccount.useMutation({onSuccess:()=>{void status.refetch();onAuthorized?.();}});
  if(status.isLoading)return <p className="text-sm">Checking mandatory agreement…</p>;
  if(status.error)return <section className="mb-4 rounded-xl border border-amber-300 p-4"><strong>Agreement verification unavailable</strong><p className="text-sm">{status.error.message}</p><button onClick={()=>void status.refetch()} className="mt-2 underline">Retry</button></section>;
  if(!status.data)return null;
  const gate=status.data;
  return <section className="mb-4 rounded-xl border border-slate-300 bg-white p-5 text-slate-900">
    <div className="flex justify-between gap-3"><h3 className="font-bold">Mandatory FlowDocs agreement</h3><span className={gate.authorizedAt?"text-emerald-700":"text-amber-800"}>{gate.authorizedAt?"Work authorized":"Work locked"}</span></div>
    <p className="mt-2 text-sm">Required initial payment: <strong>${(gate.initialAmountCents/100).toFixed(2)}</strong></p>
    <ul className="my-3 space-y-1 text-sm"><li>{gate.documentId?"✓":"○"} Agreement prepared</li><li>{gate.signed?"✓":"○"} Both signatures verified ({gate.status})</li><li>{gate.paid?"✓":"○"} Stripe payment verified</li></ul>
    <div className="flex flex-wrap gap-2">
      {(!gate.documentId||!gate.authorizedAt&&["changed","void","declined"].includes(gate.status))&&<button disabled={prepare.isPending} onClick={()=>prepare.mutate({accountId})} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white">{prepare.isPending?"Preparing…":"Generate FlowDocs agreement"}</button>}
      {gate.documentId&&<a href={gate.status==="draft"?`https://myflowdoc.com/studio?draft=${gate.documentId}`:`https://myflowdoc.com/documents/${gate.documentId}`} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white">Open agreement in FlowDocs</a>}
      <button onClick={()=>void status.refetch()} disabled={status.isFetching} className="rounded-lg border px-3 py-2 text-sm">Refresh verification</button>
      {gate.signed&&!gate.paid&&<a href={`/flowsites-admin-billing?accountId=${accountId}`} className="rounded-lg border px-3 py-2 text-sm">Send required invoice</a>}
      {!gate.authorizedAt&&<button disabled={!gate.signed||!gate.paid||activate.isPending} onClick={()=>activate.mutate({accountId,status:"active"})} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Authorize work</button>}
    </div>
    {(prepare.error||activate.error)&&<p role="alert" className="mt-2 text-sm text-red-700">{prepare.error?.message||activate.error?.message}</p>}
    <p className="mt-3 text-xs text-slate-600">Review the draft and deliberately send it for signature in FlowDocs. No automatic charges or emails. After both parties sign, send the invoice and refresh after payment.</p>
  </section>;
}

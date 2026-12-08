import {useCallback,useEffect,useState,type CSSProperties} from "react";
import { friendlyClientMessage } from "@/lib/api-error";
import {AlertTriangle,CheckCircle2,Clock3,Database,Loader2,PauseCircle,ShieldCheck} from "lucide-react";
import {useMerchantCredentials} from "@/lib/merchant-session";

type Source={id:string;provider:string;connection_kind:string;status:string;authorized:boolean;health:{state:string;label:string;attention:boolean};coverage:{basis:string;completeness:string;period_start:string|null;period_end:string|null;records_seen:number;final_records:number;non_final_records:number;channels:string[];currencies:string[];branches:string[];successful_deliveries:number}};
const title=(value:string)=>value.split(/[\s_-]+/).filter(Boolean).map(part=>part[0]?.toUpperCase()+part.slice(1)).join(" ");
const date=(value:string|null)=>value?new Date(value).toLocaleString():"No evidence received";

export function EvidenceSourceCoverage(){
  const {credentials,resolving}=useMerchantCredentials();
  const [sources,setSources]=useState<Source[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const load=useCallback(async()=>{const response=await fetch("/api/evidence/sources",{headers:{"x-merchant-id":credentials.merchant_id,"x-access-code":credentials.access_code}}),body=await response.json();if(!response.ok)throw new Error(body.error??"Evidence sources could not be loaded.");setSources(body.sources??[]);},[credentials.access_code,credentials.merchant_id]);
  useEffect(()=>{if(resolving)return;if(!credentials.merchant_id){setLoading(false);setError("A verified merchant session is required.");return;}load().catch(reason=>setError(friendlyClientMessage(reason, "Evidence sources could not be loaded."))).finally(()=>setLoading(false));},[credentials.merchant_id,load,resolving]);
  return <section style={card}><div style={heading}><div><h2 style={h2}><Database size={18}/> Automatic evidence sources</h2><p style={muted}>Coverage shows only records PrizeSkout received. It does not guarantee the provider supplied every record.</p></div><span style={badge} title="Feeds that have delivered records into the evidence vault. Integrations lists the systems linked to your store.">{sources.length} feed{sources.length===1?"":"s"} delivering records</span></div>
    {loading?<div className="ps-evidence-loading" role="status" aria-live="polite"><Loader2 size={18} className="animate-spin"/><div><strong>Checking source coverage</strong><small>Reconciling provider health and delivery windows…</small></div></div>:error?<div style={warning}><AlertTriangle size={17}/>{error}</div>:sources.length===0?<div style={empty}><Database size={18}/><div><strong>No automatic feeds are delivering records yet</strong><small>Records from linked systems appear here once they arrive. Manual evidence remains available meanwhile.</small></div></div>:<div style={{display:"grid",gap:10}}>{sources.map(source=>{
      const healthy=!source.health.attention,Icon=source.status==="paused"||source.status==="disconnected"?PauseCircle:healthy?CheckCircle2:AlertTriangle,c=source.coverage;
      return <article key={source.id} style={sourceCard}><div style={heading}><div><strong>{title(source.provider)}</strong><div style={muted}>{title(source.connection_kind)} · {source.authorized?"Merchant authorized":"Authorization required"}</div></div><span style={{...healthBadge,background:healthy?"color-mix(in srgb, var(--green) 12%, var(--surface))":"color-mix(in srgb, var(--accent) 10%, var(--surface))",color:healthy?"var(--green)":"var(--accent)"}}><Icon size={13}/>{source.health.label}</span></div>
        <div style={metrics}><div><span style={metricLabel}>Observed through</span><strong>{date(c.period_end)}</strong></div><div><span style={metricLabel}>Records observed</span><strong>{c.records_seen}</strong></div><div><span style={metricLabel}>Final</span><strong>{c.final_records}</strong></div><div><span style={metricLabel}>Still partial</span><strong>{c.non_final_records}</strong></div></div>
        <div style={foot}><span><Clock3 size={13}/> {c.period_start?`${date(c.period_start)} to ${date(c.period_end)}`:"Waiting for the first successful delivery"}</span><span><ShieldCheck size={13}/> Completeness not guaranteed</span></div>
        {(c.channels.length>0||c.branches.length>0)&&<div style={tags}>{c.channels.map(value=><span key={`channel-${value}`}>{title(value)}</span>)}{c.branches.map(value=><span key={`branch-${value}`}>Branch {value}</span>)}</div>}
      </article>;
    })}</div>}
  </section>;
}

const card:CSSProperties={background:"var(--surface)",border:"1px solid var(--border)",borderRadius:12,padding:16,boxShadow:"var(--shadow)"};
const sourceCard:CSSProperties={border:"1px solid var(--border)",borderRadius:10,padding:14,display:"grid",gap:12,background:"var(--surface)"};
const heading:CSSProperties={display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12};
const h2:CSSProperties={display:"flex",alignItems:"center",gap:8,fontSize:15,margin:"0 0 4px",color:"var(--text)"};
const muted:CSSProperties={fontSize:12,color:"var(--muted)",margin:0};
const badge:CSSProperties={fontSize:11,fontWeight:700,color:"var(--muted)",background:"var(--surface2)",padding:"5px 8px",borderRadius:99};
const healthBadge:CSSProperties={display:"flex",alignItems:"center",gap:5,fontSize:11,fontWeight:700,padding:"5px 8px",borderRadius:99,whiteSpace:"nowrap"};
const metrics:CSSProperties={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8};
const metricLabel:CSSProperties={display:"block",fontSize:10,textTransform:"uppercase",letterSpacing:'.04em',color:"var(--muted)",marginBottom:3};
const foot:CSSProperties={display:"flex",flexWrap:"wrap",justifyContent:"space-between",gap:8,fontSize:11,color:"var(--muted)"};
const tags:CSSProperties={display:"flex",flexWrap:"wrap",gap:6,fontSize:10,color:"var(--muted)"};
const empty:CSSProperties={display:"flex",alignItems:"center",gap:9,padding:"18px 4px",fontSize:13,color:"var(--muted)"};
const warning:CSSProperties={...empty,color:"var(--accent)",background:"color-mix(in srgb, var(--accent) 9%, var(--surface))",padding:12,borderRadius:8};

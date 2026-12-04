"use client";
import { useEffect, useState } from "react";
import { FILMS, MIN_COMMON, Ballot, Comparison, verdict } from "./quiz";
const PATH="/cinematicfriendshipquiz/wesanderson";
const API="/api"+PATH;
const KEY="cfq-private-browser-key-v1";
type Result={host:Ballot;friend:Ballot;comparison:Comparison};
type Item={role:"host"|"friend";code:string;closed?:boolean;host:Ballot;results:Result[]};
const film=(id:string)=>FILMS.find(f=>f[0]===id);
const points=(n:number|null)=>n===null?"Not scored":(n>0?"+":"")+n.toFixed(n%1===0?0:1);
function newKey(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("")}
async function call(key:string,body:Record<string,unknown>){
  const r=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify(body),cache:"no-store"});
  const j=await r.json();if(!r.ok)throw new Error(j.error||"Something went wrong.");return j;
}
function Crest(){return <svg className="crest" viewBox="0 0 360 90" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 45H124M236 45H355M17 39H114M246 39H343M17 51H114M246 51H343"/><circle cx="180" cy="45" r="37"/><circle cx="180" cy="45" r="32"/><rect x="165" y="22" width="30" height="46" rx="1"/><path d="M172 22V68M188 22V68M165 32H172M165 45H172M165 58H172M188 32H195M188 45H195M188 58H195"/></g><path fill="currentColor" d="M180 51C160 39 176 30 180 39C184 30 200 39 180 51Z"/><g fill="currentColor"><circle cx="12" cy="45" r="3"/><circle cx="348" cy="45" r="3"/><path d="M130 45l5 -5 5 5 -5 5zM220 45l5 -5 5 5 -5 5z"/></g></svg>}
function Chapter({number,title}:{number:string;title:string}){return <div className="chapter"><span>{number}</span><b>{title}</b></div>}
function Match({data}:{data:Result}){
  const {host,friend,comparison:c}=data;
  const rank=(b:Ballot,id:string)=>b.ranking.indexOf(id)+1;
  const difference=[...c.rows].sort((a,b)=>Math.abs(b.a-b.b)-Math.abs(a.a-a.b))[0];
  const disagreement=difference&&Math.abs(difference.a-difference.b)>0?film(difference.id)?.[1]:null;
  const finding=c.affinity===null?"The Department regrets that the available evidence is insufficient. Further joint cinematic attendance is recommended.":c.affinity===100?"The Department finds this degree of agreement both extraordinary and mildly suspicious. The friendship may proceed without supervision.":c.affinity>50?"Following a thorough examination of the submitted materials, the Department finds that the friendship may proceed without significant intervention.":c.affinity===50?"The Department has reached an unusually diplomatic conclusion. Neither party shall be awarded nor deprived of any friendship points.":"The Department has identified a number of discrepancies that cannot, in good conscience, be overlooked. Further discussion is advised; the friendship itself remains entirely your business.";
  return <section className={"match "+(c.affinity===null?"inconclusive":c.affinity>50?"favorable":c.affinity<50?"unfavorable":"inconclusive")}>
    <Chapter number="CHAPTER V" title="The Findings"/><div className="overline">OFFICIAL CERTIFICATE OF FRIENDSHIP</div><Crest/>
    <div className={"score "+((c.points??0)>0?"positive":(c.points??0)<0?"negative":"")}>{points(c.points)}{c.points!==null&&<small> friendship points</small>}</div>
    <h2>{verdict(c.affinity)}</h2><p className="finding">{finding}</p>
    <p>{host.name} &amp; {friend.name} · {c.affinity===null?"Not enough films in common":c.affinity+"% cinematic affinity"}</p>
    {c.affinity!==null&&<div className="meter" aria-label={c.affinity+" percent affinity"}><span style={{left:c.affinity+"%"}}/></div>}
    <p className="muted">{c.common} films in common · {c.agreed} of {c.pairs} film pairs ranked in the same order. {c.common<MIN_COMMON?"At least four shared films are required.":"Rankings below are the original submitted positions."}</p>
    {disagreement&&<div className="matter"><div className="overline">A PARTICULAR MATTER OF NOTE</div><p>Your respective opinions of <em>{disagreement}</em> warrant further conversation, preferably over coffee at a mutually agreeable establishment.</p></div>}
    <div className="stamp" aria-label="Department verdict">{c.affinity===null?"INCONCLUSIVE":c.affinity>50?"APPROVED":c.affinity<50?"UNDER REVIEW":"NO ACTION"}</div>
    <div className="comparison"><div className="comparehead"><span>{host.name}</span><span>Film</span><span>{friend.name}</span></div>
    {FILMS.filter(f=>host.ranking.includes(f[0])||friend.ranking.includes(f[0])).sort((a,b)=>(rank(host,a[0])||99)-(rank(host,b[0])||99)).map(f=>{
      const a=rank(host,f[0]),b=rank(friend,f[0]);return <div className="comparerow" key={f[0]}><b>{a||"—"}</b><span>{f[1]}<small>{!a||!b?"Not seen by both":a===b?"Same ranking":""}</small></span><b>{b||"—"}</b></div>
    })}</div>
  </section>
}
export default function WesAnderson(){
  const [key,setKey]=useState("");
  const [invite,setInvite]=useState("");
  const [host,setHost]=useState("");
  const [name,setName]=useState("");
  const [ranking,setRanking]=useState<string[]>([]);
  const [skipped,setSkipped]=useState<string[]>([]);
  const [items,setItems]=useState<Item[]>([]);
  const [view,setView]=useState<"home"|"rank"|"dashboard"|"created"|"result">("home");
  const [created,setCreated]=useState("");
  const [match,setMatch]=useState<Result|null>(null);
  const [busy,setBusy]=useState(false);
  const [management,setManagement]=useState<{code:string;action:"delete"|"remove"}|null>(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [origin,setOrigin]=useState("");
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const u=new URL(window.location.href);
        setOrigin(u.origin);
        let k=localStorage.getItem(KEY)||"";
        const recovery=new URLSearchParams(u.hash.slice(1)).get("restore");
        if(recovery&&/^[a-f0-9]{64}$/.test(recovery)){
          if(!k||k===recovery||window.confirm("Restore this private quiz dashboard? Your current browser key will be replaced."))k=recovery;
          u.hash="";history.replaceState(null,"",u.pathname+u.search);
        }
        if(!/^[a-f0-9]{64}$/.test(k))k=newKey();
        localStorage.setItem(KEY,k);setKey(k);
        setName(localStorage.getItem("cfq-name")||"");
        const code=u.searchParams.get("join");
        if(code){
          setInvite(code);setView("rank");
          const res=await fetch(API+"?code="+encodeURIComponent(code),{cache:"no-store"});
          const j=await res.json();
          if(!res.ok)throw new Error(j.error||"Invitation not found.");
          if(active)setHost(j.hostName);
        }else if(recovery)setView("dashboard");
        try{const j=await call(k,{action:"dashboard"});if(active)setItems(j.items||[])}catch(e){if(active&&recovery)setError((e as Error).message)}
      }catch(e){if(active)setError((e as Error).message)}finally{if(active)setLoaded(true)}
    })();return()=>{active=false}
  },[]);
  function reset(){
    setInvite("");setHost("");setRanking([]);setSkipped([]);setMatch(null);setError("");setNotice("");
    history.replaceState(null,"",PATH);setView("rank");
  }
  async function dashboard(){
    setView("dashboard");setError("");setNotice("");setBusy(true);
    try{const j=await call(key,{action:"dashboard"});setItems(j.items||[])}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  useEffect(()=>{if(view!=="dashboard"||!key||!loaded)return;let active=true;
    const refresh=()=>{call(key,{action:"dashboard"}).then(j=>{if(active)setItems(j.items||[])}).catch(()=>{})};
    refresh();const t=window.setInterval(refresh,15000);return()=>{active=false;clearInterval(t)}
  },[view,key,loaded]);
  function move(i:number,d:number){setRanking(prev=>{const a=[...prev];if(i+d<0||i+d>=a.length)return a;[a[i],a[i+d]]=[a[i+d],a[i]];return a})}
  function drop(id:string,target:string){setRanking(prev=>{const a=prev.filter(x=>x!==id);const i=a.indexOf(target);if(i<0||id===target)return prev;a.splice(i,0,id);return a})}
  const pending=FILMS.filter(f=>!ranking.includes(f[0])&&!skipped.includes(f[0]));
  const ready=loaded&&!!key&&name.trim().length>0&&ranking.length>=MIN_COMMON&&pending.length===0&&(!invite||!!host);
  async function submit(){
    if(!ready||busy)return;setBusy(true);setError("");setNotice("");
    try{
      localStorage.setItem("cfq-name",name.trim());
      const j=await call(key,{action:invite?"respond":"create",code:invite,name,ranking});
      if(invite){setMatch(j.result);setView("result")}else{setCreated(j.code);setView("created")}
      call(key,{action:"dashboard"}).then(j=>setItems(j.items||[])).catch(()=>{});
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  async function manageDossier(code:string,action:"close"|"reopen"|"delete"|"remove"){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{
      await call(key,{action,code});
      setManagement(null);
      setItems(prev=>action==="delete"||action==="remove"?prev.filter(i=>i.code!==code):prev.map(i=>i.code===code?{...i,closed:action==="close"}:i));
      setNotice(action==="delete"?"The examination has been permanently erased.":action==="remove"?"The dossier has been removed from your private archive.":action==="close"?"The examination is closed. Existing findings remain intact.":"The examination has reopened. The original invitation is valid again.");
      const j=await call(key,{action:"dashboard"});setItems(j.items||[]);
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  async function reuseRanking(code:string){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{
      const j=await call(key,{action:"reuse",code});
      setCreated(j.code);setInvite("");setHost("");setView("created");
      history.replaceState(null,"",PATH);
      call(key,{action:"dashboard"}).then(j=>setItems(j.items||[])).catch(()=>{});
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  const link=(code:string)=>origin+PATH+"?join="+code;
  async function copy(value:string,label:string){try{await navigator.clipboard.writeText(value);setNotice(label)}catch{setNotice("Select and copy the link manually.")}}
  async function share(code:string){
    const url=link(code);
    try{if(navigator.share)await navigator.share({title:"The Wes Anderson Friendship Examination",text:"Your participation has been requested in a formal examination of our friendship. Your opinions regarding twelve motion pictures directed by Wes Anderson will be required. I trust you will exercise sound judgment.",url});else await copy(url,"Invitation copied.")}
    catch(e){if((e as Error).name!=="AbortError")await copy(url,"Invitation copied.")}
  }
  return <main className={"cfq scene-"+view}>
    <div className="sheet">
      <header><button className="wordmark" onClick={()=>{history.replaceState(null,"",PATH);setInvite("");setHost("");setView("home");setError("");setNotice("")}}>THE DEPARTMENT OF<br/>CINEMATIC RELATIONS</button><button className="subtle archive-nav" disabled={!loaded||!key} onClick={dashboard}>The Archive {items.length>0&&"("+items.length+")"}</button></header>
      <div className="edition"><span>VOLUME I</span><span>THE DIRECTORS SERIES</span><span>EST. 2026</span></div>
      {error&&<div role="alert" className="alert">{error}</div>}
      {notice&&<p role="status" className="notice">{notice}</p>}
      {view==="home"&&<section className="hero titlecard"><Chapter number="PROLOGUE" title="A Matter of Friendship"/><Crest/><div className="overline">A STUDY IN HUMAN COMPATIBILITY</div><h1>The Wes Anderson<br/>Friendship Examination</h1><div className="rule"/><p className="intro">An entirely unnecessary but potentially consequential assessment of the cinematic compatibility between two individuals who, until now, have presumably considered themselves friends.</p><p className="premise">Twelve motion pictures. Two independent rankings. One rather official verdict.</p><button className="primary" disabled={!loaded||!key} onClick={reset}>Commence the Examination <span>→</span></button><button className="subtle" onClick={dashboard} disabled={!loaded||!key}>Enter the Archive</button><div className="smallprint">ESTIMATED DURATION: FOUR TO SEVEN MINUTES<br/>EMOTIONAL CONSEQUENCES: INDETERMINATE<br/><br/>No account. No right answers. Possibly some wrong friendships.</div></section>}
      {view==="rank"&&<section>
        <div className="stage-heading"><Chapter number={invite?"CHAPTER IV":"CHAPTER I"} title={invite?"The Other Party":"Identification of the Individual"}/><h1>{invite?"You have been formally invited.":"First, a matter of identity."}</h1><p>{invite?(host?"A party known to us as "+host+" has requested your participation in an examination of your friendship. We trust you will proceed with honesty and reasonable composure.":"The Department is retrieving your invitation. Kindly remain composed."):"Before the Department can undertake its investigation, it must establish the identity of the individual in question."}</p></div>
        <label className="name">Please state your first name or a suitably recognizable alias.<input maxLength={40} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label><div className="stage-heading"><Chapter number="CHAPTER II" title="An Exercise in Subjective Judgment"/><h2>Kindly arrange the motion pictures.</h2><p>Select your favorite first, then the next, until all films you have seen are ranked. Rearrange them at your discretion. If a film remains unseen, kindly say so. We are not barbarians.</p></div>
        <div className="sectionlabel"><b>THE OFFICIAL RANKING LEDGER</b><span>{ranking.length} ranked · {skipped.length} unseen</span></div>
        {ranking.length===0&&<div className="empty">The first position awaits a worthy motion picture.</div>}
        {ranking.map((id,i)=><div className="rankrow" draggable onDragStart={e=>e.dataTransfer.setData("text/plain",id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();drop(e.dataTransfer.getData("text/plain"),id)}} key={id}><span className="number">{String(i+1).padStart(2,"0")}</span><div className="film"><b>{film(id)?.[1]}</b><small>{film(id)?.[2]}</small></div><div className="controls"><button aria-label={"Move "+film(id)?.[1]+" up"} disabled={i===0} onClick={()=>move(i,-1)}>↑</button><button aria-label={"Move "+film(id)?.[1]+" down"} disabled={i===ranking.length-1} onClick={()=>move(i,1)}>↓</button><button aria-label={"Unrank "+film(id)?.[1]} onClick={()=>setRanking(a=>a.filter(x=>x!==id))}>×</button></div></div>)}
        {pending.length>0&&<><div className="sectionlabel"><b>FILMS YET TO BE CONSIDERED</b><span>{pending.length} remaining</span></div>{pending.map(f=><div className="filmrow" key={f[0]}><button className="choose" onClick={()=>setRanking(a=>[...a,f[0]])}><b>{f[1]}</b><small>{f[2]}</small></button><button className="skip" onClick={()=>setSkipped(a=>[...a,f[0]])}>Not Yet Seen</button></div>)}</>}
        {skipped.length>0&&<><div className="sectionlabel"><b>UNVIEWED MOTION PICTURES</b></div><div className="skipped">{skipped.map(id=><button key={id} onClick={()=>setSkipped(a=>a.filter(x=>x!==id))}>{film(id)?.[1]} ↶</button>)}</div></>}
        <p className="muted">A minimum of four films must be ranked. All twelve must be accounted for. Upon submission, your ballot shall be sealed and may not be amended.</p>
        <button className="primary" disabled={!ready||busy} onClick={submit}>{busy?"Sealing the Ballot…":invite?"Issue the Findings":"Seal My Ballot"} <span>→</span></button>
      </section>}
      {view==="created"&&<section className="hero"><Chapter number="CHAPTER III" title="The Summoning of an Acquaintance"/><Crest/><h1>Your ballot has been sealed.</h1><p>The Department is now prepared to contact one or more associates of your choosing. Your ranking shall remain undisclosed until each invited party has completed the examination.</p><p className="premise">The same invitation may be dispatched to several people. Each response shall be recorded independently, which seems only fair.</p><input className="link" readOnly value={link(created)} onFocus={e=>e.target.select()}/><button className="primary" onClick={()=>share(created)}>Dispatch Invitation <span>↗</span></button><button className="subtle" onClick={()=>copy(link(created),"Invitation copied.")}>Copy Official Link</button><button className="subtle" onClick={dashboard}>Proceed to the Archive</button></section>}
      {view==="result"&&match&&<><Match data={match}/><section className="archive epilogue"><Chapter number="EPILOGUE" title="The Continuation of Social Relations"/><h2>Now conduct your own examination.</h2><p>Your ranking has already been recorded and may now be used to invite others, sparing you the indignity of repeating yourself.</p><button className="primary" disabled={busy} onClick={()=>reuseRanking(invite)}>{busy?"Preparing the Dispatch…":"Create My Invitation"} <span>→</span></button><button className="subtle" disabled={busy} onClick={reset}>Commence a New Examination Instead</button><button className="subtle" disabled={busy} onClick={dashboard}>Visit the Archive</button></section></>}
      {view==="dashboard"&&<section><div className="stage-heading"><Chapter number="APPENDIX" title="The Permanent Record"/><Crest/><h1>The Archive of Interpersonal Affairs</h1><p>A private collection of invitations, completed examinations, and their occasionally regrettable findings.</p></div><div className="actions"><button className="primary" onClick={reset}>New Examination +</button><button className="subtle" disabled={busy} onClick={dashboard}>{busy?"Consulting the Records…":"Update the Record"}</button></div>
        {items.length===0&&!busy&&<div className="empty">No dossiers have yet been filed. Your friendships remain, for the time being, unexamined.</div>}
        {[...items].sort((a,b)=>b.host.date.localeCompare(a.host.date)).map(item=><article key={item.role+item.code} className="archive"><div className="overline">{item.role==="host"?"YOUR CHALLENGE":"FRIEND'S CHALLENGE"} · {new Date(item.host.date).toLocaleDateString()}</div><h2>{item.role==="host"?item.host.name+"'s Wes Anderson quiz":item.host.name+"'s invitation"}</h2><p>{item.results.length} {item.results.length===1?"comparison":"comparisons"}</p>{item.role==="host"&&<div className={"dossier-status "+(item.closed?"is-closed":"is-open")}>{item.closed?"CLOSED TO FURTHER SUBMISSIONS":"ACCEPTING SUBMISSIONS"}</div>}
          {item.role==="host"&&<><div className="actions"><button className="subtle" disabled={busy||item.closed} onClick={()=>share(item.code)}>Dispatch Again ↗</button><button className="subtle" disabled={busy||item.closed} onClick={()=>copy(link(item.code),"Invitation copied.")}>Copy Official Link</button></div><details><summary>Inspect My Sealed Ballot</summary><ol>{item.host.ranking.map(id=><li key={id}>{film(id)?.[1]}</li>)}</ol></details></>}
          {item.role==="friend"&&<button className="subtle" disabled={busy} onClick={()=>reuseRanking(item.code)}>Create My Invitation From These Answers ↗</button>}
          {item.results.map((r,i)=><details key={i}><summary>{item.role==="host"?r.friend.name:r.host.name} · {r.comparison.affinity===null?"Not scored":r.comparison.affinity+"% affinity"} <b className={(r.comparison.points??0)>0?"positive":(r.comparison.points??0)<0?"negative":""}>{points(r.comparison.points)}</b></summary><Match data={r}/></details>)}
          {!item.results.length&&<p className="muted">{item.closed?"No findings were recorded before closure.":"Awaiting additional findings."}</p>}
          <details className="manage-dossier"><summary>Manage Dossier</summary>
            {item.role==="host"?<><p>{item.closed?"Reopening permits further submissions via the original invitation.":"Closure prevents further submissions but preserves the findings already recorded."}</p><div className="actions"><button className="subtle" disabled={busy} onClick={()=>manageDossier(item.code,item.closed?"reopen":"close")}>{item.closed?"Reopen Examination":"Close Examination"}</button><button className="subtle erase" disabled={busy} onClick={()=>setManagement({code:item.code,action:"delete"})}>Delete Examination</button></div></>:<><p>Remove this dossier from your own archive. The initiator's records and submitted findings will remain intact.</p><button className="subtle erase" disabled={busy} onClick={()=>setManagement({code:item.code,action:"remove"})}>Remove From My Archive</button></>}
            {management?.code===item.code&&<section className="erasure-confirm" aria-label="Confirm removal"><h2>{management.action==="delete"?"A Matter of Permanent Erasure":"A Matter of Personal Filing"}</h2><p>{management.action==="delete"?"The Department wishes to remind you that the destruction of these records is irreversible. The invitation and all associated comparisons will be deleted for everyone. Whether the friendship itself is salvageable remains outside our jurisdiction.":"This dossier will disappear from your archive only. Your submitted ranking and the initiator's findings will remain on record."}</p><div className="actions"><button className="subtle" disabled={busy} onClick={()=>setManagement(null)}>Cancel</button><button className="subtle erase-confirm" disabled={busy} onClick={()=>manageDossier(item.code,management.action)}>{busy?"Processing…":management.action==="delete"?"Confirm Permanent Erasure":"Confirm Removal"}</button></div></section>}
          </details>
        </article>)}
        <div className="recovery"><h2>Confidential: The Custody of Records</h2><p>No login means this browser holds your private access key. Save the private recovery link somewhere safe to restore your quizzes on another device or after clearing browser data. Anyone with it can see your quiz history. Do not share it with friends.</p><button className="subtle" onClick={()=>copy(origin+PATH+"#restore="+key,"Private recovery link copied. Keep it safe.")}>Copy private recovery link</button><details><summary>Show private recovery link</summary><input className="link" readOnly value={origin+PATH+"#restore="+key} onFocus={e=>e.target.select()}/></details></div>
      </section>}
      <footer><details><summary>Appendix: On the Calculation of Friendship</summary><p>For every pair of films you have both seen, we check whether you put them in the same relative order. Affinity is the percentage of agreed pairs. An affinity of 50% is neutral; points equal affinity minus 50, from −50 to +50. Fewer than four shared films means no score. This is a joke about movie taste, not a measure of actual friendship.</p></details><p>DEPARTMENT OF CINEMATIC RELATIONS · THE PROJECTS PROJECT · UNOFFICIAL FAN EXPERIMENT</p></footer>
    </div>
    <style jsx global>{`
      .cfq{--ink:#553b32;--wine:#793d3c;--cream:#fff5df;--paper:#f5e6c6;--rule:#a48263;--rose:#d6a19a;--gold:#d6ac57;--blue:#a8bec9;--green:#b9c8a8;min-height:100vh;background:#d5ad68;color:var(--ink);padding:28px 16px 54px;font:16px/1.6 Georgia,'Times New Roman',serif;box-sizing:border-box}
      .cfq.scene-rank{background:#a9bec7}.cfq.scene-created{background:#d3a09b}.cfq.scene-dashboard{background:#a9b69b}.cfq.scene-result{background:#d3b87f}
      .cfq *{box-sizing:border-box}.cfq .sheet{position:relative;max-width:820px;margin:auto;background:var(--cream);padding:clamp(20px,5vw,55px);border:2px solid var(--wine);outline:1px solid var(--wine);outline-offset:-9px;box-shadow:0 7px 0 #533b3226}
      .cfq header{position:relative;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;text-align:center;padding:10px 0 17px;border-bottom:3px double var(--wine)}
      .cfq header:before{content:'◆';color:var(--wine);font-size:13px;justify-self:start}.cfq .wordmark{grid-column:2;background:none;border:none;font:800 11px/1.5 'Trebuchet MS',Arial,sans-serif;letter-spacing:2.5px;text-align:center;color:var(--wine);padding:0}
      .cfq .archive-nav{grid-column:3;justify-self:end;margin:0;font-size:10px;white-space:normal}
      .cfq .edition{display:grid;grid-template-columns:1fr 2fr 1fr;text-align:center;padding:8px 0;border-bottom:1px solid var(--rule);font:700 9px/1.4 'Trebuchet MS',Arial,sans-serif;letter-spacing:1.8px;margin-bottom:32px}
      .cfq .edition span:first-child{text-align:left}.cfq .edition span:last-child{text-align:right}
      .cfq button{font:inherit;color:inherit;cursor:pointer;transition:background-color .16s,transform .16s}.cfq button:disabled{opacity:.45;cursor:not-allowed}.cfq button:focus-visible,.cfq input:focus-visible,.cfq summary:focus-visible{outline:3px solid #547783;outline-offset:3px}
      .cfq h1{font-size:clamp(35px,7vw,62px);line-height:1.04;letter-spacing:-1.6px;color:var(--wine);font-weight:normal;margin:16px auto 21px;max-width:690px;text-wrap:balance}.cfq h2{font-size:clamp(23px,4vw,33px);line-height:1.14;font-weight:normal;color:var(--wine);margin:15px 0;text-wrap:balance}
      .cfq p{font-size:16px;margin:12px auto 20px;max-width:590px}.cfq .hero,.cfq .stage-heading,.cfq .epilogue{text-align:center}.cfq .hero{padding:8px 0 30px}.cfq .titlecard{padding:6px 0 35px}.cfq .intro{font-style:italic;font-size:clamp(17px,2.9vw,21px);max-width:500px;line-height:1.65}.cfq .premise{font-size:14px;max-width:480px}
      .cfq .crest{display:block;width:min(100%,330px);height:auto;color:var(--wine);margin:24px auto 17px}.cfq .rule{width:70%;height:3px;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);margin:24px auto}
      .cfq .chapter{margin:12px auto 24px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:5px;color:var(--wine)}.cfq .chapter span{font:700 10px/1.3 'Trebuchet MS',Arial,sans-serif;letter-spacing:2.8px;display:flex;gap:10px;align-items:center}.cfq .chapter span:before,.cfq .chapter span:after{content:'';width:25px;height:1px;background:var(--rule)}.cfq .chapter b{font:italic 16px/1.4 Georgia,serif;font-weight:normal}
      .cfq .overline,.cfq .sectionlabel{font:700 10px/1.5 'Trebuchet MS',Arial,sans-serif;letter-spacing:1.8px;color:var(--wine);text-align:center}
      .cfq .primary{display:block;width:100%;max-width:430px;margin:16px auto;padding:14px 18px;min-height:48px;background:var(--wine);border:1px solid var(--wine);outline:1px solid #f1d7ac;outline-offset:-5px;color:var(--cream);font:700 13px/1.5 'Trebuchet MS',Arial,sans-serif;letter-spacing:.65px;text-align:center;position:relative}.cfq .primary span{position:absolute;right:13px;top:50%;transform:translateY(-50%)}.cfq .primary:not(:disabled):hover{background:#5c2a2c;transform:translateY(-1px)}
      .cfq .subtle{border:1px solid var(--rule);background:transparent;color:var(--wine);padding:9px 13px;min-height:36px;font:700 11px/1.4 'Trebuchet MS',Arial,sans-serif;letter-spacing:.5px;margin:5px}.cfq .subtle:not(:disabled):hover{background:#e9d3ac}
      .cfq .smallprint,.cfq .muted,.cfq small{font:12px/1.6 'Trebuchet MS',Arial,sans-serif;color:#715b4d}.cfq .smallprint{margin-top:32px;font-size:10px;letter-spacing:1px;line-height:1.8}.cfq .muted{text-align:center}
      .cfq .name{display:block;text-align:center;max-width:490px;margin:28px auto 34px;font:700 12px/1.5 'Trebuchet MS',Arial,sans-serif;letter-spacing:.4px;color:var(--wine)}.cfq input{display:block;width:100%;background:#fffaf0;border:1px solid var(--rule);padding:12px;color:var(--ink);font:16px Georgia,serif;margin:9px auto 0;border-radius:0;text-align:center}.cfq .link{font:12px/1.5 monospace;text-align:left;max-width:540px}
      .cfq .sectionlabel{display:flex;flex-direction:column;align-items:center;gap:4px;border-top:3px double var(--rule);padding:15px 0 5px;margin:27px 0 8px}.cfq .sectionlabel span{letter-spacing:.5px;font-weight:400}
      .cfq .filmrow,.cfq .rankrow{position:relative;display:grid;grid-template-columns:76px minmax(0,1fr) 76px;align-items:center;gap:8px;border:1px solid #bda78a;margin:6px 0;min-height:66px;padding:8px;background:#f6e7c8}.cfq .filmrow:nth-of-type(even){background:#f0e0c1}.cfq .filmrow:before{content:'◇';justify-self:center;color:#a77c5b;font-size:19px}.cfq .rankrow{grid-template-columns:90px minmax(0,1fr) 90px;background:#e6d8b4;cursor:grab}.cfq .rankrow:active{cursor:grabbing}.cfq .number{text-align:center;font:700 23px Georgia,serif;color:var(--wine);font-variant-numeric:tabular-nums}.cfq .film,.cfq .choose{text-align:center;min-width:0}.cfq .film b,.cfq .choose b{font-size:16px;font-weight:normal;line-height:1.25;display:block}.cfq small{display:block}.cfq .choose{border:none;background:none;padding:6px 2px}.cfq .choose:not(:disabled):hover{text-decoration:underline;text-underline-offset:3px}.cfq .controls{display:flex;gap:3px;justify-content:center}.cfq .controls button,.cfq .skip{border:1px solid #b39a78;background:#fff4dc;padding:6px 4px;font:700 10px/1.4 'Trebuchet MS',Arial,sans-serif;min-height:34px}.cfq .controls button{min-width:26px;font-size:15px}.cfq .skip{color:var(--wine)}.cfq .skipped{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}.cfq .skipped button{background:#f2dfc0;border:1px solid var(--rule);padding:7px;font:12px Georgia,serif}
      .cfq .empty{border:1px dashed var(--rule);padding:23px;text-align:center;font-style:italic;color:#715b4d;margin:10px 0}.cfq .alert,.cfq .notice{padding:12px;border:1px solid var(--rule);background:#f1d5c9;font:13px/1.5 'Trebuchet MS',Arial,sans-serif;margin:12px 0;text-align:center}.cfq .notice{background:#e3e8d4}.cfq .actions{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}.cfq .actions .primary{width:auto;min-width:170px;margin:5px}
      .cfq .archive,.cfq .recovery{border:1px solid var(--rule);border-top:5px double var(--rule);padding:22px clamp(12px,3vw,26px);margin:24px 0;background:#f4e6c9}.cfq .archive>.overline,.cfq .archive>h2,.cfq .archive>p,.cfq .recovery{text-align:center}.cfq .archive details{background:#fff5df;padding:10px;border:1px solid #c8b08b}.cfq details{margin:12px 0}.cfq summary{cursor:pointer;font:700 12px/1.6 'Trebuchet MS',Arial,sans-serif}.cfq summary b{float:right}
      .cfq .match{--certificate:#e6e4cc;background:var(--certificate);border:4px double #7f886e;padding:clamp(15px,4vw,32px);margin:15px 0;text-align:center}.cfq .match.favorable{--certificate:#e1e8d2}.cfq .match.unfavorable{--certificate:#f0d9cf;border-color:#a16d64}.cfq .match.inconclusive{--certificate:#eee1bb;border-color:#a28c58}.cfq .match .crest{width:min(100%,230px);margin:15px auto}.cfq .score{font:700 clamp(48px,12vw,84px)/1 Georgia,serif;margin:16px 0;font-variant-numeric:tabular-nums}.cfq .score small{display:block;font:700 11px/1.5 'Trebuchet MS',Arial,sans-serif;letter-spacing:2px;text-transform:uppercase;margin-top:10px}.cfq .positive{color:#405e43}.cfq .negative{color:#943f3a}.cfq .finding{font-style:italic;max-width:480px}.cfq .matter{border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);padding:17px 6px;margin:20px auto}.cfq .matter p{margin:8px auto;font-size:15px}.cfq .stamp{display:inline-block;transform:rotate(-7deg);color:#52694a;border:4px double currentColor;padding:8px 20px;letter-spacing:3px;font:700 18px Georgia,serif;margin:15px auto 22px}.cfq .unfavorable .stamp{color:#943f3a}.cfq .inconclusive .stamp{color:#8b743c}.cfq .meter{height:10px;background:linear-gradient(90deg,#ba7369 0%,#ddc486 50%,#7c9b78 100%);position:relative;margin:22px 5px;border:1px solid #8a775d}.cfq .meter span{position:absolute;top:-5px;height:18px;width:3px;background:var(--ink);transform:translateX(-50%)}.cfq .comparison{border-top:3px double var(--rule);margin-top:20px}.cfq .comparehead,.cfq .comparerow{display:grid;grid-template-columns:minmax(40px,1fr) minmax(0,3fr) minmax(40px,1fr);align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid #bcae91;font-size:14px;overflow-wrap:anywhere}.cfq .comparehead{font:700 10px/1.5 'Trebuchet MS',Arial,sans-serif;text-transform:uppercase;letter-spacing:1px}
      .cfq footer{border-top:3px double var(--wine);margin-top:36px;padding-top:13px;text-align:center}.cfq footer p{font:10px/1.7 'Trebuchet MS',Arial,sans-serif;letter-spacing:.65px;color:#715b4d}
      .cfq .sheet>section{animation:cfq-reveal .24s ease-out}@keyframes cfq-reveal{from{opacity:.4;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.cfq *{animation:none!important;transition:none!important}}
      @media(max-width:480px){.cfq{padding:10px 8px 30px}.cfq .sheet{padding:20px 14px;outline-offset:-6px}.cfq header{grid-template-columns:1fr;gap:5px}.cfq header:before{display:none}.cfq .wordmark,.cfq .archive-nav{grid-column:1;justify-self:center}.cfq .edition{font-size:8px;letter-spacing:.5px;margin-bottom:22px}.cfq .filmrow{grid-template-columns:57px minmax(0,1fr) 57px;gap:5px;padding:6px}.cfq .rankrow{grid-template-columns:69px minmax(0,1fr) 69px;gap:4px;padding:6px}.cfq .controls{gap:2px}.cfq .controls button{min-width:21px;padding:4px 2px}.cfq .film b,.cfq .choose b{font-size:14px}.cfq .skip{font-size:9px}.cfq .primary{padding:14px 26px}.cfq .chapter{margin-bottom:18px}}
      .cfq .dossier-status{display:table;margin:12px auto 18px;padding:6px 12px;border:1px solid currentColor;font:700 10px/1.5 'Trebuchet MS',Arial,sans-serif;letter-spacing:1px;text-align:center;color:#405e43}.cfq .dossier-status.is-closed{color:#793d3c;background:#f0d9cf}.cfq .manage-dossier{border-top:3px double var(--rule)!important;text-align:center}.cfq .manage-dossier>summary{padding:7px;font-weight:700;color:var(--wine);letter-spacing:.6px}.cfq .manage-dossier p{font-size:14px;max-width:460px}.cfq .erase{color:#943f3a;border-color:#943f3a}.cfq .erasure-confirm{border:3px double #943f3a;padding:16px;margin-top:16px;background:#f0d9cf;text-align:center}.cfq .erasure-confirm h2{font-size:24px}.cfq .erase-confirm{background:#793d3c;color:#fff5df;border-color:#793d3c}.cfq .erase-confirm:not(:disabled):hover{background:#5c2a2c}
`}</style>
  </main>
}

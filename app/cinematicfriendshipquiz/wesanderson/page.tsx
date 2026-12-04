"use client";
import { useEffect, useState } from "react";
import { FILMS, MIN_COMMON, Ballot, Comparison, verdict } from "./quiz";
const PATH="/cinematicfriendshipquiz/wesanderson";
const API="/api"+PATH;
const KEY="cfq-private-browser-key-v1";
type Result={host:Ballot;friend:Ballot;comparison:Comparison};
type Item={role:"host"|"friend";code:string;host:Ballot;results:Result[]};
const film=(id:string)=>FILMS.find(f=>f[0]===id);
const points=(n:number|null)=>n===null?"Not scored":(n>0?"+":"")+n.toFixed(n%1===0?0:1);
function newKey(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("")}
async function call(key:string,body:Record<string,unknown>){
  const r=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify(body),cache:"no-store"});
  const j=await r.json();if(!r.ok)throw new Error(j.error||"Something went wrong.");return j;
}
function Match({data}:{data:Result}){
  const {host,friend,comparison:c}=data;
  const rank=(b:Ballot,id:string)=>b.ranking.indexOf(id)+1;
  return <section className="match">
    <div className="overline">OFFICIAL FRIENDSHIP VERDICT</div>
    <div className={"score "+((c.points??0)>0?"positive":(c.points??0)<0?"negative":"")}>{points(c.points)}{c.points!==null&&<small> friendship points</small>}</div>
    <h2>{verdict(c.affinity)}</h2>
    <p>{host.name} &amp; {friend.name} · {c.affinity===null?"Not enough films in common":c.affinity+"% cinematic affinity"}</p>
    {c.affinity!==null&&<div className="meter" aria-label={c.affinity+" percent affinity"}><span style={{left:c.affinity+"%"}}/></div>}
    <p className="muted">{c.common} films in common · {c.agreed} of {c.pairs} film pairs ranked in the same order. {c.common<MIN_COMMON?"At least four shared films are required.":"Rankings below are the original submitted positions."}</p>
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
    try{if(navigator.share)await navigator.share({title:"The Wes Anderson Friendship Quiz",text:"Rank Wes Anderson’s films. Our friendship depends on it.",url});else await copy(url,"Invitation copied.")}
    catch(e){if((e as Error).name!=="AbortError")await copy(url,"Invitation copied.")}
  }
  return <main className="cfq">
    <div className="sheet">
      <header><button className="wordmark" onClick={()=>{history.replaceState(null,"",PATH);setInvite("");setHost("");setView("home");setError("");setNotice("")}}>CINEMATIC<br/>FRIENDSHIP QUIZ</button><button className="subtle" disabled={!loaded||!key} onClick={dashboard}>My quizzes {items.length>0&&"("+items.length+")"}</button></header>
      <div className="edition"><span>VOL. 01</span><span>THE DIRECTORS SERIES</span><span>EST. 2026</span></div>
      {error&&<div role="alert" className="alert">{error}</div>}
      {notice&&<p role="status" className="notice">{notice}</p>}
      {view==="home"&&<section className="hero"><div className="overline">A VERY SERIOUS EXAMINATION OF FRIENDSHIP</div><div className="decor" aria-hidden="true">✳ &nbsp; ◇ &nbsp; ✳</div><h1>The Wes Anderson<br/>Friendship Quiz</h1><p>Rank his twelve feature films. Invite a friend to do the same. Find out how much your friendship can withstand.</p><button className="primary" disabled={!loaded||!key} onClick={reset}>Start a quiz <span>→</span></button><button className="subtle" onClick={dashboard} disabled={!loaded||!key}>See my quizzes</button><div className="smallprint">No account. No right answers. Possibly some wrong friendships.</div></section>}
      {view==="rank"&&<section>
        <div className="overline">{invite?"A FRIENDSHIP CHALLENGE":"YOUR PRIVATE BALLOT"}</div>
        <h1>{invite?(host?host+" challenges you":"Opening invitation…"):"Rank the films."}</h1>
        <p>Choose your favorite first, then the next, until you have ranked every film you have seen. You can rearrange your choices. Mark unwatched films separately.</p>
        <label className="name">Your first name or nickname<input maxLength={40} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>
        <div className="sectionlabel"><b>YOUR RANKING</b><span>{ranking.length} ranked · {skipped.length} unseen</span></div>
        {ranking.length===0&&<div className="empty">Your favorite film goes here.</div>}
        {ranking.map((id,i)=><div className="rankrow" draggable onDragStart={e=>e.dataTransfer.setData("text/plain",id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();drop(e.dataTransfer.getData("text/plain"),id)}} key={id}><span className="number">{String(i+1).padStart(2,"0")}</span><div className="film"><b>{film(id)?.[1]}</b><small>{film(id)?.[2]}</small></div><div className="controls"><button aria-label={"Move "+film(id)?.[1]+" up"} disabled={i===0} onClick={()=>move(i,-1)}>↑</button><button aria-label={"Move "+film(id)?.[1]+" down"} disabled={i===ranking.length-1} onClick={()=>move(i,1)}>↓</button><button aria-label={"Unrank "+film(id)?.[1]} onClick={()=>setRanking(a=>a.filter(x=>x!==id))}>×</button></div></div>)}
        {pending.length>0&&<><div className="sectionlabel"><b>CHOOSE YOUR NEXT FILM</b><span>{pending.length} remaining</span></div>{pending.map(f=><div className="filmrow" key={f[0]}><button className="choose" onClick={()=>setRanking(a=>[...a,f[0]])}><b>{f[1]}</b><small>{f[2]}</small></button><button className="skip" onClick={()=>setSkipped(a=>[...a,f[0]])}>Not seen</button></div>)}</>}
        {skipped.length>0&&<><div className="sectionlabel"><b>NOT SEEN</b></div><div className="skipped">{skipped.map(id=><button key={id} onClick={()=>setSkipped(a=>a.filter(x=>x!==id))}>{film(id)?.[1]} ↶</button>)}</div></>}
        <p className="muted">Rank at least four films and account for all twelve. Once submitted, your ranking is locked for this challenge.</p>
        <button className="primary" disabled={!ready||busy} onClick={submit}>{busy?"Submitting…":invite?"Reveal our friendship":"Submit & get invitation"} <span>→</span></button>
      </section>}
      {view==="created"&&<section className="hero"><div className="overline">YOUR BALLOT IS SEALED</div><h1>Friendship on the line.</h1><p>Your rankings are private until each friend submits theirs. Send the same link to as many friends as you want.</p><input className="link" readOnly value={link(created)} onFocus={e=>e.target.select()}/><button className="primary" onClick={()=>share(created)}>Share invitation <span>↗</span></button><button className="subtle" onClick={()=>copy(link(created),"Invitation copied.")}>Copy link</button><button className="subtle" onClick={dashboard}>See my quizzes</button></section>}
      {view==="result"&&match&&<><Match data={match}/><section className="archive"><h2>Now challenge your friends.</h2><p>Your ranking is already saved. Create your own invitation using the exact same answers, and share it with as many people as you like.</p><button className="primary" disabled={busy} onClick={()=>reuseRanking(invite)}>{busy?"Creating invitation…":"Create my invitation"} <span>→</span></button><button className="subtle" disabled={busy} onClick={reset}>Start a new ranking instead</button><button className="subtle" disabled={busy} onClick={dashboard}>My quizzes</button></section></>}
      {view==="dashboard"&&<section><div className="overline">THE FRIENDSHIP ARCHIVE</div><h1>My quizzes.</h1><p>Your invitations and the friendships they have tested.</p><div className="actions"><button className="primary" onClick={reset}>New quiz +</button><button className="subtle" disabled={busy} onClick={dashboard}>{busy?"Refreshing…":"Refresh"}</button></div>
        {items.length===0&&!busy&&<div className="empty">No quizzes yet. Your friendships are safe for now.</div>}
        {[...items].sort((a,b)=>b.host.date.localeCompare(a.host.date)).map(item=><article key={item.role+item.code} className="archive"><div className="overline">{item.role==="host"?"YOUR CHALLENGE":"FRIEND'S CHALLENGE"} · {new Date(item.host.date).toLocaleDateString()}</div><h2>{item.role==="host"?item.host.name+"'s Wes Anderson quiz":item.host.name+"'s invitation"}</h2><p>{item.results.length} {item.results.length===1?"comparison":"comparisons"}</p>
          {item.role==="host"&&<><div className="actions"><button className="subtle" onClick={()=>share(item.code)}>Share again ↗</button><button className="subtle" onClick={()=>copy(link(item.code),"Invitation copied.")}>Copy link</button></div><details><summary>My submitted ranking</summary><ol>{item.host.ranking.map(id=><li key={id}>{film(id)?.[1]}</li>)}</ol></details></>}
          {item.role==="friend"&&<button className="subtle" disabled={busy} onClick={()=>reuseRanking(item.code)}>Create my invitation from these answers ↗</button>}
          {item.results.map((r,i)=><details key={i}><summary>{item.role==="host"?r.friend.name:r.host.name} · {r.comparison.affinity===null?"Not scored":r.comparison.affinity+"% affinity"} <b className={(r.comparison.points??0)>0?"positive":(r.comparison.points??0)<0?"negative":""}>{points(r.comparison.points)}</b></summary><Match data={r}/></details>)}
          {!item.results.length&&<p className="muted">Waiting for friends to submit.</p>}
        </article>)}
        <div className="recovery"><h2>Keep your quiz history.</h2><p>No login means this browser holds your private access key. Save the private recovery link somewhere safe to restore your quizzes on another device or after clearing browser data. Anyone with it can see your quiz history. Do not share it with friends.</p><button className="subtle" onClick={()=>copy(origin+PATH+"#restore="+key,"Private recovery link copied. Keep it safe.")}>Copy private recovery link</button><details><summary>Show private recovery link</summary><input className="link" readOnly value={origin+PATH+"#restore="+key} onFocus={e=>e.target.select()}/></details></div>
      </section>}
      <footer><details><summary>How is friendship measured?</summary><p>For every pair of films you have both seen, we check whether you put them in the same relative order. Affinity is the percentage of agreed pairs. An affinity of 50% is neutral; points equal affinity minus 50, from −50 to +50. Fewer than four shared films means no score. This is a joke about movie taste, not a measure of actual friendship.</p></details><p>Feature films only · 1996–2025 · Fan-made experiment · The Projects Project</p></footer>
    </div>
    <style jsx global>{`
      .cfq{min-height:100vh;background:#e8c7aa;color:#3e332c;padding:24px 16px 60px;font-family:Georgia,serif;line-height:1.5}
      .cfq *{box-sizing:border-box}.cfq .sheet{max-width:760px;margin:0 auto;background:#fff4df;border:1px solid #aa7b63;box-shadow:5px 5px 0 #b58b75;padding:clamp(18px,5vw,48px)}
      .cfq header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid #795c4c;padding-bottom:15px}
      .cfq button{cursor:pointer;font:inherit;color:inherit}.cfq button:disabled{opacity:.42;cursor:not-allowed}.cfq .wordmark{background:none;border:0;font:800 12px/1.2 system-ui;letter-spacing:2px;text-align:left;padding:0}
      .cfq .edition{display:flex;justify-content:space-between;gap:5px;font:700 9px system-ui;letter-spacing:1.3px;border-bottom:1px solid #aa7b63;padding:9px 0;margin-bottom:35px}
      .cfq h1{font-size:clamp(32px,6vw,55px);line-height:1.03;letter-spacing:-1.5px;margin:15px 0 18px;color:#5c362a;font-weight:normal}
      .cfq h2{font-weight:normal;font-size:25px;line-height:1.2;margin:10px 0}.cfq p{font-size:16px;margin:12px 0 20px}.cfq .hero{text-align:center;padding:20px 0 40px}.cfq .hero p{max-width:465px;margin:20px auto 28px}.cfq .overline,.cfq .sectionlabel{font:700 10px system-ui;letter-spacing:1.6px;color:#825a43}.cfq .decor{color:#b96a45;font-size:30px;margin:25px 0 15px}
      .cfq .primary{display:block;width:100%;padding:14px 18px;background:#864f3c;color:#fff4df;border:1px solid #65382c;box-shadow:3px 3px 0 #d4ac8b;font:700 14px system-ui;margin:12px 0;text-align:left}.cfq .primary span{float:right}.cfq .hero .primary{max-width:350px;margin:12px auto}
      .cfq .subtle{background:transparent;border:1px solid #aa7b63;padding:8px 12px;font:600 12px system-ui;margin:5px}.cfq .smallprint,.cfq .muted,.cfq small{font:12px/1.5 system-ui;color:#755f51}.cfq .smallprint{margin-top:30px}
      .cfq .name{display:block;font:600 12px system-ui;margin:20px 0}.cfq input{display:block;width:100%;background:#fffaf0;border:1px solid #ad8b73;padding:12px;color:#3e332c;font:15px system-ui;margin-top:8px;border-radius:0}
      .cfq .sectionlabel{display:flex;justify-content:space-between;gap:10px;margin:25px 0 10px}.cfq .sectionlabel span{letter-spacing:0;font-weight:500}
      .cfq .filmrow,.cfq .rankrow{display:flex;gap:12px;align-items:center;background:#f8e5c9;border:1px solid #d3b69a;margin:5px 0;padding:9px 10px}.cfq .rankrow{background:#f0d5b2}.cfq .number{font:700 15px system-ui;color:#98644c;width:26px}.cfq .film,.cfq .choose{flex:1;min-width:0;text-align:left}.cfq .film b,.cfq .choose b{font-size:15px;font-weight:normal;line-height:1.25;display:block}.cfq small{display:block}.cfq .choose{background:none;border:0;padding:4px 0}.cfq .controls{display:flex;gap:3px}.cfq .controls button,.cfq .skip{background:#fff4df;border:1px solid #c3a083;font:600 12px system-ui;padding:8px;min-height:34px}.cfq .controls button{min-width:32px}.cfq .skipped{display:flex;gap:5px;flex-wrap:wrap}.cfq .skipped button{background:#f8e5c9;border:1px solid #c3a083;padding:7px;font-size:12px}
      .cfq .empty{border:1px dashed #b69b85;padding:24px;text-align:center;color:#755f51;margin:10px 0}.cfq .alert,.cfq .notice{padding:12px;border:1px solid #a97b67;background:#f4d8c2;font:13px system-ui;margin:10px 0}.cfq .notice{background:#e2e6cf}.cfq .actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cfq .actions .primary{width:auto;min-width:150px}
      .cfq .archive,.cfq .recovery{border-top:1px solid #bd9c83;padding:22px 0;margin:15px 0}.cfq details{margin:12px 0}.cfq summary{cursor:pointer;font:600 13px/1.6 system-ui}.cfq summary b{float:right}.cfq .match{background:#f9e8cd;border:1px solid #b99a7f;padding:clamp(12px,4vw,25px);margin:15px 0;text-align:center}.cfq .score{font:700 clamp(28px,6vw,48px)/1.1 Georgia;margin:18px 0}.cfq .score small{display:inline;font-size:14px}.cfq .positive{color:#3f694a}.cfq .negative{color:#a74438}.cfq .meter{height:14px;background:linear-gradient(90deg,#bf6d5f 0%,#e4bc90 50%,#6b9a77 100%);position:relative;margin:22px 5px}.cfq .meter span{position:absolute;top:-4px;height:22px;width:3px;background:#3e332c;transform:translateX(-50%)}.cfq .comparison{border-top:1px solid #b99a7f;margin-top:20px}.cfq .comparehead,.cfq .comparerow{display:grid;grid-template-columns:minmax(45px,1fr) minmax(0,3fr) minmax(45px,1fr);align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid #dbc3a6;font-size:13px;overflow-wrap:anywhere}.cfq .comparehead{font:700 11px system-ui}.cfq .link{font-size:12px}.cfq footer{border-top:2px solid #795c4c;margin-top:40px;padding-top:15px}.cfq footer p{font:11px/1.5 system-ui;color:#755f51}
      @media(max-width:420px){.cfq{padding:10px 8px 35px}.cfq .sheet{padding:15px}.cfq .controls{gap:2px}.cfq .controls button{min-width:29px;padding:6px}.cfq .edition{font-size:8px;letter-spacing:.5px}}
    `}</style>
  </main>
}

import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { randomBytes, createHash } from "node:crypto";
import { compare, validRanking, VERSION, Ballot } from "../../../cinematicfriendshipquiz/wesanderson/quiz";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Challenge = Ballot & { code:string; owner:string; version:string };
type Entry = { code:string; role:"host"|"friend" };
const prefix="cinematic-friendship:v1:";
const key=(s:string)=>prefix+s;
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"no-store"}});
const codeOk=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{32}$/.test(s);
const nameOk=(s:unknown):s is string=>typeof s==="string"&&s.trim().length>0&&s.trim().length<=40;
function db(){
  const url=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
  const token=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
  if(!url||!token)throw new Error("Storage unavailable");
  return new Redis({url,token});
}
const publicBallot=(b:Ballot)=>({name:b.name,ranking:b.ranking,date:b.date});
const result=(host:Challenge,friend:Ballot)=>({host:publicBallot(host),friend:publicBallot(friend),comparison:compare(host.ranking,friend.ranking)});
export async function GET(req:NextRequest){
  const code=req.nextUrl.searchParams.get("code");
  if(!codeOk(code))return reply({error:"Invalid invitation link."},400);
  try{
    const c=await db().get<Challenge>(key("challenge:"+code));
    if(!c||c.version!==VERSION)return reply({error:"This invitation could not be found. It may have been permanently erased."},404);
    const closed=await db().exists(key("closed:"+code));
    return closed?reply({error:"This examination has been closed to further submissions."},410):reply({code,hostName:c.name,date:c.date});
  }catch{return reply({error:"Quiz storage is unavailable. Please try again later."},503)}
}
export async function POST(req:NextRequest){
  try{
    const auth=req.headers.get("authorization")||"";
    const raw=auth.startsWith("Bearer ")?auth.slice(7):"";
    if(!/^[a-f0-9]{64}$/.test(raw))return reply({error:"Invalid private browser key."},401);
    const owner=createHash("sha256").update(raw).digest("hex");
    const body=await req.json();
    if(!body||typeof body!=="object")return reply({error:"Invalid request."},400);
    const redis=db();
    const history=key("history:"+owner);
    if(body.action==="dashboard"){
      const records=await redis.hgetall<Record<string,Entry>>(history)||{};
      const items=await Promise.all(Object.values(records).map(async entry=>{
        const c=await redis.get<Challenge>(key("challenge:"+entry.code));
        if(!c)return null;
        const responsesKey=key("responses:"+entry.code);
        if(entry.role==="host"&&c.owner===owner){
          const responses=await redis.hgetall<Record<string,Ballot>>(responsesKey)||{};
          return {role:"host",code:c.code,closed:!!(await redis.exists(key("closed:"+c.code))),host:publicBallot(c),results:Object.values(responses).map(b=>result(c,b)).sort((a,b)=>b.friend.date.localeCompare(a.friend.date))};
        }
        const b=await redis.hget<Ballot>(responsesKey,owner);
        return b?{role:"friend",code:c.code,host:publicBallot(c),results:[result(c,b)]}:null;
      }));
      return reply({items:items.filter(Boolean)});
    }
    if(["close","reopen","delete","remove"].includes(body.action)){
      if(!codeOk(body.code))return reply({error:"Invalid examination."},400);
      const code=body.code;
      const ck=key("challenge:"+code),rk=key("responses:"+code),closedKey=key("closed:"+code);
      if(body.action==="remove"){
        const entry=await redis.hget<Entry>(history,"friend:"+code);
        if(!entry||entry.role!=="friend")return reply({error:"This dossier is not in your respondent archive."},404);
        await redis.hdel(history,"friend:"+code);
        return reply({ok:true});
      }
      // Atomically verify ownership and change state, or delete the entire challenge
      // and its response records. Older challenges without a closed key remain open.
      const outcome=await redis.eval<string[], number>(
        `local raw=redis.call('GET',KEYS[1])
        if not raw then return 0 end
        local c=cjson.decode(raw)
        if c.owner~=ARGV[1] or c.version~=ARGV[2] then return -1 end
        if ARGV[3]=='close' then redis.call('SET',KEYS[3],'1')
        elseif ARGV[3]=='reopen' then redis.call('DEL',KEYS[3])
        else
          local respondents=redis.call('HKEYS',KEYS[2])
          for _, respondent in ipairs(respondents) do
            redis.call('HDEL',ARGV[4]..'history:'..respondent,'friend:'..ARGV[5])
          end
          redis.call('DEL',KEYS[1],KEYS[2],KEYS[3])
          redis.call('HDEL',KEYS[4],'host:'..ARGV[5])
        end
        return 1`,
        [ck,rk,closedKey,history],[owner,VERSION,body.action,prefix,code]);
      if(outcome===0)return reply({error:"This examination no longer exists."},404);
      if(outcome!==1)return reply({error:"Only the initiator may manage this examination."},403);
      return reply({ok:true});
    }
    if(body.action==="reuse"){
      if(!codeOk(body.code))return reply({error:"Invalid original invitation."},400);
      const source=await redis.get<Challenge>(key("challenge:"+body.code));
      if(!source||source.version!==VERSION)return reply({error:"Original invitation not found."},404);
      const ballot=await redis.hget<Ballot>(key("responses:"+body.code),owner);
      if(!ballot||!validRanking(ballot.ranking))return reply({error:"Complete this quiz before creating your own invitation."},403);
      // Reuse the current invitation, including legacy deterministic codes, only if
      // it still exists. A replacement after permanent erasure receives a fresh URL.
      const legacy=createHash("sha256").update("cfq-reuse-v1:"+raw+":"+body.code).digest("hex").slice(0,32);
      const fresh=randomBytes(16).toString("hex");
      const c:Challenge={...ballot,date:new Date().toISOString(),code:fresh,owner,version:VERSION};
      const code=await redis.eval<string[], string>(
        `if redis.call('EXISTS',KEYS[1])==0 or redis.call('HEXISTS',KEYS[2],ARGV[1])==0 then return '' end
        local old=redis.call('HGET',KEYS[3],ARGV[2]) or ARGV[3]
        local raw=redis.call('GET',ARGV[4]..old)
        local code=ARGV[5]
        if raw and cjson.decode(raw).owner==ARGV[1] then code=old
        else redis.call('SET',ARGV[4]..code,ARGV[6]) end
        redis.call('HSET',KEYS[3],ARGV[2],code)
        redis.call('HSET',KEYS[4],'host:'..code,cjson.encode({code=code,role='host'}))
        return code`,
        [key("challenge:"+body.code),key("responses:"+body.code),key("reuse:"+owner),history],
        [owner,body.code,legacy,key("challenge:"),fresh,JSON.stringify(c)]);
      if(!code)return reply({error:"The original examination no longer exists."},404);
      return reply({code});
    }
    if(!["create","respond"].includes(body.action))return reply({error:"Unknown action."},400);
    if(!nameOk(body.name)||!validRanking(body.ranking))return reply({error:"Enter your name and rank at least four distinct films."},400);
    const ballot:Ballot={name:body.name.trim(),ranking:body.ranking,date:new Date().toISOString()};
    if(body.action==="create"){
      const code=randomBytes(16).toString("hex");
      const c:Challenge={...ballot,code,owner,version:VERSION};
      await redis.set(key("challenge:"+code),c);
      await redis.hset(history,{["host:"+code]:{code,role:"host"}});
      return reply({code});
    }
    if(!codeOk(body.code))return reply({error:"Invalid invitation."},400);
    const c=await redis.get<Challenge>(key("challenge:"+body.code));
    if(!c||c.version!==VERSION)return reply({error:"Invitation not found."},404);
    if(c.owner===owner)return reply({error:"This is your own invitation. Share it with someone else."},409);
    const rk=key("responses:"+c.code);
    // Serialize submission with close/delete so stale open tabs cannot submit.
    const outcome=await redis.eval<string[], number>(
      `local raw=redis.call('GET',KEYS[1])
      if not raw then return 0 end
      if redis.call('EXISTS',KEYS[2])==1 then return -1 end
      redis.call('HSETNX',KEYS[3],ARGV[1],ARGV[2])
      redis.call('HSET',KEYS[4],'friend:'..ARGV[3],cjson.encode({code=ARGV[3],role='friend'}))
      return 1`,
      [key("challenge:"+c.code),key("closed:"+c.code),rk,history],[owner,JSON.stringify(ballot),c.code]);
    if(outcome===0)return reply({error:"This examination has been permanently erased."},404);
    if(outcome===-1)return reply({error:"This examination has been closed to further submissions."},410);
    const saved=await redis.hget<Ballot>(rk,owner);
    if(!saved)return reply({error:"This examination is no longer available."},404);
    return reply({result:result(c,saved),code:c.code});
  }catch{return reply({error:"Unable to save or retrieve the quiz. Please try again."},503)}
}

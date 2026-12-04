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
    return c&&c.version===VERSION?reply({code,hostName:c.name,date:c.date}):reply({error:"This invitation could not be found."},404);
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
          return {role:"host",code:c.code,host:publicBallot(c),results:Object.values(responses).map(b=>result(c,b)).sort((a,b)=>b.friend.date.localeCompare(a.friend.date))};
        }
        const b=await redis.hget<Ballot>(responsesKey,owner);
        return b?{role:"friend",code:c.code,host:publicBallot(c),results:[result(c,b)]}:null;
      }));
      return reply({items:items.filter(Boolean)});
    }
    if(body.action==="reuse"){
      if(!codeOk(body.code))return reply({error:"Invalid original invitation."},400);
      const source=await redis.get<Challenge>(key("challenge:"+body.code));
      if(!source||source.version!==VERSION)return reply({error:"Original invitation not found."},404);
      const ballot=await redis.hget<Ballot>(key("responses:"+body.code),owner);
      if(!ballot||!validRanking(ballot.ranking))return reply({error:"Complete this quiz before creating your own invitation."},403);
      // One reusable invitation per submitted response. Only its author can create it.
      const code=createHash("sha256").update("cfq-reuse-v1:"+raw+":"+body.code).digest("hex").slice(0,32);
      const c:Challenge={...ballot,date:new Date().toISOString(),code,owner,version:VERSION};
      await redis.set(key("challenge:"+code),c,{nx:true});
      const saved=await redis.get<Challenge>(key("challenge:"+code));
      if(!saved||saved.owner!==owner)throw new Error("Unable to create invitation");
      await redis.hset(history,{["host:"+code]:{code,role:"host"}});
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
    await redis.hsetnx(rk,owner,ballot);
    const saved=await redis.hget<Ballot>(rk,owner);
    if(!saved)throw new Error("Response not saved");
    await redis.hset(history,{["friend:"+c.code]:{code:c.code,role:"friend"}});
    return reply({result:result(c,saved),code:c.code});
  }catch{return reply({error:"Unable to save or retrieve the quiz. Please try again."},503)}
}

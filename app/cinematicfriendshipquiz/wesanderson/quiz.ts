export const FILMS = [
  ["bottle","Bottle Rocket",1996],["rushmore","Rushmore",1998],
  ["tenenbaums","The Royal Tenenbaums",2001],["aquatic","The Life Aquatic with Steve Zissou",2004],
  ["darjeeling","The Darjeeling Limited",2007],["fox","Fantastic Mr. Fox",2009],
  ["moonrise","Moonrise Kingdom",2012],["budapest","The Grand Budapest Hotel",2014],
  ["dogs","Isle of Dogs",2018],["dispatch","The French Dispatch",2021],
  ["asteroid","Asteroid City",2023],["phoenician","The Phoenician Scheme",2025]
] as const;
export const VERSION = "wesanderson-2025-v1";
export const MIN_COMMON = 4;
export type Ranking = string[];
export type Ballot = {name:string; ranking:Ranking; date:string};
export type Comparison = {common:number; pairs:number; agreed:number; affinity:number|null; points:number|null; rows:{id:string; a:number;b:number}[]};
export function compare(a:Ranking,b:Ranking):Comparison {
  const common=a.filter(id=>b.includes(id));
  const br=b.filter(id=>a.includes(id));
  let agreed=0;
  for(let i=0;i<common.length;i++) for(let j=i+1;j<common.length;j++) {
    if(br.indexOf(common[i])<br.indexOf(common[j])) agreed++;
  }
  const pairs=common.length*(common.length-1)/2;
  const affinity=common.length>=MIN_COMMON?Math.round(1000*agreed/pairs)/10:null;
  return {common:common.length,pairs,agreed,affinity,points:affinity===null?null:Math.round((affinity-50)*10)/10,
    rows:common.map((id,i)=>({id,a:i+1,b:br.indexOf(id)+1}))};
}
export function validRanking(v:unknown):v is Ranking {
  return Array.isArray(v)&&v.length>=MIN_COMMON&&v.length<=FILMS.length&&new Set(v).size===v.length&&v.every(id=>FILMS.some(f=>f[0]===id));
}
export function verdict(a:number|null){
  if(a===null)return "Not enough evidence";
  if(a===100)return "Cinematic soulmates";
  if(a>=90)return "Friends for life";
  if(a>=75)return "Friendship strengthened";
  if(a>50)return "Friendship survives";
  if(a===50)return "Peaceful coexistence";
  if(a>=25)return "Friendship under review";
  if(a>0)return "Irreconcilable differences";
  return "Former friends";
}

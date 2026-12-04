const { createClient } = require("@supabase/supabase-js");
const { randomInt, randomUUID } = require("node:crypto");

function db() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Database is not configured.");
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false}});
}
function json(res, code, body) { res.status(code).setHeader("Content-Type","application/json").json(body); }
function method(req, expected) { if (req.method !== expected) { const e = new Error("Method not allowed."); e.status=405; throw e; } }
function env(name) { const value=process.env[name]; if(!value) throw new Error(`Missing environment variable: ${name}`); return value; }
function baseUrl() { return process.env.DARAJA_ENV === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke"; }
async function darajaToken() {
  const key=env("DARAJA_CONSUMER_KEY"), secret=env("DARAJA_CONSUMER_SECRET");
  const auth=Buffer.from(`${key}:${secret}`).toString("base64");
  const r=await fetch(`${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`,{headers:{Authorization:`Basic ${auth}`}});
  const d=await r.json(); if(!r.ok || !d.access_token) throw new Error("Could not authenticate with Daraja.");
  return d.access_token;
}
function timestamp() {
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Nairobi",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return `${v.year}${v.month}${v.day}${v.hour}${v.minute}${v.second}`;
}
function allocateOutcomes() {
  // Exactly three zero outcomes and three positive outcomes per round.
  const values=[0,0,0];
  for(let i=0;i<3;i++){
    // Conditional distribution among winning boxes: 90% small, 10% high.
    const high=randomInt(0,10)===0;
    let amount=high ? randomInt(301,20001) : randomInt(50,301);
    while(values.includes(amount)) amount=high ? randomInt(301,20001) : randomInt(50,301);
    values.push(amount);
  }
  // Fisher-Yates shuffle with crypto-secure random indices.
  for(let i=values.length-1;i>0;i--){const j=randomInt(0,i+1);[values[i],values[j]]=[values[j],values[i]];}
  return values;
}
module.exports={db,json,method,env,baseUrl,darajaToken,timestamp,allocateOutcomes,randomUUID};

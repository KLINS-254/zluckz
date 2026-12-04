const {db,json,method,env,baseUrl,darajaToken,timestamp,randomUUID}=require("./_lib");
module.exports=async function(req,res){
  try{
    method(req,"POST");
    if(process.env.GAME_MODE!=="sandbox" || process.env.DARAJA_ENV!=="sandbox") return json(res,403,{error:"Only sandbox testing is enabled in this build."});
    const amount=Number(req.body?.amount), phone=String(req.body?.phone||"");
    if(!Number.isInteger(amount)||amount<1||amount>250000) return json(res,400,{error:"Stake must be a whole KSh amount between 1 and 250,000."});
    if(!/^254[17]\d{8}$/.test(phone)) return json(res,400,{error:"Phone must be in 2547XXXXXXXX or 2541XXXXXXXX format."});
    const supabase=db(), paymentId=randomUUID();
    const {error:insertError}=await supabase.from("lb_payments").insert({id:paymentId,phone,amount,status:"initiated"});
    if(insertError) throw insertError;
    const shortcode=env("DARAJA_SHORTCODE"), passkey=env("DARAJA_PASSKEY"), ts=timestamp();
    const transactionType=process.env.DARAJA_TRANSACTION_TYPE||"CustomerPayBillOnline";
    const partyB=process.env.DARAJA_PARTY_B||shortcode;
    const password=Buffer.from(`${shortcode}${passkey}${ts}`).toString("base64");
    const token=await darajaToken();
    const payload={BusinessShortCode:shortcode,Password:password,Timestamp:ts,TransactionType:transactionType,Amount:amount,PartyA:phone,PartyB:partyB,PhoneNumber:phone,CallBackURL:`${env("PUBLIC_BASE_URL")}/api/callback?token=${encodeURIComponent(env("CALLBACK_SECRET"))}`,AccountReference:"LUCKYBOX",TransactionDesc:"Lucky Box sandbox test"};
    const response=await fetch(`${baseUrl()}/mpesa/stkpush/v1/processrequest`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json();
    if(!response.ok || data.ResponseCode!=="0" || !data.CheckoutRequestID){
      await supabase.from("lb_payments").update({status:"failed",failure_reason:data.errorMessage||data.ResponseDescription||"STK request failed"}).eq("id",paymentId);
      return json(res,502,{error:data.errorMessage||data.ResponseDescription||"Daraja rejected the STK request."});
    }
    const {error:updateError}=await supabase.from("lb_payments").update({merchant_request_id:data.MerchantRequestID,checkout_request_id:data.CheckoutRequestID,status:"pending"}).eq("id",paymentId);
    if(updateError) throw updateError;
    return json(res,200,{paymentId,status:"pending",message:"STK Push initiated."});
  }catch(e){console.error("stkpush",e);return json(res,e.status||500,{error:e.message||"Payment request failed."});}
};

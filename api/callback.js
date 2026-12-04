const {db,json,method,env,allocateOutcomes}=require("./_lib");
module.exports=async function(req,res){
  try{
    method(req,"POST");
    if(req.query?.token!==env("CALLBACK_SECRET")) return json(res,401,{ResultCode:1,ResultDesc:"Unauthorized callback"});
    const callback=req.body?.Body?.stkCallback;
    if(!callback?.CheckoutRequestID) return json(res,400,{ResultCode:1,ResultDesc:"Invalid callback"});
    const supabase=db();
    const {data:payment,error}=await supabase.from("lb_payments").select("*").eq("checkout_request_id",callback.CheckoutRequestID).maybeSingle();
    if(error) throw error;
    if(!payment) return json(res,200,{ResultCode:0,ResultDesc:"Unknown payment ignored"});
    if(payment.status==="paid"||payment.status==="failed") return json(res,200,{ResultCode:0,ResultDesc:"Already processed"});
    if(Number(callback.ResultCode)!==0){
      await supabase.from("lb_payments").update({status:"failed",failure_reason:String(callback.ResultDesc||"Payment failed")}).eq("id",payment.id);
      return json(res,200,{ResultCode:0,ResultDesc:"Failure recorded"});
    }
    const items=callback.CallbackMetadata?.Item||[];
    const meta=Object.fromEntries(items.map(x=>[x.Name,x.Value]));
    const receipt=String(meta.MpesaReceiptNumber||"");
    const paidAmount=Number(meta.Amount);
    const phone=String(meta.PhoneNumber||"");
    if(!receipt || paidAmount!==Number(payment.amount) || phone!==payment.phone) return json(res,200,{ResultCode:0,ResultDesc:"Payment details did not match; manual review required"});
    const outcomes=allocateOutcomes();
    const {data:round,error:roundError}=await supabase.from("lb_rounds").insert({payment_id:payment.id,status:"ready",outcomes,selected_box:null,reward_amount:null}).select("id").single();
    if(roundError) throw roundError;
    const {error:updateError}=await supabase.from("lb_payments").update({status:"paid",mpesa_receipt:receipt,paid_at:new Date().toISOString(),round_id:round.id}).eq("id",payment.id);
    if(updateError) throw updateError;
    return json(res,200,{ResultCode:0,ResultDesc:"Payment and round recorded"});
  }catch(e){console.error("callback",e);return json(res,500,{ResultCode:1,ResultDesc:"Callback processing error"});}
};

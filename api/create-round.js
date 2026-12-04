const {db,json,method}=require("./_lib");
module.exports=async function(req,res){
  try{
    method(req,"POST");
    const paymentId=String(req.body?.paymentId||"");
    if(!/^[0-9a-f-]{36}$/i.test(paymentId)) return json(res,400,{error:"Invalid payment reference."});
    const {data:payment,error}=await db().from("lb_payments").select("status,round_id,failure_reason").eq("id",paymentId).maybeSingle();
    if(error) throw error;
    if(!payment) return json(res,404,{error:"Payment not found."});
    if(payment.status!=="paid"||!payment.round_id) return json(res,200,{status:payment.status,failureReason:payment.failure_reason||null});
    const {data:round,error:roundError}=await db().from("lb_rounds").select("id,status,selected_box").eq("id",payment.round_id).single();
    if(roundError) throw roundError;
    return json(res,200,{status:"paid",roundId:round.id,roundStatus:round.status,selected:round.selected_box!==null});
  }catch(e){console.error("create-round",e);return json(res,e.status||500,{error:e.message||"Could not check payment."});}
};

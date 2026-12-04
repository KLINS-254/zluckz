const {db,json,method}=require("./_lib");
module.exports=async function(req,res){
  try{
    method(req,"POST");
    const roundId=String(req.body?.roundId||"");
    const boxIndex=Number(req.body?.boxIndex);
    if(!/^[0-9a-f-]{36}$/i.test(roundId)||!Number.isInteger(boxIndex)||boxIndex<0||boxIndex>5) return json(res,400,{error:"Invalid box selection."});
    const supabase=db();
    // Atomic RPC prevents two concurrent selections from opening the same round.
    const {data,error}=await supabase.rpc("lb_select_box",{p_round_id:roundId,p_box_index:boxIndex});
    if(error) throw error;
    if(!data?.ok) return json(res,409,{error:data?.message||"This round has already been used."});
    return json(res,200,{rewardAmount:Number(data.reward_amount),result:data.reward_amount>0?"win":"loss"});
  }catch(e){console.error("select-box",e);return json(res,e.status||500,{error:e.message||"Could not open this box."});}
};

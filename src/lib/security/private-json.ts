export type PrivateJsonResult =
  | {ok:true;value:unknown}
  | {ok:false;status:400|408|413|415;error:"invalid_request"|"request_timeout"|"body_too_large"|"json_required"};

/** Bound input bytes and read duration independently of Content-Length.
 * Never log request content. Cancellation is best effort and must not hold
 * the response open. Auth and origin checks remain in the caller. */
export async function readPrivateJson(request:Request,limit:number,deadlineMs=5000):Promise<PrivateJsonResult>{
  if(!Number.isSafeInteger(limit)||limit<1||limit>65536||!Number.isSafeInteger(deadlineMs)||deadlineMs<10||deadlineMs>10000)throw new TypeError("Invalid private JSON policy.");
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return {ok:false,status:415,error:"json_required"};
  const encoding=request.headers.get("content-encoding");
  if(encoding!==null&&encoding.trim().toLowerCase()!=="identity")return {ok:false,status:415,error:"json_required"};
  const length=request.headers.get("content-length");
  if(length!==null){
    if(!/^[0-9]+$/.test(length)||length.length>16||!Number.isSafeInteger(Number(length)))return {ok:false,status:400,error:"invalid_request"};
    if(Number(length)>limit)return {ok:false,status:413,error:"body_too_large"};
  }
  if(request.signal.aborted)return {ok:false,status:408,error:"request_timeout"};
  if(!request.body)return {ok:false,status:400,error:"invalid_request"};
  let reader:ReadableStreamDefaultReader<Uint8Array>;
  try{reader=request.body.getReader();}catch{return {ok:false,status:400,error:"invalid_request"};}
  let timer:ReturnType<typeof setTimeout>|undefined,abort:()=>void=()=>{},finished=false;
  const timeout=new Promise<never>((_,reject)=>{
    const fail=()=>reject(new Error("deadline"));
    abort=fail;timer=setTimeout(fail,deadlineMs);request.signal.addEventListener("abort",fail,{once:true});
    if(request.signal.aborted)fail();
  });
  const bytes=new Uint8Array(limit);
  let size=0;
  try{
    while(true){
      const next=await Promise.race([reader.read(),timeout]);
      if(next.done){finished=true;break;}
      if(next.value.byteLength>limit-size)return {ok:false,status:413,error:"body_too_large"};
      bytes.set(next.value,size);size+=next.value.byteLength;
    }
    if(length!==null&&Number(length)!==size)return {ok:false,status:400,error:"invalid_request"};
    try{return {ok:true,value:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,size)))};}
    catch{return {ok:false,status:400,error:"invalid_request"};}
  }catch(e){return e instanceof Error&&e.message==="deadline"?{ok:false,status:408,error:"request_timeout"}:{ok:false,status:400,error:"invalid_request"};}
  finally{
    if(timer!==undefined)clearTimeout(timer);request.signal.removeEventListener("abort",abort);
    if(!finished)void reader.cancel().catch(()=>{});
    try{reader.releaseLock();}catch{}
  }
}

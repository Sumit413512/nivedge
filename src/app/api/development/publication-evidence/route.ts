import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { opportunityId, publicationFields } from "@/modules/opportunities/development-opportunity";
import { createPublicationManifest, serializePublicationManifest, PublicationManifestCapacityError } from "@/modules/evidence/development-publication-manifest";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Vary":"Cookie","X-Content-Type-Options":"nosniff"};
const json=(body:unknown,status:number)=>NextResponse.json(body,{status,headers});
export async function GET(request:Request){
  if(!isDevelopmentAuthEnabled())return json({error:"not_found"},404);
  try{
    const client=await createSupabaseServerClient();
    const {data:auth,error}=await client.auth.getUser();
    if(error||!auth.user||auth.user.is_anonymous)return json({error:"authentication_required"},401);
    if(!isApprovedDevelopmentUser(auth.user))return json({error:"development_access_required"},403);
    const query=new URL(request.url).searchParams,id=query.get("id");
    if(query.size!==1||typeof id!=="string"||!opportunityId.test(id))return json({error:"invalid_request"},400);
    // Always re-read the RLS-filtered publication at download time. Never use a
    // service role or a previously delivered browser snapshot for authorization.
    const result=await client.from("development_opportunity_publications").select(`${publicationFields},expert_application_id`).eq("id",id).maybeSingle();
    if(result.error)return json({error:"publication_unavailable"},503);
    if(!result.data)return json({error:"not_found"},404);
    const manifest=await createPublicationManifest(result.data);
    const body=serializePublicationManifest(manifest);
    return new Response(body,{headers:{...headers,"Content-Type":"application/json; charset=utf-8","Content-Disposition":'attachment; filename="nivedge-publication-'+id.toLowerCase()+'.json"'}});
  }catch(error){
    if(error instanceof PublicationManifestCapacityError)return json({error:"publication_capacity_exceeded"},422);
    return json({error:"publication_unavailable"},503);
  }
}

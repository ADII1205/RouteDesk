import {createClient} from './vendor/supabase.js';
export async function makeClient(config){
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key))throw Error('Only a Supabase project URL and public publishable key are supported.');
 const db=createClient(config.url,config.key);
 const value=async p=>{const {data,error}=await p;if(error)throw Error(error.message);return data;};
 const workspace=id=>({
  async list(){
    const [rows,events]=await Promise.all([
      value(db.from('rd_shipments').select('id,reference,recipient,zone,payment,cod_minor,state,rider,exception_reason,reconciled_at,version,created_at,updated_at').eq('workspace_id',id).order('created_at',{ascending:false}).order('id').limit(400)),
      value(db.from('rd_events').select('id,reference,action,detail,created_at').eq('workspace_id',id).order('created_at',{ascending:false}).order('id').limit(100))]);
    return {rows,events};
  },
  async mutate(shipment,version,action,detail){await value(db.rpc('rd_transition',{p_workspace:id,p_id:shipment,p_version:version,p_action:action,p_value:detail}));return this.list();},
  async import(drafts){await value(db.rpc('rd_import_shipments',{p_workspace:id,p_drafts:drafts}));return this.list();}
 });
 return {
  workspace,
  session:async()=>(await value(db.auth.getSession())).session,
  signIn:async(email,password)=>(await value(db.auth.signInWithPassword({email,password}))).session,
  signUp:(email,password)=>value(db.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/'}})),
  signOut:()=>value(db.auth.signOut({scope:'local'})),
  workspaces:async()=>(await value(db.from('rd_members').select('role,rd_workspaces!inner(id,name)'))).map(m=>({...m.rd_workspaces,role:m.role})),
  createWorkspace:name=>value(db.rpc('rd_create_workspace',{p_name:name}))
 };
}

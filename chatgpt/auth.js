import { createClient } from '@supabase/supabase-js';
export const SUPABASE_URL='https://wruvptbjakmrerugacxn.supabase.co';
export const PUBLIC_KEY='sb_publishable_O3t8_vDv6P_k3xccsh462g_vDIGUZpr';
export const AUTH_STORAGE='ace-porto-calvo-novo-auth';
export const recoveryRequest=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
export const auth=createClient(SUPABASE_URL,PUBLIC_KEY,{
  auth:{persistSession:true,storage:sessionStorage,storageKey:AUTH_STORAGE,autoRefreshToken:true,detectSessionInUrl:true},
});

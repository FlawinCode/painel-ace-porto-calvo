const RETURN_URL='https://flawincode.github.io/painel-ace-porto-calvo/chatgpt/index.html';
const RECOVERY_KEY='ace-novo-definir-senha';

export function instalarLogin({client,recoveryRequest=false,limparPainel,carregar,doc=document,storage=sessionStorage,url=location,historyApi=history,defer=fn=>setTimeout(fn,0)}){
  const el=id=>doc.getElementById(id);
  const mensagem=text=>el('acesso-mensagem').textContent=text;
  let busy=false, editing=recoveryRequest || storage.getItem(RECOVERY_KEY)==='true', loading=false;
  function modoSenha(){
    editing=true;storage.setItem(RECOVERY_KEY,'true');limparPainel();
    el('form-email').hidden=true;el('form-senha').hidden=false;
    mensagem('Escolha sua senha para continuar.');el('nova-senha').focus();
  }
  function modoLogin(){
    editing=false;storage.removeItem(RECOVERY_KEY);limparPainel();
    el('form-email').hidden=false;el('form-senha').hidden=true;
    el('form-senha').reset();el('senha').value='';
  }
  function ocupado(value){
    busy=value;
    ['entrar','recuperar-senha','salvar-senha','cancelar-senha'].forEach(id=>el(id).disabled=value);
  }
  function abrirPainel(){
    if(editing || loading)return;
    loading=true;
    defer(()=>Promise.resolve(carregar()).finally(()=>{loading=false;}));
  }
  const returned=new URLSearchParams(url.hash.slice(1));
  if(returned.has('error') && !returned.has('access_token')){
    modoLogin();
    mensagem('Este link é inválido, já foi usado ou expirou. Informe seu e-mail e solicite outro em Criar ou recuperar senha.');
    historyApi.replaceState(null,'',url.pathname+url.search);
  }
  el('form-email').onsubmit=async event=>{
    event.preventDefault();if(busy || !el('form-email').reportValidity())return;
    ocupado(true);mensagem('Conferindo seu acesso…');
    try{
      const {error}=await client.signInWithPassword({email:el('email').value.trim().toLowerCase(),password:el('senha').value});
      if(error)throw error;
      el('senha').value='';abrirPainel();
    }catch(error){
      mensagem(error.status===429?'Muitas tentativas. Aguarde alguns minutos e tente novamente.':'Não foi possível entrar. Confira seu e-mail e senha ou use Criar ou recuperar senha.');
    }finally{ocupado(false);}
  };
  el('recuperar-senha').onclick=async()=>{
    if(busy || !el('email').reportValidity())return;
    ocupado(true);mensagem('Solicitando o link para definir sua senha…');
    try{
      const {error}=await client.resetPasswordForEmail(el('email').value.trim().toLowerCase(),{redirectTo:RETURN_URL});
      if(error)throw error;
      mensagem('Se este e-mail estiver cadastrado, você receberá um link para criar ou recuperar sua senha. Confira também o spam e abra somente o link mais recente.');
    }catch(error){
      mensagem(error.status===429?'Aguarde alguns minutos antes de solicitar outro link.':'Não foi possível enviar o link. Confira sua conexão e tente novamente.');
    }finally{ocupado(false);}
  };
  el('form-senha').onsubmit=async event=>{
    event.preventDefault();if(busy || !el('form-senha').reportValidity())return;
    const password=el('nova-senha').value;
    if(password!==el('confirmar-senha').value){mensagem('As senhas não coincidem. Confira os dois campos.');return;}
    ocupado(true);mensagem('Salvando sua senha…');
    try{
      const {data,error:sessionError}=await client.getSession();
      if(sessionError || !data.session){modoLogin();mensagem('Sua sessão expirou. Solicite um novo link em Criar ou recuperar senha.');return;}
      const {error}=await client.updateUser({password});
      if(error)throw error;
      el('form-senha').reset();editing=false;storage.removeItem(RECOVERY_KEY);
      el('form-email').hidden=false;el('form-senha').hidden=true;
      mensagem('Senha salva. Carregando seu painel…');abrirPainel();
    }catch(error){
      mensagem(error.code==='weak_password'?'Escolha uma senha mais forte, com letras, números e símbolos.':error.code==='same_password'?'Escolha uma senha diferente da atual.':'Não foi possível salvar. Tente novamente; se a sessão expirou, volte ao login e solicite outro link.');
    }finally{ocupado(false);}
  };
  el('cancelar-senha').onclick=async()=>{
    if(busy)return;ocupado(true);
    try{
      const {error}=await client.signOut({scope:'local'});if(error)throw error;
      modoLogin();mensagem('Entre com seu e-mail e senha.');
    }catch{mensagem('Não foi possível encerrar a sessão. Tente novamente.');}
    finally{ocupado(false);}
  };
  el('definir-senha').onclick=modoSenha;
  client.onAuthStateChange((event,session)=>{
    if(event==='SIGNED_OUT'){modoLogin();return;}
    if(!session){if(event==='INITIAL_SESSION'){modoLogin();}return;}
    if(event==='PASSWORD_RECOVERY' || (editing && event==='INITIAL_SESSION')){modoSenha();return;}
    if(!editing && (event==='INITIAL_SESSION'||event==='SIGNED_IN'))abrirPainel();
  });
}

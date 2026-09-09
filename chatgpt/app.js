import { auth, PUBLIC_KEY, AUTH_STORAGE, recoveryRequest } from './auth.js';
import { instalarLogin } from './login.js';
const API = "https://wruvptbjakmrerugacxn.supabase.co/functions/v1/ace-estatisticas-estudos";

const PESO = {
  "Conhecimentos Profissionais":                       {q:15, pts:39.0},
  "Rede de Atenção, Vigilância e Políticas Nacionais": {q:15, pts:39.0},
  "Língua Portuguesa":                                 {q:10, pts:11.0},
  "Informática":                                       {q: 5, pts: 5.5},
  "Raciocínio Lógico":                                 {q: 5, pts: 5.5}
};
const ORDEM = Object.keys(PESO);
const hojeISO = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Recife',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let dataConsulta=hojeISO();
const diaUTC = s => Date.parse(s+'T00:00:00Z');

const el = id => document.getElementById(id);

/* ================= tema ================= */
function aplicaTema(t){
  document.documentElement.setAttribute("data-tema", t);
  const cor = el("tema-cor"); if(cor) cor.setAttribute("content", t === "escuro" ? "#14181A" : "#F2F3F1");
  const btn = el("alternar-tema");
  if(btn){
    btn.textContent = t === "escuro" ? "Modo claro" : "Modo escuro";
    btn.setAttribute("aria-pressed", t === "escuro");
  }
}
aplicaTema(document.documentElement.getAttribute("data-tema") || "claro");
el("alternar-tema").onclick = () => {
  const novo = document.documentElement.getAttribute("data-tema") === "escuro" ? "claro" : "escuro";
  try{ localStorage.setItem("tema", novo); }catch(_){}
  aplicaTema(novo);
};
try{
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => {
    if(!localStorage.getItem("tema")) aplicaTema(e.matches ? "escuro" : "claro");
  });
}catch(_){}

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct = v => v === null || v === undefined ? "—" : Math.round(v*100) + "%";
const dia = s => s ? s.split("-").reverse().slice(0,2).join("/") : "—";
const atraso = s => s ? Math.round((diaUTC(dataConsulta) - diaUTC(s)) / 864e5) : null;
const plural = (n,u,p) => n + " " + (Math.abs(n) === 1 ? u : p);

let generation=0, signedIn=false, statusTimer;
function avisar(texto){
  clearTimeout(statusTimer);
  el('sessao-status').textContent=texto;
  statusTimer=setTimeout(()=>{el('sessao-status').textContent='';},5000);
}
async function api(body){
  const {data:{session},error}=await auth.auth.getSession();
  if(error || !session) throw Object.assign(new Error('Entre novamente para continuar.'),{status:401});
  const response=await fetch(API,{
    method:body?'POST':'GET',cache:'no-store',
    headers:{Authorization:'Bearer '+session.access_token,apikey:PUBLIC_KEY,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok) throw Object.assign(new Error(payload.error || 'Falha de conexão.'),{status:response.status});
  return payload;
}
async function lerPainel(){return api();}

/* ================= estratificação ================= */
function corDe(v, meta){
  if(v === null) return "var(--grafite)";
  if(v >= meta) return "var(--satisfatorio)";
  if(v >= meta - 0.15) return "var(--alerta)";
  return "var(--risco)";
}

function desenhaProjecao(projecao){
  const geral = projecao.find(p => p.disciplina === "Geral");
  if(!geral) return "";

  const pisoBruto = Number(geral.pontos_piso);
  const tetoBruto = Number(geral.pontos_teto);
  // Arredonda antes de subtrair: os números exibidos são a fonte da largura e da
  // barra, senão o rodapé diz 26 enquanto 60 e 87 na tela dizem 27.
  const piso = Math.round(pisoBruto);
  const teto = Math.round(tetoBruto);
  const abertos = Number(geral.topicos_abertos);
  const total = Number(geral.topicos_total);
  const largura = teto - piso;
  const cor = pisoBruto > 70 ? "var(--satisfatorio)" : tetoBruto < 70 ? "var(--risco)" : "var(--tinta)";

  const porDisciplina = projecao.filter(p => p.disciplina !== "Geral")
    .sort((a,b) => ORDEM.indexOf(a.disciplina) - ORDEM.indexOf(b.disciplina));
  const tooltip = porDisciplina.map(p =>
    `${p.disciplina}: ${Math.round(Number(p.pontos_piso))} a ${Math.round(Number(p.pontos_teto))} (${pct(p.cobertura)} de cobertura)`
  ).join("\n");

  return `<div class="faixa faixa-projecao">
    <div class="faixa-topo">
      <div class="faixa-nome">Estimativa de desempenho</div>
      <div class="projecao-val" style="color:${cor}" title="${esc(tooltip)}">${piso} a ${teto}</div>
    </div>
    <div class="trilho">
      <div class="preenche" style="left:${piso}%;width:${largura}%;background:var(--alerta)"></div>
      <div class="marca" style="left:70%;background:var(--risco)" data-r="corte 70"></div>
      <div class="marca" style="left:85%;background:var(--tinta)" data-r="meta 85"></div>
    </div>
    <div class="faixa-rod">${largura} pontos de faixa · cobertura ${abertos} de ${total} tópicos (${pct(geral.cobertura)}) · estimativa, não nota obtida</div>
  </div>`;
}

function desenhaFaixas(janela, sessoes, projecao){
  const ultima = {};
  for(const s of sessoes){ if(s.valida) ultima[s.disciplina] = s.data > (ultima[s.disciplina]||"") ? s.data : ultima[s.disciplina]; }

  el("faixas").className = "";
  el("faixas").innerHTML = desenhaProjecao(projecao) + ORDEM.map(d => {
    const ts   = janela.filter(t => t.disciplina === d);
    const meta = ts.length ? Number(ts[0].meta) : 0.8;
    const comD = ts.filter(t => t.janela_n > 0);
    // Agrupada por questão, não média de tópicos: um tópico com 1 questão não pode
    // pesar o mesmo que um com 10. A média de tópicos deixava Informática em verde
    // falso, 86% contra 67% reais.
    const nQ   = comD.reduce((a,t) => a + Number(t.janela_n), 0);
    const acQ  = comD.reduce((a,t) => a + Number(t.janela_acertos), 0);
    const val  = nQ ? acQ / nQ : null;
    const cor  = corDe(val, meta);
    const dias = ultima[d] ? atraso(ultima[d]) : null;
    const parada = dias === null || dias >= (d === "Conhecimentos Profissionais" || d === "Rede de Atenção, Vigilância e Políticas Nacionais" ? 10 : 7);

    const quadros = ts.map(t => t.janela_n > 0
      ? `<button type="button" class="tem" style="background:${corDe(Number(t.janela_acuracia),meta)}"
           aria-label="${esc(t.codigo)} · ${t.janela_acertos}/${t.janela_n} na janela (${pct(Number(t.janela_acuracia))})"></button>`
      : `<button type="button" aria-label="${esc(t.codigo)} · sem questão válida"></button>`
    ).join("");

    const rod = parada
      ? `<span class="ausente">Sem registro válido há ${dias === null ? "nenhuma data registrada" : plural(dias,"dia","dias")}; conferir estudo dedicado.</span>`
      : `Último registro válido ${plural(dias,"dia","dias")} atrás.`;

    return `<div class="faixa">
      <div class="faixa-topo">
        <div>
          <div class="faixa-nome">${esc(d)}</div>
          <div class="faixa-peso">${PESO[d].q} questões · ${PESO[d].pts.toFixed(1).replace(".",",")} pontos</div>
        </div>
        <div class="faixa-val" style="color:${cor}">${pct(val)}</div>
      </div>
      <div class="trilho">
        <div class="preenche" style="width:${val ? val*100 : 0}%;background:${cor}"></div>
        <div class="marca" style="left:${meta*100}%" data-r="meta ${Math.round(meta*100)}%"></div>
      </div>
      <div class="amostra">${quadros}</div><div class="detalhe-amostra" aria-live="polite"></div>
      <div class="faixa-rod">${acQ} de ${nQ} questões na janela · ${comD.length} de ${ts.length} tópicos com questão válida · ${rod}</div>
    </div>`;
  }).join("");
}

/* ================= fila ================= */
const ROTULO = ["Disciplina parada","Revisão vencida","Abaixo da meta","Erro conceitual aberto","Amostra insuficiente","Ainda não aberto"];

function desenhaFila(fila){
  const alvo = el("fila"); alvo.className = "";
  let html = "";
  for(let n = 0; n <= 5; n++){
    const its = fila.filter(f => f.nivel === n);
    if(!its.length) continue;
    const linhas = its.map(f => `<div class="item">
        <span class="selo" style="color:${n<=1?"var(--risco)":n<=3?"var(--alerta)":"var(--grafite)"}">N${n}</span>
        <div class="corpo">
          <div class="alvo">${esc(f.alvo)}</div>
          <div class="meta-linha">${esc(f.disciplina)}</div>
          <div class="motivo">${esc(f.motivo)}</div>
        </div></div>`).join("");
    html += n === 5
      ? `<h2>Nível 5 — ${ROTULO[5]}</h2><details><summary>Mostrar os ${its.length} tópicos não iniciados</summary>${linhas}</details>`
      : `<h2>Nível ${n} — ${ROTULO[n]}</h2>${linhas}`;
  }
  alvo.innerHTML = html || `<div class="vazio">Fila vazia. Nada vencido, nada abaixo da meta.</div>`;
}

/* ================= erros ================= */
let ERROS = [], filtroErro = "pendentes";

function desenhaErros(){
  const alvo = el("erros"); alvo.className = "";
  let lista = ERROS.slice();
  if(filtroErro === "pendentes")   lista = lista.filter(e => e.situacao !== "Fechado");
  if(filtroErro === "conceituais") lista = lista.filter(e => e.codigo_erro === "C" && e.situacao !== "Fechado");
  lista.sort((a,b) => (a.proxima_revisao||"9999") .localeCompare(b.proxima_revisao||"9999"));

  if(!lista.length){
    alvo.innerHTML = `<div class="vazio">Nada aqui com esse filtro. Toque em “Todos” para ver o histórico fechado.</div>`;
    return;
  }
  alvo.innerHTML = lista.map(e => {
    const d = atraso(e.proxima_revisao);
    const venceu = d !== null && d >= 0 && e.situacao !== "Fechado";
    const quando = e.proxima_revisao
      ? (venceu ? `<span class="venc">revisão vencida há ${plural(d,"dia","dias")}</span>` : `revisão em ${dia(e.proxima_revisao)}`)
      : "sem revisão agendada";
    const cor = e.situacao === "Fechado" ? "var(--grafite)" : e.codigo_erro === "C" ? "var(--risco)" : "var(--alerta)";
    return `<div class="item">
      <span class="selo" style="color:${cor}">${esc(e.codigo_erro)}</span>
      <div class="corpo">
        <div class="alvo">${esc(e.codigo)}</div>
        <div class="meta-linha">${esc(e.disciplina)} · ${esc(e.situacao)} · registrado em ${dia(e.data)} · ${quando}</div>
        <div class="motivo">${esc(e.entrada_reformulada)}</div>
      </div></div>`;
  }).join("");
}

/* ================= cartões ================= */
let CARTOES = [], iCartao = 0, revelado = false;
const pendingReviews=new Map();
const reviewedHere=new Set();

function desenhaCartao(){
  const alvo = el("cartoes"); alvo.className = "";
  const disponiveis=CARTOES.filter(c=>!reviewedHere.has(c.id));
  const vencidos = disponiveis.filter(c => c.proxima <= dataConsulta);
  const baralho  = vencidos.length ? vencidos : disponiveis;

  if(!disponiveis.length){
    alvo.innerHTML = `<div class="vazio">Nenhum cartão restante nesta consulta. Atualize o painel para consultar a agenda.</div>`;
    return;
  }
  if(!vencidos.length && iCartao === 0){
    alvo.innerHTML = `<div class="vazio">Nenhum cartão vencido nesta consulta. Isso não comprova retenção.<br><br>
      <button class="btn" id="forcar">Revisar mesmo assim</button></div>`;
    el("forcar").onclick = () => { iCartao = 1; revelado = false; desenhaCartao(); };
    return;
  }
  const c = baralho[(iCartao - (vencidos.length ? 0 : 1)) % baralho.length];
  if(!c){ iCartao = 0; return desenhaCartao(); }

  alvo.innerHTML = `<div class="cartao">
    <div class="cartao-tarja">
      <span>${esc(c.codigo)} · ${esc(c.disciplina || "")}</span>
      <span>${vencidos.length ? vencidos.length + " a revisar" : "revisão extra"}</span>
    </div>
    <p class="gatilho">${esc(c.gatilho)}</p>
    ${revelado ? `<p class="resposta">${esc(c.resposta)}</p>
      <div class="acoes">
        <button class="btn falhei"  data-r="0">Não lembrei</button>
        <button class="btn lembrei" data-r="1">Lembrei</button>
      </div>`
    : `<div class="acoes"><button class="btn" id="revelar">Mostrar a resposta</button></div>`}
  </div>`;

  if(!revelado){ el("revelar").onclick = () => { revelado = true; desenhaCartao(); }; return; }
  const pending=pendingReviews.get(c.id);
  const buttons=[...alvo.querySelectorAll('[data-r]')];
  if(pending) buttons.forEach(b=>b.disabled=(b.dataset.r==='1')!==pending.p_lembrou);
  buttons.forEach(b => b.onclick = async () => {
    buttons.forEach(button=>button.disabled=true);
    const body=pendingReviews.get(c.id) || {action:'cartao_revisado',p_id:c.id,p_lembrou:b.dataset.r==='1',request_id:crypto.randomUUID(),proxima:c.proxima,intervalo:c.intervalo};
    pendingReviews.set(c.id,body);
    el('falha').hidden=true;
    try {
      const result=await api(body);
      Object.assign(c,result.cartao);
      pendingReviews.delete(c.id); reviewedHere.add(c.id);
      revelado=false; iCartao=0;
      avisar('Revisão salva. Próxima data: '+dia(c.proxima)+'.');
      desenhaCartao();
    } catch(error) {
      el('falha').hidden=false;
      el('falha').textContent=error.message+(error.status===409?'':' A gravação não foi confirmada. Você pode repetir a mesma resposta com segurança.');
      if(error.status===409) {pendingReviews.delete(c.id); await carregar();}
      else if(error.status===401) {limparPainel(); el('acesso-mensagem').textContent=error.message;}
      else buttons.forEach(button=>button.disabled=(button.dataset.r==='1')!==body.p_lembrou);
    }
  });
}

/* ================= notas ================= */
const SECOES = ["Ler no trajeto","Meus erros","Áreas por peso","Logística"];

function desenhaNotas(blocos){
  const alvo = el("notas"); alvo.className = "";
  const ativos = blocos.filter(b => b.incluir);
  if(!ativos.length){
    alvo.innerHTML = `<div class="vazio">A nota está vazia. Cada sessão de estudo acrescenta
      até duas linhas aqui; no fim, a nota inteira sai pronta para copiar.</div>`;
    return;
  }
  let texto = "ACE Porto Calvo — Revisão final\n";
  let html  = "";
  for(const s of SECOES){
    const ls = ativos.filter(b => b.secao === s).sort((a,b) => a.ordem - b.ordem);
    if(!ls.length) continue;
    const corte = s === "Ler no trajeto" ? ls.slice(0,12) : ls;
    texto += "\n" + s.toUpperCase() + "\n" + corte.map(b => "· " + b.linha).join("\n") + "\n";
    html  += `<div class="nota-secao"><h2>${esc(s)}${s === "Ler no trajeto" ? ` — ${corte.length} de 12 linhas` : ""}</h2>`
           + corte.map(b => `<div class="nota-linha">${esc(b.linha)}</div>`).join("") + `</div>`;
  }
  alvo.innerHTML = html
    + `<button class="btn" id="copiar" style="margin:8px 0 18px">Copiar a nota inteira</button>`
    + `<pre class="saida">${esc(texto)}</pre>`;
  el("copiar").onclick = async () => {
    try{ await navigator.clipboard.writeText(texto); el("copiar").textContent = "Copiado"; }
    catch(_){ el("copiar").textContent = "Copie do quadro abaixo"; }
  };
}

/* ================= abas ================= */
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(o => o.setAttribute("aria-selected", o === b));
  document.querySelectorAll("#conteudo-privado section").forEach(s => s.hidden = s.id !== "tela-" + b.dataset.tela);
  window.scrollTo({top:0, behavior:"instant"});
});

/* ================= carga ================= */
async function carregar(confirmarAtualizacao=false){
  const version=++generation;
  el("atualizar").disabled=true;
  try{
    const payload=await lerPainel();
    if(version!==generation)return;
    const dados=payload.dados;
    if(!dados || !Array.isArray(dados.janela) || !dados.janela.length) throw new Error("Resposta incompleta. Tente atualizar o painel.");
    dataConsulta=hojeISO();
    const conf = dados.config || [];
    const janela = dados.janela || [];
    const fila = dados.fila || [];
    const ritmo = dados.ritmo || [];
    const avisos = dados.avisos || [];
    const erros = dados.erros || [];
    const cartoes = dados.cartoes || [];
    const sess = dados.sessoes || [];
    const blocos = dados.notas || [];
    const projecao = dados.projecao || [];

    const r = ritmo[0] || {};
    el("dias").textContent = r.dias_ate_prova;
    el("dias-rot").textContent = "dias até a prova, em 1º de novembro";
    el("tarja-data").textContent = "Consulta em " + new Date(payload.gerado_em).toLocaleString("pt-BR",{timeZone:"America/Recife",dateStyle:"short",timeStyle:"short"});
    el("ritmo").innerHTML =
      `<span>${r.topicos_fechados} tópicos não iniciados</span>` +
      `<span>Alvo de aberturas: 21/09 · limite: 28/09</span>` +
      `<span>${r.dias_ate_prazo_abertura} dias até o prazo de última abertura</span>`;

    desenhaFaixas(janela, sess, projecao);
    desenhaFila(fila);
    ERROS = erros; desenhaErros();
    CARTOES = cartoes; reviewedHere.clear(); iCartao=0; revelado=false; desenhaCartao();
    desenhaNotas(blocos);

    el("avisos").innerHTML = avisos.length
      ? avisos.map(a => `<div class="item"><span class="selo" style="color:var(--alerta)">!</span>
          <div class="corpo"><div class="alvo">${esc(a.alvo)}</div>
          <div class="meta-linha">${esc(a.area)}</div>
          <div class="motivo">${esc(a.aviso)}</div></div></div>`).join("")
      : `<div class="vazio">Nenhum aviso automático nesta consulta. Domínio e retenção exigem conferência das evidências.</div>`;

    const v = conf.find(c => c.chave === "governancaAtiva")?.valor;
    el("rodape").textContent =
      `${janela.length} tópicos · ${sess.length} atividades · ${erros.length} entradas no caderno · ` +
      `${cartoes.length} cartões · Instrução ${v?.instrucao_operativa || "—"} · Plano ${v?.plano_mestre || "—"}`;

    el('conteudo-privado').hidden=false; el('resumo-privado').hidden=false; el('acesso').hidden=true;
    signedIn=true; el('falha').hidden=true;
    el('atualizar').hidden=false;el('conta').hidden=false;
    if(confirmarAtualizacao)avisar('Histórico atualizado.');
    document.querySelectorAll('.amostra button').forEach(button=>{
      const show=()=>button.closest('.faixa').querySelector('.detalhe-amostra').textContent=button.getAttribute('aria-label');
      button.onclick=show; button.onfocus=show;
    });
    document.querySelectorAll("#filtros-erros button").forEach(b => b.onclick = () => {
      filtroErro = b.dataset.f;
      document.querySelectorAll("#filtros-erros button").forEach(o => o.setAttribute("aria-pressed", o === b));
      desenhaErros();
    });
  }catch(e){
    if(version!==generation)return;
    if(!signedIn || e.status===401 || e.status===403){
      limparPainel(); el('acesso-mensagem').textContent=e.message;
      return;
    }
    const f = el("falha"); f.hidden = false;
    f.textContent = "Não deu para carregar os dados: " + e.message +
      ". Confira a conexão e recarregue a página.";
    document.querySelectorAll(".carregando").forEach(n => n.textContent = "");
  } finally {el("atualizar").disabled=false;}
}
/* ================= acesso privado ================= */
function limparPainel(){
  generation++; signedIn=false; ERROS=[]; CARTOES=[]; pendingReviews.clear(); reviewedHere.clear();
  ['faixas','fila','avisos','erros','cartoes','notas','rodape','ritmo','dias'].forEach(id=>el(id).replaceChildren());
  el('conteudo-privado').hidden=true; el('resumo-privado').hidden=true; el('acesso').hidden=false;
  el('tarja-data').textContent='Acesso privado';
  el('atualizar').hidden=true;el('conta').hidden=true;el('conta').open=false;
  clearTimeout(statusTimer);el('sessao-status').textContent='';
}
el('atualizar').onclick=()=>carregar(true);
const conta=el('conta');
document.addEventListener('click',event=>{if(!conta.contains(event.target))conta.open=false;});
conta.addEventListener('keydown',event=>{
  if(event.key==='Escape'){conta.open=false;conta.querySelector('summary').focus();}
});
conta.addEventListener('focusout',event=>{if(!conta.contains(event.relatedTarget))conta.open=false;});
el('sair').onclick=async()=>{
  limparPainel();
  try {await auth.auth.signOut({scope:'local'});}
  finally {sessionStorage.removeItem(AUTH_STORAGE); location.reload();}
};
instalarLogin({client:auth.auth, recoveryRequest, limparPainel, carregar});
// Full keyboard support for the tab list.
const tabs=[...document.querySelectorAll('nav [role=tab]')];
tabs.forEach((button,index)=>{
  button.id='aba-'+button.dataset.tela;
  button.setAttribute('aria-controls','tela-'+button.dataset.tela);
  button.tabIndex=index===0?0:-1;
  const panel=el('tela-'+button.dataset.tela);
  panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);
  const activate=button.onclick;
  button.onclick=()=>{activate();tabs.forEach(t=>t.tabIndex=t===button?0:-1);};
  button.onkeydown=event=>{
    let next;
    if(event.key==='ArrowRight')next=(index+1)%tabs.length;
    if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;
    if(event.key==='Home')next=0;
    if(event.key==='End')next=tabs.length-1;
    if(next!==undefined){event.preventDefault();tabs[next].focus();tabs[next].click();}
  };
});

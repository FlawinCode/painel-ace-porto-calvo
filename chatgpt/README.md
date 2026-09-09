# Painel ACE Porto Calvo — sistema novo

Interface privada de estudo, publicada no GitHub Pages. O repositório não contém histórico pessoal nem chaves administrativas.

## Uso

Abra `https://flawincode.github.io/painel-ace-porto-calvo/chatgpt/index.html`, entre com o e-mail autorizado e a senha. Para definir a primeira senha ou recuperá-la, preencha o e-mail e escolha **Criar ou recuperar senha**; abra o link mais recente recebido e salve uma senha de pelo menos 12 caracteres. Se já estiver conectado, use **Alterar senha**. A sessão permanece na aba; sair limpa os dados locais. O envio de e-mail usa o serviço configurado no Supabase e está sujeito aos limites dele.

## Arquitetura

- Frontend estático em `index.html` e `app.bundle.js`; código em `app.js`, `auth.js` e `login.js`.
- Supabase Auth verifica a identidade. A função `ace-estatisticas-estudos` exige sessão válida, endereço verificado e proprietário autorizado antes de ler qualquer dado.
- O servidor usa somente os wrappers `public.ace_novo_*`, ligados a `ace_porto_calvo_novo`. As chaves administrativas vêm do ambiente de execução e nunca são enviadas ao navegador.
- `backend/handler.ts` contém as regras do endpoint e a autorização. O gateway mantém `verify_jwt=false` porque o próprio endpoint verifica a sessão no Auth; isso não significa acesso público aos dados.
- A revisão de cartão usa `ace_novo_revisar_cartao`: gravação atômica, identificador de solicitação e verificação de estado. O evento fica em `cartao_revisoes`, sem ser contado como questão ou retenção automaticamente.
- Nenhum acesso direto foi liberado para `anon` ou `authenticated` às tabelas do acervo.

## Desenvolvimento

Requer Node.js com suporte a TypeScript por remoção de tipos (Node 24 ou superior).

```sh
npm ci
npm test
npm run build
python3 -m http.server 4173 --bind 127.0.0.1
```

O artefato `app.bundle.js` é versionado para manter a publicação estática existente do GitHub Pages. Regerar o bundle após alterar os arquivos fonte. A configuração de CSP em `index.html` contém o hash do pequeno script de tema; recalcular o hash se ele for alterado.

## Preservação

O painel legado na raiz de `painel-ace-porto-calvo`, suas tabelas e seus endpoints foram preservados. Esta implantação nova fica isolada na subpasta `chatgpt/`; não importar novamente o histórico existente. Status e agendas legados não devem ser reclassificados automaticamente.

`backend/revisao_idempotente.sql` documenta a migração aplicada e os ensaios revertidos; não é uma rotina de execução. O backup identificável e o relatório administrativo são mantidos separadamente, fora deste repositório público.

As métricas exibem denominadores. A projeção é estimativa; ausência de aviso ou de cartão vencido não comprova domínio nem retenção. O registro completo das sessões de estudo continua pelo tutor e pela conexão administrativa validada.

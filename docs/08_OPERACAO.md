# 08 — Operação, implantação e custo

## Desenvolvimento local

Consulte a versão de Node.js e os comandos de instalação no [README](../README.md). Em desenvolvimento, é possível abrir a demonstração sem serviços externos. O modo privado usa o banco Supabase configurado, local ou hospedado. Mantenha os dados de demonstração e os bancos de teste separados da instância de uso familiar.

### Banco e acesso privado

Use `npm test -- tests/access.test.ts` para executar a migração de acesso no PostgreSQL embarcado do PGlite com contas sintéticas. O teste executa as políticas, permissões, gatilhos e funções SQL em um banco real em memória. Exercite o OAuth e o acesso HTTP separadamente após configurar o Supabase.

Para testar a persistência pelo navegador, inicie o Docker e o Supabase CLI local com `supabase start`. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os valores públicos da instância local e defina `VITE_APP_MODE=production`. Para experimentar Google localmente, habilite `[auth.external.google]` na cópia local de `supabase/config.toml` e aponte `client_id` e `secret` para as variáveis `env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)` e `env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET)`. Registre `http://127.0.0.1:54321/auth/v1/callback` no cliente OAuth do Google. [Guia oficial de Google OAuth no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

No projeto hospedado autorizado, configure a raiz do site (incluindo a barra final) em **Site URL** e na lista de redirecionamento. Registre no cliente OAuth a URL de callback indicada pelo Supabase, habilite o provedor Google e desative os provedores que não serão usados. O Google precisa poder criar uma identidade no Auth no primeiro login. A associação familiar é verificada no banco a cada leitura, gravação ou chamada autenticada da aplicação.

A partir da migração 005, o primeiro login com e-mail confirmado cria um espaço individual. Os registros e as associações existentes são preservados. O acesso por código foi desativado. Uma associação revogada não é reativada pelo próximo login.

As carteiras, os perfis, as ofertas e os alertas são privados ao titular. A lista da família exibe apenas os identificadores, nomes e papéis dos membros ativos. O responsável por uma viagem pode compartilhar a viagem com familiares específicos. As notas e alternativas inseridas nela acompanham o compartilhamento. A exclusão de uma viagem remove as notas e alternativas vinculadas.

## Configuração de produção privada (mediante autorização)

1. Criar projeto Supabase Free, confirmar limites e região, executar migrações e configurar RLS. Conferir políticas com duas contas confirmadas e independentes. Configure Google OAuth com as origens e os redirecionamentos exatos. Não liberar banco ao público.
2. Implantar Edge Functions com secrets server-side, confirmar requisições autenticadas e quotas. Habilitar cron apenas para fontes validadas e configuradas. Criar logs resumidos e vistas de saúde/admin.
3. Hospedar SPA estática em Cloudflare Pages no plano gratuito, com redirects SPA, domínio gratuito, variáveis públicas de conexão e HTTPS. PWA com cache de shell, atualização de service worker e logout limpo. Aplicação privada via Auth/RLS; não confiar em URL difícil de adivinhar. Não indexar páginas privadas.
4. Criar chave SerpApi gratuita se ainda existir e configurar limite real, período e rate limit. Testar uma busca autorizada dentro do orçamento. Provedores comerciais desativados.
5. Criar Gmail dedicado, aderir aos canais desejados, instalar Apps Script com secret e trigger. Configure filtros específicos para avisos pessoais; não encaminhar caixa inteira. Validar evento de teste sintético e, quando autorizado, um e-mail real anonimizado.
6. Criar bot Telegram, colocar token no servidor, configurar webhook com segredo e fluxo de vínculo por titular. Validar com destinatário autorizado. Sem token, manter central interna. Para alertas de Google Voos/KAYAK/Seats.aero, criar alertas externos conforme o interesse da pessoa e permitir rearmar os pontuais.
7. Definir aeroportos, moeda, timezone, bancos/programas e regras de cada familiar. Cadastrar saldos manualmente no site. Não registrar informações sensíveis no Git.
8. Conferir health, quotas e erros antes de ativar agendamentos de produção. Desabilitar fontes em falha persistente, manter fallback. Registrar passos realizados e dependências que ainda exigem ação do usuário.

### Publicação e recuperação

Em uma instalação autorizada, revise o destino vinculado na CLI e o backup antes de aplicar as quatro migrações de `supabase/migrations` em ordem. A partir da raiz, use `supabase db push` no projeto correto. Configure os segredos nas Edge Functions. Publique cada função necessária com `supabase functions deploy NOME`, substituindo NOME por `search`, `monitor`, `ingest-email` ou `telegram-webhook`. Preserve o arquivo [config.toml](../supabase/config.toml). A opção `verify_jwt = false` delega a validação ao código de cada função. As rotas da aplicação validam sessão e associação, e as rotas de automação exigem assinatura ou segredo. Confirme a rejeição de requisições não autorizadas antes de habilitar agendamentos.

No Cloudflare Pages, defina apenas as três variáveis VITE indicadas abaixo. Use `npm run build` e publique `dist` na raiz. O projeto usa o [roteamento de SPA do Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/) sem 404.html na raiz e os cabeçalhos de [public/_headers](../public/_headers). A política de conexão pressupõe o domínio padrão do Supabase. Confira os [limites e preços](https://developers.cloudflare.com/pages/functions/pricing/) antes da ativação. Teste a abertura direta de /familia, login, isolamento e saída em duas contas. A PWA guarda apenas arquivos públicos e a tela inicial. Os dados familiares exigem conexão.

Em caso de falha, pause os gatilhos, o cron e as fontes afetadas. Desative consultas externas com `SERPAPI_MONTHLY_CAP=0`. Recupere a última versão compatível do site e das funções, feche as abas antigas e valide o acesso. Preserve os dados e corrija o schema por nova migração após revisar o impacto.

## Implantação da Avoa no Neon Free e Cloudflare

A instalação atual usa o projeto dedicado Avoa no Neon Free. O site é um Worker de arquivos estáticos conectado ao GitHub. A configuração do Worker em `wrangler.toml` serve `dist/` e permite abrir diretamente as rotas da SPA. Em [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), vincule `ygabsxw/project-milhas`, use produção em `main`, build `npm run build` e deploy `npx wrangler deploy`. Os previews ficam desativados. Desenvolva em `dev/milhas` e promova a versão testada à `main` para publicar.

Defina `VITE_APP_MODE=production` e as URLs públicas de Auth, Data API e Functions em `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL` e `VITE_NEON_FUNCTIONS_URL`. A URL da Data API termina em `/rest/v1`. A política de conexão limita o navegador às origens configuradas. Nenhuma senha de banco ou segredo de integração pertence às variáveis do build.

Para uma instância Neon nova, habilite Managed Better Auth e Data API sem permissões automáticas. Execute `node integrations/neon/migrate.ts` para gerar o SQL de instalação, revise-o e aplique ao banco dedicado vazio em uma transação. O script reaproveita as migrações Supabase e adapta os nomes dos papéis e a identidade. Atualize o cache do esquema com `neon data-api refresh-schema`. As operações do navegador usam RLS. A função Node valida o JWT com a chave pública e a origem do Neon Auth antes de conferir o membro ativo. O papel `avoa_worker` limita as operações SQL durante a transação.

Publique o backend com `neon functions deploy avoa --src integrations/neon/function.ts --project-id ID`. Configure `ALLOWED_ORIGINS` com a origem exata do Worker. A função tem as rotas `/search`, `/monitor`, `/ingest-email` e `/telegram-webhook`. Use as mesmas configurações de [busca](04_FONTES_E_APIS.md) e [monitoramento](05_MONITORAMENTO.md), com as URLs Neon para ingestão e callback do Telegram. No Neon, use um gatilho de função em `/tasks/monitor` a cada 30 minutos. O código aceita somente invocações com o cabeçalho reservado do agendador Neon. Um mês de 31 dias terá até 1.488 execuções, cerca de 31 CU-horas estimadas para janelas de cinco minutos a 0,25 CU, mais as horas de uso interativo. Acompanhe o painel e pause o gatilho se a tendência ameaçar o teto de 100 CU-horas. [Limites do Neon Free](https://neon.com/docs/introduction/plans)

Para autenticar a família, adicione a origem exata do Worker aos domínios confiáveis do Neon Auth. Configure um cliente OAuth Web próprio no Google usando `<NEON_AUTH_BASE_URL>/callback/google` como URI autorizada. Use os escopos de identidade `openid`, `email` e `profile`. Registre o ID e o segredo do cliente na configuração do Google do Neon Auth. [Google OAuth no Neon](https://neon.com/docs/auth/guides/setup-oauth)

O cadastro por e-mail e senha usa confirmação obrigatória por código do Neon Auth. A recuperação também usa código e revoga as sessões anteriores. Para o piloto familiar, os códigos usam o SMTP compartilhado gratuito do Neon, sujeito aos limites de entrega. Para operação contínua, configure um [remetente SMTP próprio no Neon](https://neon.com/docs/auth/production-checklist) e teste o envio. A aplicação solicita apenas um nome e o e-mail da conta. A senha é processada pelo Neon Auth.

Uma instalação Neon que já recebeu as migrações 001 a 004 pode gerar a atualização com `node integrations/neon/migrate.ts 005`. Aplique esse arquivo ao projeto correto e atualize o cache da Data API antes de publicar o novo frontend.

## Variáveis de configuração

Use [.env.example](../.env.example) como referência. Para desenvolvimento privado, coloque apenas as três variáveis do cliente em .env.local. Guarde os segredos no ambiente de cada serviço. As instruções de [busca](04_FONTES_E_APIS.md) e [monitoramento](05_MONITORAMENTO.md) mostram formatos, filtros, agendamento e testes.

| Local | Nome | Finalidade |
| --- | --- | --- |
| Cliente | VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY | URL da instância e chave pública sujeita a RLS |
| Cliente | VITE_APP_MODE | production para uso privado. A demonstração exige Vite em desenvolvimento sem URL e sem o modo production |
| Edge Functions | SUPABASE_URL, SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS | Variáveis da plataforma. Usa as chaves default ou as legadas SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY |
| Servidor | ALLOWED_ORIGINS | Origens exatas do site separadas por vírgulas, sem barra final |
| Servidor | SERPAPI_KEY, SERPAPI_MONTHLY_CAP, SERPAPI_BILLING_ANCHOR | Chave, limite conservador e âncora UTC do ciclo |
| Servidor | SERPAPI_CURSOR_SECRET, SERPAPI_CACHE_SECONDS | Assinatura dos retornos e retenção autorizada, inicialmente zero |
| Servidor | MAIL_CHANNELS, MONITOR_FEEDS, MONITOR_CRON_SECRET | Canais de entrada, feeds aprovados e segredo do agendamento |
| Apps Script | INGEST_URL, INGEST_CHANNEL, INGEST_SECRET, INGEST_SENDERS, INPUT_LABEL | Propriedades do script, última opcional |
| Servidor | TELEGRAM_BOT_USERNAME, TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET | Vínculo e entrega após consentimento |

Evitar registrar tokens em URLs/logs. Preferir secrets store. Versionar migrations, código e configurações de exemplo. Chaves, .env locais, caixa de e-mails, seeds de produção e dumps com dados ficam em .gitignore. Revogar credencial em caso de exposição, nunca apenas apagá-la do arquivo.

## Orçamento gratuito

Referência de pesquisa em 01/01/2027, confirmar ao criar contas:

| Serviço | Meta | Observação |
| --- | --- | --- |
| Cloudflare Pages | R$ 0 | Arquivos estáticos e domínio fornecido |
| Supabase Free | R$ 0 | 500 MB na pesquisa, 500 mil invocações/mês de Edge Functions, pode pausar após inatividade |
| Gmail/Apps Script | R$ 0 | Quotas diárias, trigger de 5 minutos com execução curta |
| SerpApi Free | R$ 0 | 250 chamadas mensais na pesquisa |
| Telegram Bot API | R$ 0 | Limites normais de mensagens |
| IA | R$ 0 | Opcional, não requisito |
| Milhas comercial | R$ 0 | Desativada inicialmente |

Meta, sem garantia de permanência dos planos gratuitos. Criar controles de cota, retenção e volume. Não ativar cobrança ou burlar limites. Usar alertas externos e alternativas manuais quando o teto é atingido. Se o projeto gratuito Supabase for pausado ou outra integração interrompida, o painel deve indicar último sucesso e instruções de retomada, sem prometer monitoramento contínuo nessa condição.

O limite de dois projetos gratuitos ativos do Supabase vale entre as organizações em que a conta é proprietária ou administradora. Projetos pausados ficam fora dessa contagem. Preserve projetos em uso e confirme a vaga antes de criar a instância dedicada da Avoa. [Planos e limites do Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase)

## Rotina de operação

- Painel diário: fontes ativas/pausadas, último sucesso, erro, atrasos, revisão, fila, quotas e próximo agendamento.
- Alertas para falha prolongada da coleta direcionados ao administrador autorizado; evitar spam de retry. O feed permanece disponível com marcação de dados antigos.
- Limpar histórico/caches conforme limites e permissões. Planejar exportação/backups privados de dados relevantes, sem gravar backups públicos. Permitir excluir dados do membro.
- Monitorar uso e tamanho do banco. Ajustar frequência e fontes conforme utilidade medida.
- Ao mudar formatador ou regras externas, atualizar parser e fixture de regressão, validar e habilitar fonte.
- Se for solicitado suporte de produção, registrar horário e escopo do incidente, identificar erro, corrigir, testar caminho afetado e atualizar STATUS. Não reativar coleta que teve acesso revogado.

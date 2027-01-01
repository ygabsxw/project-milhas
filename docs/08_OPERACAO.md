# 08 — Operação, implantação e custo

## Desenvolvimento local

Consulte a versão de Node.js e os comandos de instalação no [README](../README.md). Em desenvolvimento, é possível abrir a demonstração sem serviços externos. O modo privado usa o banco Supabase configurado, local ou hospedado. Mantenha os dados de demonstração e os bancos de teste separados da instância de uso familiar.

### Banco e acesso privado

Use `npm test -- tests/access.test.ts` para executar a migração de acesso no PostgreSQL embarcado do PGlite com contas sintéticas. O teste executa as políticas, permissões, gatilhos e funções SQL em um banco real em memória. Exercite o OAuth e o acesso HTTP separadamente após configurar o Supabase.

Para testar a persistência pelo navegador, inicie o Docker e o Supabase CLI local com `supabase start`. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os valores públicos da instância local e defina `VITE_APP_MODE=production`. Para experimentar Google localmente, habilite `[auth.external.google]` na cópia local de `supabase/config.toml` e aponte `client_id` e `secret` para as variáveis `env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)` e `env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET)`. Registre `http://127.0.0.1:54321/auth/v1/callback` no cliente OAuth do Google. [Guia oficial de Google OAuth no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

No projeto hospedado autorizado, configure a raiz do site (incluindo a barra final) em **Site URL** e na lista de redirecionamento. Registre no cliente OAuth a URL de callback indicada pelo Supabase, habilite o provedor Google e desative os provedores que não serão usados. O Google precisa poder criar uma identidade no Auth no primeiro login. A associação familiar é verificada no banco a cada leitura, gravação ou chamada autenticada da aplicação.

Após aplicar as migrações e autenticar a primeira pessoa pelo Google, o operador do banco pode inicializar a família no editor SQL do projeto. Troque o e-mail fictício e os nomes antes de executar. A consulta exige uma conta confirmada com identidade Google e falha se esse usuário já estiver associado a uma família.

```sql
do $$
declare
  first_admin uuid;
  new_family uuid;
begin
  select u.id into strict first_admin
  from auth.users u
  where lower(u.email) = lower('responsavel@example.com')
    and u.email_confirmed_at is not null
    and exists (
      select 1 from auth.identities i
      where i.user_id = u.id and i.provider = 'google'
    );

  insert into public.families (name) values ('Minha família') returning id into new_family;
  insert into public.family_members (user_id, family_id, role, display_name)
  values (first_admin, new_family, 'admin', 'Responsável');
end $$;
```

No aplicativo, o administrador pode gerar um código para o e-mail de cada familiar e compartilhá-lo por um canal privado. O código é de uso único, expira em sete dias e fica vinculado ao e-mail confirmado. Um código novo invalida o anterior daquele e-mail. O familiar entra com Google e cola o código na tela de acesso. A revogação na lista de membros bloqueia novas operações no banco, inclusive com uma sessão já emitida. Um convite novo pode reativar o membro para a mesma família.

As carteiras, os perfis, as ofertas e os alertas são privados ao titular. A lista da família exibe apenas os identificadores, nomes e papéis dos membros ativos. O responsável por uma viagem pode compartilhar a viagem com familiares específicos. As notas e alternativas inseridas nela acompanham o compartilhamento. A exclusão de uma viagem remove as notas e alternativas vinculadas.

## Configuração de produção privada (mediante autorização)

1. Criar projeto Supabase Free, confirmar limites e região, executar migrações e configurar RLS. Conferir políticas com usuários convidados. Auth Google OAuth com origins/redirect URLs exatos e criação segura do administrador; convite/allowlist. Não liberar banco ao público.
2. Implantar Edge Functions com secrets server-side, confirmar requisições autenticadas e quotas. Habilitar cron apenas para fontes validadas e configuradas. Criar logs resumidos e vistas de saúde/admin.
3. Hospedar SPA estática em Cloudflare Pages no plano gratuito, com redirects SPA, domínio gratuito, variáveis públicas de conexão e HTTPS. PWA com cache de shell, atualização de service worker e logout limpo. Aplicação privada via Auth/RLS; não confiar em URL difícil de adivinhar. Não indexar páginas privadas.
4. Criar chave SerpApi gratuita se ainda existir e configurar limite real, período e rate limit. Testar uma busca autorizada dentro do orçamento. Provedores comerciais desativados.
5. Criar Gmail dedicado, aderir aos canais desejados, instalar Apps Script com secret e trigger. Configure filtros específicos para avisos pessoais; não encaminhar caixa inteira. Validar evento de teste sintético e, quando autorizado, um e-mail real anonimizado.
6. Criar bot Telegram, colocar token no servidor, configurar webhook com segredo e fluxo de vínculo por titular. Validar com destinatário autorizado. Sem token, manter central interna. Para alertas de Google Voos/KAYAK/Seats.aero, criar alertas externos conforme o interesse da pessoa e permitir rearmar os pontuais.
7. Definir aeroportos, moeda, timezone, bancos/programas e regras de cada familiar. Cadastrar saldos manualmente no site. Não registrar informações sensíveis no Git.
8. Conferir health, quotas e erros antes de ativar agendamentos de produção. Desabilitar fontes em falha persistente, manter fallback. Registrar passos realizados e dependências que ainda exigem ação do usuário.

## Variáveis de configuração sugeridas

Somente as variáveis públicas do cliente Supabase e configuração não sensível usam prefixo VITE_. Os nomes podem ser adaptados às versões/serviços reais. Não preencher .env.example com valores reais.

| Local | Nome de exemplo | Finalidade |
| --- | --- | --- |
| Cliente | VITE_SUPABASE_URL | Endpoint público do projeto |
| Cliente | VITE_SUPABASE_PUBLISHABLE_KEY | Chave pública limitada por RLS |
| Cliente | VITE_APP_MODE | production/development/demo, sem misturar fixtures |
| Servidor | SUPABASE_SERVICE_ROLE_KEY | Operações privilegiadas, nunca frontend |
| Servidor | SERPAPI_KEY | Consulta de preços quando configurada |
| Servidor | SERPAPI_MONTHLY_CAP | Cota real verificada, limite conservador |
| Servidor | EMAIL_INGEST_SECRET | Autenticidade da ingestão |
| Apps Script | INGEST_URL, INGEST_SECRET | Endpoint e segredo em propriedades do script |
| Servidor | TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET | Envio/vínculo/callback |
| Servidor | OPTIONAL_AWARD_PROVIDER_ENABLED | false por padrão |
| Servidor | OPTIONAL_AWARD_PROVIDER_KEY | Somente se autorizado |
| Servidor | ALLOWED_ORIGINS | Origens web autorizadas |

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

## Rotina de operação

- Painel diário: fontes ativas/pausadas, último sucesso, erro, atrasos, revisão, fila, quotas e próximo agendamento.
- Alertas para falha prolongada da coleta direcionados ao administrador autorizado; evitar spam de retry. O feed permanece disponível com marcação de dados antigos.
- Limpar histórico/caches conforme limites e permissões. Planejar exportação/backups privados de dados relevantes, sem gravar backups públicos. Permitir excluir dados do membro.
- Monitorar uso e tamanho do banco. Ajustar frequência e fontes conforme utilidade medida.
- Ao mudar formatador ou regras externas, atualizar parser e fixture de regressão, validar e habilitar fonte.
- Se for solicitado suporte de produção, registrar horário e escopo do incidente, identificar erro, corrigir, testar caminho afetado e atualizar STATUS. Não reativar coleta que teve acesso revogado.

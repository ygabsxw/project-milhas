# 08 — Operação, implantação e custo

## Desenvolvimento local

Após criar o código, atualizar README com comandos efetivos. Esperado: Node.js LTS suportado, gerenciador de pacotes e lockfile, Supabase CLI (e Docker para stack local, se escolhido). Scripts de instalação, dev, lint, typecheck, test e build; migrações e seed demo separado. Se o ambiente não puder executar todos os serviços, mais de um modo de execução pode existir. Documentar quais persistem dados, quais usam fixtures e como validar cada modo. Não copiar credenciais ao configurar.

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

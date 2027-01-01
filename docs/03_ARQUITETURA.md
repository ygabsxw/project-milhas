# 03 — Arquitetura, dados e contratos

## Escolha inicial

- Frontend React + TypeScript + Vite, React Router, Tailwind e componentes acessíveis. Considere TanStack Query para dados remotos e Zod para validação.
- Supabase Free: PostgreSQL, Auth por Google OAuth e RLS; Edge Functions TypeScript para operações privilegiadas, buscas e integrações; Cron/pg_cron e pg_net para orquestrar tarefas.
- Cloudflare Pages para SPA estática e HTTPS em domínio gratuito. PWA com manifest, instalação e cache de shell. Não armazenar respostas privadas no service worker por padrão.
- Google Apps Script em caixa Gmail dedicada para avisos. Telegram Bot API e central interna de notificações. Alternativas via e-mail e web push podem ser adicionadas quando houver benefício, suporte e orçamento.
- Dependências e versões estáveis compatíveis com o ambiente vigente. Fixar lockfile. Caso uma tecnologia mude de custo ou suporte, justificar a substituição mantendo arquitetura simples e meta de R$ 0.

## Estrutura sugerida

```
/
  AGENTS.md
  README.md
  PROMPT_CODEX.md
  docs/
  src/
    app/                # roteador, providers e shell
    components/         # UI e design system
    features/           # busca, promoções, milhas, família, configurações
    domain/             # regras puras, cálculos, esquemas
    lib/                # cliente Supabase, dados locais, formatação
  supabase/
    migrations/
    functions/
      _shared/          # autenticação, validação, provedores, domínio compartilhado
      search/
      ingest-email/
      collect-sources/
      reconcile/
      dispatch-alerts/
      telegram-webhook/
  integrations/
    apps-script/
  tests/
  .env.example
```

Adequar a estrutura às dependências e ao tooling existentes. A lógica pura deve ser compartilhada entre navegador e servidor por mecanismo compatível ou por contratos testados. Manter uma implementação canônica das fórmulas. Use funções server-side para decisões de acesso, integrações e dados privilegiados.

## Modelo de dados

UUIDs para chaves internas, FK, timestamps de criação/atualização, enums validados ou tabelas de referência. Identificadores externos não são chaves globais. Escopo claro de proprietário e família, com RLS obrigatório. Defina índices para origem/destino, validade, programa, membro, next_run, status e consultas frequentes.

| Entidade | Campos e relação essenciais |
| --- | --- |
| families, members, profiles, invites | user_id auth, family_id, role, estado, token de convite com expiração e hash; preferências locais |
| programs, partners, airports | identificador, nome, aliases, localização, fuso, moeda; licença do catálogo |
| loyalty_profiles | member_id, program_id, banco/parceiro, clube/categoria, estados elegibilidade |
| wallets, point_lots, movements | saldo manual, programa/titular, avaliação configurável, custo, vencimento, data atualização, evento esperado |
| trips, trip_members, shortlist, votes | origem/destino, janela de voo, pessoas, cabine, bagagem, orçamento, permissões, estado |
| sources | tipo, fornecedor, capacidades, URL registrada, permissão/escopo, intervalos, estado, next_run, last_success, errors |
| ingestion_events, collection_runs | chave idempotente, timestamps, hash, origem, versão extrator, status, revisão, erro sanitizado |
| campaigns, campaign_versions | categoria, programa, vendedor, período de inscrição, viagem, crédito, validade, visibilidade, evidências, versão e status |
| campaign_tiers | faixas de elegibilidade, bônus e desconto, paridade, mínimo, teto, clube/categoria, exclusões, multiplicadores |
| campaign_routes | escopo origem/destino, janelas e condições de promoção |
| itineraries, segments | aeroportos, horários locais + UTC, operadora/marketing, número, cabine, conexão, tipo de viagem |
| quotes | fornecedor, vendedor/programa, itinerary_id, passageiros, unidade (total/per_person/from/unknown), moeda, valores, pontos, taxas, bagagem, lugares consultados, freshness, source_status, observed_at, deeplink |
| search_requests | parâmetros normalizados, membro, status por provedor, cache/expiry quando permitido, custo/cota |
| alert_rules, favorites | membro, escopo/categoria, filtros, frequência e canal |
| notification_events, deliveries | evento/version, membro/canal, idempotency_key, status, tentativas, horário e confirmação |
| credit_tracking | campanha, membro, ação registrada, saldo base/bônus esperado, prazo e conferência manual |
| provider_budget, reservations | provedor, período de faturamento real, limite, reservado/debitado/reconciliado, operação |
| telegram_links | member_id, chat_id, confirmação, revogação, token vinculado e expiração |

Quotas, cache e histórico devem respeitar termos de cada fonte. Guardar campos normalizados e evidência curta em vez de conteúdo bruto ilimitado. Tempo de retenção configurável por provedor, excluir dados privados mediante solicitação.

### Tipos essenciais

```ts
type Money = { minor: number; currency: string };
type Visibility = 'public_to_family' | 'private_member' | 'shared_trip';
type Freshness = 'live_observed' | 'cached' | 'announced' | 'manual' | 'stale';
type Eligibility = 'eligible' | 'ineligible' | 'unknown';
type CampaignStatus = 'scheduled' | 'active' | 'expired' | 'unknown' | 'withdrawn';
type ProviderStatus = 'ok' | 'empty' | 'partial' | 'quota_exhausted' | 'not_configured' | 'unsupported' | 'temporary_error';
```

Use integers seguros (ou decimal exato para conversões), arredondamento explícito e null para ausência. Sem taxas zero presumidas. Guardar moeda original e, quando aplicável, conversão BRL com taxa, timestamp e fonte; sem câmbio disponível, mostrar separado. Datas de viagem na hora local do aeroporto; prazo em fuso declarado; intervalos de validade com fim exclusivo no armazenamento quando normalizado a partir de prazo inclusivo.

## Contratos de integração

```ts
interface FlightProvider {
  id: string;
  capabilities: ProviderCapabilities;
  search(request: FlightSearchRequest, context: ProviderContext): Promise<ProviderResult<Quote[]>>;
  calendar?(request: CalendarRequest, context: ProviderContext): Promise<ProviderResult<CalendarDay[]>>;
  explore?(request: ExploreRequest, context: ProviderContext): Promise<ProviderResult<DestinationQuote[]>>;
}
interface PromotionSource {
  id: string;
  collect(context: CollectContext): Promise<SourceBatch>;
  extract(input: SafeSourceInput): Promise<ExtractionResult>;
}
```

Os demais tipos devem ser definidos como parte da implementação com validação de schema e versionamento do contrato. ProviderResult deve transportar status, timestamps, erros sanitizados, avisos sobre cobertura, unidades/capacidades e custo. A ausência de dado não vira zero. Cada adaptador recebe contexto de autorização, orçamento, timeout e cancelamento. Campos de preço sem comprovação ficam como informados pela fonte.

## Operações

- Search: autenticar, autorizar membro, validar parâmetros e capacidades, deduplicar consultas idênticas, consultar reserva atômica de quota antes de cada chamada, normalizar e devolver status por fonte. Retorno detalhado pode exigir nova chamada. Obedecer limite de datas.
- Ingest: receber lote assinado por canal confiável, validar tamanho/payload, escopo e idempotência; remover HTML perigoso e metadados privados; processar extractors. Dados ambíguos ficam em revisão.
- Collect: selecionar apenas fontes ativas e vencidas, locks/leases limitados, atualizar cursor após sucesso; salvar observações sem perder última informação válida.
- Reconcile: transação de deduplicação, versionamento, status temporal, elegibilidade, matching e outbox.
- Dispatch: consumir outbox por lotes com idempotência, controle de preferência e tentativas.
- User mutations: RLS e regras de domínio server-side para salvar viagens, cotação manual, carteira, alertas e compartilhamento.

## Privacidade e segurança

- Auth Google com allowlist/convite aprovado no backend. Sem autocadastro com acesso a dados. Bootstrap do primeiro administrador por configuração segura. Revogação de membro impede novas leituras e alterações.
- RLS padrão deny. Carteira, mensagens e campanhas individualizadas privadas ao titular. Compartilhamento de viagem explícito por associação. Administrador de fontes não precisa ler saldos particulares. Testar com dois usuários de mesma família e usuário externo.
- Provedores e jobs usam credenciais server-side com permissões mínimas; service role somente no servidor. CORS restrito, validação de sessão, payloads e limites por membro. Segredos de webhook/ingestão distintos, rotação, assinatura/timestamp para rejeitar replay; nunca registrar segredos ou corpos de e-mail.
- Conteúdo externo é dado não confiável. Não seguir instruções contidas em mensagens. Links precisam de scheme seguro e origem autorizada para fetch. Bloquear SSRF, endereços privados, redirecionamentos inesperados e downloads arbitrários. Para inclusão manual, armazenar link e campos informados; fetch só após controle de segurança.
- Nunca guardar CPF, cartão, senha/OTP, cookies de programa ou conteúdo integral de newsletter. Não automatizar login e compra.
- Logs estruturados sem dados sensíveis: provider, request id, run id, contagem, latência, status e erro sanitizado. Health e orçamento visíveis ao administrador.

# Project Milhas

Plataforma pessoal e familiar para encontrar passagens aéreas em reais e pontos, acompanhar promoções e decidir como economizar em viagens.

O foco inicial é o mercado brasileiro, com voos nacionais e internacionais, alertas personalizáveis e infraestrutura gratuita. A busca em milhas depende da cobertura e das condições dos provedores disponíveis. O projeto não comercializa ou emite passagens.

> Estado atual: planejamento de desenvolvimento. As funcionalidades e integrações descritas nesta documentação ainda precisam ser implementadas e validadas.

## Desenvolvimento com Codex

Abra este repositório no Codex e solicite a execução de [PROMPT_CODEX.md](PROMPT_CODEX.md). O agente deve seguir [AGENTS.md](AGENTS.md), ler a documentação relevante, registrar o progresso no repositório e executar as fases de implementação na ordem de dependências, respeitando o orçamento zero.

| Documento | Conteúdo |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Regras de trabalho e decisões essenciais |
| [PROMPT_CODEX.md](PROMPT_CODEX.md) | Missão inicial para execução autônoma |
| [docs/01_PRODUTO.md](docs/01_PRODUTO.md) | Escopo, funcionalidades e jornadas |
| [docs/02_DESIGN_UX.md](docs/02_DESIGN_UX.md) | Experiência, identidade visual e telas |
| [docs/03_ARQUITETURA.md](docs/03_ARQUITETURA.md) | Stack, domínio, segurança e contratos |
| [docs/04_FONTES_E_APIS.md](docs/04_FONTES_E_APIS.md) | Provedores, integrações, quotas e pesquisa de viabilidade |
| [docs/05_MONITORAMENTO.md](docs/05_MONITORAMENTO.md) | Ingestão, deduplicação, validação, agendamentos e alertas |
| [docs/06_MILHAS_E_COMPARACAO.md](docs/06_MILHAS_E_COMPARACAO.md) | Cálculos, ranking e estratégias de emissão |
| [docs/07_ROADMAP.md](docs/07_ROADMAP.md) | Ordem de construção e critérios de conclusão |
| [docs/08_OPERACAO.md](docs/08_OPERACAO.md) | Configuração, implantação e manutenção |
| [docs/STATUS.md](docs/STATUS.md) | Progresso inicial e próximos passos |

## Stack de referência

React, TypeScript, Vite, Tailwind CSS, PWA, Supabase/PostgreSQL, Supabase Edge Functions, Supabase Cron, Cloudflare Pages, Gmail/Apps Script e Telegram Bot API. As integrações externas são substituíveis.

O código pode ser público, mas a aplicação é privada por padrão. Não incluir dados de familiares, mensagens reais, senhas, chaves ou saldos pessoais no repositório.

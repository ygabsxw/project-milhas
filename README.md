# Project Milhas

Plataforma pessoal e familiar para encontrar passagens aéreas em reais e pontos, acompanhar promoções e decidir como economizar em viagens.

O foco inicial é o mercado brasileiro, com voos nacionais e internacionais, alertas personalizáveis e infraestrutura gratuita. A busca em milhas depende da cobertura e das condições dos provedores disponíveis. O projeto não comercializa ou emite passagens.

## Experimentar a Avoa

A aplicação funciona localmente com um perfil de demonstração. Abra a [Avoa publicada](https://avoa-milhas.gabrieldrvianna.workers.dev/) para entrar com Google ou e-mail e senha. Cada conta confirmada tem seu próprio espaço. Consulte o [estado das integrações](docs/STATUS.md) e o [guia de implantação](docs/08_OPERACAO.md) antes de usar dados reais.

Use Node.js e npm (testados com Node 26.15 e npm 11). Na raiz do projeto, sem criar arquivo de ambiente, execute

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Abra [a demonstração](http://127.0.0.1:5173/) e confirme a etiqueta **Demonstração**. Os exemplos são fictícios e as alterações ficam no armazenamento do navegador. Use apenas dados de teste. Para reiniciar, abra o avatar e escolha **Restaurar demonstração**.

1. Clique em **Buscar** com a rota sugerida. Abra **Comparar lado a lado** para conferir desembolso, pontos e custo equivalente.
2. Em **Milhas**, abra a transferência da Livelo para a Smiles. Simule o bônus com e sem cadastro, crie um alerta e vincule a campanha a uma viagem.
3. Em **Família**, altere o valor do milheiro na carteira e refaça a comparação. Na viagem, registre uma decisão e marque a reserva para pausar os alertas.

## Verificar a aplicação

| Comando | Cobertura |
| --- | --- |
| `npm run lint` e `npm run typecheck` | ESLint e TypeScript estrito |
| `npm test` | Vitest, contratos sintéticos e PostgreSQL embarcado em PGlite |
| `npm run check:edge` | Deno nas quatro Edge Functions. O primeiro uso pode baixar dependências |
| `npm run e2e` | Jornadas e navegação em três tamanhos no Chrome instalado, sem configuração externa |
| `npm run build` | Checagem de tipos e versão privada estática em `dist/` |
| `npm run test:auth` | Login por e-mail, confirmação e recuperação com endpoints Neon simulados em um build configurado |
| `npm run test:pwa` | Após o build sem variáveis de conexão, verifica o bloqueio de acesso e o cache offline no Chrome |

O build de produção sem as chaves públicas fica na tela de acesso. Para configurar a instalação real, siga [Operação](docs/08_OPERACAO.md). O arquivo [.env.example](.env.example) separa variáveis públicas e segredos do servidor.

## Documentação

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
| [docs/STATUS.md](docs/STATUS.md) | Progresso, validações e próximos passos |

## Tecnologias

React, TypeScript, Vite, Tailwind CSS, PWA, Supabase/PostgreSQL, Supabase Edge Functions, Supabase Cron, Cloudflare Pages, Gmail/Apps Script e Telegram Bot API. As integrações externas são substituíveis.

O código pode ser público, mas a aplicação é privada por padrão. Não incluir dados de familiares, mensagens reais, senhas, chaves ou saldos pessoais no repositório.

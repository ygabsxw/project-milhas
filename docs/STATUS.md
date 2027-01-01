# Status de desenvolvimento

Atualização: 01/01/2027.

**Estado:** desenvolvimento na branch dev/milhas a partir de 623489b. Sem serviços configurados, envio real ou implantação.

| Fase | Estado |
| --- | --- |
| 0 — Validação | Contratos em supabase/functions/_shared/model.ts. SerpApi sob demanda com teto e ciclo explícitos, alertas e coleta manual para milhas. Detalhes em 04_FONTES_E_APIS.md |
| 1 — Fundação e design | App e layout central revisados no Chrome. OAuth, convites e RLS em 001_foundation.sql, Private.tsx e cloud.ts. Node 26.15, npm 11, Vite, TS estrito, React e Tailwind. PGlite para testes SQL sem Docker |
| 2 — Promoções | Mural, favoritos, filtros e expiração integrados. Cadastro e detalhe em curso |
| 3 — Pontos/milhas | A iniciar |
| 4 — Monitoramento | A iniciar |
| 5 — Busca em reais | Busca local, SerpApi sob demanda, calendário, explorar e quotas em 002 e functions/search. Testes de contrato, sem chave |
| 6 — Busca em milhas | Pesquisa externa e comparação local. Sem API de resgate autorizada |
| 7 — Carteiras | A iniciar |
| 8 — Viagens e estratégias | A iniciar |
| 9 — Histórico | A iniciar |
| 10 — Refinamento | A iniciar |

## Decisões iniciais

- Acesso privado familiar, mesmo que código público.
- Brasil e destinos internacionais, pt-BR, BRL e moeda original quando necessário.
- Meta R$ 0/mês, serviços pagos desativados.
- Integração de busca de milhas em tempo real somente quando houver acesso viável e autorizado. Alternativa gratuita implementável: alertas, links e cotação manual.
- Avoa, navegação em cinco áreas e imagens de destinos ilustrativas.
- Documentos especificam a aplicação pretendida, ainda não resultados validados.

## Validação e próximos passos

npm run lint, typecheck, build e e2e -- layout passaram. Chrome 390/768/1440. Ajustes de densidade em celular. PGlite para RLS/convites, fixtures para voos. Próxima entrega integra os detalhes, formulários e notificações.

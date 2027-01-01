# Status de desenvolvimento

Atualização: 01/01/2027.

**Estado:** desenvolvimento na branch dev/milhas a partir de 623489b. Sem serviços configurados, envio real ou implantação.

| Fase | Estado |
| --- | --- |
| 0 — Validação | Contratos em supabase/functions/_shared/model.ts. SerpApi sob demanda com teto e ciclo explícitos, alertas e coleta manual para milhas. Detalhes em 04_FONTES_E_APIS.md |
| 1 — Fundação e design | App e layout central revisados no Chrome. OAuth, convites e RLS em 001_foundation.sql, Private.tsx e cloud.ts. Node 26.15, npm 11, Vite, TS estrito, React e Tailwind. PGlite para testes SQL sem Docker |
| 2 — Promoções | Mural, favoritos, filtros e expiração integrados. Cadastro, correção e histórico verificados no Chrome |
| 3 — Pontos/milhas | Categorias, faixas e simuladores em OfferForm e Detail. Teste histórico Smiles com fixture |
| 4 — Monitoramento | Gmail/Apps Script, feeds, cron, lembretes e Telegram configuráveis. Fila 003, escopo e pausa 004. Sem coleta nem envio real |
| 5 — Busca em reais | Busca local, SerpApi sob demanda, calendário, explorar e quotas em 002 e functions/search. Testes de contrato, sem chave |
| 6 — Busca em milhas | Pesquisa externa e comparação local. Sem API de resgate autorizada |
| 7 — Carteiras | Lotes, vencimento, avaliação e créditos esperados em Family.tsx |
| 8 — Viagens e estratégias | Viagens, alternativas, notas, votos e reserva em Trips.tsx. Capacidade declarada por titular com consentimento |
| 9 — Histórico | Histórico de versões, mediana por dez dias comparáveis, fontes e limites em Settings |
| 10 — Refinamento | Em revisão final |

## Decisões iniciais

- Acesso privado familiar, mesmo que código público.
- Brasil e destinos internacionais, pt-BR, BRL e moeda original quando necessário.
- Meta R$ 0/mês, serviços pagos desativados.
- Integração de busca de milhas em tempo real somente quando houver acesso viável e autorizado. Alternativa gratuita implementável: alertas, links e cotação manual.
- Avoa, navegação em cinco áreas e imagens de destinos ilustrativas.
- Documentos especificam a aplicação pretendida, ainda não resultados validados.

## Validação e próximos passos

npm run lint, typecheck, build e e2e -- layout passaram. Chrome 390/768/1440. Ajustes de densidade em celular. PGlite para RLS/convites, fixtures para voos. Jornada de campanha até a reserva validada com fonte interceptada no Chrome. npm run check:edge passou. Migrações 001–004 aplicadas em conjunto em PGlite. Revisão de alertas exigiu conferência de passageiros, agendamento futuro e revalidação de versões antes do envio.

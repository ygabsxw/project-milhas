# 07 — Roadmap de implementação

Execute por ordem de dependências, avançando nas partes independentes quando credenciais, fontes ou serviços estiverem indisponíveis. Um piloto não é bloqueio para programar. Cada fase deve produzir código funcional e progresso registrado em STATUS. Não marcar concluída só porque existe uma tela ou tipo. O objetivo é desenvolver o produto completo do escopo inicial.

| Fase | Entrega | Aceite objetivo |
| --- | --- | --- |
| 0 | Validação e fundação | Inspeção, registro das fontes candidatas, contratos, quotas e decisões atualizados; plano de integração e fallbacks |
| 1 | Aplicação e design | Projeto executável, PWA, rotas e navegação reais, design system, modo demo isolado, Supabase local/migrações, autenticação e RLS |
| 2 | Mural de passagens | Persistência de campanhas/cotações, inclusão manual, filtros opcionais (Todas por padrão), detalhe, salvar, estados e expiração |
| 3 | Milhas e pontos | Taxonomia completa, filtros, faixas/eligibilidade, cálculo contextual, fonte e prazo claros |
| 4 | Automação | Apps Script, adaptadores permitidos, registro de coletas, parsers, deduplicação e versões, matching/outbox, central e Telegram configurável |
| 5 | Busca em reais | SerpApi se viável, endpoint autenticado, cotas atômicas, retornos, capacidades, filtros, resultados, calendário/explorar quando suportados |
| 6 | Busca em pontos | Pesquisa externa/manual integrada, ingestão de alertas e comparação; adapter autorizado real se houver custo zero viável. Provedores pagos ficam opcionais |
| 7 | Carteira e cálculos | Saldos por titular, vencimento, perfis, avaliação de milheiro e simuladores, controle de crédito pendente |
| 8 | Viagens e estratégias | Viagem compartilhada, regras de alertas, shortlist, ranking viável/condicional, estratégias explicadas, pausar após reserva |
| 9 | Histórico e confiança | Observações com hora/fonte, referências com amostra adequada, correções, saúde das fontes, histórico e quotas |
| 10 | Refinamento | UX completa, acessibilidade, segurança, integração, documentação de operação, build e verificação dos fluxos essenciais |

## Detalhamento de execução

### Fases 0 e 1

Inspecionar ferramentas, escolher versões e dependências, registrar o estado de cada fonte. Inicializar projeto e migrações. Implementar roteamento, layout e acesso privado. Se Supabase remoto não configurado, criar ambiente local ou demo com fixtures explícitas. Diferenciar efeitos reais de dados demo. Criar .env.example, lockfile, scripts coerentes, seed dev separado e instruções de execução.

### Fases 2 e 3

Entregar fluxo vertical cadastrar oferta → persistir → aparecer no mural → filtrar por rota ou tipo → abrir detalhe → salvar → simular → expirar. Banco, API e frontend alinhados. Uma oferta de milhas pode pertencer a uma categoria e conter faixas diferentes. Campos desconhecidos e “até” destacados. Testar caso histórico Smiles e casos de campanhas sem prazo/destino.

### Fase 4

Registrar fontes e executar coleta de baixa carga. Implementar parser genérico/manual e adaptadores das fontes de maior impacto com documentação/fixtures autorizadas. Configurar fluxo por e-mail, proteção de endpoint e jobs desativados sem credenciais. Outbox e roteamento de mensagens. Testar duplicate, retry, mudança de versão, expiração e isolamento. A importação deve poder funcionar antes do restante do buscador; priorizar construir histórico cedo.

### Fases 5 e 6

Construir busca e apresentação de ofertas de diferentes fontes. Normalizar preço, moeda, unidade, cabine, disponibilidade, escalas e timestamps. Limitar chamadas conforme quota, guardar cache autorizado e tratar timeout/quota. Testar round-trip e pesquisar uma e várias pessoas. Explorar destinos com dados realmente suportados. Para milhas, fazer busca externa e registro manual operáveis mesmo sem API gratuita. Mostrar estado de capacidade e conexão.

### Fases 7 e 8

Implementar titular, programa, saldo/lot/prazo, preferências e viagens. Integrar cálculo e ranking com cotações/campanhas. Usar as fórmulas de docs/06. Testar paridade diferente de 1:1, teto, crédito futuro, custos e moedas incompletos, assentos, titular e benefícios segmentados. Configurar lembretes e regras de alerta a partir de uma viagem.

### Fases 9 e 10

Persistir histórico autorizado e indicadores transparentes. Revisar UI em celular e desktop e comportamento de PWA. Tratar acessibilidade, segurança, privacidade, erros e manutenção. Adicionar IA opcional apenas se houver caso concreto para interpretação de regras. Documentar configuração local e remota, execução de jobs, custo e limites. Não rotular o projeto como implantado sem deploy efetivo.

## Verificação proporcional

- Domínio: testes unitários das fórmulas e regras com valores conhecidos, inclusive casos limite.
- Backend: contratos de adaptadores, RLS/autorizações, idempotência, quotas concorrentes, expiração, erros e payloads externos.
- Interface: fluxos de busca e filtro, comparação, inclusão manual, alerta, carteira, viagem e estados vazios. Teste de navegação desktop/mobile.
- Build, tipos, lint e testes relevantes ao final das entregas. Não duplicar verificações sem mudança.
- Integrações: validação real com pequena amostra se autorizadas e configuradas. Caso contrário, fixtures e status pendente explícito.

## Piloto após configuração

Rodar piloto de aproximadamente 14 dias em paralelo ao uso/desenvolvimento, com três viagens, dois perfis, caixa de promoções e canal de aviso. Medir tempo de origem/recebimento/processamento, disponibilidade real ao clicar, duplicatas, elegibilidade, perdas observadas em amostra manual, cota e economia efetiva em compras concluídas. Ajustar os conectores e frequência com base nos resultados. Não é necessário esperar um ciclo inteiro para entregar funcionalidades locais.

## Definição de pronto

A fase final entrega fonte compilável, comandos documentados, schema e migrações, UI responsiva, modo local identificado, integração real de acordo com o acesso disponível, alternativos gratuitos, tratamento de erros e limites, testes relevantes e checklist de implantação. Documentar honestamente pendências de conta/chave e itens adiados. A busca em milhas via API comercial não pode ser critério obrigatório da versão gratuita.
